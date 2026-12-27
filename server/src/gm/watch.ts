/* PL-03-06 — the suspicious-activity log for moderators (docs/server/SUSPICIOUS_ACTIVITY.md, table game.suspicious_activity).
   The server counts a few signals per character, account or client address in sliding windows and, when one passes its limit,
   writes ONE row (a "flag") for a moderator to review in the GM panel; it never acts on its own. A moderator looks, marks the
   flag reviewed with a note, and may mute or suspend the account through PL-11-01 (gm/sanctions.ts).
     · gold_gain        gold a character gained from a source (loot, sales, quests, …) or from another character, per window.
                        Not counted: bank notes cashed, a GM's grant, the journal's opening and reconcile rows.
     · item_gain        items that came to a character from somewhere else (a pile, remains, another character, a vendor), per window.
                        Made or gathered items are not counted: those are paced by the actions themselves.
     · skill_gain       skill and stat gains a character made by use (never a paid lesson), per window.
     · trade_churn      completed trades and player-vendor deals a character took part in, per window.
     · input_flood      movement intents a character's client sent beyond the server's tick rate (a speed hack's only way in: the
                        server simulates every step, so a client can never set a position or a speed; it can only send too many).
     · action_flood     messages refused by a connection's rate limit, per account.
     · signin_failed    wrong email-or-password sign-ins from one client address.
     · gm_signin_failed wrong Game Master passwords or codes on one account (an account that is not a GM trying is a flag too).
     · accounts_per_ip  different accounts that entered the world from one client address (households and cafés share one: review).
     · machine_cadence  (anticheat audit 2026-12-18) one kind of command sent CADENCE.run times in a row at intervals no human hand
                        keeps: their spread under CADENCE.sdMs over a mean of at least CADENCE.minMeanMs. A script on a timer
                        does that; a person reacting to the game, even practised, does not. Measured on arrival, so network jitter
                        can only hide a script, never make a person look like one. Walking, pings and resyncs are not counted.
     · marathon         (same) minutes an account sent gameplay commands in (walking included), per window: one person does
                        not play 18 of 24 hours day after day; an unattended macro or a shared account does.
   The limits are the host's secret: SUSPICION_THRESHOLDS (JSON, `{"gold_gain":{"limit":50000,"minutes":60},…}`), read at start.
   The defaults below are only for development and tests; production without the secret still runs them and says so at start
   and in /api/metrics (suspicion.secretThresholds false), because a public limit is one a cheat can stay just under.
   Addresses are never kept in the clear: a keyed hash (IPv6 by its /64), as the banner war's anti-farm rule keeps them.
   One flag per signal and subject per window (no flood of rows for one cheat); counters live in memory and start again at a
   restart (a flag already written stays). Everything here runs off the tick: the world and the gateway only call note().
   Pure apart from the sink it is given. */
import crypto = require('node:crypto');
import { addrPrefix } from '../ops/addr';   // IPv6 by its /64 (anticheat audit 2026-12-18, O-04)

export const SIGNALS = ['gold_gain', 'item_gain', 'skill_gain', 'trade_churn', 'input_flood', 'action_flood', 'signin_failed', 'gm_signin_failed', 'accounts_per_ip', 'machine_cadence', 'marathon'] as const;
export type Signal = typeof SIGNALS[number];
export interface Threshold { limit: number; minutes: number }
export type Thresholds = Record<Signal, Threshold>;
/* development defaults (production reads SUSPICION_THRESHOLDS). input_flood: the tick is 20 a second, so 1,200 a minute is the
   most a client can use; half as much again over a whole minute is no network bunching. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  gold_gain: { limit: 50_000, minutes: 60 },
  item_gain: { limit: 600, minutes: 60 },
  skill_gain: { limit: 300, minutes: 60 },
  trade_churn: { limit: 60, minutes: 60 },
  input_flood: { limit: 1_800, minutes: 1 },
  action_flood: { limit: 20, minutes: 5 },
  signin_failed: { limit: 20, minutes: 15 },
  gm_signin_failed: { limit: 3, minutes: 60 },
  accounts_per_ip: { limit: 5, minutes: 24 * 60 },
  machine_cadence: { limit: 1, minutes: 60 },     // one machine-exact run is already a reason to look
  marathon: { limit: 18 * 60, minutes: 24 * 60 },  // active in 18 of the last 24 hours
};
/* machine_cadence: how regular a run must be. A person's taps spread by tens of milliseconds at the very least; a timer's by a few. */
export const CADENCE = { run: 40, sdMs: 8, minMeanMs: 250, maxMeanMs: 10 * 60_000 };
/* commands never judged for cadence: the client sends these on its own clock (walking batches, keep-alive pings, a resync) */
export const CADENCE_SKIP = new Set(['move', 'ping', 'resync', 'hello', 'hotbar', 'kit']);
/* a GM sign-in failure, an input flood and a crowd of accounts read as attempts; the rest may be luck and wait for a look */
export const SEVERITY: Record<Signal, 'high' | 'review'> = {
  gold_gain: 'review', item_gain: 'review', skill_gain: 'review', trade_churn: 'review', input_flood: 'high', action_flood: 'review',
  signin_failed: 'review', gm_signin_failed: 'high', accounts_per_ip: 'review', machine_cadence: 'review', marathon: 'review',
};
export const LABEL: Record<Signal, string> = {
  gold_gain: 'Gold gained fast', item_gain: 'Items gained fast', skill_gain: 'Skill gains fast', trade_churn: 'Many trades and vendor deals',
  input_flood: 'Movement sent faster than the game runs (speed hack?)', action_flood: 'Actions sent faster than allowed',
  signin_failed: 'Many failed sign-ins from one address', gm_signin_failed: 'Failed Game Master sign-ins', accounts_per_ip: 'Many accounts from one address',
  machine_cadence: 'Actions at machine-exact intervals (script or bot?)', marathon: 'Playing almost round the clock (unattended macro or shared account?)',
};

/* SUSPICION_THRESHOLDS → the full table (defaults for any signal it leaves out). Throws on anything malformed: a typo must never
   quietly switch a signal off. */
export function parseThresholds(raw: string | undefined): { table: Thresholds; secret: boolean } {
  const table = JSON.parse(JSON.stringify(DEFAULT_THRESHOLDS)) as Thresholds;
  if (!raw || !raw.trim()) return { table, secret: false };
  let o: any; try { o = JSON.parse(raw); } catch { throw new Error('SUSPICION_THRESHOLDS is not valid JSON'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('SUSPICION_THRESHOLDS must be a JSON object of signal: { limit, minutes }');
  for (const k of Object.keys(o)) {
    if (!(SIGNALS as readonly string[]).includes(k)) throw new Error('SUSPICION_THRESHOLDS names an unknown signal: ' + k + ' (known: ' + SIGNALS.join(', ') + ')');
    const v = o[k], lim = v && v.limit, min = v && v.minutes;
    if (!Number.isFinite(lim) || lim < 1 || !Number.isInteger(min) || min < 1 || min > 7 * 24 * 60) throw new Error('SUSPICION_THRESHOLDS.' + k + ' needs a limit of at least 1 and whole minutes from 1 to 10080');
    table[k as Signal] = { limit: lim, minutes: min };
  }
  return { table, secret: true };
}

/* the keyed hash an address is kept as (IPv6 by its /64, the household's prefix) */
export function addressKey(ip: string, key: string): string {
  return 'a:' + crypto.createHmac('sha256', key).update(addrPrefix(ip)).digest('hex').slice(0, 16);
}
export const isLoopback = (ip: string) => { const s = String(ip || '').toLowerCase().replace(/^::ffff:/, ''); return s === '::1' || s.startsWith('127.') || s === 'localhost'; };

export interface Flag {
  signal: Signal; severity: 'high' | 'review'; accountId: string | null; characterId: string | null; subject: string;
  value: number; limit: number; minutes: number; detail: Record<string, unknown>; at: number;
}

/* one sliding window: per-minute buckets, summed over the window */
class Window {
  private b = new Map<number, number>();
  add(min: number, v: number, span: number) { this.b.set(min, (this.b.get(min) || 0) + v); for (const k of this.b.keys()) if (k <= min - span) this.b.delete(k); }
  sum(min: number, span: number) { let s = 0; for (const [k, v] of this.b) if (k > min - span) s += v; return s; }
  last() { let m = -Infinity; for (const k of this.b.keys()) if (k > m) m = k; return m; }
}

export class SuspicionWatch {
  private counts = new Map<string, Window>();         // signal|subject → window
  private sets = new Map<string, Map<string, number>>(); // accounts_per_ip: address → account → minute last seen
  private flagged = new Map<string, number>();         // signal|subject → when it was last flagged (ms)
  private cad = new Map<string, { last: number; iv: number[] }>();   // machine_cadence: character|command → arrival gaps (ms)
  private activeMin = new Map<string, number>();       // marathon: account → the last minute it was counted in
  stats = { noted: 0, flags: 0, suppressed: 0, sinkErrors: 0, bySignal: {} as Record<string, number> };
  ignoreLoopback = true;                               // tests switch it off; in production every address is a real client's
  constructor(public table: Thresholds, public secret: boolean, private sink: (f: Flag) => void, private addrSecret: string = crypto.randomBytes(32).toString('hex'),
    private now: () => number = Date.now) {}

  /* add v to a signal's count for a subject; a flag when the window's sum passes the limit (at most one per window) */
  note(signal: Signal, subject: string, v: number, who: { accountId?: string | null; characterId?: string | null } = {}, detail: Record<string, unknown> = {}) {
    if (!v || !Number.isFinite(v) || !subject) return;   // a negative v takes back (gold dropped is not gold gained when picked up again)
    const t = this.table[signal], at = this.now(), min = Math.floor(at / 60_000), key = signal + '|' + subject;
    let w = this.counts.get(key); if (!w) this.counts.set(key, w = new Window());
    w.add(min, v, t.minutes); this.stats.noted++;
    const sum = w.sum(min, t.minutes);
    if (v > 0 && sum >= t.limit) this.raise(signal, key, subject, sum, who, detail, at);
  }
  /* accounts_per_ip: an account entered the world from an address */
  entered(accountId: string, ip: string, characterId?: string) {
    if (!accountId || !ip || (this.ignoreLoopback && isLoopback(ip))) return;
    const t = this.table.accounts_per_ip, at = this.now(), min = Math.floor(at / 60_000), addr = addressKey(ip, this.addrSecret);
    let s = this.sets.get(addr); if (!s) this.sets.set(addr, s = new Map());
    s.set(accountId, min); for (const [k, m] of s) if (m <= min - t.minutes) s.delete(k);
    this.stats.noted++;
    if (s.size >= t.limit) this.raise('accounts_per_ip', 'accounts_per_ip|' + addr, addr, s.size, { accountId, characterId: characterId ?? null }, { address: addr, accounts: [...s.keys()].slice(0, 50) }, at);
  }
  /* a wrong email-or-password sign-in from an address */
  signInFailed(ip: string) {
    if (!ip || (this.ignoreLoopback && isLoopback(ip))) return;
    const addr = addressKey(ip, this.addrSecret); this.note('signin_failed', addr, 1, {}, { address: addr });
  }
  address(ip: string) { return addressKey(ip, this.addrSecret); }
  /* a gameplay command arrived from a character's connection (the gateway, after the rate limit and the protocol check):
     marathon counts the minute once per account; machine_cadence keeps the last CADENCE.run gaps between commands of one kind */
  acted(accountId: string, characterId: string, type: string) {
    if (!accountId || !characterId || type === 'ping' || type === 'hello') return;
    const at = this.now(), min = Math.floor(at / 60_000), who = { accountId, characterId };
    if (this.activeMin.get(accountId) !== min) { this.activeMin.set(accountId, min); this.note('marathon', accountId, 1, who, {}); }
    if (CADENCE_SKIP.has(type)) return;
    const k = characterId + '|' + type, r = this.cad.get(k);
    if (!r) { this.cad.set(k, { last: at, iv: [] }); return; }
    const gap = at - r.last; r.last = at;
    if (gap > CADENCE.maxMeanMs) { r.iv.length = 0; return; }   // a long pause starts a new run
    r.iv.push(gap); if (r.iv.length > CADENCE.run) r.iv.shift();
    if (r.iv.length < CADENCE.run) return;
    const c = cadenceOf(r.iv);
    if (c.meanMs >= CADENCE.minMeanMs && c.sdMs <= CADENCE.sdMs) { r.iv.length = 0; this.note('machine_cadence', characterId, 1, who, { command: type, meanMs: Math.round(c.meanMs), sdMs: Math.round(c.sdMs * 10) / 10, run: CADENCE.run }); }
  }

  private raise(signal: Signal, key: string, subject: string, value: number, who: { accountId?: string | null; characterId?: string | null }, detail: Record<string, unknown>, at: number) {
    const t = this.table[signal], last = this.flagged.get(key);
    if (last !== undefined && at - last < t.minutes * 60_000) { this.stats.suppressed++; return; }
    this.flagged.set(key, at); this.stats.flags++; this.stats.bySignal[signal] = (this.stats.bySignal[signal] || 0) + 1;
    const f: Flag = { signal, severity: SEVERITY[signal], accountId: who.accountId ?? null, characterId: who.characterId ?? null, subject,
      value: Math.round(value), limit: t.limit, minutes: t.minutes, detail, at };
    try { this.sink(f); } catch { this.stats.sinkErrors++; }
  }
  /* forget windows nobody touched for a day (called hourly) */
  prune() {
    const min = Math.floor(this.now() / 60_000), day = 24 * 60;
    for (const [k, w] of this.counts) if (w.last() < min - Math.max(day, this.table[k.split('|')[0] as Signal]?.minutes || 0)) this.counts.delete(k);
    for (const [k, s] of this.sets) { for (const [a, m] of s) if (m <= min - this.table.accounts_per_ip.minutes) s.delete(a); if (!s.size) this.sets.delete(k); }
    for (const [k, at] of this.flagged) if (this.now() - at > 7 * day * 60_000) this.flagged.delete(k);
    for (const [k, r] of this.cad) if (this.now() - r.last > CADENCE.maxMeanMs) this.cad.delete(k);
    for (const [k, m] of this.activeMin) if (m < min - 60) this.activeMin.delete(k);
  }
  /* what /api/metrics shows: aggregates only, nothing about a player */
  info() { return { secretThresholds: this.secret, flags: this.stats.flags, suppressed: this.stats.suppressed, sinkErrors: this.stats.sinkErrors, bySignal: Object.assign({}, this.stats.bySignal), tracked: this.counts.size + this.sets.size + this.cad.size }; }
}

/* the mean and the spread (population standard deviation) of a run of gaps, in ms */
export function cadenceOf(iv: number[]): { meanMs: number; sdMs: number } {
  if (!iv.length) return { meanMs: 0, sdMs: 0 };
  const mean = iv.reduce((a, b) => a + b, 0) / iv.length, v = iv.reduce((a, b) => a + (b - mean) * (b - mean), 0) / iv.length;
  return { meanMs: mean, sdMs: Math.sqrt(v) };
}

/* ---------- the economy journal's rows → gold_gain, item_gain, trade_churn ---------- */
const CHAR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_GAIN = new Set(['note_cash', 'gm_grant', 'opening', 'reconcile']);
export interface JournalRow { op: string; actor: string | null; category: string | null; gold: number; moves: Record<string, number>; items: { def: string; qty: number; from?: string; to?: string }[]; detail?: Record<string, unknown> }
/* what one journal row adds per character, net: gold gained from a source, from another character or off the ground, less gold
   put down on the ground; items that came from elsewhere, less items put somewhere else (so dropping a thing and picking it up
   again, or storing it and taking it back, adds nothing); and whether it is a trade or a vendor deal */
export function journalGains(e: JournalRow): Map<string, { gold: number; items: number; deal: boolean }> {
  const out = new Map<string, { gold: number; items: number; deal: boolean }>();
  const of = (id: string) => { let x = out.get(id); if (!x) out.set(id, x = { gold: 0, items: 0, deal: false }); return x; };
  if (!NOT_GAIN.has(e.category || '') && !e.op.startsWith('gm.')) {
    const keys = Object.keys(e.moves || {}), chars = keys.filter(k => CHAR.test(k));
    const fromOther = keys.some(k => e.moves[k] < 0 && (CHAR.test(k) || k === 'ground'));
    const toGround = (e.moves || {}).ground > 0;
    for (const k of chars) {
      if (e.moves[k] > 0 && (e.gold > 0 || fromOther)) of(k).gold += e.moves[k];
      else if (e.moves[k] < 0 && toGround && e.gold === 0) of(k).gold += e.moves[k];
    }
    for (const it of e.items || []) {
      if (it.def === 'gold') continue;
      if (it.to && CHAR.test(it.to) && it.from && it.from !== it.to) of(it.to).items += 1;
      else if (it.from && CHAR.test(it.from) && it.to && !CHAR.test(it.to)) of(it.from).items -= 1;
    }
  }
  if (e.op === 'trade') { for (const k of Object.keys(e.moves || {})) if (CHAR.test(k)) of(k).deal = true; if (e.actor) of(e.actor).deal = true; const w = e.detail && e.detail.with; if (typeof w === 'string' && CHAR.test(w)) of(w).deal = true; }
  else if (e.op.startsWith('vendor.') && e.op !== 'vendor.wage' && e.actor) of(e.actor).deal = true;
  return out;
}
