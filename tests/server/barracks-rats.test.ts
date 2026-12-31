/* A Blade for the Watch (BW1), the 60-minute journeys of 2026-12-29: Hale says the rats of the barracks yard "come at you first". Offline they do;
   online they stood idle, because the yard is guarded ground and a creature there looked at nobody. They go for the character they rose for,
   and for nobody else on guarded ground. The test stands the characters in the yard; the rats do the rest. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import { startServer, creation, Client, WsClient, sleep, type TestServer } from './helpers';
import { loadTerrain } from '../../server/src/world/terrain';
import COL = require('../../shared/collision');

const T = loadTerrain(path.join(__dirname, '..', '..')), REALM = 'anniabreen', RT = '/api/realms/' + REALM + '/characters';
let srv: TestServer; after(async () => { await srv?.close(); });
async function player(tag: string, quests: object) {
  const s = await srv.app.sessions.create({ user: { id: 'br-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(tag + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text); const id = made.json.character.id;
  await srv.db.query('update game.characters set quests = $2 where id = $1', [id, JSON.stringify({ RM1: { s: 'done', p: [1] }, RM2: { s: 'done', p: [1] }, ...quests })]);
  const { w } = await WsClient.open(srv, c); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 10_000); return { id, w: w! };
}
test('barracks rats go for the recruit they rose for, on guarded ground, and for nobody else', { timeout: 90_000 }, async () => {
  srv = await startServer(); const W: any = srv.app.world, pop = W.populations.get(REALM), spot = W.quests.D.practice.find((p: any) => p.key === 'yard');
  assert.ok(pop.prot(spot.x, spot.y), 'the yard is guarded ground');
  const other = await player('By', {}), me = await player('Rec', { BW1: { s: 'active', p: [1, 0] } });
  const put = (id: string, x: number, y: number) => { const q = COL.nearestStand(T.world, x, y, 6)!, a = W.actors.get(id); a.s.x = q.x; a.s.y = q.y; a.hp = 60; W.place(a); };
  const rats = () => [...pop.creatures].filter((c: any) => c.practice?.key === 'yard' && c.practice.owner === me.id && !c.dead) as any[];
  const a = W.actors.get(me.id), b = W.actors.get(other.id), end = Date.now() + 15_000; let came = false;
  while (!came && Date.now() < end) {
    put(me.id, spot.x + 3, spot.y); const r = rats()[0];
    if (r) { a.s.x = r.s.x + 1.6; a.s.y = r.s.y; b.s.x = r.s.x - 1.2; b.s.y = r.s.y; W.place(a); W.place(b); }   // by day rats sleep and see 1.8 m: the recruit stands just out of a sword's reach, where the fight stalled, a bystander nearer still
    for (const c of rats()) { assert.notEqual(c.target, b.nid, 'a bystander is left be'); if (c.target === a.nid) came = true; } await sleep(50);
  }
  assert.ok(rats().length, 'the rats rose'); assert.ok(came, 'and one goes for the recruit');
});
