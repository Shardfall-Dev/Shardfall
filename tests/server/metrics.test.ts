/* Health metrics endpoint (MP-03-02): GET /api/metrics returns the snapshot, and needs the bearer token when METRICS_TOKEN is set. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers';

test('GET /api/metrics: tick, event loop, memory, database and realtime sections', async () => {
  const srv = await startServer();
  try {
    await new Promise(r => setTimeout(r, 300));
    const res = await fetch(srv.base + '/api/metrics'); assert.equal(res.status, 200);
    const m: any = await res.json();
    assert.ok(m.tick.ticks >= 3 && m.tick.window.p99 >= 0 && m.tick.budgetMs === 50, 'tick section: ' + JSON.stringify(m.tick).slice(0, 200));
    assert.ok(m.eventLoop && m.eventLoop.p99Ms >= 0); assert.ok(m.memory.rssMB > 0); assert.ok(m.gc.count >= 0);
    assert.ok(m.db.queries > 0 && m.db.latency.n > 0 && m.db.pool.total >= 1, 'the boot queries are timed');
    assert.equal(m.realtime.connections, 0); assert.equal(m.realtime.outboxLimitKB, 1024); assert.equal(m.saveQueue.depth, 0);
  } finally { await srv.close(); }
});

test('GET /api/metrics with METRICS_TOKEN needs the bearer token', async () => {
  const srv = await startServer({ METRICS_TOKEN: 'tok-' + 'x'.repeat(24) });
  try {
    assert.equal((await fetch(srv.base + '/api/metrics')).status, 401);
    assert.equal((await fetch(srv.base + '/api/metrics', { headers: { authorization: 'Bearer wrong' } })).status, 401);
    const ok = await fetch(srv.base + '/api/metrics', { headers: { authorization: 'Bearer tok-' + 'x'.repeat(24) } }); assert.equal(ok.status, 200); assert.ok((await ok.json() as any).tick);
    assert.equal((await fetch(srv.base + '/api/health')).status, 200, 'health stays open for the host check');
  } finally { await srv.close(); }
});
