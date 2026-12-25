/* What everyone who played the beta keeps at launch (owner 2026-12-25, docs/server/BETA_KEEPSAKE.md): their characters' names, a
   beta cape and a title. Two realms have a part in it:

   the beta realm (BETA_CODE / BETA_MAX_ACCOUNTS set) writes down who earned it, as it happens: game.accounts.first_played_at when a
     character is first in the world (Characters.markPlayed), and beta_email_key, a one-way code made from the confirmed e-mail
     address. The address itself stays with Supabase Auth. Nobody without a confirmed address gets a key, so nobody without one is
     on the list, and so no guest (auth/guests.ts) before it adds one: at launch the address is the only thing that says who somebody is.
   the launch realm, a fresh database and perhaps another Supabase project, holds the list brought over by ops/beta-list.ts
     (game.beta_keepers, game.beta_names). Whoever signs in there with the same confirmed address is tied to it here; their names
     are theirs to take (Characters.create refuses them to anyone else), and each of their characters gets the title and the cape as
     it enters the world (Characters.keepsake).

   The key is scrypt over the address with a fixed salt, the same on every realm: slow to try addresses against, and no secret that
   could be lost between the beta and launch. The list is private all the same. */
import crypto = require('node:crypto');
import type { Db } from '../db/pool';
import { AuthError, type AuthUser, type SupabaseAuth } from '../auth/supabase';

const SALT = 'shardfall/beta-keepsake/v1';
type Log = { info(o: object, m: string): void; warn(o: object, m: string): void };

export function emailKey(email: string): Promise<string> {
  return new Promise((res, rej) => crypto.scrypt(email.trim().toLowerCase(), SALT, 32, (e, k) => (e ? rej(e) : res(k.toString('hex')))));
}
/* the address a user has proved is theirs, or null (none, not confirmed yet, or one of our own sign-up tests) */
export function provenEmail(u: AuthUser | null | undefined): string | null {
  const e = u && u.email_confirmed_at && typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
  return e && !/^anniabreen\+/.test(e) ? e : null;
}

export class BetaKeepsake {
  constructor(private db: Db, private beta: boolean) {}

  /* a sign-in, or a check with the sign-in service, showed who this account is */
  async seen(accountId: string, u: AuthUser): Promise<void> {
    const email = provenEmail(u); if (!email) return;
    if (this.beta) { await this.db.query('update game.accounts set beta_email_key = $2 where id = $1 and beta_email_key is distinct from $2', [accountId, await emailKey(email)]); return; }
    /* launch: only while somebody on the list has not come yet, and never twice for one account */
    const open = await this.db.query('select 1 where exists (select 1 from game.beta_keepers where account_id is null) and not exists (select 1 from game.beta_keepers where account_id = $1)', [accountId]);
    if (open.rowCount) await this.db.query('update game.beta_keepers set account_id = $1, claimed_at = now() where email_key = $2 and account_id is null', [accountId, await emailKey(email)]);
  }

  /* once at the start. Beta: whoever played before this was built and has not signed in since gets a key too, asked from Supabase
     one by one. Launch: says so when the list was never brought over */
  async start(auth: SupabaseAuth, log: Log): Promise<void> {
    if (!this.beta) {
      if (!(await this.db.query('select 1 from game.beta_keepers limit 1')).rowCount) log.info({}, 'no beta list on this realm (docs/server/BETA_KEEPSAKE.md): at launch it must be brought over before the doors open');
      return;
    }
    if (!auth.hasServiceKey) return;
    const list = (await this.db.query(`select id, auth_subject from game.accounts where first_played_at is not null and beta_email_key is null and status = 'active' and guest_until is null and auth_subject not like 'loadbot:%' order by created_at`)).rows;
    let n = 0;
    for (const a of list) {
      try { await this.seen(a.id, await auth.adminGetUser(a.auth_subject)); n++; }
      catch (e) { if (e instanceof AuthError && !e.unavailable && e.status !== 429) continue; log.warn({ err: (e as Error).message, done: n, of: list.length }, 'beta list: stopped early; the next start goes on'); return; }
    }
    if (list.length) log.info({ looked: n }, 'beta list: players from before were looked up');
  }
}
