/* What newcomers' browsers send, cleaned (server/src/ops/steps.ts) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrub, browserOf, dayHour, dayBefore, ourAddress, summary } from '../../../server/src/ops/steps';

test('an error text loses addresses, queries, long codes and long quotations, and keeps where it happened', () => {
  assert.equal(scrub('Bad mail jo.doe+x@example.co.uk here', 300), 'Bad mail [email] here');
  const s = scrub('TypeError: x is null\n    at f (https://test.anniabreen.com/assets/w/ab12.js?token=secret#frag:10:22)\n    at https://a.b/callback?code=abc', 999);
  assert.equal(s, 'TypeError: x is null\n at f (https://test.anniabreen.com/assets/w/ab12.js:10:22)\n at https://a.b/callback');
  assert.equal(scrub('from 203.0.113.7 id 123e4567-e89b-12d3-a456-426614174000', 300), 'from [address] id [code]');
  assert.equal(scrub(`said "${'word '.repeat(20)}" loudly`, 300), 'said "…" loudly');
  assert.equal(scrub('a\u0000b\u001b[31m', 300), 'ab[31m');
  assert.equal(scrub('x'.repeat(5000), 300).length, 300);
  for (const nasty of ['a@'.repeat(6000), '?'.repeat(12000), '"'.repeat(12000), '1.'.repeat(6000), 'a-'.repeat(6000), 'a@' + 'b.'.repeat(6000), 'a?b"'.repeat(3000)]) { const t = Date.now(); scrub(nasty, 3000); assert.ok(Date.now() - t < 500, 'no slow pattern: ' + nasty.slice(0, 6)); }
});
test('the browser is kept as a family and a version', () => {
  assert.equal(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'), 'Safari 18, iPhone');
  assert.equal(browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 'Edge 131, Windows');
  assert.equal(browserOf('something'), 'Other, other');
});
test('a day ends at midnight in Warsaw', () => {
  assert.deepEqual(dayHour(Date.parse('2026-12-25T23:30:00Z')), { day: '2026-12-26', hour: 0 });
  assert.deepEqual(dayHour(Date.parse('2026-07-01T21:59:00Z')), { day: '2026-07-01', hour: 23 });
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
});
test('our own sign-up addresses', () => { assert.ok(ourAddress('Anniabreen+t1@example.com')); assert.ok(!ourAddress('someone@example.com')); });
test('the daily summary reads as sentences and never breaks its code mark', () => {
  const t = summary({ day: '2026-12-25', steps: { open: 12, play: 5 }, errors: { kinds: 1, n: 3, top: 'a`b\nc' } });
  assert.match(t, /Newcomers on 25 December/); assert.match(t, /Opened the page: \*\*12\*\*/); assert.match(t, /Sent it: \*\*0\*\*/); assert.match(t, /\*\*3\*\* of 1 kind, most often `a b c`/);
});
