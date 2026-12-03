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
