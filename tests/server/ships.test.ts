/* UOR-6 step 2 (docs/server/SHIPS.md): a ship placed and dry-docked on the real server and PostgreSQL. Placing is one item
   transaction: the deed leaves the character, the two keys arrive (pack and bank) and the ship is written in the realm's ground
   row with it; a crash after that and a restart bring her back under the same id with the same key. Dry-docking is the reverse
   in one transaction: her keys go, the deed comes back once, and the ground row no longer holds her. At no point is the deed
   both with the character and placed, or neither. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import SHX = require('../../shared/ships');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadResources } from '../../server/src/world/gather';
import { SHIPWRIGHT, seaOf } from '../../server/src/world/ships';
import { startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const RES = loadResources(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
after(async () => { for (const s of open.reverse()) await s.close().catch(() => {}); });
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
const SEA = seaOf(T.world, RES.pockets as any);
const SPOT = (() => {
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy }; } }
  throw new Error('no shore');
})();

async function player(srv: TestServer) {
  const s = await srv.app.sessions.create({ user: { id: 'ships-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Sailor'))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: SPOT.lx, y: SPOT.ly })]);
  const deed = (await srv.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'pack', null, 91, 'shipdeed_sloop', 1, '{}') returning id`, [ch.id])).rows[0].id as string;
  return { c, ch, deed };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome'); return w!; }
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function items(db: pg.Pool, id: string, def: string) { return (await db.query(`select id::text, container, props from game.items where character_id = $1 and item_def = $2`, [id, def])).rows; }
async function shipRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows.filter((x: any) => x.k === 's') : []; }

test('placing writes the deed out, the keys and the ship in one transaction; a crash and restart keep her; dry-docking gives the deed back once', async () => {
  const a = await boot(); const p = await player(a);
  const w = await join(a, p.c, p.ch.id); await w.wait(m => m.type === 'inv');
  const id = w.send('ship', { op: 'place', item: p.deed, x: SPOT.cx, y: SPOT.cy });
  await w.wait(m => (m.type === 'combat' && m.p.k === 'ship' && m.p.ph === 'placed') || (m.id === id && m.type === 'combat' && m.p.k === 'refused'), 8000).then(m => assert.equal(m.p.ph, 'placed', JSON.stringify(m.p)));
  await settle(a);
  assert.deepEqual(await items(a.db, p.ch.id, 'shipdeed_sloop'), [], 'the deed is gone with the placing');
  const keys = await items(a.db, p.ch.id, 'key'); assert.deepEqual(keys.map(k => k.container).sort(), ['bank', 'pack']);
  const rows = await shipRows(a.db); assert.equal(rows.length, 1, 'she was written with the placer\'s items, before any world save');
  assert.equal(rows[0].sh.key, keys[0].props.keyId); assert.equal(keys[0].props.keyId, keys[1].props.keyId); assert.equal(rows[0].sh.ow, p.ch.id);
  const shipId = rows[0].id; assert.match(shipId, /^ship:\d+$/);
  crash(a); w.close();

  const b = await boot(a.dbUrl);
  const r = [...b.app.world.remains.values()].find(x => x.id === shipId); assert.ok(r && r.ship, 'she is back under her own id');
  assert.equal(r!.ship!.keyId, keys[0].props.keyId);
  const w2 = await join(b, p.c, p.ch.id); await w2.wait(m => m.type === 'inv');
  /* to her plank on the land side, then dry-dock */
  const sh = r!.ship!; let at: number[] | null = null;
  for (let i = 0; i < 2 && !at; i++) { const pl = SHX.plankAt(sh, i); at = SHX.landNear(pl[0], pl[1], SHX.BOARD_REACH, stand); }
  assert.ok(at, 'land by a plank'); const me = b.app.world.actors.get(p.ch.id)!; me.s.x = at![0]; me.s.y = at![1]; me.changed = true;
  await sleep(300);
  const d = w2.send('ship', { op: 'dock', nid: r!.nid });
  await w2.wait(m => (m.type === 'combat' && m.p.k === 'ship' && m.p.ph === 'docked') || (m.id === d && m.type === 'combat' && m.p.k === 'refused'), 8000).then(m => assert.equal(m.p.ph, 'docked', JSON.stringify(m.p)));
  await settle(b);
  assert.equal((await items(b.db, p.ch.id, 'shipdeed_sloop')).length, 1, 'the deed is back, once');
  assert.deepEqual(await items(b.db, p.ch.id, 'key'), [], 'her keys went with her');
  assert.deepEqual(await shipRows(b.db), [], 'and the ground row no longer holds her');
  w2.close();
});
