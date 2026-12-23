/* The waiting line of a full realm (server/src/realtime/waitline.ts): order, held places, wasted turns, cost. The clock is the test's. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WaitLine, GRANT_MS, MAX_TRIES, WASTE_MS, askEvery } from '../../../server/src/realtime/waitline';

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

test('a turn not used goes on; from then on no place is kept for the account, and in the end it is last', () => {
  const { k, l, add } = line(); let a = add('a'); const b = add('b'), c = add('c');
  l.ask(b, 0, room); l.ask(c, 0, room); assert.equal(place(l.ask(a, 1, room)), 'go'); assert.equal(place(l.ask(b, 1, room)), 2, 'kept for a');
  k.t += GRANT_MS + 1; l.ask(b, 0, room); assert.equal(place(l.ask(a, 1, room)), 'go', 'a place is free as it asks: it may come');
  assert.equal(l.may('a', 1), true); assert.equal(place(l.ask(b, 1, room)), 'go', 'but none is kept for it'); assert.equal(l.may('a', 1), false, 'the place is b\'s now'); assert.equal(place(l.ask(a, 1, room)), 1);
  l.opened('b'); l.entered('b'); l.leave(a); a = add('a'); assert.equal(place(l.ask(c, 1, room)), 'go'); l.snatched('c'); l.ask(c, 0, room); assert.equal(place(l.ask(a, 2, room)), 'go');
  assert.equal(place(l.ask(c, 1, room)), 'go', 'remembered through leaving and joining'); l.snatched('c');
  for (let i = 1; i < MAX_TRIES; i++) { l.ask(a, 9, room); l.opened('a'); l.closed('a'); } add('d'); assert.equal(l.ask(a, 0, room) && place(l.ask(a, 0, room)), 2); assert.ok(l.stats().toEnd >= 1);
  l.opened('a'); l.closed('a'); assert.equal(place(l.ask(a, 0, room)), 3, 'every further one: to the end');
  for (let i = 0; i <= WASTE_MS / 60_000; i++) { k.t += 60_000; l.ask(a, 0, room); } const e = add('e'); assert.equal(place(l.ask(a, 1, room)), 'go'); assert.equal(place(l.ask(e, 1, room)), 2, 'forgotten after a day');
});

test('fifty accounts that take turns and never come do not keep an honest player waiting (review WL-01)', () => {
  const { k, l, add } = line(); const bad = Array.from({ length: 50 }, (_, i) => 'bad' + i), t = new Map(bad.map(x => [x, add(x)])); const waited: number[] = [];
  for (let round = 0; round < 2; round++) {
    const h = add('honest' + round), from = k.t; let inside = false;
    while (!inside && k.t - from < 3_600_000) { k.t += 4000; for (const x of bad) if (!l.ask(t.get(x)!, 1, room)) t.set(x, add(x)); inside = place(l.ask(h, 1, room)) === 'go'; }
    waited.push((k.t - from) / 60_000); l.opened('honest' + round); l.entered('honest' + round); for (let i = 0; i < 300; i++) { k.t += 4000; for (const x of bad) l.ask(t.get(x)!, 1, room); }
  }
  assert.ok(waited[0] < 12, waited[0] + ' minutes'); assert.ok(waited[1] < 1, waited[1] + ' minutes for one who comes later');
});

test('three wasted turns: behind everybody still asking, those who came later too, and still let in when there is room', () => {
  const { l, add } = line(); const a = add('a'); for (let i = 0; i < MAX_TRIES; i++) { l.ask(a, 1, room); l.opened('a'); l.closed('a'); }
  assert.equal(l.may('a', 1), true, 'nobody else asks'); const b = add('b'); l.ask(b, 0, room);
  assert.equal(l.may('a', 1), false, 'a socket opened as the place frees'); assert.equal(place(l.ask(a, 1, room)), 1); assert.equal(l.may('a', 2), true); assert.equal(place(l.ask(b, 1, room)), 'go');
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
