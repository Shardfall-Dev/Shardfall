/* MP-05-09d — dungeon fixtures online: Gilt Maw's hoard piles, Sorrowstone's tombs and mourning shrines, Wyrmhold's captives'
   cages and offering bowls (docs/server/DUNGEON_DEVICES.md "Fixtures"). The rules are the offline game's: src/giltmaw.js
   gmInteract / gmTake / gmTick, src/sorrowstone.js srInteract / srRob / srPray / srTick, src/wyrmhold.js whInteract / whFree /
   whTake / whTick. This file holds the pure parts; World (world.ts) applies them.
     · The fixtures are the world's (server/data/resources.json `fixtures`, exported by tools/export-world.py from GMW.hoards,
       SRS.tombs, SRS.shrines, WHS.captives and WHS.bowls in that order): [kind, x, y, zone], with what each level pays and
       wakes (GM_LEVEL, SR_LEVEL, WH_LEVEL), the grave goods (SR_GOODS, SR_RARE) and the captives' thanks (WH_THANKS).
     · A used fixture (a taken pile, an opened tomb, a burnt-down shrine, an open cage, an emptied bowl) is the realm's: it comes
       back FIX.back seconds later once nobody is within FIX.clear m, as offline.
     · Greed (hoards) and shame (tombs) are each character's own, per level: the fourth pile on a level curses the taker with the
       Maw's venom (poison 2 on the first level, else 3), the third tomb draws a pale wraith; a lit shrine forgives the level's
       shame, and a level's greed is forgiven once all its piles have come back.
     · What a fixture calls (the creature in a hoard or a tomb, a tomb's wraith, a cage's Tithe alarm, a bowl's bound daemon)
       comes from a spawner of its own that never fills by itself (`fx:x,y:type`, like a mimic's). A bowl's daemon is pulled
       back after FIX.fade seconds.
     · What is used is saved with the realm (fixturesSystem, PL-05-06): a restart brings no taken pile back early.
   Pure apart from the state it is given: no I/O, no timers; the caller owns time and randomness. */
import type { WorldSystem } from './living';

export type FixtureKind = 'hoard' | 'tomb' | 'shrine' | 'cage' | 'bowl';
export interface FixtureLevel { gold: [number, number]; wake?: string; alarm?: [string, number] }
export interface FixtureData {
  list: [FixtureKind, number, number, string][];
  levels: Record<string, FixtureLevel>;
  goods: [string, number, number][];   // SR_GOODS: one of them from every robbed tomb
  rare: [string, number][];            // SR_RARE: the first that rolls, at most one
  thanks: [string, number, number][];  // WH_THANKS: one of them from every freed captive
}
export interface FixtureState { i: number; kind: FixtureKind; x: number; y: number; zone: string; used: boolean; back: number }
/* the offline numbers: reach (the interact radius of each kind), how long a used fixture stays used, the out-of-sight radius for
   its return, greed and shame limits, how long a bound daemon stays */
export const FIX = {
  reach: { hoard: 1.8, tomb: 2.0, shrine: 1.9, cage: 1.9, bowl: 1.7 } as Record<FixtureKind, number>, slack: .5,
  back: { hoard: 1200, tomb: 1500, shrine: 900, cage: 1500, bowl: 1200 } as Record<FixtureKind, number>,
  clear: 10, greed: 3, shame: 2, fade: 45,
};

export const fxSpawner = (f: { x: number; y: number }, type: string) => `fx:${f.x},${f.y}:${type}`;
export const fxLevel = (zone: string) => +zone.slice(2) || 1;

/* the fixture a character beside it means: the nearest of its kind's reach (the client names it; the server checks) */
export function fixtureRefusal(f: FixtureState | undefined, x: number, y: number): string | null {
  if (!f) return 'There is nothing there.';
  if (Math.hypot(f.x - x, f.y - y) > FIX.reach[f.kind] + FIX.slack) return 'Walk up to it.';
  return null;
}

/* what a used fixture says (the offline log line) */
export const FX_EMPTY: Record<FixtureKind, string> = {
  hoard: 'Only scattered coins are left in this heap, too few to bother with.',
  tomb: 'The tomb lies open and empty. Whatever rested here is gone.',
  shrine: 'The candles here have burnt down. Someone will light them again in time.',
  cage: 'The cage stands open and empty.',
  bowl: 'The offering bowl is empty. The Tithe will fill it again.',
};

/* what a fixture pays: gold and goods [[item, qty], …] (gmTake, srRob, whFree, whTake; a shrine pays nothing) */
export function fixtureReward(F: FixtureData, f: FixtureState, rng: () => number): { gold: number; goods: [string, number][] } {
  const rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1)), L = F.levels[f.zone] || { gold: [0, 0] as [number, number] }, goods: [string, number][] = [];
  if (f.kind === 'shrine') return { gold: 0, goods };
  if (f.kind === 'bowl') return { gold: rnd(120, 260) + 40 * (fxLevel(f.zone) - 1), goods };
  const gold = rnd(L.gold[0], L.gold[1]);
  if (f.kind === 'tomb' && F.goods.length) {
    const g = F.goods[Math.floor(rng() * F.goods.length)]; goods.push([g[0], rnd(g[1], g[2])]);
    for (const [id, ch] of F.rare) if (rng() < ch) { goods.push([id, 1]); break; }
  }
  if (f.kind === 'cage' && F.thanks.length) { const g = F.thanks[Math.floor(rng() * F.thanks.length)]; goods.push([g[0], rnd(g[1], g[2])]); }
  return { gold, goods };
}

/* what a used fixture calls, as offsets from it: [type, dx, dy, fade?]; count is the character's greed or shame on the level after
   this one (gmTake: a creature under the gold 35 % on the first level, else 45 %; srRob: the sleeper rises as often, and past
   SR_SHAME a pale wraith comes; whFree: the level's alarm; whTake: a bound daemon, pulled back after 45 s) */
export function fixtureWakes(F: FixtureData, f: FixtureState, count: number, rng: () => number): [string, number, number, number][] {
  const L = F.levels[f.zone] || { gold: [0, 0] as [number, number] }, first = fxLevel(f.zone) === 1, out: [string, number, number, number][] = [];
  if (f.kind === 'hoard' && L.wake && rng() < (first ? .35 : .45)) { const a = rng() * 6.283; out.push([L.wake, Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0]); }
  if (f.kind === 'tomb') {
    if (L.wake && rng() < (first ? .35 : .45)) out.push([L.wake, .9, 1.2, 0]);
    if (count > FIX.shame) out.push(['pale_wraith', -1, 1.5, 0]);
  }
  if (f.kind === 'cage' && L.alarm) for (let i = 0; i < L.alarm[1]; i++) out.push([L.alarm[0], i ? -2.2 : 2.2, 2.4, 0]);
  if (f.kind === 'bowl') out.push(['bound_daemon', 1.5, 1.5, FIX.fade]);
  return out;
}

/* the hoard's curse (gmTake): past GM_GREED piles on a level the taker is poisoned, at GM_GREED warned; the tombs' shame (srRob) */
export function fixtureOmen(f: FixtureState, count: number): { warn?: true; curse?: number; mourn?: true } {
  if (f.kind === 'hoard') return count > FIX.greed ? { curse: fxLevel(f.zone) === 1 ? 2 : 3 } : count === FIX.greed ? { warn: true } : {};
  if (f.kind === 'tomb') return count > FIX.shame ? { mourn: true } : count === FIX.shame ? { warn: true } : {};
  return {};
}

/* PL-05-06 (O-09): the realm's used fixtures as a living-system row (game.world_state, key 'fixtures'): [index, x, y, the wall time in
   ms it comes back]. A row that no longer names the same fixture (a rebuilt dungeon) is dropped: it stands ready again. held: the
   fixtures whose reward is not in the database yet, written as unused except in the claimer's own write (claims.ts). */
export function fixturesSystem(o: { list: () => FixtureState[]; now: () => number; wall: () => number; held: (writer?: string) => number[] }, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  const until = (f: FixtureState) => Math.round((o.wall() + (f.back - o.now()) * 1000) / 10000) * 10000;   // to ten seconds, so an unchanged row is not written again
  return { key: 'fixtures', version: 1,
    restore(saved) {
      const l = o.list(); for (const f of l) { f.used = false; f.back = 0; }
      if (!saved) return; if (saved.version !== 1 || !Array.isArray((saved.data as any)?.used)) throw new Error('fixtures row: not a list of used fixtures');
      let kept = 0, dropped = 0;
      for (const r of (saved.data as any).used) {
        const f = Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) ? l[r[0]] : undefined;
        if (!f || f.x !== r[1] || f.y !== r[2]) { dropped++; continue; }
        f.used = true; f.back = o.now() + Math.max(0, Math.min(FIX.back[f.kind], (r[3] - o.wall()) / 1000)); kept++;
      }
      note('used fixtures restored', { kept, dropped });
    },
    snapshot: ctx => { const held = new Set(o.held(ctx && ctx.writer)); return { used: o.list().filter(f => f.used && !held.has(f.i)).map(f => [f.i, f.x, f.y, until(f)]) }; } };
}
