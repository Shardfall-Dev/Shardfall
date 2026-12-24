/* shared/chat.js — overhead chat rules: sanitising, range, wrap, rate limit; and the 'say' protocol message */
import test from 'node:test';
import assert from 'node:assert/strict';
import C = require('../../../shared/chat');
import P = require('../../../shared/protocol');

test('clean: control and bidi characters out, one line, cut at MAX_LEN', () => {
  assert.equal(C.clean('  Well‮ met\n\tfriend\u0000 '), 'Well met friend');
  assert.equal(C.clean(''), ''); assert.equal(C.clean(' \n '), ''); assert.equal(C.clean(42 as any), '');
  assert.equal(Array.from(C.clean('x'.repeat(500))).length, C.MAX_LEN);
});
test('inRange needs both positions and uses straight-line tiles', () => {
  assert.equal(C.inRange({ x: 0, y: 0 }, { x: 10, y: 10 }), true);          // 14.1 ≤ 18
  assert.equal(C.inRange({ x: 0, y: 0 }, { x: 14, y: 14 }), false);         // 19.8 > 18
  assert.equal(C.inRange(null, { x: 0, y: 0 }), false); assert.equal(C.inRange({ x: 0, y: 0 }, { x: NaN, y: 0 }), false);
});
test('limiter: burst of three, refill over time, repeats dropped', () => {
  const l = C.limiter(); let t = 1000;
  assert.equal(l.take(t, 'a').ok, true); assert.equal(l.take(t, 'a').reason, 'repeat');
  assert.equal(l.take(t, 'b').ok, true); assert.equal(l.take(t, 'c').ok, true);
  assert.equal(l.take(t, 'd').reason, 'rate');
  assert.equal(l.take(t + 2100, 'd').ok, true, 'one line comes back after 2 s');
  assert.equal(l.take(t + 2100, 'e').reason, 'rate');
  assert.equal(l.take(t + 20000, 'a').ok, true, 'the same line is fine after the repeat window');
  assert.equal(l.take(t + 30000, '').reason, 'empty');
});
test('wrap breaks at words and cuts a word longer than a line', () => {
  const m = (s: string) => s.length * 7;
  assert.deepEqual(C.wrap('one two three four', m, 7 * 9), ['one two', 'three', 'four']);
  assert.deepEqual(C.wrap('abcdefghijkl', m, 7 * 5), ['abcde', 'fghij', 'kl']);
});

test('SF-QA-006: a long word is cut between whole characters: no emoji, accent or joined family is split', () => {
  const m = (t: string) => t.length * 7, whole = (ls: string[], t: string) => { assert.equal(ls.join(''), t, 'nothing lost'); for (const l of ls) assert.equal(Buffer.from(l, 'utf8').toString('utf8'), l, 'no half character: ' + JSON.stringify(l)); };
  const dragons = '\u{1F409}'.repeat(9); whole(C.wrap(dragons, m, 7 * 5), dragons); assert.deepEqual(C.wrap(dragons, m, 7 * 5)[0], '\u{1F409}'.repeat(2), 'two and a half dragons fit: two are drawn');
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', row = family.repeat(3); assert.deepEqual(C.wrap(row, m, 7 * 9), [family, family, family], 'a joined family is one character');
  const accents = 'e\u0301'.repeat(6); for (const l of C.wrap(accents, m, 7 * 5)) assert.ok(!l.startsWith('\u0301'), 'an accent stays on its letter');
  assert.deepEqual(C.wrap(family, m, 7), [family], 'one character wider than the line still comes out, whole');
});
test('seconds grows with length and is capped', () => {
  assert.ok(C.seconds('hi') >= C.SHOW_MIN); assert.ok(C.seconds('x'.repeat(100)) > C.seconds('hi')); assert.ok(C.seconds('x'.repeat(5000)) <= C.SHOW_MAX);
});
test('protocol: say is a client message with text only; the server may send it', () => {
  const env = (o: object) => JSON.stringify(Object.assign({ v: P.PROTOCOL_VERSION }, o));
  assert.equal(P.parseClient(env({ type: 'say', p: { t: 'hello' } })).ok, true);
  for (const p of [{}, { t: 5 }, { t: 'x', gold: 1 }, { t: 'x'.repeat(401) }]) assert.equal(P.parseClient(env({ type: 'say', p })).ok, false, JSON.stringify(p).slice(0, 30));
  assert.equal(P.parseServer(P.encode('say', { characterId: 'a', name: 'B', t: 'hi', ms: 3000 })).ok, true);
});
