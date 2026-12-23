/* SF-QA-015 and SF-QA-022: the order of server messages on the wire, and what a resync answers.
   015: Gateway.send numbered every message when it was made, but messages sent "now" (pong, error, welcome, kicked, refusals)
   were written at once while earlier ones still waited in the tick outbox, so the wire showed seq n+1 before seq n and the
   client asked for a resync (src/online.js), which could cascade. Every connection's messages must arrive numbered 1, 2, 3 …
   with no gap and nothing going backwards, whatever mix of queued and immediate messages the server sends.
   022: resync answered with the character as last saved in the database (chars.snapshot) and the client only refreshed its
   lobby data. It must answer from the live actor (position, vitals, inventory, visible actors), without a database read.
   These tests run the real server, real WebSockets and the local PostgreSQL. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import { RESYNC_GAP_MS, GHOST_MOANS, SEND_PACE } from '../../server/src/realtime/gateway';

let srv: TestServer;
before(async () => { srv = await startServer({}); });
after(async () => { await srv?.close(); });
const RT = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(RT, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); assert.ok(w); w!.send('hello', { characterId: p.ch.id }); const welcome = await w!.wait(m => m.type === 'welcome'); return { w: w!, welcome }; }
const gw = () => srv.app.gateway as any;
const connOf = (chId: string) => [...gw().conns].find((c: any) => c.characterId === chId);

/* the wire order: seq 1, 2, 3 … in arrival order, no gap, nothing repeated or going backwards */
function assertOrdered(w: WsClient, what: string) {
  const seqs = w.msgs.map(m => m.seq);
  assert.deepEqual(seqs, seqs.map((_, i) => i + 1), what + ': wire order ' + JSON.stringify(w.msgs.map(m => [m.seq, m.type])));
}

test('SF-QA-015: an immediate reply never overtakes queued messages (ping, error, refusal after a queued line)', async () => {
  const a = await player('Seqa'); const { w } = await join(a);
  await w.wait(m => m.type === 'inv'); await sleep(200);
  // one TCP burst: a spoken line (queued for the tick flush), then a ping (pong is written at once), a bad line (an error, at
  // once) and a forged item command (a refusal, at once)
  w.send('say', { t: 'hello there' });
  w.send('ping', { t: 1 }); w.send('say', { t: '   ' }); w.send('item', { op: 'equip', item: 'nope' });
  await w.wait(m => m.type === 'pong'); await w.wait(m => m.type === 'say'); await sleep(300);
  assertOrdered(w, 'queued line then immediate replies');
  w.close();
});

test('SF-QA-015: welcome, kicked and close keep the order (a GM kick right after queued world messages)', async () => {
  const a = await player('Seqb'); const { w } = await join(a);
  await w.wait(m => m.type === 'inv'); await sleep(120);
  const c = connOf(a.ch.id); gw().send(c, 'notice', { from: 'gm', text: 'queued first' });   // waits for the tick flush
  gw().gmKick(a.ch.id);                                                                         // kicked is written at once, then the socket closes
  await w.waitClose();
  assert.equal(w.msgs[w.msgs.length - 1].type, 'kicked', 'kicked is the last message');
  assert.ok(w.msgs.some(m => m.type === 'notice'), 'the queued notice is still delivered, before the kick');
  assertOrdered(w, 'queued notice then kicked');
});

test('SF-QA-015: a rate-limited burst keeps the order', async () => {
  const a = await player('Seqc'); const { w } = await join(a);
  await w.wait(m => m.type === 'inv'); await sleep(120);
  w.send('say', { t: 'one line' });
  for (let i = 0; i < 60; i++) w.send('ping', { t: i });                  // the bucket holds 40: the rest are refused at once
  await w.wait(m => m.type === 'error' && m.p.code === 'rate_limited'); await sleep(400);
  assertOrdered(w, 'burst');
  w.close();
});

test('SF-QA-015: a long session with movement, pings and refusals never shows a gap', async () => {
  const a = await player('Seqd'); const { w } = await join(a);
  await w.wait(m => m.type === 'inv');
  let s = 0;
  for (let k = 0; k < 30; k++) {
    w.send('move', { inputs: [{ s: s++, x: 1, y: 0, w: 1, r: false }, { s: s++, x: 1, y: 0, w: 1, r: false }] });
    if (k % 3 === 0) w.send('ping', { t: k });
    if (k % 5 === 0) w.send('target', { nid: 999999 });
    await sleep(25);
  }
  await sleep(300);
  assert.ok(w.msgs.filter(m => m.type === 'state').length > 5, 'the world sent states');
  assertOrdered(w, 'mixed session');
  w.close();
});

test('SF-QA-022: resync answers from the live actor (position, vitals, inventory, visible actors), with no database read', async () => {
  const a = await player('Resa'), b = await player('Resb');
  await srv.db.query(`update game.characters set position = $2 where id = any($1)`, [[a.ch.id, b.ch.id], JSON.stringify({ map: 'anniabreen', town: 'quay', x: 92.5, y: 304.5 })]);
  const A = await join(a); const B = await join(b);
  await A.w.wait(m => m.type === 'actor.enter' && m.p.characterId === b.ch.id);
  const inv0 = await A.w.wait(m => m.type === 'inv');
  // live changes the database has not seen yet: the actor moved, took damage, and its pack changed
  const actor = srv.app.world.actors.get(a.ch.id) as any;
  const hp0 = Math.ceil(actor.hp); actor.s.x += 1.25; actor.hp = Math.max(1, actor.hp - 20); actor.changed = true;
  const bandage = actor.ch.pack.items.find((i: any) => i.id === 'bandage'); assert.ok(bandage, 'the starter kit has bandages');
  bandage.qty += 3;
  const chars = srv.app.chars as any; const orig = chars.snapshot; let reads = 0;
  chars.snapshot = async function (...args: any[]) { reads++; return orig.apply(chars, args); };
  try {
    const n0 = A.w.msgs.length;
    A.w.send('resync');
    const snap = await A.w.wait(m => m.type === 'snapshot');
    assert.equal(reads, 0, 'no database read for a resync');
    assert.equal(snap.p.character.id, a.ch.id);
    assert.ok(snap.p.you, 'the live self is in the snapshot');
    assert.equal(snap.p.you.nid, actor.nid); assert.equal(snap.p.you.x, actor.s.x); assert.ok(snap.p.you.hp <= hp0 - 15, 'live hit points (the save still has the old ones), allowing for regeneration');
    assert.ok(snap.p.presence.some((x: any) => x.characterId === b.ch.id));
    const after = () => A.w.msgs.slice(A.w.msgs.indexOf(snap));
    // then the live inventory and every visible actor again (the client clears its view on a snapshot)
    const inv = await A.w.wait(m => m.type === 'inv' && A.w.msgs.indexOf(m) > A.w.msgs.indexOf(snap));
    const live = inv.p.pack.find((i: any) => i.id === bandage.sid); assert.ok(live); assert.equal(live.qty, bandage.qty, 'inventory is the live one');
    assert.notEqual(JSON.stringify(inv.p), JSON.stringify(inv0.p));
    await A.w.wait(m => m.type === 'actor.enter' && m.p.characterId === b.ch.id && A.w.msgs.indexOf(m) > A.w.msgs.indexOf(snap));
    assert.ok(after().length > 1 && A.w.msgs.length > n0);
  } finally { chars.snapshot = orig; }
  await sleep(200);
  assertOrdered(A.w, 'resync');
  A.w.close(); B.w.close();
});

test('anticheat audit O-05: resyncs are paced per connection; the ones in between fold into one answer at the end of the gap', async () => {
  const a = await player('Resp'); const A = await join(a);
  await A.w.wait(m => m.type === 'inv');
  const snaps = () => A.w.msgs.filter(m => m.type === 'snapshot').length, n0 = snaps(), paced0 = gw().counters.resyncPaced;
  A.w.send('resync'); await A.w.wait(m => m.type === 'snapshot' && A.w.msgs.filter(x => x.type === 'snapshot').length > n0);
  for (let k = 0; k < 6; k++) A.w.send('resync');   // a flood of rebuild requests
  await sleep(600);
  assert.equal(snaps(), n0 + 1, 'nothing more inside the gap');
  assert.equal(gw().counters.resyncPaced - paced0, 6);
  await sleep(RESYNC_GAP_MS);
  assert.equal(snaps(), n0 + 2, 'one answer for the six, once the gap is over');
  await sleep(200);
  assertOrdered(A.w, 'paced resync');
  A.w.close();
});

test('anticheat audit O-07: a ghost\'s words reach the living as moans; ghosts and Spirit Speak hear them; the words never leave the server otherwise', async () => {
  const a = await player('Gho'), b = await player('Liv'), c = await player('Gst');
  await srv.db.query(`update game.characters set position = $2 where id = any($1)`, [[a.ch.id, b.ch.id, c.ch.id], JSON.stringify({ map: 'anniabreen', town: 'quay', x: 92.5, y: 304.5 })]);
  const A = await join(a), B = await join(b), C = await join(c);
  await B.w.wait(m => m.type === 'actor.enter' && m.p.characterId === a.ch.id); await C.w.wait(m => m.type === 'actor.enter' && m.p.characterId === a.ch.id);
  const W = srv.app.world as any; W.actors.get(a.ch.id).ghost = true; W.actors.get(c.ch.id).ghost = true;
  const secret = 'the red waits behind the inn';
  A.w.send('say', { t: secret });
  const toB = await B.w.wait(m => m.type === 'say' && m.p.characterId === a.ch.id);
  assert.ok(GHOST_MOANS.includes(toB.p.t), 'the living hear a moan: ' + toB.p.t);
  assert.ok(!B.w.msgs.some(m => JSON.stringify(m).includes(secret)), 'the words never reached the living client');
  assert.equal((await C.w.wait(m => m.type === 'say' && m.p.characterId === a.ch.id)).p.t, secret, 'another ghost hears the words');
  assert.equal((await A.w.wait(m => m.type === 'say' && m.p.characterId === a.ch.id)).p.t, secret, 'the speaker sees its own line');
  W.actors.get(b.ch.id).spiritUntil = W.now + 60;   // Spirit Speak open
  A.w.send('say', { t: 'now you hear me' });
  assert.equal((await B.w.wait(m => m.type === 'say' && m.p.t === 'now you hear me')).p.characterId, a.ch.id);
  A.w.close(); B.w.close(); C.w.close();
});

/* tick cost at 200 players (2026-12-19, SEND_PACE): on a busy server a connection with only states queued is written every second tick
   (the held state and the next become one: the newer self and tick, the newer row of each body), on its own half of the ticks;
   anything else queued goes out that tick. No body's last place is lost, nothing is reordered, seq has no gap. */
test('busy server: state-only queues are written every second tick as one state, other messages at once, in order', async () => {
  const keep = SEND_PACE.busyAt; SEND_PACE.busyAt = 1;
  try {
    const a = await player('Pace'); const { w } = await join(a);
    await w.wait(m => m.type === 'inv'); await sleep(200);
    const W = srv.app.world as any, c = connOf(a.ch.id); const held0 = gw().paceHeld;
    // its own tick: a state alone waits one tick; a notice beside it sends both at once
    let tA = 0; const t0 = W.tick; W.tick = t0 + (((c.id & 1) === (t0 & 1)) ? 0 : 1);
    try {
      gw().flushOne(c); const h0 = gw().paceHeld;   // whatever the live tick queued goes first
      gw().send(c, 'state', { tick: W.tick, you: {}, moves: [] }); gw().flush();
      assert.equal(c.outbox.length, 1, 'a lone state waits for the next tick'); assert.equal(gw().paceHeld, h0 + 1);
      gw().send(c, 'notice', { from: 'gm', text: 'not held' }); gw().flush();
      assert.equal(c.outbox.length, 0, 'a notice goes out at once, with the state before it');
      gw().send(c, 'state', { tick: W.tick, you: {}, moves: [] }); W.tick++; gw().flush();
      assert.equal(c.outbox.length, 0, 'held at most one tick: the other half of the ticks writes it');
      // two ticks of moves for a held connection go as one state: tick and self of the newer, every body's newest row
      W.tick++; gw().flushOne(c); const m0 = gw().paceMerged; tA = W.tick;
      gw().send(c, 'state', { tick: tA, you: { mark: 'A' }, moves: [[90001, 1, 1, 0, 2], [90002, 2, 2, 0, 2]] }); gw().flush();
      assert.equal(c.outbox.length, 1, 'held');
      W.tick++; gw().send(c, 'state', { tick: tA + 1, you: { mark: 'B' }, moves: [[90002, 3, 3, 0, 2], [90003, 4, 4, 0, 0]] });
      assert.equal(c.outbox.length, 1, 'the newer state took the held one\'s place'); assert.equal(gw().paceMerged, m0 + 1);
      gw().flush(); assert.equal(c.outbox.length, 0);
    } finally { W.tick = Math.max(W.tick, t0); }
    const one = await w.wait(m => m.type === 'state' && m.p.you && m.p.you.mark === 'B');
    assert.equal(one.p.tick, tA + 1, 'the newer tick'); assert.deepEqual(one.p.moves, [[90002, 3, 3, 0, 2], [90003, 4, 4, 0, 0], [90001, 1, 1, 0, 2]]);
    assert.ok(!w.msgs.some(m => m.type === 'state' && m.p.you && m.p.you.mark === 'A'), 'the held state is not sent as well');
    // walking: one state a tick still reaches the client, every tick, in order
    await w.wait(m => m.type === 'notice' && m.p.text === 'not held'); await sleep(150);
    let s = 0; const from = w.msgs.length;
    for (let k = 0; k < 20; k++) { w.send('move', { inputs: [{ s: s++, x: 1, y: 0, w: 1, r: false }] }); await sleep(50); }
    await sleep(300);
    const ticks = w.msgs.slice(from).filter(m => m.type === 'state' && m.p.moves).map(m => m.p.tick);
    assert.ok(ticks.length > 6, 'states while walking: ' + ticks.length);
    for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] > ticks[i - 1], 'state ticks only go forward: ' + JSON.stringify(ticks));
    assert.ok(gw().paceHeld > held0 + 1, 'the walking states were paced');
    assertOrdered(w, 'paced session');
    w.close();
  } finally { SEND_PACE.busyAt = keep; }
});
