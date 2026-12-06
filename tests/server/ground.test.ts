/* MP-02-02 (risk R-02, the Stage 00 probe ground.test.ts): the ground survives a restart, on the real server and PostgreSQL.
   The probe dropped 40 of 100 gold, restarted, and the 40 gold were gone. Now:
     · drop 40 gold → crash (no shutdown save) → restart: the pile is there under the same id, with the same item id and
       quantity, and its decay timer resumed rather than reset; picked up, it is in the database exactly once; it cannot be
       taken twice; a clean restart after that has no pile and the character holds all 100;
     · death away from protected ground → crash → restart: the body and its items are there, only its owner may take them,
       and they are taken once: afterwards every item id is with the character and none on the ground.
   After every step: no item id is both on the ground (game.world_state 'ground') and in game.items.
   A crash here is the in-process stand-in for kill -9: the world, its saves and the sockets stop without the shutdown save,
   then a new process takes the realm (the old one is fenced and can write nothing more, MP-02-01). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
after(async () => { for (const s of open.reverse()) await s.close().catch(() => {}); });
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); return s; };
const shut = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };
/* kill -9, as near as one process can: nothing more is saved, no socket is served; then the next boot takes the realm */
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };

const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'ground-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Ground'))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome'); return w!; }
async function cmd(w: WsClient, p: any) { const id = w.send('item', p); await sleep(200); const r = w.msgs.find(m => m.id === id && m.type === 'combat' && m.p.k === 'refused'); return r ? r.p.reason : null; }
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function units(db: pg.Pool, id: string, def: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n); }
async function groundRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows : []; }
/* the invariant: an item id is in one place in the database, never on the ground and with a character at once */
async function oneplace(db: pg.Pool, why: string) {
  const sids = (await groundRows(db)).flatMap(r => r.it.map((i: any) => i[0] as string));
  assert.equal(new Set(sids).size, sids.length, why + ': an item id twice on the ground');
  if (!sids.length) return;
  const both = (await db.query('select id::text from game.items where id = any($1::uuid[])', [sids])).rows;
  assert.deepEqual(both, [], why + ': an item id both on the ground and with a character');
}
const remainsById = (s: TestServer, id: string) => [...s.app.world.remains.values()].find(r => r.id === id) || null;
/* open ground near the quay keeper (a death there leaves a body: away from protected ground), and a spot in town for drops */
const near = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
function wildSpot(s: TestServer, from: { x: number; y: number }) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 2);
    if (q && !pop.prot(q.x, q.y)) return q;
  }
  throw new Error('no open ground near ' + JSON.stringify(from));
}

test('drop 40 of 100 gold, crash, restart: the pile is there (same ids, same 40, timer resumed); taken once it is in the database once', async () => {
  const a = await boot(); const p = await player(a, near('Gus, provisioner'));
  const w = await join(a, p.c, p.ch.id); const inv = await w.wait(m => m.type === 'inv');
  const gold = inv.p.pack.find((i: any) => i.itemDef === 'gold'); assert.equal(gold.qty, 100);
  assert.equal(await cmd(w, { op: 'drop', item: gold.id, qty: 40 }), null); await settle(a);
  assert.equal(await units(a.db, p.ch.id, 'gold'), 60, 'the dropper holds 60');
  let piles = (await groundRows(a.db)).filter(r => r.k === 'p');
  assert.equal(piles.length, 1, 'the pile was written with the drop, before any world save'); assert.match(piles[0].id, /^pile:\d+$/);
  const pileId = piles[0].id, [sid, def, qty] = piles[0].it[0]; assert.deepEqual([def, qty], ['gold', 40]); assert.notEqual(sid, gold.id, 'the split-off 40 has its own id');
  await oneplace(a.db, 'after the drop');
  // 100 s left on the pile when the server goes down; the world save writes it
  const live = remainsById(a, pileId)!; live.expires = a.app.world.now + 100; await a.app.living!.save();
  crash(a); w.close();

  const b = await boot(a.dbUrl);
  const pile = remainsById(b, pileId); assert.ok(pile, 'the pile is back under its own id');
  assert.deepEqual(pile!.cont.items.map((i: any) => [i.sid, i.id, i.qty]), [[sid, 'gold', 40]], 'the same item id and quantity');
  const left = pile!.expires - b.app.world.now; assert.ok(left > 90 && left <= 101, 'the decay timer resumed (not reset to the full 600 s): ' + left);
  assert.equal(await units(b.db, p.ch.id, 'gold'), 60); await oneplace(b.db, 'after the restart');

  const w2 = await join(b, p.c, p.ch.id);
  const seen = await w2.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains' && m.p.pile, 5000);
  assert.equal(await cmd(w2, { op: 'take', from: seen.p.nid, item: sid }), null); await settle(b);
  assert.equal(await units(b.db, p.ch.id, 'gold'), 100, 'all 100 back with the character');
  assert.equal(remainsById(b, pileId), null, 'the emptied pile is gone');
  assert.deepEqual((await groundRows(b.db)).filter(r => r.id === pileId), [], 'and gone from the saved ground in the same transaction');
  assert.match(await cmd(w2, { op: 'take', from: seen.p.nid, item: sid }) || '', /gone/, 'it cannot be taken twice');
  await oneplace(b.db, 'after the take');
  w2.close(); await shut(b);   // a clean restart

  const c = await boot(a.dbUrl);
  assert.equal(remainsById(c, pileId), null); assert.equal(await units(c.db, p.ch.id, 'gold'), 100); await oneplace(c.db, 'after a clean restart');
  await shut(c); await shut(a);
});

test('death away from protected ground, crash, restart: the body keeps its items, only its owner takes them, once', async () => {
  const a = await boot(); const spot = wildSpot(a, near('Gus, provisioner')); const p = await player(a, spot);
  const w = await join(a, p.c, p.ch.id); await w.wait(m => m.type === 'inv');
  const held0 = (await a.db.query('select id::text, item_def, qty from game.items where character_id = $1', [p.ch.id])).rows;
  const actor = a.app.world.actors.get(p.ch.id)!;
  actor.gh = { s: 0, end: 'veteran' };   // full loot: a Greenhand keeps its belongings (tests/server/unit/greenhand.test.ts)
  (a.app.world as any).die(actor, 'a test'); await settle(a);
  assert.equal(actor.ghost, true);
  const bodies = (await groundRows(a.db)).filter(r => r.k === 'b' && r.o === p.ch.id);
  assert.equal(bodies.length, 1, 'the body was written with the death'); const bodyId = bodies[0].id; assert.match(bodyId, /^corpse:\d+$/);
  const onBody = bodies[0].it.map((i: any) => [i[0], i[1], i[2]]).sort();
  assert.ok(onBody.length >= 2 && onBody.some((i: any) => i[1] === 'gold'), 'the belongings lie on the body: ' + JSON.stringify(onBody));
  const kept = (await a.db.query('select id::text from game.items where character_id = $1', [p.ch.id])).rows.map((r: any) => r.id);
  const ids0 = new Set(held0.map((r: any) => r.id)), bodyIds = onBody.map((i: any) => i[0]);
  for (const id of ids0) assert.ok(kept.includes(id) !== bodyIds.includes(id), 'every item is on the body or still with the character, not both: ' + id);
  for (const id of bodyIds) assert.ok(ids0.has(id), 'the body holds only what the character had');
  const after0 = kept.length + onBody.length;   // the death adds what the rules give a ghost (a death garment)
  await oneplace(a.db, 'after the death');
  crash(a); w.close();

  const b = await boot(a.dbUrl);
  const body = remainsById(b, bodyId); assert.ok(body, 'the body is back');
  assert.equal(body!.owner, p.ch.id);
  assert.deepEqual(body!.cont.items.map((i: any) => [i.sid, i.id, i.qty]).sort(), onBody, 'with the same items, ids and quantities');
  assert.ok(body!.expires - b.app.world.now >= 299, 'a body gets at least 5 minutes after a restart');

  // someone else cannot take from it
  const q = await player(b, spot); const wq = await join(b, q.c, q.ch.id);
  const qs = await wq.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains' && m.p.owner === p.ch.id, 5000);
  assert.match(await cmd(wq, { op: 'takeall', from: qs.p.nid }) || '', /only they can take/); wq.close();

  // its owner can, once (resurrected by hand here: the ghost rules are not what this test is about)
  const w2 = await join(b, p.c, p.ch.id);
  const seen = await w2.wait(m => m.type === 'actor.enter' && m.p.kind === 'remains' && m.p.owner === p.ch.id, 5000);
  const me = b.app.world.actors.get(p.ch.id)!; me.ghost = false; me.ctx = Object.assign({}, me.ctx, { ghost: false }); me.hp = 50;
  assert.equal(await cmd(w2, { op: 'takeall', from: seen.p.nid }), null); await settle(b);
  assert.match(await cmd(w2, { op: 'takeall', from: seen.p.nid }) || '', /Nothing left|gone/, 'it cannot be taken twice');
  const held = (await b.db.query('select id::text, item_def, qty from game.items where character_id = $1', [p.ch.id])).rows;
  for (const [sid, def, qty] of onBody) assert.ok(held.some((r: any) => r.id === sid && r.item_def === def && r.qty === qty) || def === 'gold', 'back with its owner: ' + sid + ' ' + def);
  assert.equal(await units(b.db, p.ch.id, 'gold'), 100, 'the purse, whole');
  assert.equal(held.length, after0, 'nothing lost, nothing duplicated');
  assert.deepEqual((await groundRows(b.db)).filter(r => r.id === bodyId).flatMap(r => r.it), [], 'the saved body is empty');
  await oneplace(b.db, 'after the take');
  crash(b); w2.close();

  const c = await boot(a.dbUrl);
  const again = remainsById(c, bodyId); assert.ok(!again || !again.cont.items.length, 'nothing comes back to take a second time');
  assert.equal((await c.db.query('select count(*)::int as n from game.items where character_id = $1', [p.ch.id])).rows[0].n, after0);
  await oneplace(c.db, 'after a second restart');
  await shut(c); await shut(b); await shut(a);
});
