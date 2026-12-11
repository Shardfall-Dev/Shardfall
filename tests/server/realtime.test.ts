/* The realtime gateway: authenticated upgrade, ownership, two accounts seeing each other, takeover, reconnect, limits. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import P = require('../../shared/protocol');

let srv: TestServer;
before(async () => { srv = await startServer(); });
after(async () => { await srv?.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w, 'upgrade accepted'); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }

test('upgrade needs a session and an allowed Origin', async () => {
  assert.equal((await WsClient.open(srv, null)).status, 401);
  const a = await player('Gate');
  assert.equal((await WsClient.open(srv, a.c, 'https://evil.example')).status, 403);
  assert.equal((await WsClient.open(srv, a.c, null)).status, 403);
  const { w } = await WsClient.open(srv, a.c); assert.ok(w); w!.close();
});

test('two separate accounts connect at once and see each other’s presence', async () => {
  const a = await player('Alder'), b = await player('Briar');
  const A = await join(a);
  assert.equal(A.welcome.p.serverAuthoritative, false); assert.equal(A.welcome.p.authoritative.movement, true); assert.equal(A.welcome.p.tickMs, 50); assert.equal(A.welcome.p.character.id, a.ch.id);
  assert.ok(A.welcome.p.character.items.length > 0, 'the snapshot carries the server-owned items');
  const B = await join(b);
  assert.ok(B.welcome.p.presence.some((x: any) => x.characterId === a.ch.id && x.name === a.ch.name), 'B sees A on arrival');
  const j = await A.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === b.ch.id); assert.equal(j.p.character.name, b.ch.name);
  assert.equal(JSON.stringify(B.welcome.p.presence).includes('account'), false, 'presence carries no account ids');
  // sequence numbers increase per connection
  const seqs = A.w.msgs.map(m => m.seq); assert.deepEqual(seqs, [...seqs].sort((x, y) => x - y));
  B.w.send('ping', { t: 1 }); const pong = await B.w.wait(m => m.type === 'pong'); assert.ok(pong.p.tick >= 0);
  B.w.send('resync'); const snap = await B.w.wait(m => m.type === 'snapshot'); assert.equal(snap.p.character.id, b.ch.id);
  // B logs out: A sees the leave at once (no reconnect grace for a sign-out)
  assert.equal((await b.c.post('/api/auth/logout')).status, 200);
  const k = await B.w.wait(m => m.type === 'kicked'); assert.equal(k.p.reason, 'session_ended'); assert.equal((await B.w.waitClose()).code, P.CLOSE.SESSION_ENDED);
  await A.w.wait(m => m.type === 'presence.leave' && m.p.characterId === b.ch.id);
  A.w.close();
});

test('a character of another account cannot be played (closes 4003)', async () => {
  const a = await player('Own'), b = await player('Thief');
  const { w } = await WsClient.open(srv, b.c); w!.send('hello', { characterId: a.ch.id });
  const e = await w!.wait(m => m.type === 'error'); assert.equal(e.p.code, 'not_found'); assert.equal((await w!.waitClose()).code, P.CLOSE.FORBIDDEN);
});

test('client-authoritative messages are refused and change nothing', async () => {
  const a = await player('Cheat'); const { w } = await join(a);
  for (const type of ['teleport', 'position', 'attack', 'gold', 'inventory', 'skill', 'stat', 'damage']) { const id = w.send(type, { gold: 1e9, x: 5, y: 5 }); const e = await w.wait(m => m.type === 'error' && m.id === id); assert.equal(e.p.code, 'not_authoritative'); }
  w.send('', {}, '{"v":' + P.PROTOCOL_VERSION + ',"type":"hello","p":{"characterId":"' + a.ch.id + '","gold":5}}'); await w.wait(m => m.type === 'error' && m.p.code === 'bad_payload');
  const id2 = w.send('hello', { characterId: a.ch.id }); assert.equal((await w.wait(m => m.id === id2)).p.code, 'already_joined');
  const fresh = (await a.c.get('/api/characters/' + a.ch.id)).json.character; assert.deepEqual(fresh.items, a.ch.items); assert.deepEqual(fresh.stats, a.ch.stats);
  assert.equal(w.closed, null, 'refusals alone do not drop the player');
  w.close();
});

test('overhead chat: sanitised, rate limited, delivered only to characters within range', async () => {
  const a = await player('Say'), b = await player('Near'), c = await player('Far'), d = await player('Lobby');
  const A = await join(a), B = await join(b), C = await join(c), D = await join(d);
  const place = (id: string, x: number, y: number) => { const act = srv.app.world.actors.get(id); assert.ok(act, 'the character is in the shared world'); act!.s.x = x; act!.s.y = y; };
  place(a.ch.id, 100, 100); place(b.ch.id, 105, 104); place(c.ch.id, 140, 100); place(d.ch.id, 100, 130);
  A.w.send('say', { t: '  Hail\u202e  friends\n' });
  const heard = await B.w.wait(m => m.type === 'say' && m.p.t === 'Hail friends'); assert.equal(heard.p.characterId, a.ch.id); assert.equal(heard.p.name, a.ch.name); assert.ok(heard.p.ms >= 3000);
  await A.w.wait(m => m.type === 'say' && m.p.t === 'Hail friends');
  await sleep(150); assert.equal(C.w.msgs.some(m => m.type === 'say'), false, 'out of range hears nothing'); assert.equal(D.w.msgs.some(m => m.type === 'say'), false, '30 tiles away hears nothing');
  const id = A.w.send('say', { t: '   ' }); assert.equal((await A.w.wait(m => m.type === 'error' && m.id === id)).p.code, 'bad_payload');
  const id2 = A.w.send('say', { t: 'Hail friends' }); assert.equal((await A.w.wait(m => m.type === 'error' && m.id === id2)).p.code, 'repeated');
  const ids = ['one', 'two', 'three', 'four'].map(t => A.w.send('say', { t })); await sleep(300);
  const limited = A.w.msgs.filter(m => m.type === 'error' && ids.includes(m.id) && m.p.code === 'rate_limited'); assert.ok(limited.length >= 1, 'a burst is limited');
  for (const x of [A, B, C, D]) x.w.close();
});

/* MP-08a: an ignore list kept with the character; the server stops sending the ignored speaker's lines to its owner only */
test('ignore: the ignored speaker is not heard by the one ignoring, others still hear; the list is saved and comes back', async () => {
  const a = await player('Deaf'), b = await player('Loud'), c = await player('Ear');
  const A = await join(a), B = await join(b), C = await join(c);
  const place = (id: string, x: number, y: number) => { srv.app.world.actors.get(id)!.s.x = x; srv.app.world.actors.get(id)!.s.y = y; };
  place(a.ch.id, 100, 100); place(b.ch.id, 103, 100); place(c.ch.id, 100, 103);
  assert.deepEqual(A.welcome.p.character.ignores, [], 'nobody ignored at first');
  const i1 = A.w.send('ignore', { op: 'add', id: b.ch.id });
  const got = await A.w.wait(m => m.type === 'combat' && m.p.k === 'ignore' && m.id === i1); assert.deepEqual(got.p.list, [{ id: b.ch.id, name: b.ch.name }]);
  B.w.send('say', { t: 'Can you hear me' });
  await C.w.wait(m => m.type === 'say' && m.p.t === 'Can you hear me'); await B.w.wait(m => m.type === 'say' && m.p.t === 'Can you hear me');
  await sleep(200); assert.equal(A.w.msgs.some(m => m.type === 'say' && m.p.characterId === b.ch.id), false, 'the ignorer hears nothing');
  assert.equal(B.w.msgs.some(m => m.type === 'combat' && m.p.k === 'ignore'), false, 'the ignored one is not told');
  A.w.send('say', { t: 'Still talking' }); await B.w.wait(m => m.type === 'say' && m.p.t === 'Still talking');   // one way only
  for (const p of [{ op: 'add', id: a.ch.id }, { op: 'add', id: crypto.randomUUID() }, { op: 'remove', id: c.ch.id }]) {
    const r = A.w.send('ignore', p); assert.equal((await A.w.wait(m => m.type === 'combat' && m.p.k === 'refused' && m.id === r)).p.what, 'ignore', JSON.stringify(p));
  }
  await a.c.post('/api/auth/logout'); await A.w.waitClose(); await sleep(300);
  assert.deepEqual((await srv.db.query('select ignores from game.characters where id = $1', [a.ch.id])).rows[0].ignores, [{ id: b.ch.id, name: b.ch.name }], 'saved on sign-out');
  assert.equal((await a.c.post('/api/auth/login', { email: a.email, password: a.password })).status, 200);
  const A2 = await join(a); assert.deepEqual(A2.welcome.p.character.ignores, [{ id: b.ch.id, name: b.ch.name }]);
  place(a.ch.id, 100, 100);
  const i2 = A2.w.send('ignore', { op: 'remove', id: b.ch.id }); assert.deepEqual((await A2.w.wait(m => m.type === 'combat' && m.p.k === 'ignore' && m.id === i2)).p.list, []);
  B.w.send('say', { t: 'And now' }); await A2.w.wait(m => m.type === 'say' && m.p.t === 'And now');
  for (const x of [A2, B, C]) x.w.close();
});

test('party: an invitation over the socket, accepted; both hear the party and each other\'s health; leaving ends it', async () => {
  const a = await player('Lead'), b = await player('Follow');
  const A = await join(a), B = await join(b);
  const place = (id: string, x: number, y: number) => { srv.app.world.actors.get(id)!.s.x = x; srv.app.world.actors.get(id)!.s.y = y; };
  place(a.ch.id, 100, 100); place(b.ch.id, 102, 100);
  assert.equal(A.welcome.p.authoritative.party, true);
  await sleep(300);   // both in each other's view
  const bn = srv.app.world.actors.get(b.ch.id)!.nid, an = srv.app.world.actors.get(a.ch.id)!.nid;
  A.w.send('party', { op: 'invite', nid: bn });
  const inv = await B.w.wait(m => m.type === 'combat' && m.p.k === 'pinvite'); assert.equal(inv.p.from, an);
  B.w.send('party', { op: 'accept' });
  for (const X of [A, B]) { const v = await X.w.wait(m => m.type === 'combat' && m.p.k === 'party' && m.p.members.length === 2); assert.equal(v.p.leader, a.ch.id); }
  const st = await A.w.wait(m => m.type === 'combat' && m.p.k === 'pstat' && m.p.m.length === 1, 5000); assert.equal(st.p.m[0][0], bn);
  const r = B.w.send('party', { op: 'invite', nid: an }); assert.equal((await B.w.wait(m => m.type === 'combat' && m.p.k === 'refused' && m.id === r)).p.what, 'party');
  B.w.send('party', { op: 'leave' });
  await A.w.wait(m => m.type === 'combat' && m.p.k === 'party' && m.p.members.length === 0 && /disbanded/.test(m.p.msg || ''));
  for (const x of [A, B]) x.w.close();
});

test('protocol mismatch, binary frames, oversize frames and floods are handled', async () => {
  const a = await player('Noisy');
  const { w } = await WsClient.open(srv, a.c); w!.send('', {}, JSON.stringify({ v: 99, type: 'ping', p: {} }));
  assert.equal((await w!.waitClose()).code, P.CLOSE.PROTOCOL);
  const { w: w2 } = await WsClient.open(srv, a.c); w2!.ws.send('x'.repeat(P.MAX_MESSAGE_BYTES + 100));
  assert.equal((await w2!.waitClose()).code, 1009, 'payload limit');
  const { w: w3 } = await WsClient.open(srv, a.c); for (let i = 0; i < 80; i++) w3!.send('ping', { t: i });
  assert.equal((await w3!.waitClose()).code, P.CLOSE.RATE_LIMIT);
  assert.ok(w3!.msgs.some(m => m.type === 'error' && m.p.code === 'rate_limited'));
});

test('a second connection for the same character takes over; the other side sees no leave/join flicker', async () => {
  const a = await player('Twin'), o = await player('Watch');
  const O = await join(o); const first = await join(a);
  await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  const second = await join(a);
  assert.equal(second.welcome.p.resumed, true);
  const k = await first.w.wait(m => m.type === 'kicked'); assert.equal(k.p.reason, 'taken_over'); assert.equal((await first.w.waitClose()).code, P.CLOSE.TAKEN_OVER);
  await sleep(300);
  assert.equal(O.w.msgs.filter(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id).length, 0);
  assert.equal(O.w.msgs.filter(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id).length, 1);
  O.w.close(); second.w.close();
});

test('one character per account per realm: joining with another character takes over the first', async () => {
  const a = await player('First'); const ch2 = (await a.c.post(R, creation(uniq('Second')))).json.character;
  const one = await join(a);
  const { w } = await WsClient.open(srv, a.c); w!.send('hello', { characterId: ch2.id }); await w!.wait(m => m.type === 'welcome');
  assert.equal((await one.w.wait(m => m.type === 'kicked')).p.reason, 'another_character');
  w!.close();
});

test('a dropped connection reconnects within the grace period without a leave; after it the leave is sent', async () => {
  const a = await player('Drop'), o = await player('Seer');
  const O = await join(o); const A = await join(a); await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  A.w.ws.terminate(); await sleep(500);
  const again = await join(a); assert.equal(again.welcome.p.resumed, true);
  await sleep(300); assert.equal(O.w.msgs.filter(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id).length, 0, 'no leave for a quick reconnect');
  again.w.close();
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id, P.RECONNECT_GRACE_MS + 3000);
  O.w.close();
});

test('deleting a character ends its connection and its presence at once', async () => {
  const a = await player('Doomed'), o = await player('Mourn');
  const O = await join(o); const A = await join(a); await O.w.wait(m => m.type === 'presence.join' && m.p.character.characterId === a.ch.id);
  assert.equal((await a.c.post(`/api/characters/${a.ch.id}/delete`, { confirmName: a.ch.name })).status, 200);
  assert.equal((await A.w.wait(m => m.type === 'kicked')).p.reason, 'character_deleted');
  await O.w.wait(m => m.type === 'presence.leave' && m.p.characterId === a.ch.id);
  O.w.close();
});

test('the world tick advances at the game step', async () => {
  const t0 = srv.app.world.tick; await sleep(520); const n = srv.app.world.tick - t0; assert.ok(n >= 8 && n <= 12, 'about 10 ticks in 0.5 s, got ' + n);
  assert.equal(srv.app.world.submit({ kind: 'move', characterId: 'x', payload: {} }), false, 'no gameplay command has a handler yet');
});
