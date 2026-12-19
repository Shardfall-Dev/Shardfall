/* MP-02-03 (risks R-03, R-04): value commands are acknowledged after commit, over the real gateway and PostgreSQL.
     · a buy is applied in memory at once but confirmed (combat { k: 'saved' }) only when its write has committed; the
       character's next command waits for that commit;
     · a write that fails is told at once (k: 'unsaved'); the character's item and counter commands are refused while it is
       retried; /api/ready reports it; the retry commits within seconds and the late confirmation follows; memory and the
       database agree;
     · R-04, the split-stack dupe: a drop of 40 of 100 gold whose write fails cannot be picked up by anyone else and is not
       written to the saved ground by a world save; after a crash (kill -9 stand-in) the dropper has 100 and the ground has
       nothing: never 140;
     · a command sent again with the same retry key after a reconnect is answered, never applied twice (also while the first
       is still waiting for the database).
   Delays are a real table lock held by another connection; failures are a real trigger raising inside the server's write. */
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
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const shut = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };
/* kill -9, as near as one process can: nothing more is saved, no socket is served; then the next boot takes the realm */
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
async function injectable(db: pg.Pool) {
  await db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await db.query(`drop trigger if exists sf_fail_items on game.items`);
  await db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
}
const failWrites = (db: pg.Pool, id: string) => db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [id]);
const healWrites = (db: pg.Pool) => db.query('delete from public.sf_fail');

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'ack-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const answered = (w: WsClient, id: string, k: string) => w.msgs.some(m => m.id === id && m.type === 'combat' && m.p.k === k);
/* send with our own request id (a retry key is 16+ characters) */
const sendAs = (w: WsClient, type: string, p: object, id: string) => { w.send(type, p, JSON.stringify({ v: P.PROTOCOL_VERSION, type, id, p })); return id; };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function units(db: pg.Pool, id: string, def: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n); }
async function groundRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
const groundGold = async (db: pg.Pool) => (await groundRows(db)).flatMap(r => r.it).filter((i: any) => i[1] === 'gold').reduce((n: number, i: any) => n + i[2], 0);
const liveGold = (s: TestServer, id: string) => { const a = s.app.world.actors.get(id)!; return SF.count(a.ch.pack, 'gold'); };
async function slowItems(dbUrl: string) {
  const c = new pg.Client({ connectionString: dbUrl }); await c.connect(); await c.query('begin'); await c.query('lock table game.items in exclusive mode');
  return async () => { await c.query('commit'); await c.end(); };
}
const gusOf = (w: WsClient) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === GUS, 5000);
let srv: TestServer;
before(async () => { srv = await boot(); await injectable(srv.db); });

test('a buy is confirmed only after its write commits, and the next command waits for that commit', async () => {
  const p = await player(srv, 'Ack'); const w = await join(srv, p.c, p.ch.id); const gus = await gusOf(w);
  const b0 = await units(srv.db, p.ch.id, 'bandage');
  const release = await slowItems(srv.dbUrl);
  const first = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 });
  const second = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 });
  await sleep(400);
  assert.equal(answered(w, first, 'saved'), false, 'not confirmed while the database has not committed');
  const a = srv.app.world.actors.get(p.ch.id)!;
  assert.equal(SF.count(a.ch.pack, 'bandage'), b0 + 2, 'applied in memory at once (the tick does not wait), the second still waiting');
  await release();
  await answer(w, first, 'saved'); const s2 = await answer(w, second, 'saved');
  assert.equal(s2.p.what, 'counter');
  assert.ok(w.msgs.findIndex(m => m.id === first && m.p.k === 'saved') < w.msgs.findIndex(m => m.id === second && m.p.k === 'saved'), 'confirmed in order');
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 5, 'both are in the database when confirmed');
  const g = (srv.app.gateway as any).counters; assert.ok(g.valueSaved >= 2 && g.ackMsMax >= 300, 'ack time is measured');
  w.close(); await sleep(200);
});

test('a failed write is told at once, refused while retried, confirmed late when the database answers; memory and database agree', async () => {
  const p = await player(srv, 'Unsv'); const w = await join(srv, p.c, p.ch.id); const gus = await gusOf(w);
  const g0 = await units(srv.db, p.ch.id, 'gold'), b0 = await units(srv.db, p.ch.id, 'bandage');
  await failWrites(srv.db, p.ch.id);
  const buy = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 4 });
  const un = await answer(w, buy); assert.equal(un.p.k, 'unsaved', 'the client is told the buy is not saved'); assert.match(un.p.reason, /could not save/);
  const again = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 1 });
  const ref = await answer(w, again); assert.equal(ref.p.k, 'refused'); assert.match(ref.p.reason, /still saving/);
  const ready = await (await fetch(srv.base + '/api/ready')).json() as any;
  assert.equal(ready.saving.degraded, true); assert.equal(ready.saving.characters, 1);
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0, 'nothing written');
  await healWrites(srv.db);
  const late = await answer(w, buy, 'saved'); assert.equal(late.p.late, true, 'confirmed when the retry commits (within seconds, not the 30 s save)');
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 4); assert.equal(await units(srv.db, p.ch.id, 'gold'), g0 - SF.PRICES.bandage * 4);
  assert.equal(liveGold(srv, p.ch.id), g0 - SF.PRICES.bandage * 4, 'memory and database agree');
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 4, 'the refused buy was never applied');
  const ok = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 1 }); await answer(w, ok, 'saved');
  assert.equal(((await (await fetch(srv.base + '/api/ready')).json()) as any).saving.degraded, false);
  w.close(); await sleep(200);
});

test('R-04: a drop whose write failed, then a crash, never duplicates the split gold (nobody else can take it, no world save writes it)', async () => {
  const A = await player(srv, 'Drp'), B = await player(srv, 'Tkr');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id);
  const inv = await wa.wait(m => m.type === 'inv'); const gold = inv.p.pack.find((i: any) => i.itemDef === 'gold'); assert.equal(gold.qty, 100);
  const bGold0 = await units(srv.db, B.ch.id, 'gold'), ground0 = await groundGold(srv.db);
  await failWrites(srv.db, A.ch.id);
  const drop = wa.send('item', { op: 'drop', item: gold.id, qty: 40 });
  assert.equal((await answer(wa, drop)).p.k, 'unsaved');
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 40))!; assert.ok(pile, 'the pile lies in the world');
  const sid = pile.cont.items.find((i: any) => i.qty === 40).sid;
  // B, right beside it, cannot take what A only just put down
  const bt = wb.send('item', { op: 'take', from: pile.nid, item: sid }); const r = await answer(wb, bt);
  assert.equal(r.p.k, 'refused'); assert.match(r.p.reason, /only just put down/);
  const ba = wb.send('item', { op: 'takeall', from: pile.nid }); assert.equal((await answer(wb, ba)).p.k, 'refused');
  await srv.app.living!.save(); await settle(srv);   // a world save while the drop is not in
  assert.equal(await groundGold(srv.db), ground0, 'the world save did not write the 40 to the ground ahead of the dropper');
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 100, 'the database still has all 100 with the dropper');
  crash(srv); wa.close(); wb.close();

  const next = await boot(srv.dbUrl); srv = next;
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 100, 'after the crash the dropper has 100');
  assert.equal(await groundGold(srv.db), ground0, 'and no 40 lies on the ground');
  assert.equal([...srv.app.world.remains.values()].some(x => x.cont.items.some((i: any) => i.sid === sid)), false, 'nothing restored to pick up');
  assert.equal(await units(srv.db, B.ch.id, 'gold'), bGold0, 'the taker got nothing');
  assert.equal(await units(srv.db, A.ch.id, 'gold') + await units(srv.db, B.ch.id, 'gold') + await groundGold(srv.db), 100 + bGold0 + ground0, 'gold is conserved: never 140');
  await healWrites(srv.db);
});

test('R-04, recovered: once the drop is in, someone else can take it, and the gold is in one place', async () => {
  const A = await player(srv, 'Drq'), B = await player(srv, 'Tkq');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id);
  const inv = await wa.wait(m => m.type === 'inv'); const gold = inv.p.pack.find((i: any) => i.itemDef === 'gold');
  const bGold0 = await units(srv.db, B.ch.id, 'gold');
  await failWrites(srv.db, A.ch.id);
  const drop = wa.send('item', { op: 'drop', item: gold.id, qty: 40 }); assert.equal((await answer(wa, drop)).p.k, 'unsaved');
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 40 && srv.app.world.settling.get(i.sid)?.by === A.ch.id))!;
  const sid = pile.cont.items.find((i: any) => i.qty === 40).sid;
  await healWrites(srv.db); await answer(wa, drop, 'saved');
  assert.equal(srv.app.world.settling.has(sid), false, 'no longer in transit');
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 60);
  const bt = wb.send('item', { op: 'take', from: pile.nid, item: sid }); assert.equal((await answer(wb, bt)).p.k, 'saved');
  assert.equal(await units(srv.db, B.ch.id, 'gold'), bGold0 + 40); assert.equal(await units(srv.db, A.ch.id, 'gold'), 60);
  assert.deepEqual((await groundRows(srv.db)).flatMap(r => r.it).filter((i: any) => i[0] === sid), [], 'and not on the ground');
  wa.close(); wb.close(); await sleep(200);
});

test('a command sent again with the same retry key after a reconnect is answered, never applied twice', async () => {
  const p = await player(srv, 'Rty'); let w = await join(srv, p.c, p.ch.id); let gus = await gusOf(w);
  const b0 = await units(srv.db, p.ch.id, 'bandage');
  const key = 'buy-' + crypto.randomUUID();
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 }, key); await answer(w, key, 'saved');
  w.close(); await sleep(300);
  w = await join(srv, p.c, p.ch.id); gus = await gusOf(w);
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 }, key);
  const rep = await answer(w, key, 'saved'); assert.equal(rep.p.replay, true);
  await sleep(200); assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 2, 'bought once');
  // the connection drops while the first try waits for the database; the retry is not applied a second time
  const key2 = 'buy-' + crypto.randomUUID();
  const release = await slowItems(srv.dbUrl);
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 }, key2); await sleep(200);
  w.close(); await sleep(300);
  w = await join(srv, p.c, p.ch.id); gus = await gusOf(w);
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 }, key2); await sleep(200);
  await release();
  await answer(w, key2, 'saved'); await sleep(300);
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 5, 'bought once more, not twice');
  assert.equal(SF.count(srv.app.world.actors.get(p.ch.id)!.ch.pack, 'bandage'), b0 + 5, 'memory agrees');
  // a short id is a per-connection label, not a retry key: two commands with the same short id are two commands
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 1 }, 'r1'); await answer(w, 'r1', 'saved');
  w.close(); await sleep(300); w = await join(srv, p.c, p.ch.id); gus = await gusOf(w);
  sendAs(w, 'counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 1 }, 'r1'); await answer(w, 'r1', 'saved'); await sleep(200);
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 7);
  w.close(); await sleep(200);
});

test('a death whose write failed, then a crash: the belongings are with the character, never also on the saved body', async () => {
  const p = await player(srv, 'Ded'); const w = await join(srv, p.c, p.ch.id); await w.wait(m => m.type === 'inv');
  const held0 = (await srv.db.query('select id::text from game.items where character_id = $1', [p.ch.id])).rows.map((r: any) => r.id).sort();
  await failWrites(srv.db, p.ch.id);
  const a = srv.app.world.actors.get(p.ch.id)!;
  // away from protected ground: a body is left (the quay keeper's spot is in town, so move the character to open ground)
  const pop = srv.app.world.populations.get(REALM)!;
  let spot: any = null; for (let r = 6; r < 220 && !spot; r += 2) for (let k = 0; k < 32 && !spot; k++) { const ang = k / 32 * Math.PI * 2; const q = COL.nearestStand(T.world, a.s.x + Math.cos(ang) * r, a.s.y + Math.sin(ang) * r, 2); if (q && !pop.prot(q.x, q.y)) spot = q; }
  assert.ok(spot); a.s.x = spot.x; a.s.y = spot.y;
  a.gh = { s: 0, end: 'veteran' };   // full loot: a Greenhand keeps its belongings (tests/server/unit/greenhand.test.ts)
  (srv.app.world as any).die(a, 'a test'); await settle(srv);
  const body = [...srv.app.world.remains.values()].find(r => r.owner === p.ch.id)!; assert.ok(body && body.cont.items.length, 'a body with the belongings');
  await srv.app.living!.save(); await settle(srv);
  const saved = (await groundRows(srv.db)).filter(r => r.o === p.ch.id).flatMap(r => r.it.map((i: any) => i[0]));
  assert.deepEqual(saved.filter((s: string) => held0.includes(s)), [], 'no world save wrote the belongings to the body while the death is not in');
  crash(srv); w.close();
  const next = await boot(srv.dbUrl); srv = next;
  const held = (await srv.db.query('select id::text from game.items where character_id = $1', [p.ch.id])).rows.map((r: any) => r.id).sort();
  assert.deepEqual(held, held0, 'the death was not written: the character holds what it held');
  const onGround = [...srv.app.world.remains.values()].flatMap(r => r.cont.items.map((i: any) => i.sid));
  assert.deepEqual(onGround.filter(s => held0.includes(s)), [], 'and none of it lies on the ground');
  await healWrites(srv.db);
});

/* review follow-ups (MP-02-03 security review) */
test('two pipelined buys, the second write fails: the first is confirmed, the second is told it is not saved', async () => {
  const p = await player(srv, 'Pip'); const w = await join(srv, p.c, p.ch.id); const gus = await gusOf(w);
  const b0 = await units(srv.db, p.ch.id, 'bandage');
  await srv.db.query(`create table if not exists public.sf_fail_qty (id uuid not null, lim int not null)`);
  await srv.db.query(`create or replace function public.sf_fail_qty() returns trigger language plpgsql as $$ begin
      if new.item_def = 'bandage' and exists (select 1 from public.sf_fail_qty where id = new.character_id and new.qty >= lim) then raise exception 'injected: too many bandages'; end if; return new; end $$`);
  await srv.db.query(`drop trigger if exists sf_fail_qty on game.items`);
  await srv.db.query(`create trigger sf_fail_qty before insert or update on game.items for each row execute function public.sf_fail_qty()`);
  await srv.db.query('insert into public.sf_fail_qty (id, lim) values ($1, $2)', [p.ch.id, b0 + 5]);
  try {
    const one = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 });
    const two = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 3 });
    assert.equal((await answer(w, one)).p.k, 'saved');
    assert.equal((await answer(w, two)).p.k, 'unsaved', 'never a false confirmation');
    assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 2);
  } finally { await srv.db.query('delete from public.sf_fail_qty'); }
  await answer(w, w.msgs.filter(m => m.p && m.p.k === 'unsaved').pop()!.id, 'saved');   // the retry commits once the condition clears
  assert.equal(await units(srv.db, p.ch.id, 'bandage'), b0 + 5);
  w.close(); await sleep(200);
});

test('a save asked for before a take but run after it carries the ground: the gold is never on the character and on the saved ground at once', async () => {
  const A = await player(srv, 'Lzy'), B = await player(srv, 'Lzd');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id);
  const binv = await wb.wait(m => m.type === 'inv'); const bg = binv.p.pack.find((i: any) => i.itemDef === 'gold');
  const d = wb.send('item', { op: 'drop', item: bg.id, qty: 30 }); await answer(wb, d, 'saved');
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 30))!; const sid = pile.cont.items.find((i: any) => i.qty === 30).sid;
  // hold the saved ground row (character writes that do not touch it go through), and the items table, from other connections
  const gl = new pg.Client({ connectionString: srv.dbUrl }); await gl.connect(); await gl.query('begin');
  await gl.query(`select 1 from game.world_state where realm_id = $1 and key = 'ground' for update`, [REALM]);
  const release = await slowItems(srv.dbUrl);
  const gusB = await gusOf(wb); wb.send('counter', { op: 'buy', at: gusB.p.nid, itemDef: 'bandage', qty: 1 }); await sleep(100);   // the queue is busy: B's write waits on the lock
  const a = srv.app.world.actors.get(A.ch.id)!;
  const early = (srv.app.gateway as any).saveItems(a) as Promise<boolean>;   // e.g. the 30 s save: asked for before the take, with nothing of the ground
  const t = wa.send('item', { op: 'take', from: pile.nid, item: sid }); await sleep(150);
  await release(); await sleep(700);
  const aGold = await units(srv.db, A.ch.id, 'gold'), onGround = await groundGold(srv.db);
  assert.ok(!(aGold === 130 && (await groundRows(srv.db)).some(r => r.it.some((i: any) => i[0] === sid))), 'the taken 30 are not both with A and on the saved ground');
  await gl.query('commit'); await gl.end();
  assert.equal(await early, true); await answer(wa, t, 'saved');
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 130); assert.equal((await groundRows(srv.db)).some(r => r.it.some((i: any) => i[0] === sid)), false);
  void onGround; wa.close(); wb.close(); await sleep(200);
});

test('a takeall that stops part-way is told so and still confirmed after its write', async () => {
  const A = await player(srv, 'Tka'), B = await player(srv, 'Tkb');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id);
  const binv = await wb.wait(m => m.type === 'inv'); const bg = binv.p.pack.find((i: any) => i.itemDef === 'gold');
  const d = wb.send('item', { op: 'drop', item: bg.id, qty: 10 }); await answer(wb, d, 'saved');
  await failWrites(srv.db, B.ch.id); await sleep(150);   // drops are paced (one per 100 ms)
  const bgold2 = (srv.app.world.actors.get(B.ch.id)!.ch.pack.items.find((i: any) => i.id === 'gold')).sid;
  const d2 = wb.send('item', { op: 'drop', item: bgold2, qty: 5 }); assert.equal((await answer(wb, d2)).p.k, 'unsaved');   // in transit
  /* ground items (SF.GROUND): each drop lies by itself, so the unsettled 5 are moved onto the settled 10 to make one heap holding both
     (as a heap of what did not fit in a pack can): the take must stop at the unsettled one */
  const W = srv.app.world as any, rs = [...W.remains.values()].filter((r: any) => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && (i.qty === 5 || i.qty === 10)));
  const unsettled = rs.find((r: any) => r.cont.items.some((i: any) => i.qty === 5 && W.settling.has(i.sid))), pile = rs.find((r: any) => r !== unsettled && r.cont.items.some((i: any) => i.qty === 10))!;
  assert.ok(unsettled && pile, 'both drops on the ground'); pile.cont.items.push(...unsettled.cont.items.splice(0)); W.remainsChanged(unsettled); W.remainsChanged(pile);
  assert.equal(pile.cont.items.length, 2);
  const t = wa.send('item', { op: 'takeall', from: pile.nid });
  const first = await answer(wa, t); assert.equal(first.p.k, 'refused'); assert.equal(first.p.partial, true); assert.match(first.p.reason, /only just put down/);
  await answer(wa, t, 'saved');
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 110);
  await healWrites(srv.db); await answer(wb, d2, 'saved');
  wa.close(); wb.close(); await sleep(200);
});
