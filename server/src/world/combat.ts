/* Server Combat v1 — one swing or one creature blow, resolved by the game's own rules (src/rules.js, src/skills.js, src/equipment.js).
   This is src/game.js fighter / swingAt / strikeOne / applyBlow for the actors that exist online (characters and creatures):
     · hit chance: SF.hitChance(attack, defence) — a character attacks and defends with its weapon skill (SF.SK.value, which
       includes the small stat lift), a creature with its species' atk / def;
     · stage 1, SF.rawDamage: a character rolls its weapon's dice (magic damage, quality, condition) scaled by Tactics, Anatomy
       and Strength; a creature rolls its species' damage range at scale 1;
     · a creature's ward soaks a blow first (the bell sentinel);
     · stage 2, SF.mitigate: a struck character's shield may parry (Parrying), then the armour on one body region picked by
       SF.EQ.pickRegion absorbs, then the blow is halved for a player recipient; a struck creature's natural armour (monT2A) absorbs;
     · learning: the weapon skill from the hit chance (SF.SK.use), Tactics and Anatomy on a hit (SF.SK.check 0–100), Parrying
       from the parry chance — the same calls the offline game makes, with the server's random stream; stats rise with them.
   Wear (Server Items v1, game.js applyBlow → wear): a weapon that hits loses 25 / its durability, the armour piece that took a
   blow 0.2, a shield that parried 0.3; at 0 a piece is broken. Blade venom (MP-05-02c) is World's (world.ts venomHit, venom.ts). Pure: no I/O, no timers; the caller owns time and randomness.
   Weapon procs (MP-05-02, Weapon System V1.1, src/procs.js SF.PROC): given a ProcCtx, a landed swing rolls the weapon's one
   automatic proc on the server's stream (speed-normalised chance, per-character cooldown, the swap lock); a 'pre' proc changes this
   very hit (Precision Hit rolls the top of the range, Crushing Blow +50 %, Armour Pierce ignores 30 % of the armour), and Armour
   Dent on the target weakens its armour. A creature that fights with a weapon (SF.MON_WPN) rolls that weapon's proc on its blow.
   What a fired proc does next (bleeds, Double Strike, Cleave, crowd control, drains) is World's (world.ts procHit / procOnCharacter).
   A character's weapon parries without a shield at half the chance (wParry) and a shield-friendly blade parries better
   (parryShield), as game.js applyBlow, so a Riposte weapon can answer a parried blow.
   Innate numbers (MP-05-02b, Weapon System V1.1 SF.WEAPONS[id].inn, game.js fighter / swingAt / applyBlow): +attack and +defence
   skill, point blank and the scimitar's moving cut on the hit chance, the uniform damage range with the mace's reliable roll and the
   material's damage share (SF.MAT_DMG, SF.gearPct), the damage types and the light / wounded / opening / beast bonuses (SF.typeMul ×
   SF.PROC.innateMul inside SF.TYPE_MUL_CAP), innate armour penetration (SF.PROC.arMul). The katana's miss recovery, the stamina each
   swing costs, the bow's aim time and the wide arc are World's (world.ts fightStep / resolveSwing). */
import type { Species } from './creatures';
import { wear } from './items';

export interface Learned { skill: string; value: number; stat?: string }
/* proc: the fired proc's id (null: none); procPrev: the cooldown it replaced (an arrow that goes wide gives it back); pv: the blow's
   value before armour (Cleave's share); w: the weapon that swung */
/* av: the blow's value before the ward and armour (the wide arc's share, game.js applyBlow v) */
export interface SwingResult { hit: boolean; chance: number; dmg: number; ward: number; learned: Learned[]; worn: boolean; broke: any[]; proc: string | null; procPrev?: number; pv: number; av?: number; w: any }
export interface BlowResult { hit: boolean; chance: number; dmg: number; parried: boolean; parryChance: number; region: string | null; learned: Learned[]; worn: boolean; broke: any[]; proc: string | null; pv: number; cw: any;
  /* MP-05-06b: Rebounding Armor soaked this blow (wards.ts reboundHit) */
  rebound?: { absorbed: number; through: number; recoil: number; spent: boolean } }
/* MP-05-02: what a proc roll needs. cd: the attacker's cooldowns (SF.PROC.newCd, kept by World per character); interval: the swing
   delay this swing scheduled; fx: the struck side's status holder (wfx: Armour Dent, Shield Disruption) and fxNow its clock */
export interface ProcCtx { cd: any; interval?: number; fx?: any; fxNow?: number; mana?: number }
/* MP-05-02b: what the innate numbers need to know about this swing (game.js swingAt / applyBlow). dist: metres to the target (point
   blank); moving: the target moved in the last second (the scimitar); hpFrac: the target's health share (the wounded); opening: asked only
   for a landed blow, true when this character has not hit this target in SF.PROC.OPENING s (the halberd, SF.PROC.openingHit, which
   records the hit); beast: the target is an animal (the
   skinning knife). Left out, none applies. */
export interface SwingCtx { dist?: number; moving?: boolean; hpFrac?: number; opening?: () => boolean; beast?: boolean; ar?: number }   // ar: a Ward of Protection on the creature (MP-05-06b)

/* game.js SF.BOSS_WARD_SHARE: a boss ward (the Bellkeeper's bell hum, the Hollow Mother's stone skin) absorbs at most half of each blow */
export const BOSS_WARD_SHARE = .5;
const clamp = (lo: number, hi: number, v: number) => Math.max(lo, Math.min(hi, v));
/* creature numbers the T2A rules need: natural armour rating, strength and dexterity (game.js monT2A) */
export function monT2A(d: Species) { return { ar: d.ar !== undefined ? d.ar : Math.round((d.armor || 0) * .4), str: d.str || clamp(10, 100, d.hp), dex: d.dex || clamp(10, 100, Math.round((d.speed || 3) * 20)) }; }
/* the weapon in hand (game.js weaponOfActor): nothing or a broken weapon fights as fists */
export function weaponOf(SF: any, ch: any) {
  const it = ch.equip && ch.equip.weapon; if (!it) return { w: SF.WEAPONS.unarmed, it: null };
  if (it.cond !== undefined && it.cond <= 0) return { w: SF.WEAPONS.unarmed, it: null };
  const w = SF.weaponOf(it); return w ? { w, it } : { w: SF.WEAPONS.unarmed, it: null };
}
/* a character's side of a fight (game.js fighter for the player) */
export function playerFighter(SF: any, ch: any, held?: any) {   // held: the piece that struck, when the hand may hold another by now (an arrow in flight)
  const { w, it } = held ? { w: SF.weaponOf(held), it: held } : weaponOf(SF, ch), sh = ch.equip && ch.equip.shield, K = SF.SK;
  const inn = w.inn || {};   // MP-05-02b: the weapon's innate +attack / +defence skill (broadsword, scepter, staves), as game.js fighter
  return { w, it, atk: K.value(ch, w.skill) + K.magicAcc(it) + (inn.atk || 0), def: K.value(ch, w.skill) + (inn.def || 0), tactics: K.value(ch, 'tactics'), anatomy: K.value(ch, 'anatomy'), str: ch.str,
    shieldAR: sh && SF.ITEMS[sh.id] && SF.ITEMS[sh.id].slot === 'shield' ? Math.round(SF.EQ.shieldAR(sh)) : 0, parry: K.value(ch, 'parrying') };
}
/* a character's Dexterity with its equipment's modifier (game.js dexOf) */
export const dexOf = (ch: any) => (ch.dex || 0) + (ch.eqDex || 0);
/* the swing timer's delay for a character now (game.js swingDelayOf, MP-05-02b): Weapon System V1.1's SF.swingDelay, the weapon's own
   attack interval (its innate number for the repeating crossbow) scaled by Dexterity and the stamina share. mx: maximum stamina
   (SF.maxStam when left out). The legacy T2A speed formula is no longer used online. */
export const swingDelay = (SF: any, ch: any, stam: number, mx?: number) => SF.swingDelay(stam, weaponOf(SF, ch).w, dexOf(ch), mx ?? SF.maxStam(ch));
/* the bonus damage points of the weapon in hand (game.js applyBlow): its magic damage level and its material (SF.gearPct) */
export const dmgBonus = (SF: any, it: any) => SF.gearPct(it);   // v2: a share of the roll (material + magic level), SF.rawDamage's gear

export function note(SF: any, ch: any, before: { str: number; dex: number; int: number }, key: string, r: any, out: Learned[]) {
  if (r && r.gained) out.push({ skill: key, value: ch.skills[key].v });
  if (r && r.lowered) for (const k of r.loweredAll || [r.lowered]) out.push({ skill: k, value: ch.skills[k].v });   // at the 700 cap: the skills set to Lower that paid for it (one nearly empty leaves the rest to the next)
  for (const s of ['str', 'dex', 'int'] as const) if (ch[s] !== before[s] && !out.some(l => l.stat === s)) out.push({ skill: key, value: ch.skills[key] ? ch.skills[key].v : 0, stat: s });
}

/* a character swings at a creature. ch is mutated only by learning (skills and stats). */
export function playerSwing(SF: any, ch: any, d: Species, ward: number, rng: () => number, now: number, target: string, pc?: ProcCtx, ix?: SwingCtx): SwingResult {
  const A = playerFighter(SF, ch), learned: Learned[] = [], ctx = { rng, now, target, locks: ch.statLocks }, w = A.w, inn = w.inn || {}, PB = SF.POINT_BLANK, o = ix || {};
  // game.js swingAt: long weapons and bows at point blank hit less often; the scimitar cuts a target on the move more often
  const pb = o.dist !== undefined && (w.long && o.dist < PB.melee || w.ammo && o.dist < PB.ranged) ? PB.mul : 1, mv = inn.moveHit && o.moving ? inn.moveHit : 0;
  const chance = Math.min(1, SF.hitChance(A.atk, d.def || 30) * pb + mv), hit = rng() < chance;
  let b = { str: ch.str, dex: ch.dex, int: ch.int }; note(SF, ch, b, A.w.skill, SF.SK.use(ch, A.w.skill, chance, hit, ctx), learned);
  if (!hit) return { hit, chance, dmg: 0, ward: 0, learned, worn: false, broke: [], proc: null, pv: 0, w: A.w };
  // MP-05-02 (game.js applyBlow): only a landed primary blow rolls the weapon's proc; a creature has no mana (Concussion never fires on one)
  let p: any = null, procPrev: number | undefined;
  if (pc && A.w.proc) { const def = SF.PROC.DEFS[A.w.proc]; procPrev = def && pc.cd[def.id]; p = SF.PROC.roll({ w: A.w, event: 'hit', interval: pc.interval || 2.5, skill: SF.SK.value(ch, A.w.skill), now, cd: pc.cd, target: { boss: !!d.boss, mana: false } }, rng); }
  const pre = SF.PROC.pre(p, A.w, false);
  const raw = SF.rawDamage({ range: w.dmg, precision: pre.precision, reliable: inn.reliable, gear: dmgBonus(SF, A.it), quality: A.it && A.it.quality, cond: A.it && A.it.cond, maxc: A.it && A.it.maxc, tactics: A.tactics, anatomy: A.anatomy, str: A.str }, rng);
  // V1.1 damage types against the struck armour (a creature's hide counts as none, as offline) and the innate bonuses, inside SF.TYPE_MUL_CAP
  const cap = SF.TYPE_MUL_CAP, tm = w.types ? Math.min(cap[1], Math.max(cap[0], SF.typeMul(w, 'none') * SF.PROC.innateMul(w, { cls: 'none', hpFrac: o.hpFrac ?? 1, opening: !!(o.opening && o.opening()), beast: !!o.beast, mounted: !!ch.mount }))) : 1;   // mounted: UOR-5c, the lance's charge (ch.mount, set while riding)
  let v = raw.value * tm * pre.dmgMul * SF.MAGIC_LOOT.slayMul(A.it, d.f, !!d.boss), soaked = 0; const av = v;   // UOR-7: a slayer weapon against its family (game.js applyBlow)
  if (ward > 0) { soaked = Math.min(ward, d.boss ? Math.ceil(v * BOSS_WARD_SHARE) : v); v -= soaked; }   // a boss ward takes at most half of each blow (game.js damageMon, MP-05-09)
  const arMul = SF.PROC.arMul(w, { cls: 'none', procPen: pre.arPen, dent: pc && pc.fx ? SF.PROC.armorMul(pc.fx, pc.fxNow ?? now) : 1 });   // innate armour penetration (pickaxe, hammers, crossbow)
  const m = SF.mitigate(v, { parry: 0, braced: false, shieldAR: 0, armorAR: monT2A(d).ar + (o.ar || 0), arMul, gap: SF.weaponGap(w), player: false, mace: !!A.w.mace }, rng);
  for (const k of ['tactics', 'anatomy']) { b = { str: ch.str, dex: ch.dex, int: ch.int }; note(SF, ch, b, k, SF.SK.check(ch, k, 0, 100, ctx).learn, learned); }
  const wr = A.it && A.w.hp ? wear(SF, A.it, 25 / A.w.hp) : { worn: false, broke: false };
  return { hit, chance, dmg: v <= 0 ? 0 : m.final, ward: Math.round(soaked), learned, worn: wr.worn, broke: wr.broke ? [A.it] : [], proc: p ? p.id : null, procPrev, pv: Math.max(0, v), av, w: A.w };
}

/* a creature's blow at a character (game.js strikeOne → applyBlow). ch is mutated only by learning (Parrying). */
/* cw: the weapon the creature fights with (SF.MON_WPN), whose proc its blow rolls when pc is given (pc.fx: the struck character's statuses) */
/* mx (MP-05-06b, magic.js monAcc / monRaw / magicArmor): the creature's aim and blows under a dexterity or strength boon or hex, and
   the character's Ward of Protection; ward: the character's Rebounding Armor, which soaks a landed melee blow before the armour and the
   parry (game.js applyBlow meleeWard; a blow it soaks whole stops there, its proc unapplied) */
export function creatureBlow(SF: any, d: Species, ch: any, rng: () => number, now: number, target: string, cw?: any, pc?: ProcCtx, mx?: { acc?: number; mul?: number; ar?: number; gap?: number; ward?: (v: number) => BlowResult['rebound'] | null }): BlowResult {
  const D = playerFighter(SF, ch), learned: Learned[] = [], ti = (D.w && D.w.inn) || {}, ci = (cw && cw.inn) || {}, X = mx || {};
  const chance = SF.hitChance((d.atk || 40) + (X.acc || 0), D.def), hit = rng() < chance;
  if (!hit) return { hit, chance, dmg: 0, parried: false, parryChance: 0, region: null, learned, worn: false, broke: [], proc: null, pv: 0, cw: cw || null };
  // MP-05-02 (game.js applyBlow): a creature's weapon proc, skill = its attack rating, on the creature's usual 2.5 s rhythm
  let p: any = null;
  if (pc && cw && cw.proc) p = SF.PROC.roll({ w: cw, event: 'hit', interval: pc.interval || 2.5, skill: Math.min(100, d.atk || 40), now, cd: pc.cd, target: { boss: false, mana: (pc.mana || 0) > 0 } }, rng);
  const pre = SF.PROC.pre(p, cw, false), fx = pc && pc.fx, fnow = pc && pc.fxNow !== undefined ? pc.fxNow : now;
  const raw = SF.rawDamage({ range: d.dmg || [4, 7], scale: 1, precision: pre.precision }, rng);
  let v0 = raw.value * (X.mul ?? 1); const rb = X.ward ? X.ward(v0) : null;
  if (rb) { v0 = rb.through; if (v0 <= 0) return { hit, chance, dmg: 0, parried: false, parryChance: 0, region: null, learned, worn: false, broke: [], proc: null, pv: 0, cw: cw || null, rebound: rb }; }
  const v = v0 * pre.dmgMul;
  const rg = SF.EQ.regionArmor(ch, SF.EQ.pickRegion(rng));
  const m = SF.mitigate(v, { parry: D.parry, braced: false, shieldAR: D.shieldAR, wParry: D.shieldAR > 0 ? 0 : ti.wParry || 0, parryBonus: (D.shieldAR > 0 ? ti.parryShield || 0 : 0) - (ci.shieldPress || 0),
    shieldMul: fx ? SF.PROC.shieldMul(fx, fnow) : 1, armorAR: rg.ar + (X.ar || 0), arMul: SF.PROC.arMul({}, { procPen: pre.arPen, dent: fx ? SF.PROC.armorMul(fx, fnow) : 1 }), gap: X.gap || 0, player: true, mace: !!(cw && cw.mace) }, rng);
  if (m.parried && fx && fx.wfx && fx.wfx.shield) fx.wfx.shield.until = 0;   // Shield Disruption spends itself on the next block
  if (m.parryChance !== undefined) { const b = { str: ch.str, dex: ch.dex, int: ch.int }; note(SF, ch, b, 'parrying', SF.SK.use(ch, 'parrying', m.parryChance, m.parried, { rng, now, target, locks: ch.statLocks }), learned); }
  let worn = false; const broke: any[] = [];
  const W = (it: any, amt: number) => { const r = wear(SF, it, amt); if (r.worn) worn = true; if (r.broke) broke.push(it); };
  if (D.shieldAR > 0 && m.parried) W(ch.equip.shield, .3);
  if (rg.item) W(rg.item, .2);
  return { hit, chance, dmg: m.final, parried: !!m.parried, parryChance: m.parryChance || 0, region: rg.region || null, learned, worn, broke, proc: p ? p.id : null, pv: v, cw: cw || null, rebound: rb || undefined };
}

/* secondary damage on a creature (game.js secondaryBlow: Double Strike's share is already resolved, but Cleave and Riposte meet the
   struck creature's own armour, weakened by Armour Dent): never a proc, poison, gain or wear */
export function secondaryOnCreature(SF: any, d: Species, value: number, fx: any, fxNow: number, rng: () => number): number {
  if (!(value > 0)) return 0;
  return SF.mitigate(value, { armorAR: monT2A(d).ar, arMul: SF.PROC.armorMul(fx, fxNow), player: false }, rng).final;
}
/* secondary damage on a character (game.js secondaryBlow for a player-like recipient, the PvP law part 3b): one body region's armour
   and its magic armour (dAr, a ward), weakened by Armour Dent, halved for a player recipient; never a proc, poison, gain or wear */
export function secondaryOnCharacter(SF: any, ch: any, value: number, fx: any, fxNow: number, dAr: number, rng: () => number): number {
  if (!(value > 0)) return 0;
  const rg = SF.EQ.regionArmor(ch, SF.EQ.pickRegion(rng));
  return SF.mitigate(value, { armorAR: rg.ar + (dAr || 0), arMul: SF.PROC.armorMul(fx, fxNow), player: true }, rng).final;
}
/* Riposte (game.js applyBlow riposte, SF-QA-031): after a parried blow has resolved, the character's Riposte weapon rolls its parry
   proc; when it fires it counterattacks for half a roll of its own damage. Returns the value before the creature's armour, or 0. */
export function riposteRoll(SF: any, ch: any, parryChance: number, cd: any, now: number, rng: () => number): number {
  const D = playerFighter(SF, ch), tw = D.w; if (!tw || tw.proc !== 'riposte') return 0;
  const rp = SF.PROC.roll({ w: tw, event: 'parry', parrySkill: D.parry, parryChance, now, cd }, rng); if (!rp) return 0;
  const rr = SF.rawDamage({ range: tw.dmg, tactics: D.tactics, anatomy: D.anatomy, str: D.str, gear: D.it ? SF.MAT_DMG[SF.matOf(D.it)] || 0 : 0 }, rng);   // the blade's metal counts (game.js riposte)
  return rr.value * ((tw.inn && tw.inn.riposteMul) || rp.def.mag);
}

/* ---------- PvP (docs/design/PVP_LAW.md): one character's swing at another, as game.js swingAt → applyBlow resolve a player's
   blow at a person (pvpOf: the procs' PvP numbers). The attacker's side is playerSwing's, the defender's is creatureBlow's: the
   defender's weapon skill sets the hit chance, the shield or a parrying weapon may parry (and the defender learns Parrying), one
   body region's armour absorbs with the damage type read from that piece (game.js armorClassOf), and the blow is halved for a
   player recipient. The attacker learns its weapon skill, Tactics and Anatomy and wears its weapon; the struck piece and a
   parrying shield wear. A landed blow rolls the attacker's weapon proc with the PvP numbers: a 'pre' proc changes this very hit;
   what a fired 'post' proc does next on a character is World's (world.ts pvpProc, the PvP law part 3b). Both ch are mutated only by
   learning and wear. Rebounding Armor soaks a melee blow first, as from a creature (mx.ward). */
export function armorClassOf(SF: any, it: any): string {
  if (!it) return 'none'; const d = SF.ITEMS[it.id] || {}, fam = d.fam && SF.EQ.FAMILIES && SF.EQ.FAMILIES[d.fam], k = (fam && (fam.cls || fam.id)) || d.fam || d.armor || it.id;
  for (const key in SF.ARMOR_CLASS_OF || {}) if (String(k).toLowerCase().indexOf(key) >= 0 || String(it.id).indexOf(key) >= 0) return SF.ARMOR_CLASS_OF[key];
  return 'cloth';
}
export interface PvpResult extends BlowResult { learnedBy: Learned[]; wornBy: boolean; brokeBy: any[]; procPrev?: number; w: any; it: any }
export function characterSwing(SF: any, ach: any, dch: any, rng: () => number, now: number, target: string, pc?: ProcCtx, ix?: SwingCtx & { ranged?: boolean; held?: any; fx?: any; ward?: (v: number) => BlowResult['rebound'] | null; dAr?: number }): PvpResult {
  const A = playerFighter(SF, ach, ix && ix.held), D = playerFighter(SF, dch), learnedBy: Learned[] = [], learned: Learned[] = [], w = A.w, inn = w.inn || {}, ti = (D.w && D.w.inn) || {}, PB = SF.POINT_BLANK, o = ix || {};
  const actx = { rng, now, target, locks: ach.statLocks };
  const pb = o.dist !== undefined && (w.long && o.dist < PB.melee || w.ammo && o.dist < PB.ranged) ? PB.mul : 1, mv = inn.moveHit && o.moving ? inn.moveHit : 0;
  const chance = Math.min(1, SF.hitChance(A.atk, D.def) * pb + mv), hit = rng() < chance;
  let b = { str: ach.str, dex: ach.dex, int: ach.int }; note(SF, ach, b, w.skill, SF.SK.use(ach, w.skill, chance, hit, actx), learnedBy);
  const none = { hit, chance, dmg: 0, parried: false, parryChance: 0, region: null, learned, worn: false, broke: [], proc: null, pv: 0, cw: null, learnedBy, wornBy: false, brokeBy: [], w, it: A.it };
  if (!hit) return none;
  let p: any = null, procPrev: number | undefined;
  if (pc && w.proc) { const def = SF.PROC.DEFS[w.proc]; procPrev = def && pc.cd[def.id]; p = SF.PROC.roll({ w, event: 'hit', interval: pc.interval || 2.5, skill: SF.SK.value(ach, w.skill), now, cd: pc.cd, target: { boss: false, mana: (pc.mana || 0) > 0 } }, rng); }
  const pre = SF.PROC.pre(p, w, true);
  const raw = SF.rawDamage({ range: w.dmg, precision: pre.precision, reliable: inn.reliable, gear: dmgBonus(SF, A.it), quality: A.it && A.it.quality, cond: A.it && A.it.cond, maxc: A.it && A.it.maxc, tactics: A.tactics, anatomy: A.anatomy, str: A.str }, rng);
  let v = raw.value; const rb = !o.ranged && o.ward ? o.ward(v) : null;
  if (rb) { v = rb.through; if (v <= 0) return Object.assign(none, { proc: null, procPrev, rebound: rb }); }
  const rg = SF.EQ.regionArmor(dch, SF.EQ.pickRegion(rng)), cls = armorClassOf(SF, rg.item);
  const cap = SF.TYPE_MUL_CAP, fx = o.fx, fnow = pc && pc.fxNow !== undefined ? pc.fxNow : now;
  if (w.types) v *= Math.min(cap[1], Math.max(cap[0], SF.typeMul(w, cls) * SF.PROC.innateMul(w, { cls, hpFrac: o.hpFrac ?? 1, opening: !!(o.opening && o.opening()), beast: false, mounted: !!ach.mount })));
  v *= pre.dmgMul; const pv = v;
  const m = SF.mitigate(v, { parry: D.parry, braced: false, shieldAR: D.shieldAR, wParry: D.shieldAR > 0 ? 0 : ti.wParry || 0, parryBonus: (D.shieldAR > 0 ? ti.parryShield || 0 : 0) - (inn.shieldPress || 0),
    shieldMul: fx ? SF.PROC.shieldMul(fx, fnow) : 1, armorAR: rg.ar + (o.dAr || 0), arMul: SF.PROC.arMul(w, { cls, procPen: pre.arPen, dent: fx ? SF.PROC.armorMul(fx, fnow) : 1 }), gap: SF.weaponGap(w), player: true, mace: !!w.mace }, rng);
  if (m.parried && fx && fx.wfx && fx.wfx.shield) fx.wfx.shield.until = 0;
  if (m.parryChance !== undefined) { const bd = { str: dch.str, dex: dch.dex, int: dch.int }; note(SF, dch, bd, 'parrying', SF.SK.use(dch, 'parrying', m.parryChance, m.parried, { rng, now, target, locks: dch.statLocks }), learned); }
  let worn = false; const broke: any[] = [];
  const W = (it: any, amt: number) => { const r = wear(SF, it, amt); if (r.worn) worn = true; if (r.broke) broke.push(it); };
  if (D.shieldAR > 0 && m.parried) W(dch.equip.shield, .3);
  const aw = inn.armorWear || 1;
  if (rg.item) { if (w.mace) { if (m.armorWear > 0) W(rg.item, m.armorWear * aw); } else W(rg.item, .2 * aw); }
  for (const k of ['tactics', 'anatomy']) { b = { str: ach.str, dex: ach.dex, int: ach.int }; note(SF, ach, b, k, SF.SK.check(ach, k, 0, 100, actx).learn, learnedBy); }
  const wr = A.it && w.hp ? wear(SF, A.it, 25 / w.hp) : { worn: false, broke: false };
  return { hit, chance, dmg: m.final, parried: !!m.parried, parryChance: m.parryChance || 0, region: rg.region || null, learned, worn, broke, proc: p ? p.id : null, procPrev, pv, cw: null,
    rebound: rb || undefined, learnedBy, wornBy: wr.worn, brokeBy: wr.broke ? [A.it] : [], w, it: A.it };
}
