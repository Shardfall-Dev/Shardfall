/* PL-11-01 bans, suspensions and mutes; PL-11-02 GM two-factor (Supabase TOTP, aal2). docs/server/SANCTIONS.md.
   Against the real server and the local Supabase Auth (server/dev/docker-compose.yml). The GM password is a test value. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { startServer, signUp, creation, WsClient, Client, type TestServer } from './helpers';
import { hashGmPassword } from '../../server/src/gm/password';
import { loadConfig } from '../../server/src/config';

const GM_PW = 'test-only-gm-password';
let srv: TestServer, env: Record<string, string>;
before(async () => { env = { GM_PASSWORD_HASH: await hashGmPassword(GM_PW, { logN: 14 }), GM_LOGIN_ATTEMPTS_PER_15_MINUTES: '1000' }; srv = await startServer(env, { keep: true }); });
after(async () => { if (srv) { (srv as any).dropAfter = true; await srv.close(); await dropDb(srv.dbUrl); } });
async function dropDb(url: string) { const pg = require('pg'); const a = new pg.Client({ connectionString: url.replace(/\/[^/]*$/, '/postgres') }); await a.connect(); await a.query(`drop database if exists ${url.replace(/^.*\//, '')} with (force)`); await a.end(); }
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }
async function join(p: { c: Client; ch: any }) { const { w } = await WsClient.open(srv, p.c); w!.send('hello', { characterId: p.ch.id }); await w!.wait(m => m.type === 'welcome'); return w!; }
async function gm(tag: string, role: 'moderator' | 'admin') {
  const p = await player(tag); const acct = await acctOf(srv, p.ch.id);
  srv.app.cfg.gm.roles.set(acct, role);
  assert.equal((await p.c.post('/api/gm/login', { password: GM_PW })).status, 200);
  return Object.assign(p, { acct });
}
const signIn = async (email: string, password: string) => { const c = new Client(srv.base); const r = await c.post('/api/auth/login', { email, password }); return { c, r }; };
const acctOf = async (t: TestServer, chId: string) => (await t.db.query('select account_id from game.characters where id = $1', [chId])).rows[0].account_id as string;
const kinds = async (acct: string) => (await srv.db.query('select kind from game.audit_events where account_id = $1 order by id', [acct])).rows.map((r: any) => r.kind);

/* RFC 6238 TOTP (SHA-1, 30 s, 6 digits) from a base32 secret */
function totp(secret: string, at = Date.now()) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map(b => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = crypto.createHmac('sha1', key).update(ctr).digest(), o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('mute: speech and board posts refused with the reason and end time, nobody hears; lifting gives the voice back; audited', async () => {
  const mod = await gm('Warden', 'moderator'), p = await player('Shouty'), q = await player('Hearer');
  const W = await join(p), Q = await join(q);
  const bad = await mod.c.post('/api/gm/sanctions', { kind: 'mute', characterId: p.ch.id, reason: 'short', minutes: 10 }); assert.equal(bad.status, 400, 'a reason in a sentence');
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'mute', characterId: p.ch.id, reason: 'Spamming the bank', minutes: 60 * 24 * 31 })).status, 400, 'a mute lasts at most 30 days');
  const r = await mod.c.post('/api/gm/sanctions', { kind: 'mute', characterName: p.ch.name, reason: 'Spamming slurs at the bank', minutes: 10 });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.sanction.kind, 'mute'); assert.equal(r.json.sanction.active, true);
  const told = await W.wait(m => m.type === 'notice' && /muted/.test(m.p.text)); assert.match(told.p.text, /Spamming slurs/);
  const id = W.send('say', { t: 'hello all' });
  const e = await W.wait(m => m.type === 'error' && m.id === id); assert.equal(e.p.code, 'muted'); assert.match(e.p.message, /muted until .* UTC\. Reason: Spamming slurs/);
  const bid = W.send('board', { op: 'post', at: 1, title: 'Hi', text: 'buy my stuff' });
  const br = await W.wait(m => m.type === 'combat' && m.p.k === 'refused' && m.p.what === 'board' && m.id === bid); assert.match(br.p.reason, /muted/);
  await new Promise(res => setTimeout(res, 300)); assert.equal(Q.msgs.some((m: any) => m.type === 'say' && m.p.t === 'hello all'), false, 'nobody hears a muted player');
  assert.equal((await p.c.get('/api/session')).status, 200, 'a mute keeps the player signed in');
  const list = await mod.c.get('/api/gm/sanctions?active=1&characterId=' + p.ch.id); assert.equal(list.json.sanctions.length, 1);
  const lift = await mod.c.post(`/api/gm/sanctions/${r.json.sanction.id}/lift`, { reason: 'Apologised in the help page' }); assert.equal(lift.status, 200); assert.equal(lift.json.sanction.active, false);
  assert.equal((await mod.c.post(`/api/gm/sanctions/${r.json.sanction.id}/lift`, { reason: 'Apologised in the help page' })).status, 409);
  const id2 = W.send('say', { t: 'sorry everyone' }); await W.wait(m => m.type === 'say' && m.p.t === 'sorry everyone');
  assert.ok(!W.msgs.some((m: any) => m.type === 'error' && m.id === id2));
  const pa = await acctOf(srv, p.ch.id);
  assert.deepEqual((await kinds(pa)).filter(k => k.startsWith('account.sanction')), ['account.sanctioned', 'account.sanction_lifted']);
  assert.ok((await kinds(mod.acct)).includes('gm.sanction') && (await kinds(mod.acct)).includes('gm.sanction_lift') && (await kinds(mod.acct)).includes('gm.sanction_refused'));
  W.close(); Q.close();
});

test('suspend: the player in the world is removed with the reason, every session ends, sign-in refused until it ends', async () => {
  const mod = await gm('Bailiff', 'moderator'), p = await player('Griefer');
  const W = await join(p);
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'ban', characterId: p.ch.id, reason: 'Repeated harassment' })).status, 403, 'a moderator cannot ban');
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'suspend', characterId: p.ch.id, reason: 'Repeated harassment' })).status, 400, 'a suspension needs a time');
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'suspend', accountId: mod.acct, reason: 'testing my own account', minutes: 5 })).json.error.code, 'own_account');
  const r = await mod.c.post('/api/gm/sanctions', { kind: 'suspend', characterId: p.ch.id, reason: 'Repeated harassment of new players', minutes: 60 });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.sockets >= 1, true);
  const k = await W.wait(m => m.type === 'kicked'); assert.equal(k.p.reason, 'suspended'); assert.match(k.p.text, /suspended until .* UTC\. Reason: Repeated harassment/);
  await W.waitClose();
  assert.equal((await p.c.get('/api/session')).json.authenticated, false, 'the old session is gone');
  assert.equal((await p.c.get(R)).status, 401);
  const again = await signIn(p.email, p.password); assert.equal(again.r.status, 403); assert.equal(again.r.json.error.code, 'account_suspended'); assert.match(again.r.json.error.message, /Repeated harassment/);
  const { status } = await WsClient.open(srv, p.c); assert.notEqual(status, 101);
  // lifting lets them back in
  assert.equal((await mod.c.post(`/api/gm/sanctions/${r.json.sanction.id}/lift`, { reason: 'Appeal accepted by the owner' })).status, 200);
  assert.equal((await signIn(p.email, p.password)).r.status, 200);
});

test('ban: admin only, permanent, also refuses sessions made before it; only an admin lifts it', async () => {
  const admin = await gm('Justicar', 'admin'), mod = await gm('Constable', 'moderator'), p = await player('Cheater');
  const other = await signIn(p.email, p.password); assert.equal(other.r.status, 200);   // a second session elsewhere
  assert.equal((await admin.c.post('/api/gm/sanctions', { kind: 'ban', characterId: p.ch.id, reason: 'Duplicating items with a bot', minutes: 5 })).status, 400, 'a ban has no end time');
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'mute', accountId: admin.acct, reason: 'testing a GM account', minutes: 5 })).json.error.code, 'gm_forbidden', 'only an admin sanctions a GM');
  const r = await admin.c.post('/api/gm/sanctions', { kind: 'ban', characterId: p.ch.id, reason: 'Duplicating items with a bot' });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.sanction.until, null);
  assert.equal((await other.c.get(R)).status, 401, 'every session ends');
  // even a session that escaped the revoke (made by hand here) is refused while the ban stands
  const acct = r.json.sanction.accountId; await srv.db.query(`update game.sessions set revoked_at = null, revoked_reason = null where account_id = $1`, [acct]);
  assert.equal((await other.c.get(R)).status, 401, 'lookup refuses a banned account');
  const s = await signIn(p.email, p.password); assert.equal(s.r.json.error.code, 'account_banned'); assert.match(s.r.json.error.message, /banned\. Reason: Duplicating/);
  assert.equal((await mod.c.post(`/api/gm/sanctions/${r.json.sanction.id}/lift`, { reason: 'I think it was a mistake' })).status, 403, 'a moderator cannot lift a ban');
  const all = await mod.c.get('/api/gm/sanctions?accountId=' + acct); assert.equal(all.json.sanctions[0].kind, 'ban'); assert.equal(all.json.sanctions[0].active, true);
  assert.equal((await admin.c.post(`/api/gm/sanctions/${r.json.sanction.id}/lift`, { reason: 'Proved it was a shared house PC' })).status, 200);
  assert.equal((await signIn(p.email, p.password)).r.status, 200);
});

test('sanctions survive a restart: a suspension still refuses sign-in and a mute still holds at the next join', async () => {
  const mod = await gm('Reeve', 'moderator'), a = await player('Sleeper'), b = await player('Mumbler');
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'suspend', characterId: a.ch.id, reason: 'Cooling off after a fight', minutes: 30 })).status, 200);
  assert.equal((await mod.c.post('/api/gm/sanctions', { kind: 'mute', characterId: b.ch.id, reason: 'Advertising another game', minutes: 30 })).status, 200);
  const url = srv.dbUrl; await srv.close(); srv = await startServer(env, { dbUrl: url, keep: true });
  assert.equal((await signIn(a.email, a.password)).r.json.error.code, 'account_suspended');
  const nb = await signIn(b.email, b.password); assert.equal(nb.r.status, 200);
  const { w } = await WsClient.open(srv, nb.c); w!.send('hello', { characterId: b.ch.id }); await w!.wait(m => m.type === 'welcome');
  const id = w!.send('say', { t: 'visit my site' }); const e = await w!.wait(m => m.type === 'error' && m.id === id); assert.equal(e.p.code, 'muted');
  w!.close();
});

test('GM two-factor: GM powers need aal2; the code steps the session up; no factor, a wrong code or a bare GM flag all fail closed', async () => {
  const s2 = await startServer(Object.assign({}, env, { GM_REQUIRE_MFA: 'true' }));
  try {
    const u = await signUp(s2); const uc = (await u.c.post(R, creation(uniq('Overseer')))).json.character; const acct = await acctOf(s2, uc.id);
    const noCode = await u.c.post('/api/gm/login', { password: GM_PW }); assert.equal(noCode.status, 403); assert.equal(noCode.json.error.code, 'gm_mfa_required');
    assert.equal((await u.c.post('/api/gm/login', { password: GM_PW, code: '123456' })).json.error.code, 'gm_mfa_setup', 'no authenticator yet');
    assert.equal((await u.c.post('/api/gm/login', { password: 'wrong', code: '123456' })).json.error.code, 'gm_denied', 'the password first, the same answer as before');
    // a GM flag set without the code (as if by a bug) still opens nothing
    await s2.db.query('update game.sessions set gm_at = now() where account_id = $1', [acct]);
    const st = await u.c.get('/api/gm/status'); assert.equal(st.json.gm, false); assert.equal(st.json.mfa.required, true); assert.equal(st.json.mfa.aal, 'aal1');
    const pl = await u.c.get('/api/gm/players'); assert.equal(pl.status, 403); assert.equal(pl.json.error.code, 'gm_mfa_required');
    // set the authenticator up, then sign in as GM with its code
    const en = await u.c.post('/api/gm/mfa/enroll'); assert.equal(en.status, 200, en.text); assert.ok(en.json.secret && /^otpauth:/.test(en.json.uri));
    assert.equal((await u.c.post('/api/gm/mfa/confirm', { factorId: en.json.factorId, code: totp(en.json.secret) === '000000' ? '111111' : '000000' })).json.error.code, 'gm_mfa_denied');
    const cf = await u.c.post('/api/gm/mfa/confirm', { factorId: en.json.factorId, code: totp(en.json.secret) }); assert.equal(cf.status, 200, cf.text); assert.equal(cf.json.aal, 'aal2');
    assert.equal((await u.c.get('/api/gm/players')).status, 200, 'the session is aal2 now');
    // a fresh sign-in is aal1 again: the password alone opens nothing, the code does
    const fresh = new Client(s2.base); assert.equal((await fresh.post('/api/auth/login', { email: u.email, password: u.password })).status, 200);
    assert.equal((await fresh.post('/api/gm/login', { password: GM_PW })).json.error.code, 'gm_mfa_required');
    assert.equal((await fresh.post('/api/gm/login', { password: GM_PW, code: totp(en.json.secret) === '000000' ? '111111' : '000000' })).json.error.code, 'gm_mfa_denied');
    const ok = await fresh.post('/api/gm/login', { password: GM_PW, code: totp(en.json.secret) }); assert.equal(ok.status, 200, ok.text);
    assert.equal((await fresh.get('/api/gm/status')).json.gm, true);
    const k = (await s2.db.query('select kind from game.audit_events where account_id = $1 order by id', [acct])).rows.map((r: any) => r.kind);
    for (const want of ['gm.mfa_refused', 'gm.mfa_enroll_started', 'gm.mfa_enroll_failed', 'gm.mfa_enrolled', 'gm.mfa_verified', 'gm.login']) assert.ok(k.includes(want), want);
    // someone who is not a GM account cannot attach an authenticator through the GM routes (an allow-list is set here)
    s2.app.cfg.gm.accounts = new Set([acct]);
    const v = await signUp(s2); const ve = await v.c.post('/api/gm/mfa/enroll'); assert.equal(ve.status, 403);
  } finally { await s2.close(); }
});

test('config: GM two-factor cannot be turned off in production', () => {
  const base = { NODE_ENV: 'production', PUBLIC_URL: 'https://play.example.test', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'https://auth.example.test', SUPABASE_ANON_KEY: 'k',
    SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
  try { const c = loadConfig(base as any); assert.equal(c.gm.requireMfa, true); } catch (e) { assert.doesNotMatch(String(e), /GM_REQUIRE_MFA/); }
  assert.throws(() => loadConfig(Object.assign({}, base, { GM_REQUIRE_MFA: 'false' }) as any), /GM_REQUIRE_MFA/);
});
