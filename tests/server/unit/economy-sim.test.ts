/* MP-06-03: the seeded economy simulation (tests/server/economy/sim.ts, docs/server/ECONOMY_SIM.md) on a short run: half a game day (an
   hour of world time) of the real world with ten characters, every hour's books balanced against the journal, the D-03 purse bounds held, the same seed
   giving the same report, and the audit catching gold that appears without a journal row. The 30-day run is `npm run test:economy`. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runEconomySim } from '../economy/sim';

test('half a game day: the journal explains every coin, the shops stay within D-03, and the run is the same for the same seed', async () => {
  const a = await runEconomySim({ seed: 3, days: .5, bots: 10, online: 5 });
  assert.deepEqual(a.checks.violations, [], 'no violations'); assert.equal(a.worldErrors, 0);
  assert.ok(a.checks.hours >= 2, 'audited every hour and at the end');
  const d = a.days[0]; assert.equal(a.days.length, 1);
  assert.ok(d.acts.kills > 20 && d.acts.sales > 0 && d.acts.ore > 0, 'the characters hunted, mined and sold: ' + JSON.stringify(d.acts));
  assert.ok((a.totals.sources.loot || 0) > 0 && (a.totals.sources.shop_sell || 0) > 0 && (a.totals.sinks.shop_buy || 0) < 0, 'loot and sales are sources, purchases a sink');
  assert.ok((a.totals.sources.shop_sell || 0) <= a.shops * 1150 - (a.totals.sinks.shop_buy || 0), 'the shops paid within their purses');
  assert.ok(a.creatures > 1000 && a.shops > 40);
  assert.ok(d.purses.total > 0 && d.market.priceIndex > .8 && d.market.priceIndex < 1.6);
  /* gold sinks (2026-12-12): full play wears kit out and mends it at a keeper (the 'repair' sink), and archers and mages use up what they buy */
  assert.ok((a.totals.sinks.repair || 0) < 0 && d.acts.repairs > 0, 'paid repairs: ' + JSON.stringify(a.totals.sinks));
  if (a.totals.styles.archer) assert.ok(d.acts.arrows > 0, 'archers shoot arrows'); if (a.totals.styles.mage) assert.ok(d.acts.casts > 0, 'mages burn reagents');
  assert.ok(a.totals.recurringShare > 0 && a.totals.recurringShare <= a.totals.sinkShare);
  const b = await runEconomySim({ seed: 3, days: .5, bots: 10, online: 5 });
  assert.equal(b.digest, a.digest, 'seeded: the same report');
});

test('the audit is not blind: gold that appears without a journal row is reported', async () => {
  const r = await runEconomySim({ seed: 4, days: .25, bots: 6, online: 3, leak: 77 });
  assert.ok(r.checks.violations.some(v => /the journal's supply/.test(v)), r.checks.violations.join('\n'));
  assert.ok(r.checks.violations.some(v => /Sim001 holds/.test(v)));
});
