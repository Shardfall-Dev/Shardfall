/* MP-05-07 over the real gateway and database: a character tames a creature with pet { op: 'tame' }, the pet is written with the
   character (game.characters.pets) when it signs out, and comes back beside it, as its pet, when it enters again. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT);
let srv: TestServer;
before(async () => { srv = await startServer({}); });
after(async () => { await srv?.close(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(RT, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }

test('pet { op } is checked; a tamed creature is saved with the character and comes back as its pet', async () => {
  const first = await player('Scout'); const S = await join(first);   // the realm's creatures are there once someone is in
  assert.equal(S.welcome.p.authoritative.pets, true); assert.deepEqual(S.welcome.p.character.pets, [], 'a new character keeps no pets');
  const bad = S.w.send('pet', { op: 'tame' }); assert.equal((await S.w.wait(m => m.type === 'error' && m.id === bad)).p.code, 'bad_payload');
  const none = S.w.send('pet', { op: 'tame', nid: 987654321 }); assert.equal((await S.w.wait(m => m.type === 'combat' && m.id === none)).p.what, 'pet');
  S.w.close(); await sleep(100);
  const world = srv.app.world, pop = world.populations.get(first.ch.realmId)!;
  const c = [...pop.creatures].find(x => !x.pet && (x.type === 'hare' || x.type === 'rat' || x.type === 'deer'))!; assert.ok(c, 'a creature to tame');
  c.held = pop.now + 60;   // it holds still while the tamer arrives
  const spot = COL.nearestStand(T.world, c.s.x + 1.2, c.s.y, 2)!;
  const a = await player('Tamer');
  await srv.db.query(`update game.characters set position = $2, skills = jsonb_set(skills, '{animaltaming}', '{"v": 1000, "lock": "up"}'::jsonb) where id = $1`,
    [a.ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: spot.x, y: spot.y })]);
  const A = await join(a); await A.w.wait(m => m.type === 'actor.enter' && m.p.nid === c.nid, 5000);
  A.w.send('pet', { op: 'tame', nid: c.nid });
  const tamed = await A.w.wait(m => m.type === 'combat' && m.p.k === 'pet' && (m.p.ph === 'tamed' || m.p.ph === 'failed' || m.p.ph === 'stop'), 8000);
  assert.equal(tamed.p.ph, 'tamed', JSON.stringify(tamed.p));
  const again = await A.w.wait(m => m.type === 'actor.enter' && m.p.nid === c.nid && m.p.owner === a.ch.id, 3000); assert.equal(again.p.order, 'follow');
  await a.c.post('/api/auth/logout'); await A.w.waitClose(); await sleep(400);
  const rows = (await srv.db.query('select pets from game.characters where id = $1', [a.ch.id])).rows[0].pets;
  assert.equal(rows.length, 1); assert.equal(rows[0].type, c.type); assert.equal(rows[0].id, c.id); assert.equal(rows[0].order, 'follow');
  assert.ok(!pop.creatures.has(c), 'out of the world with its owner');
  assert.equal((await a.c.post('/api/auth/login', { email: a.email, password: a.password })).status, 200);
  const B = await join(a); assert.equal(B.welcome.p.character.pets.length, 1);
  const back = await B.w.wait(m => m.type === 'actor.enter' && m.p.owner === a.ch.id, 3000);
  assert.equal(back.p.type, c.type); assert.ok(Math.hypot(back.p.x - B.welcome.p.you.x, back.p.y - B.welcome.p.you.y) < 3, 'beside its owner');
  const st = B.w.send('pet', { op: 'stay', nid: back.p.nid }); await sleep(200); assert.equal(B.w.msgs.some(m => m.type === 'combat' && m.id === st), false, 'accepted');
  B.w.close();
});
