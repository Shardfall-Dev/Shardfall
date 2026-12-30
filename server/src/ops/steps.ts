/* Where newcomers stop (docs/server/NEWCOMER_STEPS.md, 2026-12-25): how many people take each step from opening the page to half
   an hour of play, and which errors their browsers meet. Only day totals are kept: no account, address or name is written.

   The first steps are told by the page (POST /api/steps, tools/web/steps.js); from the sign-up on the server counts what it did
   itself. The page's steps count one visitor once a day: the server remembers a hash of address and browser, made with a random
   key that is thrown away with the day, in memory only. Our own tests are left out: headless browsers, load bots, the game
   mailbox's plus-addresses, Game Masters and PLAYER_ALERT_SKIP.

   Our ads (2026-12-26): a visitor who opened the page by an ad's link (utm_content=a or b) also counts under that ad, as the step
   "open:a" beside "open". A guest's account carries the ad (accounts.came_by) until five minutes of play, six days at most.

   Where they come from (owner, 2026-12-26; ops/arrival.ts): the site, the country and the kind of device count beside the total as
   "open:from:youtube", "open:land:PL" and "open:on:phone", for FROM_STEPS. A new account carries the three for 30 days, so that the
   owner sees them beside the new player's name.

   How their time in the world ends (2026-12-27): for a Greenhand each stay counts once when the character leaves the world, as
   "end:lost:min1" (how it ended : the last minute mark they had reached) and "stop:king" (the errand they stood before). A line that
   came back in time is no ending and counts as "resume:lost". "again" and "day1" count new and old accounts that came back.

   Which errands they give up (2026-12-30): somebody's errand a Greenhand takes or finishes counts as "quest:CG1:take" and "quest:CG1:done",
   and each one still in hand when a stay ends as "quest:CG1:held".

   Nothing in the game waits for any of this and every failure is swallowed here. */
import crypto = require('node:crypto');
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/pool';
import { checkMutationOrigin } from '../auth/guard';
import { addrPrefix } from './addr';
import { arrivalOf, sourceName, countryName, OTHER, type Arrival } from './arrival';
import { testAccount, type PlayerAlerts } from './player-alerts';

export const PAGE_STEPS = ['open', 'loaded', 'play', 'back', 'form'] as const;
export const STEPS = [...PAGE_STEPS, 'guest', 'signup', 'account', 'character', 'world', 'rats', 'bigrat', 'court', 'errand', 'fell', 'min1', 'min5', 'min10', 'min30', 'again', 'day1'] as const;
export type Step = (typeof STEPS)[number];
export const MARKS: [number, Step][] = [[60, 'min1'], [300, 'min5'], [600, 'min10'], [1800, 'min30']];   // seconds of play as a Greenhand, which every new account is
/* how a stay ended: pressed Leave world or signed out | the page was closed or reloaded | the line was lost | the page had met an error
   within ERROR_NEAR | the server restarted | anything else (another character, a Game Master, a slow line) */
export const ENDS = ['left', 'closed', 'lost', 'error', 'restart', 'other'] as const;
export type End = (typeof ENDS)[number];
export const STAGES = ['ghost', 'start', 'rats', 'king', 'court', 'errands'] as const;   // where they stood: dead | no market rat yet | some | on the way to the king | met him, no errand done | later
export type Stage = (typeof STAGES)[number];
export const markOf = (s: number) => MARKS.reduce((m, [at, step]) => s >= at ? step : m, 'min0');
export function endOf(c: { leaving?: boolean; noGrace?: boolean }, code: number, reason: string, broke: boolean): End {
  if (c.leaving || reason === 'leave') return 'left'; if (reason === 'no answer') return 'lost';   // the page's own words (src/online.js onLobbyClose, onDead)
  if (c.noGrace || code >= 4000 || code === 1013) return 'other'; if (broke) return 'error';
  return code === 1000 || code === 1001 || code === 1005 ? 'closed' : 'lost';   // 1001: a browser says so when its page goes; 1006: nobody said anything
}
/* where a newcomer stood, from the quests kept with the character (COURT: quests.ts) */
export function stageOf(quests: Record<string, { s: string; p?: number[] }> | null | undefined, ghost: boolean, auto: ReadonlySet<string>): Stage {
  const q = quests || {}, first = q.RM1, met = !!(q.COURT && q.COURT.p && q.COURT.p[0]);
  if (ghost) return 'ghost'; if (Object.keys(q).some(id => id !== 'COURT' && !auto.has(id) && q[id].s === 'done')) return 'errands'; if (met) return 'court';
  return first?.s === 'done' ? 'king' : first?.p?.[0] ? 'rats' : 'start';
}
/* somebody's errands taken and not finished, for a stay that ends */
export const heldOf = (quests: Record<string, { s: string }> | null | undefined, auto: ReadonlySet<string>) => Object.keys(quests || {}).filter(id => id !== 'COURT' && !auto.has(id) && quests![id].s === 'active');
export const ERRAND = ['take', 'done', 'held'] as const;
export type Errand = (typeof ERRAND)[number];
const ERROR_NEAR = 60_000, BROKE_MAX = 2000;
export const ADS = ['a', 'b'] as const;   // the same list as in tools/web/steps.js and the check on accounts.came_by
export type Ad = (typeof ADS)[number];
export const AD_STEPS = ['open', 'play', 'guest', 'world', 'min1', 'min5'] as const;   // what is counted for each ad; the last one ends it
export const adOf = (x: unknown): Ad | null => ADS.find(a => a === x) ?? null;   // anything else is no ad
export const FROM_STEPS = ['open', 'play', 'world', 'min5'] as const;   // what is counted by site, country and device
export const FROM_KINDS = ['from', 'land', 'on'] as const;
export type FromKind = (typeof FROM_KINDS)[number];
const FROM_DAYS = 30;   // then an account forgets where it came from; the privacy notice says so
const SITES_A_DAY = 40;   // names of sites counted by themselves in a day; anyone can make one up
const PEOPLE = 60;   // new players in the Game Master's list
const AD_DAYS = 6;   // then the ad goes off an account that never played five minutes; the privacy notice says at most 7
const FLUSH_MS = 60_000, KEEP_DAYS = 30, TELL_HOUR = 9;
const SEEN_MAX = 50_000, PER_ADDRESS = 200;   // visitors remembered in a day; steps one address may add in a day
const KINDS_A_DAY = 200;   // different errors written in a day
const ZONE = 'Europe/Warsaw';   // whose midnight ends a day: the owner's

const clock = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export function dayHour(ms: number): { day: string; hour: number } {
  const p = Object.fromEntries(clock.formatToParts(ms).map(x => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
export const dayBefore = (day: string) => new Date(Date.parse(day + 'T12:00:00Z') - 86400_000).toISOString().slice(0, 10);

/* what an error text may carry about a person goes: addresses, the query of a link, long codes, long quoted text.
   Anyone may send one, so every pattern here has to stay quick on a text made to be slow (tests/server/unit/steps.test.ts) */
export function scrub(s: string, max: number): string {
  return s.slice(0, max * 4).replace(/[^\S\n]+/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')
    .replace(/[^\s@"'<>()]{1,64}@[^\s@"'<>()/:]{1,190}\.[a-z]{2,}/gi, '[email]')
    .replace(/[?#][^\s)"']*?(?=:\d+(?::\d+)?(?:[\s)]|$)|[\s)"']|$)/g, '')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[address]')
    .replace(/(["'“`])[^"'“”`\n]{40,}(["'”`])/g, '$1…$2')
    .replace(/[\w-]{24,}/g, w => /\d/.test(w) ? '[code]' : w).slice(0, max);
}
/* "Safari 18, iPhone": enough to try it on the same kind of device, too coarse to tell people apart */
export function browserOf(ua: string): string {
  const v = (re: RegExp, n: string) => { const m = re.exec(ua); return m ? `${n} ${m[1]}` : ''; };
  const b = v(/Edg\w*\/(\d+)/, 'Edge') || v(/OPR\/(\d+)/, 'Opera') || v(/SamsungBrowser\/(\d+)/, 'Samsung') || v(/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox') || v(/(?:Chrome|CriOS)\/(\d+)/, 'Chrome') || v(/Version\/(\d+).*Safari/, 'Safari') || 'Other';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  return `${b}, ${os}`;
}
export const FROM_SAID = { type: 'string', maxLength: 80 } as const;   // what the page says led to it, in a request
const ROBOT = /headless|bot\b|crawl|spider|slurp|preview|lighthouse|monitor|facebookexternalhit/i;
export const ourAddress = (email: string) => /^anniabreen\+/i.test(email.trim());   // sign-up tests on the game's own mailbox

export interface BrowserError { place: string; message: string; stack?: string; build?: string }
interface ErrRow { day: string; kind: string; build: string; browser: string; place: string; message: string; stack: string; n: number }
export type FromCounts = Record<FromKind, Record<string, Partial<Record<Step, number>>>>;
export interface DayReport { day: string; ends: Partial<Record<End, Record<string, number>>>; stops: Partial<Record<Stage, number>>; resumed: Partial<Record<End, number>>; errands: Record<string, Partial<Record<Errand, number>>>; from: FromCounts; steps: Partial<Record<Step, number>>; ads: Partial<Record<Ad, Partial<Record<Step, number>>>>; errors: { kinds: number; n: number; top: string | null } }

export class Steps {
  private counts = new Map<string, number>();   // "day step" → not yet written
  private errors = new Map<string, ErrRow>();   // "day kind" → not yet written
  private kinds = new Set<string>();
  private day = ''; private key: Buffer = Buffer.alloc(0); private seen = new Set<string>(); private sites = new Set<string>(); private from = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null; private busy: Promise<void> | null = null;
  private broke = new Map<string, number>(); private pending = new Set<Promise<void>>();
  private told = ''; private tellAfter = 0;
  errandName = (id: string) => id;   // the quest's name, for the morning post
  footer = '';   // the last line of the morning post: where the live page is (ops/live-page.ts)
  constructor(private cfg: Pick<Config, 'gm' | 'playerAlerts' | 'originSecret'>, private db: Db, private alerts: PlayerAlerts | null,
    private log: { warn(o: object, m: string): void }, private now: () => number = Date.now) {}

  start() { if (!this.timer) { this.timer = setInterval(() => { void this.flush().then(() => this.tell()); }, FLUSH_MS); this.timer.unref(); } return this; }
  async stop() { if (this.timer) clearInterval(this.timer); this.timer = null; await Promise.all(this.pending); await this.flush(); }

  private today() {
    const { day } = dayHour(this.now());
    if (day !== this.day) { this.day = day; this.key = crypto.randomBytes(32); this.seen.clear(); this.sites.clear(); this.from.clear(); this.kinds.clear(); this.broke.clear(); }
    return day;
  }
  private add(step: Step) { this.bump(step); }
  private bump(step: string) { const k = this.today() + ' ' + step; this.counts.set(k, (this.counts.get(k) || 0) + 1); }
  private addAd(step: Step, ad: Ad | null) { if (ad && (AD_STEPS as readonly string[]).includes(step)) this.bump(step + ':' + ad); }

  private addFrom(step: Step, a: { from: string | null; country: string | null; device: string | null }) {
    if (!a.from || !(FROM_STEPS as readonly string[]).includes(step)) return;
    let from = a.from; if (from.includes('.') && !this.sites.has(from)) { if (this.sites.size >= SITES_A_DAY) from = OTHER; else this.sites.add(from); }
    this.bump(`${step}:from:${from}`); if (a.country) this.bump(`${step}:land:${a.country}`); if (a.device) this.bump(`${step}:on:${a.device}`);
  }
  arrival(req: Pick<FastifyRequest, 'headers'>, said: unknown): Arrival { return arrivalOf(this.cfg.originSecret, req, said); }

  /* a step of somebody not signed in: one visitor counts once a day, and once a day for each ad that brought them */
  visit(step: Step, req: Pick<FastifyRequest, 'ip' | 'headers'>, ad: Ad | null = null, said: unknown = null) {
    const ua = String(req.headers['user-agent'] || ''); if (!ua || ROBOT.test(ua)) return; this.today();
    const from = addrPrefix(req.ip), mark = (s: string) => crypto.createHmac('sha256', this.key).update(`${s}\n${from}\n${ua}`).digest('base64');
    const id = mark(step), adId = ad && (AD_STEPS as readonly string[]).includes(step) ? mark(step + ':' + ad) : null, fresh = !this.seen.has(id), freshAd = !!adId && !this.seen.has(adId);
    const n = this.from.get(from) || 0; if (!fresh && !freshAd || n >= PER_ADDRESS || this.seen.size >= SEEN_MAX) return;
    this.from.set(from, n + 1); if (fresh) { this.seen.add(id); this.add(step); this.addFrom(step, this.arrival(req, said)); } if (freshAd) { this.seen.add(adId!); this.addAd(step, ad); }
  }

  /* is this account the owner's, a Game Master's or a test's? Unknown counts as a player */
  async ours(accountId: string): Promise<boolean> {
    const skip = this.cfg.playerAlerts?.skip; if (skip?.has(accountId) || this.cfg.gm.accounts?.has(accountId)) return true;
    const r = (await this.db.query(`select a.auth_subject as subject, array(select lower(c.name) from game.characters c where c.account_id = a.id) as names from game.accounts a where a.id = $1`, [accountId])).rows[0];
    return !r || String(r.subject).startsWith('loadbot:') || (r.names as string[]).some(n => skip?.has(n)) || await testAccount(this.db, String(r.subject));
  }
  private async quietly(f: () => Promise<void>) { try { await f(); } catch (e) { this.log.warn({ err: (e as Error).message }, 'newcomer steps: not counted'); } }
  private async adBy(accountId: string): Promise<Ad | null> { return adOf((await this.db.query('select came_by from game.accounts where id = $1', [accountId])).rows[0]?.came_by); }
  /* the account was just made by this request: where its player came from. Before any step of the account is counted */
  arrived(accountId: string, req: Pick<FastifyRequest, 'headers'>, said: unknown) {
    return this.quietly(async () => { const a = this.arrival(req, said); await this.db.query('update game.accounts set came_from = $2, came_country = $3, came_device = $4 where id = $1', [accountId, a.from, a.country, a.device]); });
  }
  /* a step of an account; the caller says it once */
  account(step: Step, accountId: string) {
    return this.quietly(async () => {
      if (await this.ours(accountId)) return; this.add(step);
      if ((FROM_STEPS as readonly string[]).includes(step)) {
        const a = (await this.db.query('select came_from as "from", came_country as country, came_device as device from game.accounts where id = $1', [accountId])).rows[0]; if (a) this.addFrom(step, a);
      }
      if (!(AD_STEPS as readonly string[]).includes(step)) return;
      const ad = await this.adBy(accountId); this.addAd(step, ad);
      if (ad && step === 'min5') await this.db.query('update game.accounts set came_by = null where id = $1', [accountId]);   // nothing more is counted by it
    });
  }
  /* a guest was made, perhaps by somebody an ad brought */
  async guest(accountId: string, ad: unknown) {
    const by = adOf(ad); if (by) await this.quietly(async () => { await this.db.query('update game.accounts set came_by = $2 where id = $1', [accountId, by]); });
    await this.account('guest', accountId);
  }
  /* a character was made: counts when it is the account's first */
  character(accountId: string) {
    return this.quietly(async () => { const n = (await this.db.query('select count(*)::int as n from game.characters where account_id = $1', [accountId])).rows[0].n; if (n === 1 && !await this.ours(accountId)) this.add('character'); });
  }
  /* a character came into the world: counts when nobody of the account ever did. Call it before the character is marked as played */
  entered(accountId: string) {
    return this.quietly(async () => {
      const r = (await this.db.query('select max(c.last_played_at) as last, max(a.created_at) as made from game.accounts a left join game.characters c on c.account_id = a.id where a.id = $1', [accountId])).rows[0];
      if (!r?.last) return this.account('world', accountId);
      const day = this.today(); if (dayHour(+r.last).day >= day) return;   // already here today
      await this.account('again', accountId); if (dayHour(+r.made).day === dayBefore(day)) await this.account('day1', accountId);
    });
  }
  /* a newcomer's stay in the world is over; the caller asks once, when the character leaves it */
  ended(accountId: string, how: End, seconds: number, stage: Stage, held: string[] = []) {
    const p: Promise<void> = this.quietly(async () => { if (await this.ours(accountId)) return; this.bump(`end:${how}:${markOf(seconds)}`); this.bump('stop:' + stage); for (const id of held) this.bump(`quest:${id}:held`); }).finally(() => { this.pending.delete(p); });
    this.pending.add(p); return p;
  }
  /* a newcomer took or finished somebody's errand */
  errand(accountId: string, quest: string, what: 'take' | 'done') { return this.quietly(async () => { if (!await this.ours(accountId)) this.bump(`quest:${quest}:${what}`); }); }
  /* a newcomer came back before the character left the world: a reload, or a line that was lost and found */
  resumed(accountId: string, how: End) { return this.quietly(async () => { if (!await this.ours(accountId)) this.bump('resume:' + how); }); }
  /* did this address and browser report an error just now? Kept in memory as the same keyed mark as a visit, never written */
  private brokeKey(ip: string, ua: string) { this.today(); return crypto.createHmac('sha256', this.key).update(`broke\n${addrPrefix(ip)}\n${ua}`).digest('base64'); }
  brokeNear(ip: string, ua: string) { const at = this.broke.get(this.brokeKey(ip, ua)); return at !== undefined && this.now() - at < ERROR_NEAR; }
  /* seconds of play went from a to b */
  played(accountId: string, a: number, b: number) { for (const [s, step] of MARKS) if (a < s && b >= s) void this.account(step, accountId); }

  error(e: BrowserError, ua: string, ip = '') {
    if (ROBOT.test(ua)) return; if (ip) { const k = this.brokeKey(ip, ua); if (this.broke.has(k) || this.broke.size < BROKE_MAX) this.broke.set(k, this.now()); }
    const day = this.today(), build = scrub(e.build || '?', 20), browser = browserOf(ua), place = scrub(e.place, 20), message = scrub(e.message, 300), stack = scrub(e.stack || '', 1200);
    const kind = crypto.createHash('sha256').update([build, browser, place, message, stack.split('\n').slice(0, 3).join('\n')].join('\n')).digest('hex').slice(0, 16), k = day + ' ' + kind;
    if (!this.kinds.has(kind)) { if (this.kinds.size >= KINDS_A_DAY) return; this.kinds.add(kind); this.log.warn({ kind, build, browser, place, message }, 'error in a player\'s browser'); }
    const r = this.errors.get(k); if (r) r.n++; else this.errors.set(k, { day, kind, build, browser, place, message, stack, n: 1 });
  }

  /* write what was counted. What cannot be written stays for the next time */
  flush(): Promise<void> { return this.busy ||= this.write().finally(() => { this.busy = null; }); }
  private async write() {
    const c = this.counts, e = this.errors; this.counts = new Map(); this.errors = new Map();
    try {
      for (const [k, n] of c) { const [day, step] = k.split(' '); await this.db.query(`insert into game.step_counts (day, step, n) values ($1, $2, $3) on conflict (day, step) do update set n = game.step_counts.n + excluded.n`, [day, step, n]); c.delete(k); }
      for (const [k, r] of e) {
        await this.db.query(`insert into game.browser_errors (day, kind, build, browser, place, message, stack, n) values ($1,$2,$3,$4,$5,$6,$7,$8)
          on conflict (day, kind) do update set n = game.browser_errors.n + excluded.n, last_at = now()`, [r.day, r.kind, r.build, r.browser, r.place, r.message, r.stack, r.n]); e.delete(k);
      }
    } catch (err) {
      for (const [k, n] of c) this.counts.set(k, (this.counts.get(k) || 0) + n);
      for (const [k, r] of e) { const now = this.errors.get(k); if (now) now.n += r.n; else this.errors.set(k, r); }
      this.log.warn({ err: (err as Error).message }, 'newcomer steps: not written, kept for later');
    }
  }
  async purge() {
    await this.db.query('update game.accounts set came_by = null where came_by is not null and created_at < now() - make_interval(days => $1)', [AD_DAYS]);
    await this.db.query('update game.accounts set came_from = null, came_country = null, came_device = null where came_from is not null and created_at < now() - make_interval(days => $1)', [FROM_DAYS]);
    await this.db.query(`delete from game.browser_errors where day < current_date - $1::int`, [KEEP_DAYS]);
  }

  /* the last days, newest first */
  async report(days: number): Promise<{ days: DayReport[]; errors: any[]; people: any[]; names: Record<string, string> }> {
    await this.flush(); const today = this.today();
    const s = (await this.db.query(`select day::text as day, step, n from game.step_counts where step <> 'told' and day > $1::date - $2::int`, [today, days])).rows;
    const e = (await this.db.query(`select day::text as day, build, browser, place, message, stack, n, last_at from game.browser_errors where day > $1::date - $2::int order by day desc, n desc`, [today, days])).rows;
    const out: DayReport[] = [];
    for (let d = today, i = 0; i < days; i++, d = dayBefore(d)) {
      const es = e.filter((x: any) => x.day === d), steps: DayReport['steps'] = {}, ads: DayReport['ads'] = {}, from: FromCounts = { from: {}, land: {}, on: {} }, ends: DayReport['ends'] = {}, stops: DayReport['stops'] = {}, resumed: DayReport['resumed'] = {}, errands: DayReport['errands'] = {};
      for (const x of s) { if (x.day !== d) continue; const [kind, of, mark] = x.step.split(':'); if (kind === 'end') { (ends[of as End] ||= {})[mark] = x.n; continue; } if (kind === 'stop') { stops[of as Stage] = x.n; continue; } if (kind === 'quest') { (errands[of] ||= {})[mark as Errand] = x.n; continue; } if (kind === 'resume') { resumed[of as End] = x.n; continue; }
        const [step, by, name] = x.step.split(':') as [Step, string?, string?], ad = adOf(by); if (name && by! in from) { (from[by as FromKind][name] ||= {})[step] = x.n; continue; } if (!by) steps[step] = x.n; else if (ad) (ads[ad] ||= {})[step] = x.n; }
      out.push({ day: d, steps, ads, from, ends, stops, resumed, errands, errors: { kinds: es.length, n: es.reduce((a: number, x: any) => a + x.n, 0), top: es.length ? es[0].message : null } });
    }
    return { days: out, errors: e.slice(0, 50), people: await this.people(),
      names: Object.fromEntries(out.flatMap(d => [...Object.keys(d.from.from).map(x => [x, sourceName(x)]), ...Object.keys(d.from.land).map(x => [x, countryName(x)])])) };
  }
  /* the new players of the last 30 days who came into the world, newest first: the Game Master's list. What is known about them,
     which for a guest is not who they are. Accounts from before this was recorded have no site */
  private async people() {
    const rows = (await this.db.query(`select a.id, a.auth_subject as subject, a.created_at, a.guest_until is not null as guest, a.came_from, a.came_country, a.came_device, a.greenhand_s, a.greenhand_end,
        max(c.last_played_at) as played, array_agg(c.name order by c.created_at) as names,
        (array_agg(c.quests order by c.last_played_at desc nulls last))[1] as quests, (array_agg(c.position order by c.last_played_at desc nulls last))[1] as position
      from game.accounts a join game.characters c on c.account_id = a.id
      where a.status = 'active' and a.created_at > now() - make_interval(days => $1) and a.auth_subject not like 'loadbot:%'
      group by a.id having max(c.last_played_at) is not null order by a.created_at desc limit $2`, [FROM_DAYS, PEOPLE])).rows, out = [];
    for (const r of rows) {
      if (await this.ours(r.id)) continue;
      out.push({ names: r.names, guest: r.guest, since: r.created_at, played: r.played, minutes: Math.floor(r.greenhand_s / 60), more: r.greenhand_end !== null, quests: r.quests, x: r.position?.x ?? null, y: r.position?.y ?? null, from: r.came_from && sourceName(r.came_from), country: r.came_country && countryName(r.came_country), device: r.came_device });
    }
    return out;
  }

  /* once a day, in the morning, yesterday's numbers go to the private channel the player pings use. Nothing happened: nothing said */
  async tell() {
    try {
      const now = this.now(), { day, hour } = dayHour(now), y = dayBefore(day);
      if (!this.alerts || hour < TELL_HOUR || this.told === y || now < this.tellAfter) return;
      const r = (await this.report(2)).days[1]; if (!Object.keys(r.steps).length && !r.errors.n) { this.told = y; return; }
      const mine = await this.db.query(`insert into game.step_counts (day, step, n) values ($1, 'told', 1) on conflict do nothing`, [y]);   // said once, also across restarts
      if (mine.rowCount && !await this.alerts.say(summary(r, this.errandName) + (this.footer && '\n' + this.footer))) { await this.db.query(`delete from game.step_counts where day = $1 and step = 'told'`, [y]); this.tellAfter = now + 3600_000; return; }
      this.told = y;
    } catch (e) { this.tellAfter = this.now() + 3600_000; this.log.warn({ err: (e as Error).message }, 'newcomer steps: the daily summary was not sent'); }
  }
}

export function summary(r: DayReport, name: (id: string) => string = id => id): string {
  const n = (s: Step) => r.steps[s] || 0, date = new Date(r.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return [`**Newcomers on ${date}**`,
    `Opened the page: **${n('open')}**`, `Game loaded: **${n('loaded')}**`, `Pressed Play: **${n('play')}**${n('back') ? ` (${n('back')} already signed in)` : ''}`, `Saw the sign-up form: **${n('form')}**`,
    ...(n('guest') ? [`Started as a guest: **${n('guest')}**`] : []), `Sent it: **${n('signup')}**`, `Confirmed the email: **${n('account')}**`, `Made a character: **${n('character')}**`, `Entered the world: **${n('world')}**`, `Finished the rats: **${n('rats')}**, the big rat: **${n('bigrat')}**, met the king: **${n('court')}**, a first errand after him: **${n('errand')}**; deaths: **${n('fell')}**`,
    `New players who reached 1 / 5 / 10 / 30 minutes: **${n('min1')} / ${n('min5')} / ${n('min10')} / ${n('min30')}**`,
    ...endLines(r), ...errandLines(r, name), ...(n('again') ? [`Came back on a later day: **${n('again')}**${n('day1') ? ` (${n('day1')} new the day before)` : ''}`] : []),
    ...ADS.flatMap(ad => { const x = r.ads[ad]; if (!x) return []; const m = (s: Step) => x[s] || 0; return [`From ad ${ad}: opened **${m('open')}**, pressed Play **${m('play')}**, guest **${m('guest')}**, in the world **${m('world')}**, 1 / 5 minutes **${m('min1')} / ${m('min5')}**`]; }),
    ...fromLines(r.from),
    r.errors.n ? `Errors in browsers: **${r.errors.n}** of ${r.errors.kinds} kind${r.errors.kinds === 1 ? '' : 's'}, most often \`${(r.errors.top || '').replace(/[`\n]/g, ' ').slice(0, 150)}\`` : 'Errors in browsers: none'].join('\n');
}

/* "Stays that ended: 5. Pressed Leave 1, closed the page 3 (2 before 1 min), line lost 1" and where they stood */
const END_SAID: Record<End, string> = { left: 'pressed Leave', closed: 'closed the page', lost: 'line lost', error: 'after an error', restart: 'server restart', other: 'other' };
const STAGE_SAID: Record<Stage, string> = { ghost: 'as a ghost', start: 'before the first rat', rats: 'among the rats', king: 'on the way to the king', court: 'after the king', errands: 'after an errand' };
const total = (o: Record<string, number> | undefined) => Object.values(o || {}).reduce((a, b) => a + b, 0);
function endLines(r: DayReport): string[] {
  const ends = ENDS.map(e => [e, total(r.ends[e]), r.ends[e]?.min0 || 0] as const).filter(x => x[1]), back = total(r.resumed as Record<string, number>); if (!ends.length && !back) return [];
  return [`Stays of new players that ended: **${ends.reduce((a, x) => a + x[1], 0)}**${ends.length ? ` (${ends.map(([e, n, early]) => `${END_SAID[e]} **${n}**${early ? `, ${early} in the first minute` : ''}`).join('; ')})` : ''}${back ? `; back in time after a break: **${back}**` : ''}`,
    ...(total(r.stops as Record<string, number>) ? [`They stopped: ${STAGES.filter(s => r.stops[s]).map(s => `${STAGE_SAID[s]} **${r.stops[s]}**`).join(', ')}`] : [])];
}

/* "Errands taken 9, finished 4. In hand when a stay ended: The Cemetery Gate 3" */
function errandLines(r: DayReport, name: (id: string) => string): string[] {
  const all = Object.entries(r.errands), sum = (k: Errand) => all.reduce((a, [, x]) => a + (x[k] || 0), 0), held = all.filter(([, x]) => x.held).sort((a, b) => b[1].held! - a[1].held! || (a[0] < b[0] ? -1 : 1));
  return all.length ? [`Errands of new players: taken **${sum('take')}**, finished **${sum('done')}**${held.length ? `. In hand when a stay ended: ${held.slice(0, 5).map(([id, x]) => `${name(id)} **${x.held}**`).join(', ')}${held.length > 5 ? `, and ${held.length - 5} more` : ''}` : ''}`] : [];
}

/* "YouTube 12 (2 played)": how many opened the page, and how many of the new players came into the world */
function fromLines(f: FromCounts): string[] {
  const line = (title: string, k: FromKind, name: (x: string) => string) => {
    const all = Object.entries(f[k]).map(([x, n]) => ({ x, open: n.open || 0, world: n.world || 0 })).filter(e => e.open || e.world).sort((a, b) => b.open - a.open || b.world - a.world || (a.x < b.x ? -1 : 1));
    return all.length ? [`${title}: ${all.slice(0, 8).map(e => `${name(e.x)} **${e.open}**${e.world ? ` (${e.world} new in the world)` : ''}`).join(', ')}${all.length > 8 ? `, and ${all.length - 8} more` : ''}`] : [];
  };
  return [...line('Came from', 'from', sourceName), ...line('Countries', 'land', countryName), ...line('Playing on', 'on', x => x)];
}

export function registerStepRoutes(app: FastifyInstance, cfg: Config, steps: Steps) {
  /* open to anyone, so small, from our own page only, and few a minute from one address */
  app.post<{ Body: { step: Step; ad?: string; from?: string } }>('/api/steps', { bodyLimit: 512, config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['step'], properties: { step: { type: 'string', enum: [...PAGE_STEPS] }, ad: { type: 'string', maxLength: 40 }, from: FROM_SAID } } } },
  async (req, reply) => { checkMutationOrigin(cfg, req); steps.visit(req.body.step, req, adOf(req.body.ad), req.body.from); return reply.code(204).send(); });
  app.post<{ Body: BrowserError }>('/api/browser-error', { bodyLimit: 8192, config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    schema: { body: { type: 'object', additionalProperties: false, required: ['place', 'message'], properties: { place: { type: 'string', maxLength: 20 }, message: { type: 'string', minLength: 1, maxLength: 600 }, stack: { type: 'string', maxLength: 3000 }, build: { type: 'string', maxLength: 20 } } } } },
  async (req, reply) => { checkMutationOrigin(cfg, req); steps.error(req.body, String(req.headers['user-agent'] || ''), req.ip); return reply.code(204).send(); });
}
