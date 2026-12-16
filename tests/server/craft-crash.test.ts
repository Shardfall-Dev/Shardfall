/* CRAFT-19a — a crafting attempt online is all or nothing through crashes and failed writes, on the real server and PostgreSQL
   (server/src/world/craft.ts attempt, World.craftStep, Gateway.saveItems).
     · an attempt is confirmed (combat { k: 'saved', what: 'craft' }) only once its write has committed; a crash between the tell
       and the commit leaves the database exactly as before the attempt: inputs, tool uses and skill back, no piece, no key (the
       lockbox and its key are one write), no journal row;
     · an attempt whose write fails is told at once (k: 'unsaved'), the character's next value command waits until it is in, and
       the late 'saved' follows the retry (before the fix the failure was silent and the next command ran past it);
     · a committed attempt keeps every property through a restart: the exceptional quality, the maker's mark, the material, the
       lockbox's lock and the key that fits it;
     · a piece dropped straight after it is made is dropped only once the piece is in the database.
   A crash is the in-process stand-in for kill -9 (tests/server/kill-loot.test.ts, treasure-crash.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import COL = require('../../shared/collision');
import path = require('node:path');
import { loadTerrain } from '../../server/src/world/terrain';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
const RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; const dbs = new Set<string>();
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); for (const d of dbs) await a.query(`drop database if exists ${d} with (force)`); await a.end();
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbs.add(s.dbUrl.replace(/^.*\//, '')); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
/* the Quay workbench and the Quay anvil (with its forge), and a spot to stand beside each */
function stationNear(s: TestServer, k: string, near: [number, number]) {
  const list: [string, number, number][] = (s.app.world as any).res.stations;
  return list.filter(x => x[0] === k).sort((p, q) => Math.hypot(p[1] - near[0], p[2] - near[1]) - Math.hypot(q[1] - near[0], q[2] - near[1]))[0];
}
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'cc-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Maker'))); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, id: made.json.character.id as string };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  return w!;
}
/* a grandmaster smith and tinker with tongs, ingots, pine and straps, written to the database before any attempt; the dice always
   roll low (success, and exceptional where the skill allows it) */
async function kit(srv: TestServer, id: string) {
  const W = srv.app.world as any, SF = W.SF, a = W.actors.get(id)!;
  a.gh = { s: 0, end: 'veteran' };
  for (const k of ['blacksmithy', 'tinkering']) a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: 1000 });
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => !['tongs', 'ironbar', 'pine', 'strap'].includes(i.id));
  a.ch.pack.items.push(SF.newItem('tongs', 1, null), SF.newItem('ironbar', 10, null), SF.newItem('pine', 10, null), SF.newItem('strap', 4, null));
  W.inventoryChanged(a, true); await settle(srv);
  W.crng = () => .001;
  return a;
}
type Row = { def: string; qty: number; props: any; sid: string };
async function dbItems(db: pg.Pool, id: string): Promise<Row[]> {
  return (await db.query('select id as sid, item_def as def, qty, props from game.items where character_id = $1', [id])).rows;
}
const qtyOf = (rows: Row[], def: string) => rows.filter(r => r.def === def).reduce((n, r) => n + r.qty, 0);
async function dbSkill(db: pg.Pool, id: string, k: string) { const r = (await db.query('select skills from game.characters where id = $1', [id])).rows[0]; return r.skills[k] ? r.skills[k].v : 0; }
async function craftRows(db: pg.Pool, id: string) { return Number((await db.query(`select count(*) n from game.econ_journal where actor = $1 and op like 'craft.%'`, [id])).rows[0].n); }
const made = (w: WsClient, rid: string, n = 1) => w.wait(m => m.type === 'craft' && m.p.k === 'made' && m.p.rid === rid && w.msgs.filter(x => x.type === 'craft' && x.p.k === 'made' && x.p.rid === rid).length >= n, 15000);
const told = (w: WsClient, k: string) => w.msgs.filter(m => m.type === 'combat' && m.p.k === k && m.p.what === 'craft');
/* hold the next item write of this character open until released (the moment between the tell and the commit) */
function holdWrites(srv: TestServer, id: string) {
  const chars = (srv.app.gateway as any).chars, real = chars.saveInventory.bind(chars); const drops: (() => void)[] = []; let held = 0;
  chars.saveInventory = (cid: string, ...rest: any[]) => {
    if (cid !== id) return real(cid, ...rest);
    held++; return new Promise((_res, rej) => { drops.push(() => rej(new Error('killed before the commit'))); });
  };
  /* the process dies: the held writes never reach the database (it is failed only so the test's server can close) */
  return { held: () => held, killed: () => { chars.saveInventory = real; for (const d of drops.splice(0)) d(); } };
}

test('CRAFT-19a: a lockbox told but not committed, then a crash: the database is as before the attempt (no box, no key, inputs and tool back)', async () => {
  const a = await boot(); const BENCH = stationNear(a, 'bench', [64, 326]), at = beside(BENCH[1], BENCH[2]);
  const P = await player(a, at); const w = await join(a, P.c, P.id); const act = await kit(a, P.id);
  const before = await dbItems(a.db, P.id), tongsUses = before.find(r => r.def === 'tongs')!.props?.uses ?? null, skill0 = await dbSkill(a.db, P.id, 'tinkering');
  const hold = holdWrites(a, P.id);
  assert.equal(w.send('craft', { op: 'make', rid: 'lockbox', n: 1 }) && null, null);
  await made(w, 'lockbox'); await sleep(300);
  assert.ok(act.ch.pack.items.some((i: any) => i.id === 'lockbox') && act.ch.pack.items.some((i: any) => i.id === 'key'), 'in memory the box and its key are made');
  assert.equal(hold.held(), 1, 'the attempt\'s write is under way');
  assert.equal(told(w, 'saved').length, 0, 'the attempt is not confirmed before its write commits');
  crash(a); hold.killed(); w.close(); await sleep(200);
  const rows = await dbItems(a.db, P.id);
  assert.deepEqual({ box: qtyOf(rows, 'lockbox'), key: qtyOf(rows, 'key'), iron: qtyOf(rows, 'ironbar'), pine: qtyOf(rows, 'pine') }, { box: 0, key: 0, iron: 10, pine: 10 }, 'neither box nor key; every input still there');
  assert.equal(rows.find(r => r.def === 'tongs')!.props?.uses ?? null, tongsUses, 'the tongs lost no use');
  assert.equal(await dbSkill(a.db, P.id, 'tinkering'), skill0, 'no skill was written');
  assert.equal(await craftRows(a.db, P.id), 0, 'and no journal row');
  const b = await boot(a.dbUrl); const w2 = await join(b, P.c, P.id); const ch = (b.app.world as any).actors.get(P.id).ch;
  assert.equal(ch.pack.items.filter((i: any) => i.id === 'lockbox' || i.id === 'key').length, 0, 'after the restart: nothing made');
  w2.close(); crash(b);
});

test('CRAFT-19a: committed pieces keep every property through a restart (exceptional, maker\'s mark, material, the lockbox and the key that fits it), each confirmed after commit', async () => {
  const a = await boot(); const BENCH = stationNear(a, 'bench', [64, 326]), at = beside(BENCH[1], BENCH[2]);
  const P = await player(a, at); const w = await join(a, P.c, P.id); const act = await kit(a, P.id);
  w.send('craft', { op: 'make', rid: 'lockbox', n: 1 }); await made(w, 'lockbox');
  await w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === 'craft', 5000);
  const ANVIL = stationNear(a, 'anvil', [80, 272]), at2 = beside(ANVIL[1], ANVIL[2]); act.s.x = at2.x; act.s.y = at2.y; await sleep(200);
  w.send('craft', { op: 'make', rid: 'dagger', n: 1, mat: 'iron', mark: true }); await made(w, 'dagger');
  await w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === 'craft' && told(w, 'saved').length >= 2, 5000);
  const mem = act.ch.pack.items.filter((i: any) => ['lockbox', 'key', 'dagger'].includes(i.id)).map((i: any) => ({ def: i.id, sid: i.sid, props: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(i).filter(([k]) => !['id', 'qty', 'sid', 'uid'].includes(k))))) }));
  assert.equal(mem.length, 3, 'box, key and dagger in memory');
  const dagger = mem.find((m: any) => m.def === 'dagger')!; assert.ok(dagger.props.quality === 'exceptional' && dagger.props.maker, 'the dagger is exceptional and marked: ' + JSON.stringify(dagger.props));
  await settle(a); crash(a); w.close();
  const b = await boot(a.dbUrl); const w2 = await join(b, P.c, P.id); const ch = (b.app.world as any).actors.get(P.id).ch;
  for (const m of mem) {
    const it = ch.pack.items.find((i: any) => i.sid === m.sid); assert.ok(it, m.def + ' is back after the restart');
    const props = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(it).filter(([k]) => !['id', 'qty', 'sid', 'uid'].includes(k)))));
    assert.deepEqual(props, m.props, m.def + ' keeps every property');
  }
  w2.close(); crash(b);
});

test('CRAFT-19a: an attempt whose write fails is told at once, the next value command waits for it, and the late confirmation follows', async () => {
  const a = await boot(); const BENCH = stationNear(a, 'bench', [64, 326]), at = beside(BENCH[1], BENCH[2]);
  const P = await player(a, at); const w = await join(a, P.c, P.id); const act = await kit(a, P.id);
  const chars = (a.app.gateway as any).chars, real = chars.saveInventory.bind(chars); let fail = 1;
  chars.saveInventory = (...args: any[]) => (fail-- > 0 ? Promise.reject(new Error('injected: the database refused the write')) : real(...args));
  w.send('craft', { op: 'make', rid: 'lockbox', n: 1 }); await made(w, 'lockbox');
  await w.wait(m => m.type === 'combat' && m.p.k === 'unsaved' && m.p.what === 'craft', 5000);
  const pine = act.ch.pack.items.find((i: any) => i.id === 'pine');
  const id = w.send('item', { op: 'split', item: pine.sid, qty: 1 }); await sleep(300);
  assert.ok(w.msgs.some(m => m.id === id && m.type === 'combat' && m.p.k === 'refused' && /still saving/.test(m.p.reason)), 'the next value command waits until the attempt is in: ' + JSON.stringify(w.msgs.filter(m => m.type === 'combat').map(m => [m.id === id, m.p])));
  (a.app.gateway as any).retryUnsaved?.(); for (const x of (a.app.world as any).takeInvDirty()) void (a.app.gateway as any).saveItems(x);
  await w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === 'craft' && m.p.late, 8000);
  await settle(a);
  const rows = await dbItems(a.db, P.id);
  assert.deepEqual({ box: qtyOf(rows, 'lockbox'), key: qtyOf(rows, 'key') }, { box: 1, key: 1 }, 'the retry wrote box and key together');
  assert.equal(await craftRows(a.db, P.id), 1, 'with one journal row');
  w.close(); crash(a);
});

test('CRAFT-19a: a piece dropped straight after it is made is dropped only once the piece is in the database; a crash before leaves neither', async () => {
  const a = await boot(); const BENCH = stationNear(a, 'bench', [64, 326]), at = beside(BENCH[1], BENCH[2]);
  const P = await player(a, at); const w = await join(a, P.c, P.id); const act = await kit(a, P.id);
  const hold = holdWrites(a, P.id);
  w.send('craft', { op: 'make', rid: 'lockbox', n: 1 }); await made(w, 'lockbox');
  const box = act.ch.pack.items.find((i: any) => i.id === 'lockbox');
  const id = w.send('item', { op: 'drop', item: box.sid }); await sleep(400);
  assert.ok(act.ch.pack.items.some((i: any) => i.sid === box.sid), 'the drop waits for the attempt\'s commit');
  assert.ok(!w.msgs.some(m => m.id === id && m.type === 'combat' && m.p.k === 'saved'), 'and is not confirmed');
  crash(a); hold.killed(); w.close(); await sleep(200);
  const rows = await dbItems(a.db, P.id);
  assert.equal(qtyOf(rows, 'lockbox'), 0, 'no box in the database');
  const g = (await a.db.query(`select data from game.world_state where realm_id = 'anniabreen' and key = 'ground'`)).rows[0];
  assert.ok(!JSON.stringify(g ? g.data : {}).includes(box.sid), 'and none on the saved ground');
});
