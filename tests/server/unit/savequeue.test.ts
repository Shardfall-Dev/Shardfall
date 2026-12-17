/* PL-04-08: the gateway's per-key save queue (server/src/realtime/savequeue.ts): unrelated keys overlap, one key keeps its
   order, a barrier waits for everything before it and holds everything after it, lanes cap how many run, a job that needs
   more keys at its turn is queued again behind them, and idle/drain settle. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveQueue, Requeue } from '../../../server/src/realtime/savequeue';

const tick = () => new Promise<void>(r => setImmediate(r));
/* a job that records when it starts and ends and runs until released */
function gate(log: string[], name: string) {
  let open!: () => void; const opened = new Promise<void>(r => { open = r; });
  return { job: async () => { log.push('start ' + name); await opened; log.push('end ' + name); return name; }, open };
}

test('jobs on different keys run side by side', async () => {
  const q = new SaveQueue(8), log: string[] = [];
  const a = gate(log, 'a'), b = gate(log, 'b');
  const pa = q.run(['ch:1'], a.job), pb = q.run(['ch:2'], b.job);
  await tick(); await tick();
  assert.deepEqual(log, ['start a', 'start b'], 'the second character does not wait for the first');
  assert.equal(q.busy, 2);
  b.open(); assert.equal(await pb, 'b'); a.open(); assert.equal(await pa, 'a');
  assert.deepEqual(log, ['start a', 'start b', 'end b', 'end a']);
});

test('jobs on one key run one at a time in the order queued, failures included', async () => {
  const q = new SaveQueue(8), log: string[] = [];
  const jobs = [0, 1, 2, 3].map(i => gate(log, String(i)));
  const ps = jobs.map((g, i) => q.run(i === 2 ? ['ch:1', 'realm:r'] : ['ch:1'], i === 1 ? async () => { await g.job(); throw new Error('boom'); } : g.job));
  for (let i = 0; i < 4; i++) { await tick(); await tick(); assert.equal(log.filter(l => l.startsWith('start')).length, i + 1, 'only one runs'); jobs[i].open(); await ps[i].catch(() => undefined); }
  assert.deepEqual(log, ['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3']);
  await assert.rejects(ps[1], /boom/);
});

test('a job on two keys waits for both, and later jobs on either wait for it', async () => {
  const q = new SaveQueue(8), log: string[] = [];
  const a = gate(log, 'a'), b = gate(log, 'b'), pair = gate(log, 'pair'), a2 = gate(log, 'a2'), c = gate(log, 'c');
  q.run(['a'], a.job); q.run(['b'], b.job); const pp = q.run(['a', 'b', 'realm:r'], pair.job); q.run(['a'], a2.job); q.run(['c'], c.job);
  await tick(); await tick();
  assert.deepEqual(log.sort(), ['start a', 'start b', 'start c']);
  a.open(); await tick(); await tick(); assert.ok(!log.includes('start pair'), 'the pair waits for b too');
  b.open(); await tick(); await tick(); assert.ok(log.includes('start pair')); assert.ok(!log.includes('start a2'), 'a later job of a waits for the pair');
  pair.open(); await pp; await tick(); await tick(); assert.ok(log.includes('start a2'));
  a2.open(); c.open(); await q.idle();
});

test('a barrier waits for everything queued before it and holds everything after it', async () => {
  const q = new SaveQueue(8), log: string[] = [];
  const a = gate(log, 'a'), b = gate(log, 'b'), w = gate(log, 'world'), c = gate(log, 'c');
  q.run(['x'], a.job); q.run(['y'], b.job); const pw = q.barrier(w.job); const pc = q.run(['z'], c.job);
  await tick(); await tick();
  assert.deepEqual(log.sort(), ['start a', 'start b'], 'the world save waits, and so does a job on a fresh key queued after it');
  a.open(); b.open(); await tick(); await tick(); await tick();
  assert.ok(log.includes('start world')); assert.ok(!log.includes('start c'));
  w.open(); await pw; c.open(); await pc;
  assert.ok(log.indexOf('end world') < log.indexOf('start c'));
});

test('lanes cap how many run at once; the rest start as lanes free, in order', async () => {
  const q = new SaveQueue(3), log: string[] = [];
  const gs = Array.from({ length: 7 }, (_, i) => gate(log, String(i)));
  const ps = gs.map((g, i) => q.run(['ch:' + i], g.job));
  await tick(); await tick();
  assert.deepEqual(log, ['start 0', 'start 1', 'start 2']); assert.equal(q.busy, 3);
  gs[1].open(); await ps[1]; await tick(); await tick();
  assert.deepEqual(log.filter(l => l.startsWith('start')), ['start 0', 'start 1', 'start 2', 'start 3']);
  for (const g of gs) g.open(); await Promise.all(ps);
  assert.equal(q.peakRunning, 3); assert.equal(q.busy, 0);
});

test('a job that needs more keys at its turn is queued again behind them, and its caller waits for that', async () => {
  const q = new SaveQueue(8), log: string[] = [];
  const g = gate(log, 'ground'); q.run(['realm:r'], g.job);
  let turns = 0;
  const p = q.run(['ch:1'], async held => { turns++; if (!held.has('realm:r')) throw new Requeue(['ch:1', 'realm:r']); log.push('write ch:1 with the ground'); return 'ok'; });
  await tick(); await tick();
  assert.equal(turns, 1, 'its first turn came at once (nothing on ch:1)'); assert.ok(!log.includes('write ch:1 with the ground'), 'and it waits for the realm now');
  const later = q.run(['ch:1'], async () => { log.push('later ch:1'); });
  g.open(); assert.equal(await p, 'ok'); await later;
  assert.equal(turns, 2); assert.equal(q.requeued, 1);
  assert.ok(log.indexOf('end ground') < log.indexOf('write ch:1 with the ground'));
});

test('a requeue after a barrier never deadlocks with it; idle and drain settle and never reject', async () => {
  const q = new SaveQueue(2), log: string[] = [];
  const g = gate(log, 'hold'); q.run(['realm:r'], g.job);
  const p = q.run(['ch:1'], async held => { if (!held.has('realm:r')) { await tick(); throw new Requeue(['realm:r']); } return 'ok'; });
  await tick();
  const w = q.barrier(async () => { log.push('world'); });
  const bad = q.run(['ch:2'], async () => { throw new Error('db down'); });
  g.open();
  await q.drain();
  assert.equal(await p, 'ok'); await w; await assert.rejects(bad, /db down/);
  assert.equal(q.size, 0); assert.equal(q.busy, 0);
  await q.idle();   // nothing queued: settles at once
});

test('after runs before the job lets go of its keys: the next job on them sees what it recorded', async () => {
  const q = new SaveQueue(8), seen: string[] = []; let committed = 'none';
  const p1 = q.run(['realm:r'], async () => { await tick(); return 'w1'; }, ok => { committed = ok ? 'w1' : 'failed'; });
  const p2 = q.run(['realm:r'], async () => { seen.push(committed); throw new Error('db'); }, (ok, e) => { committed = ok ? 'w2' : 'w2 failed: ' + (e as Error).message; });
  const p3 = q.run(['realm:r'], async () => { seen.push(committed); });
  assert.equal(await p1, 'w1'); await assert.rejects(p2, /db/); await p3;
  assert.deepEqual(seen, ['w1', 'w2 failed: db']);
  /* a requeued job reports once, when it finally ends */
  let n = 0; const r = q.run(['ch:1'], async held => { if (!held.has('realm:r')) throw new Requeue(['realm:r']); return 1; }, () => { n++; });
  assert.equal(await r, 1); assert.equal(n, 1);
});
