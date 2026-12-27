/* /api/session, /api/account* — who is signed in, account settings, linked sign-in methods, export and deletion.
   The email address lives in Supabase Auth only (read on demand); the game database keeps no copy of it. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { tx } from '../db/pool';
import { Sessions, audit } from '../auth/sessions';
import { AuthError } from '../auth/supabase';
import { fail, clearSessionCookie, makeGuards } from '../auth/guard';
import { providerStatus, PROVIDERS, EMAIL } from '../auth/routes';
import P = require('../../../shared/protocol');
import { eraseAccount, heldInWorld, type Guests } from '../auth/guests';

const HELD = {
  owns_house: 'A character of this account owns or co-owns a house. Pass the house on, turn it back into its deed or leave its co-owners first. Nothing was deleted.',
  hires_vendor: 'A character of this account has a hired vendor. Dismiss the vendor first (its goods and gold come back to you). Nothing was deleted.',
  holds_contract: 'A character of this account has a contract on a board, or gold or goods waiting at a bank. Take the contract down or collect first. Nothing was deleted.',
};

export function registerAccountRoutes(app: FastifyInstance, cfg: Config, db: Db, sessions: Sessions, guards: ReturnType<typeof makeGuards>, onSessionsEnded: (ids: string[]) => void, onAccountGone: (accountId: string, characterIds: string[]) => void, release?: { build: string | null; commit: string | null }, guests: Guests | null = null,
  deleteRefusal: (characterId: string) => string | null = () => null) {
  const notice = 'Online play is an open beta. Everyone shares one living world on the server: walking, fighting, items, trade and every coin. Things may still break or change.';

  /* public: what this server offers (the client decides which buttons to show) */
  app.get('/api/config', async req => ({ online: true, protocol: P.PROTOCOL_VERSION, providers: await providerStatus(cfg, sessions.from(req.ip)), serverAuthoritative: false, onlineOnly: cfg.onlineOnly, notice,
    release: release ? { build: release.build, commit: release.commit } : undefined,   // FMR-010: which build and git commit this realm runs
    beta: await sessions.beta.public(),   // closed beta: the sign-up form asks for the code; open: false when no more accounts can be made
    guest: guests ? await guests.public() : null,   // play before signing up: null when there is none here; open: false when no more may come now
    captcha: cfg.captcha ? { provider: 'turnstile', siteKey: cfg.captcha.siteKey } : null }));   // anticheat audit 2026-12-18: the browser draws the Turnstile widget when set

  app.get('/api/session', async (req, reply) => {
    const s = await guards.loadSession(req, reply);
    if (!s) return { authenticated: false, known: (await guests?.returning(req)) || undefined };
    return { authenticated: true, kind: s.kind, csrfToken: s.csrf_token, account: { displayName: s.display_name, characterSlots: s.character_slots, guest: s.guest_until ? { until: s.guest_until } : undefined }, recentAuth: sessions.recentlyAuthenticated(s), gm: sessions.isGm(s), serverAuthoritative: false, notice };
  });

  app.get('/api/account', { preHandler: guards.requireSession({ guest: true }) }, async req => {
    const s = req.sess!;
    if (s.guest_until) return { guest: { until: s.guest_until }, displayName: s.display_name, email: null, emailVerified: false, emailIsRelay: false, identities: [], canUnlink: false, characterSlots: s.character_slots, createdAt: (await db.query('select created_at from game.accounts where id = $1', [s.account_id])).rows[0].created_at,
      recentAuth: true, providers: await providerStatus(cfg, sessions.from(req.ip)), canDelete: true };
    let user;
    try { user = await sessions.from(req.ip).auth.getUser(await sessions.from(req.ip).accessToken(s.id)); } catch (e) { if ((e as AuthError).unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable.'); throw fail(401, 'not_signed_in', 'Please sign in again.'); }
    const a = (await db.query('select display_name, character_slots, created_at from game.accounts where id = $1', [s.account_id])).rows[0];
    const ids = (user.identities || []).map(i => ({ provider: i.provider, id: i.identity_id || i.id }));
    return { displayName: a.display_name, email: user.email || null, emailVerified: !!user.email_confirmed_at, emailIsRelay: /@privaterelay\.appleid\.com$/i.test(user.email || ''),
      identities: ids.map(i => ({ provider: i.provider })), canUnlink: ids.length > 1, characterSlots: a.character_slots, createdAt: a.created_at,
      recentAuth: sessions.recentlyAuthenticated(s), providers: await providerStatus(cfg, sessions.from(req.ip)), canDelete: !!cfg.authServiceKey };
  });

  app.patch<{ Body: { displayName: string | null } }>('/api/account', { preHandler: guards.requireSession({ guest: true }), schema: { body: { type: 'object', additionalProperties: false, required: ['displayName'], properties: { displayName: { type: ['string', 'null'], maxLength: 32 } } } } },
    async (req) => {
      const raw = req.body.displayName; const v = raw === null ? null : raw.replace(/[\u0000-\u001f\u007f-\u009f<>]/g, '').replace(/\s+/g, ' ').trim();
      if (v !== null && [...v].length < 2) throw fail(400, 'bad_display_name', 'A display name needs 2 to 32 characters.');
      await db.query('update game.accounts set display_name = $2, updated_at = now() where id = $1', [req.sess!.account_id, v]);
      await audit(db, req.sess!.account_id, 'account.display_name', {});
      return { ok: true, displayName: v };
    });

  /* change the sign-in email: Supabase Auth confirms the new address by email before it takes effect */
  app.post<{ Body: { email: string } }>('/api/account/email', { preHandler: [guards.requireSession(), guards.requireRecentAuth], schema: { body: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: EMAIL } } } },
    async (req) => {
      try { await sessions.from(req.ip).auth.updateUser(await sessions.from(req.ip).accessToken(req.sess!.id), { email: req.body.email.trim() }, new URL('/?online=account', cfg.publicUrl).toString()); }
      catch (e) { if ((e as AuthError).unavailable) throw fail(503, 'auth_unavailable', 'The sign-in service is unreachable.'); req.log.info({ code: (e as AuthError).code }, 'email change refused'); }
      await audit(db, req.sess!.account_id, 'account.email_change_requested', {});
      return { ok: true, message: 'If the new address can be used, we sent a confirmation link to it. The change happens once you open it.' };
    });

  app.post<{ Params: { provider: string } }>('/api/account/unlink/:provider', { preHandler: [guards.requireSession(), guards.requireRecentAuth] }, async (req) => {
    const p = req.params.provider; if (!(PROVIDERS as readonly string[]).includes(p)) throw fail(404, 'not_found', 'Not found.');
    const token = await sessions.from(req.ip).accessToken(req.sess!.id); const user = await sessions.from(req.ip).auth.getUser(token);
    const ids = user.identities || []; const it = ids.find(i => i.provider === p);
    if (!it) throw fail(404, 'not_linked', 'That sign-in method is not linked.');
    if (ids.length < 2) throw fail(409, 'last_identity', 'This is your only way to sign in; link another first.');
    try { await sessions.from(req.ip).auth.unlinkIdentity(token, it.identity_id || it.id); } catch (e) { throw fail(400, 'unlink_failed', 'The sign-in method could not be removed.'); }
    await audit(db, req.sess!.account_id, 'identity.unlinked', { provider: p });
    return { ok: true };
  });

  /* export: everything the game stores about this account (online data only; offline browser saves are not on the server) */
  app.get('/api/account/export', { preHandler: guards.requireSession({ guest: true }) }, async (req, reply) => {
    const id = req.sess!.account_id;
    const account = (await db.query('select id, display_name, status, character_slots, created_at, updated_at, guide_since, beta_accepted_at, first_played_at, beta_email_key, guest_until, came_by, came_from, came_country, came_device from game.accounts where id = $1', [id])).rows[0];
    const characters = (await db.query('select * from game.characters where account_id = $1 order by created_at', [id])).rows;
    const items = (await db.query('select i.* from game.items i join game.characters c on c.id = i.character_id where c.account_id = $1 order by i.character_id, i.container, i.position', [id])).rows;
    const events = (await db.query('select kind, detail, created_at from game.audit_events where account_id = $1 order by created_at desc limit 500', [id])).rows;
    const helpPages = (await db.query('select id, character_name, category, text, about_name, self_help, status, created_at, closed_at, reply from game.help_pages where account_id = $1 order by created_at desc limit 500', [id])).rows;   // MP-08d: the pages this account filed (not a GM's notes)
    reply.header('content-disposition', 'attachment; filename="anniabreen-account-export.json"');
    return { exportedAt: new Date().toISOString(), account, characters: characters.map(c => { delete c.creation_key; return c; }), items, securityEvents: events, helpPages };
  });

  /* delete: recent sign-in + the exact phrase. Characters and items go with the account; the Supabase Auth user is deleted. */
  app.delete<{ Body: { confirm: string } }>('/api/account', { preHandler: [guards.requireSession({ guest: true }), async (req: FastifyRequest) => { if (!req.sess!.guest_until) await guards.requireRecentAuth(req); }], schema: { body: { type: 'object', additionalProperties: false, required: ['confirm'], properties: { confirm: { type: 'string', maxLength: 40 } } } } },
    async (req, reply) => {
      if (req.body.confirm !== 'DELETE MY ACCOUNT') throw fail(400, 'confirm_phrase', 'Type DELETE MY ACCOUNT to confirm.');
      const s = req.sess!, guest = !!s.guest_until;   // a guest is nobody at Supabase and has no password to ask for
      if (!guest && !cfg.authServiceKey) throw fail(503, 'deletion_unavailable', 'Account deletion is not configured on this server yet. Nothing was deleted.');
      /* MP-08h-03 (security review M5): an account whose character owns or co-owns a house is not deleted until the house is passed on or
         turned back into its deed (MP-08h-06), or the co-owner leaves the list at the sign: no standing house is left to a deleted account.
         UOR-4a: nor while a character has a hired vendor (its goods and gold would be left with nobody). SBX-4: nor while one has a
         contract on a board or something waiting at the bank */
      /* nor while one of its characters is in the world (playing, or its body still standing there after a logout, D-05) or being saved,
         as for one character (PL-05-02): the body stayed without an account behind it and every save of it failed */
      const ids = (await db.query('select id from game.characters where account_id = $1', [s.account_id])).rows.map((r: any) => r.id as string), why = ids.map(deleteRefusal).find(Boolean);
      if (why === 'in_world') throw fail(409, 'in_world', 'A character of this account is still in the world. Leave the world and wait until it has left (up to five minutes outside an inn), then try again. Nothing was deleted.');
      if (why) throw fail(409, 'saving', 'A character of this account is still being saved. Try again in a moment. Nothing was deleted.');
      const held = await heldInWorld(db, s.account_id); if (held) throw fail(409, held, HELD[held]);
      // the identity goes first: if Supabase Auth refuses, nothing in the game is touched
      if (!guest) try { await sessions.from(req.ip).auth.adminDeleteUser(s.auth_subject); }
      catch (e) { if ((e as AuthError).status !== 404) throw fail(502, 'deletion_failed', 'The account could not be deleted. Nothing was changed; try again later.'); }
      const ended = await tx(db, c => eraseAccount(c, s.account_id));
      clearSessionCookie(cfg, reply); onSessionsEnded(ended); onAccountGone(s.account_id, ids);
      return { ok: true };
    });
}
