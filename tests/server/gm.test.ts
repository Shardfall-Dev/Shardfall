/* Game Master v1 (v0.44): elevation with the hashed GM password, the allow-list, rate limit, audit, and the GM tools
   (who is online, a notice to everyone, removing a character). The password used here is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';

const GM_PW = 'test-only-gm-password';
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }

test('GM routes need a signed-in session, then the GM password', async () => {
  const anon = new Client(srv.base); await anon.session();
  assert.equal((await anon.post('/api/gm/login', { password: GM_PW })).status, 401);
  const a = await player('Gmtest');
  assert.equal((await a.c.get('/api/gm/players')).status, 403);
  assert.equal((await a.c.session()).gm, false);
  const bad = await a.c.post('/api/gm/login', { password: 'wrong' }); assert.equal(bad.status, 403); assert.equal(bad.json.error.code, 'gm_denied');
  assert.equal((await a.c.post('/api/gm/login', { password: GM_PW }, { csrf: false })).status, 403, 'CSRF still applies');
  const ok = await a.c.post('/api/gm/login', { password: GM_PW }); assert.equal(ok.status, 200); assert.equal(ok.json.gm, true);
  assert.equal((await a.c.session()).gm, true); assert.equal((await a.c.get('/api/gm/status')).json.gm, true);
  { const s = await a.c.get('/api/gm/steps'); assert.equal(s.status, 200); assert.equal(s.json.days.length, 14, 'the counts of newcomers, two weeks'); }
  const audit = await srv.db.query(`select kind from game.audit_events where kind like 'gm.%' order by id`);
  assert.deepEqual(audit.rows.map((r: any) => r.kind), ['gm.login_failed', 'gm.login']);
  assert.equal(JSON.stringify((await srv.db.query('select * from game.audit_events')).rows).includes(GM_PW), false, 'the password is never logged');
  assert.equal((await a.c.post('/api/gm/logout')).json.gm, false); assert.equal((await a.c.get('/api/gm/players')).status, 403);
});

test('GM sees who is online, sends a notice to everyone and removes a character', async () => {
  const gm = await player('Keeper'), p = await player('Wander');
  const W = await join(p);
  assert.equal((await gm.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  const list = (await gm.c.get('/api/gm/players')).json.players; assert.ok(list.some((x: any) => x.characterId === p.ch.id && x.name === p.ch.name));
  assert.equal((await gm.c.post('/api/gm/broadcast', { text: 'Server restarts in 5 minutes' })).json.sent >= 1, true);
  const n = await W.wait(m => m.type === 'notice'); assert.equal(n.p.text, 'Server restarts in 5 minutes'); assert.equal(n.p.from, 'gm');
  assert.equal((await gm.c.post('/api/gm/kick', { characterId: p.ch.id })).status, 200);
  const k = await W.wait(m => m.type === 'kicked'); assert.equal(k.p.reason, 'gm_kick'); await W.waitClose();
  assert.equal((await gm.c.get('/api/gm/players')).json.players.some((x: any) => x.characterId === p.ch.id), false);
  assert.equal((await gm.c.post('/api/gm/kick', { characterId: p.ch.id })).status, 404);
  assert.equal((await p.c.post('/api/gm/broadcast', { text: 'hi' })).status, 403, 'a player cannot use GM tools');
});

test('GM economy audit (MP-02-04): sources and sinks by category and the supply against the gold that exists; GM only', async () => {
  const gm = await player('Auditor'), p = await player('Coin');
  assert.equal((await p.c.get('/api/gm/economy')).status, 403, 'not for players');
  assert.equal((await gm.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  await srv.app.living!.save();
  const r = await gm.c.get('/api/gm/economy'); assert.equal(r.status, 200);
  const realm = r.json.realms.find((x: any) => x.realm === 'anniabreen'); assert.ok(realm);
  assert.ok(realm.sources.starter > 0); assert.equal(realm.drift, 0); assert.equal(realm.holdersOffCount, 0);
  assert.ok((await srv.db.query(`select 1 from game.audit_events where kind = 'gm.economy_audit'`)).rowCount);
});

test('elevation ends with the session and never carries to a new one', async () => {
  const a = await player('Fleet');
  assert.equal((await a.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  assert.equal((await a.c.post('/api/auth/logout')).status, 200);
  const c2 = new Client(srv.base); assert.equal((await c2.post('/api/auth/login', { email: a.email, password: a.password })).status, 200); await c2.session();
  assert.equal((await c2.session()).gm, false); assert.equal((await c2.get('/api/gm/players')).status, 403);
});

test('GM_ACCOUNT_IDS limits GM to listed accounts; without a hash GM does not exist', async () => {
  const s2 = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_ACCOUNT_IDS: crypto.randomUUID() });
  try { const u = await signUp(s2); const r = await u.c.post('/api/gm/login', { password: GM_PW }); assert.equal(r.status, 403); assert.equal(r.json.error.code, 'gm_denied'); }
  finally { await s2.close(); }
  const s3 = await startServer();
  try { const u = await signUp(s3); assert.equal((await u.c.post('/api/gm/login', { password: GM_PW })).status, 404); assert.equal((await u.c.get('/api/gm/status')).status, 404); }
  finally { await s3.close(); }
});

test('GM password attempts are rate limited', async () => {
  const s4 = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '3' });
  try { const u = await signUp(s4); const codes = []; for (let i = 0; i < 4; i++) codes.push((await u.c.post('/api/gm/login', { password: 'nope' + i })).status);
    assert.deepEqual(codes, [403, 403, 403, 429]); assert.equal((await u.c.post('/api/gm/login', { password: GM_PW })).status, 429, 'even the right password waits'); }
  finally { await s4.close(); }
});
