/* Tick budget (crowd tick): the 200-player crowd of the load test (tests/server/load/bots.ts, SCENARIO=crowd: 200 characters and 600
   dropped piles at Saltmarsh Quay, creatures and the town around them) played in process, without sockets or a database, so CI
   catches a system that makes the world tick slow. The world tick is 50 ms; the load test's ceiling for the whole tick with sockets
   is 15 ms on average. Machines differ (a CI runner is slower than a developer machine, and other suites run beside this one), so
   the ceilings are not in milliseconds but in yardsticks: the time the same process takes, between the same ticks, for two fixed
   synthetic scans of a fixed synthetic crowd (independent of server/data, warmed up first): a plain walk over every body near every
   character, and the same crowd read the way the interest step reads it today (cell snapshots in plain arrays). The times are
   printed for the record, with the runner's CPU. TICK_BUDGET_SCALE (default 1) widens or narrows every ceiling.
   Why two sticks and CPU time (2026-12-13, after #458 #459 #460 failed by 1 %): over 118 CI runs the step read 0.85 to 1.61 walks on
   the same code. A fifth of the runners walked the old stick about 30 % faster while the step took as long (step/walk 1.42 there, 1.10
   on the rest), and a tick that lost the CPU to the unit files `node --test` runs beside this one counted whole. Now the step and the
   sticks are taken in CPU time of this process (timing.ts cpuMs), and the stick has a part shaped like the step's own scan. Locally,
   with the other unit files running beside it, the spread of the step reading fell from 8.8 % to 5.1 % (worst run 1.27 → 1.16 of the
   median). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { cpuMs } from './timing';
import os = require('node:os');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const BOTS = 200, PILES = 600, WARM = 40, TICKS = 120, SCALE = +(process.env.TICK_BUDGET_SCALE || 1);
/* per tick, averaged over the measured ticks, in yardsticks (above): the whole step (CPU), the interest scan, and every other system.
   Measured 2026-12-13 on a 4-core cloud box: step 0.46 alone, 0.52 with the other unit suites beside it (worst of 30: 0.60); interest
   0.32 / 0.36 (worst 0.45); the next system (creatures) 0.04 (worst 0.065). CI read about 1.2 times the box with the old stick. Before
   the cell snapshots the step cost about 1.7 times what it does now, so a regression of that size fails here. */
const BUDGET = { step: 0.85, interest: 0.65, other: 0.14 };

test('tick budget: the 200-player crowd steps within its budget, system by system', () => {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value); const ctx = MV.ctxFor(SF, R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i))));
  const w = new World(T, { creatures: { data: loadPopulation(ROOT, T), sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  let sent = 0; w.setSink(() => { sent++; });
  w.openRealm('anniabreen'); const sp = T.spawns.quay;
  let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0, made = 0; made < PILES && i < PILES * 20; i++) {   // the load test's piles: a spiral around the spawn
    const a = i * 2.399963, r = 2 + 24 * Math.sqrt((i % PILES) / PILES), x = sp.x + Math.cos(a) * r, y = sp.y + Math.sin(a) * r;
    if (!COL.canStand(T.world, x, y)) continue;
    (w as any).addRemains('anniabreen', { name: 'dropped items', items: [{ id: 'gold', qty: 1 }], x, y, sect: 0, life: 3600, pile: true }); made++;
  }
  const bots: { a: Actor; dir: number }[] = [];
  for (let i = 0; i < BOTS; i++) {
    const id = 'bot' + i, info = { characterId: id, name: 'Bot' + i, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} };
    bots.push({ a: w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info, position: { x: sp.x, y: sp.y }, stam: 50, ctx, ch: R.characterFromRows({ name: 'Bot' + i, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, []) }).actor, dir: rnd() * 6.283 });
  }
  const walk = (t: number) => { for (const o of bots) { if (rnd() < .05) o.dir += (rnd() - .5) * 2; w.input(o.a.characterId, [{ s: 2 * t, x: Math.cos(o.dir), y: Math.sin(o.dir), w: 1, r: rnd() < .3 }, { s: 2 * t + 1, x: Math.cos(o.dir), y: Math.sin(o.dir), w: 1, r: false }] as any); } };
  for (let t = 0; t < WARM; t++) { walk(t); w.step(); }   // the first view (paced, 40 bodies a tick) and the JIT warm up
  const seen = Math.min(...bots.map(o => o.a.known.size));   // after the first view: the whole crowd (the bots then spread out)
  const before = (w.metrics.snapshot().tick.systems as Record<string, { totalMs: number }>); const base: Record<string, number> = {};
  for (const [k, s] of Object.entries(before)) base[k] = s.totalMs;
  /* the yardstick: the same machine's time for a plain walk over every body near every character (the scan the interest step did
     before its cell snapshots), taken tick by tick between the steps so that a slow or busy machine slows both alike. It runs on a FIXED
     synthetic crowd built here (the same 200 characters and 1,400 other bodies every time, in four cells, every character knowing all),
     never on the server's data: the world files (colliders, spawners) must not change what the stick measures, which they did when it
     walked the real grid. It is warmed up before the measured ticks so the JIT has settled. */
  const grid: Map<number, Set<any>> = new Map(); let sink = 0; const yb: any[] = [];
  for (let i = 0; i < 1600; i++) { const o: any = { kind: i < 200 ? 'player' : 'creature', realmId: 'r', hidden: false, changed: i % 3 === 0, s: { x: 8 + (i * 7) % 29, y: 8 + (i * 13) % 29 }, known: null };
    yb.push(o); const k = Math.floor(o.s.y / 16) * 4096 + Math.floor(o.s.x / 16); (grid.get(k) || grid.set(k, new Set()).get(k)!).add(o); }
  const all = new Set(yb); for (let i = 0; i < 200; i++) yb[i].known = all;
  const yard = () => { for (let i = 0; i < 200; i++) { const a = yb[i], cx = Math.floor(a.s.x / 16), cy = Math.floor(a.s.y / 16);
    for (let gy = cy - 3; gy <= cy + 3; gy++) for (let gx = cx - 3; gx <= cx + 3; gx++) { const g = grid.get(gy * 4096 + gx); if (g) for (const o of g) {
      if (o === a || o.realmId !== a.realmId || ((o.kind === 'player' || o.kind === 'creature') && o.hidden)) continue; const d2 = (o.s.x - a.s.x) ** 2 + (o.s.y - a.s.y) ** 2; if (d2 <= 2500 && a.known.has(o)) sink += o.changed ? 2 : 1; } } } };
  /* the second stick: the same crowd scanned the way the interest step scans since its cell snapshots (#417): each cell copied once
     into plain arrays, then every character reads positions, slots and ids from those arrays, compares them with its known slots and
     pushes what it found (a fresh array for a moved body, a pair for a new one). A runner whose CPU walks a Set faster than it reads
     arrays (CI, #458 #459 #460: a fifth of the runs read the walk 30 % short while the step took as long) is measured by this one. */
  for (let i = 0; i < yb.length; i++) yb[i].slot = i;
  const kslots: Int32Array[] = []; for (let i = 0; i < 200; i++) { const k = new Int32Array(1600).fill(-1); for (let j = 0; j < 1600; j++) if ((i + j) % 5) k[j] = j; kslots.push(k); }
  const cells = [...grid.entries()].map(([key, g]) => ({ key, g, n: 0, body: [] as any[], slot: [] as number[], x: [] as number[], y: [] as number[], realm: [] as string[], moved: [] as boolean[] }));
  const cellOf = new Map(cells.map(c => [c.key, c]));
  const scan = () => {
    for (const c of cells) { let n = 0; for (const o of c.g) { if ((o.kind === 'player' || o.kind === 'creature') && o.hidden) continue; c.body[n] = o; c.slot[n] = o.slot; c.x[n] = o.s.x; c.y[n] = o.s.y; c.realm[n] = o.realmId; c.moved[n] = o.changed; n++; } c.n = n; }
    for (let i = 0; i < 200; i++) { const a = yb[i], at = kslots[i], cx = Math.floor(a.s.x / 16), cy = Math.floor(a.s.y / 16); const moves: number[][] = [], fresh: [number, any][] = [];
      for (let gy = cy - 3; gy <= cy + 3; gy++) for (let gx = cx - 3; gx <= cx + 3; gx++) { const c = cellOf.get(gy * 4096 + gx); if (!c) continue;
        for (let j = 0; j < c.n; j++) { const sl = c.slot[j]; if (sl === a.slot || c.realm[j] !== a.realmId) continue; const dx = c.x[j] - a.s.x, dy = c.y[j] - a.s.y, d2 = dx * dx + dy * dy; if (d2 > 2500) continue;
          if (at[sl] === sl) { if (c.moved[j]) moves.push([sl, c.x[j], c.y[j]]); } else fresh.push([d2, c.body[j]]); } }
      sink += moves.length + fresh.length; } };
  for (let i = 0; i < 40; i++) { yard(); scan(); }
  /* every measured tick: the step, then both sticks; the step and the sticks in CPU time of this process (timing.ts cpuMs), so a tick
     that waited while the other unit files had the CPU does not count; the systems in the world's own metrics (wall clock, as the
     server reports them), against the sticks' wall time */
  let stepCpu = 0, stepWall = 0, stickCpu = 0, stickWall = 0, walkWall = 0, scanWall = 0;
  for (let t = WARM; t < WARM + TICKS; t++) {
    walk(t);
    let c0 = cpuMs(), w0 = performance.now(); w.step(); stepCpu += cpuMs() - c0; stepWall += performance.now() - w0;
    c0 = cpuMs(); w0 = performance.now(); yard(); const w1 = performance.now(); scan(); stickCpu += cpuMs() - c0; const w2 = performance.now();
    walkWall += w1 - w0; scanWall += w2 - w1; stickWall += w2 - w0;
  }
  assert.ok(sink > 0);
  const per: Record<string, number> = {};
  for (const [k, s] of Object.entries(w.metrics.snapshot().tick.systems as Record<string, { totalMs: number }>)) per[k] = +((s.totalMs - (base[k] || 0)) / TICKS).toFixed(3);
  const r3 = (x: number) => +x.toFixed(3), unit = stickWall / TICKS, stepY = stepCpu / stickCpu;
  console.log('tick budget:', JSON.stringify({ step: r3(stepWall / TICKS), yardstick: r3(unit), stepCpu: r3(stepCpu / TICKS), yardstickCpu: r3(stickCpu / TICKS), sticks: { walk: r3(walkWall / TICKS), scan: r3(scanWall / TICKS) },
    yardsticks: { step: r3(stepY), interest: r3((per.interest || 0) / unit) }, cpu: (os.cpus()[0] || { model: '?' }).model.trim(),
    systems: Object.fromEntries(Object.entries(per).sort((x, y) => y[1] - x[1])), sentPerTick: Math.round(sent / (WARM + TICKS)), minKnown: seen }));
  assert.ok(seen > PILES, `every bot sees the crowd and the piles (${seen} bodies)`);
  const over: string[] = [];
  const lim = (x: number) => r3(x * SCALE);
  if (stepY > lim(BUDGET.step)) over.push(`the world step: ${r3(stepCpu / TICKS)} ms of CPU a tick, ${r3(stepY)} yardsticks (budget ${lim(BUDGET.step)})`);
  for (const [k, ms] of Object.entries(per)) { const b = k === 'interest' ? BUDGET.interest : BUDGET.other; if (ms > lim(b) * unit) over.push(`${k}: ${ms} ms a tick (budget ${r3(lim(b) * unit)} ms, ${lim(b)} yardsticks)`); }
  assert.deepEqual(over, [], 'over the tick budget');
});
