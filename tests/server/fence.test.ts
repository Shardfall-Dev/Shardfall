/* MP-02-01 realm fencing (docs/server/adr/ADR-0001-realm-write-fencing.md, risk R-01) over two real server processes on one
   database. The Stage 00 probe: after process B booted the realm, a purchase on the old process A still committed. Now:
   A's write is refused by the database, A closes every socket with 1013 (try later) at once, refuses new ones, saves nothing
   more, and B serves the same character normally. A write prepared under the old epoch and run after the takeover is
   refused, and a takeover waits for a write already in flight, so no write straddles it.
   The players here get their session straight from the server's session store (no mail round trip): both processes read
   the same session rows, which is exactly the situation under test. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { PgWorldStore, assertOwner, isFenced } from '../../server/src/world/store';
import { startServer, creation, WsClient, Client, sleep, type TestServer, answered } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
after(async () => { for (const s of open.reverse()) await s.close().catch(() => {}); });
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); return s; };
const shut = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
/* a signed-in player (a full session made by the server's own session store) with a character standing by a keeper */
async function player(srv: TestServer, near: string) {
  const s = await srv.app.sessions.create({ user: { id: 'fence-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Fence'))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(near);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, c); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome'); return w!; }
const keeperIn = (w: WsClient, name: string) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === name, 5000);
const counter = (w: WsClient, p: any) => answered(w, 'counter', p);
async function units(db: pg.Pool, id: string, def: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = 'pack'`, [id, def])).rows[0].n); }
async function row(db: pg.Pool, id: string) { return (await db.query('select state_version, position, updated_at from game.characters where id = $1', [id])).rows[0]; }
const epochOf = (s: TestServer) => s.app.living!.info().realm.find(r => r.id === REALM)!.epoch;

test('the Stage 00 probe: a purchase on a replaced process is refused, the database is unchanged and the process closes its sockets', async () => {
  const a = await boot(); const p = await player(a, 'Gus, provisioner');
  const w = await join(a, p.c, p.ch.id); const gus = await keeperIn(w, 'Gus, provisioner');
  assert.equal(await counter(w, { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 5 }), null); await sleep(300);
  const gold = await units(a.db, p.ch.id, 'gold'), bandages = await units(a.db, p.ch.id, 'bandage');
  assert.ok(bandages >= 5, 'the first purchase, made while A owns the realm, is saved');

  const b = await boot(a.dbUrl);   // process B takes the realm (a newer epoch); A has not noticed yet
  assert.equal(epochOf(b), epochOf(a) + 1);
  const before = await row(a.db, p.ch.id);
  w.send('counter', { op: 'buy', at: gus.p.nid, itemDef: 'bandage', qty: 5 });
  const closed = await w.waitClose(3000);
  assert.equal(closed.code, 1013, 'A closes the socket with "try again later"');
  assert.ok(w.msgs.some(m => m.type === 'error' && m.p.code === 'try_later'), 'the player is told to reconnect');
  assert.equal(await units(a.db, p.ch.id, 'gold'), gold, 'no gold was taken'); assert.equal(await units(a.db, p.ch.id, 'bandage'), bandages, 'no bandages were added');
  assert.equal(a.app.living!.stats.fenced, true);
  assert.equal((await fetch(a.base + '/api/health')).status, 503);
  const again = await WsClient.open(a, p.c); assert.equal(again.w, null, 'a replaced process takes no new connection'); assert.equal(again.status, 503);
  const made = await as(a, p.c).post(RT, creation(uniq('Late'))); assert.equal(made.status, 503, 'nor any HTTP change'); assert.equal(made.json.error.code, 'try_later');

  // A stops: it writes nothing on the way out (no last position or item save over B's world)
  await shut(a);
  assert.deepEqual(await row(b.db, p.ch.id), before, 'the replaced process saved nothing at shutdown');

  // B serves the same character normally, from what the database holds
  const wb = await join(b, as(b, p.c), p.ch.id); const gusB = await keeperIn(wb, 'Gus, provisioner');
  assert.equal(await counter(wb, { op: 'buy', at: gusB.p.nid, itemDef: 'bandage', qty: 2 }), null); await sleep(300);
  assert.equal(await units(b.db, p.ch.id, 'bandage'), bandages + 2); assert.equal(await units(b.db, p.ch.id, 'gold'), gold - SF.PRICES.bandage * 2);
  wb.close(); await sleep(200); await shut(b);
});

test('a replaced process with nobody writing notices within one pulse and closes every socket; it saves no position', async () => {
  const a = await boot(); const p = await player(a, 'Gus, provisioner');
  const w = await join(a, p.c, p.ch.id);
  const b = await boot(a.dbUrl); const before = await row(a.db, p.ch.id), t0 = Date.now();
  const closed = await w.waitClose(8000);
  assert.equal(closed.code, 1013); assert.ok(Date.now() - t0 <= 6500, 'closed within one owner check (5 s): ' + (Date.now() - t0) + ' ms');
  await sleep(300); await shut(a);
  assert.deepEqual(await row(b.db, p.ch.id), before, 'the character row is exactly as B found it');
  await shut(b);
});

test('a write prepared under the old epoch is refused after the takeover, and a takeover waits for a write in flight', async () => {
  const a = await boot(); const p = await player(a, 'Gus, provisioner'); a.app.living!.stop();   // no owner timer: the database alone decides here
  const old = { realmId: REALM, epoch: epochOf(a) };
  const items = (await a.db.query('select id, container, slot, position, item_def, qty, props from game.items where character_id = $1 order by id', [p.ch.id])).rows;
  const rows = items.map((i: any) => Object.assign({}, i, { qty: i.item_def === 'gold' ? i.qty + 1000 : i.qty }));   // a stale process that would mint gold

  // (4) a write in flight holds the owner row for share: the takeover (for update) waits until it commits
  const c = new pg.Client({ connectionString: a.dbUrl }); await c.connect();
  await c.query('begin'); await assertOwner(c as any, old);
  let claimed: number | null = null; const claim = new PgWorldStore(a.db).claim(REALM).then(r => { claimed = r.epoch; });
  await sleep(400); assert.equal(claimed, null, 'the takeover waits for the write in flight');
  await c.query('commit'); await claim; assert.equal(claimed, old.epoch + 1); await c.end();

  // the other order: a takeover in progress holds the owner row; a write that starts meanwhile waits and is then refused
  const t = new pg.Client({ connectionString: a.dbUrl }); await t.connect(); await t.query('begin');
  await t.query(`update game.world_state set version = version + 1 where realm_id = $1 and key = '_owner'`, [REALM]);
  let refused: unknown = null; const late = a.app.chars.savePositions([{ id: p.ch.id, x: 2, y: 2, sect: 0, town: 'quay', stam: 1 }], { realmId: REALM, epoch: old.epoch + 1 }).catch(e => { refused = e; });
  await sleep(300); assert.equal(refused, null, 'the write waits for the takeover'); await t.query('commit'); await late; await t.end();
  assert.ok(isFenced(refused), 'and is refused once the takeover commits');
  await a.db.query(`update game.world_state set version = $2 where realm_id = $1 and key = '_owner'`, [REALM, old.epoch + 1]);   // back to the epoch the rest of this test expects

  // (2) the same write, run after the takeover, is refused whole: nothing of it is kept
  const gold = await units(a.db, p.ch.id, 'gold'), n = items.length, before = await row(a.db, p.ch.id);
  await assert.rejects(a.app.chars.saveInventory(p.ch.id, rows, { hp: 1, mana: 0, ghost: true, skills: {}, str: 10, dex: 10, int: 10 }, old), (e: unknown) => isFenced(e));
  await assert.rejects(a.app.chars.saveInventory(p.ch.id, [], undefined, old), (e: unknown) => isFenced(e), 'an empty list would have deleted every item');
  await assert.rejects(a.app.chars.savePositions([{ id: p.ch.id, x: 1, y: 1, sect: 0, town: 'quay', stam: 1 }], old), (e: unknown) => isFenced(e));
  assert.equal(await units(a.db, p.ch.id, 'gold'), gold); assert.equal(Number((await a.db.query('select count(*) from game.items where character_id = $1', [p.ch.id])).rows[0].count), n);
  assert.deepEqual(await row(a.db, p.ch.id), before);
  const ch = (await a.db.query('select ghost, hp from game.characters where id = $1', [p.ch.id])).rows[0]; assert.equal(ch.ghost, false, 'progress was not written either');

  // the new owner's epoch writes normally; a fence for this realm never writes a character that is not in it
  const now = { realmId: REALM, epoch: old.epoch + 1 };
  await a.app.chars.saveInventory(p.ch.id, rows, undefined, now); assert.equal(await units(a.db, p.ch.id, 'gold'), gold + 1000);
  assert.equal(await a.app.chars.savePositions([{ id: p.ch.id, x: 1, y: 1, sect: 0, town: 'quay', stam: 1, bound: 'mynoc' }], now), 1);
  assert.equal((await a.db.query('select bound_shrine from game.characters where id = $1', [p.ch.id])).rows[0].bound_shrine, 'mynoc', 'a shrine bound in play is kept');
  await assert.rejects(a.app.chars.saveInventory(crypto.randomUUID(), [], undefined, now), /is not in realm/);
  await shut(a);
});
