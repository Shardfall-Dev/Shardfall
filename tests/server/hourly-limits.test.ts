/* QA-013 + QA-018 (issue #492): hourly limits and paid adverts across a server restart, against a real PostgreSQL.
     · a work order's hour (once an hour per craft and character, docs/design/WORK_ORDERS.md) is saved with the order item in the same
       write (game.characters.work_orders), so a crash and restart within the hour does not offer the hour's order again;
     · a herald advert (SBX-7) is written in the same transaction as the fee it cost (the payer's write carries the 'herald' row, as a
       guild charter's does): a crash right after hiring keeps both the advert and the fee, never only the fee;
     · the pause between two hirings survives a restart, a call-off included. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const ARMOURER = 'Ansel, armourer', BANKER = 'Hobb, Mynoc banker';
/* a fixed wall clock in the middle of an hour, the same on both sides of the restart */
const NOW = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 1_800_000;
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => {
  const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, '');
  (s.app.world as any).wallNow = () => NOW; return s;
};
/* the process dies: no world save, no shutdown hooks */
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const keeper = (s: TestServer, name: string) => [...s.app.world.keepers.values()].find(k => k.post.name === name)!;
async function player(srv: TestServer, tag: string, near: string, skills: Record<string, number> = {}) {
  const s = await srv.app.sessions.create({ user: { id: 'hl-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, k = keeper(srv, near), at = COL.nearestStand((srv.app.world as any).terrain.world, k.s.x, k.s.y + 1.2, 6)!;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: REALM, town: k.post.town, x: at.x, y: at.y })]);
  for (const [sk, v] of Object.entries(skills)) await srv.db.query(`update game.characters set skills = jsonb_set(skills, $2, $3::jsonb) where id = $1`, [ch.id, `{${sk},v}`, String(v * 10)]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string) => w.wait(m => m.id === id && m.type === 'combat' && (m.p.k === 'saved' || m.p.k === 'refused' || m.p.k === 'unsaved'), 8000);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const units = async (db: pg.Pool, id: string, def: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const heraldRow = async (db: pg.Pool): Promise<any> => { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'herald'`, [REALM])).rows[0]; return r ? r.data : null; };

/* deterministic fault injection (as tests/server/ack-commit.test.ts): every write of a character's items fails until healed */
async function injectable(db: pg.Pool) {
  await db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await db.query(`drop trigger if exists sf_fail_items on game.items`);
  await db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
}
const failWrites = (db: pg.Pool, id: string) => db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [id]);
const healWrites = (db: pg.Pool) => db.query('delete from public.sf_fail');
const hourOf = async (db: pg.Pool, id: string) => (await db.query('select work_orders from game.characters where id = $1', [id])).rows[0].work_orders;

let srv: TestServer;
before(async () => { srv = await boot(); await injectable(srv.db); });

test('QA-013: a work order taken this hour is not offered again after a crash and restart within the hour', async () => {
  const A = await player(srv, 'Wo', ARMOURER, { blacksmithy: 80 });
  let w = await join(srv, A.c, A.ch.id);
  const take1 = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(take1.p.k, 'saved', JSON.stringify(take1.p)); await settle(srv);
  assert.equal(await units(srv.db, A.ch.id, 'work_order'), 1, 'the order is in the database');
  const again = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(again.p.k, 'refused'); assert.match(again.p.reason, /this hour's work/, 'refused in the same process');

  crash(srv); w.close(); srv = await boot(srv.dbUrl);
  w = await join(srv, A.c, A.ch.id);
  const take2 = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(take2.p.k, 'refused', 'the hour taken came back with the character: ' + JSON.stringify(take2.p)); assert.match(take2.p.reason, /this hour's work/);
  await settle(srv); assert.equal(await units(srv.db, A.ch.id, 'work_order'), 1, 'still one order this hour');

  // the next hour offers the next order (the limit is per hour, not for good)
  (srv.app.world as any).wallNow = () => NOW + 3_600_000;
  const next = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(next.p.k, 'saved', JSON.stringify(next.p)); await settle(srv);
  assert.equal(await units(srv.db, A.ch.id, 'work_order'), 2);
  (srv.app.world as any).wallNow = () => NOW; w.close(); await sleep(200);
});

test('QA-018 / campaign H: a crash right after hiring a crier keeps the advert with the fee it cost', async () => {
  const B = await player(srv, 'Hr', BANKER);
  let w = await join(srv, B.c, B.ch.id);
  const g0 = await units(srv.db, B.ch.id, 'gold'); assert.ok(g0 >= 50, 'enough gold for an hour');
  await srv.app.living!.save(); await settle(srv);   // the world's rows as they were before the hiring
  const hire = await answer(w, w.send('counter', { op: 'herald', at: keeper(srv, BANKER).nid, act: 'hire', text: "Fine blades at Halden's hall", hours: 1 }));
  assert.equal(hire.p.k, 'saved', JSON.stringify(hire.p)); await settle(srv);
  assert.equal(await units(srv.db, B.ch.id, 'gold'), g0 - 50, 'the fee is in the database');
  const row = await heraldRow(srv.db); assert.ok(row && row.ads.some((x: any) => x.text === "Fine blades at Halden's hall"), 'the advert is in the database with it');

  crash(srv); w.close(); srv = await boot(srv.dbUrl);
  assert.equal(srv.app.world.gmHeralds(REALM).filter(x => x.text === "Fine blades at Halden's hall").length, 1, 'the paid advert came back after the crash');
  assert.equal(await units(srv.db, B.ch.id, 'gold'), g0 - 50);
});

test('QA-018: the pause between two hirings survives a restart, after a call-off too', async () => {
  const C = await player(srv, 'Hp', BANKER);
  let w = await join(srv, C.c, C.ch.id); const at = () => keeper(srv, BANKER).nid;
  const hire = await answer(w, w.send('counter', { op: 'herald', at: at(), act: 'hire', text: 'Honest leather sold at the quay', hours: 1 }));
  assert.equal(hire.p.k, 'saved', JSON.stringify(hire.p)); await settle(srv);
  const id = srv.app.world.gmHeralds(REALM).find(x => x.text === 'Honest leather sold at the quay')!.id;
  const off = await answer(w, w.send('counter', { op: 'herald', at: at(), act: 'cancel', id }));
  assert.equal(off.p.k, 'saved', JSON.stringify(off.p));
  const soon = await answer(w, w.send('counter', { op: 'herald', at: at(), act: 'hire', text: 'Honest leather sold at the quay', hours: 1 }));
  assert.equal(soon.p.k, 'refused'); assert.match(soon.p.reason, /min before the next advert/, 'the pause holds in the same process');
  await srv.app.living!.save(); await settle(srv);

  crash(srv); w.close(); srv = await boot(srv.dbUrl);
  w = await join(srv, C.c, C.ch.id);
  const after = await answer(w, w.send('counter', { op: 'herald', at: at(), act: 'hire', text: 'Honest leather sold at the quay', hours: 1 }));
  assert.equal(after.p.k, 'refused', 'the pause came back with the world: ' + JSON.stringify(after.p)); assert.match(after.p.reason, /min before the next advert/);
  w.close(); await sleep(200);
});

test('fault injection: a take or a hiring whose write fails, then a crash, leaves neither side in the database (and nothing lost)', async () => {
  const D = await player(srv, 'Wf', ARMOURER, { blacksmithy: 80 });
  let w = await join(srv, D.c, D.ch.id); const g0 = await units(srv.db, D.ch.id, 'gold');
  await failWrites(srv.db, D.ch.id);
  const take = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(take.p.k, 'unsaved', JSON.stringify(take.p));
  assert.equal(await units(srv.db, D.ch.id, 'work_order'), 0); assert.deepEqual(await hourOf(srv.db, D.ch.id), {}, 'no hour without its order');
  crash(srv); w.close(); srv = await boot(srv.dbUrl); await healWrites(srv.db);
  w = await join(srv, D.c, D.ch.id);
  const again = await answer(w, w.send('counter', { op: 'order', at: keeper(srv, ARMOURER).nid, act: 'take' }));
  assert.equal(again.p.k, 'saved', 'the hour was never spent: ' + JSON.stringify(again.p)); await settle(srv);
  assert.equal(await units(srv.db, D.ch.id, 'work_order'), 1); assert.equal(Object.keys(await hourOf(srv.db, D.ch.id)).length, 1, 'order and hour together');
  w.close(); await sleep(200);

  const E = await player(srv, 'Hf', BANKER); w = await join(srv, E.c, E.ch.id); const e0 = await units(srv.db, E.ch.id, 'gold');
  await failWrites(srv.db, E.ch.id);
  const hire = await answer(w, w.send('counter', { op: 'herald', at: keeper(srv, BANKER).nid, act: 'hire', text: 'Strong ale at the quay tavern', hours: 1 }));
  assert.equal(hire.p.k, 'unsaved', JSON.stringify(hire.p));
  await srv.app.living!.save(); await settle(srv);   // a world save while the payer's write is failing: the advert is not in it
  assert.ok(!((await heraldRow(srv.db))?.ads || []).some((x: any) => x.text === 'Strong ale at the quay tavern'), 'no advert without its fee');
  crash(srv); w.close(); srv = await boot(srv.dbUrl); await healWrites(srv.db);
  assert.equal(await units(srv.db, E.ch.id, 'gold'), e0, 'and no fee without its advert');
  assert.equal(srv.app.world.gmHeralds(REALM).filter(x => x.text === 'Strong ale at the quay tavern').length, 0);
  void g0;
});
