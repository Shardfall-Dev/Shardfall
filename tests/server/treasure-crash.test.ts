/* QA #506 QA-024 — digging a treasure map is all or nothing through crashes, failed writes and thrown commands, on the real
   server and PostgreSQL (server/src/world/treasure.ts, World.digStep).
     · a dig and then a crash before the minute's world save: after the restart the map is dug AND its chest stands (before the
       fix the map's dug mark was written at once but the chest only with the next world save: a crash in that minute lost the
       reward for good);
     · a dig whose item write fails, then a world save, then a crash: the map is undug and no chest was written (both or neither;
       before the fix the world save wrote the chest while the map stayed undug, so the map could be dug again later: a second
       chest from one map);
     · a dig whose command throws half-way: the map stays undug and no chest stands;
     · digging a dug map again is refused and makes no second chest; a disconnect mid-dig digs nothing.
   A crash is the in-process stand-in for kill -9 (tests/server/kill-loot.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { DIG } from '../../server/src/world/treasure';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'tc-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch: made.json.character };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = srv.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' } as any;
  return w!;
}
async function cmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(250); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
/* open, unprotected ground away from towns, on a whole tile (the map's spot) */
function wildSpot(s: TestServer, from = { x: 1000, y: 1000 }) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 400; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (!q) continue; const x = Math.floor(q.x) + .5, y = Math.floor(q.y) + .5;
    if (COL.canStand(T.world, x, y) && !pop.prot(x, y)) return { x, y };
  }
  throw new Error('no open ground');
}
/* a decoded level-1 map of this spot and a pickaxe, written to the database before the dig */
async function kit(srv: TestServer, id: string, at: { x: number; y: number }) {
  const W = srv.app.world as any, SF = W.SF, a = W.actors.get(id)!;
  a.ch.skills.mining = Object.assign(a.ch.skills.mining || { lock: 'up' }, { v: 600 });   // #506: digging is a Mining check (level 1: 0-50); a miner never fails it
  const map = SF.newItem('tmap', 1, { level: 1, seed: 7, tx: Math.floor(at.x), ty: Math.floor(at.y), decoded: true });
  a.ch.pack.items.push(map, SF.newItem('pickaxe', 1, null)); W.inventoryChanged(a, true); await settle(srv);
  return map.sid as string;
}
async function dbMap(db: pg.Pool, sid: string) { const r = (await db.query('select props from game.items where id = $1', [sid])).rows[0]; return r ? r.props : null; }
async function dbChests(db: pg.Pool): Promise<number[][]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'treasure'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
const chestAt = (srv: TestServer, x: number, y: number) => (srv.app.world as any).chestsOf(REALM).get(`${Math.floor(x)},${Math.floor(y)}`);
async function dig(w: WsClient, sid: string) {
  assert.equal(await cmd(w, { op: 'dig', item: sid }), null, 'digging starts');
  await w.wait(m => m.type === 'chest' && m.p.k === 'dug' && m.p.item === sid, (DIG.time + 3) * 1000);
}

test('QA-024: a dig then a crash before the world save: after the restart the map is dug and its one chest stands', async () => {
  const a = await boot(); const spot = wildSpot(a), P = await player(a, 'Digger', spot); const w = await join(a, P.c, P.ch.id);
  const sid = await kit(a, P.ch.id, spot);
  await a.app.living!.save();   // a world save just before: the next one is a minute away
  await dig(w, sid); assert.ok(chestAt(a, spot.x, spot.y), 'the chest stands in memory');
  await settle(a); crash(a); w.close();
  assert.equal((await dbMap(a.db, sid)).dug, true, 'the dug mark is in the database');
  const rows = await dbChests(a.db);
  assert.equal(rows.filter(r => r[0] === Math.floor(spot.x) && r[1] === Math.floor(spot.y)).length, 1, 'the dug chest was written with the dug map');
  const b = await boot(a.dbUrl);
  const c = chestAt(b, spot.x, spot.y); assert.ok(c && c.treasure === 1 && !c.open, 'after the restart the chest stands, shut, level 1');
  crash(b);
});

test('QA-024: a dig whose item write fails, then a world save, then a crash: neither the dug map nor its chest is in the database', async () => {
  const a = await boot(); const spot = wildSpot(a, { x: 1100, y: 1000 }), P = await player(a, 'Failer', spot); const w = await join(a, P.c, P.ch.id);
  const sid = await kit(a, P.ch.id, spot);
  const chars = (a.app.gateway as any).chars, real = chars.saveInventory.bind(chars); let fail = 1;
  chars.saveInventory = (...args: any[]) => (fail-- > 0 ? Promise.reject(new Error('injected: the database refused the write')) : real(...args));
  await dig(w, sid); await settle(a);
  assert.equal(fail, 0, 'the dig\'s write was the one refused');
  chars.saveInventory = () => Promise.reject(new Error('injected: still down'));   // the retry fails too, until the crash
  await a.app.living!.save(); await settle(a); crash(a); w.close();
  const dug = !!(await dbMap(a.db, sid)).dug, n = (await dbChests(a.db)).filter(r => r[0] === Math.floor(spot.x) && r[1] === Math.floor(spot.y)).length;
  assert.deepEqual({ dug, n }, { dug: false, n: 0 }, 'both or neither: an undug map never sits beside its own chest in the database');
  const b = await boot(a.dbUrl); assert.equal(chestAt(b, spot.x, spot.y), undefined, 'no chest after the restart'); crash(b);
});

test('QA-024: a dig whose command throws half-way: the map stays undug and no chest stands', async () => {
  const a = await boot(); const W = a.app.world as any; const spot = wildSpot(a, { x: 900, y: 1000 }), P = await player(a, 'Thrown', spot); const w = await join(a, P.c, P.ch.id);
  const sid = await kit(a, P.ch.id, spot); const act = W.actors.get(P.ch.id)!;
  const real = W.inventoryChanged.bind(W); let once = 1;
  W.inventoryChanged = (...args: any[]) => { if (once-- > 0) throw new Error('injected: a bug half-way through the dig'); return real(...args); };
  const undone = W.stats.commandsUndone;
  assert.equal(await cmd(w, { op: 'dig', item: sid }), null); await sleep((DIG.time + 1) * 1000);
  W.inventoryChanged = real;
  assert.equal(W.stats.commandsUndone, undone + 1, 'the command was undone');
  assert.ok(!act.ch.pack.items.find((i: any) => i.sid === sid).dug, 'the map is still undug');
  assert.equal(chestAt(a, spot.x, spot.y), undefined, 'and no chest stands');
  await dig(w, sid); assert.ok(chestAt(a, spot.x, spot.y), 'digging again works');
  w.close(); crash(a);
});

test('QA-024: a dug map cannot be dug again, and a disconnect mid-dig digs nothing', async () => {
  const a = await boot(); const W = a.app.world as any; const spot = wildSpot(a, { x: 1000, y: 1100 }), P = await player(a, 'Twice', spot); let w = await join(a, P.c, P.ch.id);
  const sid = await kit(a, P.ch.id, spot);
  assert.equal(await cmd(w, { op: 'dig', item: sid }), null); await sleep(500); w.close(); await sleep((DIG.time + 1) * 1000);
  assert.equal(chestAt(a, spot.x, spot.y), undefined, 'leaving mid-dig digs nothing');
  await settle(a); assert.ok(!(await dbMap(a.db, sid)).dug, 'and the map is undug in the database');
  await sleep(500); w = await join(a, P.c, P.ch.id);
  await dig(w, sid); const dugN = W.stats.treasuresDug;
  assert.match(String(await cmd(w, { op: 'dig', item: sid })), /not near the spot on any decoded map/, 'a dug map is refused');
  await sleep((DIG.time + 1) * 1000);
  assert.equal(W.stats.treasuresDug, dugN, 'no second chest');
  w.close(); crash(a);
});
