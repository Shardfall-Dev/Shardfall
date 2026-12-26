/* Guest play (owner 2026-12-25, docs/server/GUESTS.md): one press puts a stranger in the online world; the character is deleted
   after 7 days unless the player adds an e-mail address, and then it is kept with everything on it.

   A guest is an ordinary game account without a Supabase user: auth_subject 'guest:<random>', guest_until set. Whoever holds the
   session cookie is the guest; there is nothing to sign in with. Routes refuse guests unless they say otherwise (auth/guard.ts).

   Not a way round anything:
     · the beta's places: a guest takes none and has its own number (GUEST_MAX). Adding an e-mail goes through Beta.admit like any
       new account and takes a place there. However many bots come as guests, sign-up by e-mail stays open. In the world guests may
       hold at most GUEST_SHARE of the connections (realtime/gateway.ts).
     · the limits per address: a few guests a day from one address (IPv6: also from its /48), counted in the database, so a restart
       does not start them afresh. The Turnstile check, where it is on, covers this door too.
     · 16+ and the wipe: the box is ticked before the account is made, and when is written on it.
     · bans, suspensions and mutes: no guest from an address where a sanctioned account played in the last 30 days, or from a browser
       that was signed in to one (sf_known cookie). Those people may still sign up with an e-mail, as before.
     · a real beta code: with one in force there is no guest play at all.
   A guest cannot own what would be left standing without an owner: houses, vendors, contracts, adverts, a sworn side (world.ts). */
import crypto = require('node:crypto');
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db, Tx } from '../db/pool';
import { tx } from '../db/pool';
import { randomToken, sha256, encrypt, decrypt } from './crypto';
import { fail } from './guard';
import { audit } from './sessions';
import type { Beta } from './beta';
import { AuthError, type SupabaseAuth } from './supabase';
import { addrPrefix } from '../ops/addr';
import { journalGone } from '../world/ledger';

export const GUEST_DAYS = 7;
export const GUEST_SHARE = 0.5;   // of the ordinary places in the world
const IDLE_S = 120, IDLE_HOURS = 24;   // when every place is taken: a guest who played less than two minutes in all and not for a day makes room
const PER_ADDRESS = 3, PER_WIDE = 9;   // new guests in 24 hours
const GRACE_DAYS = 1;   // the e-mail was asked for near the end: this much longer to open it, once
const CLAIM_DAYS = 30;   // a confirmed e-mail whose player has not signed in yet keeps the character this long
const ADDRESS_DAYS = 30;
const KNOWN_AAD = 'shardfall/known-browser/v1', KNOWN_MS = 180 * 86400_000;

export interface GuestConfig { max: number }
export function guestConfig(e: Record<string, string | undefined>): GuestConfig | null {
  if (!/^(1|true|yes|on)$/i.test((e.GUEST_PLAY || '').trim())) return null;
  const raw = (e.GUEST_MAX || '').trim(); if (raw && !/^\d{1,5}$/.test(raw)) throw new Error('GUEST_MAX must be a whole number from 0 to 99999');
  return { max: raw ? Number(raw) : 300 };
}

/* the IPv6 /48 of an address; null for IPv4 */
export function widePrefix(ip: string): string | null { const p = addrPrefix(ip); return p.endsWith('::/64') ? p.slice(0, -5).split(':').slice(0, 3).join(':') + '::/48' : null; }

/* a guest's account becomes the account of this Supabase user, in the caller's transaction. Null: it is no guest any more. Its
   sessions end here; the routes hand the running game over to the new one (Gateway.guestKept) */
export async function adoptGuest(c: Db | Tx, guestId: string, subject: string, displayName: string | null, beta: { code: string; acceptedAt: Date } | null): Promise<{ id: string; status: string } | null> {
  const r = await c.query(`update game.accounts set auth_subject = $2, guest_until = null, character_slots = default, display_name = coalesce(display_name, $3),
      beta_code = $4, beta_accepted_at = coalesce(beta_accepted_at, $5), updated_at = now()
    where id = $1 and guest_until is not null and status = 'active' returning id, status`, [guestId, subject, displayName, beta?.code ?? null, beta?.acceptedAt ?? null]);
  if (!r.rowCount) return null;
  await c.query('delete from game.guest_claims where account_id = $1 or auth_subject = $2', [guestId, subject]);
  await c.query(`update game.sessions set revoked_at = now(), revoked_reason = 'guest_kept' where account_id = $1 and revoked_at is null`, [guestId]);
  await audit(c, guestId, 'account.guest_kept', {});
  return r.rows[0];
}

/* what would be left in the world without an owner if this account went (an account deletion refuses, a purge waits) */
export async function heldInWorld(db: Db | Tx, accountId: string): Promise<'owns_house' | 'hires_vendor' | 'holds_contract' | null> {
  const hs = await db.query(`select 1 from game.houses h where h.account_id = $1 or exists (select 1 from game.characters c where c.account_id = $1 and (h.lists -> 'coowners') ? c.id::text) limit 1`, [accountId]);
  if (hs.rowCount) return 'owns_house';
  const book = (key: string, list: string) => db.query(`select 1 from game.world_state ws, jsonb_array_elements(case when jsonb_typeof(ws.data -> $3) = 'array' then ws.data -> $3 else '[]'::jsonb end) e where ws.key = $2 and e ->> 'a' = $1::text limit 1`, [accountId, key, list]);
  if ((await book('vendors', 'v')).rowCount) return 'hires_vendor';
  if ((await book('contracts', 'r')).rowCount) return 'holds_contract';
  return null;
}
/* the account, its characters and what it filed go; the row stays, empty. In the caller's transaction. → the sessions ended */
export async function eraseAccount(c: Tx, accountId: string, why: Record<string, unknown> = {}): Promise<string[]> {
  await c.query(`update game.accounts set status = 'deleted', deleted_at = now(), display_name = null, guide_since = null, guide_by = null, guest_until = null, first_played_at = null, beta_email_key = null, came_by = null, came_from = null, came_country = null, came_device = null, auth_subject = 'deleted:' || id::text, updated_at = now() where id = $1`, [accountId]);
  await journalGone(c, 'ch.account_id = $1', [accountId]);   // MP-02-04: their gold is a sink
  await c.query('delete from game.characters where account_id = $1', [accountId]);   // items cascade
  await c.query('delete from game.beta_keepers where account_id = $1', [accountId]);   // off the beta list; its names are free
  await c.query('delete from game.help_pages where account_id = $1', [accountId]);   // MP-08d: the pages it filed
  await c.query('delete from game.guest_claims where account_id = $1', [accountId]);
  await c.query(`delete from game.account_addresses where account_id = $1 and not exists (select 1 from game.account_sanctions s where s.account_id = $1 and s.lifted_at is null and (s.until is null or s.until > now()))`, [accountId]);
  const r = await c.query(`update game.sessions set revoked_at = now(), revoked_reason = 'account_deleted' where account_id = $1 and revoked_at is null returning id`, [accountId]);
  await audit(c, accountId, 'account.deleted', why);
  return r.rows.map((x: any) => x.id as string);
}

type Log = { info(o: object, m: string): void; warn(o: object, m: string): void; error(o: object, m: string): void };
export interface GuestWorld {   // what the realm says about its guests
  room(): boolean;                                  // may another guest come into the world now?
  busy(characterId: string): boolean;               // in the world, joining, or still being saved
  gone(accountId: string, characterIds: string[], sessionIds: string[]): void;   // the account was deleted
}

export class Guests {
  world: GuestWorld | null = null;
  private seen: { at: number; open: boolean } | null = null;
  private warned = 0;
  constructor(private cfg: Config, private db: Db, private beta: Beta, private log: Log | null = null) {}

  /* a code in force is a door guests would walk round */
  get on() { return !!this.cfg.guest && this.cfg.guest.max > 0 && (!this.beta.on || !!this.cfg.beta!.noCode); }
  private key(what: string) { return crypto.createHmac('sha256', this.cfg.sessionKey).update('shardfall/address/v1:' + what).digest('hex').slice(0, 32); }
  private async live(c: { query: Db['query'] } = this.db) { return Number((await c.query(`select count(*)::int as n from game.accounts where guest_until is not null and status = 'active'`)).rows[0].n); }

  /* for /api/config, counted at most every 5 seconds: null when there is no guest play here */
  async public() {
    if (!this.on) return null;
    if (!this.seen || Date.now() - this.seen.at > 5000) {
      try { this.seen = { at: Date.now(), open: (!this.beta.on || await this.beta.hasRoom()) && await this.live() < this.cfg.guest!.max }; } catch { this.seen = null; }
    }
    return { open: (this.seen ? this.seen.open : true) && (!this.world || this.world.room()), days: GUEST_DAYS };
  }

  /* ---- who has been here ---- */
  private get cookie() { return this.cfg.cookiePrefix + 'sf_known'; }
  /* this browser was signed in to that account (sealed: it says nothing to anyone, and cannot be made up) */
  remember(reply: FastifyReply, accountId: string) {
    if (!this.cfg.guest) return;
    reply.setCookie(this.cookie, encrypt(this.cfg.sessionKey, accountId, KNOWN_AAD).toString('base64url'), { path: '/', httpOnly: true, secure: this.cfg.cookieSecure, sameSite: 'lax', maxAge: KNOWN_MS / 1000 });
  }
  private knownAccount(req: FastifyRequest): string | null {
    const raw = req.cookies[this.cookie]; if (!raw || raw.length > 512) return null;
    try { const id = decrypt(this.cfg.sessionKey, Buffer.from(raw, 'base64url'), KNOWN_AAD); return /^[0-9a-f-]{36}$/.test(id) ? id : null; } catch { return null; }
  }
  /* somebody with an account of their own (not a guest's) was signed in here: the title offers the sign-in before a new guest. Says only yes or no */
  async returning(req: FastifyRequest): Promise<boolean> {
    const id = this.knownAccount(req); if (!id) return false;
    try { return !!(await this.db.query(`select 1 from game.accounts where id = $1 and guest_until is null and status = 'active'`, [id])).rowCount; } catch { return false; }
  }
  /* an account plays from this address (or tried to, under a ban). Never fails its caller */
  async saw(accountId: string, ip: string) {
    try { await this.db.query(`insert into game.account_addresses (account_id, addr) values ($1, $2) on conflict (account_id, addr) do update set seen_at = now()`, [accountId, this.key(addrPrefix(ip))]); }
    catch (e) { this.log?.warn({ err: (e as Error).message }, 'an address was not noted'); }
  }
  private async sanctioned(req: FastifyRequest): Promise<boolean> {
    return !!(await this.db.query(`select 1 from game.account_sanctions s where s.lifted_at is null and (s.until is null or s.until > now())
      and (s.account_id = $1::uuid or exists (select 1 from game.account_addresses a where a.account_id = s.account_id and a.addr = $2 and a.seen_at > now() - make_interval(days => ${ADDRESS_DAYS}))) limit 1`,
      [this.knownAccount(req), this.key(addrPrefix(req.ip))])).rowCount;
  }

  /* ---- the door ---- */
  async start(req: FastifyRequest): Promise<{ token: string; csrf: string; accountId: string; until: Date }> {
    if (!this.on) throw fail(404, 'guest_off', 'There is no guest play here. Make an account with your email.');
    if (await this.sanctioned(req)) throw fail(403, 'guest_unavailable', 'Guest play is not available on your connection. You can make an account with your email.');
    if (this.beta.on && !await this.beta.hasRoom()) throw fail(403, 'beta_full', 'The beta is full right now, so a guest could not keep a character. Please come back another day.');
    if (this.world && !this.world.room()) throw busy();
    const addr = this.key(addrPrefix(req.ip)), w = widePrefix(req.ip), wide = w && this.key(w);
    const token = randomToken(32), csrf = randomToken(24);
    const made = await tx(this.db, async c => {
      await c.query(`select pg_advisory_xact_lock(hashtext('shardfall/guests'))`);   // one at a time: the limits hold however many come together
      const n = (await c.query(`select count(*) filter (where addr = $1)::int as near, count(*) filter (where wide = $2)::int as wide from game.guest_starts where at > now() - interval '24 hours'`, [addr, wide])).rows[0];
      if (n.near >= PER_ADDRESS || wide && n.wide >= PER_WIDE) throw fail(429, 'guest_address', 'Several guests already came from your connection today. Make an account with your email, or try again tomorrow.');
      if (await this.live(c as any) >= this.cfg.guest!.max) {
        if (Date.now() - this.warned > 3600_000) { this.warned = Date.now(); this.log?.warn({ max: this.cfg.guest!.max }, 'guest play: every guest place is taken (GUEST_MAX); newcomers are sent to the sign-up'); }
        throw busy();
      }
      const a = (await c.query(`insert into game.accounts (auth_subject, character_slots, guest_until, beta_accepted_at) values ($1, 1, now() + make_interval(days => ${GUEST_DAYS}), now()) returning id, guest_until`, ['guest:' + randomToken(24)])).rows[0];
      await c.query('insert into game.guest_starts (addr, wide) values ($1, $2)', [addr, wide]);
      await c.query(`insert into game.sessions (token_hash, account_id, kind, csrf_token, provider_tokens, expires_at) values ($1, $2, 'full', $3, $4, $5)`,
        [sha256(token), a.id, csrf, encrypt(this.cfg.sessionKey, '{}', 'shardfall/session-tokens/v1'), a.guest_until]);
      await audit(c, a.id, 'account.guest', {});
      return a;
    });
    this.seen = null; await this.saw(made.id, req.ip);
    return { token, csrf, accountId: made.id, until: new Date(made.guest_until) };
  }

  /* ---- keeping the character ---- */
  /* the guest asked for the e-mail: this Supabase user, once confirmed, gets the guest's account */
  async claim(accountId: string, subject: string, tag: string) {
    await this.db.query(`insert into game.guest_claims (auth_subject, account_id, tag) values ($1, $2, $3) on conflict (auth_subject, account_id) do update set tag = excluded.tag, created_at = now()`, [subject, accountId, tag]);
  }
  async extend(accountId: string) {
    await this.db.query(`update game.accounts set guest_until = greatest(guest_until, least(now() + make_interval(days => ${GRACE_DAYS}), created_at + make_interval(days => ${GUEST_DAYS + GRACE_DAYS})))
      where id = $1 and guest_until is not null`, [accountId]);
    await this.db.query(`update game.sessions s set expires_at = a.guest_until from game.accounts a where a.id = $1 and s.account_id = a.id and a.guest_until is not null and s.revoked_at is null`, [accountId]);
  }
  /* a Supabase user without a game account signs in: which guest is it? The one in this browser if it asked for this user's e-mail,
     else the one whose sign-up settled the password. An address somebody else typed too is never given to that somebody */
  async guestOf(subject: string, userTag: unknown, here: string | null, reset = false): Promise<string | null> {   // reset: by a reset link, which does not prove who typed the sign-up: a guest under a sanction is not handed over
    const rows = (await this.db.query(`select g.account_id, g.tag from game.guest_claims g where g.auth_subject = $1 and not ($2 and exists
      (select 1 from game.account_sanctions s where s.account_id = g.account_id and s.lifted_at is null and (s.until is null or s.until > now())))`, [subject, reset])).rows as { account_id: string; tag: string }[];
    return rows.find(r => r.account_id === here)?.account_id ?? rows.find(r => userTag === r.tag || userTag === 'choose:' + r.tag)?.account_id ?? null;
  }

  /* ---- hourly: guests whose time is up, those who never came into the world, and in a full house those who only looked in ---- */
  async purge(auth: SupabaseAuth): Promise<number> {
    const full = !!this.cfg.guest && await this.live() >= this.cfg.guest.max;
    await this.db.query(`delete from game.guest_starts where at < now() - interval '2 days'`);
    await this.db.query(`delete from game.account_addresses where seen_at < now() - make_interval(days => ${ADDRESS_DAYS})`);
    const DUE = `a.guest_until is not null and a.status = 'active' and (a.guest_until < now()
      or a.created_at < now() - interval '1 hour' and not exists (select 1 from game.characters c where c.account_id = a.id and c.last_played_at is not null)
        and not exists (select 1 from game.sessions s where s.account_id = a.id and s.revoked_at is null and s.last_seen_at > now() - interval '1 hour')
      or ${full} and a.greenhand_s < ${IDLE_S} and a.greenhand_end is null and a.created_at < now() - interval '${IDLE_HOURS} hours' and not exists (select 1 from game.characters c where c.account_id = a.id and c.last_played_at > now() - interval '${IDLE_HOURS} hours')
        and not exists (select 1 from game.guest_claims g where g.account_id = a.id))`;
    const due = (await this.db.query(`select a.id, a.guest_until < now() - make_interval(days => ${CLAIM_DAYS}) as late, a.guest_until < now() - make_interval(days => ${GRACE_DAYS}) as over from game.accounts a where ${DUE} order by a.guest_until limit 200`)).rows as { id: string; late: boolean; over: boolean }[];
    let n = 0;
    for (const { id, late, over } of due) {
      const chars = (await this.db.query('select id from game.characters where account_id = $1', [id])).rows.map((r: any) => r.id as string);
      if (chars.some(c => this.world?.busy(c))) continue;   // it leaves the world first; the next hour
      if (!late && await this.confirmed(auth, id, !over)) continue;   // the e-mail was confirmed: the character waits for its player to sign in
      const held = await heldInWorld(this.db, id); if (held) { this.log?.error({ account: id, held }, 'a guest whose time is up holds something in the world; not deleted'); continue; }
      const ended = await tx(this.db, async c => {
        const still = await c.query(`select 1 from game.accounts a where a.id = $1 and ${DUE} for update`, [id]);   // kept in the meantime: not touched
        return still.rowCount ? eraseAccount(c, id, { guest: true }) : null;
      });
      if (ended) { n++; this.world?.gone(id, chars, ended); }
    }
    if (n) { this.seen = null; this.log?.info({ guests: n }, 'guests whose time was up were deleted'); }
    return n;
  }
  private async confirmed(auth: SupabaseAuth, accountId: string, unsure: boolean): Promise<boolean> {
    if (!auth.hasServiceKey) return false;
    for (const r of (await this.db.query('select auth_subject from game.guest_claims where account_id = $1', [accountId])).rows) {
      try { if ((await auth.adminGetUser(r.auth_subject)).email_confirmed_at) return true; }
      catch (e) { if (unsure && (!(e instanceof AuthError) || e.status !== 404)) return true; }   // cannot be known now: nothing is deleted on a guess, for a day
    }
    return false;
  }
}
const busy = () => fail(503, 'guest_full', 'Every guest place is taken right now. Make an account with your email, or try again later.');
