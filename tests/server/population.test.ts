/* MP-10-01 — a short run of the bot population (tests/server/load/population.ts) against the real server: every role does its
   job over the real gateway, nobody is disconnected, nothing throws. The ramps and soaks themselves are `npm run test:soak`
   (docs/server/LOAD_POPULATION.md); this keeps the bots honest in CI so the soak tool does not rot between soaks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer } from './helpers';
import { Population, roleOf, ROLES, MIX, MIXES } from './load/population';

test('the role mix holds at every ramp stage (bots 0..n-1 keep their roles as the population grows)', () => {
  for (const n of [14, 25, 100, 250]) {
    const c: Record<string, number> = {}; for (let i = 0; i < n; i++) { const r = roleOf(i); c[r] = (c[r] || 0) + 1; }
    for (const r of ROLES) if (MIX[r] > 0) assert.ok((c[r] || 0) >= 1, `${n} bots hold a ${r}: ${JSON.stringify(c)}`);
    assert.ok(Math.abs(c.hunter / n - .35) < .05, 'hunters about 35 %');
  }
  /* PL-04's launch mix: every role from 25 bots up, and at least two PvP fighters (a fight needs two sides) */
  for (const n of [25, 100, 250]) {
    const c: Record<string, number> = {}; for (let i = 0; i < n; i++) { const r = roleOf(i, MIXES.launch); c[r] = (c[r] || 0) + 1; }
    for (const r of ROLES) if (MIXES.launch[r] > 0) assert.ok((c[r] || 0) >= 1, `${n} launch bots hold a ${r}: ${JSON.stringify(c)}`);
    assert.ok(c.pvp >= 2, 'two PvP fighters at least');
  }
  assert.ok(Math.abs(Object.values(MIXES.launch).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the launch mix adds up to the whole population');
});

test('the gameplay mix: 200 bots in the owner\'s shares (PR #631 campaign), trade bots in pairs', () => {
  const c: Record<string, number> = {}; for (let i = 0; i < 200; i++) { const r = roleOf(i, MIXES.gameplay); c[r] = (c[r] || 0) + 1; }
  assert.deepEqual(c, { hunter: 30, resurrect: 10, pvp: 30, miner: 15, crafter: 15, tamer: 20, mage: 20, trader: 5, banker: 4, trade: 6, dungeon: 15, sailor: 10, houser: 10, churner: 10 });
  assert.equal((c.hunter + c.resurrect), 40, '40 PvE'); assert.equal(c.miner + c.crafter, 30, '30 gatherers and crafters'); assert.equal(c.trader + c.banker + c.trade, 15, '15 merchants and traders');
  assert.ok(Math.abs(Object.values(MIXES.gameplay).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the gameplay mix adds up to the whole population');
});

test('the ga2 mix: gameplay audit II\'s campaigns as roles, 200 bots in whole pairs and groups', () => {
  const c: Record<string, number> = {}; for (let i = 0; i < 200; i++) { const r = roleOf(i, MIXES.ga2); c[r] = (c[r] || 0) + 1; }
  assert.deepEqual(c, { duelist: 30, raider: 30, petfighter: 24, gatherer: 30, estate: 20, deckhand: 30, artisan: 36 });
  assert.equal(c.duelist % 2 + c.petfighter % 2 + c.estate % 2, 0, 'duels, pet pairs and housing pairs are whole'); assert.equal(c.raider % 5 + c.deckhand % 5, 0, 'parties and deck crews of five');
  assert.ok(Math.abs(Object.values(MIXES.ga2).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the ga2 mix adds up to the whole population');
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

test('PL-04 launch roles, 12 bots, 30 s: crafters craft, mages cast, tamers tame, thieves steal, PvP fighters fight', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
  const sessions = srv.app.sessions;
  const mix = Object.fromEntries(ROLES.map(r => [r, 0])) as typeof MIX; Object.assign(mix, { crafter: 2 / 12, mage: 2 / 12, tamer: 2 / 12, thief: 2 / 12, pvp: 4 / 12 });
  const pop = new Population({ base: srv.base, db: srv.db,
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `pl${i}@load.test`, app_metadata: { provider: 'email' } } } as any); return { token: s.token, csrf: s.csrf }; } },
    { seed: 5, mix });
  try {
    const e0 = srv.app.world.stats.errors;
    await pop.grow(12, 6);
    assert.deepEqual(pop.roles(), { crafter: 2, mage: 2, tamer: 2, thief: 2, pvp: 4 });
    assert.equal(pop.connected(), 12, 'everyone welcomed');
    await new Promise(r => setTimeout(r, 30_000));
    const t = pop.t;
    assert.equal(srv.app.world.stats.errors - e0, 0, 'no world system errors');
    assert.deepEqual(t.closed, [], 'nobody disconnected by the server');
    assert.deepEqual(t.errors, {}, 'no protocol errors: ' + JSON.stringify(t.errors));
    assert.ok(t.crafted >= 1, 'crafters make lockboxes: ' + JSON.stringify(t.refused));
    assert.ok(t.casts >= 2, 'mages release spells: ' + JSON.stringify(t.refused));
    assert.ok(t.tames >= 1, 'tamers try to tame: ' + JSON.stringify(t.refused));
    assert.equal(t.renounced, 6, 'thieves and PvP fighters renounce the Greenhand standing');
    assert.ok(t.snoops >= 1 && t.steals >= 1, 'thieves snoop and steal: ' + JSON.stringify(t.refused));
    assert.ok(t.pvpEngages >= 1 && t.pvpBlows >= 1, 'PvP fighters fight each other: ' + JSON.stringify(t.refused));
    assert.equal(t.unsaved, 0, 'every change confirmed');
  } finally { await pop.stop(); await srv.close(); }
});

test('LV11 restock loops, 6 bots, 75 s: a crafter with no iron or pine mines, smelts and buys pine; a mage running out of reagents buys more', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
  const sessions = srv.app.sessions;
  const mix = Object.fromEntries(ROLES.map(r => [r, 0])) as typeof MIX; Object.assign(mix, { crafter: 2 / 6, miner: 2 / 6, mage: 2 / 6 });
  /* stakes with the work's inputs already gone (as after an hour of play): only tools and gold; mages have used up the black pearl of
     their starter kit (30 of each reagent since 2026-12-23);
     miners mine beside them (rock faces shared with the crafters' iron) */
  const tools = { crafter: [['tongs', 1], ['pickaxe', 1], ['gold', 150]] as [string, number][], miner: [['gold', 120]] as [string, number][], mage: [['gold', 150], ['black_pearl', 0]] as [string, number][] };
  const pop = new Population({ base: srv.base, db: srv.db,
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `lv${i}@load.test`, app_metadata: { provider: 'email' } } } as any); return { token: s.token, csrf: s.csrf }; } },
    { seed: 11, mix, tools });
  try {
    const e0 = srv.app.world.stats.errors;
    await pop.grow(6, 6);
    assert.deepEqual(pop.roles(), { crafter: 2, miner: 2, mage: 2 });
    await new Promise(r => setTimeout(r, 75_000));
    const t = pop.t;
    assert.equal(srv.app.world.stats.errors - e0, 0, 'no world system errors');
    assert.deepEqual(t.closed, [], 'nobody disconnected by the server');
    assert.deepEqual(t.errors, {}, 'no protocol errors: ' + JSON.stringify(t.errors));
    assert.ok((t.restock['crafter:buy:pine'] || 0) >= 1, 'crafters buy pine from Pell: ' + JSON.stringify(t.restock) + ' ' + JSON.stringify(t.refused));
    assert.ok(t.smelts >= 1 && t.strokes >= 1, 'crafters mine and smelt their own iron: ' + JSON.stringify({ strokes: t.strokes, ore: t.ore, smelts: t.smelts, moved: t.moved, restock: t.restock, refused: t.refused }));
    assert.ok((t.restock['mage:buy:black_pearl'] || 0) >= 1, 'mages buy reagents from Sorrel: ' + JSON.stringify(t.restock) + ' ' + JSON.stringify(t.refused));
    assert.ok((t.savedBy.counter || 0) >= 2, 'the purchases are confirmed: ' + JSON.stringify(t.savedBy));
    assert.equal(t.unsaved, 0, 'every change confirmed');
  } finally { await pop.stop(); await srv.close(); }
});

test('a churner whose login fails once tries again and stays in the soak (24 h soak: two churners were lost for good at 1.5 h)', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
  const sessions = srv.app.sessions;
  const mix = Object.fromEntries(ROLES.map(r => [r, 0])) as typeof MIX; Object.assign(mix, { churner: 1 });
  const pop = new Population({ base: srv.base, db: srv.db,
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `churn${i}@load.test`, app_metadata: { provider: 'email' } } } as any); return { token: s.token, csrf: s.csrf }; } },
    { seed: 7, mix, churnSeconds: [2, 3] });
  try {
    await pop.grow(1, 3);
    const b = pop.bots[0]; assert.equal(b.role, 'churner'); assert.ok(b.ready, 'welcomed at the start');
    const real = b.connect.bind(b); let fails = 0;
    b.connect = async () => { if (fails++ < 1) { b.failed = 'test: dropped upgrade'; return false; } return real(); };   // the first re-login is lost, as the hosted edge can lose one
    await new Promise(r => setTimeout(r, 14_000));
    assert.ok(fails >= 2, 'the bot tried again after the failure');
    assert.ok(pop.t.loginRetries >= 1, 'the retry is counted: ' + JSON.stringify(pop.t.loginFails));
    assert.deepEqual(pop.t.errors, {}, 'no protocol errors');
    assert.ok(pop.t.welcomes >= 2, 'welcomed again');
  } finally { await pop.stop(); await srv.close(); }
});

test('a bot whose line is cut (1006, no close frame) logs in again by itself and the drop is reported with its time', async () => {
  const srv = await startServer({ LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
  const sessions = srv.app.sessions;
  const mix = Object.fromEntries(ROLES.map(r => [r, 0])) as typeof MIX; Object.assign(mix, { walker: 1 });
  const pop = new Population({ base: srv.base, db: srv.db,
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `cut${i}@load.test`, app_metadata: { provider: 'email' } } } as any); return { token: s.token, csrf: s.csrf }; } },
    { seed: 9, mix });
  try {
    await pop.grow(1, 3);
    const b = pop.bots[0]; assert.ok(b.ready);
    (b.ws as any).terminate();   // the TCP line is cut: the bot sees 1006 and no frame
    await new Promise(r => setTimeout(r, 12_000));
    assert.equal(pop.t.drops, 1); assert.equal(pop.t.closedServer, 0);
    assert.equal(pop.t.closed[0].code, 1006); assert.ok(pop.t.closed[0].at && pop.t.closed[0].afterS >= 0);
    assert.equal(pop.t.dropReconnects, 1); assert.ok(b.ready, 'back in the world');
  } finally { await pop.stop(); await srv.close(); }
});
