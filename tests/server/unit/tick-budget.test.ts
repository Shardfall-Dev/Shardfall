/* Tick budget (crowd tick): the 200-player crowd of the load test (tests/server/load/bots.ts, SCENARIO=crowd: 200 characters and 600
   dropped piles at Saltmarsh Quay, creatures and the town around them) played in process, without sockets or a database, so CI
   catches a system that makes the world tick slow. The world tick is 50 ms; the load test's ceiling for the whole tick with sockets
   is 15 ms on average. Machines differ (a CI runner is slower than a developer machine, and other suites run beside this one), so
   the ceilings are not in milliseconds but in yardsticks: the time the same process takes, between the same ticks, for a plain walk
   over every body near every character of a fixed synthetic crowd (independent of server/data, warmed up first). The times are printed for the record. TICK_BUDGET_SCALE (default 1) widens or narrows
   every ceiling. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const BOTS = 200, PILES = 600, WARM = 40, TICKS = 120, SCALE = +(process.env.TICK_BUDGET_SCALE || 1);
/* per tick, averaged over the measured ticks, in yardsticks (below): the whole step, the interest scan, and every other system.
   Measured at v0.242: step 0.95, interest 0.77, the next system (creatures, movement) 0.06 alone, and up to 1.09 / 0.90 with the other
   unit suites running beside it; before the cell snapshots the step was 1.6 and the interest scan 1.4, so either would fail here. */
const BUDGET = { step: 1.45, interest: 1.2, other: 0.25 };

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
  for (let i = 0; i < 40; i++) yard();
  let stepMs = 0, yardMs = 0;
  for (let t = WARM; t < WARM + TICKS; t++) { walk(t); let t0 = performance.now(); w.step(); stepMs += performance.now() - t0; t0 = performance.now(); yard(); yardMs += performance.now() - t0; }
  assert.ok(sink > 0);
  const per: Record<string, number> = {};
  for (const [k, s] of Object.entries(w.metrics.snapshot().tick.systems as Record<string, { totalMs: number }>)) per[k] = +((s.totalMs - (base[k] || 0)) / TICKS).toFixed(3);
  const step = +(stepMs / TICKS).toFixed(3), unit = yardMs / TICKS;
  console.log('tick budget:', JSON.stringify({ step, yardstick: +unit.toFixed(3), systems: Object.fromEntries(Object.entries(per).sort((x, y) => y[1] - x[1])), sentPerTick: Math.round(sent / (WARM + TICKS)), minKnown: seen }));
  assert.ok(seen > PILES, `every bot sees the crowd and the piles (${seen} bodies)`);
  const over: string[] = [];
  const lim = (x: number) => +(x * unit * SCALE).toFixed(3);
  if (step > lim(BUDGET.step)) over.push(`the world step: ${step} ms a tick (budget ${lim(BUDGET.step)} ms, ${BUDGET.step} yardsticks)`);
  for (const [k, ms] of Object.entries(per)) { const b = k === 'interest' ? BUDGET.interest : BUDGET.other; if (ms > lim(b)) over.push(`${k}: ${ms} ms a tick (budget ${lim(b)} ms, ${b} yardsticks)`); }
  assert.deepEqual(over, [], 'over the tick budget');
});
