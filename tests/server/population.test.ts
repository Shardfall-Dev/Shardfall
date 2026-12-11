/* MP-10-01 — a short run of the bot population (tests/server/load/population.ts) against the real server: every role does its
   job over the real gateway, nobody is disconnected, nothing throws. The ramps and soaks themselves are `npm run test:soak`
   (docs/server/LOAD_POPULATION.md); this keeps the bots honest in CI so the soak tool does not rot between soaks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer } from './helpers';
import { Population, roleOf, ROLES } from './load/population';

test('the role mix holds at every ramp stage (bots 0..n-1 keep their roles as the population grows)', () => {
  for (const n of [14, 25, 100, 250]) {
    const c: Record<string, number> = {}; for (let i = 0; i < n; i++) { const r = roleOf(i); c[r] = (c[r] || 0) + 1; }
    for (const r of ROLES) assert.ok((c[r] || 0) >= 1, `${n} bots hold a ${r}: ${JSON.stringify(c)}`);
    assert.ok(Math.abs(c.hunter / n - .35) < .05, 'hunters about 35 %');
  }
});

test('14 bots, every role, 20 s: they play, the server keeps up, nobody is dropped', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
  const sessions = srv.app.sessions;
  const pop = new Population({ base: srv.base, db: srv.db,
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `pop${i}@load.test`, app_metadata: { provider: 'email' } } } as any); return { token: s.token, csrf: s.csrf }; } },
    { seed: 3, churnSeconds: [5, 8] });
  try {
    const e0 = srv.app.world.stats.errors;
    await pop.grow(14, 7);
    assert.equal(pop.connected(), 14, 'everyone welcomed');
    await new Promise(r => setTimeout(r, 20_000));
    const t = pop.t;
    assert.equal(srv.app.world.stats.errors - e0, 0, 'no world system errors');
    assert.deepEqual(t.closed, [], 'nobody disconnected by the server');
    assert.deepEqual(t.errors, {}, 'no protocol errors: ' + JSON.stringify(t.errors));
    assert.ok(t.states > 14 * 15, 'state messages flow');
    assert.ok(t.engages >= 1, 'hunters engage creatures');
    assert.ok(t.strokes >= 1, 'miners mine: ' + JSON.stringify(t.refused));
    assert.ok(t.buys + t.sells >= 2 && t.saved >= 2, 'traders buy and sell, and the server confirms the saves');
    assert.ok(t.deposits + t.withdrawals >= 1, 'the banker banks');
    assert.ok(t.lines >= 1 && t.heard >= 1, 'talkers talk and are heard');
    assert.ok(t.reconnects >= 1 && t.welcomes > 14, 'churners leave and come back');
    const m: any = await (await fetch(srv.base + '/api/metrics')).json();
    assert.equal(m.saveQueue.failed, 0); assert.equal(m.net.slowConsumers, 0);
  } finally { await pop.stop(); await srv.close(); }
});
