/* QA #492 campaign F — rares on the real server and PostgreSQL (docs/design/RARES.md).
     · one boss kill rolls once: the rare is in the body once, is written to the saved ground once, comes back unchanged (same item id,
       no second roll) after a restart, and of two looters taking at the same time exactly one gets it;
     · one lifted chest lid / one dug treasure chest rolls once (a second lift is refused, never a second roll);
     · a rare locked down in a house: the owner turns, nudges and releases it; a friend and a stranger may not; the facing and the
       spot are in game.house_items and come back after a restart; released, it is the owner's in the database and is never in two places. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import adapter = require('../../shared/game-rules-adapter');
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
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, tag: string, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'rc-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch: made.json.character };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) {
  const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  const a = srv.app.world.actors.get(id)!; a.gh = { s: 0, end: 'veteran' } as any; a.peaceAt = srv.app.world.now - 30;
  return w!;
}
async function cmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(250); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
async function house(w: WsClient, p: any) {
  const id = w.send('house', p);
  const m = await w.wait(m => m.id === id && m.type === 'combat' && (m.p.k === 'refused' || m.p.k === 'saved' || m.p.k === 'unsaved'), 8000);
  await sleep(H.OP_PACE_MS + 20);
  return m.p.k === 'saved' ? null : m.p.reason || m.p.k;
}
async function groundRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
async function oneplace(db: pg.Pool, why: string) {
  const sids = (await groundRows(db)).flatMap(r => r.it.map((i: any) => i[0] as string));
  assert.equal(new Set(sids).size, sids.length, why + ': an item id twice on the ground');
  if (!sids.length) return;
  const both = (await db.query('select id::text from game.items where id = any($1::uuid[])', [sids])).rows;
  assert.deepEqual(both, [], why + ': an item id both on the ground and with a character');
}
const rareIn = (items: any[], SF: any) => items.filter((i: any) => SF.RARES.is(i));
/* open ground near the quay (a body here is not on protected ground) */
function wildSpot(s: TestServer) {
  const pop = s.app.world.populations.get(REALM)!, from = { x: 1000, y: 1000 };
  for (let r = 4; r < 400; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y)) return q;
  }
  throw new Error('no open ground');
}

test('F: one boss kill rolls a rare once; it is saved once, survives a restart as the same item, and only one of two looters gets it', async () => {
  const a = await boot(); const W = a.app.world, SF = (W as any).SF;
  const spot = wildSpot(a), P = await player(a, 'Loot', spot), Q = await player(a, 'Loot', spot);
  const wP = await join(a, P.c, P.ch.id), wQ = await join(a, Q.c, Q.ch.id);
  const species = (a.app.world as any).creatureOpts.data.species['bellkeeper']; assert.ok(species && species.boss, 'the real Bellkeeper species');
  const killer = W.actors.get(P.ch.id)!;   // a rare find needs a player's kill once SF.RARES.DROPS is on; the live roll does not ask
  (W as any).crng = () => 0;   // the first roll of every kind lands: one call, at most one rare per source
  const body = (W as any).creatureRemains(REALM, 'bellkeeper', species, spot.x, spot.y, 0, 'tester', false, killer);
  const rares = rareIn(body.cont.items, SF); assert.equal(rares.length, 1, 'one kill, one rare');
  const sid = rares[0].sid; assert.ok((SF.RARES.DROPS.ON ? SF.RARES.DROPS.DENS.bell : SF.RARES.POOL.bell).includes(SF.RARES.DROPS.idOf(rares[0])), 'a Sunken Bell rare');
  await a.app.living!.save();
  const rows = (await groundRows(a.db)).filter(r => r.id === body.id); assert.equal(rows.length, 1, 'one saved body');
  assert.equal(rows[0].it.filter((i: any) => i[0] === sid).length, 1, 'the rare once in the saved ground');
  crash(a); wP.close(); wQ.close();

  const b = await boot(a.dbUrl); const W2 = b.app.world;
  const back = [...W2.remains.values()].find(r => r.id === body.id); assert.ok(back, 'the body is back under its id');
  const rb = rareIn(back!.cont.items, (W2 as any).SF); assert.deepEqual(rb.map((i: any) => i.sid), [sid], 'the same single rare, not rolled again');
  assert.equal([...W2.remains.values()].flatMap(r => rareIn(r.cont.items, (W2 as any).SF)).length, 1, 'no other rare anywhere');
  const wP2 = await join(b, P.c, P.ch.id), wQ2 = await join(b, Q.c, Q.ch.id);
  const seenP = await wP2.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains', 5000), seenQ = await wQ2.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains', 5000);
  const [r1, r2] = await Promise.all([cmd(wP2, { op: 'take', from: seenP.p.nid, item: sid }), cmd(wQ2, { op: 'take', from: seenQ.p.nid, item: sid })]); await settle(b);
  assert.equal([r1, r2].filter(r => r === null).length, 1, 'exactly one taker succeeds: ' + JSON.stringify([r1, r2]));
  const own = (await b.db.query('select character_id from game.items where id = $1', [sid])).rows; assert.equal(own.length, 1, 'one row in the database');
  await oneplace(b.db, 'after the take');
  wP2.close(); wQ2.close(); crash(b);
});

test('F: a chest lid lifts once: a second lift is refused and rolls nothing; a restart does not roll again', async () => {
  const a = await boot(); const W = a.app.world as any, SF = W.SF;
  const spot = wildSpot(a), P = await player(a, 'Chest', spot); const wP = await join(a, P.c, P.ch.id); const act = W.actors.get(P.ch.id)!;
  const chests = W.chestsOf(REALM); const c = [...chests.values()].find((x: any) => x.tier >= 2 && !x.gone); assert.ok(c, 'a deep (tier 2) chest exists');
  W.crng = () => 0;
  W.liftLid(act, c); const first = [...W.remains.values()].filter((r: any) => r.chest); assert.equal(first.length, 1, 'one body for the chest');
  assert.equal(rareIn(first[0].cont.items, SF).length, 1, 'one rare in it (roll 0 lands the 2 % chance)');
  const before = W.stats.chestsOpened; W.liftLid(act, c);
  assert.equal([...W.remains.values()].filter((r: any) => r.chest).length, 1, 'a second lift makes no second body');
  assert.equal(W.stats.chestsOpened, before, 'and does not count as a second opening');
  assert.equal([...W.remains.values()].flatMap((r: any) => rareIn(r.cont.items, SF)).length, 1, 'one rare in the world');
  wP.close(); await a.app.living!.save(); crash(a);
  const b = await boot(a.dbUrl); const W2 = b.app.world as any;
  assert.equal([...W2.remains.values()].flatMap((r: any) => rareIn(r.cont.items, W2.SF)).length, 1, 'still one rare after the restart');
  crash(b);
});

test('F: with the finds on, an ultra gets its line, its number and its journal row, and all of it outlives a restart', async t => {
  const D = (adapter.load().SF as any).RARES.DROPS, was = D.ON; t.after(() => { D.ON = was; }); D.ON = true;
  const a = await boot(), W = a.app.world as any; assert.equal(W.SF.RARES.DROPS, D, 'the server plays the same tables');
  const spot = wildSpot(a), P = await player(a, 'Find', spot), wP = await join(a, P.c, P.ch.id), act = W.actors.get(P.ch.id)!;
  const pop = W.populations.get(REALM)!, s = pop.spawners.find((x: any) => x.type === 'bellkeeper')!, d = W.creatureOpts.data.species.bellkeeper;
  const kill = () => { const b = W.creatureRemains(REALM, 'bellkeeper', d, spot.x, spot.y, 0, act.info.name, false, act, undefined, s); return { body: b, it: rareIn(b.cont.items, W.SF)[0] }; };
  W.crng = () => 0;
  const one = kill(); assert.equal(D.grade(one.it), 3, 'an ultra'); assert.equal(one.it.found.by, act.info.name); assert.equal(one.it.found.no, 1);
  assert.equal(D.grade(kill().it), 1, 'its spawner is dry: a plain rare');
  await a.app.living!.save();
  const rows = (await a.db.query(`select actor, category, gold, items, detail from game.econ_journal where op = 'rare.drop' order by seq`)).rows; assert.equal(rows.length, 2, 'a row for each find');
  assert.equal(rows[0].actor, P.ch.id); assert.equal(rows[0].category, null); assert.equal(Number(rows[0].gold), 0); assert.deepEqual(rows[0].items, []);
  assert.deepEqual([rows[0].detail.tier, rows[0].detail.sid, rows[0].detail.source, rows[0].detail.spawner, rows[0].detail.no], [3, one.it.sid, 'kill', s.key, 1]);
  const nid = one.body.nid; assert.equal(await cmd(wP, { op: 'take', from: nid, item: one.it.sid }), null); await settle(a);
  const props = (await a.db.query('select props from game.items where id = $1', [one.it.sid])).rows[0].props; assert.deepEqual(props.found, JSON.parse(JSON.stringify(one.it.found)), 'the line is saved with the item');
  wP.close(); crash(a);
  const b = await boot(a.dbUrl), W2 = b.app.world as any, wP2 = await join(b, P.c, P.ch.id), act2 = W2.actors.get(P.ch.id)!;
  const kept = act2.ch.pack.items.find((i: any) => i.sid === one.it.sid); assert.ok(kept, 'the find is played, not quarantined'); assert.equal(D.foundLine(kept), D.foundLine(one.it));
  W2.crng = () => 0; const again = W2.creatureRemains(REALM, 'bellkeeper', d, spot.x, spot.y, 0, act2.info.name, false, act2);
  assert.equal(rareIn(again.cont.items, W2.SF)[0].found.no, 2, 'the realm counts on after a restart');
  wP2.close(); crash(b);
});

function site() {
  for (let y = 820; y < M.H - 30; y += 9) for (let x = 920; x < M.W - 30; x += 11) {
    if (!H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const q = H.outside(H.doorOf('cottage_timber', x, y, 'S')!), st = { x: q.x, y: q.y + 1.2 }, st2 = { x: q.x + 1, y: q.y + 1.9 }, st3 = { x: q.x - 1, y: q.y + 1.9 };
    if (COL.canStand(T.world, st.x, st.y) && COL.canStand(T.world, st2.x, st2.y) && COL.canStand(T.world, st3.x, st3.y)) return { x, y, st, st2, st3 };
  }
  throw new Error('no open land');
}

test('F: a rare in a house: owner turns, nudges, releases; friend and stranger may not; state is in the database and survives a restart', async () => {
  const srv = await boot(); const W = srv.app.world as any, SF = W.SF, s = site();
  const O = await player(srv, 'Own', s.st), Fr = await player(srv, 'Pal', s.st2), S = await player(srv, 'Str', s.st3);
  const wO = await join(srv, O.c, O.ch.id), wF = await join(srv, Fr.c, Fr.ch.id), wS = await join(srv, S.c, S.ch.id);
  const a = W.actors.get(O.ch.id)!, f = W.actors.get(Fr.ch.id)!;
  const deed = SF.newItem('deed_cottage_timber', 1, null); a.ch.pack.items.push(deed); W.inventoryChanged(a, true); await sleep(400);
  assert.equal(await house(wO, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const houseId = (await srv.db.query('select id from game.houses where owner_id = $1', [O.ch.id])).rows[0].id as string;
  assert.equal(await house(wO, { op: 'list', id: houseId, list: 'friends', nid: f.nid }), null);
  const h = W.housesOf(REALM).get(houseId)!;
  assert.equal(SF.RARES.LIST.length, 19, 'the real count of registered rares');
  a.s.x = h.x + 2.5; a.s.y = h.y + 3; W.place(a);
  const rare = SF.newItem('rare_hw_fir', 1, null); a.ch.pack.items.push(rare); W.inventoryChanged(a, true); await sleep(400);
  assert.equal(await house(wO, { op: 'down', id: houseId, item: rare.sid }), null, 'locked down');
  const f0 = SF.FURN.facing(h.store.get(rare.sid)!.it);
  assert.equal(await house(wO, { op: 'turn', id: houseId, item: rare.sid }), null);
  const t1 = h.store.get(rare.sid)!; assert.notEqual(SF.FURN.facing(t1.it), f0, 'the facing changed');
  assert.equal(await house(wO, { op: 'nudge', id: houseId, item: rare.sid, dir: 'xp' }), null);
  const x1 = h.store.get(rare.sid)!.x;
  // a friend and a stranger (outside the margin) cannot arrange or release it
  f.s.x = h.x + 2.5; f.s.y = h.y + 3.4; W.place(f);
  for (const op of ['turn', 'nudge', 'release']) assert.ok(await house(wF, Object.assign({ op, id: houseId, item: rare.sid }, op === 'nudge' ? { dir: 'xp' } : {})), 'a friend may not ' + op);
  for (const op of ['turn', 'nudge', 'release', 'down']) assert.ok(await house(wS, Object.assign({ op, id: houseId, item: rare.sid }, op === 'nudge' ? { dir: 'xp' } : {})), 'a stranger may not ' + op);
  assert.equal(h.store.get(rare.sid)!.x, x1, 'nothing moved');
  const row = (await srv.db.query('select state, x, y, props from game.house_items where id = $1', [rare.sid])).rows[0]; assert.ok(row, 'in game.house_items'); assert.equal(row.state, 'down');
  assert.equal((await srv.db.query('select count(*)::int n from game.items where id = $1', [rare.sid])).rows[0].n, 0, 'no longer with the character');
  const fr1 = SF.FURN.facing(h.store.get(rare.sid)!.it);
  wO.close(); wF.close(); wS.close(); crash(srv);
  // restart: same facing, same spot
  const b = await boot(srv.dbUrl); const W2 = b.app.world as any, h2 = W2.housesOf(REALM).get(houseId)!; const t2 = h2.store.get(rare.sid); assert.ok(t2, 'the rare stands again');
  assert.equal(SF.FURN.facing(t2.it), fr1); assert.equal(t2.x, x1); assert.equal(t2.it.id, 'rare_hw_fir');
  const wO2 = await join(b, O.c, O.ch.id), a2 = W2.actors.get(O.ch.id)!; a2.s.x = t2.x; a2.s.y = t2.y; W2.place(a2);
  assert.equal(await house(wO2, { op: 'release', id: houseId, item: rare.sid }), null);
  assert.equal((await b.db.query('select count(*)::int n from game.house_items where id = $1', [rare.sid])).rows[0].n, 0);
  assert.equal((await b.db.query('select character_id from game.items where id = $1', [rare.sid])).rows[0].character_id, O.ch.id, 'the owner\'s again');
  wO2.close(); crash(b);
});
