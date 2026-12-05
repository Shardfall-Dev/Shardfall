/* MP-05-10 over the real gateway and database: a quest accepted at its giver is saved with the character (game.characters.quests)
   in the same write as the practice iron it handed over; the claim is confirmed after commit with the reward and the quest done in
   one write; the welcome carries the quests; a second claim pays nothing. */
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

test('counter quest: accepted and claimed at the giver, saved with the items, paid once, back in the welcome', async () => {
  const world = srv.app.world, post = [...world.keepers.values()].find(k => k.post.name.startsWith('Tobias Ironhand'));
  const a = await player('Smith');
  const k = post || (await (async () => { const S = await join(a); S.w.close(); await sleep(100); return [...world.keepers.values()].find(x => x.post.name.startsWith('Tobias Ironhand'))!; })());
  const spot = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 4)!;
  await srv.db.query(`update game.characters set position = $2, skills = jsonb_set(skills, '{blacksmithy}', '{"v": 300, "lock": "up"}'::jsonb) where id = $1`,
    [a.ch.id, JSON.stringify({ map: 'anniabreen', town: 'abeerdoom', x: spot.x, y: spot.y })]);
  const A = await join(a); assert.deepEqual(A.welcome.p.character.quests, {}, 'a new character has no quests');
  const op = A.w.send('counter', { op: 'open', at: k.nid }); const view = await A.w.wait(m => m.type === 'counter' && m.p.nid === k.nid);
  assert.deepEqual(view.p.quests, {}, 'Tobias\'s counter carries the quests'); void op;
  const bad = A.w.send('counter', { op: 'quest', at: k.nid, quest: 'ED1' }); assert.equal((await A.w.wait(m => m.type === 'error' && m.id === bad)).p.code, 'bad_payload');
  const wrong = A.w.send('counter', { op: 'quest', at: k.nid, quest: 'BW1', act: 'accept' });
  assert.match((await A.w.wait(m => m.type === 'combat' && m.id === wrong && m.p.k === 'refused')).p.reason, /no such work/);
  const acc = A.w.send('counter', { op: 'quest', at: k.nid, quest: 'ED1', act: 'accept' });
  const told = await A.w.wait(m => m.type === 'combat' && m.p.k === 'quest' && m.p.ph === 'accepted'); assert.equal(told.p.quests.ED1.s, 'active');
  await A.w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.id === acc, 5000);
  const row = (await srv.db.query('select quests from game.characters where id = $1', [a.ch.id])).rows[0].quests; assert.equal(row.ED1.s, 'active', 'saved with the iron it gave');
  const bars = (await srv.db.query(`select coalesce(sum(qty), 0)::int as n from game.items where character_id = $1 and item_def = 'ironbar'`, [a.ch.id])).rows[0].n; assert.ok(bars >= 3);
  /* the dagger forged at Tobias's anvil: put straight into the live character (the crafting itself is tested in craft.test.ts) */
  const act = world.actors.get(a.ch.id)!; const SF = (world as any).SF;
  const dagger = SF.newItem('dagger', 1, { cond: 100 }); dagger.mat = 'iron'; SF.addItem(act.ch.pack, dagger); world.inventoryChanged(act, true);
  (world as any).questHappened(act, { type: 'make', out: 'dagger', mat: 'iron', qty: 1, anvil: true, sid: dagger.sid }, true);
  await A.w.wait(m => m.type === 'combat' && m.p.k === 'quest' && m.p.ph === 'step' && m.p.ready === true);
  const cl = A.w.send('counter', { op: 'quest', at: k.nid, quest: 'ED1', act: 'claim' });
  await A.w.wait(m => m.type === 'combat' && m.p.k === 'quest' && m.p.ph === 'done');
  await A.w.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.id === cl, 5000);
  const after = (await srv.db.query('select quests from game.characters where id = $1', [a.ch.id])).rows[0].quests; assert.equal(after.ED1.s, 'done');
  assert.equal((await srv.db.query('select count(*)::int as n from game.items where id = $1', [dagger.sid])).rows[0].n, 0, 'the dagger was handed over');
  const j = (await srv.db.query(`select gold, category from game.econ_journal where actor = $1 and op = 'counter.quest' order by seq`, [a.ch.id])).rows;
  assert.deepEqual(j.map(r => [Number(r.gold), r.category]), [[0, null], [20, 'quest']], 'the accept moves no gold; the purse is a quest source');
  const again = A.w.send('counter', { op: 'quest', at: k.nid, quest: 'ED1', act: 'claim' });
  assert.match((await A.w.wait(m => m.type === 'combat' && m.id === again && m.p.k === 'refused')).p.reason, /done and paid/);
  A.w.close(); await sleep(300);
  const B = await join(a); assert.equal(B.welcome.p.character.quests.ED1.s, 'done', 'back in the welcome'); B.w.close();
});
