/* MP-07-01 — durable death and looting by others, through crashes, on the real server and PostgreSQL (docs/server/KILL_LOOT.md).
     · a character kills another (real swings, full loot, away from protected ground), the victim reports the murder, a third
       character loots the fresh body (a crime), then kill -9: after the restart the victim is a ghost whose belongings lie on
       its body, the killer's crime and murder count and the looter's crime are in the database, the looted item is with the
       looter and no longer on the body, and every item id is in one place;
     · a looter whose take could not be written, then kill -9: the item is back on the body, never with the looter.
   Before MP-07-01 the crimes and the count went to the database only with the 30 s position save: a crash right after a kill
   or a report forgot them. Now they are written at once, with the character's items and progress (Characters.saveInventory).
   A crash is the in-process stand-in for kill -9 (tests/server/ground.test.ts); tests/server/conservation.test.ts runs the real
   SIGKILL against random workloads. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
/* kill -9, as near as one process can: nothing more is saved (no position save, no shutdown save), no socket is served */
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'kl-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = srv.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' };   // full loot: a Greenhand neither harms, nor loots a fresh body, nor loses its belongings
  return w!;
}
async function cmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(250); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
async function units(db: pg.Pool, id: string, def: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n); }
async function row(db: pg.Pool, id: string) { return (await db.query('select ghost, law from game.characters where id = $1', [id])).rows[0]; }
async function held(db: pg.Pool, id: string): Promise<string[]> { return (await db.query('select id::text from game.items where character_id = $1', [id])).rows.map((r: any) => r.id); }
async function groundRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
/* the invariant: an item id is in one place in the database, never twice on the ground, never on the ground and with a character */
async function oneplace(db: pg.Pool, why: string) {
  const sids = (await groundRows(db)).flatMap(r => r.it.map((i: any) => i[0] as string));
  assert.equal(new Set(sids).size, sids.length, why + ': an item id twice on the ground');
  if (!sids.length) return;
  const both = (await db.query('select id::text from game.items where id = any($1::uuid[])', [sids])).rows;
  assert.deepEqual(both, [], why + ': an item id both on the ground and with a character');
}
const near = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
function wildSpot(s: TestServer, from: { x: number; y: number }) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y) && COL.nearestStand(T.world, q.x + .9, q.y, .3)) return q;
  }
  throw new Error('no open ground near ' + JSON.stringify(from));
}
const bodyOf = (s: TestServer, owner: string) => [...s.app.world.remains.values()].find(r => r.owner === owner) || null;

let db = '';   // the database the second test goes on with
let bodyId = '', victim = '';

test('a kill, the report and the looting, then kill -9: ghost, body, crimes, count and the looted item are all in the database, once', async () => {
  const a = await boot(); const spot = wildSpot(a, near('Gus, provisioner')), next = COL.nearestStand(T.world, spot.x + .9, spot.y, .3)!;
  const A = await player(a, 'Vic', spot), B = await player(a, 'Kil', next), C = await player(a, 'Lut', spot);
  const wA = await join(a, A.c, A.ch.id), wB = await join(a, B.c, B.ch.id), wC = await join(a, C.c, C.ch.id);
  await wA.wait(m => m.type === 'inv');
  const W = a.app.world, va = W.actors.get(A.ch.id)!, kb = W.actors.get(B.ch.id)!;
  const before = await held(a.db, A.ch.id);

  /* B strikes A down: real swings on the world's tick (a crime: both are innocent) */
  va.hp = 2; assert.equal(W.target(B.ch.id, va.nid), null);
  for (let i = 0; i < 200 && !va.ghost; i++) { await sleep(100); if (Math.hypot(kb.s.x - va.s.x, kb.s.y - va.s.y) > .9) { kb.s.x = va.s.x + .8; kb.s.y = va.s.y; } }
  assert.ok(va.ghost, 'the victim is dead'); W.target(B.ch.id, null);
  assert.equal(kb.noto, 'criminal', 'the killer is grey');
  const body = bodyOf(a, A.ch.id); assert.ok(body && body.cont.items.length >= 2, 'a body with the belongings, away from protected ground');
  bodyId = body!.id; victim = A.ch.id;

  /* A reports B (the classic murder report from the ghost) */
  assert.equal(W.report(A.ch.id, B.ch.id), null);
  assert.equal(W.lawOf(REALM).counts(B.ch.id, W.now).long, 1, 'a murder count');

  /* C loots the fresh body: a take, and a crime (an innocent's body in its first 90 s) */
  const it = body!.cont.items.find((i: any) => i.id !== 'gold') || body!.cont.items[0]; const sid = it.sid, def = it.id, qty = it.qty;
  const c0 = await units(a.db, C.ch.id, def);
  /* the body's belongings are still the victim's until the victim's death write commits (MP-02-03: a take before that is told
     "only just put down"); on a slow CI machine that write can outlast the report, so wait for it as a looter would */
  for (let i = 0; i < 100 && W.settling.has(sid); i++) await sleep(50);
  assert.ok(!W.settling.has(sid), "the victim's death write committed");
  assert.equal(await cmd(wC, { op: 'take', from: body!.nid, item: sid }), null);
  assert.equal(W.actors.get(C.ch.id)!.noto, 'criminal', 'looting a fresh innocent body is a crime');
  await settle(a); await settle(a);

  crash(a); for (const w of [wA, wB, wC]) w.close();   // no position save has run: the 30 s saver never came round
  const b = await boot(a.dbUrl); db = a.dbUrl;
  const ra = await row(b.db, A.ch.id), rb = await row(b.db, B.ch.id), rc = await row(b.db, C.ch.id);
  assert.equal(ra.ghost, true, 'the victim is a ghost');
  const bodies = (await groundRows(b.db)).filter(r => r.id === bodyId); assert.equal(bodies.length, 1, 'the body is saved');
  const onBody = bodies[0].it.map((i: any) => i[0] as string);
  assert.ok(!onBody.includes(sid), 'the looted item is off the body');
  assert.equal(await units(b.db, C.ch.id, def), c0 + qty, 'and with the looter (' + qty + ' ' + def + ')');
  const keeps = await held(b.db, A.ch.id);
  for (const id of before) assert.ok([keeps.includes(id), onBody.includes(id), id === sid].filter(Boolean).length === 1, 'each of the victim\'s items is in one place: ' + id);
  assert.ok(rb.law && rb.law.flag > 0, 'the killer\'s crime survived the crash: ' + JSON.stringify(rb.law));
  assert.equal(rb.law.counts.length, 1, 'and the murder count');
  assert.ok(rc.law && rc.law.flag > 0, 'the looter\'s crime survived the crash: ' + JSON.stringify(rc.law));
  await oneplace(b.db, 'after the crash');
  /* coming back, the killer is grey with one count */
  const wB2 = await join(b, B.c, B.ch.id);
  assert.equal(b.app.world.lawOf(REALM).counts(B.ch.id, b.app.world.now).long, 1, 'the count is back with the killer');
  assert.equal(b.app.world.actors.get(B.ch.id)!.noto, 'criminal');
  wB2.close(); await sleep(200);
  crash(b);
});

test('a looter whose take could not be written, then kill -9: the item is back on the body, never with the looter', async () => {
  assert.ok(db && bodyId, 'the first test left a body');
  const s = await boot(db);
  const body = [...s.app.world.remains.values()].find(r => r.id === bodyId); assert.ok(body && body.cont.items.length, 'the body is back with items');
  const D = await player(s, 'Lot', { x: body!.s.x, y: body!.s.y });
  await s.db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await s.db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await s.db.query(`drop trigger if exists sf_fail_items on game.items`);
  await s.db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
  const wD = await join(s, D.c, D.ch.id); await wD.wait(m => m.type === 'inv');
  const mine0 = (await held(s.db, D.ch.id)).sort();
  await s.db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [D.ch.id]);
  const it = body!.cont.items[0], sid = it.sid;
  assert.equal(await cmd(wD, { op: 'take', from: body!.nid, item: sid }), null, 'taken in memory');
  await settle(s); await s.app.living!.save(); await settle(s);   // a world save meanwhile writes the take in transit on the ground
  crash(s); wD.close();

  const t = await boot(db);
  assert.deepEqual((await held(t.db, D.ch.id)).sort(), mine0, 'the looter holds only what it held');
  const back = [...t.app.world.remains.values()].find(r => r.id === bodyId);
  assert.ok(back && back.cont.items.some((i: any) => i.sid === sid), 'the item is on the body again');
  assert.equal((await row(t.db, victim)).ghost, true);
  await oneplace(t.db, 'after the failed take and the crash');
  await t.db.query('delete from public.sf_fail');
  crash(t);
});

/* gear back on after death (EQ.rewear): the take from one's own body and the dressing are one write. When it fails, nothing of it
   is in the database: after kill -9 every piece is on the body, which still knows what was worn; when it commits, the pieces are
   worn in the database, each once, and gone from the ground. */
test('gear back on from your own body: a failed write then kill -9 leaves it all on the body; the next take dresses you for good', async () => {
  const s = await boot(db); const V = await player(s, 'Own', wildSpot(s, near('Gus, provisioner')));
  const wV = await join(s, V.c, V.ch.id); await wV.wait(m => m.type === 'inv'); const all = (await held(s.db, V.ch.id)).sort();
  const worn = async (d: pg.Pool) => Object.fromEntries((await d.query(`select slot, id::text from game.items where character_id = $1 and container = 'equip' and item_def <> 'garment'`, [V.ch.id])).rows.map((r: any) => [r.slot, r.id]));
  const own = (x: TestServer) => bodyOf(x, V.ch.id)!, up = (x: TestServer) => { const a = x.app.world.actors.get(V.ch.id)!; a.ghost = false; a.ch.dead = false; a.hp = 50; return a; };
  const wore = await worn(s.db); assert.ok(Object.keys(wore).length >= 3, 'dressed');
  (s.app.world as any).die(s.app.world.actors.get(V.ch.id)!, 'a wolf'); await settle(s); await settle(s);
  assert.deepEqual(await worn(s.db), {}, 'stripped in the database'); assert.deepEqual(own(s).worn, wore);
  await s.db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [V.ch.id]); up(s);
  assert.equal(await cmd(wV, { op: 'takeall', from: own(s).nid }), null); assert.equal(s.app.world.actors.get(V.ch.id)!.ch.equip.weapon.sid, wore.weapon, 'dressed in memory');
  await settle(s); await s.app.living!.save(); await settle(s); crash(s); wV.close();

  const t = await boot(db); assert.deepEqual(await worn(t.db), {}, 'nothing of it was written'); await oneplace(t.db, 'after the failed take');
  assert.deepEqual(own(t).worn, wore, 'the body still knows'); for (const id of Object.values(wore)) assert.ok(own(t).cont.items.some((i: any) => i.sid === id), id + ' is on the body');
  await t.db.query('delete from public.sf_fail');
  const wT = await join(t, V.c, V.ch.id); await wT.wait(m => m.type === 'inv'); up(t);
  assert.equal(await cmd(wT, { op: 'takeall', from: own(t).nid }), null); await settle(t); await settle(t); crash(t); wT.close();

  const u = await boot(db); assert.deepEqual(await worn(u.db), wore, 'worn again, in the database'); await oneplace(u.db, 'after the take');
  const now = await held(u.db, V.ch.id); for (const id of all) assert.ok(now.includes(id), 'every item is back: ' + id); assert.equal(new Set(now).size, now.length);
  crash(u);
});
