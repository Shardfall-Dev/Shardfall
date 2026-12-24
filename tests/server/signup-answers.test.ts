/* Sign-up, "send it again", sign-in and "Forgot your password?" answer the same for every address (server/src/auth/routes.ts, even.ts),
   against the real stack and with the answer time real players get (shortened to one second). */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, Client, uniqueEmail, waitForEmail, signUp, MAILPIT, PASSWORD, sleep, type TestServer } from './helpers';
import { AuthError } from '../../server/src/auth/supabase';

const MS = 1000, SLACK = 400;
let srv: TestServer;
before(async () => { srv = await startServer({ AUTH_ANSWER_MS: String(MS) }); });
after(async () => { await srv?.close(); });
const mails = async (email: string) => ((await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:"' + email + '"')}`)).json()) as any).messages.length as number;
/* everything a stranger sees: status, body, which headers and cookies came, and when */
async function ask(path: string, body: object, c = new Client(srv.base)) {
  const t = Date.now(), r = await c.post(path, body), ms = Date.now() - t;
  return { ms, seen: { status: r.status, text: r.text, headers: [...r.headers.keys()].sort().join(), cookies: r.headers.getSetCookie().map(x => x.replace(/=[^;]*/, '=')).join() } };
}
const evenly = (rs: { ms: number; seen: object }[], from: number) => { for (const r of rs) { assert.deepEqual(r.seen, rs[0].seen); assert.ok(r.ms >= from - 20 && r.ms < from + SLACK, `answered after ${rs.map(x => x.ms).join(', ')} ms`); } };
/* a finished account, an unfinished sign-up and an address nobody used */
async function three() {
  const done = uniqueEmail('done'), half = uniqueEmail('half'); await signUp(srv, done); await new Client(srv.base).post('/api/auth/register', { email: half, password: PASSWORD }); await waitForEmail(half); await sleep(1100);
  return [done, half, uniqueEmail('new')];
}

test('sign-up, and the same again at once: one answer for a finished, an unfinished and a new address', async () => {
  const all = await three();
  for (const password of [PASSWORD, 'another-password-55']) {
    const first = await Promise.all(all.map(email => ask('/api/auth/register', { email, password }))), again = await Promise.all(all.map(email => ask('/api/auth/register', { email, password })));
    assert.equal((first[0].seen as any).status, 200); evenly([...first, ...again], MS); await sleep(1100);
  }
});

test('"Forgot your password?", twice at once: one answer for every address', async () => {
  const all = await three(), first = await Promise.all(all.map(email => ask('/api/auth/recover', { email }))), again = await Promise.all(all.map(email => ask('/api/auth/recover', { email })));
  assert.equal((first[0].seen as any).status, 200); evenly([...first, ...again], MS);
});

test('sign-in with a wrong or not yet usable password: one answer for every address', async () => {
  const [done, half, none] = await three(), password = 'a-strangers-guess-9';
  await Promise.all([done, none].map(email => ask('/api/auth/register', { email, password })));
  const rs = await Promise.all([done, half, none, uniqueEmail('nobody')].map(email => ask('/api/auth/login', { email, password })));
  assert.equal((rs[0].seen as any).status, 401); evenly(rs, MS / 2);
});

test('e-mails that cannot be sent, are slow or a sign-in service that errs for one address: still one answer; the service away: said to all', async () => {
  const [done, half, none] = await three(), auth = srv.app.sessions.auth, real = { signUp: auth.signUp, recover: auth.recover, health: auth.health };
  try {
    for (const bad of [async () => { throw new AuthError(500, 'unexpected_failure', 'Error sending confirmation email'); }, async () => { throw new AuthError(429, 'over_email_send_rate_limit', 'x'); }, async () => { await sleep(MS * 2); throw new AuthError(0, 'unreachable', 'late'); }]) {
      auth.signUp = ((e: string, ...a: any[]) => e === done ? (real.signUp as any).call(auth, e, ...a) : bad()) as any; auth.recover = ((e: string, ...a: any[]) => e === none ? (real.recover as any).call(auth, e, ...a) : bad()) as any;
      for (const path of ['register', 'recover']) { const rs = await Promise.all([done, half, none].map(email => ask('/api/auth/' + path, { email, ...(path === 'register' ? { password: PASSWORD } : {}) }))); assert.equal((rs[0].seen as any).status, 200); evenly(rs, MS); }
    }
    Object.assign(auth, real); auth.health = async () => { throw new AuthError(0, 'unreachable', 'away'); };
    for (const email of [done, none]) assert.equal((await ask('/api/auth/register', { email, password: PASSWORD })).seen.status, 503);
  } finally { Object.assign(auth, real); await sleep(MS + 200); }
});

test('a password the service finds too weak is refused for every address', async () => {
  const all = await three(), auth = srv.app.sessions.auth, real = auth.signUp;
  auth.signUp = (async () => { throw new AuthError(422, 'weak_password', 'Password is known to be weak'); }) as any;
  try { const rs = await Promise.all(all.map(email => ask('/api/auth/register', { email, password: PASSWORD }))); assert.match((rs[0].seen as any).text, /weak_password/); evenly(rs, MS); } finally { auth.signUp = real; }
});

test('someone who already has an account signs up again: the e-mail leads to a new password, and until then nothing changes', async () => {
  const { c, email } = await signUp(srv, uniqueEmail('again')), made = (await c.get('/api/account')).json.createdAt, me = new Client(srv.base), typed = 'typed-the-second-time-4';
  const auth = srv.app.sessions.auth, real = auth.exchangeCode.bind(auth);   // confirmed two hours ago
  auth.exchangeCode = async (a: string, b: string) => { const s = await real(a, b); s.user.email_confirmed_at = new Date(Date.now() - 2 * 3600_000).toISOString(); return s; };
  try {
    await me.post('/api/auth/register', { email, password: typed }); const m = await waitForEmail(email);
    assert.match((await me.follow(m.link)).url, /online=reset/);
  } finally { auth.exchangeCode = real; }
  assert.equal((await new Client(srv.base).post('/api/auth/login', { email, password: PASSWORD })).status, 200, 'the old password still works');
  assert.equal((await new Client(srv.base).post('/api/auth/login', { email, password: typed })).status, 401);
  assert.equal((await me.session()).kind, 'recovery'); assert.equal((await me.post('/api/auth/password', { password: 'chosen-at-the-end-33' })).status, 200);
  assert.ok(made); assert.equal((await me.get('/api/account')).json.createdAt, made, 'the same account as before');
  assert.equal((await new Client(srv.base).post('/api/auth/login', { email, password: 'chosen-at-the-end-33' })).status, 200);
});

test('a mistyped address is put right and sent again; pressing twice leaves the first e-mail good', async () => {
  const me = new Client(srv.base), wrong = uniqueEmail('typo'), email = uniqueEmail('right');
  await me.post('/api/auth/register', { email: wrong, password: PASSWORD }); await me.post('/api/auth/register', { email, password: PASSWORD });
  await me.post('/api/auth/register', { email, password: PASSWORD });
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=verified/); assert.equal((await me.session()).kind, 'full');
  const back = new Client(srv.base); await back.post('/api/auth/recover', { email }); const n = await mails(email); await sleep(200);
  await back.post('/api/auth/recover', { email }); assert.ok(n >= 1); assert.match((await back.follow((await waitForEmail(email)).link)).url, /online=reset/);
});

test('the older of two e-mails opened first: it has run out, and the newer one still works', async () => {
  for (const path of ['register', 'recover']) {
    const email = uniqueEmail('older'), me = new Client(srv.base), body = path === 'register' ? { email, password: PASSWORD } : { email }; if (path === 'recover') await signUp(srv, email);
    await sleep(1100); await me.post('/api/auth/' + path, body); const old = await waitForEmail(email); await sleep(1100); await me.post('/api/auth/' + path, body); const newer = await waitForEmail(email);
    assert.match((await me.follow(old.link)).url, /auth_error=link_expired/); assert.match((await me.follow(newer.link)).url, path === 'register' ? /online=verified/ : /online=reset/);
  }
});

test('too long in bytes, a service that is away, a flow from before a key change', async () => {
  const [done, half, none] = await three(), auth = srv.app.sessions.auth, health = auth.health, password = 'é'.repeat(72);
  for (const email of [done, half, none]) assert.equal((await ask('/api/auth/register', { email, password })).seen.status, 400);
  assert.equal((await new Client(srv.base).post('/api/auth/login', { email: half, password: PASSWORD })).status, 401);
  assert.equal((await auth.signInWithPassword(half, PASSWORD).catch(e => e)).code, 'email_not_confirmed', 'the waiting sign-up keeps its password');
  const s = await startServer({ BETA_CODE: 'open' });
  try {
    const c = new Client(s.base); await c.post('/api/auth/beta', { accept: true }); s.app.sessions.auth.health = async () => { throw new AuthError(0, 'unreachable', 'away'); };
    for (let i = 0; i < 11; i++) for (const p of ['register', 'recover']) assert.equal((await c.post('/api/auth/' + p, { email: none, ...(p === 'register' ? { password: PASSWORD } : {}) })).status, 503);
    s.app.sessions.auth.health = health;
    for (const p of ['register', 'recover']) assert.equal((await c.post('/api/auth/' + p, { email: none, ...(p === 'register' ? { password: PASSWORD } : {}) })).status, 200);
    await s.db.query(`update game.auth_flows set code_verifier = decode(repeat('00', 60), 'hex')`);
    assert.equal((await c.post('/api/auth/recover', { email: none })).status, 200);
  } finally { await s.close(); }
});

test('closed beta: ten resets a day from one connection, and a day\'s sign-up e-mails for all; members still sign in', async () => {
  const s = await startServer({ BETA_CODE: 'open' });
  try {
    const c = new Client(s.base); await c.post('/api/auth/beta', { accept: true });
    const rs = await Promise.all(Array.from({ length: 12 }, () => new Client(s.base).post('/api/auth/recover', { email: uniqueEmail('r') })));
    assert.equal(rs.filter(r => r.status === 200).length, 10); assert.ok(rs.filter(r => r.status !== 200).every(r => r.status === 429 && r.json.error.code === 'beta_try_later'));
    const beta = s.app.sessions.beta as any; beta.today = { n: 249, until: Date.now() + 60_000 };
    const email = uniqueEmail('last'); assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD })).status, 200, 'the 250th');
    const over = await c.post('/api/auth/register', { email: uniqueEmail('over'), password: PASSWORD }); assert.equal(over.status, 429); assert.match(over.json.error.message, /tomorrow/);
    await c.follow((await waitForEmail(email)).link); assert.equal((await new Client(s.base).post('/api/auth/login', { email, password: PASSWORD })).status, 200);
    beta.today.until = 0; await c.post('/api/auth/beta', { accept: true }); assert.equal((await c.post('/api/auth/register', { email: uniqueEmail('next'), password: PASSWORD })).status, 200, 'the next day');
  } finally { await s.close(); }
});
