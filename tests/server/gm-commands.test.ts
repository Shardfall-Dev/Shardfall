/* MP-09-02: Game Master roles over HTTP, and compensating transactions (grant, revoke) on a character in play and on one that
   is not: one journal row in the same transaction as the items, applied once per request id, audited, and the economy audit
   still balances. The GM password is a test value. */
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
async function accountOf(characterId: string) { return (await srv.db.query('select account_id from game.characters where id = $1', [characterId])).rows[0].account_id as string; }
async function gmAs(tag: string, role?: 'observer' | 'moderator' | 'admin') {
  const p = await player(tag);
  if (role) srv.app.cfg.gm.roles.set(await accountOf(p.ch.id), role);   // GM_ROLES, as the host would set it
  assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  return p;
}
async function goldIn(characterId: string) { return Number((await srv.db.query(`select coalesce(sum(qty), 0) as g from game.items where character_id = $1 and item_def = 'gold'`, [characterId])).rows[0].g); }
const why = (reason = 'lost to the restart on 5 December') => ({ requestId: crypto.randomUUID(), reason });

test('roles: an observer reads only, a moderator cannot compensate, the status says the role', async () => {
  const obs = await gmAs('Watcher', 'observer'), mod = await gmAs('Warden'), p = await player('Plain');
  const st = (await obs.c.get('/api/gm/status')).json; assert.equal(st.role, 'observer'); assert.deepEqual(st.can, ['read']);
  assert.equal((await mod.c.get('/api/gm/status')).json.role, 'moderator', 'no GM_ROLES entry: moderator');
  assert.equal((await obs.c.get('/api/gm/players')).status, 200);
  assert.equal((await obs.c.get(`/api/gm/characters/${p.ch.id}/items`)).status, 200);
  const b = await obs.c.post('/api/gm/broadcast', { text: 'hello' }); assert.equal(b.status, 403); assert.equal(b.json.error.code, 'gm_forbidden');
  assert.equal((await obs.c.post('/api/gm/kick', { characterId: p.ch.id })).status, 403);
  const g = await mod.c.post('/api/gm/grant', Object.assign({ characterId: p.ch.id, itemDef: 'gold', qty: 5 }, why())); assert.equal(g.status, 403); assert.equal(g.json.error.code, 'gm_forbidden');
  assert.equal((await p.c.post('/api/gm/grant', Object.assign({ characterId: p.ch.id, itemDef: 'gold', qty: 5 }, why()))).status, 403, 'not a GM at all');
  assert.ok((await srv.db.query(`select 1 from game.audit_events where kind = 'gm.forbidden'`)).rowCount, 'refusals are audited');
});

test('grant to a character not in play: one transaction with its journal row and audit row; a repeat is applied once', async () => {
  const gm = await gmAs('Steward', 'admin'), p = await player('Absent');
  const g0 = await goldIn(p.ch.id), cmd = Object.assign({ characterId: p.ch.id, itemDef: 'gold', qty: 500 }, why());
  const r = await gm.c.post('/api/gm/grant', cmd); assert.equal(r.status, 200, r.text);
  assert.equal(r.json.online, false); assert.equal(r.json.saved, true);
  assert.equal(await goldIn(p.ch.id), g0 + 500);
  const j = (await srv.db.query('select op, category, gold, moves, detail, request_id from game.econ_journal where tx_id = $1', [r.json.tx])).rows[0];
  assert.equal(j.op, 'gm.grant'); assert.equal(j.category, 'gm_grant'); assert.equal(Number(j.gold), 500); assert.deepEqual(j.moves, { [p.ch.id]: 500 });
  assert.equal(j.detail.gm, await accountOf(gm.ch.id)); assert.equal(j.detail.role, 'admin'); assert.equal(j.detail.reason, cmd.reason); assert.equal(j.request_id, 'gm:' + cmd.requestId);
  const kinds = (await srv.db.query(`select kind, detail from game.audit_events where kind like 'gm.command%' and detail->>'requestId' = $1 or (kind = 'gm.command.requested' and detail->'command'->>'requestId' = $1)`, [cmd.requestId])).rows.map((x: any) => x.kind).sort();
  assert.deepEqual(kinds, ['gm.command', 'gm.command.requested']);
  const again = await gm.c.post('/api/gm/grant', cmd); assert.equal(again.status, 200); assert.equal(again.json.replayed, true); assert.equal(again.json.tx, r.json.tx);
  assert.equal(await goldIn(p.ch.id), g0 + 500, 'applied once');
  const other = await gm.c.post('/api/gm/grant', Object.assign({}, cmd, { characterId: gm.ch.id })); assert.equal(other.status, 409); assert.equal(other.json.error.code, 'request_id_used');
  const more = await gm.c.post('/api/gm/grant', Object.assign({}, cmd, { qty: 501 })); assert.equal(more.status, 409, 'the same id for another quantity'); assert.equal(more.json.error.code, 'request_id_used');
  /* ids in upper case are the same ids: the journal's holder key stays the character's (the economy audit balances below) */
  const up = await gm.c.post('/api/gm/grant', Object.assign({ characterId: p.ch.id.toUpperCase(), itemDef: 'gold', qty: 7 }, why(), { requestId: crypto.randomUUID().toUpperCase() }));
  assert.equal(up.status, 200, up.text); assert.equal(await goldIn(p.ch.id), g0 + 507);
  assert.deepEqual((await srv.db.query('select moves from game.econ_journal where tx_id = $1', [up.json.tx])).rows[0].moves, { [p.ch.id]: 7 });
  /* a piece into the bank, with the transaction it compensates */
  const k = await gm.c.post('/api/gm/grant', Object.assign({ characterId: p.ch.id, itemDef: 'katana', qty: 1, container: 'bank', compensates: r.json.tx }, why('replaces the katana lost on 5 Dec')));
  assert.equal(k.status, 200, k.text);
  assert.ok((await srv.db.query(`select 1 from game.items where character_id = $1 and item_def = 'katana' and container = 'bank'`, [p.ch.id])).rowCount);
  assert.equal((await srv.db.query('select detail->>$2 as c from game.econ_journal where tx_id = $1', [k.json.tx, 'compensates'])).rows[0].c, r.json.tx);
  const log = (await gm.c.get(`/api/gm/commands?characterId=${p.ch.id}`)).json.commands; assert.equal(log.length, 3); assert.equal(log[0].op, 'gm.grant'); assert.equal(log[0].compensates, r.json.tx);
});

test('revoke from a character in play: the world changes, the player sees it, the write and its row commit together', async () => {
  const gm = await gmAs('Reeve', 'admin'), p = await player('Present');
  const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); await w!.wait(m => m.type === 'inv');
  const items = (await gm.c.get(`/api/gm/characters/${p.ch.id}/items`)).json; assert.equal(items.online, true);
  const gold = items.items.find((i: any) => i.itemDef === 'gold'); assert.ok(gold && gold.qty > 10);
  const r = await gm.c.post('/api/gm/revoke', Object.assign({ characterId: p.ch.id, itemId: gold.id, qty: 10 }, why('took back a duplicated purse')));
  assert.equal(r.status, 200, r.text); assert.equal(r.json.online, true); assert.equal(r.json.saved, true);
  const inv = await w!.wait(m => m.type === 'inv' && m.p.pack.some((i: any) => i.itemDef === 'gold' && i.qty === gold.qty - 10)); assert.ok(inv);
  assert.equal(await goldIn(p.ch.id), gold.qty - 10, 'in the database when it answers');
  const j = (await srv.db.query('select category, gold from game.econ_journal where tx_id = $1', [r.json.tx])).rows[0]; assert.equal(j.category, 'gm_revoke'); assert.equal(Number(j.gold), -10);
  const no = await gm.c.post('/api/gm/revoke', Object.assign({ characterId: p.ch.id, itemId: crypto.randomUUID() }, why()));
  assert.equal(no.status, 409); assert.equal(no.json.error.code, 'refused');
  assert.ok((await srv.db.query(`select 1 from game.audit_events where kind = 'gm.command.refused'`)).rowCount);
  w!.close();
  await srv.app.living!.save();
  const audit = (await gm.c.get('/api/gm/economy')).json.realms.find((x: any) => x.realm === 'anniabreen');
  assert.equal(audit.drift, 0); assert.equal(audit.holdersOffCount, 0, JSON.stringify(audit.holdersOff));
  assert.ok(audit.sources.gm_grant > 0); assert.ok(audit.sinks.gm_revoke > 0);
});

test('commands are typed, need a fresh GM sign-in, and name only real transactions', async () => {
  const gm = await gmAs('Clerk', 'admin'), p = await player('Target');
  const ok = Object.assign({ characterId: p.ch.id, itemDef: 'gold', qty: 1 }, why());
  for (const bad of [Object.assign({}, ok, { extra: 1 }), Object.assign({}, ok, { qty: 1.5 }), Object.assign({}, ok, { qty: -3 }), Object.assign({}, ok, { reason: 'short' }),
    Object.assign({}, ok, { requestId: 'not-a-uuid' }), Object.assign({}, ok, { itemDef: '__proto__' }), Object.assign({}, ok, { container: 'equip' })]) {
    const r = await gm.c.post('/api/gm/grant', Object.assign({}, bad, { requestId: (bad as any).requestId === ok.requestId ? crypto.randomUUID() : (bad as any).requestId }));
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  const ghost = await gm.c.post('/api/gm/grant', Object.assign({}, ok, { requestId: crypto.randomUUID(), compensates: crypto.randomUUID() })); assert.equal(ghost.status, 404); assert.equal(ghost.json.error.code, 'no_such_transaction');
  const none = await gm.c.post('/api/gm/grant', Object.assign({}, ok, { requestId: crypto.randomUUID(), characterId: crypto.randomUUID() })); assert.equal(none.status, 404);
  await srv.db.query(`update game.sessions set gm_at = now() - interval '1 hour' where account_id = $1 and gm_at is not null`, [await accountOf(gm.ch.id)]);
  const stale = await gm.c.post('/api/gm/grant', Object.assign({}, ok, { requestId: crypto.randomUUID() })); assert.equal(stale.status, 403); assert.equal(stale.json.error.code, 'gm_reauth');
  assert.equal((await gm.c.get('/api/gm/players')).status, 200, 'reading still works within the GM session');
  assert.equal((await gm.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  assert.equal((await gm.c.post('/api/gm/grant', Object.assign({}, ok, { requestId: crypto.randomUUID() }))).status, 200, 'fresh again');
  assert.ok(Client);
});

test('the panel finds a character by its name, any case, for any GM; a player cannot ask', async () => {
  const gm = await gmAs('Finder', 'observer'), p = await player('Sought');
  const r = await gm.c.get('/api/gm/characters?name=' + p.ch.name.toUpperCase());
  assert.equal(r.status, 200, r.text); assert.deepEqual(r.json, { characterId: p.ch.id, name: p.ch.name });
  assert.equal((await gm.c.get('/api/gm/characters?name=Nobodyhere')).status, 404);
  assert.equal((await p.c.get('/api/gm/characters?name=' + p.ch.name)).status, 403);
});
