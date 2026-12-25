/* Closed beta (owner 2026-12-23, docs/server/BETA_CODE.md): one shared code, the same for everyone, that a new player types once.
   Owner 2026-12-24: the code is dropped. BETA_CODE = "open" asks for no code; the limit, the 16+/wipe tick and the per-address
   limits stay.
   Three settings on the host, none of them in the repository:
     BETA_CODE          the code (8+ letters and digits; capitals, spaces and dashes do not matter), or the word "open": no code
     BETA_MAX_ACCOUNTS  how many accounts that code may make (default 50; 0 = nobody new)
   Neither set: off, sign-up is as it always was. BETA_MAX_ACCOUNTS without BETA_CODE: closed to new accounts (losing the code
   must not open the realm to everyone).

   Where it is enforced: at the one place a game account is made (Sessions.create → admit). Supabase Auth's sign-up endpoint is
   public (its key is public by design), so anyone can make a Supabase user there; without a pass that user gets no game account,
   whichever way it signs in (password, confirmation link, reset link, Google, Discord, Apple). Accounts that exist are not asked.

   How the code travels: POST /api/auth/beta checks it and answers with a pass, an HttpOnly cookie sealed with the session key
   (one hour). Register, sign-in and the provider callback read that cookie. Register also notes the pass under the new Supabase
   user id (game.beta_passes), so the e-mail link works on another device. A pass is good only for the code in force: change the
   code and passes given for the old one stop working. */
import crypto = require('node:crypto');
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { tx } from '../db/pool';
import { encrypt, decrypt, safeEqual } from './crypto';
import { fail } from './guard';
import { addrPrefix } from '../ops/addr';
import { adoptGuest } from './guests';

export interface BetaConfig { code: string | null; max: number; noCode?: true }   // noCode: BETA_CODE is "open"
export interface BetaPass { code: string; acceptedAt: Date }   // code: the fingerprint, never the code
export interface Newcomer { pass: BetaPass | null; ip: string; guest?: string | null }   // guest: the guest's account that becomes this player's (auth/guests.ts)

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const DEFAULT_MAX = 50;
const PASS_TTL_MS = 3600_000, PASS_AAD = 'shardfall/beta-pass/v1';
const WRONG_MAX = 10, WRONG_WINDOW_MS = 15 * 60_000;   // wrong codes per address
const NEW_MAX = 5, NEW_WINDOW_MS = 24 * 3600_000;   // new accounts per address in a day: one person with the code cannot take every place
const MAIL_MAX = 10;   // sign-ups (each may send an e-mail) per address in a day
const RESET_MAX = 10;   // the same for "Forgot your password?", counted apart: a full house can still reset one
const MAIL_REALM = 250;   // sign-ups in a day, everyone together: the free mail plan sends 300, and the rest is kept for password resets
const WRONG_REALM = 200;   // wrong codes in an hour, realm-wide: a line in the log, never a lock (that would shut honest players out)

/* the settings from the environment. Error texts name the setting, never its value */
export function betaConfig(e: Record<string, string | undefined>): BetaConfig | null {
  const raw = (e.BETA_CODE || '').trim(), maxRaw = (e.BETA_MAX_ACCOUNTS || '').trim();
  if (!raw && !maxRaw) return null;
  if (maxRaw && (!/^\d{1,6}$/.test(maxRaw))) throw new Error('BETA_MAX_ACCOUNTS must be a whole number from 0 to 999999');
  const max = maxRaw ? Number(maxRaw) : DEFAULT_MAX;
  if (normalizeCode(raw) === 'OPEN') return { code: null, max, noCode: true };   // said outright: an empty setting never opens a limited beta
  const code = raw ? normalizeCode(raw) : null;
  if (code !== null && (code.length < 8 || code.length > 64 || !/[A-Z]/.test(code) || !/\d/.test(code))) throw new Error('BETA_CODE needs at least 8 letters and digits, with at least one of each (A-Z, 0-9; spaces and dashes are ignored)');
  return { code, max };
}

export class Beta {
  private fp: string | null;   // the code in force, as a keyed fingerprint; "open" when no code is asked for
  private wrong = new Map<string, { n: number; until: number }>();
  private fresh = new Map<string, { n: number; until: number }>();   // accounts made lately, by address
  private mails = new Map<string, { n: number; until: number }>();   // sign-ups sent to Supabase lately, by address
  private resets = new Map<string, { n: number; until: number }>();   // password resets asked for lately, by address
  private today = { n: 0, until: 0 };   // sign-ups in this day, everyone together
  private tries = { n: 0, until: 0 };   // wrong codes this hour, everyone together
  private seen: { at: number; open: boolean } | null = null;   // /api/config is public: its answer is counted at most every 5 s
  constructor(private cfg: Config, private db: Db) { this.fp = cfg.beta?.noCode ? 'open' : cfg.beta?.code ? this.fingerprint(cfg.beta.code) : null; }
  get on() { return !!this.cfg.beta; }
  private get noCode() { return !!this.cfg.beta?.noCode; }
  private fingerprint(code: string) { return crypto.createHmac('sha256', this.cfg.sessionKey).update('shardfall/beta-code/v1:' + normalizeCode(code)).digest('hex'); }
  private get cookie() { return this.cfg.cookiePrefix + 'sf_beta'; }

  /* what the page needs to know (/api/config): null when off */
  async public() {
    if (!this.on) return null;
    if (!this.seen || Date.now() - this.seen.at > 5000) {
      try { this.seen = { at: Date.now(), open: await this.hasRoom() }; } catch { return { open: true }; }   // the database is away: the page still opens, and the door itself checks
    }
    return this.noCode ? { open: this.seen.open, code: false } : { open: this.seen.open };   // code: false → the page asks for no code
  }

  private async made(c: { query: Db['query'] } = this.db) {   // with no code, every beta account counts: dropping the code gives no places back
    return Number((await c.query('select count(*)::int as n from game.accounts where beta_code is not null and ($1 or beta_code = $2)', [this.noCode, this.fp])).rows[0].n);
  }
  /* deleted accounts count too: their place is not given back, so making and deleting accounts wins nothing */
  async hasRoom() { return !!this.fp && this.cfg.beta!.max > 0 && await this.made() < this.cfg.beta!.max; }

  /* POST /api/auth/beta: checks the code, counts wrong ones per address (IPv6 by its /64), hands out the pass */
  async redeem(req: FastifyRequest, reply: FastifyReply, code = '') {   // with no code asked for, whatever is typed is let through
    const now = Date.now(), key = addrPrefix(req.ip); let w = this.wrong.get(key);
    if (w && w.until <= now) { this.wrong.delete(key); w = undefined; }
    if (!this.noCode && w && w.n >= WRONG_MAX) throw fail(429, 'beta_try_later', 'Too many wrong codes. Wait 15 minutes and try again.');
    if (!this.noCode && (!this.fp || !safeEqual(this.fingerprint(code), this.fp))) {
      if (!w) { if (this.wrong.size >= 20_000) this.sweep(now); this.wrong.set(key, w = { n: 0, until: now + WRONG_WINDOW_MS }); }
      if (++w.n === WRONG_MAX) req.log.warn('beta code: ten wrong codes from one address; it waits 15 minutes');
      if (this.tries.until <= now) this.tries = { n: 0, until: now + 3600_000 };
      if (++this.tries.n === WRONG_REALM) req.log.warn({ wrong: this.tries.n }, 'beta code: many wrong codes this hour across the realm; someone may be guessing');
      throw fail(403, 'beta_code_wrong', this.fp ? 'That beta code is not right. Check it and try again.' : 'The beta is not taking new players right now.');
    }
    if (!await this.hasRoom()) throw full();
    const blob = encrypt(this.cfg.sessionKey, JSON.stringify({ c: this.fp, a: now, x: now + PASS_TTL_MS }), PASS_AAD).toString('base64url');
    reply.setCookie(this.cookie, blob, { path: '/', httpOnly: true, secure: this.cfg.cookieSecure, sameSite: 'lax', maxAge: PASS_TTL_MS / 1000 });
  }
  private spent(m: Map<string, { n: number; until: number }>, from: string, max: number) { const f = m.get(from); return !!f && f.until > Date.now() && f.n >= max; }
  private count(m: Map<string, { n: number; until: number }>, from: string) {
    const now = Date.now(), f = m.get(from); if (f && f.until > now) { f.n++; return; }
    for (const [k, v] of m) if (v.until <= now) m.delete(k);
    m.set(from, { n: 1, until: now + NEW_WINDOW_MS });
  }
  private sweep(now: number) { for (const [k, v] of this.wrong) if (v.until <= now) this.wrong.delete(k); if (this.wrong.size >= 20_000) this.wrong.delete(this.wrong.keys().next().value!); }

  /* who is at the door: the pass this browser holds, and its address */
  newcomer(req: FastifyRequest): Newcomer { return { pass: this.passOf(req), ip: req.ip }; }
  /* the pass this browser holds, or null (none, forged, too old, or given for another code) */
  passOf(req: FastifyRequest): BetaPass | null {
    const raw = req.cookies[this.cookie]; if (!this.fp || !raw || raw.length > 1024) return null;
    try { const p = JSON.parse(decrypt(this.cfg.sessionKey, Buffer.from(raw, 'base64url'), PASS_AAD)); return (this.noCode || p.c === this.fp) && p.x > Date.now() ? { code: this.fp, acceptedAt: new Date(p.a) } : null; } catch { return null; }
  }
  private guestPass(): BetaPass | null { return this.noCode && this.fp ? { code: this.fp, acceptedAt: new Date() } : null; }   // when the box was ticked stays on the account (adoptGuest)
  clear(reply: FastifyReply) { reply.clearCookie(this.cookie, { path: '/', httpOnly: true, secure: this.cfg.cookieSecure, sameSite: 'lax' }); }

  /* before a sign-up is sent to Supabase Auth: no pass or no room, no e-mail */
  async needPass(req: FastifyRequest, guest = false): Promise<BetaPass | null> {   // guest: ticked the box before playing, so is not asked again (never instead of a code)
    if (!this.on) return null;
    const p = this.passOf(req) || (guest ? this.guestPass() : null); if (!p) throw this.fp ? this.needed() : full();
    if (!await this.hasRoom()) throw full();
    const from = addrPrefix(req.ip);   // checked and counted in one go, so many at once are counted one by one
    if (this.spent(this.mails, from, MAIL_MAX)) throw fail(429, 'beta_try_later', 'Too many sign-ups from your connection today. Check your e-mail (and the spam folder), or ask us on Discord.');
    const now = Date.now(); if (this.today.until <= now) this.today = { n: 0, until: now + NEW_WINDOW_MS };
    if (this.today.n >= MAIL_REALM) throw fail(429, 'beta_try_later', 'So many people signed up today that we cannot send more e-mails. Please try again tomorrow, or ask us on Discord.');
    if (++this.today.n === MAIL_REALM) req.log.warn('beta: the sign-up e-mails of this day are used up; new sign-ups wait');
    this.count(this.mails, from);
    return p;
  }
  /* the sign-up was refused before any e-mail (a weak password): it takes nothing from the day's e-mails */
  notSent() { if (this.today.n) this.today.n--; }
  /* before a reset link is asked for */
  countReset(req: FastifyRequest) {
    if (!this.on) return; const from = addrPrefix(req.ip);
    if (this.spent(this.resets, from, RESET_MAX)) throw fail(429, 'beta_try_later', 'Too many password resets from your connection today. Check your e-mail (and the spam folder), or ask us on Discord.');
    this.count(this.resets, from);
  }
  /* the sign-up went through: remember the pass for that Supabase user until its first sign-in */
  async remember(authSubject: string, p: BetaPass) {
    await this.db.query(`insert into game.beta_passes (auth_subject, beta_code, accepted_at) values ($1, $2, $3)
      on conflict (auth_subject) do update set beta_code = excluded.beta_code, accepted_at = excluded.accepted_at, created_at = now()`, [authSubject, p.code, p.acceptedAt]);
  }

  /* a Supabase user without a game account signs in: make one, if it holds a pass and there is room. One at a time (advisory
     lock), so the limit holds however many arrive together */
  async admit(authSubject: string, displayName: string | null, who: Newcomer | null): Promise<{ id: string; status: string; created: boolean; kept?: boolean }> {
    /* the pass first, outside the lock: someone without one costs a read, not a turn in the queue */
    let pass = who?.pass || null;
    if (!pass && this.fp) {
      const r = await this.db.query(`select accepted_at from game.beta_passes where auth_subject = $1 and ($3 or beta_code = $2) and created_at > now() - interval '7 days'`, [authSubject, this.fp, this.noCode]);
      if (r.rowCount) pass = { code: this.fp, acceptedAt: r.rows[0].accepted_at };
    }
    if (!pass && who?.guest) pass = this.guestPass();
    if (!pass || pass.code !== this.fp) throw this.fp ? this.needed() : full();
    const from = addrPrefix(who?.ip || ''), given = pass;
    const made = await tx(this.db, async c => {
      await c.query(`select pg_advisory_xact_lock(hashtext('shardfall/beta-code'))`);
      const have = await c.query('select id, status from game.accounts where auth_subject = $1', [authSubject]);
      if (have.rowCount) return { ...have.rows[0], created: false };   // a second sign-in of the same user got here first
      if (await this.made(c as any) >= this.cfg.beta!.max) throw full();
      if (this.spent(this.fresh, from, NEW_MAX)) throw fail(403, 'beta_address', 'Several beta accounts were already made from your connection today. Try again tomorrow, or ask us on Discord.');
      const kept = who?.guest ? await adoptGuest(c, who.guest, authSubject, displayName, given) : null;   // the guest's account, with its character, takes the place
      const r = kept ? { rows: [kept] } : await c.query('insert into game.accounts (auth_subject, display_name, beta_code, beta_accepted_at) values ($1, $2, $3, $4) returning id, status', [authSubject, displayName, given.code, given.acceptedAt]);
      await c.query('delete from game.beta_passes where auth_subject = $1', [authSubject]);
      this.count(this.fresh, from);   // still inside the lock, so many at once are counted one by one
      return { ...r.rows[0], created: true, kept: !!kept };
    });
    if (made.created) this.seen = null;
    return made;
  }
  /* the same error code either way: the page words it, and a page from before 2026-12-24 knows only this one */
  private needed() { return fail(403, 'beta_code_required', this.noCode ? 'Tick the box to make an account: you must be 16 or older, and characters are wiped before launch.' : 'This is a closed beta. Enter your beta code to make an account.'); }
}
const full = () => fail(403, 'beta_full', 'The beta is full right now. No new accounts can be made.');
