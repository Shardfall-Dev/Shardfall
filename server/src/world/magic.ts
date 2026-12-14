/* MP-05-06 (first group) — magic online: prepare → hold → release, mana and its regeneration, reagents, resistance.
   The rules are the game's own (src/magery.js SF.MAGERY, src/skills.js SF.SK); this file is src/magic.js castSlot / prepTick /
   releaseHeld / spellHit and game.js magicStrike for the actors that exist online (characters and creatures). Pure: no I/O, no
   timers; the world (world.ts) owns time, randomness and the casting state.
     · prepare (castSlot): the spell must be in a spellbook in the pack (or read from a scroll), Magery at the spell's gate (a
       scroll's lower gate), its reagents (or the scroll) in the pack and its mana. The mana is spent at once; the reagents are
       taken when the preparation ends, fizzle or not (offline they sit in escrow until then: the same thing, one write fewer).
       An interruption (a blow, a step beyond SF.PREP_DRIFT) gives back all but half the mana, rounded up (MG.interruptCost).
     · the preparation ends after the spell's cast time: one success roll (MG.chance) that teaches Magery inside the circle's
       window (SK.magCircleWindow); success holds the spell for MG.HOLD (30 s, CLAUDE.md: never shortened, weapon swings never
       cancel it), a fizzle costs the reagents and the recovery (MG.RECOVERY).
     · release: the target's kind, range (the spell's metres) and line of sight are checked; a refusal leaves the spell held.
     · resistance (MG.resolveHit): a creature resists with its species' resist (or diff − 15, game.js MON_R), a character with
       Resisting Spells; Evaluating Intelligence scales the damage (focusScale).
     · a creature's spell (game.js magicStrike: a lich's bolt, a boss's magic bolt) is half the bolt's roll, halved again when
       resisted (MG.resistChance at the spell's circle against the creature's difficulty), and teaches Resisting Spells below
       SK.resistMaxFor(circle).
   Online in this group: the direct hits (Arcane Arrow, Inflict Harm, Cinderball, Forked Lightning, Aether Bolt, Delayed
   Explosion, Flame Pillar), Mindburst, and the two mends (on yourself or another character).
   MP-05-06b, poison and cures: Cure Venom (magic.js cureActor: MG.cureChance against the poison's tier), Circle of Cure (the same
   roll +0.20 for everyone living within its radius of the anchor and in sight of it) and Inflict Poison (magic.js poisonHit: tier
   MG.poisonTier(M), one tier lower when resisted, MG.resistChance at circle 3). Every other spell is refused at preparation
   (nothing is spent) until its group comes online (docs/server/MAGIC.md).
   MP-05-06b, the areas: Chain Lightning and Meteor Shower (magic.js areaPool: one roll of the pool after the impact delay, split
   among the creatures within the radius of the anchor and in its sight, MG.splitPool) and Earthshaker (area_percent_hit: half of
   each creature's current hit points, within 8 m of the caster). Other characters inside are hit too, each an attack under the law (the PvP
   law, part 3b; never a Greenhand); the caster never.
   MP-05-06b, boons and hexes: the stat boons (Fleet Agility, Fox Cunning, Giant Strength, Threefold Blessing), the stat hexes (Stumble,
   Cloud Mind, Sap Strength, Threefold Curse, Mass Malison) and the armour boons (Ward of Protection, Circle of Protection), as
   magic.js applyStats / armorBoon: amount MG.A(M), a boon lasts MG.boonDuration(M), a hex MG.hexDuration(M, R) (the recipient's
   Resisting Spells shortens it), one strongest positive and one strongest negative contribution per stat (MG.applyStatMod). On a
   character the natural stats move to ch.base and ch.str / dex / int become the effective ones (src/magic.js recomputeStats: what
   maxHp, maxMana, carrying, combat and casting read); saves write ch.base (STATS.values). On a creature (c.mg) a strength boon or
   hex scales its blows, a dexterity one its aim (magic.js monRaw / monAcc), and a ward adds to its armour. Not saved. */
import type { Species } from './creatures';
import type { Learned } from './combat';

/* the effect kinds online today, and the target kinds a release may name */
export const ONLINE_EFFECTS = new Set(['direct', 'delayed_hit', 'conditional_hit', 'heal', 'cleanse', 'area_cleanse', 'poison',
  'stat_bonus', 'stat_penalty', 'stat_penalty_area', 'armor_boon', 'area_armor_boon', 'mana_attack', 'mana_transfer', 'control']);
export const MAGIC = { regenEvery: 20 };   // mana regeneration is applied once a second (20 ticks), a second's worth at a time

export interface Prep { id: string; scroll: boolean; t0: number; t1: number; x0: number; y0: number; mp: number; charge?: { tome: string; entry: number; house?: string }; wand?: { sid: string; self: boolean } }   // wand: a wand's or a worn charm's charge (UOR-7)   // charge: Rune Recall on a rune tome's charge (UOR-1b)
export interface Held { id: string; scroll: boolean; until: number; pow?: number }   // pow: the Magery a charged item's spell works at (UOR-7)
/* mods: MG.applyStatMod's channels (until on the world clock); armor: Ward of Protection; nat: the natural stats last told */
export interface Statuses { mods?: any; armor?: { v: number; until: number } | null; nat?: { str: number; dex: number; int: number }; bindEnd?: number }
export interface Casting extends Statuses { prep: Prep | null; held: Held | null; readyAt: number; rid: number }
export const newCasting = (): Casting => ({ prep: null, held: null, readyAt: -1e9, rid: 0 });

const clamp = (lo: number, hi: number, v: number) => Math.max(lo, Math.min(hi, v));
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function note(SF: any, ch: any, before: { str: number; dex: number; int: number }, key: string, r: any, out: Learned[]) {
  if (r && r.gained) out.push({ skill: key, value: ch.skills[key].v });
  for (const s of ['str', 'dex', 'int'] as const) if (ch[s] !== before[s] && !out.some(l => l.stat === s)) out.push({ skill: key, value: ch.skills[key] ? ch.skills[key].v : 0, stat: s });
}
const stats = (ch: any) => ({ str: ch.str, dex: ch.dex, int: ch.int });

/* the spell record for an id (old launch ids are translated, as castSlot does), or null */
export function spellOf(SF: any, id: string): any | null { const MG = SF.MAGERY; const sp = MG.SPELL[MG.translate(String(id))]; return sp && !sp.legacy ? sp : null; }
/* single spells still offline although their effect kind is online (none today; Rune Gate was, until MP-05-06b gates) */
export const OFFLINE_SPELLS = new Set<string>();
export const onlineSpell = (sp: any) => ONLINE_EFFECTS.has(sp.effect) && !OFFLINE_SPELLS.has(sp.id);

/* what a preparation takes from the pack: the reagents, or the scroll read */
export const prepItems = (sp: any, scroll: boolean): string[] => scroll ? [sp.scroll] : sp.regs;

/* castSlot's checks. null: the preparation may start. */
export function refusePrep(SF: any, ch: any, sp: any, scroll: boolean, mana: number, c: Casting, now: number, ghost: boolean): string | null {
  const MG = SF.MAGERY, M = SF.SK.value(ch, 'magery');
  if (ghost) return 'Ghosts cannot cast.';
  if (!onlineSpell(sp)) return `${sp.n} is not online yet. Online today: the direct hits, Mindburst, the mends, the cures, Inflict Poison, the boons and the hexes, the area spells, Blink Step, Mark Rune, Rune Recall, Rune Gate, the chest spells, the walls with Dispel Field, the summons with the banishings, Conjure Rations, Night Sight, Restore Life, the mana spells, Paralyzing Bind, Veiled Identity, Borrowed Form, Veil of Invisibility and Unveil.`;
  if (c.prep) return 'You are already preparing a spell.';
  if (now < c.readyAt) return 'Your hands are still recovering.';
  if (!scroll && !MG.bookSpells(ch.pack).has(sp.id)) return SF.count(ch.pack, 'spellbook') ? `${sp.n} is not in your spellbook.` : `You need your spellbook to cast ${sp.n}.`;
  if (scroll && !SF.count(ch.pack, sp.scroll)) return `You have no scroll of ${sp.n}.`;
  if (!scroll && M < sp.min) return `${sp.n} needs Magery ${sp.min}.`;
  if (scroll && MG.scrollChance(sp, M) <= 0) return `The scroll's words slip away from you (Magery above ${MG.scrollGate(sp)} needed).`;
  const miss = prepItems(sp, scroll).filter(r => !SF.count(ch.pack, r)); if (miss.length) return 'Missing reagents: ' + miss.map(r => SF.ITEMS[r].n).join(', ') + '.';
  if (mana < sp.mp) return 'Not enough mana.';
  return null;
}

/* prepTick: the preparation ends. ok: the spell is held. Magery learns from the roll inside the circle's window. */
export function prepEnds(SF: any, ch: any, sp: any, scroll: boolean, rng: () => number, now: number): { ok: boolean; chance: number; learned: Learned[] } {
  const MG = SF.MAGERY, K = SF.SK, M = K.value(ch, 'magery'), chance = MG.chance(sp, M, scroll), ok = rng() < chance, learned: Learned[] = [];
  const b = stats(ch); note(SF, ch, b, 'magery', K.use(ch, 'magery', chance, ok, { rng, now, target: 'spell', locks: ch.statLocks }, K.magCircleWindow(scroll ? Math.max(1, sp.circle - 2) : sp.circle)), learned);
  return { ok, chance, learned };
}

/* magic.js cureActor: one cure roll against a poison of this tier (bonus: Circle of Cure's +0.20) */
export const cureRoll = (SF: any, M: number, tier: number, bonus: number, rng: () => number) => rng() < SF.MAGERY.cureChance(M, tier, bonus);
/* magic.js poisonHit: the tier Inflict Poison leaves (0: resisted to nothing). R: the recipient's Resisting Spells */
export function poisonCast(SF: any, sp: any, M: number, R: number, rng: () => number): { tier: number; resisted: boolean } {
  const MG = SF.MAGERY, tier = MG.poisonTier(M), resisted = rng() < MG.resistChance(sp.circle, M, R);
  return { tier: resisted ? MG.poisonOnResist(tier) : tier, resisted };
}

/* ---------- boons and hexes (MP-05-06b) ---------- */
const STATS3 = ['str', 'dex', 'int'] as const;
/* magic.js applyStats: amount ±A on each of the spell's stats until `until`. false: nothing stronger (the floater 'no stronger') */
export function applyStats(SF: any, g: Statuses, stats: string[], amount: number, until: number): boolean {
  g.mods = g.mods || {}; let any = false;
  for (const s of stats) any = SF.MAGERY.applyStatMod(g.mods, s, amount, until) || any;
  return any;
}
/* how long a boon or a hex lasts (seconds). R: the recipient's Resisting Spells (a hex only) */
export const boonSecs = (SF: any, M: number) => SF.MAGERY.boonDuration(M);
export const hexSecs = (SF: any, M: number, R: number) => SF.MAGERY.ceilTick(SF.MAGERY.hexDuration(M, R));
/* magic.js armorBoon: +floor(M/5) armour rating for the boon's duration (a newer cast replaces it) */
export function armorBoon(SF: any, g: Statuses, M: number, now: number) { g.armor = { v: SF.MAGERY.armorBonus(M), until: now + SF.MAGERY.boonDuration(M) }; return g.armor.v; }
export const wardOf = (g: Statuses | undefined, now: number) => g && g.armor && g.armor.until > now ? g.armor.v : 0;
/* a creature's blows and aim under a strength or dexterity boon or hex (magic.js monRaw / monAcc) */
export const monRawMul = (SF: any, g: Statuses | undefined, now: number) => 1 + SF.MAGERY.statDelta(g && g.mods, 'str', now) / 100;
export const monAcc = (SF: any, g: Statuses | undefined, now: number) => SF.MAGERY.statDelta(g && g.mods, 'dex', now);
/* magic.js recomputeStats for a character: expired channels are dropped; while any is active the natural stats sit in ch.base and
   ch.str / dex / int are MG.effectiveStat; with none, ch.base goes and the natural values are back. changed: the effective stats or
   the ward changed (tell the character, re-clamp its pools); rose: a natural stat rose meanwhile (a gain during a boon). */
export function effectiveStats(SF: any, ch: any, g: Statuses, now: number): { changed: boolean; rose: string | null } {
  const MG = SF.MAGERY; let changed = false;
  if (g.mods) { let left = false; for (const s in g.mods) for (const k of ['pos', 'neg']) { const c = g.mods[s][k]; if (c && c.until <= now) { g.mods[s][k] = null; changed = true; } else if (c) left = true; } if (!left) g.mods = undefined; }
  if (g.armor && g.armor.until <= now) { g.armor = null; changed = true; }
  const nat = ch.base ? { str: ch.base.str, dex: ch.base.dex, int: ch.base.int } : { str: ch.str, dex: ch.dex, int: ch.int };
  let rose: string | null = null; if (g.nat && ch.base) for (const s of STATS3) if (nat[s] > g.nat[s]) rose = s;
  if (g.mods) { ch.base = nat; for (const s of STATS3) { const v = MG.effectiveStat(nat[s], g.mods, s, now); if (ch[s] !== v) { ch[s] = v; changed = true; } } }
  else if (ch.base) { for (const s of STATS3) ch[s] = nat[s]; delete ch.base; changed = true; }
  g.nat = g.mods ? { ...nat } : undefined; if (rose) changed = true;
  return { changed, rose };
}
/* what the character is told about its own statuses: effective and natural stats, each live channel with its seconds left, the ward */
export function statusOf(SF: any, ch: any, g: Statuses, now: number) {
  const mods: { s: string; v: number; left: number }[] = [];
  if (g.mods) for (const s of STATS3) for (const k of ['pos', 'neg']) { const c = g.mods[s] && g.mods[s][k]; if (c && c.until > now) mods.push({ s, v: c.v, left: Math.round((c.until - now) * 10) / 10 }); }
  const b = SF.STATS ? SF.STATS.values(ch) : { str: ch.str, dex: ch.dex, int: ch.int };
  return { k: 'status', str: ch.str, dex: ch.dex, int: ch.int, base: b, mods, armor: g.armor && g.armor.until > now ? { v: g.armor.v, left: Math.round((g.armor.until - now) * 10) / 10 } : undefined };
}

/* a creature's Resisting Spells (game.js MON_R) and its mind (magic.js intOf) */
export const creatureResist = (d: Species) => d.resist !== undefined ? d.resist : clamp(0, 100, Math.round((d.diff ?? 30) - 15));
export const creatureInt = (d: Species) => d.int ?? 20 + Math.round((d.diff ?? 30) * .6);

/* one damaging impact (magic.js spellHit): the base roll, then the recipient's resist and the caster's focus.
   R: the recipient's Resisting Spells; resisting: the recipient is a character who may learn from it (its ch) */
export function spellHit(SF: any, sp: any, base: number, o: { M: number; E: number; R: number; mode?: string; circle?: number }, rng: () => number, resisting: any | null, now: number) {
  const MG = SF.MAGERY, circle = o.circle || sp.circle;
  const r = MG.resolveHit({ mode: o.mode || sp.resist, base, circle, M: o.M, E: o.E, R: o.R }, rng);
  const learned: Learned[] = [];
  if (resisting && r.roll !== null && r.chance > 0 && SF.SK.base(resisting, 'resistingspells') < SF.SK.resistMaxFor(circle)) {   // any resistible spell that reaches a character teaches, up to a ceiling set by its circle
    const b = stats(resisting); note(SF, resisting, b, 'resistingspells', SF.SK.check(resisting, 'resistingspells', 0, 120, { rng, now, target: 'spell', locks: resisting.statLocks }).learn, learned);
  }
  return { applied: r.applied as number, resisted: !!r.resisted, learned };
}

/* game.js magicStrike: a creature's spell (a bolt with a circle) on a character. Always lands; half the roll, halved again if resisted. */
export function creatureSpell(SF: any, d: Species, dmg: number[], circle: number, ch: any, rng: () => number, now: number) {
  const K = SF.SK, raw = dmg[0] + Math.floor(rng() * (dmg[1] - dmg[0] + 1));
  const chance = SF.MAGERY.resistChance(circle, d.diff ?? 30, K.value(ch, 'resistingspells')), learned: Learned[] = [];
  if (chance > 0 && K.base(ch, 'resistingspells') < K.resistMaxFor(circle)) { const b = stats(ch); note(SF, ch, b, 'resistingspells', K.check(ch, 'resistingspells', 0, 120, { rng, now, target: 'spell', locks: ch.statLocks }).learn, learned); }
  const resisted = rng() < chance;
  return { dmg: Math.max(1, Math.round(raw / 2 * (resisted ? .5 : 1))), resisted, chance, learned };
}

/* Evaluating Intelligence learns from a Mindburst (magic.js: skillCheck 0–100) */
export function evalCheck(SF: any, ch: any, rng: () => number, now: number): Learned[] {
  const out: Learned[] = [], b = stats(ch); note(SF, ch, b, 'evaluatingintelligence', SF.SK.check(ch, 'evaluatingintelligence', 0, 100, { rng, now, target: 'spell', locks: ch.statLocks }).learn, out); return out;
}

/* the mana a character regains in dt seconds (game.js: SK.manaRegen with Meditation and the armour's interference; active: a
   settled meditative trance, MP-05-06b, server/src/world/meditation.ts) */
export function manaRegen(SF: any, ch: any, dt: number, active = false): number {
  let med = 0; try { med = SF.EQ.effective(ch).med || 0; } catch { med = 0; }
  return SF.SK.manaRegen(ch.int, SF.SK.value(ch, 'meditation'), med, active) * dt;
}
export const maxMana = (SF: any, ch: any) => SF.maxMana(ch);
export { cap1 };

/* ---------- MP-05-06b: the areas (magic.js areaPool, area_percent_hit) ---------- */
export const AREA_EFFECTS = ['shared_damage', 'area_percent_hit'];
for (const e of AREA_EFFECTS) ONLINE_EFFECTS.add(e);
/* the impact of an area spell: the pool (Chain Lightning, Meteor Shower: MG.rollBase, rolled only when someone is there to share it)
   or each victim's own amount (Earthshaker: MG.earthshaker of its current hit points), as nid → base damage before resistance.
   victims: the creatures inside the radius, with their distance from the centre (splitPool gives the remainder to the nearest). */
export function areaBases(SF: any, sp: any, M: number, victims: { nid: number; dist: number; hp: number }[], rng: () => number): { pool: number; base: Map<number, number> } {
  const MG = SF.MAGERY, base = new Map<number, number>();
  if (!victims.length) return { pool: 0, base };
  if (sp.effect === 'area_percent_hit') { for (const v of victims) base.set(v.nid, MG.earthshaker(v.hp)); return { pool: 0, base }; }
  const pool = MG.rollBase(sp.id, M, rng);
  for (const s of MG.splitPool(pool, victims.map(v => ({ id: v.nid, dist: v.dist })))) base.set(s.id, s.share);
  return { pool, base };
}

/* MP-05-06b, the mana spells (magic.js manaSpell). One resist roll first (MG.resistChance at the spell's circle): a resist negates it.
   Drain Mana takes the lesser of the target's mana and MG.drainAmount(M), and the caster gets none of it; Mana Siphon moves the
   smallest of the target's mana, the caster's empty room and MG.vampAmount(M). has undefined: the target has no mana at all
   (every creature today), told as none. */
export function manaCast(SF: any, sp: any, M: number, R: number, rng: () => number, has: number | undefined, room: number): { n: number; resisted?: true; none?: true } {
  const MG = SF.MAGERY;
  if (rng() < MG.resistChance(sp.circle, M, R)) return { n: 0, resisted: true };
  if (has === undefined) return { n: 0, none: true };
  const n = sp.effect === 'mana_attack' ? Math.min(has, MG.drainAmount(M)) : Math.max(0, Math.min(has, room, MG.vampAmount(M)));
  return { n: Math.max(0, Math.floor(n)) };
}
/* MP-05-06b, Paralyzing Bind (magic.js bindActor + magicTick): bosses cannot be bound; once a bind ends the actor is immune to the
   next one for MG.CONTROL_IMMUNE s; a bind lasts MG.bindDuration (2 s on a character, 4 + 0.08 M on a creature, shortened by the
   resist), rounded up to the tick. st keeps when the last bind ends (on the actor's own clock). dur 0: immune, or held: already bound.
   No refresh while bound (QA III #506, QA-022; docs/STANDING_DECISIONS.md 2026-12-14): a bind on someone already bound does nothing,
   so the immunity always follows the first bind however many casters take part (offline magic.js bindActor / fieldTick alike). */
export function bindCast(SF: any, M: number, R: number, isPlayer: boolean, boss: boolean, st: { bindEnd?: number }, now: number): { dur: number; immune?: true; held?: true } {
  const MG = SF.MAGERY;
  if (boss) return { dur: 0, immune: true };
  if (st.bindEnd !== undefined && now < st.bindEnd) return { dur: 0, held: true };
  if (st.bindEnd !== undefined && now < st.bindEnd + MG.CONTROL_IMMUNE) return { dur: 0, immune: true };
  const dur = MG.ceilTick(MG.bindDuration(isPlayer, M, R));
  st.bindEnd = now + dur;
  return { dur };
}
/* QA III (#506) QA-022/023, the control rules of the Magery brief (docs/magery/Magery_Brief.txt) as offline (game.js damagePlayer /
   damageMon, magic.js magicTick unbind): any positive damage breaks a bind, but not a Paralyzing Blow's hold (pinUntil, offline pinHold),
   and the 6 s immunity starts when the bind is removed. h is the held body (rootUntil, pinUntil), st its statuses (bindEnd), both on the
   body's own clock. bindBreak: true when a bind was broken. */
export function bindBreak(st: { bindEnd?: number }, h: { rootUntil?: number; pinUntil?: number }, now: number): boolean {
  if (!(h.rootUntil !== undefined && h.rootUntil > now) || (h.pinUntil !== undefined && h.pinUntil > now)) return false;
  h.rootUntil = now; if (st.bindEnd !== undefined && st.bindEnd > now) st.bindEnd = now;
  return true;
}
/* a Paralyzing Blow's hold of got s (already through PROC.ccApply's diminishing returns): a bind it outlasts frees the body only when the
   hold lets go, so the immunity starts then (offline unbind waits for a.rooted to lapse) */
export function pinRoot(st: { bindEnd?: number }, h: { rootUntil?: number; pinUntil?: number }, now: number, got: number) {
  h.rootUntil = Math.max(h.rootUntil || 0, now + got); h.pinUntil = Math.max(h.pinUntil || 0, now + got);
  if (st.bindEnd !== undefined && st.bindEnd > now) st.bindEnd = Math.max(st.bindEnd, h.rootUntil);
}
