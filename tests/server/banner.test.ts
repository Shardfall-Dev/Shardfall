/* BW-03, the banner war with the database (server/src/world/banner.ts, docs/design/BANNER_WAR.md): an oath is written to the realm's
   'banner' row at once, survives a restart (side and account lock), and a sworn character cannot be deleted. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import path = require('node:path');
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
const RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
function spot() { for (let y = 820; y < 1400; y += 7) for (let x = 920; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y)) return { x, y }; throw new Error('no spot'); }
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'bw-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const name = uniq(tag), made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  await srv.db.query("update game.accounts set greenhand_end = 'veteran' where id = (select account_id from game.characters where id = $1)", [made.json.character.id]);   // a new account is a Greenhand, who cannot swear
  return { c, ch: made.json.character, name };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  return w!;
}
const row = async (srv: TestServer) => (await srv.db.query(`select data from game.world_state where key = 'banner'`)).rows[0]?.data;

test('an oath reaches the database at once, survives a restart with its account lock, and keeps the character from deletion', async () => {
  const at = spot(); let srv = await boot(); const dbUrl = srv.dbUrl;
  const realm = 'anniabreen', stones = [{ side: 'pact' as const, x: at.x, y: at.y, sect: 0 }];
  srv.app.world.bannerOf(realm).stones = stones;
  const A = await player(srv, 'Vow', at), w = await join(srv, A.c, A.ch.id);
  await w.wait(m => m.type === 'combat' && m.p.k === 'banner', 4000);   // the standing after the welcome
  const id = w.send('banner', { op: 'swear', side: 'pact' });
  const m = await w.wait(x => (x.type === 'combat' && x.p.k === 'banner' && !!x.p.msg) || (x.id === id && x.p?.k === 'refused'), 8000);
  assert.equal(m.p.k, 'banner', JSON.stringify(m.p)); assert.equal(m.p.b.side, 'pact');
  let saved: any = null; for (let i = 0; i < 40 && !saved?.members?.length; i++) { await sleep(100); saved = await row(srv); }
  assert.equal(saved.members.length, 1, 'written at once, not at the next minute'); assert.equal(saved.members[0].id, A.ch.id);
  // PL-05-02: while it is in the world the delete is refused before the oath is even looked at
  const inWorld = await A.c.post(`/api/characters/${A.ch.id}/delete`, { confirmName: A.name }); assert.equal(inWorld.status, 409, inWorld.text); assert.equal(inWorld.json.error?.code ?? inWorld.json.code, 'in_world');
  w.close(); crash(srv);
  srv = await boot(dbUrl);
  const BB = srv.app.world.bannerOf(realm); assert.equal(BB.sideOf(A.ch.id), 'pact', 'the side survives a restart');
  assert.equal(BB.accountSworn(saved.members[0].acc, 'someone-else'), true, 'and the account lock');
  // out of the world after the restart, the oath itself keeps it from deletion
  const del = await as(srv, A.c).post(`/api/characters/${A.ch.id}/delete`, { confirmName: A.name }); assert.equal(del.status, 409, del.text); assert.equal(del.json.error?.code ?? del.json.code, 'sworn');
});

test('a trap set and taken up again reaches the journal, and the realm and its setter go on being saved', async () => {
  const at = spot(), srv = await startServer(); open.push(srv);
  const W = srv.app.world, BB = W.bannerOf('anniabreen'), living = srv.app.living!; BB.pedestals = [{ town: 'mynoc', x: at.x + 6, y: at.y, sect: 0 }];
  const S = BB.standard('mynoc')! as any; S.holder = 'oath'; S.heldUntil = Date.now() + 86_400_000;
  const A = await player(srv, 'Setter', at), w = await join(srv, A.c, A.ch.id), a = W.actors.get(A.ch.id)! as any;
  BB.swear({ id: A.ch.id, acc: a.accountId, name: A.name }, 'oath', null)!.at -= 5 * 86_400_000; BB.members.get(A.ch.id)!.marks = 5000;
  a.ch.skills.tinkering.v = 1000; a.ch.pack.items.push(W.rules!.newItem('ironbar', 40)); W.inventoryChanged(a, true);
  assert.equal(W.banner(A.ch.id, { op: 'trap', kind: 'spike' } as any), null); await srv.app.gateway.itemQueue;
  await sleep(2100); assert.equal(W.banner(A.ch.id, { op: 'disarm', trap: BB.traps[0].id } as any), null);
  const e0 = living.stats.saveErrors; await living.save(); assert.equal(living.stats.saveErrors, e0);
  const ops = (await srv.db.query("select op from game.econ_journal where op like 'banner.trap%' order by seq")).rows.map(r => r.op); assert.deepEqual(ops, ['banner.trap', 'banner.trap_gone']);
  const gold = a.ch.pack.items.find((i: any) => i.id === 'gold'), id = w.send('item', { op: 'drop', item: gold.sid, qty: 1 });
  assert.equal((await w.wait(x => x.id === id, 6000)).p.k, 'saved'); assert.equal(srv.app.gateway.degraded().degraded, false); w.close();
});
