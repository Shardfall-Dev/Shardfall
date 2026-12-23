/* The waiting line for a full realm (docs/server/WAITING_LINE.md). A page refused "server full" (Gateway.admit) takes a place here
   and asks again every few seconds; when it is its turn it is given a place in the realm for GRANT_MS and opens its socket.
   Only places are decided here: who may come in without the line (a player whose character is still in the world, a Game
   Master) is the gateway's, and so is how many places there are. Memory only, no database, no timers, no socket per person: a
   question costs a map lookup and a walk along the front of the line, and who waits further back asks less often.
   Rules:
   - one place per account, in the order they came; a second page of the account is told the same place;
   - an address (IPv6 by its /64) holds at most perIp places, its open sockets counted in (gateway);
   - nobody is let in past somebody who is still asking. One that has gone quiet is passed over but not moved: it keeps its place
     for holdMs, and coming back within it, it is before everyone who came later;
   - a place given and not used (no socket in GRANT_MS, or a socket closed before its character entered) goes to the next one, and is
     remembered for WASTE_MS, also through leaving and joining again: from then on the account goes in when a place is free as it asks,
     but no place is kept for it and nobody waits behind it; from the MAX_TRIES-th on it is at the end and goes in after everybody still asking, those who come later too. So accounts that
     take turns and never come cannot keep places empty (review WL-01). */
import crypto = require('node:crypto');

export const GRANT_MS = 10_000, MAX_TRIES = 3, WASTE_MS = 86_400_000;
const SLACK_MS = 10_000, SWEEP_MS = 5000, RATE_MS = 10 * 60_000;
/* how long until a page asks again, by the people before it: 4 s at the front, a minute from the 150th on (3,000 waiting: some
   57 short requests a second) */
export const askEvery = (ahead: number) => Math.min(60_000, Math.max(4000, ahead * 400));

interface Waiter { accountId: string; sessionId: string; ticket: string; addr: string; seen: number; every: number;
  grant: number;      // until when a place is kept for it, 0: none
  inside: boolean;    // its socket is open and its character not yet in the world: it holds a place already
  barred: boolean;    // its address had no room when it last asked: it waits, and keeps nobody behind it waiting
  tries: number }     // turns wasted in the last WASTE_MS (WaitLine.waste)
export type Turn = { state: 'go' } | { state: 'wait'; place: number; of: number; every: number; entered: number; eta: number | null; hold: number };

export class WaitLine {
  private list: Waiter[] = [];                       // in the order they came
  private byAccount = new Map<string, Waiter>();
  private byTicket = new Map<string, Waiter>();
  private waste = new Map<string, { n: number; at: number }>();   // turns not used, by account
  private swept = 0;
  private came: number[] = [];                       // when people of the line entered the world (the last RATE_MS)
  private since = 0;                                 // since when there has been a line
  counters = { joined: 0, entered: 0, lapsed: 0, left: 0, wasted: 0, toEnd: 0, refusedFull: 0, refusedIp: 0 };
  constructor(private max: number, private holdMs: number, private now: () => number = Date.now) {}
  get size() { return this.list.length; }

  /* places in the line held from this address, not counting this account's own */
  from(addr: string, except: string) { let n = 0; for (const w of this.list) if (w.addr === addr && !w.inside && w.accountId !== except) n++; return n; }
  has(accountId: string) { this.sweep(); return this.byAccount.has(accountId); }
  /* a place at the end, or the one the account has; null: the line is full */
  join(accountId: string, sessionId: string, addr: string): string | null {
    this.sweep(); const now = this.now(); let w = this.byAccount.get(accountId);
    if (w) { w.sessionId = sessionId; w.seen = now; return w.ticket; }
    if (this.list.length >= this.max) { this.counters.refusedFull++; return null; }
    if (!this.list.length) { this.since = now; this.came = []; }
    w = { accountId, sessionId, ticket: crypto.randomBytes(18).toString('base64url'), addr, seen: now, every: 4000, grant: 0, inside: false, barred: false, tries: this.wastedBy(accountId, now) };
    this.list.push(w); this.byAccount.set(accountId, w); this.byTicket.set(w.ticket, w); this.counters.joined++;
    return w.ticket;
  }
  /* the page asks. free: the places in the realm nobody's socket holds; room: whether its address may open one more socket.
     null: no such place (it lapsed, or the server started anew): the page joins again */
  ask(ticket: string, free: number, room: () => boolean): Turn | null {
    this.sweep(true); const w = this.byTicket.get(ticket); if (!w) return null;
    const now = this.now(); w.seen = now; w.barred = false;
    if (w.grant && !w.tries) return { state: 'go' };
    if (!w.inside && this.turn(w, free)) { if (room()) { if (!w.grant) w.grant = now + GRANT_MS; return { state: 'go' }; } w.barred = true; }
    const ahead = this.list.indexOf(w); w.every = askEvery(ahead);
    return { state: 'wait', place: ahead + 1, of: this.list.length, every: w.every, entered: this.recent(now), eta: this.eta(ahead + 1, now), hold: this.holdMs };
  }
  /* may this account open a socket now, with `free` places open? Its own place counts; without one it is after everyone */
  may(accountId: string, free: number): boolean {
    this.sweep(true); const w = this.byAccount.get(accountId) || null;
    return !!(w && w.grant && !w.tries) || this.turn(w, free);
  }
  /* is there a free place for w once everyone before it who is still asking, and everyone a place is kept for, has theirs? */
  private turn(w: Waiter | null, free: number): boolean {
    if (free <= 0) return false; const now = this.now();
    for (const o of this.list) if (o !== w && o.grant && !o.tries && --free <= 0) return false;
    for (const o of this.list) {
      if (o === w) { if (w.tries >= MAX_TRIES) continue; break; }   // three turns wasted: after everybody who is asking, also those who came later
      if (!o.grant && !o.inside && !o.barred && !o.tries && now - o.seen <= o.every + SLACK_MS && --free <= 0) return false;
    }
    return true;
  }
  /* its socket was let in (its place is the socket now) · it was refused after all, by a player coming back who took the place ·
     the socket closed before the character entered · the character is in the world */
  opened(accountId: string) { const w = this.byAccount.get(accountId); if (w) { w.grant = 0; w.inside = true; w.seen = this.now(); } }
  snatched(accountId: string) { const w = this.byAccount.get(accountId); if (w) { w.grant = 0; w.seen = this.now(); } }
  closed(accountId: string) { const w = this.byAccount.get(accountId); if (w && w.inside) { w.inside = false; w.seen = this.now(); this.wasted(w); } }
  entered(accountId: string) { const w = this.byAccount.get(accountId); if (!w) return; this.drop(w); this.counters.entered++; this.came.push(this.now()); }
  leave(ticket: string) { const w = this.byTicket.get(ticket); if (w && !w.inside) { this.drop(w); this.counters.left++; } }
  dropAccount(accountId: string) { const w = this.byAccount.get(accountId); if (w) { this.drop(w); this.counters.left++; } }
  dropSessions(ids: ReadonlySet<string>) { for (const w of [...this.list]) if (ids.has(w.sessionId)) { this.drop(w); this.counters.left++; } }

  private wasted(w: Waiter) {
    const now = this.now(), id = w.accountId; this.counters.wasted++;
    w.tries = this.wastedBy(id, now) + 1; this.waste.delete(id); this.waste.set(id, { n: w.tries, at: now }); if (w.tries < MAX_TRIES) return;
    this.list.splice(this.list.indexOf(w), 1); this.list.push(w); this.counters.toEnd++;
  }
  private wastedBy(accountId: string, now: number) { const x = this.waste.get(accountId); return x && now - x.at < WASTE_MS ? x.n : 0; }
  private drop(w: Waiter) { const i = this.list.indexOf(w); if (i >= 0) this.list.splice(i, 1); this.byAccount.delete(w.accountId); this.byTicket.delete(w.ticket); }
  /* the places given and not used, looked at every time a turn is decided; those gone quiet for good every SWEEP_MS */
  private sweep(grants = false) {
    const now = this.now(), all = now - this.swept >= SWEEP_MS; if (!all && !grants) return;
    let late: Waiter[] | null = null, gone = false;
    for (const w of this.list) { if (w.grant && w.grant <= now) (late || (late = [])).push(w); if (all && this.lapsed(w, now)) gone = true; }
    if (late) for (const w of late) { w.grant = 0; this.wasted(w); }
    if (!all) return; this.swept = now;
    for (const [id, x] of this.waste) { if (now - x.at < WASTE_MS) break; this.waste.delete(id); const w = this.byAccount.get(id); if (w) w.tries = 0; }   // the oldest first
    if (gone) this.list = this.list.filter(w => { if (!this.lapsed(w, now)) return true; this.byAccount.delete(w.accountId); this.byTicket.delete(w.ticket); this.counters.lapsed++; return false; });
  }
  private lapsed(w: Waiter, now: number) { return !w.inside && !w.grant && now - w.seen > w.every + this.holdMs; }
  private recent(now: number) { while (this.came.length && this.came[0] < now - RATE_MS) this.came.shift(); return this.came.length; }
  /* minutes until this place's turn at the pace of the last ten minutes; null until the pace says something */
  private eta(place: number, now: number): number | null {
    const n = this.recent(now), ms = Math.min(RATE_MS, now - this.since); if (n < 5 || ms < 60_000) return null;
    return Math.max(1, Math.round(place * ms / n / 60_000));
  }
  stats() { const now = this.now(); let kept = 0, quiet = 0; for (const w of this.list) { if (w.grant) kept++; if (now - w.seen > w.every + SLACK_MS) quiet++; } return { waiting: this.list.length, kept, quiet, entered10m: this.recent(now), ...this.counters }; }
}
