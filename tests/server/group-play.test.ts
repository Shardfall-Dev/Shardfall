/* Playing the group side on the real server and PostgreSQL (2026-12-23; docs/server/GUILDS.md, docs/server/SHIPS.md):
     · a guildmaster who deletes the character hands the guild on at once, and a crash before the guild is saved again is put right
       when the server starts;
     · after a crash the crew of a ship under way goes back on her deck, although the ship's saved place is older than theirs. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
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
const boot = async (dbUrl?: string, keep = true) => { const s = await startServer({}, { dbUrl, keep }); open.push(s); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
const SEA = seaOf(T.world, RES.pockets as any);
const SPOT = (() => {
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy }; } }
  throw new Error('no shore');
})();
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'group-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const name = tag + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]), made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: REALM, town: 'quay', x: SPOT.lx, y: SPOT.ly })]);
  return { c, id: made.json.character.id as string, name };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, p: { c: Client; id: string }) { const { w } = await WsClient.open(srv, as(srv, p.c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: p.id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }

test('a guildmaster deletes the character: the officer leads at once, and a crash that loses the change is put right at the next start', async () => {
  const a = await boot(), A = await player(a, 'Mast'), B = await player(a, 'Offi'), S = await player(a, 'Solo'), G = a.app.world.guildsOf(REALM);
  const g = G.found({ id: A.id, name: A.name }, 'Iron Oak', 'OAK', Date.now()), solo = G.found({ id: S.id, name: S.name }, 'Lone Star', 'ONE', Date.now());
  for (const p of [A, S]) G.settled(p.id);
  assert.equal(G.join(g, { id: B.id, name: B.name }, Date.now()), null); G.member(g, B.id)!.rank = 'officer';
  await a.app.living!.save();
  for (const p of [A, S]) { const r = await as(a, p.c).post(`/api/characters/${p.id}/delete`, { confirmName: p.name }); assert.equal(r.status, 200, r.text); }
  assert.equal(G.of(A.id), undefined); assert.equal(G.member(g, B.id)!.rank, 'master'); assert.equal(G.byId.has(solo.id), true, 'a guild of one waits: its founder can still be restored');
  crash(a);   // the database still has the old master
  await a.db.query('delete from game.characters where id = $1', [S.id]);   // and the solo founder is purged meanwhile
  const b = await boot(a.dbUrl, false), G2 = b.app.world.guildsOf(REALM); for (let i = 0; i < 50 && G2.of(A.id); i++) await sleep(50);
  assert.equal(G2.of(A.id), undefined); const g2 = G2.of(B.id)!; assert.equal(g2.name, 'Iron Oak'); assert.equal(G2.member(g2, B.id)!.rank, 'master');
  assert.equal(G2.of(S.id), undefined, 'the purged founder\'s guild ended'); assert.equal(G2.byId.size, 1);
});

test('a crash under sail: the crew is back on her deck, though she lies where the last world save had her', async () => {
  const a = await boot(), A = await player(a, 'Capt'), M = await player(a, 'Mate');
  const deed = (await a.db.query(`insert into game.items (character_id, container, slot, position, item_def, qty, props) values ($1, 'pack', null, 91, 'shipdeed_sloop', 1, '{}') returning id`, [A.id])).rows[0].id as string;
  const w = await join(a, A), m = await join(a, M), W = a.app.world;
  const id = w.send('ship', { op: 'place', item: deed, x: SPOT.cx, y: SPOT.cy }); assert.equal((await w.wait(x => x.id === id && x.type === 'combat' && ['saved', 'refused'].includes(x.p.k), 8000)).p.k, 'saved');
  await sleep(300); assert.equal(W.ship(A.id, { op: 'board' }), null); assert.equal(W.ship(M.id, { op: 'board' }), null);
  await a.app.living!.save();   // the ship's place in the database …
  const r = [...W.ships.values()][0], sh = r.ship!, x0 = sh.x, y0 = sh.y; let moved = 0;
  W.ship(A.id, { op: 'order', text: 'raise anchor' });
  for (const o of ['forward', 'back', 'left', 'right']) { W.ship(A.id, { op: 'order', text: o }); for (let i = 0; i < 80 && (moved = Math.hypot(sh.x - x0, sh.y - y0)) < 9; i++) await sleep(50); if (moved >= 9) break; }
  assert.ok(moved >= 9, 'she sailed out from under her saved place');
  const actors = [A, M].map(p => W.actors.get(p.id)!); assert.deepEqual(actors.map(o => o.ship), [r.nid, r.nid]);
  await (a.app.gateway as any).persist(actors);   // … and the crew's, a little later
  crash(a); w.close(); m.close();
  const b = await boot(a.dbUrl, false), wa = await join(b, A), wm = await join(b, M), r2 = [...b.app.world.ships.values()][0]; assert.equal(r2.id, r.id);
  assert.ok(Math.hypot(r2.ship!.x - x0, r2.ship!.y - y0) < 1, 'she lies where the world save had her');
  for (const p of [A, M]) { const o = b.app.world.actors.get(p.id)!; assert.equal(o.ship, r2.nid, p.name + ' is aboard'); assert.ok(SHX.deckOk(r2.ship!, o.s.x, o.s.y)); }
  wa.close(); wm.close();
});
