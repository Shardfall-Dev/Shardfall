/* Playing before signing up (server/src/auth/guests.ts, docs/server/GUESTS.md) against the real stack: the door and its limits,
   keeping the character with an e-mail, what a guest may not do, and the sweep after seven days. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, Client, WsClient, creation, uniqueEmail, waitForEmail, signUp, sleep, untilDeletable, PASSWORD, type TestServer } from './helpers';
import crypto = require('node:crypto');
import { exportList } from '../../server/src/ops/beta-list';

const RT = '/api/realms/anniabreen/characters', open: TestServer[] = [];
const start = async (env: Record<string, string> = {}) => { const s = await startServer({ GUEST_PLAY: 'true', BETA_CODE: 'open', TRUST_PROXY: 'true', ...env }); open.push(s); return s; };
after(async () => { for (const s of open) await s.close(); });
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
let ipN = 0; const newIp = () => `198.51.${100 + (ipN >> 8)}.${++ipN & 255}`;
/* a browser at one address */
class Browser extends Client {
  constructor(s: TestServer, public ip = newIp()) { super(s.base); }
  req(m: string, p: string, b?: unknown, o: any = {}) { return super.req(m, p, b, { ...o, headers: { 'x-forwarded-for': this.ip, ...(o.headers || {}) } }); }
  guest(accept = true) { return this.post('/api/auth/guest', { accept }); }
}
const one = async (s: TestServer, q: string, v: unknown[] = []) => (await s.db.query(q, v)).rows[0];
const acct = (s: TestServer, characterId: string) => one(s, 'select a.* from game.accounts a join game.characters c on c.account_id = a.id where c.id = $1', [characterId]);
async function guest(s: TestServer, ip?: string) {
  const c = new Browser(s, ip), r = await c.guest(); assert.equal(r.status, 200, r.text);
  const name = uniq('Gst'), made = await c.post(RT, creation(name)); assert.equal(made.status, 201, made.text);
  return { c, name, id: made.json.character.id as string };
}
async function enter(s: TestServer, c: Client, id: string) { const { w } = await WsClient.open(s, c); assert.ok(w); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const code = (r: any) => r.json?.error?.code;
const age = (s: TestServer, id: string, days: number) => s.db.query(`update game.accounts set guest_until = now() - make_interval(days => $2) where id = (select account_id from game.characters where id = $1)`, [id, days]);
const purge = (s: TestServer) => s.app.guests.purge(s.app.sessions.auth);

test('off unless switched on, and with a real beta code; the page is told', async () => {
  const s = await start({ GUEST_PLAY: '' }); assert.equal((await new Browser(s).get('/api/config')).json.guest, null); assert.equal(code(await new Browser(s).guest()), 'guest_off');
  const k = await start({ BETA_CODE: 'TEST-CODE-7K2' }); assert.equal((await new Browser(k).get('/api/config')).json.guest, null); assert.equal(code(await new Browser(k).guest()), 'guest_off');
});

test('one press: the tick is needed, the guest plays, takes no beta place, and is told until when', async () => {
  const s = await start({ BETA_MAX_ACCOUNTS: '1' });
  const c = new Browser(s); assert.equal(code(await c.guest(false)), 'beta_accept'); assert.equal(c.cookies.has('sf_session'), false);
  assert.equal((await c.post('/api/auth/guest', { accept: true }, { origin: 'https://evil.example' })).status, 403);
  assert.deepEqual((await c.get('/api/config')).json.guest, { open: true, days: 7 });
  const g = await guest(s), a = await acct(s, g.id);
  assert.ok(a.beta_accepted_at); assert.equal(a.beta_code, null); assert.match(a.auth_subject, /^guest:/);
  const ses = await g.c.session(); const left = (new Date(ses.account.guest.until).getTime() - Date.now()) / 86400_000; assert.ok(left > 6.9 && left <= 7);
  assert.equal(ses.gm, false); assert.equal((await g.c.guest()).status, 200, 'pressed again: the same guest');
  assert.equal(Number((await one(s, 'select count(*)::int n from game.accounts')).n), 1);
  assert.deepEqual((await g.c.get('/api/config')).json.beta, { open: true, code: false }, 'the one place is still free');
  (await enter(s, g.c, g.id)).close();
  assert.equal(code(await g.c.post(RT, creation(uniq('Two')))), 'no_free_slot');
  /* a member signed in is not made a guest */
  const m = new Browser(s), email = uniqueEmail('mem'); await m.post('/api/auth/beta', { accept: true }); await m.post('/api/auth/register', { email, password: PASSWORD }); await m.follow((await waitForEmail(email)).link); await m.session();
  assert.equal(code(await m.guest()), 'signed_in');
  /* the beta is full now: no new guests, who could not keep a character */
  assert.equal(code(await new Browser(s).guest()), 'beta_full');
});

test('limits: three a day from an address, nine from an IPv6 /48, GUEST_MAX in all, many at once included', async () => {
  const s = await start({ GUEST_MAX: '14' });
  const rs = await Promise.all(Array.from({ length: 6 }, () => new Browser(s, '203.0.113.9').guest()));
  assert.equal(rs.filter(r => r.status === 200).length, 3); assert.ok(rs.filter(r => r.status !== 200).every(r => r.status === 429 && code(r) === 'guest_address'));
  const v6 = []; for (let i = 0; i < 11; i++) v6.push(await new Browser(s, `2001:db8:77:${(i + 1).toString(16)}::5`).guest());
  assert.equal(v6.filter(r => r.status === 200).length, 9);
  assert.equal((await new Browser(s, '2001:db8:78:1::5').guest()).status, 200, 'another /48');
  const last = await Promise.all(Array.from({ length: 5 }, () => new Browser(s).guest())); assert.equal(last.filter(r => r.status === 200).length, 1); assert.ok(last.filter(r => r.status !== 200).every(r => code(r) === 'guest_full'));
  await sleep(5100); assert.equal((await new Browser(s).get('/api/config')).json.guest.open, false);
  assert.equal((await new Browser(s).get('/api/config')).json.beta.open, true, 'e-mail sign-up stays open');
});

test('banned players: not as a guest from their address or their browser; signing up is still open to others there', async () => {
  const s = await start(), g = await guest(s), a = await acct(s, g.id); (await enter(s, g.c, g.id)).close();
  await s.db.query(`insert into game.account_sanctions (account_id, kind, reason, created_by) values ($1, 'ban', 'made for the test', $1)`, [a.id]);
  assert.equal((await g.c.get('/api/account')).status, 401, 'the guest itself is out');
  assert.equal(code(await new Browser(s, g.c.ip).guest()), 'guest_unavailable', 'the address');
  const moved = new Browser(s); moved.cookies = new Map(g.c.cookies); moved.cookies.delete('sf_session'); assert.equal(code(await moved.guest()), 'guest_unavailable', 'the browser, elsewhere');
  const forged = new Browser(s); forged.cookies.set('sf_known', 'AAAA'); assert.equal((await forged.guest()).status, 200, 'a made-up cookie is nothing');
  const m = new Browser(s, g.c.ip); assert.equal((await m.post('/api/auth/beta', { accept: true })).status, 200);
  await s.db.query(`update game.account_sanctions set lifted_at = now(), lifted_by = account_id`); assert.equal((await new Browser(s, g.c.ip).guest()).status, 200, 'lifted');
});

test('keeping it in the same browser: the same character, the running game goes on, one beta place is taken', async () => {
  const s = await start(), g = await guest(s), before = await acct(s, g.id), w = await enter(s, g.c, g.id), email = uniqueEmail('keep'), old = g.c.cookies.get('sf_session')!;
  await s.db.query(`update game.accounts set guest_until = now() + interval '2 hours' where id = $1`, [before.id]);
  assert.equal((await g.c.post('/api/auth/register', { email, password: PASSWORD })).status, 200, 'no second tick');
  assert.ok(new Date((await acct(s, g.id)).guest_until).getTime() > Date.now() + 20 * 3600_000, 'time to open the e-mail');
  const end = await g.c.follow((await waitForEmail(email)).link); assert.match(end.url, /online=kept/);
  const a = await acct(s, g.id); assert.equal(a.id, before.id); assert.equal(a.guest_until, null); assert.ok(a.beta_code); assert.doesNotMatch(a.auth_subject, /^guest/); assert.ok(a.character_slots > 1);
  assert.equal((await g.c.session()).account.guest, undefined);
  await w.wait(m => m.type === 'notice' && m.p.from === 'account'); await (s.app.gateway as any).checkSessions(); await sleep(100); assert.equal(w.closed, null, 'still playing'); assert.equal((s.app.world.actors.get(g.id) as any).guest, false);
  const o = new Client(s.base); o.cookies.set('sf_session', old); assert.equal((await o.session()).authenticated, false, 'the old cookie is dead');
  const again = new Browser(s); assert.equal((await again.post('/api/auth/login', { email, password: PASSWORD })).status, 200);
  assert.equal((await again.get(RT)).json.characters[0].id, g.id);
  w.close();
});

test('keeping it with the e-mail opened on the phone, then signing in there', async () => {
  const s = open[open.length - 1], g = await guest(s), email = uniqueEmail('phone'), w = await enter(s, g.c, g.id);
  await g.c.post('/api/auth/register', { email, password: PASSWORD });
  const phone = new Browser(s); await phone.follow((await waitForEmail(email)).link);
  const r = await phone.post('/api/auth/login', { email, password: PASSWORD }); assert.equal(r.status, 200, r.text); assert.equal(r.json.kept, true);
  assert.equal((await phone.get(RT)).json.characters[0].id, g.id);
  assert.equal((await w.waitClose()).code, 4010, 'the guest\'s own page is signed out');
  /* back at the first computer: it is told that an account was used there, so the title offers the sign-in and not a second guest */
  assert.deepEqual(await g.c.session(), { authenticated: false, known: true });
  const other = await guest(s); other.c.cookies.delete('sf_session'); assert.deepEqual(await other.c.session(), { authenticated: false }, 'a guest has no sign-in to offer');
  assert.deepEqual(await new Browser(s).session(), { authenticated: false });
});

test('an address typed by somebody else gives nobody the other\'s character', async () => {
  const s = open[open.length - 1], bad = await guest(s), good = await guest(s), email = uniqueEmail('mine');
  await bad.c.post('/api/auth/register', { email, password: 'some-other-password-9' }); await waitForEmail(email);
  await good.c.post('/api/auth/register', { email, password: PASSWORD });
  const end = await good.c.follow((await waitForEmail(email)).link); assert.match(end.url, /online=(kept|reset)/);
  assert.equal((await good.c.get(RT + '?')).status, /reset/.test(end.url) ? 403 : 200);
  assert.doesNotMatch((await acct(s, good.id)).auth_subject, /^guest/); assert.match((await acct(s, bad.id)).auth_subject, /^guest/, 'the other stays a guest');
  assert.equal((await new Browser(s).post('/api/auth/login', { email, password: 'some-other-password-9' })).status, 401);
});

test('a player who has an account: signing in over a guest leaves the guest behind and says so', async () => {
  const s = open[open.length - 1], email = uniqueEmail('has'), m = new Browser(s);
  await m.post('/api/auth/beta', { accept: true }); await m.post('/api/auth/register', { email, password: PASSWORD }); await m.follow((await waitForEmail(email)).link);
  const g = await guest(s), old = g.c.cookies.get('sf_session')!, r = await g.c.post('/api/auth/login', { email, password: PASSWORD }); assert.equal(r.status, 200); assert.equal(r.json.kept, false);
  assert.equal((await g.c.get(RT)).json.characters.length, 0); assert.match((await acct(s, g.id)).auth_subject, /^guest/);
  const o = new Client(s.base); o.cookies.set('sf_session', old); assert.equal((await o.session()).authenticated, false);
  /* the provider way: Google with an account already keeps the guest where it is; a new Google user takes it over */
  const p = await guest(s), auth = s.app.sessions.auth, real = auth.exchangeCode.bind(auth);
  try {
    auth.exchangeCode = async () => auth.signInWithPassword(email, PASSWORD);
    await p.c.get('/api/auth/oauth/google?keep=1'); assert.match((await p.c.get('/api/auth/callback?code=abcdefgh12345')).headers.get('location')!, /auth_error=guest_has_account/);
    assert.ok((await p.c.session()).account.guest, 'still the guest');
    const fresh = await signUpUser(s); auth.exchangeCode = async () => auth.signInWithPassword(fresh, PASSWORD);
    await p.c.get('/api/auth/oauth/google?keep=1'); assert.match((await p.c.get('/api/auth/callback?code=abcdefgh12345')).headers.get('location')!, /online=kept/);
    assert.equal((await p.c.session()).account.guest, undefined); assert.doesNotMatch((await acct(s, p.id)).auth_subject, /^guest/);
  } finally { auth.exchangeCode = real; }
});
/* a Supabase user without a game account, confirmed */
async function signUpUser(s: TestServer) {
  const email = uniqueEmail('oa'), x = new Browser(s); await x.post('/api/auth/beta', { accept: true }); await x.post('/api/auth/register', { email, password: PASSWORD }); await fetch((await waitForEmail(email)).link, { redirect: 'manual' }); return email;
}

test('a full beta at the last step: the guest is not lost, and keeps the character once there is room', async () => {
  const s = await start({ BETA_MAX_ACCOUNTS: '1' }), g = await guest(s), h = await guest(s), e1 = uniqueEmail('g'), e2 = uniqueEmail('h');
  await g.c.post('/api/auth/register', { email: e1, password: PASSWORD }); await h.c.post('/api/auth/register', { email: e2, password: PASSWORD });
  await h.c.follow((await waitForEmail(e2)).link);
  assert.match((await g.c.follow((await waitForEmail(e1)).link)).url, /auth_error=beta_full/);
  assert.ok((await g.c.session()).account.guest); assert.equal((await g.c.get(RT)).json.characters[0].id, g.id);
  await age(s, g.id, 1); await purge(s); assert.ok(await acct(s, g.id), 'the address is confirmed: it waits');
  (s.app.cfg.beta as any).max = 5; const r = await new Browser(s).post('/api/auth/login', { email: e1, password: PASSWORD }); assert.equal(r.json.kept, true); assert.equal((await acct(s, g.id)).guest_until, null);
});

test('what guests may not do: account routes, houses, vendors, contracts, banners', async () => {
  const s = await start(), g = await guest(s);
  for (const [m, p, b] of [['POST', '/api/account/email', { email: 'a@b.example' }], ['POST', '/api/account/unlink/google', {}], ['POST', '/api/auth/password', { password: PASSWORD }], ['POST', '/api/auth/reauth', { password: PASSWORD }], ['POST', '/api/auth/oauth/google/link', {}], ['POST', '/api/auth/logout-all', {}]] as const) {
    const r = await g.c.req(m, p, b); assert.ok(r.status >= 400 && r.status !== 500, p + ' ' + r.status + ' ' + r.text); if (r.status !== 404 && r.status !== 400) assert.equal(code(r), 'guest_account', p);
  }
  assert.equal((await g.c.get('/api/account')).json.email, null); assert.equal((await g.c.get('/api/account/export')).status, 200);
  const w = await enter(s, g.c, g.id), W = s.app.world as any, a = W.actors.get(g.id); assert.equal(a.guest, true);
  assert.match(W.houseWho(a, null, 0, 0, 's'), /Guests/); assert.match(W.transferWhy({}, a, a), /Guests/); assert.match(W.vendorPlace(a, {}), /Guests/); assert.equal(W.bannerCannot(a, 'oath'), 'guest');
  assert.match(W.houseTradeWhy({ owner: g.id, realmId: a.realmId, account: a.accountId, lists: { coowners: [], friends: [], bans: [] } }, a, a, true), /Guests/);
  const del = () => g.c.req('DELETE', '/api/account', { confirm: 'DELETE MY ACCOUNT' });
  assert.equal(code(await del()), 'in_world', 'not while playing'); w.ws.terminate(); await sleep(300); assert.equal(code(await del()), 'in_world', 'nor while the body still stands there'); assert.ok(await acct(s, g.id));
  const back = await enter(s, g.c, g.id); back.close(); await untilDeletable(s, g.id);
  assert.equal((await g.c.req('DELETE', '/api/account', { confirm: 'DELETE MY ACCOUNT' })).status, 200); assert.equal(await acct(s, g.id), undefined);
});

test('in the world guests hold half of the places at most; players still come in', async () => {
  const s = await start({ WS_MAX_CONNECTIONS: '6', WS_RESERVED_PLACES: '2', WS_RESERVED_GM: '1' });   // four ordinary places
  const gs = [await guest(s), await guest(s), await guest(s)], w1 = await enter(s, gs[0].c, gs[0].id), w2 = await enter(s, gs[1].c, gs[1].id);
  const { w } = await WsClient.open(s, gs[2].c); assert.deepEqual(await w!.waitClose(), { code: 4009, reason: 'too many guests' });
  assert.equal((await gs[2].c.post('/api/line/join')).json.state, 'guests'); assert.equal((await gs[2].c.get('/api/config')).json.guest.open, false); assert.equal(code(await new Browser(s).guest()), 'guest_full');
  const m = new Browser(s), email = uniqueEmail('pl'); await m.post('/api/auth/beta', { accept: true }); await m.post('/api/auth/register', { email, password: PASSWORD }); await m.follow((await waitForEmail(email)).link); await m.session();
  const ch = (await m.post(RT, creation(uniq('Ply')))).json.character; const wm = await enter(s, m, ch.id);
  w1.ws.terminate(); await sleep(100); const back = await enter(s, gs[0].c, gs[0].id);   // dropped: comes back
  for (const x of [w2, wm, back]) x.close();
});

test('after seven days: deleted with everything, never while playing, never when kept; idle starts go after an hour', async () => {
  const s = await start(), g = await guest(s), w = await enter(s, g.c, g.id), a = await acct(s, g.id), k = await guest(s);
  await s.db.query('update game.characters set last_played_at = now() where id = $1', [k.id]); await s.db.query(`update game.accounts set created_at = now() - interval '6 days'`);
  await purge(s); assert.ok(await acct(s, k.id), 'six days: still there');
  const idle = new Browser(s); await idle.guest(); const n = async () => Number((await one(s, `select count(*)::int n from game.accounts where guest_until is not null`)).n); assert.equal(await n(), 3);
  await purge(s); assert.equal(await n(), 3); await s.db.query(`update game.accounts set created_at = now() - interval '2 hours' where id not in ($1, $2)`, [a.id, (await acct(s, k.id)).id]); await s.db.query(`update game.sessions set last_seen_at = now() - interval '2 hours'`);
  await purge(s); assert.equal(await n(), 2, 'never came into the world');
  await age(s, g.id, 0); await purge(s); assert.ok(await acct(s, g.id), 'in the world: not now');
  assert.equal((await g.c.session()).authenticated, false, 'but the time is up'); await (s.app.gateway as any).checkSessions(); await (s.app.gateway as any).checkSessions(); await w.waitClose(); await untilDeletable(s, g.id);
  await purge(s); assert.equal(await acct(s, g.id), undefined); const row = await one(s, 'select status, auth_subject, guest_until from game.accounts where id = $1', [a.id]); assert.equal(row.status, 'deleted'); assert.equal(row.guest_until, null);
  assert.equal(Number((await one(s, 'select count(*)::int n from game.items where character_id = $1', [g.id])).n), 0);
  assert.equal((await new Browser(s).post(RT, creation(uniq('No')))).status, 401);
});

test('a full house: guests who only looked in make room, a claim and real play do not; switched off, nobody made before comes in', async () => {
  const s = await start({ GUEST_MAX: '3' }), look = await guest(s), played = await guest(s), asked = await guest(s);
  await asked.c.post('/api/auth/register', { email: uniqueEmail('ask'), password: PASSWORD });
  await s.db.query(`update game.characters set last_played_at = now() - interval '30 hours'`); await s.db.query(`update game.accounts set created_at = now() - interval '30 hours', greenhand_s = 60`);
  await s.db.query('update game.accounts set greenhand_s = 600 where id = $1', [(await acct(s, played.id)).id]);
  assert.equal(code(await new Browser(s).guest()), 'guest_full'); await purge(s);
  assert.equal(await acct(s, look.id), undefined); assert.ok(await acct(s, played.id)); assert.ok(await acct(s, asked.id)); assert.equal((await new Browser(s).guest()).status, 200);
  await age(s, asked.id, 2); await purge(s); assert.equal(await acct(s, asked.id), undefined, 'an address never confirmed holds nothing');
  (s.app.cfg as any).guest = null; const { w } = await WsClient.open(s, played.c); assert.equal((await w!.waitClose())!.reason, 'too many guests');
});

test('a bounty is not earned by a guest: nothing is left at the bank for an account that goes', async () => {
  const s = await start(), W = s.app.world as any, g = await guest(s), red = await guest(s), w = await enter(s, g.c, g.id), w2 = await enter(s, red.c, red.id);
  const a = W.actors.get(g.id), t = W.actors.get(red.id), B = W.contractsOf(a.realmId), real = W.SF.CONTRACT.bountyEarned, c = { id: 'x', reward: 5, dirtyBy: null, k: 'c' }; let won = 0; const list = B.contracts, win = W.contractWin;
  W.SF.CONTRACT.bountyEarned = () => true; B.contracts = () => [c]; W.contractWin = () => { won++; };
  try { assert.equal(W.contractBounty(t, a, true), false); assert.equal(won, 0); a.guest = false; assert.equal(W.contractBounty(t, a, true), true); assert.equal(won, 1); } finally { W.SF.CONTRACT.bountyEarned = real; B.contracts = list; W.contractWin = win; a.guest = true; }
  w.close(); w2.close();
});

test('the beta list: a guest is not on it however long it played; adding and confirming an e-mail puts it there, with its name', async () => {
  const s = await start(), g = await guest(s), a = await acct(s, g.id), email = uniqueEmail('veteran');
  const listed = async (c: Client) => (await c.get(RT)).json.beta.listed, out = async () => { const r = await exportList(s.db as any); return { names: r.list.keepers.map(k => k.names.map(n => n.name)), without: r.without }; };
  (await enter(s, g.c, g.id)).close(); for (let i = 0; i < 50 && !(await acct(s, g.id)).first_played_at; i++) await sleep(50);   // written just after the welcome
  assert.ok((await acct(s, g.id)).first_played_at);
  assert.equal(await listed(g.c), false); assert.deepEqual(await out(), { names: [], without: 1 });
  /* not even with a code on the row: only guest_until null counts */
  await s.db.query("update game.accounts set beta_email_key = repeat('a', 64) where id = $1", [a.id]);
  assert.equal(await listed(g.c), false); assert.deepEqual(await out(), { names: [], without: 1 });
  await s.db.query('update game.accounts set beta_email_key = null where id = $1', [a.id]);
  let looked = 0; await s.app.sessions.keepsake.start({ hasServiceKey: true, adminGetUser: async () => { looked++; throw new Error('a guest is nobody at Supabase'); } } as any, { info() {}, warn() {} }); assert.equal(looked, 0);
  assert.equal((await g.c.post('/api/auth/register', { email, password: PASSWORD })).status, 200);
  assert.equal(await listed(g.c), false, 'asked for the e-mail, not confirmed yet');
  await g.c.follow((await waitForEmail(email)).link); await g.c.session();
  assert.equal(await listed(g.c), true, 'without playing again'); assert.deepEqual(await out(), { names: [[g.name]], without: 0 });
});
