/* /api/gm/* — Game Master v1 (v0.44).
   A GM is a signed-in account whose current session has entered the GM password. The server checks it against
   GM_PASSWORD_HASH (salted scrypt, a host secret; see gm/password.ts and docs/server/GAME_MASTER.md). Nothing about the
   password is in the repository, the database or the browser build.
   - GM is off (404) unless GM_PASSWORD_HASH is set. GM_ACCOUNT_IDS limits it to those accounts (required in production: config refuses to start without it).
   - Elevation lasts GM_SESSION_MINUTES (default 120), ends at sign-out, and never carries over to a new session.
   - Attempts are rate limited per IP (GM_LOGIN_ATTEMPTS_PER_15_MINUTES, default 5) and every attempt and GM action is audited.
   - Wrong password, account not allowed and GM off for this account all answer the same generic error.
   GM tools in this phase are what the server simulates today (the presence lobby): who is online, a server-wide notice, and
   removing a character from the realm. In-world GM powers (teleport, spawn, items) come with server-authoritative gameplay.
   MP-09-02: every route needs a permission of the GM's role (gm/roles.ts: observer reads, moderator also notices and kicks,
   admin also compensates), refused 403 gm_forbidden otherwise; compensations (gm/commands.ts) also need a fresh GM sign-in.
   SBX-8: live events in the world (gm/eventroutes.ts): moderators run them ('event'); event chests and loot need an admin.
   PL-11-02: with GM_REQUIRE_MFA (always on in production) every GM route, the GM sign-in included, needs the session at Supabase
   assurance level aal2: a code from the GM's authenticator app (TOTP) verified in this session. The GM sign-in takes the code
   with the password and steps the session up; /api/gm/mfa/enroll + /confirm set the authenticator up (an allowed account that
   signed in again recently). Without aal2 nothing GM works: no token, no factor or an unreachable provider all refuse (fail closed).
   PL-11-01: bans, suspensions and mutes (gm/sanctions.ts). */
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { audit, type Sessions } from '../auth/sessions';
import { fail, type makeGuards } from '../auth/guard';
import type { Gateway } from '../realtime/gateway';
import { verifyGmPassword } from './password';
import { auditSupply } from '../world/ledger';
import { roleOf, can, permissionsOf, type GmPermission } from './roles';
import { registerPageRoutes, type HelpPages } from './pages';
import { registerNoticeRoutes } from './notices';   // UOR-9b
import { registerHeraldRoutes } from './heralds';   // SBX-7
import { registerGuideRoutes, type GuideBook } from './guides';   // UOR-9c
import { registerEventRoutes } from './eventroutes';   // SBX-8: live events
import { registerSanctionRoutes } from './sanctions';   // PL-11-01: bans, suspensions, mutes
import { registerSuspicionRoutes } from './suspicions';   // PL-03-06: the suspicious-activity log
import type { Steps } from '../ops/steps';   // where newcomers stop
import { AuthError } from '../auth/supabase';
import { GRANT_SCHEMA, REVOKE_SCHEMA, cleanReason, gmKey, normalise, fingerprint, type GmCmd } from './commands';

export function registerGmRoutes(app: FastifyInstance, cfg: Config, db: Db, sessions: Sessions, guards: ReturnType<typeof makeGuards>, gateway: Gateway, realms: () => string[] = () => [], pages?: HelpPages, guides?: GuideBook, steps?: Steps) {
  const enabled = () => !!cfg.gm.hash;
  const off = () => fail(404, 'not_found', 'Not found.');
  const requireGm = async (req: any) => {
    if (!enabled()) throw off();
    if (!req.sess || !sessions.isGm(req.sess)) throw fail(403, 'gm_required', 'Game Master sign-in required.');
    if (cfg.gm.requireMfa && (await sessions.from(req.ip).aal(req.sess.id)) !== 'aal2') {   // PL-11-02: fail closed
      await audit(db, req.sess.account_id, 'gm.mfa_refused', { url: String(req.url).slice(0, 120) });
      throw fail(403, 'gm_mfa_required', 'Enter the code from your authenticator app to use Game Master tools.');
    }
  };
  /* PL-11-02: step this session up to aal2 with a TOTP code of the account's verified factor; returns a refusal code or null */
  const stepUp = async (req: { ip: string }, s: any, code: string): Promise<string | null> => {
    try {
      const tok = await sessions.from(req.ip).accessToken(s.id);
      const u = await sessions.from(req.ip).auth.getUser(tok);
      const f = (u.factors || []).find(x => x.status === 'verified' && (x.factor_type || 'totp') === 'totp');
      if (!f) return 'gm_mfa_setup';
      const ch = await sessions.from(req.ip).auth.mfaChallenge(tok, f.id);
      const out = await sessions.from(req.ip).auth.mfaVerify(tok, f.id, ch.id, code);
      if (!out.user || out.user.id !== s.auth_subject) return 'gm_mfa_denied';
      await sessions.replaceTokens(s.id, out);
      return null;
    } catch (e) { return e instanceof AuthError && e.unavailable ? 'auth_unavailable' : 'gm_mfa_denied'; }
  };
  const MFA_WHY: Record<string, [number, string]> = {
    gm_mfa_required: [403, 'Enter the code from your authenticator app as well.'],
    gm_mfa_setup: [403, 'Set up an authenticator app for this account first (Set up authenticator).'],
    gm_mfa_denied: [403, 'That authenticator code is not right, or it has expired.'],
    auth_unavailable: [503, 'The sign-in service is unreachable. Try again shortly.'],
  };
  const role = (req: any) => roleOf(cfg.gm, req.sess!.account_id);
  const need = (p: GmPermission) => async (req: any) => {
    if (!can(role(req), p)) { await audit(db, req.sess!.account_id, 'gm.forbidden', { need: p, role: role(req), url: String(req.url).slice(0, 120) }); throw fail(403, 'gm_forbidden', 'Your Game Master role cannot do that.'); }
  };
  const pre = (p: GmPermission) => [guards.requireSession(), requireGm, need(p)];
  registerNoticeRoutes(app, db, gateway, realms, pre);   // UOR-9b: read and remove notices
  registerHeraldRoutes(app, db, gateway, realms, pre);   // SBX-7: read and remove the criers' adverts
  if (pages) registerPageRoutes(app, db, pages, gateway, pre);   // MP-08d: the help queue (gm/pages.ts)
  if (guides) registerGuideRoutes(app, db, guides, gateway, pre);   // UOR-9c: Greenhand guides (gm/guides.ts)

  app.get('/api/gm/status', { preHandler: guards.requireSession() }, async req => {
    if (!enabled()) throw off();
    const s = req.sess!; const on = sessions.isGm(s);
    const r = on ? roleOf(cfg.gm, s.account_id) : null;
    const aal = cfg.gm.requireMfa ? await sessions.from(req.ip).aal(s.id) : null;
    const mfaOk = !cfg.gm.requireMfa || aal === 'aal2';
    return { gm: on && mfaOk, until: on && mfaOk ? new Date(new Date(s.gm_at!).getTime() + cfg.gm.sessionMs).toISOString() : null, role: on && mfaOk ? r : null, can: on && mfaOk ? permissionsOf(r) : [],
      mfa: { required: cfg.gm.requireMfa, aal } };   // PL-11-02
  });

  let hashing = false;   // PL-05-02: one GM password check at a time
  app.post<{ Body: { password: string; code?: string } }>('/api/gm/login', {
    preHandler: guards.requireSession(),
    config: { rateLimit: { max: cfg.gm.loginPerWindow, timeWindow: '15 minutes' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: { type: 'string', minLength: 1, maxLength: 256 }, code: { type: 'string', pattern: '^[0-9]{6}$' } } } },
  }, async req => {
    if (!enabled()) throw off();
    const s = req.sess!;
    const allowed = !cfg.gm.accounts || cfg.gm.accounts.has(s.account_id);
    const watchFail = (extra: Record<string, unknown>) => { if (gateway.watch) gateway.watch.note('gm_signin_failed', s.account_id, 1, { accountId: s.account_id }, Object.assign({ allowed }, extra)); };   // PL-03-06
    /* PL-05-02: the hash is a 128 MiB scrypt. An account off the allow-list is refused without one (the timing tells it only that
       it is not a Game Master), and one hash runs at a time: parallel guesses from any number of accounts and addresses cannot
       fill the server's memory or its thread pool (sign-ins and file reads share it) */
    if (!allowed) { watchFail({}); await audit(db, s.account_id, 'gm.login_failed', { allowed }); throw fail(403, 'gm_denied', 'That Game Master password is not right.'); }
    if (hashing) throw fail(429, 'gm_busy', 'A Game Master sign-in is already being checked. Try again in a moment.');
    hashing = true;
    let ok: boolean; try { ok = await verifyGmPassword(req.body.password, cfg.gm.hash); } finally { hashing = false; }
    if (!ok) { watchFail({}); await audit(db, s.account_id, 'gm.login_failed', { allowed }); throw fail(403, 'gm_denied', 'That Game Master password is not right.'); }
    if (cfg.gm.requireMfa && (await sessions.from(req.ip).aal(s.id)) !== 'aal2') {   // PL-11-02: the password is right; now the authenticator code
      const why = req.body.code ? await stepUp(req, s, req.body.code) : 'gm_mfa_required';
      const still = why || (await sessions.from(req.ip).aal(s.id)) !== 'aal2' ? (why || 'gm_mfa_denied') : null;
      if (still) { if (still === 'gm_mfa_denied') watchFail({ mfa: still });   // a wrong code (not a missing one or an authenticator not set up yet)
        await audit(db, s.account_id, 'gm.login_failed', { allowed, mfa: still }); const [st, msg] = MFA_WHY[still]; throw fail(st, still, msg); }
      await audit(db, s.account_id, 'gm.mfa_verified', {});
    }
    await sessions.setGm(s.id, true); await audit(db, s.account_id, 'gm.login', { role: roleOf(cfg.gm, s.account_id), mfa: cfg.gm.requireMfa ? 'aal2' : 'off' });
    req.log.info({ account: s.account_id }, 'game master signed in');
    const r = roleOf(cfg.gm, s.account_id);
    return { gm: true, until: new Date(Date.now() + cfg.gm.sessionMs).toISOString(), role: r, can: permissionsOf(r) };
  });

  app.post('/api/gm/logout', { preHandler: guards.requireSession() }, async req => {
    if (!enabled()) throw off();
    await sessions.setGm(req.sess!.id, false); await audit(db, req.sess!.account_id, 'gm.logout', {});
    gateway.gmHide(req.sess!.account_id, false);   // SBX-8: leaving GM shows a character left unseen
    return { gm: false };
  });

  /* PL-11-02: set up the authenticator (TOTP) of an allowed GM account. Needs a recent sign-in (account password again), so a
     stolen session cookie alone cannot attach the thief's authenticator. Old unfinished set-ups are removed first. */
  const allowedGm = async (req: any) => {
    if (!enabled()) throw off();
    if (roleOf(cfg.gm, req.sess!.account_id) === null) { await audit(db, req.sess!.account_id, 'gm.mfa_enroll_refused', {}); throw fail(403, 'gm_denied', 'This account is not a Game Master account.'); }
  };
  app.post('/api/gm/mfa/enroll', { preHandler: [guards.requireSession(), allowedGm, guards.requireRecentAuth] }, async req => {
    const s = req.sess!;
    try {
      const tok = await sessions.from(req.ip).accessToken(s.id), u = await sessions.from(req.ip).auth.getUser(tok);
      for (const f of u.factors || []) if (f.status !== 'verified') await sessions.from(req.ip).auth.mfaUnenroll(tok, f.id).catch(() => undefined);
      const f = await sessions.from(req.ip).auth.mfaEnroll(tok, 'Anniabreen GM ' + new Date().toISOString().slice(0, 16));
      await audit(db, s.account_id, 'gm.mfa_enroll_started', { factor: f.id });
      return { factorId: f.id, secret: f.totp?.secret, uri: f.totp?.uri, qr: f.totp?.qr_code };
    } catch (e) {
      if (e instanceof AuthError && e.unavailable) throw fail(503, 'auth_unavailable', MFA_WHY.auth_unavailable[1]);
      req.log.warn({ code: (e as AuthError).code }, 'mfa enroll refused'); await audit(db, s.account_id, 'gm.mfa_enroll_refused', { code: (e as AuthError).code });
      throw fail(409, 'mfa_enroll_refused', 'The authenticator could not be set up (an account that already has one must enter its code first).');
    }
  });
  app.post<{ Body: { factorId: string; code: string } }>('/api/gm/mfa/confirm', {
    preHandler: [guards.requireSession(), allowedGm],
    config: { rateLimit: { max: cfg.gm.loginPerWindow, timeWindow: '15 minutes' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['factorId', 'code'], properties: { factorId: { type: 'string', format: 'uuid' }, code: { type: 'string', pattern: '^[0-9]{6}$' } } } },
  }, async req => {
    const s = req.sess!;
    try {
      const tok = await sessions.from(req.ip).accessToken(s.id);
      const ch = await sessions.from(req.ip).auth.mfaChallenge(tok, req.body.factorId);
      const out = await sessions.from(req.ip).auth.mfaVerify(tok, req.body.factorId, ch.id, req.body.code);
      if (!out.user || out.user.id !== s.auth_subject) throw new AuthError(403, 'mismatch', 'user mismatch');
      await sessions.replaceTokens(s.id, out);
    } catch (e) {
      if (e instanceof AuthError && e.unavailable) throw fail(503, 'auth_unavailable', MFA_WHY.auth_unavailable[1]);
      await audit(db, s.account_id, 'gm.mfa_enroll_failed', { factor: req.body.factorId }); throw fail(403, 'gm_mfa_denied', MFA_WHY.gm_mfa_denied[1]);
    }
    await audit(db, s.account_id, 'gm.mfa_enrolled', { factor: req.body.factorId });
    return { ok: true, aal: await sessions.from(req.ip).aal(s.id) };
  });

  registerSanctionRoutes(app, cfg, db, sessions, gateway, pre);   // PL-11-01
  registerSuspicionRoutes(app, db, gateway.watch, pre);   // PL-03-06
  if (steps) app.get<{ Querystring: { days?: number } }>('/api/gm/steps', { preHandler: pre('read'), schema: { querystring: { type: 'object', additionalProperties: false, properties: { days: { type: 'integer', minimum: 1, maximum: 60 } } } } },
    async req => steps.report(req.query.days || 14));

  app.get('/api/gm/players', { preHandler: pre('read') }, async () => ({ players: gateway.gmPlayers(), stats: gateway.stats() }));

  /* MP-02-04: the economy audit (read-only): sources and sinks by category, the supply the journal accounts for against the
     gold that exists, and any holder whose gold the journal does not explain (docs/server/ECONOMY_LEDGER.md) */
  app.get('/api/gm/economy', { preHandler: pre('read') }, async req => {
    const out = []; for (const r of realms()) out.push(await auditSupply(db, r));
    await audit(db, req.sess!.account_id, 'gm.economy_audit', { realms: out.length });
    return { realms: out };
  });

  /* MP-02-05: stored items set aside at load because they no longer fit the rules (newest first; read-only). Restoring or
     replacing one is a GM decision made by hand; docs/server/ITEM_INTEGRITY.md */
  app.get<{ Querystring: { limit?: string } }>('/api/gm/quarantine', { preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { limit: { type: 'string', pattern: '^[1-9][0-9]{0,2}$' } } } } },
  async req => {
    const lim = Math.min(500, Number(req.query.limit) || 100);   // query strings are not coerced (app.ts ajv)
    const r = await db.query(`select q.id, q.item_id, q.character_id, c.name as character_name, q.realm_id, q.container, q.slot, q.item_def, q.qty, q.props, q.reason, q.quarantined_at
      from game.item_quarantine q left join game.characters c on c.id = q.character_id order by q.quarantined_at desc, q.id desc limit $1`, [lim]);
    const total = Number((await db.query('select count(*) as n from game.item_quarantine')).rows[0].n);
    await audit(db, req.sess!.account_id, 'gm.quarantine_read', { rows: r.rowCount });
    return { total, items: r.rows.map((x: any) => ({ id: Number(x.id), itemId: x.item_id, characterId: x.character_id, characterName: x.character_name, realm: x.realm_id,
      container: x.container, slot: x.slot, itemDef: x.item_def, qty: x.qty, props: x.props, reason: x.reason, at: x.quarantined_at })) };
  });

  app.post<{ Body: { text: string } }>('/api/gm/broadcast', { preHandler: pre('notice'),
    schema: { body: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: 240 } } } } },
  async req => {
    const text = req.body.text.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) throw fail(400, 'bad_request', 'Write a message first.');
    const sent = gateway.gmNotice(text); await audit(db, req.sess!.account_id, 'gm.broadcast', { text, sent });
    return { sent };
  });

  /* Hearthwake (the winter event, shared/hearthwake.js): read the realm's mode, or force it on / off / back to the calendar */
  app.get('/api/gm/hearthwake', { preHandler: pre('read') }, async () => gateway.hearthwake());
  app.post<{ Body: { mode: 'auto' | 'on' | 'off' } }>('/api/gm/hearthwake', { preHandler: pre('notice'),
    schema: { body: { type: 'object', additionalProperties: false, required: ['mode'], properties: { mode: { type: 'string', enum: ['auto', 'on', 'off'] } } } } },
  async req => {
    const r = gateway.gmHearthwake(req.body.mode); await audit(db, req.sess!.account_id, 'gm.hearthwake', { mode: r.mode, on: r.on });
    return r;
  });

  app.post<{ Body: { characterId: string } }>('/api/gm/kick', { preHandler: pre('kick'),
    schema: { body: { type: 'object', additionalProperties: false, required: ['characterId'], properties: { characterId: { type: 'string', format: 'uuid' } } } } },
  async req => {
    const done = gateway.gmKick(req.body.characterId); if (!done) throw fail(404, 'not_found', 'That character is not online.');
    await audit(db, req.sess!.account_id, 'gm.kick', { characterId: req.body.characterId });
    return { kicked: true };
  });

  /* ---------- MP-09-02: a character's items, compensations and their log ---------- */
  /* the character a Game Master names (the panel's "give back a lost item"): the exact name, any case */
  app.get<{ Querystring: { name: string } }>('/api/gm/characters', { preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string', minLength: 1, maxLength: 40 } } } } },
  async req => {
    const r = await db.query('select id, name from game.characters where lower(name) = lower($1) and deleted_at is null order by created_at limit 2', [req.query.name]);
    if (r.rowCount !== 1) throw fail(404, 'not_found', r.rowCount ? 'More than one character has that name.' : 'No character has that name.');
    return { characterId: r.rows[0].id as string, name: r.rows[0].name as string };
  });
  app.get<{ Params: { id: string } }>('/api/gm/characters/:id/items', { preHandler: pre('read'),
    schema: { params: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', format: 'uuid' } } } } },
  async req => {
    const r = await gateway.gmItems(req.params.id); if (!r) throw fail(404, 'not_found', 'No such character.');
    await audit(db, req.sess!.account_id, 'gm.items_read', { characterId: r.characterId });
    return r;
  });

  /* compensations: typed (a closed schema per op), the role's 'compensate', a GM sign-in within GM_ADMIN_FRESH_MINUTES, a
     request id applied once (in flight here, done in this process, or already in the journal), audited when asked and done */
  const inflight = new Set<string>();
  const done = new Map<string, { tx: string; fp: string; saved: boolean }>();   // this process's (the journal answers after a restart)
  const fresh = async (req: any) => {
    const at = req.sess!.gm_at ? new Date(req.sess!.gm_at).getTime() : 0;
    if (Date.now() - at > cfg.gm.adminFreshMs) { await audit(db, req.sess!.account_id, 'gm.command.refused', { code: 'gm_reauth', url: String(req.url).slice(0, 120) }); throw fail(403, 'gm_reauth', 'Sign in as Game Master again to change what a character holds.'); }
  };
  const compensate = async (req: any, raw: GmCmd) => {
    const cmd = normalise(raw), acct = req.sess!.account_id as string, r = role(req)!, key = cmd.requestId, charId = cmd.characterId, fp = fingerprint(cmd);
    const refuse = async (status: number, code: string, why: string, extra: Record<string, unknown> = {}) => {
      await audit(db, acct, 'gm.command.refused', Object.assign({ role: r, op: cmd.op, characterId: charId, requestId: key, code, why }, extra));
      return fail(status, code, why);
    };
    const replay = async (tx: string, saved: boolean) => { await audit(db, acct, 'gm.command.replayed', { role: r, op: cmd.op, characterId: charId, requestId: key, tx, saved }); return { done: true, replayed: true, tx, saved }; };
    const mem = done.get(key);
    if (mem) { if (mem.fp !== fp) throw await refuse(409, 'request_id_used', 'That request id was used for another command.'); return replay(mem.tx, mem.saved || !!(await db.query('select 1 from game.econ_journal where tx_id = $1', [mem.tx])).rowCount); }
    if (inflight.has(key)) throw await refuse(409, 'in_progress', 'That command is still being applied.');
    inflight.add(key);
    try {
      /* the journal answers after a restart: the same id for anything else (any character, any item) is refused */
      const prev = (await db.query(`select tx_id, detail->>'cmd' as fp from game.econ_journal where request_id = $1 and op like 'gm.%' limit 1`, [gmKey(key)])).rows[0];
      if (prev) { if (prev.fp !== fp) throw await refuse(409, 'request_id_used', 'That request id was used for another command.'); return replay(prev.tx_id, true); }
      if (cmd.compensates && !(await db.query('select 1 from game.econ_journal where tx_id = $1', [cmd.compensates])).rowCount) throw await refuse(404, 'no_such_transaction', 'The transaction it compensates is not in the journal.');
      const shown = Object.assign({}, cmd, { reason: cleanReason(cmd.reason) });
      if (shown.reason.length < 8) throw await refuse(400, 'bad_request', 'Give the reason in a sentence.');
      await audit(db, acct, 'gm.command.requested', { role: r, command: shown });
      const out = await gateway.gmCompensate(cmd, { accountId: acct, role: r }, (c, tx) => audit(c, acct, 'gm.command', { role: r, op: cmd.op, characterId: charId, requestId: key, tx, saved: true }));
      if (!out.ok) throw await refuse(out.status, out.code, out.why);
      done.set(key, { tx: out.tx, fp, saved: out.saved }); while (done.size > 10_000) done.delete(done.keys().next().value!);
      if (out.online) await audit(db, acct, 'gm.command', { role: r, op: cmd.op, characterId: charId, requestId: key, tx: out.tx, saved: out.saved, online: true });
      req.log.warn({ gm: acct, op: cmd.op, character: charId, tx: out.tx, saved: out.saved }, 'game master compensation');
      return { done: true, tx: out.tx, online: out.online, saved: out.saved };
    } finally { inflight.delete(key); }
  };
  const cpre = [guards.requireSession(), requireGm, need('compensate'), fresh];
  registerEventRoutes(app, db, gateway, realms, pre, need, fresh, cfg.gm);   // SBX-8: live events (gm/eventroutes.ts)
  app.post<{ Body: Omit<Extract<GmCmd, { op: 'grant' }>, 'op'> }>('/api/gm/grant', { preHandler: cpre, schema: { body: GRANT_SCHEMA } },
    async req => compensate(req, Object.assign({ op: 'grant' as const }, req.body)));
  app.post<{ Body: Omit<Extract<GmCmd, { op: 'revoke' }>, 'op'> }>('/api/gm/revoke', { preHandler: cpre, schema: { body: REVOKE_SCHEMA } },
    async req => compensate(req, Object.assign({ op: 'revoke' as const }, req.body)));

  /* the compensations made (newest first; any GM may read them): the journal rows, which name the GM and the reason */
  app.get<{ Querystring: { characterId?: string; limit?: string } }>('/api/gm/commands', { preHandler: pre('read'),
    schema: { querystring: { type: 'object', additionalProperties: false, properties: { characterId: { type: 'string', format: 'uuid' }, limit: { type: 'string', pattern: '^[1-9][0-9]{0,2}$' } } } } },
  async req => {
    const lim = Math.min(500, Number(req.query.limit) || 100), who = req.query.characterId ? req.query.characterId.toLowerCase() : null;
    const r = await db.query(`select tx_id, realm_id, at, op, actor, category, gold, items, detail from game.econ_log
      where op like 'gm.%' and ($1::uuid is null or actor = $1) order by seq desc limit $2`, [who, lim]);
    await audit(db, req.sess!.account_id, 'gm.commands_read', { rows: r.rowCount });
    return { commands: r.rows.map((x: any) => ({ tx: x.tx_id, realm: x.realm_id, at: x.at, op: x.op, characterId: x.actor, category: x.category, gold: Number(x.gold), items: x.items,
      gm: x.detail.gm, role: x.detail.role, reason: x.detail.reason, compensates: x.detail.compensates ?? null, event: x.detail.event ?? null })) };
  });
}
