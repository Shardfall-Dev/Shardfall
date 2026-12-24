/* Closed beta: one shared sign-up code (server/src/auth/beta.ts, docs/server/BETA_CODE.md), against the real stack. The main point is
   the ways round it: Supabase Auth's public sign-up, a provider sign-in, a reset link, a forged or old pass, many at once. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startServer, Client, uniqueEmail, waitForEmail, PASSWORD, AUTH_URL, signUp, type TestServer } from './helpers';
import { devJwt } from '../../server/dev/keys';

const CODE = 'TEST-CODE-7K2', open: TestServer[] = [];
const start = async (env: Record<string, string> = {}, reuse = {}) => { const s = await startServer({ BETA_CODE: CODE, ...env }, reuse); open.push(s); return s; };
after(async () => { for (const s of open) await s.close(); });
const accounts = async (s: TestServer) => Number((await s.db.query('select count(*)::int n from game.accounts')).rows[0].n);
const give = (c: Client, code = CODE, accept = true) => c.post('/api/auth/beta', { code, accept });
const login = (c: Client, email: string) => c.post('/api/auth/login', { email, password: PASSWORD });
/* what anyone can do with the public key: a Supabase user made without the game server */
async function direct(email: string) {
  const r = await fetch(AUTH_URL + '/signup', { method: 'POST', headers: { apikey: devJwt('anon'), 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  assert.equal(r.status, 200); await fetch((await waitForEmail(email)).link, { redirect: 'manual' });
}

test('with the code: register, confirm, play; the page is told, the code is stored nowhere', async () => {
  const s = await start(); const c = new Client(s.base), email = uniqueEmail('beta');
  const cfg = await c.get('/api/config'); assert.deepEqual(cfg.json.beta, { open: true }); assert.equal(cfg.text.includes('7K2'), false);
  const none = await c.post('/api/auth/register', { email, password: PASSWORD }); assert.equal(none.status, 403); assert.equal(none.json.error.code, 'beta_code_required');
  assert.equal((await give(c, 'WRONG-CODE-1')).json.error.code, 'beta_code_wrong');
  assert.equal((await give(c, CODE, false)).json.error.code, 'beta_accept', 'age and wipe must be accepted');
  assert.equal((await c.post('/api/auth/beta', { code: CODE })).status, 400);
  assert.equal((await give(c, 'test code 7k2')).status, 200, 'capitals, spaces and dashes do not matter');
  assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD })).status, 200);
  const end = await c.follow((await waitForEmail(email)).link); assert.match(end.url, /online=verified/); assert.equal((await c.session()).authenticated, true);
  const row = (await s.db.query('select beta_code, beta_accepted_at from game.accounts')).rows[0];
  assert.match(row.beta_code, /^[0-9a-f]{64}$/); assert.ok(row.beta_accepted_at);
  assert.equal(Number((await s.db.query('select count(*)::int n from game.beta_passes')).rows[0].n), 0, 'the pass is used up');
  assert.equal(c.cookies.has('sf_beta'), false);
  assert.equal((await login(new Client(s.base), email)).status, 200, 'later sign-ins ask for nothing');
});

test('the e-mail opened on another device: signing in there needs no second code', async () => {
  const s = open[0], c = new Client(s.base), phone = new Client(s.base), email = uniqueEmail('phone');
  await give(c); await c.post('/api/auth/register', { email, password: PASSWORD });
  await phone.follow((await waitForEmail(email)).link);
  assert.equal((await login(phone, email)).status, 200);
});

test('round the game server: a Supabase user made directly gets no account by password, link, reset or provider', async () => {
  const s = open[0], before = await accounts(s), email = uniqueEmail('direct'), c = new Client(s.base);
  await direct(email);
  const r = await login(c, email); assert.equal(r.status, 403); assert.equal(r.json.error.code, 'beta_code_required'); assert.equal(c.cookies.has('sf_session'), false);
  assert.equal((await c.get('/api/realms')).status, 401);
  const reset = uniqueEmail('direct'); await direct(reset); await c.post('/api/auth/recover', { email: reset });   // its own user: a reset link opened soon after the address was confirmed ends the old password (auth/signup.ts)
  assert.match((await c.follow((await waitForEmail(reset)).link)).url, /auth_error=beta_code_required/); assert.equal((await c.session()).authenticated, false);
  // a provider sign-in: the real start and callback, with Google's answer played by that user's own Supabase session
  const auth = s.app.sessions.auth, real = auth.exchangeCode.bind(auth);
  auth.exchangeCode = async () => auth.signInWithPassword(email, PASSWORD);
  try {
    await c.get('/api/auth/oauth/google'); assert.ok(c.cookies.has('sf_flow'));
    assert.match((await c.get('/api/auth/callback?code=abcdefgh12345')).headers.get('location')!, /auth_error=beta_code_required/);
    assert.equal(await accounts(s), before, 'nothing was made by any of them');
    await give(c); await c.get('/api/auth/oauth/google');
    assert.match((await c.get('/api/auth/callback?code=abcdefgh12345')).headers.get('location')!, /online=roster/, 'with the code the provider way works');
  } finally { auth.exchangeCode = real; }
  assert.equal(await accounts(s), before + 1);
});

test('forged, altered and old passes are refused; other sites cannot send a code', async () => {
  const s = open[0], email = uniqueEmail('forge'), c = new Client(s.base); await direct(email); await give(c); const good = c.cookies.get('sf_beta')!;
  const b = Buffer.from(good, 'base64url'); b[b.length - 1] ^= 1;
  for (const bad of ['x', b.toString('base64url'), crypto.randomBytes(120).toString('base64url')]) { const f = new Client(s.base); f.cookies.set('sf_beta', bad); assert.equal((await login(f, email)).json.error.code, 'beta_code_required'); }
  const now = Date.now; Date.now = () => now() + 3601_000;   // an hour on
  try { const o = new Client(s.base); o.cookies.set('sf_beta', good); assert.equal((await login(o, email)).json.error.code, 'beta_code_required'); } finally { Date.now = now; }
  assert.equal((await c.post('/api/auth/beta', { code: CODE, accept: true }, { origin: 'https://evil.example' })).status, 403);
});

test('wrong guesses: ten from an address, then even the right code waits', async () => {
  const s = await start(), c = new Client(s.base);
  for (let i = 0; i < 10; i++) assert.equal((await give(c, 'GUESS-' + i + '-ABCD')).status, 403);
  const r = await give(c); assert.equal(r.status, 429); assert.equal(r.json.error.code, 'beta_try_later');
});

test('the limit holds with many arriving at once; a full beta sends no e-mail and lets members in', async () => {
  const s = await start({ BETA_MAX_ACCOUNTS: '2' }), c = new Client(s.base); await give(c); const pass = c.cookies.get('sf_beta')!;
  const mails = Array.from({ length: 6 }, () => uniqueEmail('rush')); await Promise.all(mails.map(direct));
  const rs = await Promise.all(mails.map(async m => { const x = new Client(s.base); x.cookies.set('sf_beta', pass); return login(x, m); }));
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 200, 403, 403, 403, 403]); assert.ok(rs.filter(r => r.status === 403).every(r => r.json.error.code === 'beta_full'));
  assert.equal(await accounts(s), 2);
  const late = new Client(s.base); assert.equal((await give(late)).json.error.code, 'beta_full'); late.cookies.set('sf_beta', pass);
  assert.equal((await late.post('/api/auth/register', { email: uniqueEmail('late'), password: PASSWORD })).json.error.code, 'beta_full');
  assert.deepEqual((await late.get('/api/config')).json.beta, { open: false });
  assert.equal((await login(new Client(s.base), mails[rs.findIndex(r => r.status === 200)])).status, 200);
});

test('one address makes five accounts a day at most; a member there still signs in', async () => {
  const s = await start(), c = new Client(s.base); await give(c); const pass = c.cookies.get('sf_beta')!;
  const mails = Array.from({ length: 7 }, () => uniqueEmail('farm')); await Promise.all(mails.map(direct));
  const rs = await Promise.all(mails.map(async m => { const x = new Client(s.base); x.cookies.set('sf_beta', pass); return login(x, m); }));
  assert.equal(rs.filter(r => r.status === 200).length, 5); assert.ok(rs.filter(r => r.status !== 200).every(r => r.json.error.code === 'beta_address'));
  assert.equal(await accounts(s), 5); assert.equal((await login(new Client(s.base), mails[rs.findIndex(r => r.status === 200)])).status, 200);
});

test('one address sends ten sign-ups a day, however many come at once; the page opens while the database is away', async () => {
  const s = await start(), c = new Client(s.base); await give(c); const pass = c.cookies.get('sf_beta')!;
  const rs = await Promise.all(Array.from({ length: 14 }, () => { const x = new Client(s.base); x.cookies.set('sf_beta', pass); return x.post('/api/auth/register', { email: uniqueEmail('many'), password: PASSWORD }); }));
  assert.equal(rs.filter(r => r.status === 200).length, 10); assert.ok(rs.filter(r => r.status !== 200).every(r => r.status === 429 && r.json.error.code === 'beta_try_later'));
  assert.equal(Number((await s.db.query('select count(*)::int n from game.beta_passes')).rows[0].n), 10);
  const beta = s.app.sessions.beta, real = beta.hasRoom; beta.hasRoom = async () => { throw new Error('database away'); };
  try { const r = await c.get('/api/config'); assert.equal(r.status, 200); assert.deepEqual(r.json.beta, { open: true }); } finally { beta.hasRoom = real; }
});

test('changing the code: old passes stop, members stay, the new code counts from nought; without settings sign-up is as always', async () => {
  const key = crypto.randomBytes(32).toString('base64');
  const s1 = await startServer({ BETA_CODE: CODE, BETA_MAX_ACCOUNTS: '1', SESSION_ENCRYPTION_KEY: key });
  const member = uniqueEmail('member'), waiting = uniqueEmail('waiting'), c = new Client(s1.base); let s2: TestServer | null = null, s3: TestServer | null = null, s4: TestServer | null = null;
  try {
    await give(c); const pass = c.cookies.get('sf_beta')!; await c.post('/api/auth/register', { email: waiting, password: PASSWORD }); await fetch((await waitForEmail(waiting)).link, { redirect: 'manual' });
    await direct(member); assert.equal((await login(c, member)).status, 200);
    s2 = await startServer({ BETA_CODE: 'OTHER-CODE-99', BETA_MAX_ACCOUNTS: '1', SESSION_ENCRYPTION_KEY: key }, { dbUrl: s1.dbUrl, keep: true });
    assert.equal((await login(new Client(s2.base), member)).status, 200, 'made with the old code: still a member');
    const w = new Client(s2.base); w.cookies.set('sf_beta', pass); assert.equal((await login(w, waiting)).json.error.code, 'beta_code_required', 'unfinished with the old code: the new one is needed');
    assert.equal((await give(w, CODE)).json.error.code, 'beta_code_wrong'); assert.equal((await give(w, 'other-code-99')).status, 200); assert.equal((await login(w, waiting)).status, 200);
    s3 = await startServer({ BETA_MAX_ACCOUNTS: '5', SESSION_ENCRYPTION_KEY: key }, { dbUrl: s1.dbUrl, keep: true });
    const n = new Client(s3.base); assert.deepEqual((await n.get('/api/config')).json.beta, { open: false }); assert.equal((await give(n)).status, 403);
    assert.equal((await n.post('/api/auth/register', { email: uniqueEmail('shut'), password: PASSWORD })).status, 403); assert.equal((await login(n, member)).status, 200);
    s4 = await startServer({ SESSION_ENCRYPTION_KEY: key }, { dbUrl: s1.dbUrl, keep: true });
    assert.equal((await new Client(s4.base).get('/api/config')).json.beta, null); await signUp(s4);
  } finally { await s4?.close(); await s3?.close(); await s2?.close(); await s1.close(); }
});

test('BETA_CODE "open": no code asked, the tick and the limit stay, an old typed code still gets in', async () => {
  const key = crypto.randomBytes(32).toString('base64');
  const before = await start({ SESSION_ENCRYPTION_KEY: key });   // one account and one unfinished sign-up, both made with a code
  const member = new Client(before.base), m = uniqueEmail('member'); await give(member); await direct(m); assert.equal((await login(member, m)).status, 200);
  const waiting = new Client(before.base), w = uniqueEmail('waiting'); await give(waiting); await waiting.post('/api/auth/register', { email: w, password: PASSWORD });
  const link = (await waitForEmail(w)).link;
  const s = await startServer({ BETA_CODE: 'open', BETA_MAX_ACCOUNTS: '4', SESSION_ENCRYPTION_KEY: key }, { dbUrl: before.dbUrl }); open.push(s);
  assert.deepEqual((await new Client(s.base).get('/api/config')).json.beta, { open: true, code: false });
  const later = new Client(s.base); await later.follow(link); assert.equal((await login(later, w)).status, 200, 'a sign-up begun with the code finishes without it');
  const c = new Client(s.base), email = uniqueEmail('nocode');
  assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD })).json.error.code, 'beta_code_required', 'the box must still be ticked');
  assert.equal((await c.post('/api/auth/beta', { accept: false })).json.error.code, 'beta_accept');
  assert.equal((await c.post('/api/auth/beta', { accept: true })).status, 200);
  assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD })).status, 200);
  await c.follow((await waitForEmail(email)).link); assert.equal((await c.session()).authenticated, true);
  const typed = new Client(s.base), t = uniqueEmail('typed'); assert.equal((await give(typed, 'WHATEVER-1')).status, 200); await direct(t); assert.equal((await login(typed, t)).status, 200);
  assert.equal((await new Client(s.base).post('/api/auth/beta', { accept: true })).json.error.code, 'beta_full', 'accounts made with the code count towards the limit');
  assert.equal((await login(new Client(s.base), m)).status, 200);
});
