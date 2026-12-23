/* MP-02-04 over the real gateway and database: the economy journal (game.econ_journal, server/src/world/ledger.ts).
     · a new character's purse, a purchase, a sale, a bank deposit and a drop are each one row with its own transaction id,
       committed with the change: the audit finds the supply the journal accounts for equal to the gold that exists, per
       holder too;
     · a failed write leaves no row, and its row is written once with the retry;
     · the journal is append-only (the database refuses an update or a delete);
     · after a restart a command sent again with the same retry key is answered from the journal, never applied twice;
     · the first boot after the migration opens the journal once with the gold that already existed; a purge is a sink. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import P = require('../../shared/protocol');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { auditSupply, insertEntries, journalGold, journalGone, openRealm, Ledger, GROUND } from '../../server/src/world/ledger';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const shut = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string, near = GUS) {
  const s = await srv.app.sessions.create({ user: { id: 'led-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(near);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const sendAs = (w: WsClient, type: string, p: object, id: string) => { w.send(type, p, JSON.stringify({ v: P.PROTOCOL_VERSION, type, id, p })); return id; };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const units = async (db: pg.Pool, id: string, def: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const rows = async (db: pg.Pool, actor: string) => (await db.query(`select * from game.econ_journal where actor = $1 order by seq`, [actor])).rows;
const keeperOf = (w: WsClient, name: string) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === name, 5000);
/* the audit after everything in memory is saved (the characters' writes and a world save) */
async function audited(s: TestServer) { await settle(s); await s.app.living!.save(); await settle(s); return auditSupply(s.app.db, REALM); }

let srv: TestServer;
before(async () => { srv = await boot(); });

test('the first boot opens the journal once; a new character\'s purse is a source recorded with the character', async () => {
  const opening = (await srv.db.query(`select * from game.econ_journal where realm_id = $1 and op = 'opening'`, [REALM])).rows;
  assert.equal(opening.length, 1, 'opened at boot'); assert.equal(opening[0].category, 'opening');
  const p = await player(srv, 'Purse');
  const [starter] = await rows(srv.db, p.ch.id);
  assert.equal(starter.op, 'starter'); assert.equal(starter.category, 'starter');
  assert.equal(Number(starter.gold), await units(srv.db, p.ch.id, 'gold')); assert.equal(Number(starter.moves[p.ch.id]), Number(starter.gold));
  const a = await audited(srv); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
});

test('a purchase, a sale, a deposit and a drop are each one row with its own transaction id, committed with the change; the audit balances', async () => {
  const p = await player(srv, 'Trader'); const w = await join(srv, p.c, p.ch.id); const gus = await keeperOf(w, GUS);
  const buy = 'buy-' + crypto.randomUUID();
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 4 }, buy); await answer(w, buy, 'saved');
  const live = srv.app.world.actors.get(p.ch.id)!; const band = live.ch.pack.items.find((i: any) => i.id === 'bandage');
  const nb = band.qty, sell = w.send('counter', { op: 'sell', at: gus.p.nid, item: band.sid, qty: nb });   // GP-01: bandages sell by the lot await answer(w, sell, 'saved');
  const coins = live.ch.pack.items.find((i: any) => i.id === 'gold');
  const drop = w.send('item', { op: 'drop', item: coins.sid, qty: 9 }); await answer(w, drop, 'saved');
  const list = await rows(srv.db, p.ch.id);
  assert.deepEqual(list.map(r => r.op), ['starter', 'counter.buy', 'counter.sell', 'item.drop']);
  const [, b, s, d] = list;
  assert.equal(b.category, 'shop_buy'); assert.equal(Number(b.gold), -SF.PRICES.bandage * 4); assert.equal(b.request_id, buy, 'the retry key is kept');
  assert.equal(s.category, 'shop_sell'); assert.equal(Number(s.gold), SF.lotGold(band, nb, Math.max(1, Math.floor(SF.PRICES.bandage * .4))));
  assert.equal(s.request_id, null, 'a short id is not kept');
  assert.equal(d.category, null); assert.equal(Number(d.gold), 0); assert.deepEqual(d.moves, { [p.ch.id]: -9, ground: 9 });
  assert.equal(new Set(list.map(r => r.tx_id)).size, list.length);
  const a = await audited(srv);
  assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  assert.ok(a.sinks.shop_buy >= SF.PRICES.bandage * 4 && a.sources.shop_sell >= 1 && a.sources.starter > 0);
  const view = (await srv.db.query(`select * from game.econ_totals where realm_id = $1`, [REALM])).rows;
  assert.ok(view.some(r => r.category === 'shop_buy' && r.kind === 'sink'), 'sources and sinks by category');
  /* the bank: gold moves within the character, the supply does not change */
  const q = await player(srv, 'Banker', 'Odile, banker'); const w2 = await join(srv, q.c, q.ch.id); const odile = await keeperOf(w2, 'Odile, banker');
  const dep = w2.send('counter', { op: 'depositgold', at: odile.p.nid }); await answer(w2, dep, 'saved');
  const [, dr] = await rows(srv.db, q.ch.id); assert.equal(dr.op, 'counter.depositgold'); assert.equal(Number(dr.gold), 0); assert.ok(dr.detail.bank > 0);
  w.close(); w2.close(); await sleep(300);
});

test('a write that fails leaves no row; the retry writes it once; the journal refuses updates and deletes', async () => {
  const p = await player(srv, 'Failer'); const w = await join(srv, p.c, p.ch.id); const gus = await keeperOf(w, GUS);
  await srv.db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin raise exception 'injected items write failure'; end $$`);
  await srv.db.query(`create trigger sf_fail_items before insert on game.items for each row execute function public.sf_fail_items()`);
  const buy = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 }); await answer(w, buy, 'unsaved');
  assert.equal((await rows(srv.db, p.ch.id)).length, 1, 'only the starter row: the failed write left none');
  await srv.db.query(`drop trigger sf_fail_items on game.items`);
  await answer(w, buy, 'saved');
  const list = await rows(srv.db, p.ch.id); assert.deepEqual(list.map(r => r.op), ['starter', 'counter.buy'], 'written once');
  await assert.rejects(srv.db.query(`update game.econ_journal set gold = 0 where tx_id = $1`, [list[1].tx_id]), /append-only/);
  await assert.rejects(srv.db.query(`delete from game.econ_journal where tx_id = $1`, [list[1].tx_id]), /append-only/);
  w.close(); await sleep(300);
});

test('a request id the database cannot keep (astral characters, a NUL) is not kept as a retry key and never blocks the write', async () => {
  const p = await player(srv, 'Oddid'); const w = await join(srv, p.c, p.ch.id);
  const live = srv.app.world.actors.get(p.ch.id)!;
  for (const id of ['\u{1F600}'.repeat(8), 'abcdefghijklmno\u0000', 'with spaces in it ok']) {
    const coins = live.ch.pack.items.find((i: any) => i.id === 'gold');
    sendAs(w, 'item', { op: 'drop', item: coins.sid, qty: 1 }, id); await answer(w, id, 'saved'); await sleep(150);
  }
  const drops = (await rows(srv.db, p.ch.id)).filter(r => r.op === 'item.drop');
  assert.equal(drops.length, 3); assert.ok(drops.every(r => r.request_id === null));
  assert.equal(srv.app.gateway.degraded().degraded, false);
  w.close(); await sleep(300);
});

test('an account deleted outright: the gold of its characters leaves with one sink row each', async () => {
  const p = await player(srv, 'Gone'); const acct = (await srv.db.query('select account_id from game.characters where id = $1', [p.ch.id])).rows[0].account_id;
  const g = await units(srv.db, p.ch.id, 'gold');
  const c = await srv.db.connect();
  try { await c.query('begin'); await journalGone(c, 'ch.account_id = $1', [acct]); await c.query('delete from game.characters where account_id = $1', [acct]); await c.query('commit'); } finally { c.release(); }
  const [row] = (await srv.db.query(`select * from game.econ_journal where op = 'purge' and actor = $1`, [p.ch.id])).rows;
  assert.equal(Number(row.gold), -g);
  const a = await audited(srv); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
});

test('after a restart, a command sent again with the same retry key is answered from the journal, never applied twice; nothing is reconciled', async () => {
  const p = await player(srv, 'Retry'); let w = await join(srv, p.c, p.ch.id); let gus = await keeperOf(w, GUS);
  const key = 'buy-' + crypto.randomUUID();
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 }, key); await answer(w, key, 'saved');
  const b1 = await units(srv.db, p.ch.id, 'bandage');
  w.close(); await sleep(200);
  const url = srv.dbUrl; await shut(srv); srv = await boot(url);
  w = await join(srv, p.c, p.ch.id); gus = await keeperOf(w, GUS);
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 }, key);
  const rep = await answer(w, key, 'saved'); assert.equal(rep.p.replay, true, 'answered, not applied');
  await sleep(300); assert.equal(await units(srv.db, p.ch.id, 'bandage'), b1, 'bought once');
  assert.equal((await srv.db.query(`select count(*)::int as n from game.econ_journal where op in ('opening', 'reconcile')`)).rows[0].n, 1, 'opened once, nothing to reconcile');
  const a = await audited(srv); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  w.close(); await sleep(300);
});

test('a journal opened on old data counts the gold that already existed, once; a purge is a sink', async () => {
  const p = await player(srv, 'Elder');
  const url = srv.dbUrl; await shut(srv);
  /* as if this database predates the journal: no rows, and gold no journal row explains */
  const c = new pg.Client({ connectionString: url }); await c.connect();
  await c.query(`alter table game.econ_journal disable trigger user`); await c.query(`delete from game.econ_journal`); await c.query(`alter table game.econ_journal enable trigger user`);
  await c.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'bank', null, 0, 'gold', 500, '{}')`, [p.ch.id]);
  await c.end();
  srv = await boot(url);
  const opening = (await srv.db.query(`select * from game.econ_journal where op = 'opening'`)).rows;
  assert.equal(opening.length, 1); assert.equal(Number(opening[0].moves[p.ch.id]), await units(srv.db, p.ch.id, 'gold'), 'the old gold is the opening');
  let a = await audited(srv); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  /* deleted, past the recovery window, purged: the gold leaves with a row */
  const g = await units(srv.db, p.ch.id, 'gold');
  await srv.db.query(`update game.characters set deleted_at = now() - interval '40 days', purge_after = now() - interval '1 day' where id = $1`, [p.ch.id]);
  assert.ok(await srv.app.chars.purge() >= 1);
  const purge = (await srv.db.query(`select * from game.econ_journal where op = 'purge' and actor = $1`, [p.ch.id])).rows;
  assert.equal(purge.length, 1); assert.equal(Number(purge[0].gold), -g); assert.equal(purge[0].category, 'purge');
  a = await audited(srv); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
});

test('a boot counts the ground from the last boot\'s row, not the whole journal, and agrees with the whole journal\'s sum (PL-07-01)', async () => {
  const db = srv.app.db, L = new Ledger(), fence = srv.app.living!.fenceFor(REALM)!, who = crypto.randomUUID();
  const moved = (g: number) => insertEntries(db as any, [L.entry({ realm: REALM, op: 'item.drop', actor: who, moves: { [who]: -g, [GROUND]: g } })]);
  const whole = async () => (await journalGold(db as any, REALM))[GROUND] || 0;
  const last = async () => (await srv.db.query(`select op, gold::int as gold, detail from game.econ_journal where realm_id = $1 and category = 'reconcile' order by seq desc limit 1`, [REALM])).rows[0];
  await moved(50); const g1 = await whole();
  assert.deepEqual(await openRealm(db, L, fence, g1), {}, 'nothing differs');
  const c1 = await last(); assert.equal(c1.op, 'checkpoint'); assert.equal(c1.gold, 0); assert.equal(c1.detail.restored, g1);
  await moved(30); await moved(-10);
  assert.deepEqual(await openRealm(db, L, fence, g1 + 15), { reconciled: -5 }, 'the moves since the checkpoint count, once');
  assert.equal(await whole(), g1 + 15, 'the whole journal says the same');
  assert.deepEqual(await openRealm(db, L, fence, g1 + 15), {}, 'a reconcile row is a checkpoint too');
  /* what lies before the last boot's row is not read again: a boot stays quick however long the journal grows */
  await srv.db.query('alter table game.econ_journal disable trigger econ_journal_append_only');
  await srv.db.query(`update game.econ_journal set moves = '{"ground": 999999}' where actor = $1`, [who]);
  assert.deepEqual(await openRealm(db, L, fence, g1 + 15), {}, 'older rows are not summed');
  const a = await auditSupply(db, REALM); assert.ok(!Object.values(a.sinks).some(v => Object.is(v, -0) || v === 0), 'a checkpoint is no sink');
});
