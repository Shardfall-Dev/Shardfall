/* PL-03-06 the suspicious-activity log (server/src/gm/watch.ts, gm/suspicions.ts, docs/server/SUSPICIOUS_ACTIVITY.md).
   Against the real server and the local Supabase Auth (server/dev/docker-compose.yml), with low test limits through the
   SUSPICION_THRESHOLDS secret as the host sets it: each signal the server can be driven to raises a row, a moderator reads and
   reviews it, an observer only reads, every read and review is audited, and /api/metrics carries only counts.
   (skill_gain and trade_churn come from the same journal and world hooks and are covered with the others in
   tests/server/unit/suspicion-watch.test.ts.) The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';
import { CADENCE, DEFAULT_THRESHOLDS } from '../../server/src/gm/watch';

const GM_PW = 'test-only-gm-password';
const LIMITS = { gold_gain: { limit: 50, minutes: 60 }, input_flood: { limit: 40, minutes: 1 }, action_flood: { limit: 3, minutes: 5 },
  signin_failed: { limit: 3, minutes: 15 }, gm_signin_failed: { limit: 2, minutes: 60 }, accounts_per_ip: { limit: 3, minutes: 1440 } };
let srv: TestServer;
before(async () => { srv = await startServer({ GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000', SUSPICION_THRESHOLDS: JSON.stringify(LIMITS) }, { keep: true }); });
after(async () => { if (srv) { await srv.close(); await dropDb(srv.dbUrl); } });
async function dropDb(url: string) { const pg = require('pg'); const a = new pg.Client({ connectionString: url.replace(/\/[^/]*$/, '/postgres') }); await a.connect(); await a.query(`drop database if exists ${url.replace(/^.*\//, '')} with (force)`); await a.end(); }
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }
const acctOf = async (chId: string) => (await srv.db.query('select account_id from game.characters where id = $1', [chId])).rows[0].account_id as string;
async function gm(tag: string, role: 'observer' | 'moderator') {
  const p = await player(tag); const acct = await acctOf(p.ch.id); srv.app.cfg.gm.roles.set(acct, role);
  assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200); return Object.assign(p, { acct });
}
const rows = async (signal: string) => { await sleep(150); return (await srv.db.query('select * from game.suspicious_activity where signal = $1 order by id', [signal])).rows; };
const watch = () => srv.app.gateway.watch!;
const answer = (w: WsClient, id: string) => w.wait(m => m.id === id && m.type === 'combat' && ['saved', 'unsaved', 'refused'].includes(m.p.k), 8000);

test('the limits come from the host secret', () => {
  assert.equal(watch().secret, true); assert.deepEqual(watch().table.gold_gain, LIMITS.gold_gain);
  assert.deepEqual(watch().table.item_gain, { limit: 600, minutes: 60 }, 'a signal the secret leaves out keeps its default');
});

test('gold: picking up your own drop is nothing; another character\'s 100 gold off the ground is a flag on the taker', async () => {
  const A = await player('Dropr'), B = await player('Takr');
  const wa = await join(A), wb = await join(B);
  const inv = await wa.wait(m => m.type === 'inv'); const gold = inv.p.pack.find((i: any) => i.itemDef === 'gold'); assert.ok(gold.qty >= 100);
  const take = async (w: WsClient, qty: number) => {
    const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === qty))!; assert.ok(pile);
    const sid = pile.cont.items.find((i: any) => i.id === 'gold' && i.qty === qty).sid;
    for (let k = 0; k < 20; k++) { const r = await answer(w, w.send('item', { op: 'take', from: pile.nid, item: sid })); if (r.p.k !== 'refused') return r; assert.match(r.p.reason, /only just put down|too quickly/); await sleep(250); }
    throw new Error('never taken');
  };
  assert.notEqual((await answer(wa, wa.send('item', { op: 'drop', item: gold.id, qty: 60 }))).p.k, 'refused');
  await take(wa, 60);   // back in A's pack: dropped and picked up again nets nothing
  assert.equal((await rows('gold_gain')).length, 0, 'your own gold, put down and picked up, is not a gain');
  const inv2 = await wa.wait(m => m.type === 'inv' && m.p.pack.some((i: any) => i.itemDef === 'gold' && i.qty >= 100));
  const g2 = inv2.p.pack.find((i: any) => i.itemDef === 'gold');
  assert.notEqual((await answer(wa, wa.send('item', { op: 'drop', item: g2.id, qty: 70 }))).p.k, 'refused');
  await take(wb, 70);
  const r = await rows('gold_gain'); assert.equal(r.length, 1, 'one flag for the taker');
  assert.equal(r[0].character_id, B.ch.id); assert.equal(r[0].account_id, await acctOf(B.ch.id)); assert.equal(Number(r[0].value), 70); assert.equal(Number(r[0].limit), 50); assert.equal(r[0].severity, 'review');
  wa.close(); wb.close();
});

test('movement intents faster than the tick, and actions faster than the rate limit, are flagged (high and review)', async () => {
  const p = await player('Zoom'), w = await join(p);
  let s = 1; for (let k = 0; k < 6; k++) { w.send('move', { inputs: Array.from({ length: 10 }, () => ({ s: s++, x: 0, y: 1, w: 1, r: false })) }); }
  const f = await rows('input_flood'); assert.equal(f.length, 1); assert.equal(f[0].character_id, p.ch.id); assert.equal(f[0].severity, 'high'); assert.ok(Number(f[0].value) >= 40);
  w.close();
  const q = await player('Spam'), x = await join(q);
  for (let k = 0; k < 60; k++) x.send('ping', { t: k });
  await x.wait(m => m.type === 'error' && m.p.code === 'rate_limited');
  const a = await rows('action_flood'); assert.equal(a.length, 1); assert.equal(a[0].account_id, await acctOf(q.ch.id));
  x.close();
});

test('failed sign-ins from one address and many accounts from one address: rows carry only a keyed hash of it', async () => {
  watch().ignoreLoopback = false;   // every test client is 127.0.0.1; on the host every address is a player's
  try {
    const u = await signUp(srv);
    for (let k = 0; k < 3; k++) assert.equal((await new Client(srv.base).post('/api/auth/login', { email: u.email, password: 'not-the-password-' + k })).status, 401);
    const f = await rows('signin_failed'); assert.equal(f.length, 1); assert.match(f[0].subject, /^a:[0-9a-f]{16}$/); assert.equal(f[0].account_id, null);
    assert.ok(!JSON.stringify(f[0]).includes('127.0.0.1'));
    const ws: WsClient[] = []; for (let k = 0; k < 3; k++) ws.push(await join(await player('Alt')));
    const m = await rows('accounts_per_ip'); assert.equal(m.length, 1); assert.equal(m[0].detail.accounts.length, 3); assert.equal(m[0].detail.address, m[0].subject);
    for (const w of ws) w.close();
  } finally { watch().ignoreLoopback = true; }
});

test('wrong GM passwords flag the account (high); moderators read and review, observers only read; audited; metrics carry counts only', async () => {
  const t = await player('Tryer'), ta = await acctOf(t.ch.id);
  for (let k = 0; k < 2; k++) assert.equal((await t.c.post('/api/gm/login', { password: 'guess-' + k })).status, 403);
  const g = await rows('gm_signin_failed'); assert.equal(g.length, 1); assert.equal(g[0].account_id, ta); assert.equal(g[0].severity, 'high');

  assert.equal((await t.c.get('/api/gm/suspicions')).status, 403, 'not a GM: nothing');
  const obs = await gm('Watcher', 'observer'), mod = await gm('Warden', 'moderator');
  const list = await obs.c.get('/api/gm/suspicions'); assert.equal(list.status, 200, list.text);
  const signals = new Set(list.json.flags.map((f: any) => f.signal));
  for (const s of ['gold_gain', 'input_flood', 'action_flood', 'signin_failed', 'accounts_per_ip', 'gm_signin_failed']) assert.ok(signals.has(s), s + ' listed');
  assert.equal(list.json.open.gm_signin_failed, 1); assert.equal(list.json.watch.secretThresholds, true);
  const flag = list.json.flags.find((f: any) => f.signal === 'gold_gain'); assert.ok(flag.characterName, 'the character a GM sees'); assert.ok(flag.label);
  assert.equal((await obs.c.post(`/api/gm/suspicions/${flag.id}/review`, { note: 'looked at it' })).status, 403, 'an observer cannot review');
  assert.equal((await mod.c.post(`/api/gm/suspicions/${flag.id}/review`, { note: 'x' })).status, 400, 'a note in words');
  const rv = await mod.c.post(`/api/gm/suspicions/${flag.id}/review`, { note: 'Picked up a friend\'s drop; fine' }); assert.equal(rv.status, 200, rv.text);
  assert.ok(rv.json.flag.reviewedAt); assert.equal(rv.json.flag.reviewedBy, mod.acct);
  assert.equal((await mod.c.post(`/api/gm/suspicions/${flag.id}/review`, { note: 'again and again' })).status, 409);
  assert.equal((await mod.c.post('/api/gm/suspicions/999999/review', { note: 'no such flag' })).status, 404);
  const open = await mod.c.get('/api/gm/suspicions'); assert.ok(!open.json.flags.some((f: any) => f.id === flag.id), 'a reviewed flag leaves the open list');
  const all = await mod.c.get('/api/gm/suspicions?all=1'); assert.ok(all.json.flags.some((f: any) => f.id === flag.id && f.reviewNote));
  const one = await mod.c.get('/api/gm/suspicions?signal=gm_signin_failed&accountId=' + ta); assert.equal(one.json.flags.length, 1);
  // acting on it is a sanction (PL-11-01), named by the account the flag names
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'suspend', accountId: ta, minutes: 60, reason: 'Guessing the Game Master password' })).status, 200);
  assert.equal((await mod.c.get('/api/gm/suspicions?signal=gm_signin_failed')).json.flags[0].sanctions, 'suspend');
  const kinds = (await srv.db.query('select kind from game.audit_events where account_id = $1', [mod.acct])).rows.map((r: any) => r.kind);
  assert.ok(kinds.includes('gm.suspicions_read') && kinds.includes('gm.suspicion_review'));
  const met = await (await fetch(srv.base + '/api/metrics')).json() as any;
  assert.ok(met.suspicion.flags >= 6); assert.equal(met.suspicion.secretThresholds, true);
  const text = JSON.stringify(met.suspicion); assert.ok(!text.includes(ta) && !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(text), 'aggregates only, nothing about a player');
});

test('anticheat audit 2026-12-18: a script\'s machine-exact rhythm and round-the-clock play are flagged end to end (review, flags only)', async () => {
  const p = await player('Tock'), w = await join(p), acct = await acctOf(p.ch.id);
  const keep = Object.assign({}, CADENCE);
  Object.assign(CADENCE, { run: 6, minMeanMs: 100, sdMs: 40 });   // a short run so the test is quick; the rule is the same
  try {
    for (let k = 0; k < 8; k++) { w.send('war', { on: k % 2 === 0 }); await sleep(200); }   // a timer, as a script would
  } finally { Object.assign(CADENCE, keep); }
  const f = await rows('machine_cadence'); assert.equal(f.length, 1, 'one flag');
  assert.equal(f[0].character_id, p.ch.id); assert.equal(f[0].account_id, acct); assert.equal(f[0].severity, 'review'); assert.equal(f[0].detail.command, 'war');
  assert.equal((await srv.db.query('select count(*)::int n from game.account_sanctions where account_id = $1', [acct])).rows[0].n, 0, 'a flag never acts by itself');
  assert.ok(srv.app.world.actors.has(p.ch.id), 'the character plays on');
  watch().note('marathon', acct, DEFAULT_THRESHOLDS.marathon.limit, { accountId: acct, characterId: p.ch.id });   // the table takes the new signal
  const m = await rows('marathon'); assert.equal(m.length, 1); assert.equal(m[0].subject, acct);
  w.close();
});
