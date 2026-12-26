/* Server-side sessions (BFF) and short-lived PKCE flows.
   - The browser holds one opaque random session id (HttpOnly, Secure, SameSite=Lax, __Host- prefixed in production). The
     database stores only its SHA-256, so a database read does not yield usable cookies.
   - A new session id is issued on every sign-in (session fixation cannot carry over) and when a recovery session becomes a
     full one. Sessions expire absolutely (SESSION_TTL_HOURS) and when idle (SESSION_IDLE_HOURS), and can be revoked.
   - Each session keeps the Supabase Auth tokens AES-256-GCM encrypted, and re-checks them with Supabase Auth every
     PROVIDER_RECHECK_MINUTES: a deleted, banned or signed-out-everywhere user loses the session at the next check.
   - Each session has its own CSRF token; every state-changing request must echo it in the X-CSRF-Token header. */
import type { Config } from '../config';
import type { Db, Tx } from '../db/pool';
import { randomToken, sha256, encrypt, decrypt, pkcePair, challengeOf } from './crypto';
import { SupabaseAuth, AuthError, type AuthSession, type AuthUser } from './supabase';
import { dbJson } from '../db/json';
import { adoptGuest } from './guests';
import { tx } from '../db/pool';
import { BetaKeepsake } from '../accounts/beta-keepsake';   // who played the beta, and who is back at launch
import { Beta, type Newcomer } from './beta';   // closed beta: the shared sign-up code

export interface SessionRow {
  id: string; account_id: string; kind: 'full' | 'recovery'; csrf_token: string; authenticated_at: Date; provider_checked_at: Date;
  created_at: Date; expires_at: Date; last_seen_at: Date; account_status: string; display_name: string | null; auth_subject: string; character_slots: number;
  gm_at: Date | null; guest_until: Date | null;   // set: a guest (auth/guests.ts)
}
export interface ProviderTokens { access_token: string; refresh_token: string; expires_at: number; provider?: string; providers?: string[] }

const TOKENS_AAD = 'shardfall/session-tokens/v1';
const FLOW_AAD = 'shardfall/pkce-verifier/v1';

export function displayNameFrom(u: AuthUser): string | null {
  const m = (u.user_metadata || {}) as Record<string, unknown>;
  for (const k of ['display_name', 'full_name', 'name']) {
    const v = m[k]; if (typeof v !== 'string') continue;
    const c = v.replace(/[\u0000-\u001f\u007f-\u009f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 32);
    if ([...c].length >= 2) return c;
  }
  return null;   // Apple and some Google accounts share no name; the account works without one
}

export class Sessions {
  beta: Beta;   // one for all copies made by from(): it counts wrong codes and new accounts per address
  keepsake: BetaKeepsake;
  constructor(private db: Db, private cfg: Config, public auth: SupabaseAuth, beta?: Beta) { this.beta = beta || new Beta(cfg, db); this.keepsake = new BetaKeepsake(db, this.beta.on); }
  /* never in the way of a sign-in: what fails here is done at the next one */
  private async knows(accountId: string, u: AuthUser) { try { await this.keepsake.seen(accountId, u); } catch (e) { console.error('beta keepsake: ' + (e as Error).message); } }

  /* the same sessions, whose calls to Supabase Auth are made for the player at this address (auth/supabase.ts). Keep this class free of state of its own */
  from(ip: string): Sessions { const auth = this.auth.from(ip); return auth === this.auth ? this : new Sessions(this.db, this.cfg, auth, this.beta); }

  encTokens(s: AuthSession): Buffer {
    const t: ProviderTokens = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      provider: s.user?.app_metadata?.provider, providers: s.user?.app_metadata?.providers };
    return encrypt(this.cfg.sessionKey, JSON.stringify(t), TOKENS_AAD);
  }
  decTokens(blob: Buffer): ProviderTokens { return JSON.parse(decrypt(this.cfg.sessionKey, blob, TOKENS_AAD)); }

  /* the account for a Supabase Auth user: matched only by the provider-issued user id (never by email or name) */
  async upsertAccount(c: Db | Tx, u: AuthUser, who: Newcomer | null = null): Promise<{ id: string; status: string; created: boolean; kept?: boolean }> {
    if (!u || typeof u.id !== 'string' || !u.id) throw new AuthError(502, 'bad_user', 'auth service returned no user id');
    if (this.beta.on) {   // closed beta: an account that exists signs in as always, a new one needs the code (auth/beta.ts)
      const have = await c.query('update game.accounts set updated_at = now() where auth_subject = $1 returning id, status', [u.id]);
      return have.rowCount ? { ...have.rows[0], created: false } : this.beta.admit(u.id, displayNameFrom(u), who);
    }
    if (who?.guest) {
      const guest = who.guest, kept = await tx(this.db, async t => {
        await t.query(`select pg_advisory_xact_lock(hashtext($1))`, ['shardfall/keep:' + u.id]);   // two sign-ins of one new player at once
        return (await t.query('select 1 from game.accounts where auth_subject = $1', [u.id])).rowCount ? null : adoptGuest(t, guest, u.id, displayNameFrom(u), null);
      });
      if (kept) return { ...kept, created: true, kept: true };
    }
    const r = await c.query(`insert into game.accounts (auth_subject, display_name) values ($1, $2)
      on conflict (auth_subject) do update set updated_at = now() returning id, status, (xmax = 0) as created`, [u.id, displayNameFrom(u)]);
    return r.rows[0];
  }

  /* create(): a brand-new session for a successful sign-in. Returns the cookie value (only time it exists in clear). */
  async create(s: AuthSession, kind: 'full' | 'recovery' = 'full', who: Newcomer | null = null): Promise<{ token: string; sessionId: string; accountId: string; csrf: string; made: boolean; kept: boolean }> {
    const acct = await this.upsertAccount(this.db, s.user, who);
    if (acct.status !== 'active') throw new AuthError(403, 'account_' + acct.status, 'this account cannot sign in');
    const held = await this.blockOf(acct.id);   // PL-11-01: a ban or a suspension in force refuses the sign-in, with its reason
    if (held) { await audit(this.db, acct.id, 'login.refused_sanction', { sanction: held.id, kind: held.kind }); throw Object.assign(new AuthError(403, held.kind === 'ban' ? 'account_banned' : 'account_suspended', sanctionText(held)), { accountId: acct.id }); }
    await this.knows(acct.id, s.user);   // before the page asks for the roster, which shows the names kept
    const token = randomToken(32), csrf = randomToken(24);
    const ttl = kind === 'recovery' ? this.cfg.recoveryTtlMs : this.cfg.sessionTtlMs;
    const r = await this.db.query(`insert into game.sessions (token_hash, account_id, kind, csrf_token, provider_tokens, expires_at)
      values ($1, $2, $3, $4, $5, now() + ($6 || ' milliseconds')::interval) returning id`, [sha256(token), acct.id, kind, csrf, this.encTokens(s), String(ttl)]);
    await audit(this.db, acct.id, acct.created ? 'account.created' : 'session.created', { kind, provider: s.user?.app_metadata?.provider || null });
    return { token, sessionId: r.rows[0].id, accountId: acct.id, csrf, made: !!acct.created, kept: !!acct.kept };   // made: this sign-in made the game account
  }

  /* lookup(token) → the live session, or null when unknown, revoked, expired, idle too long or the account is not active */
  async lookup(token: string | undefined): Promise<SessionRow | null> {
    if (!token || token.length < 20 || token.length > 128) return null;
    const r = await this.db.query(`select s.id, s.account_id, s.kind, s.csrf_token, s.authenticated_at, s.provider_checked_at, s.created_at, s.expires_at, s.last_seen_at, s.gm_at,
        a.status as account_status, a.display_name, a.auth_subject, a.character_slots, a.guest_until
      from game.sessions s join game.accounts a on a.id = s.account_id
      where s.token_hash = $1 and (a.guest_until is null or a.guest_until > now()) and s.revoked_at is null and s.expires_at > now() and s.last_seen_at > now() - ($2 || ' milliseconds')::interval
        and not exists (select 1 from game.account_sanctions x where x.account_id = a.id and x.kind in ('ban', 'suspend') and x.lifted_at is null and (x.until is null or x.until > now()))`, [sha256(token), String(this.cfg.sessionIdleMs)]);   // PL-11-01: a ban or suspension in force ends every session
    const row = r.rows[0]; if (!row || row.account_status !== 'active') return null;
    if (Date.now() - new Date(row.last_seen_at).getTime() > 60_000) await this.db.query('update game.sessions set last_seen_at = now() where id = $1', [row.id]);
    return row;
  }

  /* recheck(session): confirm with Supabase Auth that the user still exists and is allowed in (refresh-token grant).
     Only one request refreshes at a time (the provider_checked_at claim). Unreachable provider: tolerated for providerGraceMs. */
  async recheck(s: SessionRow, force = false): Promise<'ok' | 'revoked' | 'unavailable'> {
    if (s.guest_until) return 'ok';   // a guest is nobody at the provider
    const age = Date.now() - new Date(s.provider_checked_at).getTime();
    if (!force && age < this.cfg.providerRecheckMs) return 'ok';
    // claim the check: only one request wins (timestamps compare in the database, which keeps microseconds)
    const claim = await this.db.query(`update game.sessions set provider_checked_at = now() where id = $1 and revoked_at is null
      and provider_checked_at <= now() - ($2 || ' milliseconds')::interval returning provider_tokens`, [s.id, String(force ? 0 : this.cfg.providerRecheckMs)]);
    if (!claim.rowCount) return 'ok';                                     // another request is checking right now
    let tok: ProviderTokens; try { tok = this.decTokens(claim.rows[0].provider_tokens); } catch { await this.revoke(s.id, 'token_decrypt_failed'); return 'revoked'; }
    try {
      const fresh = await this.auth.refresh(tok.refresh_token);
      if (!fresh.user || fresh.user.id !== s.auth_subject) { await this.revoke(s.id, 'provider_user_mismatch'); return 'revoked'; }
      await this.db.query('update game.sessions set provider_tokens = $2 where id = $1', [s.id, this.encTokens(fresh)]);
      await this.knows(s.account_id, fresh.user);   // an address confirmed since the sign-in
      return 'ok';
    } catch (e) {
      /* 429: Supabase is counting this server's refreshes (150 in five minutes from one address unless raised; every player's
         check comes from the server's own address, so a few hundred players online reach it). Not a verdict on the player:
         before 2026-12-23 it ended the session and signed the player out mid-game */
      if (e instanceof AuthError && (e.unavailable || e.status === 429)) {
        await this.db.query('update game.sessions set provider_checked_at = $2 where id = $1', [s.id, s.provider_checked_at]);   // keep the old time: retry next request
        return age > this.cfg.providerGraceMs ? 'unavailable' : 'ok';
      }
      await this.revoke(s.id, 'provider_revoked'); await audit(this.db, s.account_id, 'session.provider_revoked', { code: (e as AuthError).code });
      return 'revoked';
    }
  }

  /* a usable access token for calls made on the user's behalf (refreshing it when it is about to expire) */
  async accessToken(sessionId: string): Promise<string> {
    const r = await this.db.query('select provider_tokens from game.sessions where id = $1 and revoked_at is null', [sessionId]);
    if (!r.rowCount) throw new AuthError(401, 'session_gone', 'session ended');
    const tok = this.decTokens(r.rows[0].provider_tokens);
    if (!tok.refresh_token) throw new AuthError(403, 'guest_account', 'a guest has no sign-in');
    if (tok.expires_at - 60 > Date.now() / 1000) return tok.access_token;
    const fresh = await this.auth.refresh(tok.refresh_token);
    await this.db.query('update game.sessions set provider_tokens = $2, provider_checked_at = now() where id = $1', [sessionId, this.encTokens(fresh)]);
    return fresh.access_token;
  }
  async replaceTokens(sessionId: string, s: AuthSession) { await this.db.query('update game.sessions set provider_tokens = $2, provider_checked_at = now() where id = $1', [sessionId, this.encTokens(s)]); }
  async markAuthenticated(sessionId: string) { await this.db.query('update game.sessions set authenticated_at = now() where id = $1', [sessionId]); }
  recentlyAuthenticated(s: SessionRow) { return Date.now() - new Date(s.authenticated_at).getTime() <= this.cfg.reauthWindowMs; }

  /* Game Master (v0.44): elevate / drop this session's GM rights (the password check happens in gm/routes.ts) */
  async setGm(sessionId: string, on: boolean) { await this.db.query('update game.sessions set gm_at = ' + (on ? 'now()' : 'null') + ' where id = $1 and revoked_at is null', [sessionId]); }
  isGm(s: SessionRow) { return !!s.gm_at && !!this.cfg.gm.hash && s.kind === 'full' && Date.now() - new Date(s.gm_at).getTime() <= this.cfg.gm.sessionMs
    && (!this.cfg.gm.accounts || this.cfg.gm.accounts.has(s.account_id)); }

  /* PL-11-01 (gm/sanctions.ts): the ban or suspension in force on an account (a ban first, else the suspension that ends last),
     and the mute in force; null when there is none */
  async blockOf(accountId: string): Promise<Sanction | null> {
    const r = await this.db.query(`select id, kind, reason, until from game.account_sanctions where account_id = $1 and kind in ('ban', 'suspend') and lifted_at is null
      and (until is null or until > now()) order by (kind = 'ban') desc, until desc limit 1`, [accountId]);
    return r.rows[0] ? sanctionRow(r.rows[0]) : null;
  }
  async muteOf(accountId: string): Promise<Sanction | null> {
    const r = await this.db.query(`select id, kind, reason, until from game.account_sanctions where account_id = $1 and kind = 'mute' and lifted_at is null and until > now()
      order by until desc limit 1`, [accountId]);
    return r.rows[0] ? sanctionRow(r.rows[0]) : null;
  }

  /* PL-11-02: the assurance level of the session's Supabase tokens ('aal1' | 'aal2'), read from the access token's aal claim.
     The token came to this server straight from Supabase Auth over TLS and is kept encrypted (never from the browser), so its
     claims are read without checking the signature. Anything unreadable is 'none' (fail closed). */
  async aal(sessionId: string): Promise<'aal1' | 'aal2' | 'none'> {
    try { const a = jwtClaims(await this.accessToken(sessionId)).aal; return a === 'aal2' ? 'aal2' : a === 'aal1' ? 'aal1' : 'none'; } catch { return 'none'; }
  }

  async revoke(sessionId: string, reason: string) { await this.db.query('update game.sessions set revoked_at = now(), revoked_reason = $2 where id = $1 and revoked_at is null', [sessionId, reason]); }
  async revokeAll(accountId: string, reason: string, except?: string) {
    const r = await this.db.query('update game.sessions set revoked_at = now(), revoked_reason = $2 where account_id = $1 and revoked_at is null and ($3::uuid is null or id <> $3) returning id', [accountId, reason, except || null]);
    return r.rows.map((x: any) => x.id as string);
  }

  /* ---- PKCE flows: the verifier stays in the database (encrypted); the browser gets a random flow id cookie ---- */
  async createFlow(kind: 'signup' | 'recovery' | 'oauth' | 'link' | 'reauth', verifier: string, opt: { provider?: string; accountId?: string; sessionId?: string; from?: string } = {}) {
    const id = randomToken(32);
    await this.db.query(`insert into game.auth_flows (id_hash, kind, provider, code_verifier, account_id, session_id, came_from, expires_at) values ($1,$2,$3,$4,$5,$6,$7, now() + interval '1 hour')`,
      [sha256(id), kind, opt.provider || null, encrypt(this.cfg.sessionKey, verifier, FLOW_AAD), opt.accountId || null, opt.sessionId || null, opt.from || null]);
    return id;
  }
  /* the verifier of an unfinished flow of this kind that the browser already holds, or a new pair: asked for the same e-mail again
     (or pressed twice), so whichever of the e-mails is opened, this browser can finish it */
  async flowPair(kind: 'signup' | 'recovery', id: string | undefined) {
    if (!id || id.length < 20 || id.length > 128) return pkcePair();
    const r = await this.db.query('select code_verifier from game.auth_flows where id_hash = $1 and kind = $2 and used_at is null and expires_at > now()', [sha256(id), kind]);
    if (!r.rowCount) return pkcePair();
    try { const verifier = decrypt(this.cfg.sessionKey, r.rows[0].code_verifier, FLOW_AAD); return { verifier, challenge: challengeOf(verifier) }; } catch { return pkcePair(); }   // the session key was changed
  }
  /* takeFlow(id) → the flow, consumed (single use), or null when unknown, used or expired */
  async takeFlow(id: string | undefined) {
    if (!id || id.length < 20 || id.length > 128) return null;
    const r = await this.db.query(`update game.auth_flows set used_at = now() where id_hash = $1 and used_at is null and expires_at > now()
      returning kind, provider, code_verifier, account_id, session_id, came_from`, [sha256(id)]);
    if (!r.rowCount) return null; const f = r.rows[0];
    return { kind: f.kind as string, provider: f.provider as string | null, verifier: decrypt(this.cfg.sessionKey, f.code_verifier, FLOW_AAD), accountId: f.account_id as string | null, sessionId: f.session_id as string | null, from: f.came_from as string | null };
  }
  async cleanup() {
    await this.db.query(`delete from game.auth_flows where expires_at < now() - interval '1 day'`);
    await this.db.query(`delete from game.sessions where (revoked_at is not null and revoked_at < now() - interval '30 days') or expires_at < now() - interval '30 days'`);
    await this.db.query(`delete from game.beta_passes where created_at < now() - interval '7 days'`);
  }
}

export async function audit(db: Db | Tx, accountId: string | null, kind: string, detail: Record<string, unknown> = {}) {
  await db.query('insert into game.audit_events (account_id, kind, detail) values ($1, $2, $3)', [accountId, kind, dbJson(detail)]);
}

/* PL-11-01: one ban, suspension or mute (game.account_sanctions) as the server uses it */
export interface Sanction { id: number; kind: 'ban' | 'suspend' | 'mute'; reason: string; until: Date | null }
export const sanctionRow = (x: any): Sanction => ({ id: Number(x.id), kind: x.kind, reason: x.reason, until: x.until ? new Date(x.until) : null });
/* the line the player is shown (sign-in refused, removed from the realm, speech refused); times in UTC so every client reads the same */
export function sanctionText(x: Sanction): string {
  const when = x.until ? x.until.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '';
  if (x.kind === 'ban') return 'This account is banned. Reason: ' + x.reason;
  if (x.kind === 'suspend') return 'This account is suspended until ' + when + '. Reason: ' + x.reason;
  return 'You are muted until ' + when + '. Reason: ' + x.reason;
}
/* the claims of a JWT (no signature check: see Sessions.aal) */
export function jwtClaims(token: string): Record<string, unknown> {
  const part = String(token).split('.')[1]; if (!part) throw new Error('not a JWT');
  return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
}
