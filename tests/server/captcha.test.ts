/* Anticheat audit 2026-12-18: the optional Cloudflare Turnstile check on email sign-up, sign-in and password reset, through the real
   routes (server/src/auth/captcha.ts). Cloudflare itself is replaced by a fake siteverify (nothing leaves the machine).
   Needs the services from server/dev/docker-compose.yml. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, signUp, Client, uniqueEmail, PASSWORD, type TestServer } from './helpers';

let srv: TestServer, off: TestServer;
const seen: Record<string, string>[] = [];
before(async () => {
  srv = await startServer({ TURNSTILE_SITE_KEY: '0x4AAAAAAAtestsitekey', TURNSTILE_SECRET_KEY: '0x4AAAAAAAtestsecret' });
  srv.app.captcha.fetcher = (async (_u: string, init: { body: URLSearchParams }) => { const b = Object.fromEntries(init.body); seen.push(b); return { ok: true, status: 200, json: async () => ({ success: b.response === 'good-token' }) }; }) as any;
  off = await startServer({});
});
after(async () => { await srv?.close(); await off?.close(); });

test('the browser is told the site key only when the check is on', async () => {
  assert.deepEqual((await new Client(srv.base).get('/api/config')).json.captcha, { provider: 'turnstile', siteKey: '0x4AAAAAAAtestsitekey' });
  assert.equal((await new Client(off.base).get('/api/config')).json.captcha, null);
});

test('with the check on, sign-in, sign-up and reset need a good token; the real check runs only after it', async () => {
  const email = uniqueEmail(), c = new Client(srv.base);
  for (const [path, body] of [['/api/auth/login', { email, password: 'wrong-password-1' }], ['/api/auth/register', { email, password: PASSWORD }], ['/api/auth/recover', { email }]] as const) {
    const none = await c.post(path, body); assert.equal(none.status, 400, path + ' ' + none.text); assert.equal(none.json.error.code, 'captcha_failed');
    const bad = await c.post(path, Object.assign({ captchaToken: 'forged' }, body)); assert.equal(bad.status, 400); assert.equal(bad.json.error.code, 'captcha_failed');
  }
  const login = await c.post('/api/auth/login', { email, password: 'wrong-password-1', captchaToken: 'good-token' });
  assert.equal(login.status, 401, 'past the check, the password is judged as before');
  assert.ok(seen.every(b => b.secret === '0x4AAAAAAAtestsecret'), 'the secret goes to Cloudflare, never to the browser');
  const reg = await c.post('/api/auth/register', { email, password: PASSWORD, captchaToken: 'good-token' }); assert.equal(reg.status, 200, reg.text);
  const met = await (await fetch(srv.base + '/api/metrics')).json() as any; assert.equal(met.captcha.on, true); assert.ok(met.captcha.passed >= 2);
});

test('with the check off, nothing changes for players', async () => {
  const u = await signUp(off); assert.ok(u.c.cookies.size > 0);
  const r = await new Client(off.base).post('/api/auth/login', { email: u.email, password: u.password }); assert.equal(r.status, 200, r.text);
});
