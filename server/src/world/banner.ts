/* The banner war online, rows BW-03 and BW-04 (docs/design/BANNER_WAR.md; the rules are shared/banner.js, SF_BANNER): who is
   sworn to the Crown's Oath or the Scarlet Pact, in one realm. Pure state; no sockets. Times are epoch ms from the caller's clock.
   World holds one Banner per realm, asks it for the law (two sworn characters of different sides are enemies: shared/law.js
   atWar), and Living saves it as the realm's 'banner' row.
     · A member record { id, acc, name, side, at, resignAt, guild } is made when a character swears alone at a banner stone, when
       its guild swears whole (members in the world are checked at once, the others when they next enter the world), or when it
       joins a sworn guild. The account is kept so one account never has two sworn characters, also in the resign window.
     · Resigning starts the 7-day window (BN.CFG.resignMs): still sworn, still an enemy. A member of a sworn guild resigns by leaving
       the guild (its window starts then); the guildmaster resigns the whole guild. When the window is over the record goes to
       `left`, which holds the 7-day rejoin wait. For BN.LINGER after the window the law still treats the character as sworn, so a
       fight in progress never turns the enemy's lawful blows into crimes (the same rule as a guild war that ends).
     · BW-05 (version 2 of the row): the record also holds kill points (kp), the deficit (def), the day's gift (giftAt), the last
       accounts that took points from it (rec, the 3-hour repeat rule), when atrophy last ran (atr), its war marks (marks: they belong
       to the side's member and go when the oath runs out, as the classic silver did) and the hashed network addresses its account
       was seen on in the last day (ad: the address rule; never the address itself). Ranks are worked out from the points on demand.
     · BW-06: the four town standards (shared/banner.js describes the record) and each side's treasury (capture marks; BW-07 spends
       it). A standard in a carrier's hands when the row is read back (a restart) goes back where it came from.
     · Offices and gear are later rows (BW-07 onwards). */
import BN = require('../../../shared/banner');
import type { Side } from '../../../shared/banner';

export const BANNER = {
  LINGER: 120 * 1000,   // ms the law still sees a member as sworn after its window closed (the law's aggression window)
  reach: 3,             // tiles from a banner stone to use it
  maxMembers: 2500,     // members in one realm's row (at most about 750 bytes each with points, givers and addresses: the row stays below Living's 2 MB)
  maxLeft: 5000,
  viewCd: 1,            // seconds between one character's banner views
  swearCd: 3,           // seconds between one character's oaths and resignations
  maxAddr: 4,           // hashed addresses kept per account (the last day's)
  maxSeen: 20000,       // accounts whose addresses are kept in memory
  maxMarks: 10_000_000, maxTreasury: 1_000_000_000, maxKp: 1_000_000,
  stdReach: 2,          // tiles from a pedestal, a plinth or a fallen standard to take or set it
  giveCd: 3,
  stealLockMs: 10 * 60_000,   // after a standard went back because its bearer left the world, that character may not take one for 10 minutes
};
export interface Sworn { id: string; acc: string; name: string; side: Side; at: number; resignAt: number | null; guild: number | null;
  kp: number; def: number; giftAt: number | null; rec: { acc: string; at: number }[]; atr: number; marks: number; ad: [string, number][] }
export type StdState = 'home' | 'carried' | 'ground' | 'plinth';
export interface Standard { town: string; holder: Side | null; heldUntil: number; state: StdState; carrier: string | null; side: Side | null; carryUntil: number;
  from: 'home' | Side; plinth: Side | null; turnMs: number; turnAt: number | null; turned: boolean; graceUntil: number; graceMs: number; x?: number; y?: number; sect?: number }
export interface Spot { x: number; y: number; sect?: number }
/* what changed in a standard, for the world to tell (k: the journal line's kind) */
export interface StdNews { k: 'returned' | 'rescued' | 'turned' | 'captured' | 'dropped' | 'picked' | 'plinth' | 'stolen'; town: string; side?: Side | null; who?: string }
const DAY = 864e5;
function nearest<T extends Spot>(list: T[], x: number, y: number, sect: number, reach: number): T | null {
  let best: T | null = null, bd = reach; for (const p of list) { if ((p.sect ?? 0) !== sect) continue; const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = p; } } return best;
}
export interface Stone { side: Side; x: number; y: number; sect?: number }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export class Banner {
  readonly members = new Map<string, Sworn>();
  private byAcc = new Map<string, string>();       // account → its sworn (or resigning) character
  readonly guilds = new Map<number, Side>();       // guild id → the side it swore to
  readonly left = new Map<string, { acc: string; at: number }>();   // character → when it stopped being sworn (the rejoin wait)
  stones: Stone[] = [];
  plinths: Stone[] = [];
  pedestals: { town: string; x: number; y: number; sect?: number }[] = [];
  readonly standards = new Map<string, Standard>();
  treasury: Record<Side, number> = { oath: 0, pact: 0 };
  /* in memory only: when each character came into the world (the fresh-login rule), and the hashed addresses each account was seen
     on (accounts not yet sworn too: an alt seen on the address before it swore still counts). Sworn records keep theirs (ad). */
  readonly entered = new Map<string, number>();
  private seen = new Map<string, Map<string, number>>();
  private rankCache: Partial<Record<Side, Record<string, number>>> = {};
  constructor(private clock: () => number = Date.now) { for (const t of BN.TOWNS) this.standards.set(t, BN.newStandard(t) as Standard); }
  now() { return this.clock(); }

  /* the character's side now (resign window included); law: also during BANNER.LINGER after it */
  sideOf(id: string, law = false): Side | null {
    const m = this.members.get(id); if (!m) return null; const now = this.clock();
    return BN.sideNow(m, law && fin(m.resignAt) ? now - BANNER.LINGER : now);
  }
  enemies(a: string, b: string): boolean { return a !== b && BN.enemies(this.sideOf(a, true), this.sideOf(b, true)); }
  /* the sworn on each side, resigning members included (the balance rule's count: leaving and coming back never makes room) */
  counts(): { oath: number; pact: number } {
    const c = { oath: 0, pact: 0 }, now = this.clock();
    for (const m of this.members.values()) if (BN.sideNow(m, now)) c[m.side]++;
    return c;
  }
  /* another character of this account is sworn (or still in its window) */
  accountSworn(acc: string, except: string): boolean { const o = this.byAcc.get(acc); return !!o && o !== except && this.members.has(o); }
  /* the rejoin wait: from `left`, or from a record whose window is over but not yet expired (the law's linger) */
  rejoinLeft(id: string): number {
    const now = this.clock(), m = this.members.get(id);
    if (m && fin(m.resignAt) && !BN.sideNow(m, now)) return Math.max(1, BN.rejoinLeft(m.resignAt + BN.CFG.resignMs, now));
    const l = this.left.get(id); return l ? BN.rejoinLeft(l.at, now) : 0;
  }
  /* is this character sworn, resigning or lingering (the delete refusal asks the live registry before the database) */
  holds(id: string): boolean { return this.members.has(id); }
  /* enlistments of guilds that no longer exist go; their members keep their oath alone (a restart after the guilds row was lost,
     a founding that was put back) */
  prune(exists: (g: number) => boolean): number {
    let n = 0; for (const g of [...this.guilds.keys()]) if (!exists(g)) { this.guilds.delete(g); n++; }
    for (const m of this.members.values()) if (m.guild && !this.guilds.has(m.guild)) m.guild = null;
    return n;
  }
  guildSide(g: number | null | undefined): Side | null { return g ? this.guilds.get(g) ?? null : null; }
  /* is there a banner stone of `side` within reach? (BW-02 places them; until then nobody can swear) */
  stoneNear(side: Side, x: number, y: number, sect = 0): boolean { return this.stones.some(s => s.side === side && (s.sect ?? 0) === sect && Math.hypot(s.x - x, s.y - y) <= BANNER.reach); }

  /* ---- changes (refusals are checked by World first) ---- */
  swear(who: { id: string; acc: string; name: string }, side: Side, guild: number | null): Sworn | null {
    if (this.members.size >= BANNER.maxMembers) return null;
    const now = this.clock(), seen = this.seen.get(who.acc), ad: [string, number][] = seen ? [...seen].filter(([, t]) => now - t < BN.CFG.addressMs).slice(-BANNER.maxAddr) : [];
    const m: Sworn = { id: who.id, acc: who.acc, name: who.name.slice(0, 40), side, at: now, resignAt: null, guild, kp: 0, def: 0, giftAt: null, rec: [], atr: now, marks: 0, ad };
    this.members.set(m.id, m); this.byAcc.set(m.acc, m.id); this.left.delete(m.id); this.rankCache = {}; return m;
  }
  /* start the resign window (null: not sworn or already resigning) */
  resign(id: string): Sworn | null {
    const m = this.members.get(id); if (!m || fin(m.resignAt)) return null;
    m.resignAt = this.clock(); m.guild = null; return m;
  }
  enlist(g: number, side: Side) { this.guilds.set(g, side); }
  /* the guild leaves its side: every member record of it starts its window */
  unenlist(g: number): Sworn[] { this.guilds.delete(g); const out: Sworn[] = []; for (const m of this.members.values()) if (m.guild === g) { const r = this.resign(m.id); if (r) out.push(r); } return out; }
  /* windows that are over (and their law linger): the records go to the rejoin wait. Returns them so their players can be told. */
  expire(): Sworn[] {
    const now = this.clock(), out: Sworn[] = [];
    for (const m of this.members.values()) if (fin(m.resignAt) && now >= m.resignAt + BN.CFG.resignMs + BANNER.LINGER) out.push(m);
    if (out.length) this.rankCache = {};
    for (const m of out) { this.members.delete(m.id); if (this.byAcc.get(m.acc) === m.id) this.byAcc.delete(m.acc); this.left.set(m.id, { acc: m.acc, at: m.resignAt! + BN.CFG.resignMs }); }
    for (const [id, l] of this.left) if (BN.rejoinLeft(l.at, now) <= 0) this.left.delete(id);
    return out;
  }
  /* the public view for the banner stone and the character's own page (female: the title's one gendered word) */
  view(id: string, female = false) {
    const m = this.members.get(id), now = this.clock(), rank = m ? this.rank(id) : 0;
    return { side: m ? m.side : null, resigning: m ? BN.resigning(m, now) : false, resignLeft: m ? BN.resignLeft(m, now) : 0, guild: m ? m.guild : null,
      rejoinLeft: this.rejoinLeft(id), counts: this.counts(), open: { oath: !BN.balanceRefusal(this.counts(), 'oath', 1), pact: !BN.balanceRefusal(this.counts(), 'pact', 1) },
      ...(m ? { kp: m.kp, def: m.def, rank, title: BN.title(m.side, rank, female), marks: m.marks, gift: !BN.giftRefusal(m, now, true), treasury: this.treasury[m.side] } : {}),
      carry: this.carried(id)?.town ?? null, standards: this.standardsView() };
  }

  /* ---- BW-05: kill points, ranks, marks, the anti-farm rules ---- */
  /* ranks of a side's members by points (worked out once after every change) */
  ranksOf(side: Side): Record<string, number> {
    const c = this.rankCache[side]; if (c) return c;
    const now = this.clock(), list: { id: string; kp: number; at: number }[] = [];
    for (const m of this.members.values()) if (m.side === side && BN.sideNow(m, now)) list.push({ id: m.id, kp: m.kp, at: m.at });
    return (this.rankCache[side] = BN.ranks(list));
  }
  rank(id: string): number { const m = this.members.get(id); return m ? this.ranksOf(m.side)[id] || 1 : 0; }
  /* an account was seen on a (hashed) address now */
  noteAddress(acc: string, hash: string) {
    if (!acc || !hash) return; const now = this.clock();
    let s = this.seen.get(acc); if (!s) { if (this.seen.size >= BANNER.maxSeen) this.pruneSeen(true); this.seen.set(acc, s = new Map()); }
    s.delete(hash); s.set(hash, now); while (s.size > BANNER.maxAddr) s.delete(s.keys().next().value!);
    const id = this.byAcc.get(acc), m = id ? this.members.get(id) : null;
    if (m) { m.ad = m.ad.filter(([h, t]) => h !== hash && now - t < BN.CFG.addressMs); m.ad.push([hash, now]); if (m.ad.length > BANNER.maxAddr) m.ad = m.ad.slice(-BANNER.maxAddr); }
  }
  private pruneSeen(hard = false) {
    const now = this.clock();
    for (const [acc, s] of this.seen) { for (const [h, t] of s) if (now - t >= BN.CFG.addressMs) s.delete(h); if (!s.size) this.seen.delete(acc); }
    if (hard && this.seen.size >= BANNER.maxSeen) for (const acc of [...this.seen.keys()].slice(0, Math.ceil(BANNER.maxSeen / 10))) this.seen.delete(acc);
  }
  private addrsOf(acc: string): Map<string, number> {
    const now = this.clock(), out = new Map<string, number>(), s = this.seen.get(acc);
    if (s) for (const [h, t] of s) if (now - t < BN.CFG.addressMs) out.set(h, t);
    const id = this.byAcc.get(acc), m = id ? this.members.get(id) : null;
    if (m) for (const [h, t] of m.ad) if (now - t < BN.CFG.addressMs) out.set(h, Math.max(t, out.get(h) || 0));
    return out;
  }
  /* were the two accounts seen on one address within the last day? */
  sameAddress(a: string, b: string): boolean { if (a === b) return true; const A = this.addrsOf(a); if (!A.size) return false; for (const h of this.addrsOf(b).keys()) if (A.has(h)) return true; return false; }
  /* a sworn character killed an enemy: k is checked by the caller (BN.killCounts); this moves the points. Returns the gain. */
  kill(killerId: string, victimId: string): { gain: number; marks: number } | null {
    const k = this.members.get(killerId), v = this.members.get(victimId); if (!k || !v) return null;
    const now = this.clock(), r = BN.killGain({ kp: v.kp, deficit: v.def });
    v.kp = r.kp; v.def = r.deficit; k.kp += r.gain; k.marks = Math.min(BANNER.maxMarks, k.marks + r.marks);
    if (r.gain) v.rec = BN.noteGiver(v.rec, k.acc, now);
    if (r.gain) this.rankCache = {};
    return { gain: r.gain, marks: r.marks };
  }
  /* (a kill the anti-farm rules refuse changes nobody: not even the victim's deficit) */
  /* the daily gift of 5 points that arrive as 4 */
  give(fromId: string, toId: string): string | null {
    const f = this.members.get(fromId), t = this.members.get(toId), now = this.clock();
    if (!f || !BN.sideNow(f, now) || BN.resigning(f, now)) return 'Only a sworn member of a side may give points.';
    if (!t || fromId === toId) return 'Choose a member of your side.';
    const why = BN.giftRefusal(f, now, BN.sideNow(t, now) === f.side && !BN.resigning(t, now)); if (why) return why;
    f.kp -= BN.CFG.giftOut; t.kp += BN.CFG.giftIn; f.giftAt = now; this.rankCache = {}; return null;
  }
  /* atrophy: points above 10 fall 1 % a day of real time; each record keeps when it last fell */
  atrophy(): number {
    const now = this.clock(); let n = 0;
    for (const m of this.members.values()) {
      const d = Math.floor((now - m.atr) / DAY); if (d < 1) continue;
      m.atr += d * DAY; if (m.kp <= BN.CFG.atrophyAbove) continue;
      const k = BN.atrophy(m.kp, d); if (k !== m.kp) { m.kp = k; n++; }
    }
    if (n) this.rankCache = {};
    this.pruneSeen();
    return n;
  }

  /* ---- BW-06: the town standards ---- */
  standard(town: string): Standard | undefined { return this.standards.get(town); }
  carried(id: string): Standard | null { for (const s of this.standards.values()) if (s.state === 'carried' && s.carrier === id) return s; return null; }
  /* what everyone sees: where each standard is (never who carries it by id: by nid, filled in by the world) */
  standardsView() {
    const now = this.clock();
    return [...this.standards.values()].map(s => ({ town: s.town, holder: s.holder, state: s.state, plinth: s.plinth, held: Math.max(0, s.heldUntil - now),
      turn: s.state === 'plinth' ? BN.turnLeft(s, now) : 0, turned: s.turned, carry: s.state === 'carried' || s.state === 'ground' ? Math.max(0, s.carryUntil - now) : 0,
      ...(s.state === 'ground' ? { x: s.x, y: s.y, sect: s.sect ?? 0 } : {}) }));
  }
  /* the standard beside a point: on its pedestal, on a plinth, or on the ground (reach in tiles) */
  /* where a standard stands now (null: carried) */
  spotOf(s: Standard): Spot | null {
    if (s.state === 'home') return this.pedestals.find(p => p.town === s.town) || null;
    if (s.state === 'plinth') return this.plinths.find(p => p.side === s.plinth) || null;
    if (s.state === 'ground' && Number.isFinite(s.x)) return { x: s.x!, y: s.y!, sect: s.sect };
    return null;
  }
  /* is the named standard within reach? (several may share one plinth: each is asked for by its town) */
  standardNear(s: Standard, x: number, y: number, sect: number, reach: number): boolean { const p = this.spotOf(s); return !!p && (p.sect ?? 0) === sect && Math.hypot(p.x - x, p.y - y) <= reach; }
  standardAt(x: number, y: number, sect: number, reach: number): Standard | null {
    let best: Standard | null = null, bd = reach;
    const at = (s: Standard, p: Spot | undefined) => { if (!p || (p.sect ?? 0) !== sect) return; const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = s; } };
    for (const s of this.standards.values()) {
      if (s.state === 'home') at(s, this.pedestals.find(p => p.town === s.town));
      else if (s.state === 'plinth') at(s, this.plinths.find(p => p.side === s.plinth));
      else if (s.state === 'ground' && Number.isFinite(s.x)) at(s, { x: s.x!, y: s.y!, sect: s.sect });
    }
    return best;
  }
  pedestalNear(x: number, y: number, sect: number, reach: number) { return nearest(this.pedestals, x, y, sect, reach); }
  plinthNear(x: number, y: number, sect: number, reach: number) { return nearest(this.plinths, x, y, sect, reach); }
  /* a character of `side` takes the standard (the checks are the caller's: BN.stealRefusal and the skill) */
  take(s: Standard, id: string, side: Side): StdNews {
    const now = this.clock(), was = s.state;
    if (was === 'plinth') {   // off a plinth: the count it had is kept for the grace (§7.5); its own turned standard keeps 'turned'
      const t = BN.turnedFor(s, now); s.turnMs = t; s.turnAt = null;
      if (!(s.turned && s.plinth === side)) { s.graceUntil = now + BN.CFG.graceMs; s.graceMs = t; }   // the count is kept only for the plinth's own side (toPlinth)
      s.from = s.plinth!;
    } else if (was === 'home') { s.from = 'home'; s.plinth = null; s.turnMs = 0; s.turnAt = null; s.turned = false; s.graceUntil = 0; s.graceMs = 0; }
    if (was !== 'ground') s.carryUntil = now + BN.CFG.carryMs;   // from the ground the hour keeps running (§7.4)
    s.state = 'carried'; s.carrier = id; s.side = side; delete s.x; delete s.y; delete s.sect;
    return { k: was === 'ground' ? 'picked' : 'stolen', town: s.town, side };
  }
  /* the carrier died: the standard lies where it fell */
  drop(s: Standard, at: Spot): StdNews { s.state = 'ground'; s.carrier = null; s.x = Math.round(at.x * 10) / 10; s.y = Math.round(at.y * 10) / 10; s.sect = at.sect ?? 0; return { k: 'dropped', town: s.town, side: s.side }; }
  /* set on the carrier's own plinth (checked by BN.placeRefusal) */
  toPlinth(s: Standard, side: Side): StdNews {
    const now = this.clock(), keep = s.graceUntil > now && s.from === side ? s.graceMs : 0;   // §7.5, the classic reading (security review H1): the grace is for the side that was turning it, never a gift to the thief
    s.state = 'plinth'; s.plinth = side; s.carrier = null; s.side = null; s.carryUntil = 0;
    if (!(s.turned && s.from === side)) { s.turned = false; s.turnMs = keep; }
    s.turnAt = s.turned ? null : now; s.graceUntil = 0; s.graceMs = 0; s.from = side;
    return { k: 'plinth', town: s.town, side };
  }
  /* set on its own pedestal: a capture (it turned for this side) or a rescue (the side holds the town) */
  toPedestal(s: Standard, side: Side): StdNews {
    const now = this.clock(), capture = s.holder !== side;
    this.home(s);
    if (capture) { s.holder = side; s.heldUntil = now + BN.CFG.heldMs; this.treasury[side] = Math.min(BANNER.maxTreasury, this.treasury[side] + BN.CFG.captureMarks); }
    return { k: capture ? 'captured' : 'rescued', town: s.town, side };
  }
  private home(s: Standard) { s.state = 'home'; s.carrier = null; s.side = null; s.carryUntil = 0; s.from = 'home'; s.plinth = null; s.turnMs = 0; s.turnAt = null; s.turned = false; s.graceUntil = 0; s.graceMs = 0; delete s.x; delete s.y; delete s.sect; }
  /* the carry failed (the hour ran out, the carrier left the world, the server restarted, a roof): back where it came from */
  giveBack(s: Standard): StdNews {
    if (s.from === 'home' || !BN.isSide(s.from)) { this.home(s); return { k: 'returned', town: s.town }; }
    const now = this.clock(), side = s.from as Side, turned = s.turned && s.plinth === side;
    s.state = 'plinth'; s.plinth = side; s.carrier = null; s.side = null; s.carryUntil = 0; delete s.x; delete s.y; delete s.sect;
    if (!turned) { s.turned = false; s.turnMs = s.graceUntil > 0 ? s.graceMs : s.turnMs; s.turnAt = now; }
    s.graceUntil = 0; s.graceMs = 0;
    return { k: 'returned', town: s.town, side };
  }
  /* timers: a carry or a fallen standard past its hour goes back; a standard that has turned a day is turned */
  standardsStep(): StdNews[] {
    const now = this.clock(), out: StdNews[] = [];
    for (const s of this.standards.values()) {
      if ((s.state === 'carried' || s.state === 'ground') && now >= s.carryUntil) out.push(this.giveBack(s));
      else if (s.state === 'plinth' && !s.turned && BN.turnedFor(s, now) >= BN.CFG.turnMs) { s.turnMs = BN.CFG.turnMs; s.turnAt = null; s.turned = true; out.push({ k: 'turned', town: s.town, side: s.plinth }); }
    }
    return out;
  }

  /* ---- the saved row ---- */
  pack() {
    const now = this.clock();
    return { members: [...this.members.values()].map(m => ({ ...m, rec: m.rec.filter(r => now - r.at < BN.CFG.repeatMs).map(r => ({ ...r })), ad: m.ad.filter(a => now - a[1] < BN.CFG.addressMs).map(a => [a[0], a[1]]) })), guilds: [...this.guilds].map(([g, s]) => [g, s]), left: [...this.left].map(([id, l]) => ({ id, acc: l.acc, at: l.at })),
      standards: [...this.standards.values()].map(s => ({ ...s })), treasury: { ...this.treasury } };
  }
  /* back from the row: everything is checked; a malformed record is dropped, never invented. Throws when it is not a banner row.
     A version 1 row (BW-03) has no points, standards or treasury: its members start at 0. A standard that was being carried or lay
     on the ground goes back where it came from (§7.3: a restart returns it). */
  unpack(data: any): { members: number; guilds: number; dropped: number; returned: number } {
    this.members.clear(); this.byAcc.clear(); this.guilds.clear(); this.left.clear(); this.rankCache = {};
    if (!data || typeof data !== 'object' || !Array.isArray(data.members)) throw new Error('banner row: no members');
    let dropped = 0, returned = 0; const now = this.clock();
    const int = (v: unknown, max: number) => Number.isSafeInteger(v) && (v as number) >= 0 ? Math.min(max, v as number) : 0;
    for (const r of data.members) {
      if (!r || typeof r.id !== 'string' || !UUID.test(r.id) || typeof r.acc !== 'string' || !r.acc || r.acc.length > 64 || !BN.isSide(r.side) || !fin(r.at) || this.members.has(r.id) || this.byAcc.has(r.acc) || this.members.size >= BANNER.maxMembers
        || (r.resignAt !== null && r.resignAt !== undefined && !fin(r.resignAt)) || (r.guild !== null && r.guild !== undefined && !(Number.isSafeInteger(r.guild) && r.guild > 0))) { dropped++; continue; }
      const past = (v: unknown) => fin(v) ? Math.min(now, v) : null;   // a time in a bad row is never in the future
      const rec = Array.isArray(r.rec) ? r.rec.filter((x: any) => x && typeof x.acc === 'string' && x.acc.length <= 64 && fin(x.at)).slice(-BN.CFG.repeatList).map((x: any) => ({ acc: x.acc, at: past(x.at)! })) : [];
      const ad = Array.isArray(r.ad) ? r.ad.filter((x: any) => Array.isArray(x) && typeof x[0] === 'string' && /^[0-9a-f]{8,64}$/.test(x[0]) && fin(x[1])).slice(-BANNER.maxAddr).map((x: any): [string, number] => [x[0], past(x[1])!]) : [];
      const m: Sworn = { id: r.id, acc: r.acc, name: typeof r.name === 'string' ? r.name.slice(0, 40) : '', side: r.side, at: r.at, resignAt: fin(r.resignAt) ? r.resignAt : null, guild: fin(r.resignAt) ? null : r.guild ?? null,
        kp: int(r.kp, BANNER.maxKp), def: Math.min(BN.CFG.deficitCap, int(r.def, BN.CFG.deficitCap)), giftAt: past(r.giftAt), rec, atr: past(r.atr) ?? now, marks: int(r.marks, BANNER.maxMarks), ad };
      this.members.set(m.id, m); this.byAcc.set(m.acc, m.id);
    }
    for (const g of Array.isArray(data.guilds) ? data.guilds : []) { if (Array.isArray(g) && Number.isSafeInteger(g[0]) && g[0] > 0 && BN.isSide(g[1])) this.guilds.set(g[0], g[1]); else dropped++; }
    for (const l of Array.isArray(data.left) ? data.left : []) { if (this.left.size < BANNER.maxLeft && l && typeof l.id === 'string' && UUID.test(l.id) && typeof l.acc === 'string' && fin(l.at) && !this.members.has(l.id)) this.left.set(l.id, { acc: l.acc, at: l.at }); else dropped++; }
    this.treasury = { oath: int(data.treasury && data.treasury.oath, BANNER.maxTreasury), pact: int(data.treasury && data.treasury.pact, BANNER.maxTreasury) };
    for (const t of BN.TOWNS) this.standards.set(t, BN.newStandard(t) as Standard);
    for (const r of Array.isArray(data.standards) ? data.standards : []) {
      const s = r && typeof r.town === 'string' ? this.standards.get(r.town) : undefined; if (!s) { dropped++; continue; }
      const side = (v: unknown) => BN.isSide(v) ? v : null;
      s.holder = side(r.holder); s.heldUntil = s.holder && fin(r.heldUntil) ? Math.min(now + BN.CFG.heldMs, r.heldUntil) : 0;
      s.state = ['home', 'carried', 'ground', 'plinth'].includes(r.state) ? r.state : 'home';
      s.carrier = typeof r.carrier === 'string' && UUID.test(r.carrier) ? r.carrier : null; s.side = side(r.side); s.carryUntil = fin(r.carryUntil) ? Math.min(now + BN.CFG.carryMs, r.carryUntil) : 0;
      s.from = side(r.from) || 'home'; s.plinth = side(r.plinth); s.turnMs = fin(r.turnMs) ? Math.max(0, Math.min(BN.CFG.turnMs, r.turnMs)) : 0; s.turnAt = fin(r.turnAt) ? Math.min(now, r.turnAt) : null;
      s.turned = r.turned === true && !!s.plinth; s.graceUntil = fin(r.graceUntil) ? Math.min(now + BN.CFG.graceMs, r.graceUntil) : 0; s.graceMs = fin(r.graceMs) ? Math.max(0, Math.min(BN.CFG.turnMs, r.graceMs)) : 0;
      if (s.state === 'plinth' && !s.plinth) s.state = 'home';
      if (s.state === 'plinth' && !s.turned && s.turnAt === null) s.turnAt = now;
      if (s.state === 'home') { s.plinth = null; s.turnMs = 0; s.turnAt = null; s.turned = false; s.from = 'home'; }
      if (s.state === 'carried' || s.state === 'ground') { this.giveBack(s); returned++; }
    }
    return { members: this.members.size, guilds: this.guilds.size, dropped, returned };
  }
}

/* the living system: one row per realm (key 'banner') */
export function bannerSystem(banner: () => Banner | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}, guildExists?: (g: number) => boolean) {
  return { key: 'banner', version: 2,
    restore(saved: { version: number; data: any } | null) {
      const b = banner(); if (!b) return;
      if (!saved) { b.unpack({ members: [] }); return; }
      if (saved.version !== 1 && saved.version !== 2) throw new Error('banner row: unknown version ' + saved.version);
      const r = b.unpack(saved.data), pruned = guildExists ? b.prune(guildExists) : 0;   // restored after the guilds: a guild id never outlives its guild
      note('banner restored', Object.assign(r, { pruned }));
    },
    snapshot: () => { const b = banner(); return b ? b.pack() : { members: [], guilds: [], left: [], standards: [], treasury: { oath: 0, pact: 0 } }; } };
}

export type BannerCmd = { op: string; side?: Side; confirm?: boolean; to?: number; town?: string };
