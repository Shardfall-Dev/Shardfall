/* The melee journey of 2026-12-29: a creature you had armed on ran out of sight and lived. The server kept the swing on it for ever; the target
   card called the next creature you chose "Attacking", and it was never struck (more than five minutes beside a dock rat). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import { startServer, creation, Client, WsClient, sleep, type TestServer } from './helpers';
import { loadTerrain } from '../../server/src/world/terrain';
import COL = require('../../shared/collision');

const T = loadTerrain(path.join(__dirname, '..', '..')), REALM = 'anniabreen', RT = '/api/realms/' + REALM + '/characters';
let srv: TestServer; after(async () => { await srv?.close(); });
test('an armed swing lets go of a creature that left your sight, and says so', { timeout: 90_000 }, async () => {
  srv = await startServer(); const W: any = srv.app.world, pop = W.populations.get(REALM);
  const s = await srv.app.sessions.create({ user: { id: 'ga-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation('Gone' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text); const id = made.json.character.id;
  const { w } = await WsClient.open(srv, c); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 10_000);
  const a = W.actors.get(id), rat = [...pop.creatures].find((m: any) => m.type === 'rat' && !m.dead && !pop.prot(m.s.x, m.s.y) && COL.nearestStand(T.world, m.s.x + 5, m.s.y, 2)) as any; assert.ok(rat, 'a rat in the wild');
  const beside = (dx: number) => { const q = COL.nearestStand(T.world, rat.s.x + dx, rat.s.y, 4)!; a.s.x = q.x; a.s.y = q.y; a.hp = 60; W.place(a); };
  beside(20); assert.equal(W.target(id, rat.nid), null); await sleep(400); assert.equal(a.armed, rat.nid, 'still in sight: the swing stays on it');
  a.s.x += a.s.x > 400 ? -80 : 80; W.place(a);
  const m = await w!.wait(m => m.type === 'combat' && m.p?.what === 'attack', 5_000); assert.equal(m.p.reason, 'Your target got away.');
  assert.equal(a.armed, 0, 'and lets go once it is out of sight');
});
