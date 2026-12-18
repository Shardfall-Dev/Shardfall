/* Anticheat audit 2026-12-18 (docs/security/ANTICHEAT_2026-12-18.md): per-address limits key IPv6 by its /64 (O-04); the bot and
   macro flags (machine_cadence, marathon) fire on scripts and round-the-clock play and never on human timing; flags only. Pure. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { addrPrefix, rateKey } from '../../../server/src/ops/addr';
import { SuspicionWatch, DEFAULT_THRESHOLDS, CADENCE, cadenceOf, addressKey, type Flag } from '../../../server/src/gm/watch';

const CH = '11111111-1111-4111-8111-111111111111', AC = '22222222-2222-4222-8222-222222222222';
function make(t0 = 1_800_000_000_000) {
  let now = t0; const flags: Flag[] = [];
  const w = new SuspicionWatch(JSON.parse(JSON.stringify(DEFAULT_THRESHOLDS)), false, f => flags.push(f), 'test-key', () => now);
  return { w, flags, tick: (ms: number) => { now += ms; } };
}
/* a seeded stream, so a "human" run is the same every time */
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

test('O-04: an IPv6 address counts by its /64; IPv4 and mapped IPv4 stay whole', () => {
  assert.equal(addrPrefix('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
  assert.equal(addrPrefix('2001:DB8:1:2::1'), addrPrefix('2001:db8:1:2:ffff:ffff:ffff:fffe'));   // one household line, every address in it
  assert.notEqual(addrPrefix('2001:db8:1:2::1'), addrPrefix('2001:db8:1:3::1'));                  // the next line is another client
  assert.equal(addrPrefix('2001:0db8:0001:0002::5'), '2001:db8:1:2::/64');                       // leading zeros do not make a new key
  assert.equal(addrPrefix('::1'), '0:0:0:0::/64');
  assert.equal(addrPrefix('fe80::1%eth0'), addrPrefix('fe80::2'));
  assert.equal(addrPrefix('203.0.113.7'), '203.0.113.7');
  assert.equal(addrPrefix('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(rateKey({ ip: '2001:db8:9:9::42' }), rateKey({ ip: '2001:db8:9:9:1:2:3:4' }));
  assert.equal(addressKey('2001:db8:9:9::42', 'k'), addressKey('2001:db8:9:9:1:2:3:4', 'k'));     // the moderators' hash agrees
});

test('machine_cadence: a script on a timer is flagged once, with what it sent', () => {
  const { w, flags, tick } = make(), r = rng(7);
  w.acted(AC, CH, 'gather');
  for (let i = 0; i < CADENCE.run; i++) { tick(3000 + Math.round((r() - .5) * 10)); w.acted(AC, CH, 'gather'); }   // 3 s ± 5 ms
  const f = flags.filter(x => x.signal === 'machine_cadence');
  assert.equal(f.length, 1); assert.equal(f[0].characterId, CH); assert.equal(f[0].accountId, AC); assert.equal(f[0].severity, 'review');
  assert.equal(f[0].detail.command, 'gather'); assert.ok((f[0].detail.sdMs as number) <= CADENCE.sdMs);
  for (let i = 0; i < CADENCE.run * 3; i++) { tick(3000); w.acted(AC, CH, 'gather'); }   // the same hour: no flood of rows
  assert.equal(flags.filter(x => x.signal === 'machine_cadence').length, 1);
});

test('machine_cadence: human timing never flags, even a practised hand reacting to the game', () => {
  for (const spreadMs of [40, 80, 250]) {   // reaction times spread by tens of milliseconds at the very least
    const { w, flags, tick } = make(), r = rng(spreadMs);
    w.acted(AC, CH, 'cast');
    for (let i = 0; i < CADENCE.run * 10; i++) { const g = () => (r() + r() + r() - 1.5) * spreadMs * 2; tick(Math.max(260, Math.round(2500 + g()))); w.acted(AC, CH, 'cast'); }
    assert.equal(flags.length, 0, 'spread ' + spreadMs + ' ms');
  }
});

test('machine_cadence: walking, pings and resyncs are never judged; fast bursts under the floor are not either', () => {
  const { w, flags, tick } = make();
  for (const t of ['move', 'ping', 'resync', 'hotbar']) for (let i = 0; i < CADENCE.run * 3; i++) { tick(100); w.acted(AC, CH, t); }
  for (let i = 0; i < CADENCE.run * 3; i++) { tick(50); w.acted(AC, CH, 'item'); }   // 50 ms apart: the rate limit's business, not a rhythm
  assert.equal(flags.filter(x => x.signal === 'machine_cadence').length, 0);
});

test('machine_cadence: a long pause starts a new run', () => {
  const { w, flags, tick } = make();
  w.acted(AC, CH, 'gather');
  for (let i = 0; i < CADENCE.run - 1; i++) { tick(2000); w.acted(AC, CH, 'gather'); }   // one short of a run
  tick(CADENCE.maxMeanMs + 1); w.acted(AC, CH, 'gather');                                // away a long while
  tick(2000); w.acted(AC, CH, 'gather');
  assert.equal(flags.filter(x => x.signal === 'machine_cadence').length, 0);
});

test('machine_cadence: each kind of command is its own run (a two-step script is still caught)', () => {
  const { w, flags, tick } = make();
  w.acted(AC, CH, 'gather'); tick(1000); w.acted(AC, CH, 'cast');
  for (let i = 0; i < CADENCE.run * 2; i++) { tick(1000); w.acted(AC, CH, i % 2 ? 'cast' : 'gather'); }
  assert.ok(flags.some(x => x.signal === 'machine_cadence'));
});

test('cadenceOf: mean and spread of a run', () => {
  assert.deepEqual(cadenceOf([]), { meanMs: 0, sdMs: 0 });
  const c = cadenceOf([1000, 1010, 990, 1000]); assert.equal(c.meanMs, 1000); assert.ok(Math.abs(c.sdMs - Math.sqrt(50)) < 1e-9);
});

test('marathon: an account active 18 of 24 hours is flagged once; a long evening is not', () => {
  const evening = make();
  for (let m = 0; m < 8 * 60; m++) { for (let k = 0; k < 5; k++) { evening.w.acted(AC, CH, 'move'); evening.tick(12_000); } }   // 8 h straight
  assert.equal(evening.flags.length, 0);
  const bot = make();
  for (let m = 0; m < 20 * 60; m++) { bot.w.acted(AC, CH, 'move'); bot.w.acted(AC, CH, 'move'); bot.tick(60_000); }   // twice a minute for 20 h
  const f = bot.flags.filter(x => x.signal === 'marathon');
  assert.equal(f.length, 1); assert.equal(f[0].subject, AC); assert.equal(f[0].value, DEFAULT_THRESHOLDS.marathon.limit);
});

test('the new signals are flags only and keep the watch small', () => {
  const { w, tick } = make();
  for (let c = 0; c < 50; c++) { w.acted(AC, 'c' + c, 'gather'); tick(1000); }
  assert.ok(w.info().tracked > 0);
  tick(CADENCE.maxMeanMs + 60_000 * 61); w.prune();
  assert.equal((w as any).cad.size, 0); assert.equal((w as any).activeMin.size, 0);
});

/* ---------- optional Cloudflare Turnstile (server/src/auth/captcha.ts) ---------- */
import { Captcha, captchaConfig, SITEVERIFY } from '../../../server/src/auth/captcha';
const KEYS = { TURNSTILE_SITE_KEY: '0x4AAAAAAAtestsitekey', TURNSTILE_SECRET_KEY: '0x4AAAAAAAtestsecret' };
function fakeCloudflare(answer: any, ok = true) {
  const calls: { url: string; body: Record<string, string> }[] = [];
  const fetcher = async (url: string, init: { body: URLSearchParams }) => { calls.push({ url, body: Object.fromEntries(init.body) }); if (answer instanceof Error) throw answer; return { ok, status: ok ? 200 : 500, json: async () => answer }; };
  return { calls, fetcher: fetcher as any };
}

test('Turnstile is off without its keys, and refuses a half-set pair at start', () => {
  assert.equal(captchaConfig({}), null);
  assert.throws(() => captchaConfig({ TURNSTILE_SITE_KEY: KEYS.TURNSTILE_SITE_KEY }), /both/);
  assert.throws(() => captchaConfig({ TURNSTILE_SECRET_KEY: 'x' }), /both/);
  assert.throws(() => captchaConfig({ TURNSTILE_SITE_KEY: 'not a key!', TURNSTILE_SECRET_KEY: 'x' }), /site key/);
  const c = captchaConfig(KEYS)!; assert.equal(c.siteKey, KEYS.TURNSTILE_SITE_KEY);
  assert.deepEqual(new Captcha(c).public(), { provider: 'turnstile', siteKey: KEYS.TURNSTILE_SITE_KEY });
  assert.equal(new Captcha(null).public(), null);
});

test('Turnstile off: every request passes and Cloudflare is never called', async () => {
  const cf = fakeCloudflare({ success: false }); const c = new Captcha(null, cf.fetcher);
  await c.check(undefined, '203.0.113.7', 'login'); assert.equal(cf.calls.length, 0);
});

test('Turnstile on: a good token passes; missing, failed, wrong-form tokens are refused 400; Cloudflare down is 503', async () => {
  const cfg = captchaConfig(KEYS)!;
  const good = fakeCloudflare({ success: true, action: 'login' }), c = new Captcha(cfg, good.fetcher);
  await c.check('tok-1', '203.0.113.7', 'login');
  assert.equal(good.calls[0].url, SITEVERIFY); assert.deepEqual(good.calls[0].body, { secret: KEYS.TURNSTILE_SECRET_KEY, response: 'tok-1', remoteip: '203.0.113.7' });
  const code = async (p: Promise<unknown>) => { try { await p; return 'passed'; } catch (e: any) { return e.status + ' ' + e.code; } };
  assert.equal(await code(c.check(undefined, '203.0.113.7', 'login')), '400 captcha_failed');
  assert.equal(good.calls.length, 1, 'no token: refused before Cloudflare is asked');
  assert.equal(await code(new Captcha(cfg, fakeCloudflare({ success: false, 'error-codes': ['timeout-or-duplicate'] }).fetcher).check('used', '', 'login')), '400 captcha_failed');
  assert.equal(await code(new Captcha(cfg, fakeCloudflare({ success: true, action: 'register' }).fetcher).check('t', '', 'login')), '400 captcha_failed');
  assert.equal(await code(new Captcha(cfg, fakeCloudflare({ success: true }).fetcher).check('t', '', 'recover')), 'passed', 'no action named: fine');
  assert.equal(await code(new Captcha(cfg, fakeCloudflare(new Error('network')).fetcher).check('t', '', 'login')), '503 captcha_unavailable');
  assert.equal(await code(new Captcha(cfg, fakeCloudflare({}, false).fetcher).check('t', '', 'login')), '503 captcha_unavailable');
  assert.deepEqual(c.stats, { passed: 1, failed: 1, unavailable: 0 });
});
