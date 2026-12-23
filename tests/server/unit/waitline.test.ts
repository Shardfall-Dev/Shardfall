/* The waiting line of a full realm (server/src/realtime/waitline.ts): order, held places, wasted turns, cost. The clock is the test's. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WaitLine, GRANT_MS, MAX_TRIES, askEvery } from '../../../server/src/realtime/waitline';

const room = () => true;
function line(max = 100, hold = 180_000) { const k = { t: 1e12 }; const l = new WaitLine(max, hold, () => k.t); return { k, l, add: (id: string, ip = id) => l.join(id, 's-' + id, ip)! }; }
const place = (r: any) => r.state === 'wait' ? r.place : r.state;

test('in the order they came; a place that frees goes to the first, whoever asks', () => {
  const { l, add } = line(); const [a, b, c] = ['a', 'b', 'c'].map(x => add(x));
  assert.deepEqual([a, b, c].map(t => place(l.ask(t, 0, room))), [1, 2, 3]);
  assert.equal(add('b'), b, 'one place per account'); assert.equal(l.size, 3);
  assert.equal(place(l.ask(c, 1, room)), 3); assert.equal(place(l.ask(b, 1, room)), 2, 'one free place is the first one\'s');
  assert.equal(l.may('new', 1), false); assert.equal(l.may('c', 1), false); assert.equal(l.may('a', 1), true); assert.equal(l.may('new', 4), true, 'room for all of them and one more');
  assert.equal(place(l.ask(b, 2, room)), 'go', 'with two free the second need not wait for the first'); assert.equal(place(l.ask(c, 2, room)), 3, 'a place given is no longer free');
  assert.equal(place(l.ask(a, 2, room)), 'go'); l.opened('a'); l.entered('a'); l.opened('b'); l.entered('b');
  assert.equal(place(l.ask(c, 0, room)), 1); assert.equal(l.stats().entered, 2);
});

test('one gone quiet is passed over, keeps its place, and loses it after the hold', () => {
  const { k, l, add } = line(); const a = add('a'), b = add('b'), c = add('c'); for (const t of [a, b, c]) l.ask(t, 0, room);
  k.t += 60_000; l.ask(b, 0, room); l.ask(c, 0, room);
  assert.equal(place(l.ask(c, 1, room)), 3); assert.equal(place(l.ask(b, 1, room)), 'go', 'a is away'); l.opened('b'); l.entered('b');
  assert.equal(place(l.ask(a, 0, room)), 1, 'back in time: before those who came later'); assert.equal(place(l.ask(c, 1, room)), 2);
  k.t += 100_000; l.ask(c, 0, room); k.t += 100_000; assert.equal(l.ask(a, 0, room), null, 'too long away'); assert.equal(place(l.ask(c, 0, room)), 1);
  assert.notEqual(add('a'), a); assert.equal(place(l.ask(add('a'), 0, room)), 2, 'at the end now');
});

test('a turn not used goes on, and after a few the account is at the end', () => {
  const { k, l, add } = line(); const a = add('a'), b = add('b');
  for (let i = 0; i < MAX_TRIES; i++) {
    l.ask(b, 0, room); assert.equal(place(l.ask(a, 1, room)), 'go'); assert.equal(place(l.ask(b, 1, room)), 2);
    if (i === 1) { l.opened('a'); l.closed('a'); } else k.t += GRANT_MS + 1;   // the page never comes, or its socket never says who it is
  }
  assert.equal(place(l.ask(b, 1, room)), 'go'); assert.equal(place(l.ask(a, 0, room)), 2); assert.equal(l.stats().toEnd, 1);
  l.snatched('b'); assert.equal(place(l.ask(b, 0, room)), 1, 'a turn a returning player took costs nothing');
});

test('an address without room does not hold up the rest; a full line; leaving and signing out', () => {
  const { l, add } = line(3); const a = add('a', 'ip1'), b = add('b', 'ip1'); add('c');
  assert.equal(add('d'), null); assert.equal(l.stats().refusedFull, 1);
  assert.equal(l.from('ip1', 'x'), 2); assert.equal(l.from('ip1', 'a'), 1);
  assert.equal(place(l.ask(a, 1, () => false)), 1); assert.equal(place(l.ask(b, 1, room)), 'go');
  l.leave(a); assert.equal(l.ask(a, 0, room), null); l.dropSessions(new Set(['s-c'])); assert.equal(l.size, 1); l.dropAccount('b'); assert.equal(l.size, 0);
  assert.equal(new WaitLine(0, 1000).join('a', 's', 'i'), null, 'no line at all');
});

test('five thousand waiting: a minute of everyone\'s questions costs little, and all get in, in order', () => {
  const { k, l, add } = line(5000); const N = 5000, t: string[] = []; for (let i = 0; i < N; i++) t.push(add('p' + i));
  const due = t.map((_, i) => k.t + (i * 7919) % askEvery(i)); let asked = 0, most = 0; const end = k.t + 60_000, t0 = performance.now();
  for (; k.t < end; k.t += 1000) { let n = 0; for (let i = 0; i < N; i++) if (due[i] <= k.t) { const r = l.ask(t[i], 0, room) as any; assert.equal(r.place, i + 1); due[i] = k.t + r.every; asked++; n++; } most = Math.max(most, n); }
  const ms = performance.now() - t0; assert.ok(asked / 60 < 120, asked / 60 + ' questions a second'); assert.ok(ms < 3000, ms + ' ms for a minute');
  const order: number[] = []; for (let i = 0; i < 200; i++) { for (let j = 0; j < 250; j++) if (!order.includes(j) && (l.ask(t[j], 1, room) as any)?.state === 'go') { order.push(j); l.opened('p' + j); l.entered('p' + j); break; } }
  assert.deepEqual(order, [...Array(200).keys()]);
});
