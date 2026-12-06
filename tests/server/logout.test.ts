/* D-05 — leaving the world as in the old days, over the real gateway (owner 2026-12-06, docs/server/LOGOUT.md): a character whose
   player leaves, signs out or loses the connection stays in the world for the linger time unless it rests safely (an inn out of
   combat, its own secure camp); meanwhile another character of the account cannot come in, and the same one resumes. The linger
   is shortened to 15 s here (production: 300 s); the other suites turn the rule off (helpers.ts). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../shared/collision');
import { startServer, signUp, creation, WsClient, sleep, type Client, type TestServer } from './helpers';
import { loadTerrain } from '../../server/src/world/terrain';
import { loadResources } from '../../server/src/world/gather';

const LINGER = 15;
let srv: TestServer;
before(async () => { srv = await startServer({ LOGOUT_LINGER_SECONDS: String(LINGER) }); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const ROOT = path.join(__dirname, '..', '..');
const T = loadTerrain(ROOT), RES = loadResources(ROOT, T.hash);
function innSpot() {
  const r = RES.inns.find(i => i[4] === 'ab_gull')!;
  for (let y = r[1] + .5; y < r[3]; y += .5) for (let x = r[0] + .5; x < r[2]; x += .5) if (COL.canStand(T.world, x, y)) return { x, y };
  throw new Error('nowhere to stand in the inn');
}
async function player(tag: string, greenhand = false) {
  const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character;
  if (!greenhand) await srv.db.query("update game.accounts set greenhand_end = 'veteran' where id = (select account_id from game.characters where id = $1)", [ch.id]);   // a new account is a Greenhand, who leaves at once (below); these cases are the linger rule's
  return Object.assign(u, { ch });
}
async function join(c: Client, id: string) { const { w } = await WsClient.open(srv, c); w!.send('hello', { characterId: id }); const m = await w!.wait(x => x.type === 'welcome' || (x.type === 'error' && x.id)); return { w: w!, m }; }
const placeAt = (id: string, p: { x: number; y: number }) => srv.db.query('update game.characters set position = $2 where id = $1', [id, JSON.stringify({ map: 'anniabreen', town: 'abeerdoom', x: p.x, y: p.y })]);
const left = (o: WsClient, id: string) => o.msgs.some(m => m.type === 'presence.leave' && m.p.characterId === id);

test('leaving in the open: the character stays the linger time, another character of the account waits, the same one resumes', async () => {
  const a = await player('Roam'), o = await player('Look');
  const two = (await a.c.post(R, creation(uniq('Alt')))).json.character;
  const O = await join(o.c, o.ch.id); assert.equal(O.m.type, 'welcome');
  const A = await join(a.c, a.ch.id); assert.equal(A.m.type, 'welcome');
  await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  // while A plays outside an inn, another of the account's characters is refused, and A is not kicked
  const B0 = await join(a.c, two.id); assert.equal(B0.m.type, 'error'); assert.equal(B0.m.p.code, 'in_world'); assert.match(B0.m.p.message, /is in the world/); B0.w.close();
  await sleep(200); assert.equal(A.w.closed, null, 'A plays on');
  A.w.close();   // the Leave button
  await sleep(11_000);   // past the old 10 s reconnect grace
  assert.ok(!left(O.w, a.ch.id), 'still in the world after the reconnect grace');
  const B1 = await join(a.c, two.id); assert.equal(B1.m.p.code, 'in_world'); assert.match(B1.m.p.message, /is still in the world for \d+ more seconds/); B1.w.close();
  assert.ok((srv.app.gateway.stats() as any).lingered >= 1);
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id, (LINGER - 11 + 5) * 1000);
  const B2 = await join(a.c, two.id); assert.equal(B2.m.type, 'welcome', 'after the linger the other character comes in'); B2.w.close();
  O.w.close();
});

test('a reconnect while lingering resumes the same body; a sign-out in the open lingers too', async () => {
  const a = await player('Back'), o = await player('Eye');
  const O = await join(o.c, o.ch.id);
  const A = await join(a.c, a.ch.id); await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  A.w.ws.terminate(); await sleep(11_000);
  const A2 = await join(a.c, a.ch.id); assert.equal(A2.m.type, 'welcome'); assert.equal(A2.m.p.resumed, true, 'the body that lingered'); assert.equal(A2.m.p.you.nid, A.m.p.you.nid);
  assert.ok(!left(O.w, a.ch.id));
  assert.equal((await a.c.post('/api/auth/logout')).status, 200);
  assert.equal((await A2.w.wait(m => m.type === 'kicked')).p.reason, 'session_ended');
  await sleep(1500); assert.ok(!left(O.w, a.ch.id), 'signed out in the open: the body stays');
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id, (LINGER + 5) * 1000);
  O.w.close();
});

test('inside an inn, out of combat: a sign-out leaves at once and another character may come in', async () => {
  const a = await player('Inner'), o = await player('Barkeep');
  const two = (await a.c.post(R, creation(uniq('Next')))).json.character;
  const spot = innSpot(); await placeAt(a.ch.id, spot); await placeAt(o.ch.id, { x: spot.x, y: spot.y });
  const O = await join(o.c, o.ch.id);
  const A = await join(a.c, a.ch.id); assert.equal(A.m.type, 'welcome'); assert.ok(Math.abs(A.m.p.you.x - spot.x) < .01 && Math.abs(A.m.p.you.y - spot.y) < .01, 'in the inn');
  assert.equal(srv.app.world.restOf(a.ch.id), 'inn');
  // switching to another character from an inn: the first leaves at once (as before the rule)
  const B = await join(a.c, two.id); assert.equal(B.m.type, 'welcome');
  assert.equal((await A.w.wait(m => m.type === 'kicked')).p.reason, 'another_character');
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id, 3000);
  B.w.close();   // B came in at the start, in the open: it lingers
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === two.id, (LINGER + 5) * 1000);
  // and a sign-out in the inn: gone at once
  await sleep(1000); await placeAt(two.id, spot);
  const B2 = await join(a.c, two.id); assert.equal(B2.m.type, 'welcome'); assert.equal(srv.app.world.restOf(two.id), 'inn');
  assert.equal((await a.c.post('/api/auth/logout')).status, 200);
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === two.id, 3000);
  O.w.close();
});

test('a Greenhand (a new account) leaves at once from anywhere, as the classic new player did', async () => {
  const a = await player('Sprout', true), o = await player('Gaze');
  const O = await join(o.c, o.ch.id);
  const A = await join(a.c, a.ch.id); assert.equal(A.m.type, 'welcome'); assert.ok(A.m.p.you.gh > 0, 'a Greenhand');
  await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  assert.equal(srv.app.world.restOf(a.ch.id), 'greenhand');
  assert.equal((await a.c.post('/api/auth/logout')).status, 200);
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id, 3000);
  O.w.close();
});
