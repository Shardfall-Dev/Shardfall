/* The warband (docs/design/WARBAND.md) on the real server and PostgreSQL: the band under way comes back after a restart, and a share of the
   hoard is paid once, in one write with the row that owed it, across a crash and with its owner away. A crash is the in-process
   stand-in for kill -9 (tests/server/kill-loot.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import WB = require('../../shared/warband');
import { auditSupply } from '../../server/src/world/ledger';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [], dbs = new Set<string>();
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); for (const d of dbs) await a.query(`drop database if exists ${d} with (force)`); await a.end();
});
const boot = async (dbUrl?: string, on = 'on') => { const s = await startServer({ WARBAND: on }, { dbUrl, keep: true }); open.push(s); dbs.add(s.dbUrl.replace(/^.*\//, '')); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'wb-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Warb'))); assert.equal(made.status, 201, made.text); const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  const acc = (await srv.db.query('select account_id from game.characters where id = $1', [ch.id])).rows[0].account_id as string;
  return { c, ch, acc, id: ch.id as string };
}
async function join(srv: TestServer, c: Client, id: string) {
  const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  srv.app.world.actors.get(id)!.gh = { s: 0, end: 'veteran' } as any; return w!;
}
const dbGold = async (db: pg.Pool, id: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = 'gold'`, [id])).rows[0].n);
const dbRow = async (db: pg.Pool) => (await db.query(`select data from game.world_state where realm_id = $1 and key = 'warband'`, [REALM])).rows[0]?.data;
const until = async (f: () => unknown | Promise<unknown>, what: string) => { for (let i = 0; i < 80; i++) { if (await f()) return; await sleep(100); } assert.fail(what); };

test('a band under way and the shares of its hoard survive a crash; each share is paid once, also to someone who was away', async () => {
  const a = await boot(), W = a.app.world, wb = W.warbandOf(REALM), path = WB.pathById('kragmaw-vespar')!, at = COL.nearestStand(W.terrain!.world, path.pts[0][0] + 16, path.pts[0][1], 6)!;
  const P = await player(a, at), Q = await player(a, at), w1 = await join(a, P.c, P.id), g0 = await dbGold(a.db, P.id), q0 = await dbGold(a.db, Q.id);
  const B = wb.muster(path.id); B.ph = 'march'; B.at = 40; B.fallen = 5; B.who.set(P.id, { acc: P.acc, pts: 200, at: W.now }); B.who.set(Q.id, { acc: Q.acc, pts: 200, at: W.now });
  await a.app.living!.save(); crash(a); w1.close();

  const b = await boot(a.dbUrl), wb2 = b.app.world.warbandOf(REALM), C = wb2.cur!; assert.ok(C, 'the band is still abroad');
  assert.equal(C.path.id, path.id); assert.equal(C.ph, 'march'); assert.ok(C.at >= 40 && C.at < 60, 'where it was: ' + C.at); assert.equal(C.fallen, 5); assert.equal(C.who.get(P.id)!.pts, 200);
  const w2 = await join(b, P.c, P.id); (wb2 as any).won(C, b.app.world.now);   // the chief falls
  await until(async () => await dbGold(b.db, P.id) > g0, 'the share reaches the database'); const paid = await dbGold(b.db, P.id); assert.ok(paid - g0 >= 160 && paid - g0 <= 240, 'gold ' + (paid - g0));
  const row = await dbRow(b.db); assert.deepEqual(row.owed.map((o: unknown[]) => o[1]), [Q.id], 'the same write says only the one who is away is still owed'); assert.equal(row.cur, null);
  crash(b); w2.close();

  const c = await boot(a.dbUrl), w3 = await join(c, P.c, P.id), w4 = await join(c, Q.c, Q.id);
  await until(async () => await dbGold(c.db, Q.id) > q0, 'the one who was away is paid on coming back'); await sleep(1500);
  assert.equal(await dbGold(c.db, P.id), paid, 'nobody is paid twice'); assert.deepEqual((await dbRow(c.db)).owed, []);
  await c.app.living!.save(); assert.deepEqual((await auditSupply(c.app.db, REALM)).holdersOff, []); w3.close(); w4.close();
});

test('switched off, no warband musters and none is told', async () => {
  const s = await boot(undefined, 'off'); assert.equal(s.app.world.warbandOn, false); await s.app.living!.save(); assert.equal(await dbRow(s.db), undefined);
});
