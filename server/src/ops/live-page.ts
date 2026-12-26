/* The owner's live page (owner, 2026-12-26: "make live webpage with simple password for me to check? Who where when from where";
   docs/server/LIVE_PAGE.md): /players shows who is in the world now, the new players of the last 30 days and the day totals.

     GET  /players             the page itself: no data in it, nothing to learn from it
     POST /api/players/login   {password} → a cookie for 30 days
     GET  /api/players/live    the numbers; 401 without that cookie

   The password: PLAYERS_PAGE_PASSWORD (a host secret), else one made from SESSION_ENCRYPTION_KEY, which the server tells the private
   Discord channel of the player pings, so nothing has to be set up and nothing is in the repository. With neither there is no page.
   The cookie is signed with a key made from the password too: a new password ends every sign-in.
   Shown are character names and coarse facts. Never an email, an account id or an address. */
import crypto = require('node:crypto');
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { checkMutationOrigin, fail } from '../auth/guard';
import { safeEqual } from '../auth/crypto';
import { COURT, cleanQuests, type QuestBook } from '../world/quests';
import { sourceName, countryName, type Device } from './arrival';
import type { PlayerAlerts } from './player-alerts';
import type { Steps } from './steps';
import { placeName, type PlaceData } from './whereabouts';
import { livePageHtml, livePagePolicy } from './live-page-html';

const PLAY_S = 5 * 3600;   // the server counts seconds of play only this far (shared/greenhand.js PLAY_S)
const DAY = 86400_000, SIGNED_IN = 30 * DAY, FRESH_MS = 4000, SLOW_MS = 60_000, DAYS = 14;
const WRONG_AN_HOUR = 60;   // wrong passwords from everywhere together; then nobody new gets in until the hour is over
export const PAGE = '/players';
export const MIN_PASSWORD = 8;

/* what the gateway knows about a character in the world */
export interface InWorld { characterId: string; accountId: string; name: string; guest: boolean; since: number; actedAt: number | null; connected: boolean; country: string | null; device: Device | null;
  x: number; y: number; ghost: boolean; seconds: number; stopped: boolean; quests: unknown }

const mac = (key: crypto.BinaryLike, text: string) => crypto.createHmac('sha256', key).update(text).digest();
/* ten letters and digits that cannot be mistaken for one another, in two groups: about 49 bits */
export function madePassword(sessionKey: Buffer): string {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789', b = mac(sessionKey, 'shardfall/players-page/v1'); let s = '';
  for (let i = 0; s.length < 10; i++) if (b[i] < 248) s += A[b[i] % A.length];
  return s.slice(0, 5) + '-' + s.slice(5);
}
const typed = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, '');   // a phone keyboard adds capitals and spaces

export class LivePage {
  readonly password: string; readonly own: boolean;
  private key: Buffer; private cookie: string; private wrong: number[] = [];
  private fresh: { at: number; p: Promise<object> } | null = null; private slow: { at: number; p: ReturnType<Steps['report']> } | null = null;

  constructor(private cfg: Pick<Config, 'sessionKey' | 'cookiePrefix' | 'cookieSecure' | 'publicUrl' | 'playersPassword'>, private db: Db, private steps: Steps,
    private world: { inWorld(): InWorld[] }, private places: PlaceData, private book: QuestBook | null, private now: () => number = Date.now) {
    this.own = !!cfg.playersPassword; this.password = cfg.playersPassword || madePassword(cfg.sessionKey);
    this.key = mac(cfg.sessionKey, 'shardfall/players-page/cookie/v1\n' + this.password); this.cookie = cfg.cookiePrefix + 'sf_players';
  }

  /* the cookie of a right password; null: wrong, 'wait': too many wrong ones */
  login(given: string): string | null | 'wait' {
    const now = this.now(); this.wrong = this.wrong.filter(t => now - t < 3600_000); if (this.wrong.length >= WRONG_AN_HOUR) return 'wait';
    const h = (s: string) => mac(this.key, typed(s)).toString('hex');
    if (!safeEqual(h(given), h(this.password))) { this.wrong.push(now); return null; }
    const until = String(now + SIGNED_IN); return `${this.cookie}=${until}.${this.sign(until)}; Path=/; Max-Age=${SIGNED_IN / 1000}; HttpOnly; SameSite=Strict${this.cfg.cookieSecure ? '; Secure' : ''}`;
  }
  private sign(until: string) { return mac(this.key, until).toString('base64url'); }
  signedIn(req: Pick<FastifyRequest, 'cookies'>): boolean {
    const m = /^(\d{13})\.([\w-]{43})$/.exec(req.cookies[this.cookie] || ''); return !!m && safeEqual(m[2], this.sign(m[1])) && Number(m[1]) > this.now();
  }

  live(): Promise<object> {
    const now = this.now(); if (!this.fresh || now - this.fresh.at >= FRESH_MS) { const p = this.read(now); this.fresh = { at: now, p }; p.catch(() => { if (this.fresh?.p === p) this.fresh = null; }); }
    return this.fresh.p;
  }
  private async read(now: number) {
    if (!this.slow || now - this.slow.at >= SLOW_MS) { const p = this.steps.report(DAYS); this.slow = { at: now, p }; p.catch(() => { if (this.slow?.p === p) this.slow = null; }); }
    const online = this.world.inWorld(), ids = [...new Set(online.map(o => o.accountId))];
    const [report, rows, ours] = await Promise.all([this.slow.p, ids.length ? this.db.query('select id, created_at, came_from, came_country, came_device from game.accounts where id = any($1)', [ids]) : { rows: [] as any[] },
      Promise.all(ids.map(async id => [id, await this.steps.ours(id)] as const))]);
    const acc = new Map(rows.rows.map((r: any) => [r.id, r])), mine = new Map(ours), iso = (t: number) => new Date(t).toISOString();
    return {
      at: iso(now),
      online: online.sort((a, b) => a.since - b.since).map(o => {
        const a: any = acc.get(o.accountId) || {}, country = o.country || a.came_country;
        return { name: o.name, ours: mine.get(o.accountId) !== false, guest: o.guest, joined: a.created_at || null, since: iso(o.since), acted: o.actedAt === null ? null : iso(o.actedAt), connected: o.connected, ghost: o.ghost,
          minutes: Math.floor(o.seconds / 60), more: o.stopped || o.seconds >= PLAY_S, place: placeName(this.places, o.x, o.y), quests: this.quests(o.quests),
          from: a.came_from ? sourceName(a.came_from) : null, country: country ? countryName(country) : null, device: o.device || a.came_device || null };
      }),
      people: report.people.map(p => ({ names: p.names, guest: p.guest, joined: p.since, played: p.played, minutes: p.minutes, more: p.more, quests: this.quests(p.quests), place: p.x === null ? null : placeName(this.places, p.x, p.y),
        from: p.from, country: p.country, device: p.device })),
      days: report.days.map(d => ({ day: d.day, steps: d.steps, from: d.from })), names: report.names,
    };
  }
  private quests(raw: unknown): { done: number; now: string[] } {
    const q = Object.entries(cleanQuests(this.book, raw)).filter(([id]) => id !== COURT.ID);
    return { done: q.filter(([, v]) => v.s === 'done').length, now: q.filter(([, v]) => v.s === 'active').map(([id]) => this.book!.byId.get(id)!.n) };
  }

  /* the address and the password for the private channel. A password the owner chose is never repeated */
  line() { return `Live page: ${this.cfg.publicUrl.origin}${PAGE} ${this.own ? '(your own password)' : `· password \`${this.password}\``}`; }
  /* said once for each password, also across restarts: the row's step only marks it (day 2000-01-01 is in no report) */
  async tell(alerts: Pick<PlayerAlerts, 'say'>) {
    const mark = 'told:' + mac(this.key, 'told').toString('hex').slice(0, 12);
    if (!(await this.db.query(`insert into game.step_counts (day, step, n) values ('2000-01-01', $1, 1) on conflict do nothing`, [mark])).rowCount) return;
    if (!await alerts.say('**Who is playing, live**\n' + this.line())) await this.db.query(`delete from game.step_counts where day = '2000-01-01' and step = $1`, [mark]);
  }
}

export function registerLivePage(app: FastifyInstance, cfg: Config, page: LivePage) {
  const quiet = (reply: any) => reply.header('x-robots-tag', 'noindex, nofollow, noarchive');
  app.get(PAGE, async (_req, reply) => quiet(reply).header('cache-control', 'no-store').header('content-security-policy', livePagePolicy).type('text/html; charset=utf-8').send(livePageHtml));
  app.post<{ Body: { password: string } }>('/api/players/login', { bodyLimit: 512, config: { rateLimit: { max: 8, timeWindow: '10 minutes' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['password'], properties: { password: { type: 'string', minLength: 1, maxLength: 100 } } } } }, async (req, reply) => {
    checkMutationOrigin(cfg, req); const r = page.login(req.body.password); quiet(reply);
    if (r === 'wait') throw fail(429, 'rate_limited', 'Too many wrong passwords. Try again in an hour.');
    if (!r) { req.log.warn('live page: wrong password'); throw fail(401, 'wrong_password', 'That is not the password.'); }
    return reply.header('set-cookie', r).code(204).send();
  });
  app.get('/api/players/live', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    quiet(reply); if (!page.signedIn(req)) throw fail(401, 'not_signed_in', 'The password, please.');
    return page.live();
  });
}
