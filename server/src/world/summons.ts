/* MP-05-09e — what the dungeons' summoners call online (docs/server/DUNGEON_DEVICES.md "Summons"). The rules are the offline
   game's per-frame ticks: src/giltmaw.js gmTick, src/sorrowstone.js srTick, src/wyrmhold.js whTick. This file holds the pure parts;
   World (world.ts summonStep) applies them once a second.
     · The False King's image splits at half his life (src/liarskeep.js lkTick): two reflections step out of him and fade after 40 s.
     · The Gilded Wyrm calls three of its brood at half its life; the brood slithers back after 45 s.
     · The Lich of Sorrowstone raises two grave knights at two thirds and two more at one third of its life, at its sarcophagi
       (resources.json summons.risen, two to a stage); the risen crumble after 60 s.
     · The Archdaemon floods its hall at two thirds of its life: the pools (summons.pools) burn anyone standing in one for 12 a
       second for 40 s. At one third it tears two bound daemons out of the altar fire (summons.altar).
     · A Tithe-priest or the High Priest fighting a character within 10 m calls a bound daemon, then waits 40 s. Bound daemons are
       pulled back after 45 s.
   Called creatures come from a spawner of their own kind that never fills by itself (`sm:<type>`, max 0), so they carry nothing
   and do not come back after a restart (a saved row over a spawner's cap is dropped). The blood channels' slow (whTick) is not
   online yet: it would need the slow inside shared/movement.js.
   Pure: no I/O, no timers; the caller owns time. */

export interface SummonData { risen: [number, number][]; altar: [number, number] | null; pools: [number, number][] }
export const SUMMON = {
  split: { at: .5, fade: 40, dx: [-1.6, 1.6], dy: .8 },   // lkTick: two, at half life
  brood: { at: .5, n: 3, fade: 45 },          // gmTick: three, at half life
  risen: { fade: 60 },                         // srTick: two a stage, stages at 2/3 and 1/3
  flood: { lasts: 40, burn: 12, every: 1, r: 1.1, yk: 1.25 },   // whTick: 12 a second while in a pool (the pool is 1.1 m, the iso y squashed by 1.25)
  bound: { fade: 45, n: 2, dx: [-2, 2], dy: 1.6 },   // whTick: the Archdaemon's two, beside the altar
  priest: { every: 40, range: 10, dx: 1.2, dy: 1.2 },   // whTick: a priest in a fight calls one, then waits 40 s
};
export const SUMMONERS = ['false_king', 'gilded_wyrm', 'sorrow_lich', 'archdaemon', 'tithe_priest', 'tithe_high_priest'];
export const summonSpawner = (type: string) => `sm:${type}`;

/* the stage a boss has reached by its life: the King's and the Wyrm's 1 at half; the Lich's and the Archdaemon's 1 at two thirds, 2 at one third */
export function bossStage(type: string, hp: number, max: number): number {
  if (type === 'false_king') return hp <= max * SUMMON.split.at ? 1 : 0;
  if (type === 'gilded_wyrm') return hp <= max * SUMMON.brood.at ? 1 : 0;
  if (type === 'sorrow_lich' || type === 'archdaemon') return hp <= max / 3 ? 2 : hp <= max * 2 / 3 ? 1 : 0;
  return 0;
}

export type Call = { type: string; at: [number, number][]; fade: number };
/* what a boss does on reaching a stage (each stage once): creatures to call at their places (the first that stands is used, else
   the boss's own spot), and for the Archdaemon's first stage the flood. `say` is its overhead line (the offline say()). */
export function bossCall(type: string, stage: number, x: number, y: number, D: SummonData): { say: string; call?: Call; flood?: true } | null {
  if (type === 'false_king' && stage === 1)
    return { say: 'Which of us is the King?', call: { type: 'kings_reflection', fade: SUMMON.split.fade, at: SUMMON.split.dx.map(dx => [x + dx, y + SUMMON.split.dy] as [number, number]) } };
  if (type === 'gilded_wyrm' && stage === 1)
    return { say: '*the hoard stirs*', call: { type: 'wyrm_brood', fade: SUMMON.brood.fade, at: [-1, 0, 1].map(a => [x + a * 1.8, y + 1.2 - Math.abs(a) * .6] as [number, number]) } };
  if (type === 'sorrow_lich' && (stage === 1 || stage === 2)) {
    const pts = D.risen.slice(stage === 1 ? 0 : 2, stage === 1 ? 2 : 4);
    return { say: stage === 1 ? '*Rise, my sorrowing lords*' : '*Weep with me*', call: { type: 'risen_knight', fade: SUMMON.risen.fade, at: pts.length ? pts : [[x - 1.5, y + 1], [x + 1.5, y + 1]] } };
  }
  if (type === 'archdaemon' && stage === 1) return { say: '*DROWN IN WHAT YOU OWE*', flood: true };
  if (type === 'archdaemon' && stage === 2) {
    const a = D.altar || [x, y];
    return { say: '*COME, MY BOUND*', call: { type: 'bound_daemon', fade: SUMMON.bound.fade, at: SUMMON.bound.dx.map(dx => [a[0] + dx, a[1] + SUMMON.bound.dy] as [number, number]) } };
  }
  return null;
}

/* whether a character stands in a flood pool (whTick: the pool's 1.1 m, y weighed 1.25 for the isometric squash) */
export function inPool(D: SummonData, x: number, y: number): boolean {
  for (const [px, py] of D.pools) if (Math.hypot(px - x, (py - y) * SUMMON.flood.yk) < SUMMON.flood.r) return true;
  return false;
}
