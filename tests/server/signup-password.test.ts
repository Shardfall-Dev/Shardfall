/* A new account and its password (server/src/auth/signup.ts), against the real stack: the password that works is the one chosen by
   the person who opened the e-mail, however often an address was signed up before that. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, Client, uniqueEmail, waitForEmail, MAILPIT, AUTH_URL, sleep, type TestServer } from './helpers';
import { devJwt } from '../../server/dev/keys';

const EARLIER = 'earlier-password-11', MINE = 'mine-and-only-mine-22', CHOSEN = 'chosen-at-the-end-33';
let srv: TestServer, bare: TestServer;   // bare: a realm without the service key
before(async () => { [srv, bare] = await Promise.all([startServer(), startServer({ SUPABASE_SERVICE_ROLE_KEY: '' })]); });
after(async () => { await Promise.all([srv?.close(), bare?.close()]); });

/* the sign-in service sends one address an e-mail a second at most (60 s on supabase.co) */
const sent = new Map<string, number>();
const register = async (c: Client, email: string, password: string, displayName?: string) => { const k = email.toLowerCase(); await sleep((sent.get(k) || 0) + 1100 - Date.now()); const r = await c.post('/api/auth/register', { email, password, ...(displayName ? { displayName } : {}) }); sent.set(k, Date.now()); assert.equal(r.status, 200, r.text); return r; };
const login = async (s: TestServer, email: string, password: string) => (await new Client(s.base).post('/api/auth/login', { email, password })).status;
const waiting = async (email: string) => ((await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:"' + email + '"')}`)).json()) as any).messages.length as number;
/* straight at the sign-in service with its public key, not through the game */
const provider = (path: string, body: object, token?: string) => fetch(AUTH_URL + path, { method: 'POST', headers: { apikey: devJwt('anon'), 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
const grant = (email: string, password: string) => provider('/token?grant_type=password', { email, password });
const choose = async (c: Client) => { assert.equal((await c.session()).kind, 'recovery'); assert.equal((await c.get('/api/realms')).status, 403, 'no play before the password is chosen'); const r = await c.post('/api/auth/password', { password: CHOSEN }); assert.equal(r.status, 200, r.text); assert.equal((await c.session()).kind, 'full'); };

for (const how of ['through the game', 'at the sign-in service'] as const) test(`an address signed up earlier ${how}: the owner opens the e-mail and chooses the password`, async () => {
  const email = uniqueEmail('twice'), me = new Client(srv.base);
  if (how === 'through the game') await register(new Client(srv.base), email, EARLIER, 'Someone Else');
  else assert.equal((await provider('/signup', { email, password: EARLIER, data: { display_name: 'Someone Else', full_name: 'Someone Else' } })).status, 200);
  await waitForEmail(email);   // the first e-mail, never opened
  await register(me, email.toUpperCase().replace('@SHARDFALL.TEST', '@shardfall.test'), MINE, 'Tess');
  assert.equal(await waiting(email), 1, 'one e-mail, not two');
  assert.equal((await grant(email, EARLIER)).status, 400);
  const end = await me.follow((await waitForEmail(email)).link); assert.match(end.url, /online=reset&auth_notice=choose_password/);
  for (const p of [EARLIER, MINE]) assert.equal((await grant(email, p)).status, 400, 'confirmed, and no earlier password opens it');
  await choose(me);
  assert.equal((await me.session()).account.displayName, 'Tess');
  assert.deepEqual([await login(srv, email, EARLIER), await login(srv, email, MINE), await login(srv, email, CHOSEN)], [401, 401, 200]);
});

test('the e-mail opened on another device: the earlier password does not open the account, a reset link does', async () => {
  const email = uniqueEmail('device'), me = new Client(srv.base), phone = new Client(srv.base);
  await register(new Client(srv.base), email, EARLIER); await waitForEmail(email);
  await register(me, email, MINE);
  assert.match((await phone.follow((await waitForEmail(email)).link)).url, /auth_notice=open_in_same_browser/);
  assert.equal(await login(srv, email, EARLIER), 401);
  await phone.post('/api/auth/recover', { email }); assert.match((await phone.follow((await waitForEmail(email)).link)).url, /online=reset/);
  await choose(phone); assert.equal(await login(srv, email, CHOSEN), 200);
});

test('signing up twice with the same password stays simple, on this device or another', async () => {
  for (const other of [false, true]) {
    const email = uniqueEmail('same'), me = new Client(srv.base), opens = other ? new Client(srv.base) : me;
    await register(me, email, MINE, 'Tess'); await waitForEmail(email); await register(me, email, MINE, 'Tess');
    assert.match((await opens.follow((await waitForEmail(email)).link)).url, other ? /open_in_same_browser/ : /online=verified/);
    assert.equal(await login(srv, email, MINE), 200);
    if (!other) assert.equal((await me.session()).account.displayName, 'Tess');
  }
});

test('someone signs the address up again before the e-mail is opened: their password never works, the owner gets in', async () => {
  const email = uniqueEmail('after'), me = new Client(srv.base);
  await register(me, email, MINE); await waitForEmail(email);
  await register(new Client(srv.base), email, EARLIER);
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /auth_notice=open_in_same_browser/);
  assert.equal(await login(srv, email, EARLIER), 401);
  await me.post('/api/auth/recover', { email }); await me.follow((await waitForEmail(email)).link); await choose(me);
  assert.equal(await login(srv, email, CHOSEN), 200);
});

test('many sign-ups for one address: its password is replaced once, so the wait between two e-mails holds; the player still gets in', async () => {
  const email = uniqueEmail('many'), auth = srv.app.sessions.auth, real = auth.adminUpdateUser.bind(auth); let replaced = 0;
  await register(new Client(srv.base), email, EARLIER); await waitForEmail(email);
  auth.adminUpdateUser = async (id: string, a: any) => { if (a.password) replaced++; return real(id, a); };
  const me = new Client(srv.base);
  try { for (const p of ['other-password-1', 'other-password-2']) { await register(new Client(srv.base), email, p); await waitForEmail(email); } await register(me, email, MINE, 'Tess'); }
  finally { auth.adminUpdateUser = real; }
  assert.equal(replaced, 1);
  const again = await new Client(srv.base).post('/api/auth/register', { email, password: 'other-password-3' }); assert.equal(again.status, 200, 'at once again: the same answer'); assert.equal(await waiting(email), 1, 'and no second e-mail');
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /choose_password/); await choose(me); assert.equal((await me.session()).account.displayName, 'Tess');
});

test('metadata sent straight to the sign-in service cannot claim that a password was already replaced', async () => {
  const email = uniqueEmail('claim'), me = new Client(srv.base);
  await provider('/signup', { email, password: EARLIER, data: { signup: 'choose:' + '0'.repeat(32), signup_held: true } }); await waitForEmail(email);
  await register(me, email, MINE); assert.equal((await grant(email, EARLIER)).status, 400);
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /choose_password/); assert.equal((await grant(email, EARLIER)).status, 400); await choose(me);
});

test('the same password sent twice at once: the e-mail that did come still signs in without a question', async () => {
  const email = uniqueEmail('double'), me = new Client(srv.base);
  await register(me, email, MINE); assert.equal((await me.post('/api/auth/register', { email, password: MINE })).status, 200); assert.equal(await waiting(email), 1);
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=verified/);
});

test('a finished account is never touched by a sign-up with its address', async () => {
  const email = uniqueEmail('done'), me = new Client(srv.base);
  await register(me, email, MINE, 'Tess'); assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=verified/); await me.session();
  const a = await register(new Client(srv.base), email, EARLIER, 'Other'), b = await register(new Client(srv.base), uniqueEmail('new'), EARLIER);
  assert.equal(a.text, b.text, 'the answer is the same as for a new address');
  assert.equal(await waiting(email), 1, 'its owner is told'); assert.match((await waitForEmail(email)).link, /type=recovery/); assert.equal(await login(srv, email, MINE), 200); assert.equal(await login(srv, email, EARLIER), 401);
  assert.equal((await me.get('/api/account')).status, 200, 'its session goes on'); assert.equal((await me.session()).account.displayName, 'Tess');
});

test('"Forgot your password?" on an address nobody confirmed: the earlier password and its sessions end when the link is opened', async () => {
  const email = uniqueEmail('forgot'), me = new Client(srv.base);
  await register(new Client(srv.base), email, EARLIER); await waitForEmail(email);
  await me.post('/api/auth/recover', { email }); assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=reset/);
  assert.equal((await grant(email, EARLIER)).status, 400, 'before the new one is chosen');
  await choose(me); assert.equal(await login(srv, email, CHOSEN), 200);
});

test('a reset link for an unconfirmed address, opened on another device or after another request: the earlier password stays closed', async () => {
  for (const how of ['device', 'request']) {
    const email = uniqueEmail('reset'), me = new Client(srv.base);
    assert.equal((await provider('/signup', { email, password: EARLIER })).status, 200); await waitForEmail(email);
    await me.post('/api/auth/recover', { email });
    if (how === 'request') await provider('/recover', { email, code_challenge: 'x'.repeat(43), code_challenge_method: 's256' });
    await (how === 'device' ? new Client(srv.base) : me).follow((await waitForEmail(email)).link);
    assert.equal((await grant(email, EARLIER)).status, 400); assert.equal(await login(srv, email, EARLIER), 401);
  }
});

test('the address is found among users whose name holds it', async () => {
  const email = uniqueEmail('crowd'), auth = srv.app.sessions.auth;
  await register(new Client(srv.base), email, EARLIER); await waitForEmail(email);
  await Promise.all(Array.from({ length: 55 }, (_, i) => provider('/signup', { email: uniqueEmail('n' + i), password: EARLIER, data: { full_name: email } })));
  assert.equal((await auth.adminFindByEmail(email))?.email, email);
});

test('a reset that is not finished leaves the password of a long-confirmed account alone', async () => {
  const email = uniqueEmail('old'), me = new Client(srv.base);
  await register(me, email, MINE); await me.follow((await waitForEmail(email)).link);
  const auth = srv.app.sessions.auth, real = auth.exchangeCode.bind(auth);   // confirmed two hours ago
  auth.exchangeCode = async (a: string, b: string) => { const s = await real(a, b); s.user.email_confirmed_at = new Date(Date.now() - 2 * 3600_000).toISOString(); return s; };
  try { await me.post('/api/auth/recover', { email }); assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=reset/); } finally { auth.exchangeCode = real; }
  assert.equal(await login(srv, email, MINE), 200);
});

test('when the address cannot be looked up first, the sign-up still ends the same way', async () => {
  const email = uniqueEmail('nolook'), me = new Client(srv.base), auth = srv.app.sessions.auth, real = auth.adminFindByEmail.bind(auth);
  await register(new Client(srv.base), email, EARLIER); await waitForEmail(email);
  auth.adminFindByEmail = async () => { throw new Error('not today'); };
  try { await register(me, email, MINE); } finally { auth.adminFindByEmail = real; }
  assert.equal((await grant(email, EARLIER)).status, 400);
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /choose_password/); await choose(me); assert.equal(await login(srv, email, CHOSEN), 200);
});

test('without the service key the new part is off: sign-up and the e-mail link behave as before', async () => {
  const email = uniqueEmail('bare'), me = new Client(bare.base);
  await register(new Client(bare.base), email, EARLIER); await waitForEmail(email);
  await register(me, email, MINE);
  assert.match((await me.follow((await waitForEmail(email)).link)).url, /online=verified/);
  assert.equal((await me.session()).kind, 'full');
  assert.deepEqual([await login(bare, email, EARLIER), await login(bare, email, MINE)], [200, 401]);   // what Supabase Auth does by itself
});
