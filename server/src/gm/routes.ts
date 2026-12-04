/* /api/gm/* — Game Master v1 (v0.44).
   A GM is a signed-in account whose current session has entered the GM password. The server checks it against
   GM_PASSWORD_HASH (salted scrypt, a host secret; see gm/password.ts and docs/server/GAME_MASTER.md). Nothing about the
   password is in the repository, the database or the browser build.
   - GM is off (404) unless GM_PASSWORD_HASH is set. GM_ACCOUNT_IDS limits it to those accounts (required in production: config refuses to start without it).
   - Elevation lasts GM_SESSION_MINUTES (default 120), ends at sign-out, and never carries over to a new session.
   - Attempts are rate limited per IP (GM_LOGIN_ATTEMPTS_PER_15_MINUTES, default 5) and every attempt and GM action is audited.
   - Wrong password, account not allowed and GM off for this account all answer the same generic error.
   GM tools in this phase are what the server simulates today (the presence lobby): who is online, a server-wide notice, and
   removing a character from the realm. In-world GM powers (teleport, spawn, items) come with server-authoritative gameplay. */
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { audit, type Sessions } from '../auth/sessions';
import { fail, type makeGuards } from '../auth/guard';
import type { Gateway } from '../realtime/gateway';
import { verifyGmPassword } from './password';
import { auditSupply } from '../world/ledger';

export function registerGmRoutes(app: FastifyInstance, cfg: Config, db: Db, sessions: Sessions, guards: ReturnType<typeof makeGuards>, gateway: Gateway, realms: () => string[] = () => []) {
  const enabled = () => !!cfg.gm.hash;
  const off = () => fail(404, 'not_found', 'Not found.');
  const requireGm = async (req: any) => {
    if (!enabled()) throw off();
    if (!req.sess || !sessions.isGm(req.sess)) throw fail(403, 'gm_required', 'Game Master sign-in required.');
  };
  const pre = [guards.requireSession(), requireGm];

  app.get('/api/gm/status', { preHandler: guards.requireSession() }, async req => {
    if (!enabled()) throw off();
    const s = req.sess!; const on = sessions.isGm(s);
    return { gm: on, until: on ? new Date(new Date(s.gm_at!).getTime() + cfg.gm.sessionMs).toISOString() : null };
  });

  app.post<{ Body: { password: string } }>('/api/gm/login', {
    preHandler: guards.requireSession(),
    config: { rateLimit: { max: cfg.gm.loginPerWindow, timeWindow: '15 minutes' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: { type: 'string', minLength: 1, maxLength: 256 } } } },
  }, async req => {
    if (!enabled()) throw off();
    const s = req.sess!;
    const allowed = !cfg.gm.accounts || cfg.gm.accounts.has(s.account_id);
    const ok = (await verifyGmPassword(req.body.password, cfg.gm.hash)) && allowed;   // always run the hash: same timing either way
    if (!ok) { await audit(db, s.account_id, 'gm.login_failed', { allowed }); throw fail(403, 'gm_denied', 'That Game Master password is not right.'); }
    await sessions.setGm(s.id, true); await audit(db, s.account_id, 'gm.login', {});
    req.log.info({ account: s.account_id }, 'game master signed in');
    return { gm: true, until: new Date(Date.now() + cfg.gm.sessionMs).toISOString() };
  });

  app.post('/api/gm/logout', { preHandler: guards.requireSession() }, async req => {
    if (!enabled()) throw off();
    await sessions.setGm(req.sess!.id, false); await audit(db, req.sess!.account_id, 'gm.logout', {});
    return { gm: false };
  });

  app.get('/api/gm/players', { preHandler: pre }, async () => ({ players: gateway.gmPlayers(), stats: gateway.stats() }));

  /* MP-02-04: the economy audit (read-only): sources and sinks by category, the supply the journal accounts for against the
     gold that exists, and any holder whose gold the journal does not explain (docs/server/ECONOMY_LEDGER.md) */
  app.get('/api/gm/economy', { preHandler: pre }, async req => {
    const out = []; for (const r of realms()) out.push(await auditSupply(db, r));
    await audit(db, req.sess!.account_id, 'gm.economy_audit', { realms: out.length });
    return { realms: out };
  });

  app.post<{ Body: { text: string } }>('/api/gm/broadcast', { preHandler: pre,
    schema: { body: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: 240 } } } } },
  async req => {
    const text = req.body.text.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) throw fail(400, 'bad_request', 'Write a message first.');
    const sent = gateway.gmNotice(text); await audit(db, req.sess!.account_id, 'gm.broadcast', { text, sent });
    return { sent };
  });

  app.post<{ Body: { characterId: string } }>('/api/gm/kick', { preHandler: pre,
    schema: { body: { type: 'object', additionalProperties: false, required: ['characterId'], properties: { characterId: { type: 'string', format: 'uuid' } } } } },
  async req => {
    const done = gateway.gmKick(req.body.characterId); if (!done) throw fail(404, 'not_found', 'That character is not online.');
    await audit(db, req.sess!.account_id, 'gm.kick', { characterId: req.body.characterId });
    return { kicked: true };
  });
}
