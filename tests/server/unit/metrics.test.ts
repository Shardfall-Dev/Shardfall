/* Server health metrics (MP-03-02): percentiles, tick and per-system timing from the real world loop, database timing on a fake pool. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Metrics, Ring } from '../../../server/src/metrics';
import { World } from '../../../server/src/world/world';

test('ring: percentiles over a rolling window, oldest samples fall out', () => {
  const r = new Ring(100); for (let i = 1; i <= 100; i++) r.add(i);
  let s = r.stats(); assert.equal(s.n, 100); assert.equal(s.max, 100); assert.equal(s.p50, 51); assert.equal(s.p95, 96); assert.equal(s.p99, 100); assert.equal(s.avg, 50.5);
  for (let i = 0; i < 100; i++) r.add(1); s = r.stats(); assert.equal(s.max, 1); assert.equal(r.over(0.5), 1); assert.equal(r.over(1), 0);
  assert.deepEqual(new Ring(10).stats(), { n: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 });
});

test('metrics: tick overruns, systems, commands, rejects (capped), bytes', () => {
  const m = new Metrics(); m.tick(10, 0); m.tick(60, 3); m.tick(20, 1); m.system('move', 2); m.system('move', 4); m.command('move', 0.5); m.command('hello', 30);
  m.reject('rate_limited'); m.reject('rate_limited'); for (let i = 0; i < 100; i++) m.reject('code' + i); m.in(100); m.out(250); m.out(50);
  const s = m.snapshot() as any;
  assert.equal(s.tick.ticks, 3); assert.equal(s.tick.overruns, 1); assert.equal(s.tick.maxMs, 60); assert.equal(s.tick.window.max, 60); assert.equal(s.tick.lateness.max, 3);
  assert.equal(s.tick.systems.move.calls, 2); assert.equal(s.tick.systems.move.totalMs, 6); assert.equal(s.tick.systems.move.msPerTick, 2);
  assert.equal(s.commands.byType.hello.maxMs, 30); assert.equal(s.commands.rejects.rate_limited, 2); assert.ok(Object.keys(s.commands.rejects).length <= 65); assert.ok(s.commands.rejects.other > 0);
  assert.equal(s.net.bytesOut, 300); assert.equal(s.net.msgsOut, 2); assert.equal(s.net.bytesIn, 100); assert.equal(s.eventLoop, null);
  assert.ok(m.summary().tickP99Ms === 60);
});

test('metrics: event loop delay, GC and memory are read once started', async () => {
  const m = new Metrics().start(); await new Promise(r => setTimeout(r, 40)); const t = Date.now(); while (Date.now() - t < 60) { /* block the loop */ } await new Promise(r => setTimeout(r, 30));
  const s = m.snapshot() as any; m.stop(); assert.ok(s.eventLoop.maxMs >= 30 && s.eventLoop.p50Ms < 15, 'blocked loop shows up: ' + JSON.stringify(s.eventLoop)); assert.ok(s.memory.rssMB > 0); assert.ok(s.gc.count >= 0);
});

test('world loop feeds the metrics: ticks, lateness, and each guarded system', async () => {
  const w = new World(null); w.start(); await new Promise(r => setTimeout(r, 400)); w.stop();
  const s = w.metrics.snapshot() as any; assert.ok(s.tick.ticks >= 4, 'ticks ' + s.tick.ticks); assert.equal(s.tick.ticks, w.stats.ticks);
  assert.ok(s.tick.window.n >= 4 && s.tick.window.max < 50); assert.ok(s.tick.lateness.n >= 4);
  const before = (w.metrics.snapshot() as any).tick.systems.probe?.calls ?? 0; w.guard('probe', () => {}); w.guard('probe', () => { throw new Error('x'); }); w.onError = () => {};
  assert.equal((w.metrics.snapshot() as any).tick.systems.probe.calls, before + 2, 'a failing system is timed too');
});

test('metrics: database queries are timed, errors counted, pool and client both', async () => {
  const handlers: Record<string, (c: any) => void> = {};
  const client = { query: async (q: string) => { if (q === 'bad') throw new Error('boom'); await new Promise(r => setTimeout(r, 5)); return { rows: [] }; } };
  const pool = { ...client, totalCount: 3, idleCount: 1, waitingCount: 0, on: (e: string, f: (c: any) => void) => { handlers[e] = f; } };
  const m = new Metrics(); m.watchDb(pool); m.watchDb(pool);   // idempotent
  await pool.query('select 1'); handlers.connect(client); await client.query('select 2'); await assert.rejects(pool.query('bad'));
  const s = m.snapshot() as any; assert.equal(s.db.queries, 3); assert.equal(s.db.errors, 1); assert.ok(s.db.latency.max >= 4); assert.deepEqual(s.db.pool, { total: 3, idle: 1, waiting: 0 });
});

test('metrics: save queue depth, oldest age, wait and run times, failures', async () => {
  const m = new Metrics(); let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const a = m.saveJob(async () => { await gate; return 1; }), b = m.saveJob(async () => { throw new Error('nope'); });
  let q = (m.snapshot() as any).saveQueue; assert.equal(q.depth, 2); await new Promise(r => setTimeout(r, 15)); q = (m.snapshot() as any).saveQueue; assert.ok(q.oldestAgeMs >= 10);
  const pa = a(); release(); assert.equal(await pa, 1); await assert.rejects(b());
  q = (m.snapshot() as any).saveQueue; assert.equal(q.depth, 0); assert.equal(q.oldestAgeMs, 0); assert.equal(q.completed, 1); assert.equal(q.failed, 1); assert.equal(q.waitMs.n, 2); assert.ok(q.waitMs.max >= 10);
});

/* 24 h staging soak follow-up: a soak sample shows each system's worst call of the last minute or two, not only since the start,
   and what the world holds (GET /api/metrics `world`), so a slow drift shows which system and which collection */
test('metrics: a system\'s recent worst call turns over each minute of ticks; the world reports its sizes', () => {
  const m = new Metrics(); m.system('creatures', 30); for (let i = 0; i < 1200; i++) m.tick(1, 0);
  m.system('creatures', 2); let s = (m.snapshot() as any).tick.systems.creatures;
  assert.equal(s.maxMs, 30); assert.equal(s.recentMaxMs, 30, 'the minute before still counts');
  for (let i = 0; i < 1200; i++) m.tick(1, 0); m.system('creatures', 3); s = (m.snapshot() as any).tick.systems.creatures;
  assert.equal(s.maxMs, 30); assert.equal(s.recentMaxMs, 3, 'two minutes on, the old worst call has turned over');
  const w = new World(null); const sz = (w.metrics.snapshot() as any).world;
  assert.ok(sz && typeof sz === 'object'); assert.equal(sz['gridDead*'], 0); assert.equal(sz['creatures*'], 0); assert.ok(!('actors' in sz), 'empty collections are left out');
});

/* tick cost (200 players, 2026-12-18): the per-character systems (move, fight, magic, interest) are timed once a pass, each character
   still in its own try; the socket flush at the end of the tick is timed as 'send' (it was the largest share of the tick that
   /api/metrics did not show) */
test('guardEach: one timing a pass, every character in order, a failing one undone and counted while the rest go on', () => {
  const w = new World(null); w.onError = () => {}; const actors = (w as any).actors as Map<string, any>;
  for (const id of ['a', 'b', 'c', 'd']) actors.set(id, { characterId: id });
  const ran: string[] = [], undone: string[] = []; const e0 = w.stats.errors;
  w.guardEach('probeEach', a => { ran.push(a.characterId); if (a.characterId === 'b') throw new Error('b fails'); }, a => { undone.push(a.characterId); });
  assert.deepEqual(ran, ['a', 'b', 'c', 'd']); assert.deepEqual(undone, ['b']); assert.equal(w.stats.errors, e0 + 1);
  w.guardEach('probeEach', a => { if (a.characterId === 'c') throw new Error('c fails'); }, () => { throw new Error('undo fails too'); });
  assert.equal(w.stats.errors, e0 + 2, 'a failing undo is swallowed as in guard');
  assert.equal((w.metrics.snapshot() as any).tick.systems.probeEach.calls, 2, 'timed once a pass, not once a character');
});

test('the tick\'s flush is timed as the send system, and a failing flusher does not stop the others', () => {
  const w = new World(null); let n = 0; const quiet = console.error; console.error = () => {};
  try { w.onFlush(() => { n++; throw new Error('a socket failed'); }); w.onFlush(() => { n++; }); w.step(); w.step(); } finally { console.error = quiet; }
  assert.equal(n, 4); const s = (w.metrics.snapshot() as any).tick.systems.send; assert.equal(s.calls, 2); assert.ok(s.totalMs >= 0);
});
