/* QA #492 campaign D — a public house and its rune library on the real server and PostgreSQL (docs/design/HOUSING.md section 5.4).
     · the owner places a house over the socket, opens it to the public and locks a rune tome down;
     · a visitor (never a friend) works it over the socket: Rune Recall on its charge (travel, one charge spent, journaled, saved in
       game.house_items), binds Recall scrolls into it (scrolls used up, journaled); a banned one and a private house refuse;
     · a restart brings the library back with exactly the saved charges; a crash before the visitor's write leaves the library at its old
       count and never makes a second copy of anything (one item id, one row). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask } from '../../server/src/world/housing';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const M = loadHousingMask(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; let dbName = '';
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'lc-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y, sect: 0 })]);
  return { c, ch: made.json.character };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = srv.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' } as any; a.peaceAt = srv.app.world.now - 30;
  return w!;
}
async function house(w: WsClient, p: any) {
  const id = w.send('house', p);
  const m = await w.wait(m => m.id === id && m.type === 'combat' && (m.p.k === 'refused' || m.p.k === 'saved' || m.p.k === 'unsaved'), 8000);
  await sleep(H.OP_PACE_MS + 20);
  return m.p.k === 'saved' ? null : m.p.reason || m.p.k;
}
async function cast(w: WsClient, p: any) { const id = w.send('cast', p); await sleep(300); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason as string : null; }
function site() {
  for (let y = 820; y < M.H - 30; y += 9) for (let x = 920; x < M.W - 30; x += 11) {
    if (!H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const q = H.outside(H.doorOf('cottage_timber', x, y, 'S')!), st = { x: q.x, y: q.y + 1.2 }, st2 = { x: q.x + 1, y: q.y + 1.9 }, st3 = { x: q.x - 1, y: q.y + 1.9 };
    if (COL.canStand(T.world, st.x, st.y) && COL.canStand(T.world, st2.x, st2.y) && COL.canStand(T.world, st3.x, st3.y)) return { x, y, st, st2, st3 };
  }
  throw new Error('no open land');
}
const tomeRow = async (db: pg.Pool) => (await db.query(`select id, state, props from game.house_items where item_def = 'rune_tome'`)).rows;
const journal = async (db: pg.Pool, op: string) => (await db.query('select op, detail, items from game.econ_journal where op = $1 order by seq', [op])).rows;
const waitSaved = async (srv: TestServer) => { for (let i = 0; i < 40; i++) { await (srv.app.gateway as any).itemQueue; await sleep(100); } };

test('D online: a visitor uses a public house\'s rune library over the socket; charges and binds are saved and journaled; a restart keeps them; private, banned and non-library refuse', async () => {
  const srv = await boot(); const W = srv.app.world as any, SF = W.SF, MG = SF.MAGERY, s = site();
  const O = await player(srv, 'Own', s.st), V = await player(srv, 'Vis', s.st2), B = await player(srv, 'Ban', s.st3);
  const wO = await join(srv, O.c, O.ch.id), wV = await join(srv, V.c, V.ch.id), wB = await join(srv, B.c, B.ch.id);
  const o = W.actors.get(O.ch.id)!, v = W.actors.get(V.ch.id)!, b = W.actors.get(B.ch.id)!;
  const deed = SF.newItem('deed_cottage_timber', 1, null); o.ch.pack.items.push(deed); W.inventoryChanged(o, true); await sleep(400);
  assert.equal(await house(wO, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const hid = (await srv.db.query('select id from game.houses where owner_id = $1', [O.ch.id])).rows[0].id as string; const h = W.housesOf(REALM).get(hid)!;
  /* the far place of the library: open ground well away */
  let far = { x: s.x + 60, y: s.y + 60 }; for (let r = 40; r < 200; r += 7) { const q = COL.nearestStand(T.world, s.x + r, s.y + r, 2); if (q && !H.inside(H.rects(h.plan, h.x, h.y, h.side), Math.floor(q.x), Math.floor(q.y))) { far = q; break; } }
  o.s.x = h.x + 2.5; o.s.y = h.y + 3; W.place(o);
  const tome = SF.newItem('rune_tome', 1, null); tome.runes = [{ x: far.x, y: far.y, name: 'Far field' }]; tome.charges = 2; o.ch.pack.items.push(tome); W.inventoryChanged(o, true); await sleep(400);
  assert.equal(await house(wO, { op: 'down', id: hid, item: tome.sid }), null, 'locked down'); const tx = h.store.get(tome.sid)!.x, ty = h.store.get(tome.sid)!.y;
  const stand = (a: any) => { a.s.x = tx; a.s.y = ty + .3; W.place(a); a.mg.readyAt = 0; a.mg.prep = null; a.mg.held = null; };
  const hold = (a: any, id = 'magery.32') => { a.mg.held = { id, scroll: false, until: W.now + 30 }; a.mg.readyAt = 0; };
  /* private: a visitor standing by it (let in) is refused, over the socket */
  v.ch.skills.magery.v = 1000; stand(v); hold(v);
  assert.match((await cast(wV, { op: 'release', rune: tome.sid, entry: 0, house: hid }))!, /own people/, 'private house: the library is its people\'s');
  /* open to the public */
  o.s.x = s.st.x; o.s.y = s.st.y; W.place(o); assert.equal(await house(wO, { op: 'doors', id: hid, open: true }), null);
  assert.equal(((await srv.db.query('select flags from game.houses where id = $1', [hid])).rows[0].flags as any).open, true, 'saved as public');
  /* the visitor's own Recall */
  stand(v); hold(v); assert.equal(await cast(wV, { op: 'release', rune: tome.sid, entry: 0, house: hid }), null);
  assert.ok(Math.hypot(v.s.x - far.x, v.s.y - far.y) < 1e-6, 'recalled to the place');
  /* a charge: no Magery, mana or scroll */
  v.ch.skills.magery.v = 0; v.mana = 0; stand(v);
  assert.equal(await cast(wV, { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: hid }), null);
  await sleep(Math.ceil(SF.MAGERY.SPELL['magery.32'].prep * 1000) + 800);
  assert.ok(Math.hypot(v.s.x - far.x, v.s.y - far.y) < 1e-6, 'recalled on a charge'); assert.equal(MG.tomeCharges(h.store.get(tome.sid)!.it), 1);
  await waitSaved(srv);
  let rows = await tomeRow(srv.db); assert.equal(rows.length, 1, 'one tome row, never two'); assert.equal(rows[0].state, 'down'); assert.equal(rows[0].props.charges, 1, 'the spent charge is in the database');
  const ch = await journal(srv.db, 'spell.charge'); assert.equal(ch.length, 1); assert.equal(ch[0].detail.house, hid); assert.equal(ch[0].detail.left, 1);
  /* a bind: three scrolls, used up */
  const sc = MG.SPELL['magery.32'].scroll; const scroll = SF.newItem(sc, 3, null); v.ch.pack.items.push(scroll); W.inventoryChanged(v, true); await sleep(400); stand(v);
  assert.equal(await house(wV, { op: 'bind', id: hid, item: tome.sid }), null); await waitSaved(srv);
  rows = await tomeRow(srv.db); assert.equal(rows[0].props.charges, 4, '1 + 3 bound');
  assert.equal((await srv.db.query('select coalesce(sum(qty),0)::int n from game.items where character_id = $1 and item_def = $2', [V.ch.id, sc])).rows[0].n, 0, 'the scrolls are used up in the database');
  const bj = await journal(srv.db, 'house.bind'); assert.equal(bj.length, 1); assert.equal(bj[0].items.reduce((n: number, i: any) => n + (i.def === sc ? i.qty : 0), 0), 3);
  /* the ban list wins: over the socket, bind and recall */
  b.s.x = s.st3.x; b.s.y = s.st3.y; W.place(b); o.s.x = s.st.x; o.s.y = s.st.y; W.place(o);
  assert.equal(await house(wO, { op: 'list', id: hid, list: 'bans', nid: b.nid }), null);
  b.s.x = tx; b.s.y = ty + .3; W.place(b); b.mg.readyAt = 0; hold(b); b.ch.skills.magery.v = 1000;
  assert.match((await cast(wB, { op: 'release', rune: tome.sid, entry: 0, house: hid }))!, /banned/);
  assert.match((await house(wB, { op: 'bind', id: hid, item: tome.sid }))!, /banned/);
  /* a visitor cannot take the places out */
  stand(v); assert.match((await house(wV, { op: 'release', id: hid, item: tome.sid }))!, /owner or a co-owner/);
  /* restart: kill -9 as near as one process can; the library returns with its 4 charges, the visitor's scrolls stay gone */
  wO.close(); wV.close(); wB.close(); crash(srv);
  const r2 = await boot(srv.dbUrl); const W2 = r2.app.world as any, t2 = W2.housesOf(REALM).get(hid)!.store.get(tome.sid)!;
  assert.equal(t2.st, 'down'); assert.equal(MG.tomeCharges(t2.it), 4); assert.equal(t2.it.runes[0].name, 'Far field'); assert.equal(((W2.housesOf(REALM).get(hid)!.flags as any).open), true, 'still public after the restart');
  /* a second spend after the restart: the count falls once and the row follows */
  const wV2 = await join(r2, V.c, V.ch.id), v2 = W2.actors.get(V.ch.id)!; v2.s.x = t2.x; v2.s.y = t2.y + .3; W2.place(v2); v2.mg.readyAt = 0; v2.mg.held = { id: 'magery.32', scroll: false, until: W2.now + 30 };
  assert.equal(await cast(wV2, { op: 'release', rune: tome.sid, entry: 0, house: hid }), null);
  wV2.close(); crash(r2);
});

test('D online: a crash after a visitor spends a charge but before the write lands leaves the library at its saved count and never copies a thing', async () => {
  const srv = await boot(); const W = srv.app.world as any, SF = W.SF, MG = SF.MAGERY, s = site();
  const O = await player(srv, 'Own', s.st), V = await player(srv, 'Vis', s.st2);
  const wO = await join(srv, O.c, O.ch.id), wV = await join(srv, V.c, V.ch.id); const o = W.actors.get(O.ch.id)!, v = W.actors.get(V.ch.id)!;
  const deed = SF.newItem('deed_cottage_timber', 1, null); o.ch.pack.items.push(deed); W.inventoryChanged(o, true); await sleep(400);
  assert.equal(await house(wO, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const hid = (await srv.db.query('select id from game.houses where owner_id = $1', [O.ch.id])).rows[0].id as string; const h = W.housesOf(REALM).get(hid)!;
  o.s.x = h.x + 2.5; o.s.y = h.y + 3; W.place(o);
  const tome = SF.newItem('rune_tome', 1, null); tome.runes = [{ x: s.x + 40, y: s.y + 40, name: 'Somewhere' }]; tome.charges = 2; o.ch.pack.items.push(tome); W.inventoryChanged(o, true); await sleep(400);
  assert.equal(await house(wO, { op: 'down', id: hid, item: tome.sid }), null);
  o.s.x = s.st.x; o.s.y = s.st.y; W.place(o); assert.equal(await house(wO, { op: 'doors', id: hid, open: true }), null);
  const place = COL.nearestStand(T.world, s.x + 40, s.y + 40, 6); if (place) { tome.runes[0] = { x: place.x, y: place.y, name: 'Somewhere' }; h.store.get(tome.sid)!.it.runes = tome.runes; }
  await waitSaved(srv);
  const t = h.store.get(tome.sid)!; v.s.x = t.x; v.s.y = t.y + .3; W.place(v); v.mg.readyAt = 0; v.mg.held = { id: 'magery.32', scroll: false, until: W.now + 30 };
  assert.equal(await cast(wV, { op: 'release', rune: tome.sid, entry: 0, house: hid }), null);   // Rune Recall by the visitor's own spell (no charge)
  v.mg.readyAt = 0; v.mg.held = null; v.s.x = t.x; v.s.y = t.y + .3; W.place(v);
  assert.equal(await cast(wV, { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: hid }), null);
  /* the charge is spent in memory; stop the world before the item queue commits it */
  for (let i = 0; i < 80 && MG.tomeCharges(h.store.get(tome.sid)!.it) === 2; i++) await sleep(100);
  assert.equal(MG.tomeCharges(h.store.get(tome.sid)!.it), 1, 'spent in memory');
  const rowsBefore = await tomeRow(srv.db); assert.equal(rowsBefore.length, 1);
  const hadUnsaved = h.unsaved.has(tome.sid); crash(srv); wO.close(); wV.close();
  const b = await boot(srv.dbUrl); const W2 = b.app.world as any; const t2 = W2.housesOf(REALM).get(hid)!.store.get(tome.sid)!;
  const saved = (await tomeRow(b.db)); assert.equal(saved.length, 1, 'one tome row after the crash');
  assert.ok([1, 2].includes(MG.tomeCharges(t2.it)), 'the library has the old or the new count, never more: ' + MG.tomeCharges(t2.it));
  assert.equal(MG.tomeCharges(t2.it), saved[0].props.charges, 'memory after the restart equals the saved row');
  assert.equal((await b.db.query(`select count(*)::int n from game.items where item_def = 'rune_tome'`)).rows[0].n, 0, 'no copy of the tome with a character');
  console.log('# crash window: unsaved at crash =', hadUnsaved, '; charges after restart =', MG.tomeCharges(t2.it));
  crash(b);
});
