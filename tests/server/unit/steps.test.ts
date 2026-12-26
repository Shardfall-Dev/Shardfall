/* What newcomers' browsers send, cleaned (server/src/ops/steps.ts) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import vm = require('node:vm');
import { ADS, scrub, browserOf, dayHour, dayBefore, ourAddress, summary } from '../../../server/src/ops/steps';
import { sourceOf, countryOf, deviceOf, arrivalLine } from '../../../server/src/ops/arrival';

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
  const t = summary({ day: '2026-12-25', from: { from: { youtube: { open: 9, world: 2 }, direct: { open: 3 } }, land: { PL: { open: 12, world: 2 } }, on: {} }, steps: { open: 12, play: 5 }, ads: { b: { open: 4, play: 2, min1: 1 } }, errors: { kinds: 1, n: 3, top: 'a`b\nc' } });
  assert.match(t, /Newcomers on 25 December/); assert.match(t, /Opened the page: \*\*12\*\*/); assert.match(t, /Sent it: \*\*0\*\*/); assert.match(t, /\*\*3\*\* of 1 kind, most often `a b c`/);
  assert.match(t, /From ad b: opened \*\*4\*\*, pressed Play \*\*2\*\*, guest \*\*0\*\*, in the world \*\*0\*\*, 1 \/ 5 minutes \*\*1 \/ 0\*\*/); assert.ok(!t.includes('From ad a'));
  assert.match(t, /Came from: YouTube \*\*9\*\* \(2 new in the world\), direct or unknown \*\*3\*\*\nCountries: Poland \*\*12\*\* \(2 new in the world\)/); assert.ok(!t.includes('Playing on'));
});
test('the page tells the ad of its own address, and nothing else that stands there', () => {
  const page = (search: string, referrer = '') => {
    const sent: any[] = [], window: any = { addEventListener() {} }, code = fs.readFileSync('tools/web/steps.js', 'utf8');
    vm.runInNewContext(code, { window, location: { search, hostname: 'test.anniabreen.com' }, document: { referrer }, console: { error() {} }, fetch: (_: string, o: any) => { sent.push(JSON.parse(o.body)); return Promise.resolve(); } });
    window.SF_STEPS.step('play'); return { sent: JSON.parse(JSON.stringify(sent, (k, v) => k === 'from' ? undefined : v)), ad: window.SF_STEPS.ad, from: window.SF_STEPS.from, said: sent[0].from };
  };
  const adOnly = (q: string) => { const { sent, ad } = page(q); return { sent, ad }; };
  for (const ad of ADS) assert.deepEqual(adOnly(`?utm_source=reddit&utm_medium=ad&utm_campaign=beta1&utm_content=${ad}&rdt_cid=1`), { sent: [{ step: 'open', ad }, { step: 'play', ad }], ad });
  for (const q of ['', '?utm_content=', '?utm_content=c', '?utm_content=ab', '?utm_content=A', '?xutm_content=a', '?utm_content=jo@example.com']) assert.deepEqual(adOnly(q), { sent: [{ step: 'open' }, { step: 'play' }], ad: undefined }, q);
  /* and which site led here, by name: the link's word first, then the page before; never an address */
  const by = (q: string, ref = '') => { const p = page(q, ref); assert.equal(p.said, p.from); return p.from; };
  assert.equal(by('?from=youtube', 'https://anniabreen.com/'), 'youtube'); assert.equal(by('?utm_source=reddit&utm_content=a', 'https://x.com/'), 'reddit');
  assert.equal(by('', 'https://www.youtube.com/redirect?q=secret'), 'www.youtube.com'); assert.equal(by('', 'android-app://com.discord/'), 'com.discord');
  assert.equal(by('', ''), undefined); assert.equal(by('', 'https://test.anniabreen.com/'), undefined, 'a page of our own is no source');
  assert.equal(by('?online=verified', 'https://mail.google.com/'), undefined, 'back from the e-mail link'); assert.equal(by('?from=%E0%A4%A'), undefined, 'a broken link stops nothing');
});
test('where a visitor came from: known names, plain host names, and nothing else that somebody may send', () => {
  const is = (said: unknown, r: string, ua = '') => assert.equal(sourceOf(said, ua), r, String(said));
  is('YouTube', 'youtube'); is('www.youtube.com', 'youtube'); is('m.youtube.com', 'youtube'); is('l.instagram.com', 'instagram'); is('out.reddit.com', 'reddit'); is('t.co', 'x'); is('com.reddit.frontpage', 'reddit');
  is('mail.google.com', 'email'); is('www.google.pl', 'google'); is('google.co.uk', 'google'); is('anniabreen.com', 'website'); is('uo-fans.example.org', 'uo-fans.example.org');
  is('notyoutube.com', 'notyoutube.com'); is('xt.co', 'xt.co'); is('google.evil.example', 'google.evil.example');
  is('', 'direct'); is(undefined, 'direct'); is(7, 'direct'); is('direct', 'direct');
  for (const bad of ['jo@example.com', '203.0.113.7', 'a b', 'open:a', 'https://a.b/c?d', 'spring-sale', 'x'.repeat(50) + '.com', '<b>.com', '`.com', '-.com']) is(bad, 'other');
  is('', 'instagram', 'Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 300.0'); is('anniabreen.com', 'tiktok', 'Mozilla/5.0 (Linux; Android 14) Mobile BytedanceWebview/1'); is('reddit', 'reddit', 'Instagram');
  const t = Date.now(); for (const nasty of ['a-'.repeat(6000), 'a.'.repeat(6000), 'google.' + 'aa.'.repeat(4000)]) is(nasty, 'other'); assert.ok(Date.now() - t < 500, 'no slow pattern');
});
test('the country only from Cloudflare, with the secret; the device from the browser\'s line; and the words for both', () => {
  const S = 's'.repeat(30), c = (v: string | undefined, secret: string | null = S, given = S) => countryOf(secret, { 'cf-ipcountry': v, 'x-origin-secret': given });
  assert.equal(c('PL'), 'PL'); for (const no of ['XX', 'T1', 'pl', 'Poland', '', undefined]) assert.equal(c(no), null); assert.equal(c('PL', S, 'wrong'), null); assert.equal(c('PL', null), null);
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Mobile/15E148'), 'phone'); assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile Safari/537'), 'phone');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-X910) Chrome/131 Safari/537'), 'tablet'); assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0)'), 'computer');
  assert.equal(arrivalLine({ from: 'youtube', country: 'PL', device: 'phone' }), 'Came from YouTube. Country: Poland. On a phone.');
  assert.equal(arrivalLine({ from: 'direct', country: null, device: 'computer' }), 'Came directly, or by a link that does not say. On a computer.'); assert.equal(arrivalLine({ from: null, country: null, device: null }), '');
});
