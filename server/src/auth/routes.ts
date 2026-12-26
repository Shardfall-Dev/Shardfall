/* /api/auth/* — registration, email verification, sign-in, sign-out, password recovery, Google / Apple sign-in, re-authentication.
   Errors are generic where a specific one would reveal whether an address has an account: sign-up and "forgot your password" answer
   the same thing at the same moment for every address (auth/even.ts); only what is true of every address is said (the service is
   away, the password is too weak, too many tries from this connection). The rest is in the log and in the e-mail. Redirects only ever go to fixed
   paths on PUBLIC_URL (no caller-supplied redirect targets). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { pkcePair } from './crypto';
import { AuthError, type SupabaseAuth } from './supabase';
import { evenly, until } from './even';
import type { Guests } from './guests';   // playing before signing up
import { signUp, beforeReset, proven, tagOf } from './signup';   // whose password a new account gets
import { Sessions, audit, type SessionRow } from './sessions';
import { fail, setSessionCookie, clearSessionCookie, setFlowCookie, clearFlowCookie, cookieNames, checkMutationOrigin, makeGuards } from './guard';
import type { SuspicionWatch } from '../gm/watch';   // PL-03-06
import { ourAddress, FROM_SAID, type Steps } from '../ops/steps';   // where newcomers stop
import { Captcha, CAPTCHA_TOKEN } from './captcha';   // anticheat audit 2026-12-18: optional Cloudflare Turnstile

export const EMAIL = { type: 'string', minLength: 3, maxLength: 254, pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' } as const;
export const PASSWORD = { type: 'string', minLength: 10, maxLength: 72 } as const;
const DISPLAY = { type: 'string', minLength: 2, maxLength: 32 } as const;
export const PROVIDERS = ['google', 'apple', 'discord'] as const;

export async function providerStatus(cfg: Config, sessions: Sessions) {
  // a provider button shows only when it is enabled here AND in Supabase Auth (where its credentials live)
  let ext: Record<string, boolean> = {}; let reachable = true;
  try { ext = (await sessions.auth.settings()).external || {}; } catch { reachable = false; }
  return { emailPassword: ext.email !== false, google: cfg.oauth.google && !!ext.google, apple: cfg.oauth.apple && !!ext.apple, discord: cfg.oauth.discord && !!ext.discord, authReachable: reachable };
}

export function registerAuthRoutes(app: FastifyInstance, cfg: Config, db: Db, sessions: Sessions, guards: ReturnType<typeof makeGuards>, onSessionsEnded: (ids: string[]) => void, watch: SuspicionWatch | null = null, captcha: Captcha = new Captcha(null), steps: Steps | null = null,
  guests: Guests | null = null, onGuestKept: (accountId: string, old: string | null, now: { id: string; token: string }) => void = () => {}) {
  const callbackUrl = new URL('/api/auth/callback', cfg.publicUrl).toString();
  const home = (state: string, extra: Record<string, string> = {}) => { const u = new URL('/', cfg.publicUrl); u.searchParams.set('online', state); for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v); return u.pathname + u.search; };
  const authLimit = { rateLimit: { max: cfg.rateLimit.authPerMin, timeWindow: '1 minute' } };
  /* before anything is done for an address: is the sign-in service there at all? */
  const serviceUp = async (auth: SupabaseAuth) => { try { await auth.health(); } catch (e) { if (!(e instanceof AuthError) || e.unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable. Try again shortly.'); } };
  const sessionReply = (reply: FastifyReply, created: { token: string; csrf: string; accountId: string }, kind: 'full' | 'recovery' = 'full') => {
    setSessionCookie(cfg, reply, created.token, kind === 'recovery' ? cfg.recoveryTtlMs : cfg.sessionTtlMs);
    guests?.remember(reply, created.accountId);
  };

  /* closed beta (auth/beta.ts): the shared code (none when BETA_CODE is "open"), with the two things a tester accepts; answers with the pass cookie */
  app.post<{ Body: { code?: string; accept: boolean } }>('/api/auth/beta', { config: authLimit, schema: { body: { type: 'object', additionalProperties: false, required: ['accept'], properties: { code: { type: 'string', minLength: 1, maxLength: 100 }, accept: { type: 'boolean' } } } } },
    async (req, reply) => {
      checkMutationOrigin(cfg, req);
      if (!sessions.beta.on) return { ok: true };
      if (!req.body.accept) throw fail(400, 'beta_accept', 'Tick the box: you are 16 or older and know that characters are wiped before launch.');
      await sessions.beta.redeem(req, reply, req.body.code);
      return { ok: true };
    });
  /* play first (auth/guests.ts): a guest's account and session in one press. The page then makes the character as for anybody */
  app.post<{ Body: { accept: boolean; captchaToken?: string; ad?: string; from?: string } }>('/api/auth/guest', { config: authLimit, schema: { body: { type: 'object', additionalProperties: false, required: ['accept'], properties: { accept: { type: 'boolean' }, captchaToken: CAPTCHA_TOKEN, ad: { type: 'string', maxLength: 40 }, from: FROM_SAID } } } },
    async (req, reply) => {
      checkMutationOrigin(cfg, req);
      if (!guests || !guests.on) throw fail(404, 'guest_off', 'There is no guest play here. Make an account with your email.');
      const here = await sessions.lookup(req.cookies[cookieNames(cfg).session]);
      if (here && !here.guest_until) throw fail(409, 'signed_in', 'You are signed in already.');
      if (here) return { ok: true, csrfToken: here.csrf_token, until: here.guest_until };   // pressed twice, or back again: the same guest
      if (!req.body.accept) throw fail(400, 'beta_accept', sessions.beta.on ? 'Tick the box: you are 16 or older and know that characters are wiped before launch.' : 'Tick the box: you are 16 or older.');
      await captcha.check(req.body.captchaToken, req.ip, 'guest');
      const g = await guests.start(req);
      setSessionCookie(cfg, reply, g.token, g.until.getTime() - Date.now() + 86400_000); guests.remember(reply, g.accountId);
      if (steps) await steps.arrived(g.accountId, req, req.body.from);
      if (steps) await steps.guest(g.accountId, req.body.ad);   // waited for, so that the ad is noted before the world is entered
      return { ok: true, csrfToken: g.csrf, until: g.until };
    });
  /* the guest playing in this browser, if any */
  const guestHere = async (req: FastifyRequest) => { const s = await sessions.lookup(req.cookies[cookieNames(cfg).session]); return s && s.guest_until ? s : null; };
  const guestId = (s: SessionRow | null) => s && s.guest_until ? s.account_id : null;
  /* a banned or suspended player tried to sign in from here: no guests from this address for a while */
  const heldOut = (e: unknown, ip: string) => { const id = (e as { accountId?: string }).accountId; if (id && guests) void guests.saw(id, ip); };
  /* after a sign-in over a guest: the guest's account was kept (its running game goes on under the new session), or it stays behind */
  const settle = async (prev: SessionRow | null, now: { accountId: string; sessionId: string; token: string; kept: boolean }) => {
    const same = guestId(prev) === now.accountId;
    if (now.kept) onGuestKept(now.accountId, same ? prev!.id : null, { id: now.sessionId, token: now.token });
    if (guestId(prev) && !same) await sessions.revoke(prev!.id, 'replaced_by_login');
  };
  /* a sign-in that ends without a game account leaves no live session behind at Supabase either */
  const refused = async (s: { access_token: string }, ip: string) => { try { await sessions.from(ip).auth.logout(s.access_token, 'local'); } catch { /* it expires by itself */ } };

  app.post<{ Body: { email: string; password: string; displayName?: string; captchaToken?: string; from?: string } }>('/api/auth/register', { config: authLimit, schema: { body: { type: 'object', additionalProperties: false, required: ['email', 'password'], properties: { email: EMAIL, password: PASSWORD, displayName: DISPLAY, captchaToken: CAPTCHA_TOKEN, from: FROM_SAID } } } },
    async (req, reply) => {
      checkMutationOrigin(cfg, req);
      await captcha.check(req.body.captchaToken, req.ip, 'register');
      // Supabase refuses more than 72 bytes (letters such as é are two): said before anything is done for the address
      if (Buffer.byteLength(req.body.password) > 72) throw fail(400, 'weak_password', 'That password is too long. Choose a shorter one.');
      const auth = sessions.from(req.ip).auth; await serviceUp(auth);   // first, so tries while it is away do not count
      const guest = await guestHere(req);
      const pass = await sessions.beta.needPass(req, !!guest);   // closed beta: no code, no sign-up and no e-mail
      const { verifier, challenge } = await sessions.flowPair('signup', req.cookies[cookieNames(cfg).flow]);
      const flow = await sessions.createFlow('signup', verifier, { provider: 'email', accountId: guest?.account_id, from: steps?.arrival(req, req.body.from).from });
      if (guest && guests) await guests.extend(guest.account_id);
      const refusal = await evenly(cfg.authAnswerMs, async () => {
        try {
          const id = await signUp(auth, { email: req.body.email.trim(), password: req.body.password, displayName: req.body.displayName?.trim(), redirectTo: callbackUrl, verifier, challenge }, req.log);
          // for an address already registered Supabase answers a made-up id: its row is never used and is swept after 7 days
          if (pass && id) await sessions.beta.remember(id, pass);
          if (guest && guests && id) await guests.claim(guest.account_id, id, tagOf(verifier));
        } catch (e) {
          // these three Supabase decides before it looks at the address
          if (e instanceof AuthError && (e.code === 'weak_password' || !e.unavailable && /password/i.test(e.message))) return fail(400, 'weak_password', 'Choose a stronger password (at least 10 characters, not a common one).');
          if (e instanceof AuthError && e.code === 'over_request_rate_limit') return fail(429, 'rate_limited', 'Too many attempts. Wait a minute and try again.');
          if (e instanceof AuthError && e.code === 'signup_disabled') return fail(403, 'signup_disabled', 'New accounts are closed right now.');
          // everything else can depend on the address (an e-mail a minute, an e-mail that could not be sent): only logged
          req.log.warn({ code: (e as AuthError).code, reason: (e as Error).message }, 'signup not finished by the auth service');
        }
        return null;
      });
      if (refusal) { if (pass) sessions.beta.notSent(); throw refusal; }
      setFlowCookie(cfg, reply, flow);
      if (steps && !ourAddress(req.body.email)) steps.visit('signup', req, null, req.body.from);
      return { ok: true, message: 'If this address can be used, a confirmation email is on its way. Open the link in this browser to finish.' };
    });

  app.post<{ Body: { email: string; password: string; captchaToken?: string } }>('/api/auth/login', { config: authLimit, schema: { body: { type: 'object', additionalProperties: false, required: ['email', 'password'], properties: { email: EMAIL, password: { type: 'string', minLength: 1, maxLength: 72 }, captchaToken: CAPTCHA_TOKEN } } } },
    async (req, reply) => {
      checkMutationOrigin(cfg, req);
      await captcha.check(req.body.captchaToken, req.ip, 'login');
      let s; const t0 = Date.now();
      try { s = await sessions.from(req.ip).auth.signInWithPassword(req.body.email.trim(), req.body.password); }
      catch (e) {
        const ae = e as AuthError;
        if (ae.unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable. Try again shortly.');
        if (ae.status === 429) throw fail(429, 'rate_limited', 'Too many attempts. Wait a minute and try again.');
        // one answer, whatever the reason
        if (ae.code !== 'email_not_confirmed') { await audit(db, null, 'login.failed', {}); if (watch) watch.signInFailed(req.ip); }   // PL-03-06: many failures from one address
        await until(t0, cfg.authAnswerMs / 2);
        throw fail(401, 'invalid_credentials', 'The email or password is not right. New here? Open the link in the email we sent you first.');
      }
      const prev = await sessions.lookup(req.cookies[cookieNames(cfg).session]); if (prev && !prev.guest_until) await sessions.revoke(prev.id, 'replaced_by_login');   // a guest's ends only once this sign-in went through
      let created;
      const guest = guests ? await guests.guestOf(s.user.id, s.user.user_metadata?.signup, guestId(prev)) : null;
      try { created = await sessions.create(s, 'full', { ...sessions.beta.newcomer(req), guest }); } catch (e) { if (/^beta_/.test((e as any).code)) await refused(s, req.ip); heldOut(e, req.ip); throw e; }
      await settle(prev, created);
      if (created.made && steps) { await steps.arrived(created.accountId, req, null); void steps.account('account', created.accountId); }   // the link was opened in another browser: the site is not known
      if (sessions.beta.on) sessions.beta.clear(reply);
      sessionReply(reply, created);
      return { ok: true, csrfToken: created.csrf, kept: created.kept };
    });

  app.post('/api/auth/logout', { preHandler: guards.requireSession({ allowRecovery: true, guest: true }) }, async (req, reply) => {
    const s = req.sess!;
    if (!s.guest_until) try { await sessions.from(req.ip).auth.logout(await sessions.from(req.ip).accessToken(s.id), 'local'); } catch (e) { req.log.info({ code: (e as AuthError).code }, 'provider logout failed (session revoked here anyway)'); }
    await sessions.revoke(s.id, 'logout'); await audit(db, s.account_id, 'session.logout', {});
    clearSessionCookie(cfg, reply); onSessionsEnded([s.id]);
    return { ok: true };
  });

  app.post('/api/auth/logout-all', { preHandler: guards.requireSession() }, async (req, reply) => {
    const s = req.sess!;
    try { await sessions.from(req.ip).auth.logout(await sessions.from(req.ip).accessToken(s.id), 'global'); } catch (e) { req.log.info({ code: (e as AuthError).code }, 'provider global logout failed'); }
    const ids = await sessions.revokeAll(s.account_id, 'logout_all'); await audit(db, s.account_id, 'session.logout_all', { count: ids.length });
    clearSessionCookie(cfg, reply); onSessionsEnded(ids);
    return { ok: true, ended: ids.length };
  });

  app.post<{ Body: { email: string; captchaToken?: string } }>('/api/auth/recover', { config: authLimit, schema: { body: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: EMAIL, captchaToken: CAPTCHA_TOKEN } } } },
    async (req, reply) => {
      checkMutationOrigin(cfg, req);
      await captcha.check(req.body.captchaToken, req.ip, 'recover');
      const auth = sessions.from(req.ip).auth; await serviceUp(auth);
      sessions.beta.countReset(req);
      const { verifier, challenge } = await sessions.flowPair('recovery', req.cookies[cookieNames(cfg).flow]);
      const flow = await sessions.createFlow('recovery', verifier, { provider: 'email' });
      await evenly(cfg.authAnswerMs, async () => {
        try { await beforeReset(auth, req.body.email.trim(), verifier, req.log); await auth.recover(req.body.email.trim(), callbackUrl, challenge); }
        catch (e) { req.log.warn({ code: (e as AuthError).code }, 'recover not finished by the auth service'); }
      });
      setFlowCookie(cfg, reply, flow);
      return { ok: true, message: 'If an account uses this address, a reset link is on its way. Open it in this browser.' };
    });

  /* set a new password: from a recovery session, or from a full session that signed in within the last few minutes */
  app.post<{ Body: { password: string } }>('/api/auth/password', { config: authLimit, preHandler: guards.requireSession({ allowRecovery: true }), schema: { body: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: PASSWORD } } } },
    async (req, reply) => {
      const s = req.sess!;
      if (s.kind !== 'recovery' && !sessions.recentlyAuthenticated(s)) throw fail(403, 'reauth_required', 'Confirm it is you: enter your current password again.');
      try { await sessions.from(req.ip).auth.updateUser(await sessions.from(req.ip).accessToken(s.id), { password: req.body.password }); }
      catch (e) {
        const ae = e as AuthError; if (ae.unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable. Try again shortly.');
        if (ae.code === 'same_password') throw fail(400, 'same_password', 'Choose a password you have not used here before.');
        throw fail(400, 'weak_password', 'Choose a stronger password (at least 10 characters, not a common one).');
      }
      // every other session of this account ends; this browser gets a fresh full session id
      const ended = await sessions.revokeAll(s.account_id, 'password_changed', s.id); onSessionsEnded(ended);
      const tokens = await sessions.from(req.ip).auth.refresh((sessions.decTokens((await db.query('select provider_tokens from game.sessions where id=$1', [s.id])).rows[0].provider_tokens)).refresh_token);
      await sessions.revoke(s.id, 'rotated');
      const created = await sessions.create(tokens, 'full'); sessionReply(reply, created);
      await audit(db, s.account_id, 'account.password_changed', { via: s.kind });
      return { ok: true, csrfToken: created.csrf };
    });

  /* re-authentication for sensitive actions (linking, unlinking, email change, deletion): the current password */
  app.post<{ Body: { password: string } }>('/api/auth/reauth', { config: authLimit, preHandler: guards.requireSession(), schema: { body: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: { type: 'string', minLength: 1, maxLength: 72 } } } } },
    async (req) => {
      const s = req.sess!;
      const user = await sessions.from(req.ip).auth.getUser(await sessions.from(req.ip).accessToken(s.id));
      if (!user.email) throw fail(400, 'no_password', 'This account signs in with Google or Apple: confirm with that instead.');
      try { const fresh = await sessions.from(req.ip).auth.signInWithPassword(user.email, req.body.password); if (fresh.user.id !== s.auth_subject) throw new Error('user mismatch'); await sessions.replaceTokens(s.id, fresh); }
      catch (e) { if ((e as AuthError).unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable.'); await audit(db, s.account_id, 'reauth.failed', {}); throw fail(401, 'invalid_credentials', 'That password is not right.'); }
      await sessions.markAuthenticated(s.id); await audit(db, s.account_id, 'reauth.ok', { method: 'password' });
      return { ok: true };
    });

  /* Google / Apple: start (a top-level navigation). 404 when the provider is not configured. */
  app.get<{ Params: { provider: string }; Querystring: { keep?: string; from?: string } }>('/api/auth/oauth/:provider', { config: authLimit }, async (req, reply) => {
    const p = req.params.provider; if (!(PROVIDERS as readonly string[]).includes(p)) throw fail(404, 'unknown_provider', 'Unknown sign-in provider.');
    const st = await providerStatus(cfg, sessions.from(req.ip)); if (!(st as any)[p]) throw fail(404, 'provider_disabled', 'This sign-in option is not available.');
    const { verifier, challenge } = pkcePair();
    const keep = req.query.keep ? guestId(await sessions.lookup(req.cookies[cookieNames(cfg).session])) : null;   // a guest keeping the character
    const flow = await sessions.createFlow('oauth', verifier, { provider: p, from: steps?.arrival(req, String(req.query.from || '').slice(0, 80)).from, ...(keep ? { accountId: keep } : {}) });
    setFlowCookie(cfg, reply, flow);
    return reply.redirect(sessions.from(req.ip).auth.authorizeUrl(p, callbackUrl, challenge), 303);
  });

  /* re-authentication or identity linking through a provider (for accounts without a password, or to add Google / Apple) */
  app.post<{ Params: { provider: string; purpose: string } }>('/api/auth/oauth/:provider/:purpose', { config: authLimit, preHandler: guards.requireSession() }, async (req, reply) => {
    const { provider: p, purpose } = req.params;
    if (!(PROVIDERS as readonly string[]).includes(p) || !['link', 'reauth'].includes(purpose)) throw fail(404, 'not_found', 'Not found.');
    const st = await providerStatus(cfg, sessions.from(req.ip)); if (!(st as any)[p]) throw fail(404, 'provider_disabled', 'This sign-in option is not available.');
    const s = req.sess!;
    if (purpose === 'link') await guards.requireRecentAuth(req);
    const { verifier, challenge } = pkcePair();
    const flow = await sessions.createFlow(purpose as 'link' | 'reauth', verifier, { provider: p, accountId: s.account_id, sessionId: s.id });
    setFlowCookie(cfg, reply, flow);
    const url = purpose === 'link' ? (await sessions.from(req.ip).auth.linkIdentityUrl(await sessions.from(req.ip).accessToken(s.id), p, callbackUrl, challenge)).url : sessions.from(req.ip).auth.authorizeUrl(p, callbackUrl, challenge);
    return { ok: true, url };
  });

  /* the one callback: email confirmation, password recovery, provider sign-in, linking and re-authentication */
  app.get<{ Querystring: Record<string, string> }>('/api/auth/callback', { config: authLimit }, async (req, reply) => {
    const q = req.query || {};
    const flowId = req.cookies[cookieNames(cfg).flow];
    // an old link, voided by a newer e-mail: the flow stays, so the newer link still works in this browser
    if (q.error_code === 'otp_expired') return reply.redirect(home('signin', { auth_error: 'link_expired' }), 303);
    clearFlowCookie(cfg, reply);
    if (q.error || q.error_code) {
      if (flowId) await sessions.takeFlow(flowId);
      const code = q.error === 'access_denied' ? 'cancelled' : /expired/i.test(q.error_description || q.error_code || '') ? 'link_expired' : 'failed';
      return reply.redirect(home('signin', { auth_error: code }), 303);
    }
    const authCode = typeof q.code === 'string' && /^[A-Za-z0-9\-_.]{8,256}$/.test(q.code) ? q.code : null;
    const flow = await sessions.takeFlow(flowId);
    if (!authCode || !flow) {
      // opened in another browser, opened twice, or older than an hour: an email link has still confirmed the address
      return reply.redirect(home('signin', { auth_notice: authCode ? 'open_in_same_browser' : 'link_invalid' }), 303);
    }
    let s;
    try { s = await sessions.from(req.ip).auth.exchangeCode(authCode, flow.verifier); }
    catch (e) { req.log.warn({ code: (e as AuthError).code }, 'code exchange failed');
      if (flow.kind === 'signup' && sessions.auth.hasServiceKey && !(e as AuthError).unavailable) return reply.redirect(home('signin', { auth_notice: 'open_in_same_browser' }), 303);   // the link of another sign-up for this address: it is confirmed all the same
      return reply.redirect(home('signin', { auth_error: (e as AuthError).unavailable ? 'unavailable' : 'link_expired' }), 303); }
    if (flow.kind === 'link' || flow.kind === 'reauth') {
      const acct = (await db.query('select auth_subject from game.accounts where id = $1', [flow.accountId])).rows[0];
      const sessOk = flow.sessionId && (await db.query('select 1 from game.sessions where id = $1 and revoked_at is null', [flow.sessionId])).rowCount;
      if (!acct || !sessOk || acct.auth_subject !== s.user.id) { await audit(db, flow.accountId, flow.kind + '.mismatch', { provider: flow.provider }); return reply.redirect(home('account', { auth_error: 'different_account' }), 303); }
      await sessions.replaceTokens(flow.sessionId!, s);
      if (flow.kind === 'reauth') await sessions.markAuthenticated(flow.sessionId!);
      await audit(db, flow.accountId, flow.kind === 'link' ? 'identity.linked' : 'reauth.ok', { provider: flow.provider });
      return reply.redirect(home('account', flow.kind === 'link' ? { linked: flow.provider || '' } : { reauth: 'ok' }), 303);
    }
    const prev = await sessions.lookup(req.cookies[cookieNames(cfg).session]); if (prev && !prev.guest_until) await sessions.revoke(prev.id, 'replaced_by_login');   // a guest's ends only once this sign-in went through
    let kind: 'full' | 'recovery' = 'full';
    try { const p = await proven(sessions.from(req.ip).auth, flow.kind, flow.verifier, s); s.user = p.user; if (p.choose) kind = 'recovery'; }
    catch (e) { req.log.warn({ code: (e as AuthError).code }, 'callback: the earlier password could not be ended'); return reply.redirect(home('signin', { auth_error: (e as AuthError).unavailable ? 'unavailable' : 'failed' }), 303); }
    let created;
    /* the guest who becomes this player: the one who asked for this e-mail or pressed Keep, or (a reset link) whoever's sign-up it was */
    const guest = flow.kind === 'recovery' ? guests && await guests.guestOf(s.user.id, s.user.user_metadata?.signup, guestId(prev), true) : flow.accountId;
    if (flow.kind === 'oauth' && guest && (await db.query('select 1 from game.accounts where auth_subject = $1', [s.user.id])).rowCount) {   // that Google or Discord has an account already: the guest is not dropped for it
      await refused(s, req.ip); return reply.redirect(home('roster', { auth_error: 'guest_has_account' }), 303);
    }
    try { created = await sessions.create(s, kind, { ...sessions.beta.newcomer(req), guest }); } catch (e) { const c = (e as AuthError).code; heldOut(e, req.ip);
      if (/^beta_/.test(c)) { await refused(s, req.ip); return reply.redirect(home('signin', { auth_error: c }), 303); }
      return reply.redirect(home('signin', { auth_error: c === 'account_banned' || c === 'account_suspended' ? c : 'account_unavailable' }), 303); }   // PL-11-01
    if (created.made && steps) { await steps.arrived(created.accountId, req, flow.from); void steps.account('account', created.accountId); }
    await settle(prev, created);
    if (sessions.beta.on) sessions.beta.clear(reply);
    sessionReply(reply, created, kind);
    if (kind === 'recovery' && flow.kind === 'signup') return reply.redirect(home('reset', { auth_notice: 'choose_password' }), 303);
    return reply.redirect(home(kind === 'recovery' ? 'reset' : created.kept ? 'kept' : flow.kind === 'signup' ? 'verified' : 'roster'), 303);
  });
}
