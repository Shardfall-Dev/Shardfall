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
   each creature's current hit points, within 8 m of the caster). Other characters are left out until the PvP contract (MP-07-00). */
import type { Species } from './creatures';
import type { Learned } from './combat';

/* the effect kinds online today, and the target kinds a release may name */
export const ONLINE_EFFECTS = new Set(['direct', 'delayed_hit', 'conditional_hit', 'heal', 'cleanse', 'area_cleanse', 'poison']);
export const MAGIC = { regenEvery: 20 };   // mana regeneration is applied once a second (20 ticks), a second's worth at a time

export interface Prep { id: string; scroll: boolean; t0: number; t1: number; x0: number; y0: number; mp: number }
export interface Held { id: string; scroll: boolean; until: number }
export interface Casting { prep: Prep | null; held: Held | null; readyAt: number; rid: number }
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
export const onlineSpell = (sp: any) => ONLINE_EFFECTS.has(sp.effect);

/* what a preparation takes from the pack: the reagents, or the scroll read */
export const prepItems = (sp: any, scroll: boolean): string[] => scroll ? [sp.scroll] : sp.regs;

/* castSlot's checks. null: the preparation may start. */
export function refusePrep(SF: any, ch: any, sp: any, scroll: boolean, mana: number, c: Casting, now: number, ghost: boolean): string | null {
  const MG = SF.MAGERY, M = SF.SK.value(ch, 'magery');
  if (ghost) return 'Ghosts cannot cast.';
  if (!onlineSpell(sp)) return `${sp.n} is not online yet. Online today: the direct hits, Mindburst, the mends, the cures, Inflict Poison and the area spells.`;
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

/* the mana a character regains in dt seconds (game.js: SK.manaRegen with Meditation and the armour's interference; active
   meditation is not online yet) */
export function manaRegen(SF: any, ch: any, dt: number): number {
  let med = 0; try { med = SF.EQ.effective(ch).med || 0; } catch { med = 0; }
  return SF.SK.manaRegen(ch.int, SF.SK.value(ch, 'meditation'), med, false) * dt;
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
