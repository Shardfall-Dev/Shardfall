/* MP-02-06 follow-up — a COMMIT whose answer was lost (docs/server/CONSERVATION.md "Lost COMMIT answers").
     · writeTx (server/src/db/pool.ts) against a real PostgreSQL: a COMMIT that reached the database but whose answer never
       came back is read back with pg_xact_status and returned as done; a transaction whose connection was cut before COMMIT
       reads back 'aborted' and still fails; a refused COMMIT (a deferred constraint) fails as before;
     · through the gateway: a drop and a take whose write's COMMIT answer is lost are confirmed ('saved'), leave nothing in
       transit and are not retried, so no other writer puts the taken item back on the ground or leaves the dropped one off it;
       a crash right after keeps every item in exactly one place (before the fix the taken stack came back on the ground while
       the taker also held it). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { createPool, writeTx, commitStats, AmbiguousCommit, COMMIT_CHECK, type Db } from '../../server/src/db/pool';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});

/* the next n COMMITs of the pool reach the database and commit, but their answer is "lost": the caller gets a connection
   error instead, as when the connection drops while COMMIT is in flight */
function loseCommits(db: Db) {
  const st = { n: 0, lost: 0 }; const orig = db.connect.bind(db) as () => Promise<pg.PoolClient>;
  const patched = async () => {
    const c = await orig() as pg.PoolClient & { sfLose?: boolean };
    if (!c.sfLose) {
      c.sfLose = true; const q = c.query.bind(c) as (...a: any[]) => any;
      (c as any).query = (...a: any[]) => {
        if (st.n > 0 && a[0] === 'COMMIT') { st.n--; st.lost++; return Promise.resolve(q('COMMIT')).then(() => { throw new Error('Connection terminated unexpectedly'); }); }
        return q(...a);
      };
    }
    return c;
  };
  /* pool.query checks a client out with a callback: keep that form working */
  (db as any).connect = (cb?: (e: Error | undefined, c?: pg.PoolClient, done?: (e?: Error) => void) => void) => {
    if (!cb) return patched();
    patched().then(c => cb(undefined, c, (e?: Error) => c.release(e)), e => cb(e));
  };
  return st;
}

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'lc-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const units = async (db: pg.Pool, id: string, def: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const groundRows = async (db: pg.Pool): Promise<any[]> => { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; };
const onGround = async (db: pg.Pool, sid: string) => (await groundRows(db)).flatMap(r => r.it).filter((i: any) => i[0] === sid).reduce((n: number, i: any) => n + i[2], 0);

let srv: TestServer;
before(async () => { srv = await boot(); });

test('writeTx: a COMMIT that committed but whose answer was lost is read back and returned as done', async () => {
  const db = createPool({ databaseUrl: srv.dbUrl, databaseSsl: false } as any);
  try {
    await db.query('create table if not exists public.sf_lc (k text primary key, v int not null)');
    const lose = loseCommits(db); lose.n = 1; const before = { ...commitStats };
    const r = await writeTx(db, async c => { await c.query(`insert into public.sf_lc values ('a', 1)`); return 'done'; });
    assert.equal(r, 'done'); assert.equal(lose.lost, 1, 'the answer was lost');
    assert.equal((await db.query(`select v from public.sf_lc where k = 'a'`)).rows[0].v, 1, 'and the row is there');
    assert.equal(commitStats.lost, before.lost + 1); assert.equal(commitStats.recovered, before.recovered + 1);
    // the pool goes on working: the broken client was discarded, not handed out again
    assert.equal(await writeTx(db, async c => (await c.query('select 2 as n')).rows[0].n), 2);
  } finally { await db.end(); }
});

test('writeTx: a transaction whose connection was cut before COMMIT reads back aborted and fails; a refused COMMIT fails as before', async () => {
  const db = createPool({ databaseUrl: srv.dbUrl, databaseSsl: false } as any), other = new pg.Client({ connectionString: srv.dbUrl }); await other.connect();
  try {
    await db.query('create table if not exists public.sf_lc (k text primary key, v int not null)');
    const before = { ...commitStats };
    await assert.rejects(writeTx(db, async c => {
      await c.query(`insert into public.sf_lc values ('b', 1)`);
      const pid = (await c.query('select pg_backend_pid() as p')).rows[0].p;
      await other.query('select pg_terminate_backend($1)', [pid]); await sleep(100);   // the connection is gone before COMMIT
    }));
    assert.equal((await db.query(`select count(*)::int as n from public.sf_lc where k = 'b'`)).rows[0].n, 0, 'nothing written');
    // whether the cut was seen by COMMIT or earlier, nothing was ever reported as recovered
    assert.equal(commitStats.recovered, before.recovered);
    // a deferred constraint refuses the COMMIT itself: the database answered, the status reads aborted, the error stands
    const mid = { ...commitStats };
    await db.query(`create table if not exists public.sf_lc_d (k text, constraint sf_lc_d_u unique (k) deferrable initially deferred)`);
    await assert.rejects(writeTx(db, async c => { await c.query(`insert into public.sf_lc_d values ('x'), ('x')`); }), (e: any) => e.code === '23505');
    assert.equal(commitStats.aborted, mid.aborted + 1, 'read back as aborted');
    assert.equal(commitStats.recovered, before.recovered);
  } finally { await other.end(); await db.end(); }
});

test('writeTx: when the database cannot be asked, the write fails as ambiguous (the caller retries, as before)', async () => {
  const db = createPool({ databaseUrl: srv.dbUrl, databaseSsl: false } as any); const tries = COMMIT_CHECK.tries, wait = COMMIT_CHECK.waitMs;
  COMMIT_CHECK.tries = 2; COMMIT_CHECK.waitMs = 10;
  try {
    const lose = loseCommits(db); lose.n = 1;
    const q = db.query.bind(db) as (...a: any[]) => any;
    (db as any).query = (...a: any[]) => (typeof a[0] === 'string' && a[0].includes('pg_xact_status')) ? Promise.reject(new Error('connect ECONNREFUSED')) : q(...a);
    await assert.rejects(writeTx(db, async c => { await c.query('select 1'); }), (e: any) => e instanceof AmbiguousCommit && /unknown/.test(e.message));
  } finally { COMMIT_CHECK.tries = tries; COMMIT_CHECK.waitMs = wait; await db.end(); }
});

test('a take and a drop whose COMMIT answers are lost are confirmed, leave nothing in transit, and survive a crash in one place', async () => {
  const A = await player(srv, 'Lcd'), B = await player(srv, 'Lct');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id);
  const inv = await wa.wait(m => m.type === 'inv'); const gold = inv.p.pack.find((i: any) => i.itemDef === 'gold'); assert.equal(gold.qty, 100);
  const bGold0 = await units(srv.db, B.ch.id, 'gold');
  const gw = (srv.app.gateway as any), fails0 = gw.counters.itemWriteFailures, lose = loseCommits(srv.db);

  // A drops 40, and the drop's COMMIT answer is lost
  lose.n = 1;
  const drop = wa.send('item', { op: 'drop', item: gold.id, qty: 40 });
  assert.equal((await answer(wa, drop)).p.k, 'saved', 'confirmed: the write did commit');
  assert.equal(lose.lost, 1);
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 40))!; assert.ok(pile);
  const sid = pile.cont.items.find((i: any) => i.qty === 40).sid;
  assert.equal(srv.app.world.settling.has(sid), false, 'the drop is not left in transit');
  assert.equal(srv.app.world.hasTransit(A.ch.id), false);
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 60); assert.equal(await onGround(srv.db, sid), 40);

  // B takes it, and the take's COMMIT answer is lost
  await sleep(150); lose.n = 1;
  const take = wb.send('item', { op: 'take', from: pile.nid, item: sid });
  assert.equal((await answer(wb, take)).p.k, 'saved'); assert.equal(lose.lost, 2);
  assert.equal(srv.app.world.hasTransit(B.ch.id), false, 'the take is not left in transit');
  assert.equal(gw.counters.itemWriteFailures, fails0, 'neither write was counted as failed or retried');

  // another writer's ground snapshot, then a crash: the 40 is with B only, never also back on the ground
  await srv.app.living!.save(); await settle(srv);
  assert.equal(await onGround(srv.db, sid), 0, 'a world save does not put the taken stack back on the ground');
  crash(srv); wa.close(); wb.close();
  srv = await boot(srv.dbUrl);
  assert.equal(await units(srv.db, B.ch.id, 'gold'), bGold0 + 40, 'the taker holds the 40');
  assert.equal(await onGround(srv.db, sid), 0, 'and it is not on the ground');
  assert.equal([...srv.app.world.remains.values()].some(x => x.cont.items.some((i: any) => i.sid === sid)), false, 'nothing restored to pick up twice');
  assert.equal(await units(srv.db, A.ch.id, 'gold'), 60);
});
