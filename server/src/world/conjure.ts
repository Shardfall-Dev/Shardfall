/* MP-05-06b, the summons online (docs/server/MAGIC.md "Summons"). The rules are the offline game's (src/magic.js summonAt,
   summonTarget, summonTick, summonMelee, summonRanged, banish; src/magery.js MG.wild, MG.summonLife, MG.banishChance):
     · Call Creature (a conjured boar or hound) and the five Call … Elemental / Abyssal Daemon spells call a controlled summon on
       free ground next to you (the spell's 2 m); Spirit Blades and Aether Vortex call a wild one on free ground within 9 m. A
       summon takes its spell's control slots, and every pet you have takes slots too (a tamed pet 1): SF.TAME.slots (2) in all.
     · A controlled summon is a pet that obeys at once: it follows, stays or attacks the creature you name, with its own melee blow
       (summonMelee: attack 60 against the defence, its damage range through the other's armour) and, for the air, fire and water
       elementals and the daemon, a bolt (summonRanged: the same hit roll, then the bolt as spell damage at the spell's circle,
       resisted by half). It lasts 4 × Magery seconds.
     · A wild summon picks its own victim every 2 s: within 6 m, the highest Tactics (Spirit Blades) or Intelligence (Aether
       Vortex), then the nearest. It ignores orders and lasts 90 s. The vortex's wounding blows poison (tier 2) one time in four.
     · Banish Summon (one) and Mass Banishment (everyone in 3 m of the anchor): MG.banishChance against the summon's difficulty, +0.10
       for the mass spell; a failure "holds on".
   The PvP law, part 3c (docs/design/PVP_LAW.md): a wild summon picks any living creature, pet or character, as offline, and its harm
   to another is its caster's attack under the law (never a Greenhand's, nor at one); Banish Summon and Mass Banishment reach anyone's
   summons (another's: an attack on its caster); a character's blow or spell at another's summon is an attack on its caster.
   Summons are never saved: they fade with time and leave the world with their caster.
   Pure: no I/O, no timers; the world (world.ts) and the population (creatures.ts) call these. */
import type { Species } from './creatures';
import { ONLINE_EFFECTS } from './magic';

export const CONJURE_EFFECTS = new Set(['summon', 'dispel', 'area_dispel']);
for (const e of CONJURE_EFFECTS) ONLINE_EFFECTS.add(e);
export const CONJURE = {
  ACC: 60,               // magic.js ACC: a summon's attack skill for the hit roll
  DEF: 30,               // game.js fighter(summon): its defence
  retarget: 2,           // summonTick: a wild summon looks again every 2 s
  hunt: 6,               // summonTarget: within 6 m
  speed: 4.6,            // summonTick: 4.6 × MOVE_SCALE m/s
  reach: 1.1,            // summonTick: melee reach
  free: .55,             // magic.js occupied: nobody within this of the spot
  venom: { tier: 2, chance: .25 },   // summonMelee: the vortex's poison
};
/* the names and colours the game gives them (magic.js SUMMON_LOOK); Call Creature is a conjured boar or hound */
export const LOOK: Record<string, { n: string; col: string } | null> = {
  'magery.33': { n: 'spirit blades', col: '#c8d8ff' }, 'magery.40': null, 'magery.58': { n: 'aether vortex', col: '#5fe0d0' },
  'magery.60': { n: 'air elemental', col: '#d0e8ff' }, 'magery.61': { n: 'abyssal daemon', col: '#a02818' }, 'magery.62': { n: 'earth elemental', col: '#8a7a5a' },
  'magery.63': { n: 'fire elemental', col: '#ff7a30' }, 'magery.64': { n: 'water elemental', col: '#4aa0e0' } };
export const CALL_CREATURE = ['boar', 'hound'];

/* what a summon carries (src/magic.js e.summon): the spell, wild or not, its banish difficulty, how it picks, the caster's Magery and
   the spell's circle (its bolt), its slots, its bolt [min, max, every s, range m], when it fades and (wild) its victim */
export interface SummonState { sid: string; wild: boolean; banish: number; prio: string; M: number; circle: number; slots: number;
  ranged: [number, number, number, number] | null; until: number; tgt: number; retarget: number }

export const isWild = (sp: any) => !!sp.summon && sp.summon.targetPriority !== 'command';   // MG.wild
export const lifeOf = (SF: any, sp: any, M: number) => SF.MAGERY.summonLife(sp, M);
/* the creature type a summon is shown as: Call Creature's boar or hound (the game's own art), else the spell's own ('conj:magery.33') */
export const typeOf = (sp: any, pick: () => number) => sp.id === 'magery.40' ? CALL_CREATURE[Math.floor(pick() * CALL_CREATURE.length) % CALL_CREATURE.length] : 'conj:' + sp.id;
/* the numbers it fights with (game.js fighter for a summon: attack 60, defence 30, its melee range, no armour) as a species */
export function speciesOf(sp: any, type: string, base?: Species): Species {
  const s = sp.summon, look = LOOK[sp.id], n = look ? look.n : 'conjured ' + ((base && base.n) || type);
  const d: Species = { n, size: 1, hp: s.hp, speed: CONJURE.speed, aggro: 0, leash: 0, reach: CONJURE.reach, atk: CONJURE.ACC, def: CONJURE.DEF,
    dmg: [s.meleeMin, s.meleeMax], rec: s.meleeIntervalS, ar: 0, armor: 0, diff: 40, resist: 30, int: sp.id === 'magery.58' ? 10 : 40 };
  if (sp.id === 'magery.58') d.poison = [CONJURE.venom.tier, CONJURE.venom.chance];
  return d;
}
export function stateOf(SF: any, sp: any, M: number, now: number): SummonState {
  const s = sp.summon;
  return { sid: sp.id, wild: isWild(sp), banish: s.banishDifficulty, prio: s.targetPriority, M, circle: sp.circle, slots: s.slots,
    ranged: s.rangedMax ? [s.rangedMin, s.rangedMax, s.rangedIntervalS, s.rangeTiles] : null, until: now + lifeOf(SF, sp, M), tgt: 0, retarget: 0 };
}
/* the control slots taken: a summon its spell's, any other pet one (game.js petSlotsUsed) */
export const slotsUsed = (pets: { summon?: SummonState }[]) => pets.reduce((n, c) => n + (c.summon ? c.summon.slots : 1), 0);
/* summonAt's refusal (null: it may be called) */
export function summonRefusal(SF: any, sp: any, used: number, free: boolean): string | null {
  const s = sp.summon; if (used + s.slots > SF.TAME.slots) return `${sp.n} needs ${s.slots} free control slot${s.slots > 1 ? 's' : ''}.`;
  if (!free) return 'Choose free ground to summon on.';
  return null;
}
/* summonTarget: the highest score (Tactics or Intelligence), then the nearest, then the lowest number */
export interface Victim { nid: number; score: number; dist: number }
export function pickVictim(list: Victim[]): number {
  let best: Victim | null = null;
  for (const v of list) if (!best || v.score > best.score || (v.score === best.score && (v.dist < best.dist || (v.dist === best.dist && v.nid < best.nid)))) best = v;
  return best ? best.nid : 0;
}
/* summonRanged: the hit roll (attack 60 against the defence), then the bolt (its range at the spell's circle, resisted by half) */
export function boltOf(SF: any, s: SummonState, def: number, R: number, rng: () => number): { hit: boolean; dmg: number; resisted: boolean } {
  if (!s.ranged || rng() >= SF.hitChance(CONJURE.ACC, def)) return { hit: false, dmg: 0, resisted: false };
  const [lo, hi] = s.ranged, base = lo + Math.floor(rng() * (hi - lo + 1));
  const r = SF.MAGERY.resolveHit({ mode: 'half_only', base, circle: s.circle, M: s.M, E: 0, R }, rng);
  return { hit: true, dmg: Math.max(0, r.applied), resisted: !!r.resisted };
}
export const banishChance = (SF: any, M: number, s: SummonState, mass: boolean) => SF.MAGERY.banishChance(M, s.banish, mass);
