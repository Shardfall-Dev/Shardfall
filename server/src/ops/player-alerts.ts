/* A ping on the owner's phone when somebody starts playing (owner, 2026-12-24; docs/server/PLAYER_ALERTS.md): the server
   posts one short message to a Discord webhook, into a private channel. It says the character's name and whether the player
   is new; for a new one also the site that led here, the country and the kind of device (ops/arrival.ts). Never an address or an account. Nothing in the game waits for Discord: the post is sent and forgotten, and every
   failure is swallowed here. The webhook address is a password (PLAYER_ALERT_WEBHOOK, a secret) and is never logged. */
import type { Db } from '../db/pool';
import { arrivalLine } from './arrival';

export interface PlayerAlertConfig {
  webhook: string;
  mention: string | null;   // the Discord user to ping (a numeric id)
  skip: Set<string>;        // lower-case account ids and character names that never ping: the owner and testers
}

export const QUIET_MS = 30 * 60_000;   // back within this long after last playing: the same visit, no second ping
const HOURLY = 20;                     // at most this many pings an hour, so a rush (or a flood of sign-ups) cannot bury the phone

/* PLAYER_ALERT_WEBHOOK unset: off. A wrong value only switches the pings off (with a warning): it must never stop the game. */
export function playerAlertConfig(e: NodeJS.ProcessEnv): PlayerAlertConfig | null {
  const webhook = (e.PLAYER_ALERT_WEBHOOK || '').trim(); if (!webhook) return null;
  if (!/^https:\/\/(?:[a-z]+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(webhook) && !(e.NODE_ENV === 'test' && webhook.startsWith('http://127.0.0.1:'))) {
    console.error('Anniabreen Online server: PLAYER_ALERT_WEBHOOK is not a Discord webhook address; player pings are off'); return null;
  }
  const mention = (e.PLAYER_ALERT_MENTION || '').trim();
  return { webhook, mention: /^\d{15,22}$/.test(mention) ? mention : null,
    skip: new Set((e.PLAYER_ALERT_SKIP || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)) };
}

export class PlayerAlerts {
  private last = new Map<string, number>();   // account → when it was last seen in the world by this process
  private sent: number[] = [];

  constructor(private cfg: PlayerAlertConfig, private db: Db, private gms: Set<string> | null,
    private log: { warn(o: object, msg: string): void }, private now: () => number = Date.now) {}

  /* the character left the world */
  left(accountId: string) { this.last.set(accountId, this.now()); }

  /* A character of this account came into the world (not a reconnect to one still standing there). Call it before the
     character is marked as played; it resolves once it has read what it needs, never rejects, and does not wait for Discord. */
  async entered(accountId: string, name: string): Promise<void> {
    try {
      const seenHere = this.last.get(accountId), now = this.now(); this.last.set(accountId, now);
      if (this.cfg.skip.has(accountId) || this.gms?.has(accountId)) return;
      /* the database remembers across restarts: updated_at moves with every save */
      const r = (await this.db.query(`select a.auth_subject as subject, a.came_from, a.came_country, a.came_device, max(c.last_played_at) as played,
          max(c.updated_at) filter (where c.last_played_at is not null) as saved, array_agg(lower(c.name)) as names
        from game.accounts a join game.characters c on c.account_id = a.id where a.id = $1 group by a.id`, [accountId])).rows[0];
      if (!r || String(r.subject).startsWith('loadbot:') || (r.names as string[]).some(n => this.cfg.skip.has(n))) return;
      const fresh = !r.played;
      const seen = Math.max(seenHere || 0, r.saved ? new Date(r.saved).getTime() : 0);
      if (!fresh && now - seen < QUIET_MS) return;
      if (await testAccount(this.db, String(r.subject))) return;
      this.sent = this.sent.filter(t => now - t < 3600_000);
      if (this.sent.length >= HOURLY) return;
      this.sent.push(now);
      const guest = String(r.subject).startsWith('guest:'), whence = arrivalLine({ from: r.came_from, country: r.came_country, device: r.came_device }), more = whence && ' ' + whence;
      void this.post(fresh ? guest ? `New guest: **${plain(name)}** just entered the world, without an email so far.${more}` : `New player: **${plain(name)}** just entered the world.${more}` : `**${plain(name)}**${guest ? ' (guest)' : ''} is playing.`);
    } catch (e) { this.log.warn({ err: (e as Error).message }, 'player ping: could not look the player up'); }
  }

  /* a line for the same channel that pings nobody (ops/steps.ts). True: Discord has it */
  say(text: string) { return this.post(text, null); }

  private async post(text: string, m = this.cfg.mention): Promise<boolean> {
    try {
      const res = await fetch(this.cfg.webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ username: 'Town Crier', content: (m ? `<@${m}> ` : '') + text, allowed_mentions: { parse: [], users: m ? [m] : [] } }) });
      await res.body?.cancel();
      if (!res.ok) this.log.warn({ status: res.status }, 'player ping refused by Discord');
      return res.ok;
    } catch (e) { this.log.warn({ err: (e as Error).name }, 'player ping not sent'); return false; }   // the name only: a message may carry the address
  }
}

/* our own sign-up tests use plus-addresses of the game's mailbox. The address is compared in the database and never read out;
   where the table is not there or not readable, the account counts as a player */
export async function testAccount(db: Db, subject: string): Promise<boolean> {
  try { return !!(await db.query(`select 1 from auth.users where id::text = $1 and email like 'anniabreen+%'`, [subject])).rowCount; }
  catch { return false; }
}

const plain = (name: string) => name.replace(/([\\*_~`|>])/g, '\\$1');
