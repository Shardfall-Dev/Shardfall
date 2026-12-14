/* QA #506 campaign 4 / QA-025: where treasure maps point, swept over the real exported world (server side).
   For every seed it runs the server's own mapSpot (server/src/world/treasure.ts) against the world the server loads
   (server/data/world.bin.gz, resources.json pockets, the realm's protected ground) and classifies the spot:
     fallback    — no spot: before QA-025 the fixed (300, 300) after 400 failed tries, since then mapSpot gives null (no map);
     invalid     — the spot fails a rule a map keeps (treasure.ts spotFault: off the map, not standable, a stair, a dungeon level,
                   protected ground, a doorway), counted by rule in faults;
     storey      — on an upper floor or in the storey pockets' sea (shared housing mask reason 'pocket' outside the dungeon levels);
     island      — on the old Saltmarsh island (housing mask reason 'island'), reached by the ferry: counted apart, not a fault;
     unreached   — standable but not reachable on foot (8-neighbour walk over canStand tile centres plus stair links) from any
                   town shrine; reachable only by sea, or not at all;
     ok          — the rest.
   A map's spot depends only on its seed, never on its level, so the sweep draws N seeds per level the way the game does
   (seed = floor(rng() * 1e9) from a seeded stream per level) and reports each level apart.
   usage: node --import tsx tools/qa/treasure_sweep.ts [seedsPerLevel=100000] [streamSeed=506] [--json out.json] [--spots offline.json]
   (--spots: classify the offline game's spots from tools/qa/treasure_sweep_offline.py instead of running mapSpot) */
import path = require('node:path');
import fs = require('node:fs');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { loadEconomy } from '../../server/src/world/economy';
import { loadResources } from '../../server/src/world/gather';
import { loadHousingMask } from '../../server/src/world/housing';
import { inPocket } from '../../server/src/world/travel';
import { mapSpot, mulberry, spotFault } from '../../server/src/world/treasure';
const FALLBACK = { x: 300, y: 300 };   // where game.js newTreasureMap / treasure.ts mapSpot pointed before QA-025 when 400 tries failed
import { World } from '../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..');
const args = process.argv.slice(2), jsonAt = args.indexOf('--json'), jsonOut = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
const spotsAt = args.indexOf('--spots'), spotsIn = spotsAt >= 0 ? args.splice(spotsAt, 2)[1] : null;   // classify the offline game's spots (treasure_sweep_offline.py) instead
const N = Number(args[0] || 100000), STREAM = Number(args[1] || 506);
const t0 = Date.now();
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), ECO = loadEconomy(ROOT, T.hash), RES = loadResources(ROOT, T.hash);
const HM = loadHousingMask(ROOT, T.hash), SF = adapter.load().SF;
const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES } as any);
const POP = w.openRealm('realm', false)!;
const W = T.world, prot = (x: number, y: number) => POP.prot(x, y), pockets = RES.pockets;

/* on-foot reach from every town shrine: tile centres, 8 neighbours (a diagonal only when both sides are standable), stair links */
const reach = new Uint8Array(W.W * W.H);
{
  const q: number[] = [], st = (x: number, y: number) => x >= 0 && y >= 0 && x < W.W && y < W.H && COL.canStand(W, x + .5, y + .5);
  const shrines = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'world.json'), 'utf8')).shrines as { x: number; y: number }[];
  const seedAt = (x: number, y: number) => { const n = COL.nearestStand(W, x + .5, y + .5, 6); if (n) { const k = Math.floor(n.y) * W.W + Math.floor(n.x); if (!reach[k]) { reach[k] = 1; q.push(k); } } };
  for (const s of shrines) seedAt(s.x, s.y);
  while (q.length) {
    const k = q.pop()!, x = k % W.W, y = (k - x) / W.W;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy, nk = ny * W.W + nx;
      if (nx < 0 || ny < 0 || nx >= W.W || ny >= W.H || reach[nk]) continue;
      if (dx && dy && !(st(x + dx, y) && st(x, y + dy))) continue;
      if (!st(nx, ny)) continue; reach[nk] = 1; q.push(nk);
    }
    const s = COL.stairAt(W, x + .5, y + .5) as any;
    if (s) { const tx = Math.floor(s[2]), ty = Math.floor(s[3]), n = COL.nearestStand(W, tx + .5, ty + .5, 3); if (n) { const nk = Math.floor(n.y) * W.W + Math.floor(n.x); if (!reach[nk]) { reach[nk] = 1; q.push(nk); } } }
  }
}
const tReach = Date.now();
type Row = { level: number; seeds: number; fallback: number; invalid: number; storey: number; island: number; unreached: number; ok: number; examples: Record<string, number[]>; faults: Record<string, number> };
const rows: Row[] = [];
const fallbackValid = !spotFault(W, pockets, prot, FALLBACK.x, FALLBACK.y);
const OFF = spotsIn ? JSON.parse(fs.readFileSync(spotsIn, 'utf8')) : null;
for (let lvl = 1; lvl <= 5; lvl++) {
  const r: Row = { level: lvl, seeds: 0, fallback: 0, invalid: 0, storey: 0, island: 0, unreached: 0, ok: 0, examples: {}, faults: {} };
  const rng = mulberry(STREAM * 10 + lvl), ex = (k: string, seed: number) => { const l = r.examples[k] || (r.examples[k] = []); if (l.length < 5) l.push(seed); };
  const list: { seed: number; x: number; y: number; fallback: boolean }[] = [];
  if (OFF) { for (const o of OFF.spots) if (o.level === lvl) list.push({ seed: o.seed, x: o.x, y: o.y, fallback: !!o.fallback || o.x < 0 || (o.x === FALLBACK.x && o.y === FALLBACK.y && !!spotFault(W, pockets, prot, o.x, o.y)) }); }
  else for (let i = 0; i < N; i++) {
    const seed = Math.floor(rng() * 1e9), at = mapSpot(seed, W, pockets, prot);
    list.push({ seed, x: at ? at.x : -1, y: at ? at.y : -1, fallback: !at || (at.x === FALLBACK.x && at.y === FALLBACK.y && !!spotFault(W, pockets, prot, at.x, at.y)) });
  }
  for (const at of list) {
    const seed = at.seed; r.seeds++;
    if (at.fallback) { r.fallback++; ex('fallback', seed); continue; }
    { const f = spotFault(W, pockets, prot, at.x, at.y); if (f && f !== 'sealed') { r.invalid++; r.faults[f] = (r.faults[f] || 0) + 1; ex('invalid', seed); continue; } }
    const why = H.reasonName(HM.mask[at.y * HM.W + at.x]);
    if (why === 'pocket' && !inPocket(pockets, at.x, at.y)) { r.storey++; ex('storey', seed); continue; }
    if (!reach[at.y * W.W + at.x]) { r.unreached++; ex('unreached', seed); continue; }
    if (why === 'island') { r.island++; continue; }   // the old Saltmarsh island: reached by the ferry, counted apart, not a fault
    r.ok++;
  }
  rows.push(r);
}
/* the walkable patch round an example spot (4 neighbours, capped), to tell a sealed islet from a gap in the walk above */
const patch = (x: number, y: number, cap = 20000) => { const seen = new Set<number>([y * W.W + x]), q = [y * W.W + x];
  while (q.length && seen.size < cap) { const k = q.pop()!, cx = k % W.W, cy = (k - cx) / W.W; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy, nk = ny * W.W + nx; if (nx < 0 || ny < 0 || nx >= W.W || ny >= W.H || seen.has(nk) || !COL.canStand(W, nx + .5, ny + .5)) continue; seen.add(nk); q.push(nk); } }
  return seen.size; };
const explain: Record<string, any[]> = {};
for (const r of rows) for (const [k, l] of Object.entries(r.examples)) for (const seed of l) { const o = OFF && OFF.spots.find((q: any) => q.seed === seed && q.level === r.level), at: any = o ? { x: o.x, y: o.y } : mapSpot(seed, W, pockets, prot); if (!at || at.x < 0) continue; (explain[k] || (explain[k] = [])).push({ level: r.level, seed, x: at.x, y: at.y, tile: (W as any).tiles[at.y * W.W + at.x], patch: patch(at.x, at.y) }); }
const out = { tool: 'tools/qa/treasure_sweep.ts', mode: OFF ? `offline (${OFF.build} newTreasureMap)` : 'online (server mapSpot)', node: process.version, seedsPerLevel: N, streamSeed: STREAM, world: T.hash, fallbackPoint: FALLBACK, fallbackPointValid: fallbackValid, reachableTiles: reach.reduce((a, b) => a + b, 0), ms: { load: tReach - t0, sweep: Date.now() - tReach }, rows, explain };
console.log(JSON.stringify(out, null, 1));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');
