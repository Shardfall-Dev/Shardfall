/* MP-01-04 (R-10): a command that throws half-way, over the real gateway and PostgreSQL.
     · a buy that throws after the bandages are in the pack and its write is queued: refused with COMMAND_UNDONE, memory is as
       before, and the write that was already queued writes the state from before the command (the database is unchanged);
       the next buy works and is confirmed;
     · a drop that throws after the gold went on the ground: no pile in memory or in the saved ground, the gold is the
       character's in memory and in the database;
     · an undo that itself throws: this process stops serving and saving at once (as when fenced) and the database keeps the
       state from before the command. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { COMMAND_UNDONE } from '../../server/src/world/world';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'undo-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
async function join(srv: TestServer, c: Client, id: string) {
  const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!;
}
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function held(db: pg.Pool, id: string) { return (await db.query(`select id, item_def, qty, container, slot from game.items where character_id = $1 order by id`, [id])).rows.map(r => [r.id, r.item_def, Number(r.qty), r.container, r.slot]); }
async function groundRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
const memory = (s: TestServer, id: string) => { const a = s.app.world.actors.get(id)!; return JSON.stringify([a.ch.pack.items.map((i: any) => [i.sid, i.qty]), a.ch.bank.items.map((i: any) => [i.sid, i.qty])]); };
async function journal(db: pg.Pool, id: string): Promise<string[]> { return (await db.query(`select op from game.econ_journal where actor = $1 order by seq`, [id])).rows.map(r => r.op); }
const gusOf = (w: WsClient) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === GUS, 5000);
/* make a world method throw once, after doing its work */
function throwOnce(obj: any, name: string) {
  const orig = obj[name]; let fired = false;
  obj[name] = function (...args: any[]) { if (fired) return orig.apply(this, args); fired = true; orig.apply(this, args); throw new Error('injected fault in ' + name); };
  return () => { obj[name] = orig; return fired; };
}
let srv: TestServer;
before(async () => { srv = await boot(); });

test('a buy that throws after its write was queued is put back; the database is unchanged; the next buy works', async () => {
  const p = await player(srv, 'Undo'); const w = await join(srv, p.c, p.ch.id); const gus = await gusOf(w);
  await settle(srv); const db0 = await held(srv.db, p.ch.id), mem0 = memory(srv, p.ch.id), j0 = await journal(srv.db, p.ch.id);
  const saved0 = (srv.app.gateway as any).counters.valueSaved;
  const restore = throwOnce(srv.app.world, 'inventoryChanged');   // runs (the bandages are in, the write is asked for), then throws
  const id = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 });
  const r = await answer(w, id); assert.ok(restore(), 'the fault fired');
  assert.equal(r.p.k, 'refused'); assert.equal(r.p.reason, COMMAND_UNDONE); assert.equal(r.p.partial, undefined);
  assert.equal(memory(srv, p.ch.id), mem0, 'memory as before');
  await settle(srv); await sleep(50);
  assert.deepEqual(await held(srv.db, p.ch.id), db0, 'the queued write wrote the state from before the command');
  assert.deepEqual(await journal(srv.db, p.ch.id), j0, 'no journal row for the undone buy (MP-02-04)');
  assert.equal((srv.app.gateway as any).counters.valueSaved, saved0, 'nothing was confirmed');
  assert.equal(srv.app.world.stats.commandsUndone, 1); assert.equal((srv.app.gateway as any).counters.valueUndone, 1);
  const id2 = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 2 });
  assert.equal((await answer(w, id2)).p.k, 'saved');
  const band = (await held(srv.db, p.ch.id)).filter(r => r[1] === 'bandage').reduce((n, r) => n + (r[2] as number), 0);
  assert.deepEqual((await journal(srv.db, p.ch.id)).slice(j0.length), ['counter.buy'], 'the real buy is journaled');
  assert.equal(band, db0.filter(r => r[1] === 'bandage').reduce((n, r) => n + (r[2] as number), 0) + 2);
  w.close();
});

test('a drop that throws after the gold went on the ground leaves no pile, in memory or saved', async () => {
  const p = await player(srv, 'Drop'); const w = await join(srv, p.c, p.ch.id);
  await settle(srv); await srv.app.living!.save(); await settle(srv);
  const a = srv.app.world.actors.get(p.ch.id)!, gold = a.ch.pack.items.find((i: any) => i.id === 'gold');
  assert.ok(gold && gold.qty > 10, 'starting gold'); const gold0 = gold.qty;
  const db0 = await held(srv.db, p.ch.id), mem0 = memory(srv, p.ch.id), piles0 = srv.app.world.remains.size, ground0 = JSON.stringify(await groundRows(srv.db));
  const restore = throwOnce(srv.app.world, 'remainsChanged');
  const id = w.send('item', { op: 'drop', item: gold.sid, qty: 10 });
  const r = await answer(w, id); assert.ok(restore());
  assert.equal(r.p.reason, COMMAND_UNDONE);
  assert.equal(memory(srv, p.ch.id), mem0); assert.equal(srv.app.world.remains.size, piles0); assert.equal(srv.app.world.hasTransit(p.ch.id), false);
  await settle(srv); await srv.app.living!.save(); await settle(srv);
  assert.deepEqual(await held(srv.db, p.ch.id), db0);
  assert.equal(JSON.stringify(await groundRows(srv.db)), ground0, 'the saved ground has no pile');
  assert.equal(SF.count(a.ch.pack, 'gold'), gold0);
  w.close();
});

test('an undo that throws stops this process from serving and saving; the database keeps the state from before', async () => {
  const p = await player(srv, 'Halt'); const w = await join(srv, p.c, p.ch.id); const gus = await gusOf(w);
  await settle(srv); const db0 = await held(srv.db, p.ch.id);
  (srv.app.world as any).restoreFrom = () => { throw new Error('restore broke'); };
  const restore = throwOnce(srv.app.world, 'inventoryChanged');
  const id = w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 1 });
  await w.wait(m => m.type === 'error' && m.p.code === 'try_later', 8000);
  await answer(w, id).catch(() => {});   // the refusal may or may not reach a socket that is closing
  restore();
  await settle(srv); await sleep(100);
  assert.equal((srv.app.gateway as any).fenced, true); assert.equal((srv.app.gateway as any).counters.undoFailed, 1);
  assert.deepEqual(await held(srv.db, p.ch.id), db0, 'nothing of the half-done buy was saved');
  const ready = await new Client(srv.base).get('/api/health'); assert.equal(ready.status, 503);
});
