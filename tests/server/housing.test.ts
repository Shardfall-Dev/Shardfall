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
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, untilDeletable, type TestServer, offerSettled } from './helpers';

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
function site(skip = 0) {
  let n = 0;
  for (let y = 820; y < M.H - 30; y += 9) for (let x = 920; x < M.W - 30; x += 11) {
    if (!H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const q = H.outside(H.doorOf('cottage_timber', x, y, 'S')!), st = { x: q.x, y: q.y + 1.2 }, st2 = { x: q.x + 1, y: q.y + 1.9 };   // the friend just off the margin (nobody but the placer may stand on it)
    if (COL.canStand(T.world, st.x, st.y) && COL.canStand(T.world, st2.x, st2.y) && n++ === skip) return { x, y, st, st2 };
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
  // the owner and a co-owner cannot be deleted (here: not while in the world, PL-05-02; the house rule is checked after the restart)
  const del = await O.c.post(`/api/characters/${O.ch.id}/delete`, { confirmName: O.name }); assert.equal(del.status, 409, del.text);
  assert.equal(await house(wO, { op: 'list', id: houseId, list: 'coowners', nid: f.nid }), null);
  const del2 = await F.c.post(`/api/characters/${F.ch.id}/delete`, { confirmName: F.name }); assert.equal(del2.status, 409, del2.text);
  // house looks: the crafter's deed leaves the backpack and the look goes on the house in one write …
  const deeds = async () => (await srv.db.query(`select item_def from game.items where character_id = $1 and item_def like 'look\\_%' order by item_def`, [O.ch.id])).rows.map((r: any) => r.item_def);
  for (const id of ['look_roof_fine', 'look_garden']) a.ch.pack.items.push(SF.newItem(id, 1, null)); W.inventoryChanged(a, true); await sleep(400);
  assert.deepEqual(await deeds(), ['look_garden', 'look_roof_fine']);
  assert.equal(await house(wO, { op: 'look', id: houseId, look: { roof: 'moss' } }), null);
  assert.deepEqual((await srv.db.query('select flags from game.houses where id = $1', [houseId])).rows[0].flags.look, { roof: 'moss' }); assert.deepEqual(await deeds(), ['look_garden']);
  // … and when the server dies with the next one on its way, both are done or neither (read after the restart below)
  house(wO, { op: 'look', id: houseId, look: { roof: 'moss', garden: 'cottage' } }).catch(() => {}); await sleep(8);
  crash(srv);
});

test('after a restart the house stands with its lists, name and lock; the door is shut; a co-owner who leaves can be deleted', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world;
  const h = W.housesOf('anniabreen').get(houseId)!; assert.ok(h, 'loaded');
  { const left = (await srv.db.query(`select count(*)::int n from game.items where character_id = $1 and item_def = 'look_garden'`, [ownerId])).rows[0].n, look = h.flags.look as any;
    assert.equal(look.roof, 'moss', 'the look came back'); assert.equal(left, look.garden === 'cottage' ? 0 : 1, 'the deed is gone if and only if the garden is there'); }
  assert.equal(h.name, 'Hearth Rest'); assert.deepEqual(h.lists.coowners, [friendId]); assert.equal(h.flags.keyId, keyAfter); assert.equal(h.doorOpen, false);
  const door = H.doorOf(h.plan, h.x, h.y, h.side)!; assert.equal(COL.canStand(W.worldOf('anniabreen'), door.x + .5, door.y), false, 'shut at start');
  // out of the world, the owner and the co-owner are refused by the house rule
  const delO = await O.c.post(`/api/characters/${ownerId}/delete`, { confirmName: O.name }); assert.equal(delO.status, 409, delO.text); assert.equal(delO.json.error?.code ?? delO.json.code, 'owns_house');
  const delF = await F.c.post(`/api/characters/${friendId}/delete`, { confirmName: F.name }); assert.equal(delF.status, 409, delF.text); assert.equal(delF.json.error?.code ?? delF.json.code, 'owns_house');
  const wF = await join(srv, F.c, friendId);
  assert.equal(await house(wF, { op: 'unlist', id: houseId, list: 'coowners', ref: listRef(houseId, friendId) }), null, 'the co-owner leaves');
  assert.deepEqual((await srv.db.query('select lists from game.houses where id = $1', [houseId])).rows[0].lists.coowners, []);
  wF.close(); await untilDeletable(srv, friendId);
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

/* MP-08h-05: the upkeep purse and the hourly pass in the database; a house left unpaid falls, its rows go and its things lie in ruins
   on the saved ground, in one transaction */
import { auditSupply } from '../../server/src/world/ledger';
test('MP-08h-05: prepaying at the sign puts the purse in the house row with the gold that left the backpack', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world, SF = (W as any).SF;
  const h = W.housesOf('anniabreen').get(houseId)!; assert.equal(h.store.size, 2, 'the box and the bandages');
  const wO = await join(srv, O.c, ownerId), a = W.actors.get(ownerId)!;
  a.ch.pack.items.push(SF.newItem('gold', 3000, null)); W.inventoryChanged(a, true); await sleep(400);
  const q = H.outside(H.doorOf(h.plan, h.x, h.y, h.side)!); a.s.x = q.x; a.s.y = q.y + .4; (W as any).place(a);
  const pack0 = Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = 'gold' and container = 'pack'`, [ownerId])).rows[0].n);
  assert.equal(await house(wO, { op: 'prepay', id: houseId, gold: 3000 }), null);
  const row = (await srv.db.query('select upkeep from game.houses where id = $1', [houseId])).rows[0]; assert.equal(row.upkeep.purse, 3000);
  const pack1 = Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = 'gold' and container = 'pack'`, [ownerId])).rows[0].n);
  assert.equal(pack0 - pack1, 3000, 'the same write');
  const j = (await srv.db.query(`select gold, moves from game.econ_journal where op = 'house.prepay' and detail->>'house' = $1`, [houseId])).rows; assert.equal(j.length, 1);
  assert.equal(Number(j[0].gold), 0); assert.equal(Number(j[0].moves['house:' + houseId]), 3000);
  crash(srv);
});
test('MP-08h-05: the hourly pass pays from the purse in a write of its own; four unpaid weeks and the house falls into ruins on the ground', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world, G = srv.app.gateway as any, R = 'anniabreen', key = 'house:' + houseId;
  const h = W.housesOf(R).get(houseId)!; const fee = H.upkeep(h.plan); assert.equal(h.up.purse, 3000);
  const at = (t: number) => { W.houseWall = () => (t + W.houseClockOff(R)) * 1000; };
  at(h.up.due + 10); await G.housePassNow();
  let row = (await srv.db.query('select upkeep from game.houses where id = $1', [houseId])).rows[0]; assert.equal(row.upkeep.purse, 3000 - fee, 'the week left the purse in the database');
  const paid = (await srv.db.query(`select gold, category from game.econ_journal where op = 'house.upkeep' and detail->>'house' = $1`, [houseId])).rows;
  assert.equal(paid.length, 1); assert.equal(paid[0].category, 'housing'); assert.equal(Number(paid[0].gold), -fee);
  // left unpaid: the purse and the bank run out, four weeks go by
  const bank = Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = 'gold' and container = 'bank'`, [ownerId])).rows[0].n);
  const sim = JSON.parse(JSON.stringify(h.up)); let b = bank; const now = h.up.due + 14 * H.WEEK + 10; const r = H.pass(sim, now, () => b, n => { b -= n; }); assert.equal(r.fell, 'unpaid');
  at(now); await G.housePassNow();
  assert.equal(W.housesOf(R).has(houseId), false, 'gone from the world');
  assert.equal((await srv.db.query('select count(*)::int n from game.houses where id = $1', [houseId])).rows[0].n, 0, 'the row is gone');
  assert.equal((await srv.db.query('select count(*)::int n from game.house_items where house_id = $1', [houseId])).rows[0].n, 0, 'and its items');
  const ground = (await srv.db.query(`select r->>'n' as n, it->>0 as sid, it->>1 as def, (it->>2)::bigint as qty from game.world_state w, jsonb_array_elements(w.data->'rows') r, jsonb_array_elements(r->'it') it
    where w.realm_id = $1 and w.key = 'ground' and r->>'n' like 'ruins of %'`, [R])).rows;
  assert.deepEqual(ground.filter((g: any) => g.def !== 'gold').map((g: any) => g.sid).sort(), [boxId, storedId].sort(), 'the box and its bandages lie in the ruins, under their own ids');
  assert.equal(ground.filter((g: any) => g.def === 'gold').reduce((n: number, g: any) => n + Number(g.qty), 0), sim.purse, 'what was left in the purse');
  const fall = (await srv.db.query(`select moves from game.econ_journal where op = 'house.fall' and detail->>'house' = $1`, [houseId])).rows; assert.equal(fall.length, 1);
  assert.equal([...W.settling.values()].some(v => v.by === key), false, 'settled');
  const au = await auditSupply(srv.db, R); assert.equal(au.holdersOff.some((x: any) => x.holder === key), false, 'the purse adds up: ' + JSON.stringify(au.holdersOff.filter((x: any) => x.holder.startsWith('house:'))));
  crash(srv);
  const s2 = await boot(dbUrl); assert.equal(s2.app.world.housesOf(R).has(houseId), false, 'still gone after a restart');
  const ruins = [...s2.app.world.remains.values()].filter(x => x.name.startsWith('ruins of')); assert.ok(ruins.some(x => x.cont.items.some((i: any) => i.sid === boxId)), 'the ruins are back on the ground');
});

/* MP-08h-06: a house given away is written with the new owner's keys; the new owner folds it back into its deed and the row goes in
   the same write that gives them the deed */
test('MP-08h-06: give a house away, then turn it back into its deed, in the database', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world, SF = (W as any).SF, s = site(4);
  const pop = (W as any).populations.get('anniabreen'); if (pop) for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 16) pop.banish(c);   // no wandering creature on the plot
  const A = await player(srv, 'Giver', s.st), B = await player(srv, 'Taker', s.st2);
  const wA = await join(srv, A.c, A.ch.id), wB = await join(srv, B.c, B.ch.id), a = W.actors.get(A.ch.id)!, b = W.actors.get(B.ch.id)!;
  a.gh = { s: 0, end: 'veteran' } as any; a.peaceAt = W.now - 30;
  const deed = SF.newItem('deed_cottage_timber', 1, null); a.ch.pack.items.push(deed); W.inventoryChanged(a, true); await sleep(400);
  assert.equal(await house(wA, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const id = (await srv.db.query('select id from game.houses where owner_id = $1', [A.ch.id])).rows[0].id as string;
  const q = H.outside(H.doorOf('cottage_timber', s.x, s.y, 'S')!); a.s.x = q.x; a.s.y = q.y + .4; b.s.x = q.x + 1; b.s.y = q.y + .8; (W as any).place(a); (W as any).place(b);
  assert.equal(await house(wA, { op: 'transfer', id, nid: b.nid }), null);
  await wB.wait(m => m.type === 'combat' && m.p.k === 'house' && m.p.op === 'offer' && m.p.id === id, 4000);
  assert.equal(await house(wB, { op: 'accept', id }), null, 'accepted and saved');
  const row = (await srv.db.query('select owner_id, account_id, flags, lists from game.houses where id = $1', [id])).rows[0];
  assert.equal(row.owner_id, B.ch.id); assert.equal(row.account_id, (await srv.db.query('select account_id from game.characters where id = $1', [B.ch.id])).rows[0].account_id);
  const keys = (await srv.db.query(`select count(*)::int n from game.items where character_id = $1 and item_def = 'key' and props->>'keyId' = $2`, [B.ch.id, row.flags.keyId])).rows[0].n; assert.equal(keys, 2, 'the new keys with the row');
  assert.equal((await srv.db.query(`select count(*)::int n from game.econ_journal where op = 'house.transfer' and detail->>'house' = $1`, [id])).rows[0].n, 1);
  // the new owner turns it back into its deed: the row goes in the write that brings the deed
  b.s.x = s.x + 2.5; b.s.y = s.y + 3; (W as any).place(b);
  assert.equal(await house(wB, { op: 'demolish', id }), null);
  assert.equal((await srv.db.query('select count(*)::int n from game.houses where id = $1', [id])).rows[0].n, 0, 'the row is gone');
  assert.equal((await srv.db.query(`select count(*)::int n from game.items where character_id = $1 and item_def = 'deed_cottage_timber'`, [B.ch.id])).rows[0].n, 1, 'the deed is theirs in the database');
  assert.equal((await srv.db.query(`select count(*)::int n from game.econ_journal where op = 'house.demolish' and detail->>'house' = $1`, [id])).rows[0].n, 1);
  wA.close(); wB.close(); crash(srv);
  const s2 = await boot(dbUrl); assert.equal(s2.app.world.housesOf('anniabreen').has(id), false, 'still gone after a restart');
});

test('MP-08h-06: a furnished house sold through the trade window: the new owner, the gold and the keys are one transaction', async () => {
  const srv = await boot(dbUrl); const W = srv.app.world, SF = (W as any).SF, s = site(6);
  const pop = (W as any).populations.get('anniabreen'); if (pop) for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 16) pop.banish(c);
  const A = await player(srv, 'Seller', s.st), B = await player(srv, 'Buyer', s.st2);
  const wA = await join(srv, A.c, A.ch.id), wB = await join(srv, B.c, B.ch.id), a = W.actors.get(A.ch.id)!, b = W.actors.get(B.ch.id)!;
  a.gh = { s: 0, end: 'veteran' } as any; a.peaceAt = W.now - 30;
  const deed = SF.newItem('deed_cottage_timber', 1, null); a.ch.pack.items.push(deed); W.inventoryChanged(a, true);
  const purse = SF.newItem('gold', 20000, null); b.ch.pack.items.push(purse); W.inventoryChanged(b, true); await sleep(400);
  assert.equal(await house(wA, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const id = (await srv.db.query('select id from game.houses where owner_id = $1', [A.ch.id])).rows[0].id as string;
  /* furnished: a lock down inside */
  a.s.x = s.x + 2.5; a.s.y = s.y + 3; (W as any).place(a);
  const vase = SF.newItem('dagger', 1, null); a.ch.pack.items.push(vase); W.inventoryChanged(a, true); await sleep(400);
  assert.equal(await house(wA, { op: 'down', id, item: vase.sid }), null);
  const q = H.outside(H.doorOf('cottage_timber', s.x, s.y, 'S')!); a.s.x = q.x; a.s.y = q.y + .4; b.s.x = q.x + 1; b.s.y = q.y + .8; (W as any).place(a); (W as any).place(b);
  await sleep(600);
  const m0 = wA.msgs.length; wA.send('trade', { op: 'open', nid: b.nid });
  const tid = (await wA.wait(m => m.type === 'trade' && m.p.k === 'open' && wA.msgs.indexOf(m) >= m0, 8000)).p.id;
  wA.send('trade', { op: 'house', id: tid, house: id }); wB.send('trade', { op: 'gold', id: tid, gold: 15000 });
  await offerSettled(srv, wA, wB, tid, t => !!t.a.house && t.b.gold === 15000);
  const lastT = (w: WsClient) => [...w.msgs].reverse().find(m => m.type === 'trade')!.p;
  assert.equal(lastT(wB).theirs.house.id, id); assert.equal(lastT(wB).theirs.house.things, 1);
  const rev = lastT(wA).rev, ma = wA.msgs.length;
  wA.send('trade', { op: 'accept', id: tid, rev }); wB.send('trade', { op: 'accept', id: tid, rev });
  await wA.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === 'trade' && wA.msgs.indexOf(m) >= ma, 15000);
  const row = (await srv.db.query('select owner_id, account_id, flags from game.houses where id = $1', [id])).rows[0];
  assert.equal(row.owner_id, B.ch.id, 'the buyer owns it in the database');
  const gold = async (cid: string) => Number((await srv.db.query(`select coalesce(sum(qty), 0) n from game.items where character_id = $1 and item_def = 'gold'`, [cid])).rows[0].n);
  assert.ok(await gold(A.ch.id) >= 15000, 'the seller has the gold'); assert.ok(await gold(B.ch.id) < 20000);
  assert.equal((await srv.db.query(`select count(*)::int n from game.items where character_id = $1 and item_def = 'key' and props->>'keyId' = $2`, [B.ch.id, row.flags.keyId])).rows[0].n, 2, 'the new keys with the row');
  assert.equal((await srv.db.query('select count(*)::int n from game.house_items where house_id = $1', [id])).rows[0].n, 1, 'the lock down stays with the house');
  const j = (await srv.db.query(`select detail from game.econ_journal where op = 'trade' and detail->'houses'->0->>'house' = $1`, [id])).rows;
  assert.equal(j.length, 1, 'one journal row names the house');
  assert.equal(W.houseTradeOwed(A.ch.id), false, 'value commands are open again');
  wA.close(); wB.close(); crash(srv);
  const s2 = await boot(dbUrl); assert.equal(s2.app.world.housesOf('anniabreen').get(id)!.owner, B.ch.id, 'still the buyer\'s after a restart');
});
