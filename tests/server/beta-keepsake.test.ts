/* What beta players keep (owner 2026-12-25, docs/server/BETA_KEEPSAKE.md), against the real stack: a beta realm notes who played,
   the list goes to a launch realm with a fresh database, and there the same address gets its names, title and cape. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { untilDeletable, startServer, signUp, Client, WsClient, uniqueEmail, waitForEmail, creation, sleep, PASSWORD, type TestServer } from './helpers';
import P = require('../../shared/protocol');
import { exportList, importList, type BetaList } from '../../server/src/ops/beta-list';

let beta: TestServer, launch: TestServer, list: BetaList;
const played = uniqueEmail('keep'), idle = uniqueEmail('idle');
const tag = Array.from({ length: 5 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
const NAME = 'Keeper' + tag, SECOND = 'Never' + tag;

async function join(email: string) {   // Create an account on the beta realm, with the tick
  const c = new Client(beta.base); assert.equal((await c.post('/api/auth/beta', { accept: true })).status, 200);
  assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD })).status, 200);
  await c.follow((await waitForEmail(email)).link); await c.session(); return c;
}
const realm = async (c: Client) => (await c.get('/api/realms')).json.realms[0].id as string;
async function make(c: Client, name: string) { return c.post(`/api/realms/${await realm(c)}/characters`, creation(name)); }
/* and out again: gone: until the character has really left, so the next one loads it from the database */
async function enter(srv: TestServer, c: Client, id: string, gone = false) {
  const { w } = await WsClient.open(srv, c); assert.ok(w); w!.send('hello', { characterId: id });
  const wel = await w!.wait(m => m.type === 'welcome'); w!.close(); await w!.waitClose(); if (gone) await sleep(P.RECONNECT_GRACE_MS + 1500); return wel;
}
const signIn = async (srv: TestServer, email: string) => { const c = new Client(srv.base); assert.equal((await c.post('/api/auth/login', { email, password: PASSWORD })).status, 200); await c.session(); return c; };
const roster = async (c: Client) => (await c.get(`/api/realms/${await realm(c)}/characters`)).json;
const capes = async (id: string) => Number((await launch.db.query("select count(*) from game.items where character_id = $1 and item_def = 'beta_cape'", [id])).rows[0].count);

before(async () => { beta = await startServer({ BETA_CODE: 'open' }); launch = await startServer(); });
after(async () => { await beta?.close(); await launch?.close(); });

test('beta: the list holds who played with a confirmed address, and the names they played', async () => {
  const c = await join(played), id = (await make(c, NAME)).json.character.id; assert.equal((await make(c, SECOND)).status, 201);
  assert.equal((await roster(c)).beta.listed, false, 'nobody is promised anything before they play');
  await enter(beta, c, id); assert.equal((await roster(c)).beta.listed, true);
  const i = await join(idle); await make(i, 'Idle' + tag);   // made a character and never entered the world
  /* a guest: played, no address */
  await beta.db.query("insert into game.accounts (auth_subject, first_played_at) values ('guest:test', now())");
  const r = await exportList(beta.db as any); list = JSON.parse(JSON.stringify(r.list));
  assert.equal(r.without, 1); assert.equal(list.keepers.length, 1); assert.deepEqual(list.keepers[0].names.map(n => n.name), [NAME]);
  assert.ok(!JSON.stringify(list).includes('@'), 'no address in the list');
  /* the beta itself gives nothing yet */
  assert.equal((await beta.db.query("select 1 from game.items where item_def = 'beta_cape'")).rowCount, 0);
});

test('beta: a ban when the list is written takes the account off it; a start fills in who has no code yet', async () => {
  const a = (await beta.db.query('select id from game.accounts where beta_email_key = $1', [list.keepers[0].emailKey])).rows[0].id;
  await beta.db.query("insert into game.account_sanctions (account_id, kind, reason, created_by) values ($1, 'ban', 'a test ban', $1)", [a]);
  assert.equal((await exportList(beta.db as any)).list.keepers.length, 0);
  await beta.db.query('delete from game.account_sanctions where account_id = $1', [a]);
  await beta.db.query('update game.accounts set beta_email_key = null where id = $1', [a]);
  await beta.app.sessions.keepsake.start(beta.app.sessions.auth, { info() {}, warn() {} });
  assert.equal((await exportList(beta.db as any)).list.keepers[0].emailKey, list.keepers[0].emailKey);
});

test('launch: the import is all or nothing and can be repeated', async () => {
  const c = await launch.app.db.connect();
  try {
    await assert.rejects(importList(c as any, { ...list, keepers: [...list.keepers, { emailKey: 'x', firstPlayed: '', names: [] }] }));
    assert.deepEqual(await importList(c as any, list), { keepers: 1, names: 1, taken: [] });
    assert.deepEqual(await importList(c as any, list), { keepers: 0, names: 0, taken: [] });
  } finally { c.release(); }
});

test('launch: a kept name is refused to others; the player gets it with the title and one cape', async () => {
  const other = (await signUp(launch)).c, no = await make(other, NAME.toUpperCase().slice(0, 1) + NAME.slice(1).toLowerCase());
  assert.equal(no.status, 409); assert.equal(no.json.error.code, 'name_kept');
  assert.equal((await make(other, 'Plain' + tag)).status, 201); const o = await roster(other);
  assert.equal(o.beta.keeper, false); await enter(launch, other, o.characters[0].id); assert.equal(await capes(o.characters[0].id), 0);

  const c = await signIn(launch, played); let r = await roster(c);
  assert.deepEqual(r.beta, { listed: false, keeper: true, names: [NAME] });
  const id = (await make(c, NAME)).json.character.id; r = await roster(c); assert.deepEqual(r.beta.names, []);
  const w = await enter(launch, c, id, true), ch = w.p.character;
  assert.equal(ch.honour, 'beta'); assert.match(ch.title, /^Beta Veteran, /);
  assert.equal(ch.items.filter((i: any) => i.itemDef === 'beta_cape').length, 1); assert.equal(await capes(id), 1);
  await enter(launch, c, id); assert.equal(await capes(id), 1, 'never a second');
  assert.equal((await launch.db.query("select count(*)::int as n from game.econ_journal where op = 'keepsake'")).rows[0].n, 1);
  /* a second character of the same player, and a cape that went missing */
  const id2 = (await make(c, 'Another' + tag)).json.character.id; await enter(launch, c, id2, true); assert.equal(await capes(id2), 1);
  await launch.db.query("delete from game.items where character_id = $1 and item_def = 'beta_cape'", [id2]); await enter(launch, c, id2); assert.equal(await capes(id2), 1);
});

test('launch: who only made a character in the beta gets nothing; deleting the account frees the names', async () => {
  const i = await signIn(launch, idle); assert.equal((await roster(i)).beta.keeper, false);
  const c = await signIn(launch, played); for (const ch of (await roster(c)).characters) await untilDeletable(launch, ch.id);
  const d = await c.req('DELETE', '/api/account', { confirm: 'DELETE MY ACCOUNT' });
  assert.equal(d.status, 200, d.text);
  assert.equal((await launch.db.query('select 1 from game.beta_keepers')).rowCount, 0); assert.equal((await launch.db.query('select 1 from game.beta_names')).rowCount, 0);
});
