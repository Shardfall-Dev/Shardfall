/* Launch QA (PR #631 campaign, phase 2): the places, paths and the after-run database audit for the gameplay roles of
   tests/server/load/population.ts (dungeon, sailor, houser, trade, resurrect; the `gameplay` mix). docs/server/LOAD_POPULATION.md.

   Nothing here plays: it reads the world the server was built from (terrain, resources, the housing mask) to find where each role
   works and how to walk there, and, after a run, reads the database to check that the run kept items and gold whole. */
import type pg = require('pg');
import COL = require('../../../shared/collision');
import H = require('../../../shared/housing');
import SHX = require('../../../shared/ships');
import { type Terrain } from '../../../server/src/world/terrain';
import { loadHousingMask } from '../../../server/src/world/housing';
import { seaOf, SHIPWRIGHT } from '../../../server/src/world/ships';
import { auditSupply } from '../../../server/src/world/ledger';
import { check, snapshot } from '../conservation/invariants';

type XY = { x: number; y: number };
type Stair = [number, number, number, number, number];
type Pocket = [number, number, number, string];

/* ---------- walking: a breadth-first distance field towards one tile, over a square of radius R round it ----------
   Greedy steering (population.ts steer) gets stuck behind a dungeon wall or a river bend; a field is computed once per goal and
   shared by every bot walking there. Stair tiles are never stepped on (they would carry a bot away), except the goal itself. */
export interface Flow { gx: number; gy: number; next(x: number, y: number): XY | null; reached: number; dist(x: number, y: number): number }   // dist: steps to the goal, -1 off the field or cut off
const flows = new Map<string, Flow>();
export function flowTo(T: Terrain, gx: number, gy: number, R: number): Flow {
  const tx0 = Math.floor(gx), ty0 = Math.floor(gy), key = `${tx0},${ty0},${R}`;
  const had = flows.get(key); if (had) return had;
  const W = T.world, x0 = tx0 - R, y0 = ty0 - R, N = 2 * R + 1;
  const dist = new Int32Array(N * N).fill(-1), walk = new Int8Array(N * N);   // 0 unknown, 1 walkable, 2 blocked
  const ok = (tx: number, ty: number) => {
    const i = (ty - y0) * N + (tx - x0); if (tx < x0 || ty < y0 || tx >= x0 + N || ty >= y0 + N) return false;
    if (!walk[i]) walk[i] = COL.canStand(W, tx + .5, ty + .5) && (!COL.stairAt(W, tx + .5, ty + .5) || (tx === tx0 && ty === ty0)) ? 1 : 2;
    return walk[i] === 1;
  };
  const q = new Int32Array(N * N); let h = 0, t = 0, reached = 0;
  const gi = R * N + R; dist[gi] = 0; q[t++] = gi; walk[gi] = 1;
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (h < t) {
    const i = q[h++], cx = x0 + (i % N), cy = y0 + Math.floor(i / N); reached++;
    for (const [dx, dy] of D8) {
      const nx = cx + dx, ny = cy + dy; if (!ok(nx, ny)) continue;
      if (dx && dy && (!ok(cx + dx, cy) || !ok(cx, cy + dy))) continue;   // never cut a corner
      if (!COL.canStand(W, cx + .5 + dx / 2, cy + .5 + dy / 2)) continue;   // LV11: nor walk through a thin wall between two open tiles (a smithy's)
      const j = (ny - y0) * N + (nx - x0); if (dist[j] >= 0) continue;
      dist[j] = dist[i] + 1; q[t++] = j;
    }
  }
  const at = (tx: number, ty: number) => tx < x0 || ty < y0 || tx >= x0 + N || ty >= y0 + N ? -1 : dist[(ty - y0) * N + (tx - x0)];
  const f: Flow = { gx: tx0 + .5, gy: ty0 + .5, reached,
    dist(x: number, y: number) { return at(Math.floor(x), Math.floor(y)); },
    next(x: number, y: number) {
      let cx = Math.floor(x), cy = Math.floor(y), d = at(cx, cy);
      if (d < 0) {   // standing off the grid (a tile edge, a doorway): the nearest known tile within 2
        let best = -1; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = at(cx + dx, cy + dy); if (v >= 0 && (best < 0 || v < best)) { best = v; d = v; cx = cx + dx; cy = cy + dy; } }
        if (best < 0) return null;
        if (Math.hypot(cx + .5 - x, cy + .5 - y) > .35) return { x: cx + .5, y: cy + .5 };
      }
      if (d === 0) return { x: f.gx, y: f.gy };
      for (const [dx, dy] of D8) { const v = at(cx + dx, cy + dy); if (v >= 0 && v < d) return { x: cx + dx + .5, y: cy + dy + .5 }; }
      return null;
    } };
  flows.set(key, f);
  return f;
}

/* ---------- where the gameplay roles work ---------- */
export interface DungeonRoute { name: string; entry: { x: number; y: number }; stand: XY; levels: { pocket: number; name: string; down: Stair | null }[] }
export interface GameplayPlaces {
  dungeon: DungeonRoute;                                     // the tier-1 dungeon (Sunken Bell): its surface stair and the stair down from each level
  pocketOf(x: number, y: number): number;                   // index in RES.pockets, -1 on the surface
  pockets: Pocket[];
  sails: { lx: number; ly: number; cx: number; cy: number }[];   // shore spots near the shipwright with open water for a sloop in front
  graves: XY[];                                              // stronger creatures near the Quay (resurrect: dies there on purpose)
  shipwright: XY;
}
let gp: GameplayPlaces | null = null;
export function gameplayPlaces(T: Terrain, RES: any, pop: any, quay: XY): GameplayPlaces {
  if (gp) return gp;
  const pockets: Pocket[] = RES.pockets || [];
  const pocketOf = (x: number, y: number) => pockets.findIndex(p => x >= p[0] && y >= p[1] && x < p[0] + p[2] && y < p[1] + p[2]);
  const stairs: Stair[] = (T.world.stairs || []).filter((s: Stair) => s[4] === 0);
  /* the first dungeon (Sunken Bell, tier 1): the surface stair into its first level nearest the Quay, then down level by level */
  const bell = pockets.findIndex(p => /^bell1$/.test(p[3]));
  const entries = stairs.filter(s => pocketOf(s[0], s[1]) < 0 && pocketOf(s[2], s[3]) === (bell >= 0 ? bell : pocketOf(s[2], s[3])) && pocketOf(s[2], s[3]) >= 0)
    .sort((a, b) => Math.hypot(a[0] - quay.x, a[1] - quay.y) - Math.hypot(b[0] - quay.x, b[1] - quay.y));
  if (!entries.length) throw new Error('no dungeon entrance stair');
  const e = entries[0], levels: DungeonRoute['levels'] = [], seen = new Set<number>([-1]);
  for (let p = pocketOf(e[2], e[3]); p >= 0 && !seen.has(p);) {
    seen.add(p);
    const down = stairs.find(s => pocketOf(s[0], s[1]) === p && !seen.has(pocketOf(s[2], s[3])) && pocketOf(s[2], s[3]) >= 0) || null;
    levels.push({ pocket: p, name: pockets[p][3], down });
    p = down ? pocketOf(down[2], down[3]) : -1;
  }
  const stand = COL.nearestStand(T.world, e[0] + 2.5, e[1] + 2.5, 6) || { x: e[0] + .5, y: e[1] + 1.5 };
  /* sailors: the shore near Bram Keelson where a sloop fits (the spot finder of tests/server/ships.test.ts), each spot clear of the others */
  const SEA = seaOf(T.world, pockets as any), stand2 = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
  const sails: GameplayPlaces['sails'] = [], others: any[] = [];
  for (let r = 4; r < 200 && sails.length < 12; r++) for (let dy = -r; dy <= r && sails.length < 12; dy++) for (let dx = -r; dx <= r && sails.length < 12; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand2(lx, ly)) continue;
    if (sails.some(s => Math.hypot(s.lx - lx, s.ly - ly) < 14)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand2, others);
      if (pl.ok) { sails.push({ lx, ly, cx: lx + ox, cy: ly + oy }); others.push({ kind: 'sloop', x: pl.x, y: pl.y, f: pl.f }); break; }
    }
  }
  /* graves: the strongest hostile creatures on the surface within 300 m of the Quay (its cemetery's undead: a new fighter who never heals
     dies there sooner or later), within a walk of the Quay's shrine */
  const graves = pop.spawners.filter((s: any) => s.max > 0 && ['hostile', 'territorial'].includes(pop.species[s.type]?.temper) && pop.species[s.type].hp >= 45 && pocketOf(s.x, s.y) < 0 && !/^(sm|fx|tm):/.test(s.key)
      && Math.hypot(s.x - quay.x, s.y - quay.y) <= 300)
    .sort((a: any, b: any) => pop.species[b.type].hp - pop.species[a.type].hp || Math.hypot(a.x - quay.x, a.y - quay.y) - Math.hypot(b.x - quay.x, b.y - quay.y)).slice(0, 3)
    .map((s: any) => COL.nearestStand(T.world, s.x, s.y, 10)).filter(Boolean) as XY[];
  const shipwright = COL.nearestStand(T.world, SHIPWRIGHT.x, SHIPWRIGHT.y + 1.2, 6) || { x: SHIPWRIGHT.x, y: SHIPWRIGHT.y };
  /* the fields the dungeon bots walk, made now rather than in the middle of a run (population.ts goTo picks R 60, 240 or 440 by distance) */
  flowTo(T, e[0] + .5, e[1] + .5, 60); flowTo(T, e[0] + .5, e[1] + .5, 440);
  for (const L of levels) if (L.down) { flowTo(T, L.down[0] + .5, L.down[1] + .5, 60); flowTo(T, L.down[0] + .5, L.down[1] + .5, 240); }
  gp = { dungeon: { name: levels.map(l => l.name).join('>'), entry: { x: e[0] + .5, y: e[1] + .5 }, stand, levels }, pocketOf, pockets, sails, graves, shipwright };
  return gp;
}

/* ---------- GA2 roles (gameplay audit II, item 5: the in-process campaigns of PR #641 as staging load roles) ----------
   Where the ga2 mix's roles work: the tier 3-5 dungeons the raid parties delve (each with the shrine a ghost is bound to, the nearest
   one it can walk back from), the wild grounds of the pet fighters (beasts a veteran tamer can take, near a shrine), trees and fishing
   water near the Quay for the gatherers, the anvil beside the Quay forge for the artisans, and duel spots in the field east of the
   Quay (no watch there) for the duelling mages. Every distance field a bot walks is laid out here, before a run, never mid-run. */
type Spot = { x: number; y: number; tx: number; ty: number; tier: number };
export interface Raid { id: string; tier: number; route: DungeonRoute; bound: string; boundAt: XY; R: number }
export interface PetGround { x: number; y: number; type: string; bound: string; shrine: XY }
export interface Ga2Places { raids: Raid[]; petGrounds: PetGround[]; trees: Spot[]; waters: Spot[]; anvil: XY | null; duels: XY[]; deckBound: string; deckShrine: XY }
/* the levels of one dungeon (by its pockets' prefix: hd, gm, sr), from its surface stair down */
export function dungeonRoute(T: Terrain, pockets: Pocket[], prefix: string): DungeonRoute {
  const pocketOf = (x: number, y: number) => pockets.findIndex(p => x >= p[0] && y >= p[1] && x < p[0] + p[2] && y < p[1] + p[2]);
  const stairs: Stair[] = (T.world.stairs || []).filter((s: Stair) => s[4] === 0);
  const first = pockets.findIndex(p => p[3] === prefix + '1'); if (first < 0) throw new Error('no dungeon level ' + prefix + '1');
  const e = stairs.find(s => pocketOf(s[0], s[1]) < 0 && pocketOf(s[2], s[3]) === first); if (!e) throw new Error('no surface stair into ' + prefix + '1');
  const levels: DungeonRoute['levels'] = [], seen = new Set<number>([-1]);
  for (let p = first; p >= 0 && !seen.has(p);) {
    seen.add(p);
    const down = stairs.find(s => pocketOf(s[0], s[1]) === p && !seen.has(pocketOf(s[2], s[3])) && pocketOf(s[2], s[3]) >= 0) || null;
    levels.push({ pocket: p, name: pockets[p][3], down });
    p = down ? pocketOf(down[2], down[3]) : -1;
  }
  const stand = COL.nearestStand(T.world, e[0] + 2.5, e[1] + 2.5, 6) || { x: e[0] + .5, y: e[1] + 1.5 };
  return { name: levels.map(l => l.name).join('>'), entry: { x: e[0] + .5, y: e[1] + .5 }, stand, levels };
}
let g2: Ga2Places | null = null;
export function ga2Places(T: Terrain, RES: any, pop: any, quay: XY, arena: XY, sails: { lx: number; ly: number }[]): Ga2Places {
  if (g2) return g2;
  const W = T.world, pockets: Pocket[] = RES.pockets || [];
  const inPocket = (x: number, y: number) => pockets.some(p => x >= p[0] && y >= p[1] && x < p[0] + p[2] && y < p[1] + p[2]);
  const shrines = (T.shrines || []).map((s: any) => ({ id: s.id as string, at: COL.nearestStand(W, s.x + .5, s.y + 1.7, 12) || { x: s.x + .5, y: s.y + 1.7 } }));
  /* raids: Hollowdeep (tier 3), Gilt Maw (tier 4), Sorrowstone (tier 5); the bound shrine is the nearest one a restored character can
     walk back to the entrance from, on the smallest field that reaches one */
  const raids: Raid[] = [];
  for (const [id, tier] of [['hd', 3], ['gm', 4], ['sr', 5]] as [string, number][]) {
    let route: DungeonRoute; try { route = dungeonRoute(T, pockets, id); } catch { continue; }
    let best: Raid | null = null;
    for (const R of [440, 520, 600]) {
      const f = flowTo(T, route.entry.x, route.entry.y, R);
      for (const s of shrines) { const d = f.dist(s.at.x, s.at.y); if (d >= 0 && (!best || d < best.R)) best = { id, tier, route, bound: s.id, boundAt: s.at, R: d }; }
      if (best) { best.R = R; break; }
    }
    if (!best) continue;
    flowTo(T, route.entry.x, route.entry.y, 60);
    for (const L of route.levels) if (L.down) { flowTo(T, L.down[0] + .5, L.down[1] + .5, 60); flowTo(T, L.down[0] + .5, L.down[1] + .5, 240); }
    raids.push(best);
  }
  /* pet grounds: beasts a tamer of 100 may take and set on others, on the surface within 140 m of a shrine (a ghost walks back), 60 m
     apart, nearest the Quay first */
  const BEASTS = new Set(['bear', 'black_bear', 'grizzly_bear', 'timber_wolf', 'grey_wolf', 'boar', 'cougar', 'hound', 'great_hart']);
  const petGrounds: PetGround[] = [];
  for (const s of pop.spawners.filter((s: any) => s.max > 0 && BEASTS.has(s.type) && !inPocket(s.x, s.y) && !/^(sm|fx|tm):/.test(s.key))
    .sort((a: any, b: any) => Math.hypot(a.x - quay.x, a.y - quay.y) - Math.hypot(b.x - quay.x, b.y - quay.y))) {
    if (petGrounds.length >= 6) break;
    if (petGrounds.some(g => Math.hypot(g.x - s.x, g.y - s.y) < 60)) continue;
    const st = COL.nearestStand(W, s.x, s.y, 12); if (!st) continue;
    const f = flowTo(T, st.x, st.y, 240), sh = shrines.map(z => ({ z, d: f.dist(z.at.x, z.at.y) })).filter(o => o.d >= 0 && o.d < 200).sort((a, b) => a.d - b.d)[0];
    if (!sh) continue;
    flowTo(T, st.x, st.y, 60); flowTo(T, sh.z.at.x, sh.z.at.y, 240);
    petGrounds.push({ x: st.x, y: st.y, type: s.type, bound: sh.z.id, shrine: sh.z.at });
  }
  /* gathering: trees (grade 1 or 2) and fishing water near the Quay, each with a place to stand within reach (90 trees: a crowd
     spreads over the wood, as players do, and busy-ground regrowth counts every tree there, docs/server/GATHERING.md) */
  const trees: Spot[] = [], waters: Spot[] = [];
  for (let r = 0; r < 140 && (trees.length < 90 || waters.length < 30); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = Math.floor(quay.x) + dx, ty = Math.floor(quay.y) + dy; if (tx < 0 || ty < 0 || tx >= RES.W || ty >= RES.H) continue;
    const b = RES.layer[ty * RES.W + tx];
    if (trees.length < 90 && (b & 3) === 2 && ((b >> 2) & 3) <= 1 && !trees.some(f => Math.hypot(f.tx - tx, f.ty - ty) < 3)) {
      const st = COL.nearestStand(W, tx + .5, ty + .5, 1.6); if (st && Math.hypot(st.x - tx - .5, st.y - ty - .5) <= 1.7) trees.push({ x: st.x, y: st.y, tx, ty, tier: (b >> 2) & 3 });
    }
    if (waters.length < 30 && COL.canStand(W, tx + .5, ty + .5) && !COL.stairAt(W, tx + .5, ty + .5) && !inPocket(tx, ty) && !waters.some(f => Math.hypot(f.x - tx, f.y - ty) < 6)) {
      let wt: number[] | null = null; for (let k = 2; k <= 5 && !wt; k++) for (const [ox, oy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) if (COL.tileAt(W, tx + ox, ty + oy) === RES.water) { wt = [tx + ox, ty + oy]; break; }
      if (wt) waters.push({ x: tx + .5, y: ty + .5, tx: wt[0], ty: wt[1], tier: 0 });
    }
  }
  for (const f of [...trees, ...waters]) flowTo(T, f.x, f.y, 60);
  const anv = (RES.stations as [string, number, number][]).filter(s => s[0] === 'anvil').sort((a, b) => Math.hypot(a[1] - quay.x, a[2] - quay.y) - Math.hypot(b[1] - quay.x, b[2] - quay.y))[0];
  let anvil: XY | null = null;
  if (anv && Math.hypot(anv[1] - quay.x, anv[2] - quay.y) < 120) for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = anv[1] + .5 + dx, py = anv[2] + .5 + dy; if (COL.canStand(W, px, py)) { anvil = { x: px, y: py }; break; } }
  if (anvil) { flowTo(T, anvil.x, anvil.y, 120); flowTo(T, anvil.x, anvil.y, 440); }
  /* duel spots: a 10 m grid in the field east of the Quay, room for two mages 3 m apart at each */
  const duels: XY[] = [];
  for (let gy = -30; gy <= 30 && duels.length < 40; gy += 10) for (let gx = -30; gx <= 40 && duels.length < 40; gx += 10) {
    const st = COL.nearestStand(W, arena.x + gx, arena.y + gy, 4); if (!st || duels.some(d => Math.hypot(d.x - st.x, d.y - st.y) < 8)) continue;
    if (!COL.canStand(W, st.x - 1.5, st.y) || !COL.canStand(W, st.x + 1.5, st.y)) continue;
    duels.push(st);
  }
  for (const d of duels) flowTo(T, d.x, d.y, 60);
  /* the deck crews: the shrine nearest the shipwright's shore (a ghost taken off a deck is restored there and walks back) */
  const sl = sails[0] ? { x: sails[0].lx, y: sails[0].ly } : quay, ds = shrines.slice().sort((a, b) => Math.hypot(a.at.x - sl.x, a.at.y - sl.y) - Math.hypot(b.at.x - sl.x, b.at.y - sl.y))[0];
  for (const s of sails) flowTo(T, s.lx, s.ly, 240);
  g2 = { raids, petGrounds, trees, waters, anvil, duels, deckBound: ds ? ds.id : 'quay', deckShrine: ds ? ds.at : quay };
  return g2;
}

/* houses: open land for a timber cottage near the Quay (door south), clear of the houses the realm already has and of each other;
   st is where the placer stands (just south of the door, off the margin) */
export interface HouseSite { x: number; y: number; side: 'S'; plan: 'cottage_timber'; st: XY }
export async function houseSites(T: Terrain, db: pg.Pool, realm: string, quay: XY, n: number): Promise<HouseSite[]> {
  const M = loadHousingMask(require('../../../server/src/config').findRepoRoot(), T.hash);
  const standing = (await db.query(`select plan, x, y, side from game.houses where realm_id = $1`, [realm])).rows;
  const world = { W: M.W, H: M.H, mask: M.mask, houses: standing.map((h: any) => ({ plan: h.plan, x: h.x, y: h.y, side: h.side })) };
  /* every open spot on a 6-tile grid, nearest the Quay first (the Quay's island is starter ground: no houses there) */
  const cand: [number, number, number][] = [];
  for (let y = 4; y < M.H - 12; y += 6) for (let x = 4; x < M.W - 12; x += 6) if (H.canPlace(world, 'cottage_timber', x, y, 'S').ok) cand.push([Math.hypot(x - quay.x, y - quay.y), x, y]);
  cand.sort((a, b) => a[0] - b[0]);
  const out: HouseSite[] = [];
  for (const [, x, y] of cand) {
    if (out.length >= n) break;
    if (!H.canPlace(world, 'cottage_timber', x, y, 'S').ok) continue;
    const q = H.outside(H.doorOf('cottage_timber', x, y, 'S')!), st = { x: q.x, y: q.y + 1.2 };
    if (!COL.canStand(T.world, st.x, st.y)) continue;
    out.push({ x, y, side: 'S', plan: 'cottage_timber', st }); world.houses.push({ plan: 'cottage_timber', x, y, side: 'S' });
  }
  return out;
}

/* ---------- the audit after a run (the database, read while the bots are gone) ----------
   1. gold: the money supply by the journal equals the gold that exists (auditSupply), compared with the same audit at the start, so
      drift a hosted realm already had is not blamed on this run; the bots' own characters are checked holder by holder;
   2. place: no item id twice (game.items, house items, the ground), no empty stack (invariants.ts check 1);
   3. once: no retry key on two journal rows (invariants.ts check 4);
   4. goods: spyglasses (a tool no creature drops, no shop needs and no role uses up: the trade bots swap them, the housers store them in
      a secure container) exist as the journal says, against the start;
   5. reload: every bot's character loads again (the runner reconnects each one and waits for its welcome).
   What the population put in packs before a bot's first login (tools and a stake) is journaled as a source (op 'loadbot.seed') for gold,
   and counted for the goods, so the audit stays exact. */
export interface AuditStart { at: string; drift: number; holdersOff: string[]; goods: Record<string, number>; items: number }
export const AUDIT_GOODS = ['spyglass'];
export async function auditStart(db: pg.Pool, realm: string): Promise<AuditStart> {
  const a = await auditSupply(db as any, realm), s = await snapshot(db, realm, AUDIT_GOODS);
  return { at: new Date().toISOString(), drift: a.drift, holdersOff: a.holdersOff.map((h: any) => h.holder), goods: s.goods, items: s.items };
}
export async function auditEnd(db: pg.Pool, realm: string, start: AuditStart, o: { bots: string[]; seededGoods: Record<string, number> }) {
  const fails: string[] = [];
  const goodsAtStart: Record<string, number> = {}; for (const d of AUDIT_GOODS) goodsAtStart[d] = (start.goods[d] || 0) + (o.seededGoods[d] || 0);
  const c = await check(db, realm, { defs: AUDIT_GOODS, goodsAtStart, acked: [] });
  const a = await auditSupply(db as any, realm);
  const bots = new Set(o.bots), was = new Set(start.holdersOff);
  const botsOff = a.holdersOff.filter((h: any) => bots.has(h.holder) && !was.has(h.holder));
  for (const v of c.violations) {
    if (v.check === 'gold') continue;   // judged below against the start (a hosted realm may carry old drift)
    if (v.check === 'goods') { fails.push(`goods: ${JSON.stringify(v.detail)}`); continue; }
    fails.push(`${v.check}: ${JSON.stringify(v.detail).slice(0, 400)}`);
  }
  if (a.drift !== start.drift) fails.push(`gold: the supply drifted by ${a.drift - start.drift} during the run (drift ${start.drift} → ${a.drift}; supply ${a.supply}, exists ${a.exists})`);
  if (botsOff.length) fails.push(`gold: ${botsOff.length} bot characters hold other gold than their journal says: ${JSON.stringify(botsOff.slice(0, 5))}`);
  const dupIds = (await db.query(`select id, count(*)::int as n from (select i.id::text as id from game.items i join game.characters ch on ch.id = i.character_id where ch.realm_id = $1
    union all select hi.id::text from game.house_items hi join game.houses h on h.id = hi.house_id where h.realm_id = $1) x group by id having count(*) > 1 limit 10`, [realm])).rows;
  if (dupIds.length) fails.push(`duplicate item ids: ${JSON.stringify(dupIds)}`);
  return { ok: !fails.length, fails, gold: { supply: a.supply, exists: a.exists, driftStart: start.drift, driftEnd: a.drift, journalRows: a.transactions, botHoldersOff: botsOff.length },
    items: { start: start.items, end: c.snap.items, groundStacks: c.snap.groundStacks }, goods: c.snap.goods, goodsExpected: goodsAtStart, violations: c.violations.length };
}
