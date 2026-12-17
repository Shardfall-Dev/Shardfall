/* Server Economy v1 over the real gateway and database: keepers announced in view, buying and selling at the build's prices
   saved to game.items at once, the bank (container 'bank') kept across a reconnect, and forged or out-of-reach counter
   messages refused. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import pg = require('pg');
import { ADMIN_DB, startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
let srv: TestServer;
before(async () => { srv = await startServer({}); });
after(async () => { await srv?.close(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const post = (name: string) => ECO.posts.find(p => p.name === name)!;
const spotBy = (name: string) => { const p = post(name); return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(tag: string, near: string) {
  const u = await signUp(srv); const ch = (await u.c.post(RT, creation(uniq(tag)))).json.character; const s = spotBy(near);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: s.x, y: s.y })]);
  return Object.assign(u, { ch });
}
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }
const units = async (id: string, def: string, container = 'pack') => Number((await srv.db.query('select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = $3', [id, def, container])).rows[0].n);
async function cmd(w: WsClient, p: any) { const id = w.send('counter', p); await sleep(200); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
const keeperIn = (w: WsClient, name: string) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === name, 5000);

test('a shop: the keeper is in view, buying and selling at the build’s prices are saved to the database at once', async () => {
  const a = await player('Shopper', 'Gus, provisioner'); const { w, welcome } = await join(a);
  assert.equal(welcome.p.authoritative.economy, true);
  const gus = await keeperIn(w, 'Gus, provisioner'); assert.equal(gus.p.counter, 'shop');
  assert.equal(await cmd(w, { op: 'open', at: gus.p.nid }), null);
  const view = await w.wait(m => m.type === 'counter' && m.p.nid === gus.p.nid); assert.equal(view.p.kind, 'shop');
  assert.ok(view.p.stock.some((s: any) => s.itemDef === 'bandage' && s.price === SF.PRICES.bandage));
  const g0 = await units(a.ch.id, 'gold'), b0 = await units(a.ch.id, 'bandage');
  assert.equal(await cmd(w, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 5 }), null); await sleep(300);
  assert.equal(await units(a.ch.id, 'gold'), g0 - SF.PRICES.bandage * 5); assert.equal(await units(a.ch.id, 'bandage'), b0 + 5);
  const inv = await w.wait(m => m.type === 'inv' && m.p.pack.some((i: any) => i.itemDef === 'bandage' && i.qty === b0 + 5));
  const band = inv.p.pack.find((i: any) => i.itemDef === 'bandage');
  assert.equal(await cmd(w, { op: 'sell', at: gus.p.nid, item: band.id, qty: 2 }), null); await sleep(300);
  assert.equal(await units(a.ch.id, 'gold'), g0 - SF.PRICES.bandage * 5 + SF.lotGold({ id: 'bandage' }, 2, Math.max(1, Math.floor(SF.PRICES.bandage * .4))));   // GP-01: bandages are sold by the lot
  assert.equal(await units(a.ch.id, 'bandage'), b0 + 3);
  w.close(); await sleep(200);
});

test('the bank: deposited gold is saved in the bank container and is still there after a reconnect; withdraw brings it back', async () => {
  const a = await player('Saver', 'Odile, banker'); let { w } = await join(a);
  const odile = await keeperIn(w, 'Odile, banker'); const g0 = await units(a.ch.id, 'gold');
  assert.equal(await cmd(w, { op: 'depositgold', at: odile.p.nid }), null); await sleep(300);
  assert.equal(await units(a.ch.id, 'gold'), 0); assert.equal(await units(a.ch.id, 'gold', 'bank'), g0);
  w.close(); await sleep(400); ({ w } = await join(a));
  const again = await keeperIn(w, 'Odile, banker'); assert.equal(await cmd(w, { op: 'open', at: again.p.nid }), null);
  const view = await w.wait(m => m.type === 'counter' && m.p.kind === 'bank'); assert.equal(view.p.gold, g0);
  const coins = view.p.bank.find((i: any) => i.itemDef === 'gold');
  assert.equal(await cmd(w, { op: 'withdraw', at: again.p.nid, item: coins.id }), null); await sleep(300);
  assert.equal(await units(a.ch.id, 'gold'), g0); assert.equal(await units(a.ch.id, 'gold', 'bank'), 0);
  w.close(); await sleep(200);
});

test('the bank: part of a stack out of the bank is saved at once, survives a crash and a restart, and no item is made, lost or given a second id (#492)', async () => {
  const first = await startServer({}, { keep: true }); let second: TestServer | null = null;
  try {
    const sess = await first.app.sessions.create({ user: { id: 'bank-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);   // a sign-in without the auth service (as tests/server/conservation.test.ts)
    const u = { c: new Client(first.base) }; u.c.cookies.set('sf_session', sess.token); u.c.csrf = sess.csrf; const made = await u.c.post(RT, creation(uniq('Parter'))); assert.equal(made.status, 201, made.text); const ch = made.json.character; const s = spotBy('Odile, banker');
    await first.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: s.x, y: s.y })]);
    const { w } = await WsClient.open(first, u.c); assert.ok(w); w!.send('hello', { characterId: ch.id }); await w!.wait(m => m.type === 'welcome');
    const odile = await keeperIn(w!, 'Odile, banker');
    const rows = async (db: any, def: string, container: string) => Number((await db.query('select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = $3', [ch.id, def, container])).rows[0].n);
    const g0 = await rows(first.db, 'gold', 'pack'); assert.ok(g0 > 40);
    assert.equal(await cmd(w!, { op: 'depositgold', at: odile.p.nid }), null); await sleep(300);
    const view = (assert.equal(await cmd(w!, { op: 'open', at: odile.p.nid }), null), await w!.wait(m => m.type === 'counter' && m.p.kind === 'bank')); const coins = view.p.bank.find((i: any) => i.itemDef === 'gold');
    assert.match(await cmd(w!, { op: 'withdraw', at: odile.p.nid, item: coins.id, qty: g0 + 1 }) || '', /invalid quantity/i);   // more than the stack: refused
    for (const qty of [0, 1.5]) { const id = w!.send('counter', { op: 'withdraw', at: odile.p.nid, item: coins.id, qty }); assert.equal((await w!.wait(m => m.type === 'error' && m.id === id)).p.code, 'bad_payload'); }
    assert.equal(await rows(first.db, 'gold', 'bank'), g0, 'bad amounts moved nothing'); assert.equal(await rows(first.db, 'gold', 'pack'), 0);
    assert.equal(await cmd(w!, { op: 'withdraw', at: odile.p.nid, item: coins.id, qty: 40 }), null); await sleep(400);
    assert.equal(await rows(first.db, 'gold', 'bank'), g0 - 40); assert.equal(await rows(first.db, 'gold', 'pack'), 40);
    const ids = async (db: any) => (await db.query('select id from game.items where character_id = $1', [ch.id])).rows.map((r: any) => r.id);
    const i1 = await ids(first.db); assert.equal(new Set(i1).size, i1.length, 'every item row has its own id');
    assert.ok(i1.includes(coins.id), 'the banked remainder kept its id');
    /* kill -9: nothing more is saved */
    first.app.world.stop(); first.app.living!.stop(); (first.app.gateway as any).onFenced(); w!.close();
    second = await startServer({}, { dbUrl: first.dbUrl, keep: true });
    assert.equal(await rows(second.db, 'gold', 'bank'), g0 - 40, 'after the restart the bank holds the rest'); assert.equal(await rows(second.db, 'gold', 'pack'), 40, 'and the pack the part');
    const i2 = await ids(second.db); assert.deepEqual([...i2].sort(), [...i1].sort(), 'the same item ids, none new, none gone');
    const j = await WsClient.open(second, u.c); j.w!.send('hello', { characterId: ch.id }); await j.w!.wait(m => m.type === 'welcome');
    const od2 = await keeperIn(j.w!, 'Odile, banker'); assert.equal(await cmd(j.w!, { op: 'open', at: od2.p.nid }), null);
    const v2 = await j.w!.wait(m => m.type === 'counter' && m.p.kind === 'bank'); assert.equal(v2.p.gold, g0 - 40);
    assert.equal(await cmd(j.w!, { op: 'withdraw', at: od2.p.nid, item: coins.id, qty: 5 }), null); await sleep(400);
    assert.equal(await rows(second.db, 'gold', 'bank'), g0 - 45); assert.equal(await rows(second.db, 'gold', 'pack'), 45);
    j.w!.close(); await sleep(200);
  } finally {
    await second?.close().catch(() => { }); await first.close().catch(() => { });
    const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${first.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end();
  }
});

test('forged and out-of-reach counter messages are refused and change nothing', async () => {
  const a = await player('Cheat', 'Gus, provisioner'); const b = await player('Mark', 'Gus, provisioner'); const { w } = await join(a);
  const gus = await keeperIn(w, 'Gus, provisioner'); const g0 = await units(a.ch.id, 'gold');
  for (const p of [{ op: 'buy', at: gus.p.nid, itemDef: 'bandage', price: 0 }, { op: 'sell', at: gus.p.nid, item: crypto.randomUUID(), gold: 1e6 }, { op: 'steal', at: gus.p.nid }, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: -3 }]) {
    const id = w.send('counter', p); const e = await w.wait(m => m.type === 'error' && m.id === id); assert.equal(e.p.code, 'bad_payload', JSON.stringify(p));
  }
  const bRows = (await srv.db.query('select id from game.items where character_id = $1', [b.ch.id])).rows;
  assert.match(await cmd(w, { op: 'sell', at: gus.p.nid, item: bRows[0].id }) || '', /not in your backpack/, 'someone else\'s item is not yours to sell');
  assert.match(await cmd(w, { op: 'buy', at: gus.p.nid, itemDef: 'plate_chest' }) || '', /not for sale here/);
  assert.match(await cmd(w, { op: 'open', at: 999999 }) || '', /no one at that counter/);
  assert.equal(await units(a.ch.id, 'gold'), g0, 'no gold moved');
  w.close(); await sleep(200);
});

/* launch QA 2026-12-17 finding 3: a sale whose coins the seller cannot carry pays the rest into the bank (SF.PAYOUT_OVERFLOW 'bank');
   that split is saved with the sale at once, survives a kill -9 and a restart, keeps every other item's id, makes no item twice and
   the journal's shop_sell row is the whole payout */
test('a sale past the carrying limit: the coins that do not fit are saved in the bank, through a crash and a restart, ids kept', async () => {
  const first = await startServer({}, { keep: true }); let second: TestServer | null = null;
  try {
    const sess = await first.app.sessions.create({ user: { id: 'heavy-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
    const u = { c: new Client(first.base) }; u.c.cookies.set('sf_session', sess.token); u.c.csrf = sess.csrf; const made = await u.c.post(RT, creation(uniq('Heavy'))); assert.equal(made.status, 201, made.text); const ch = made.json.character; const s = spotBy('Gus, provisioner');
    await first.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: s.x, y: s.y })]);
    const { w } = await WsClient.open(first, u.c); assert.ok(w); w!.send('hello', { characterId: ch.id }); await w!.wait(m => m.type === 'welcome');
    const gus = await keeperIn(w!, 'Gus, provisioner');
    const W = first.app.world as any, SFw = W.SF, a = W.actors.get(ch.id)!;
    a.ch.pack.items.push(SFw.newItem('vendor_contract', 1, null)); a.ch.pack.items.push(SFw.newItem('gold', Math.max(0, SFw.EQ.goldRoom(a.ch)), null)); W.inventoryChanged(a, true); await sleep(500);
    assert.equal(SFw.EQ.goldRoom(a.ch), 0, 'the seller is at the limit');
    const rows = async (db: any, def: string, container: string) => Number((await db.query('select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = $3', [ch.id, def, container])).rows[0].n);
    const ids = async (db: any) => (await db.query('select id from game.items where character_id = $1', [ch.id])).rows.map((r: any) => r.id as string);
    const pack0 = await rows(first.db, 'gold', 'pack'), bank0 = await rows(first.db, 'gold', 'bank'), i0 = await ids(first.db);
    const vc = a.ch.pack.items.find((i: any) => i.id === 'vendor_contract'); assert.ok(vc.sid && i0.includes(vc.sid), 'the contract is saved');
    assert.equal(await cmd(w!, { op: 'sell', at: gus.p.nid, item: vc.sid }), null); await sleep(500);
    const pack1 = await rows(first.db, 'gold', 'pack'), bank1 = await rows(first.db, 'gold', 'bank'), paid = pack1 + bank1 - pack0 - bank0;
    assert.ok(paid > 0 && bank1 > bank0, 'paid ' + paid + ', ' + (bank1 - bank0) + ' of it into the bank');
    assert.ok(SFw.containerKg(a.ch.pack) <= SFw.EQ.capFor(a.ch).kg + 1e-9, 'never past the limit');
    assert.equal(await rows(first.db, 'vendor_contract', 'pack'), 0, 'the contract is gone');
    const j = (await first.db.query(`select gold from game.econ_journal where actor = $1 and op = 'counter.sell'`, [ch.id])).rows;
    assert.equal(j.length, 1); assert.equal(Number(j[0].gold), paid, 'one shop_sell row for the whole payout');
    const i1 = await ids(first.db); assert.equal(new Set(i1).size, i1.length, 'every item row has its own id');
    assert.ok(!i1.includes(vc.sid)); for (const id of i0) if (id !== vc.sid) assert.ok(i1.includes(id), 'kept id ' + id);
    /* kill -9 */
    first.app.world.stop(); first.app.living!.stop(); (first.app.gateway as any).onFenced(); w!.close();
    second = await startServer({}, { dbUrl: first.dbUrl, keep: true });
    assert.equal(await rows(second.db, 'gold', 'pack'), pack1); assert.equal(await rows(second.db, 'gold', 'bank'), bank1, 'the bank part survived the restart');
    assert.deepEqual([...(await ids(second.db))].sort(), [...i1].sort(), 'the same ids after the restart');
    const k = await WsClient.open(second, u.c); k.w!.send('hello', { characterId: ch.id }); await k.w!.wait(m => m.type === 'welcome');
    const a2 = (second.app.world as any).actors.get(ch.id); assert.equal(SFw.count(a2.ch.pack, 'gold') + SFw.count(a2.ch.bank, 'gold'), pack1 + bank1, 'rejoined with every coin');
    k.w!.close(); await sleep(200);
  } finally {
    await second?.close().catch(() => { }); await first.close().catch(() => { });
    const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${first.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end();
  }
});
