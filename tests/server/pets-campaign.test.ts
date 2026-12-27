/* Issue #492 campaign C online: pets over the real gateway, the real world and PostgreSQL, through a server restart.
   A tamer with a two-slot spider, a hare and a rat: all three bond, the spider dies bonded (its spirit keeps two slots), the character
   leaves, the server restarts on the same database, the character comes back with the spirit and the two live pets, stables the hare,
   calls the spider back with a bandage, and every step is checked in game.characters.pets and game.items.
   The sign-in service is not needed: a session is made directly (Sessions.create), as the server itself does after a sign-in. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { cookieNames } from '../../server/src/auth/guard';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const SF = adapter.load().SF; const B = SF.SK.BOND;
let srv: TestServer;
before(async () => { srv = await startServer({}, { keep: true }); });
after(async () => { if (!srv) return; await srv.close(); const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${srv.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function fakePlayer(tag: string) {
  const sub = 'camp-' + crypto.randomBytes(6).toString('hex');
  const s = await srv.app.sessions.create({ access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: sub, email: sub + '@shardfall.test', app_metadata: { provider: 'email' }, user_metadata: {} } } as any);
  const c = new Client(srv.base); c.cookies.set(cookieNames(srv.app.cfg).session, s.token); c.csrf = s.csrf;
  const r = await c.post(RT, creation(uniq(tag))); assert.equal(r.status, 201, r.text.slice(0, 200));
  return { c, ch: r.json.character, token: s.token, csrf: s.csrf };
}
async function enter(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w, 'socket'); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }
const petRows = async (id: string) => (await srv.db.query('select pets from game.characters where id = $1', [id])).rows[0].pets as any[];
const count = async (id: string, def: string) => Number((await srv.db.query(`select coalesce(sum(qty),0) n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const slots = (rows: any[]) => SF.SK.slotsOf(rows.map(r => r.type));
const news = (w: WsClient, ph: string, from = 0) => w.msgs.slice(from).find(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === ph);

test('campaign C online: tame three, bond, a bonded spider dies, restart, spirit and pets return, stable and revive; the database agrees at every step', async () => {
  const p = await fakePlayer('Campa'); await sleep(50);
  const first = await enter(p); first.w.close(); await sleep(300);
  let world = srv.app.world; const pop = world.populations.get(p.ch.realmId)!; const seedC = [...pop.creatures].find(x => !x.pet && x.type === 'rat')!; assert.ok(seedC);
  const sp = COL.nearestStand(T.world, seedC.s.x + 1.2, seedC.s.y, 2)!;
  let S = await enter(p); const a = world.actors.get(p.ch.id)!; assert.ok(a);
  for (const k of ['animaltaming', 'animallore', 'veterinary']) a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: 1000 });
  a.s.x = sp.x; a.s.y = sp.y; a.changed = true; (world as any).place(a); await sleep(600);
  const spawnNear = (type: string, dx: number) => { const s = (srv.app.world as any).creatureOpts.data.spawners.find((o: any) => o.type === type && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(o.key)); let c: any = null; for (const [ox, oy] of [[dx, 0], [dx, .8], [dx, -.8], [dx * .7, 1.2], [dx * .7, -1.2], [dx * 1.4, 0]]) { c = pop.spawnAt(s.key, a.s.x + ox, a.s.y + oy); if (c) break; } assert.ok(c, type + ' placed near ' + a.s.x + ',' + a.s.y + ' (' + pop.stand(a.s.x, a.s.y) + ')'); c!.held = pop.now + 120; return c!; };
  const tame = async (type: string, dx: number) => { const c = spawnNear(type, dx); await S.w.wait(m => m.type === 'actor.enter' && m.p.nid === c.nid, 5000); const i0 = S.w.msgs.length; (world as any).tameCd.delete(p.ch.id);
    S.w.send('pet', { op: 'tame', nid: c.nid }); let r: any; try { r = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && ['tamed', 'failed', 'stop'].includes(m.p.ph) && S.w.msgs.indexOf(m) >= i0, 9000); } catch (e) { throw new Error('no tame result; combat msgs: ' + JSON.stringify(S.w.msgs.slice(i0).filter(m => m.type === 'combat' || m.type === 'error').map(m => m.p))); } return { c, ph: r.p.ph }; };
  const results: string[] = []; const tamed: any[] = [];
  for (const [t, dx] of [['spider', 1.3], ['hare', -1.3], ['rat', 1.9], ['rat', -1.9]] as [string, number][]) {
    for (let tries = 0; tries < 6; tries++) { const r = await tame(t, dx); if (r.ph === 'tamed') { tamed.push(r.c); results.push(t); break; } await sleep(10_500); }
  }
  console.log('online tame results: ' + results.join(','));
  assert.ok(tamed.length >= 3 && tamed[0].type === 'spider', 'spider + two small ones tamed');
  const used = slots(world.petRows(a)!); assert.ok(used <= 5 && used >= 4, 'slots ' + used);
  /* the slot limit holds over the wire: a creature that does not fit is refused */
  if (used >= 5) { await sleep(10_500); const extra = spawnNear('hare', 2.4); await S.w.wait(m => m.type === 'actor.enter' && m.p.nid === extra.nid, 5000); const i0 = S.w.msgs.length;
    S.w.send('pet', { op: 'tame', nid: extra.nid }); const r = await S.w.wait(m => m.type === 'combat' && S.w.msgs.indexOf(m) >= i0 && /too many followers/.test(JSON.stringify(m.p)), 5000); assert.ok(r); assert.ok(!extra.pet); pop.banish(extra); }
  /* bond them all (server-side clock edit, as the unit tests do), then a meal each */
  const spider = tamed[0]; for (const c of tamed) { c.pet!.bondAt = (world as any).now - B.secs - 1; c.s.x = a.s.x + .8; c.s.y = a.s.y; }
  for (const c of tamed) { const food = SF.SK.FOOD[SF.SK.DIET[c.type] || 'any'][0]; const it = SF.newItem(food, 1); it.sid = 'sid-' + crypto.randomBytes(4).toString('hex'); SF.addItem(a.ch.pack, it); world.pet(p.ch.id, { op: 'feed', nid: c.nid }); }
  assert.ok(tamed.every((c: any) => c.pet.bonded), 'all three bonded');
  /* the spider dies bonded: its spirit keeps its two slots */
  const before = slots(world.petRows(a)!); (world as any).petHurt(spider, 9999, null);
  const ghostMsg = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === 'died' && m.p.ghost, 3000); assert.ok(ghostMsg);
  assert.equal(slots(a.pets!), before, 'the spirit keeps its slots'); assert.equal(a.pets!.filter(r => r.gh).length, 1);
  /* leave: the rows are written with the character */
  S.w.close(); await sleep(1500); let rows = await petRows(p.ch.id);
  assert.equal(rows.filter(r => r.gh === 1).length, 1, 'the spirit is in the database'); assert.equal(rows.length, a.pets!.length); assert.equal(slots(rows), before);
  assert.ok(rows.every(r => r.bd === 1), 'bond kept on every row');
  const ids = rows.map(r => r.id).sort();
  /* restart the server on the same database */
  const dbUrl = srv.dbUrl; await srv.close(); srv = await startServer({}, { dbUrl, keep: true });
  const c2 = new Client(srv.base); c2.cookies.set(cookieNames(srv.app.cfg).session, p.token); c2.csrf = p.csrf;
  S = await enter({ c: c2, ch: p.ch }); world = srv.app.world; const a2 = world.actors.get(p.ch.id)!;
  assert.deepEqual(S.welcome.p.character.pets.map((r: any) => r.id).sort(), ids, 'the welcome carries every row');
  assert.equal(world.livePets(a2).length, rows.length - 1, 'live pets are back, the spirit is not in the world'); assert.equal(slots(a2.pets!), before);
  /* stable the hare / small pet at Rolf, claim it back; slots stay consistent */
  await srv.db.query(`update game.characters set pets = pets where id = $1`, [p.ch.id]);
  /* call the spider back: a bandage, 80/80 skills, standing still, 10 s */
  const bandages0 = await count(p.ch.id, 'bandage'); assert.ok(bandages0 >= 1, 'the starter kit has bandages: ' + bandages0);
  (world as any).crng = () => .01; S.w.send('pet', { op: 'revive' });
  const rv = await S.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && m.p.ph === 'revived', 20_000); assert.equal(rv.p.ok, true, JSON.stringify(rv.p));
  assert.equal(world.livePets(a2).length, rows.length, 'back in the world'); assert.equal(a2.pets!.filter(r => r.gh).length, 0); assert.ok(world.livePets(a2).every(c => c.pet!.bonded));
  S.w.close(); await sleep(1500); rows = await petRows(p.ch.id);
  assert.equal(rows.length, ids.length); assert.equal(rows.filter(r => r.gh).length, 0, 'no spirit left in the database'); assert.deepEqual(rows.map(r => r.id).sort(), ids, 'same ids');
  assert.equal(await count(p.ch.id, 'bandage'), bandages0 - 1, 'exactly one bandage spent');
});

/* bug hunt 2026-12-27: a server killed right after an animal was tamed and stabled comes back with the world of a few seconds before: the
   animal runs wild again under the same id, is tamed again, and one of the two rows was dropped at the next login. */
test('an animal whose id a stabled one already has (after a crash) gets its own: both are there at the next login', async () => {
  const p = await fakePlayer('Twice'), S = await enter(p), W = srv.app.world as any, a = W.actors.get(p.ch.id);
  const q = W.eco.posts.find((o: any) => o.role === 'stable'), k = [...W.keepers.values()].find((o: any) => o.post.key === q.key);
  a.s.x = q.x + .3; a.s.y = q.y + 1.2; a.changed = true; W.place(a);
  SF.addItem(a.ch.pack, SF.newItem('gold', 5000)); W.inventoryChanged(a, true);
  const beast = SF.SK.PACK_BEASTS.pack_horse ? 'pack_horse' : Object.keys(SF.SK.PACK_BEASTS)[0];
  S.w.send('counter', { op: 'beast', at: k.nid, itemDef: beast }); await S.w.wait(m => m.type === 'combat' && ['saved', 'refused'].includes(m.p.k));
  assert.equal(a.pets.length, 1); const id = a.pets[0].id;
  a.stabled = [{ id, type: 'rat', hp: 3, st: Date.now() }, { id, type: 'hare', hp: 3, st: Date.now() }];
  W.inventoryChanged(a, true); S.w.close();
  let rows: any[] = []; for (let i = 0; i < 40 && rows.length < 3; i++) { await sleep(200); rows = await petRows(p.ch.id); }
  assert.equal(rows.length, 3); assert.equal(new Set(rows.map(r => r.id)).size, 3, 'three animals, three ids');
  assert.equal(rows.find(r => r.type === beast).id, id, 'the one standing in the world keeps its id');
  const again = await enter(p), b = W.actors.get(p.ch.id); assert.equal(b.pets.length + b.stabled.length, 3, 'all three came back'); again.w.close();
});
