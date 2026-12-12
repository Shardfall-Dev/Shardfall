/* MP-08h-03 — player houses on the real server and PostgreSQL (docs/server/HOUSING.md): a house placed over the socket is written
   with its deed and its two keys; a friend added at the sign, a rekey (its fee, the new lock and the new keys) and a rename reach
   the database with the character's item write; after a restart (kill -9 as near as one process can) the house stands with its
   lists and lock, door shut; and a character who owns or co-owns a house cannot be deleted. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import LOCKS = require('../../shared/locks');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask, listRef } from '../../server/src/world/housing';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const M = loadHousingMask(ROOT, T.hash);
const RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'hs-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const name = uniq(tag), made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch: made.json.character, name };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  return w!;
}
/* a value command over the socket: null once saved, else the refusal */
async function house(w: WsClient, p: any) {
  const id = w.send('house', p);
  const m = await w.wait(m => m.id === id && m.type === 'combat' && (m.p.k === 'refused' || m.p.k === 'saved' || m.p.k === 'unsaved'), 8000);
  await sleep(H.OP_PACE_MS + 20);
  return m.p.k === 'saved' ? null : m.p.reason || m.p.k;
}
function site() {
  for (let y = 820; y < M.H - 30; y += 9) for (let x = 920; x < M.W - 30; x += 11) {
    if (!H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const q = H.outside(H.doorOf('cottage_timber', x, y, 'S')!), st = { x: q.x, y: q.y + 1.2 }, st2 = { x: q.x + 1, y: q.y + 1.9 };   // the friend just off the margin (nobody but the placer may stand on it)
    if (COL.canStand(T.world, st.x, st.y) && COL.canStand(T.world, st2.x, st2.y)) return { x, y, st, st2 };
  }
  throw new Error('no open land');
}
let dbUrl = '', houseId = '', ownerId = '', friendId = '', keyAfter = '';
let O: Awaited<ReturnType<typeof player>>, F: Awaited<ReturnType<typeof player>>;

test('a house, its keys, a friend, a rekey and a rename reach the database with the items', async () => {
  const srv = await boot(); dbUrl = srv.dbUrl; const s = site();
  O = await player(srv, 'Own', s.st); F = await player(srv, 'Pal', s.st2); ownerId = O.ch.id; friendId = F.ch.id;
  const wO = await join(srv, O.c, O.ch.id), wF = await join(srv, F.c, F.ch.id);
  const W = srv.app.world, a = W.actors.get(O.ch.id)!;
  a.gh = { s: 0, end: 'veteran' } as any; a.peaceAt = W.now - 30;
  const SF = (W as any).SF; const deed = SF.newItem('deed_cottage_timber', 1, null); a.ch.pack.items.push(deed); SF.addItem(a.ch.bank, SF.newItem('gold', 2000, null)); W.inventoryChanged(a, true);
  await sleep(400);
  assert.equal(await house(wO, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null, 'placed and saved');
  const row = (await srv.db.query('select id, flags, rev, lists from game.houses where owner_id = $1', [O.ch.id])).rows[0]; assert.ok(row, 'the house row'); houseId = row.id;
  assert.ok(LOCKS.validKeyId(row.flags.keyId)); assert.equal(row.flags.open, false); assert.equal(row.rev, 1);
  const keys = (await srv.db.query(`select container, props from game.items where character_id = $1 and item_def = 'key'`, [O.ch.id])).rows;
  assert.equal(keys.length, 2, 'two keys in the database'); assert.ok(keys.every((k: any) => k.props.keyId === row.flags.keyId)); assert.deepEqual(keys.map((k: any) => k.container).sort(), ['bank', 'pack']);
  // the friend
  const f = W.actors.get(F.ch.id)!;
  assert.equal(await house(wO, { op: 'list', id: houseId, list: 'friends', nid: f.nid }), null);
  let r2 = (await srv.db.query('select lists, rev from game.houses where id = $1', [houseId])).rows[0]; assert.deepEqual(r2.lists.friends, [F.ch.id]); assert.equal(r2.rev, 2);
  // rekey: the fee, the new lock and the new keys in one write
  const gold0 = Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = 'gold'`, [O.ch.id])).rows[0].n);
  assert.equal(await house(wO, { op: 'rekey', id: houseId }), null);
  r2 = (await srv.db.query('select flags, rev from game.houses where id = $1', [houseId])).rows[0]; assert.notEqual(r2.flags.keyId, row.flags.keyId); keyAfter = r2.flags.keyId;
  const gold1 = Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = 'gold'`, [O.ch.id])).rows[0].n);
  assert.equal(gold0 - gold1, H.REKEY_FEE, 'the fee left the character');
  const fresh = (await srv.db.query(`select count(*)::int n from game.items where character_id = $1 and item_def = 'key' and props->>'keyId' = $2`, [O.ch.id, keyAfter])).rows[0].n; assert.equal(fresh, 2);
  const j = (await srv.db.query(`select category, gold from game.econ_journal where op = 'house.rekey'`)).rows; assert.equal(j.length, 1); assert.equal(j[0].category, 'housing'); assert.equal(Number(j[0].gold), -H.REKEY_FEE);
  assert.equal(await house(wO, { op: 'name', id: houseId, name: 'Hearth Rest' }), null);
  assert.equal((await srv.db.query('select name from game.houses where id = $1', [houseId])).rows[0].name, 'Hearth Rest');
  // a stranger cannot change anything (refused before any write)
  assert.match((await house(wF, { op: 'rekey', id: houseId }))!, /owner/);
  // the owner and a co-owner cannot be deleted
  const del = await O.c.post(`/api/characters/${O.ch.id}/delete`, { confirmName: O.name }); assert.equal(del.status, 409, del.text); assert.equal(del.json.error?.code ?? del.json.code, 'owns_house');
  assert.equal(await house(wO, { op: 'list', id: houseId, list: 'coowners', nid: f.nid }), null);
  const del2 = await F.c.post(`/api/characters/${F.ch.id}/delete`, { confirmName: F.name }); assert.equal(del2.status, 409, del2.text);
  crash(srv);
});

test('after a restart the house stands with its lists, name and lock; the door is shut; a co-owner who leaves can be deleted', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world;
  const h = W.housesOf('anniabreen').get(houseId)!; assert.ok(h, 'loaded');
  assert.equal(h.name, 'Hearth Rest'); assert.deepEqual(h.lists.coowners, [friendId]); assert.equal(h.flags.keyId, keyAfter); assert.equal(h.doorOpen, false);
  const door = H.doorOf(h.plan, h.x, h.y, h.side)!; assert.equal(COL.canStand(W.worldOf('anniabreen'), door.x + .5, door.y), false, 'shut at start');
  const wF = await join(srv, F.c, friendId);
  assert.equal(await house(wF, { op: 'unlist', id: houseId, list: 'coowners', ref: listRef(houseId, friendId) }), null, 'the co-owner leaves');
  assert.deepEqual((await srv.db.query('select lists from game.houses where id = $1', [houseId])).rows[0].lists.coowners, []);
  wF.close(); await sleep(300);
  const del = await F.c.post(`/api/characters/${friendId}/delete`, { confirmName: F.name }); assert.equal(del.status, 200, del.text);
  assert.ok(ownerId);
});

/* MP-08h-04: what a house holds goes into game.house_items in the same write that takes it out of the backpack, and stands again
   after a restart; a friend opens a container set for friends, a stranger never */
let lockedId = '', boxId = '', storedId = '';
test('lock downs and a secure container reach the database with the items, and come back after a restart', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world, SF = (W as any).SF;
  const h = W.housesOf('anniabreen').get(houseId)!; assert.ok(h);
  const wO = await join(srv, O.c, ownerId), a = W.actors.get(ownerId)!;
  a.s.x = h.x + 2.5; a.s.y = h.y + 3; (W as any).place(a);
  const dag = SF.newItem('dagger', 1, null), box = SF.newItem('lockbox', 1, null), bd = SF.newItem('bandage', 4, null);
  for (const it of [dag, box, bd]) a.ch.pack.items.push(it); W.inventoryChanged(a, true); await sleep(400);
  lockedId = dag.sid; boxId = box.sid; storedId = bd.sid;
  assert.equal(await house(wO, { op: 'down', id: houseId, item: dag.sid }), null);
  assert.equal(await house(wO, { op: 'secure', id: houseId, item: box.sid, access: 'friend' }), null);
  assert.equal(await house(wO, { op: 'put', id: houseId, box: box.sid, item: bd.sid }), null);
  const rows = (await srv.db.query('select id, state, container, access, x, y, qty from game.house_items where house_id = $1 order by state, id', [houseId])).rows;
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r: any) => [r.id, r.state, r.container, r.access]).sort(), [[dag.sid, 'down', null, null], [box.sid, 'secure', null, 'friend'], [bd.sid, 'secure', box.sid, null]].sort());
  const held = (await srv.db.query('select count(*)::int n from game.items where id = any($1::uuid[])', [[dag.sid, box.sid, bd.sid]])).rows[0].n; assert.equal(held, 0, 'gone from the character in the same write');
  const j = (await srv.db.query(`select op from game.econ_journal where op like 'house.%' and detail->>'house' = $1`, [houseId])).rows.map((r: any) => r.op);
  for (const op of ['house.down', 'house.secure', 'house.put']) assert.ok(j.includes(op), op + ' journaled');
  crash(srv);
});
test('after a restart the house holds the same things; release goes back into the backpack in the database', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world;
  const h = W.housesOf('anniabreen').get(houseId)!; assert.equal(h.store.size, 3); assert.equal(h.store.get(storedId)!.box, boxId); assert.equal(h.store.get(storedId)!.it.qty, 4);
  const wO = await join(srv, O.c, ownerId), a = W.actors.get(ownerId)!; a.s.x = h.store.get(lockedId)!.x; a.s.y = h.store.get(lockedId)!.y; (W as any).place(a);
  assert.equal(await house(wO, { op: 'release', id: houseId, item: lockedId }), null);
  assert.equal((await srv.db.query('select count(*)::int n from game.house_items where id = $1', [lockedId])).rows[0].n, 0);
  assert.equal((await srv.db.query('select character_id from game.items where id = $1', [lockedId])).rows[0].character_id, ownerId, 'the dagger is the owner\'s again');
});
