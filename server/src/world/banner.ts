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
     · Kill points, standards, offices and gear are later rows (BW-05 onwards); the record will grow then (version 2). */
import BN = require('../../../shared/banner');
import type { Side } from '../../../shared/banner';

export const BANNER = {
  LINGER: 120 * 1000,   // ms the law still sees a member as sworn after its window closed (the law's aggression window)
  reach: 3,             // tiles from a banner stone to use it
  maxMembers: 5000,     // members in one realm's row (about 200 bytes each: the row stays far below Living's 2 MB)
  maxLeft: 5000,
  viewCd: 1,            // seconds between one character's banner views
  swearCd: 3,           // seconds between one character's oaths and resignations
};
export interface Sworn { id: string; acc: string; name: string; side: Side; at: number; resignAt: number | null; guild: number | null }
export interface Stone { side: Side; x: number; y: number; sect?: number }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export class Banner {
  readonly members = new Map<string, Sworn>();
  private byAcc = new Map<string, string>();       // account → its sworn (or resigning) character
  readonly guilds = new Map<number, Side>();       // guild id → the side it swore to
  readonly left = new Map<string, { acc: string; at: number }>();   // character → when it stopped being sworn (the rejoin wait)
  stones: Stone[] = [];
  constructor(private clock: () => number = Date.now) {}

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
    const m: Sworn = { id: who.id, acc: who.acc, name: who.name.slice(0, 40), side, at: this.clock(), resignAt: null, guild };
    this.members.set(m.id, m); this.byAcc.set(m.acc, m.id); this.left.delete(m.id); return m;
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
    for (const m of out) { this.members.delete(m.id); if (this.byAcc.get(m.acc) === m.id) this.byAcc.delete(m.acc); this.left.set(m.id, { acc: m.acc, at: m.resignAt! + BN.CFG.resignMs }); }
    for (const [id, l] of this.left) if (BN.rejoinLeft(l.at, now) <= 0) this.left.delete(id);
    return out;
  }
  /* the public view for the banner stone and the character's own page */
  view(id: string) {
    const m = this.members.get(id), now = this.clock();
    return { side: m ? m.side : null, resigning: m ? BN.resigning(m, now) : false, resignLeft: m ? BN.resignLeft(m, now) : 0, guild: m ? m.guild : null,
      rejoinLeft: this.rejoinLeft(id), counts: this.counts(), open: { oath: !BN.balanceRefusal(this.counts(), 'oath', 1), pact: !BN.balanceRefusal(this.counts(), 'pact', 1) } };
  }

  /* ---- the saved row ---- */
  pack() {
    return { members: [...this.members.values()].map(m => ({ ...m })), guilds: [...this.guilds].map(([g, s]) => [g, s]), left: [...this.left].map(([id, l]) => ({ id, acc: l.acc, at: l.at })) };
  }
  /* back from the row: everything is checked; a malformed record is dropped, never invented. Throws when it is not a banner row. */
  unpack(data: any): { members: number; guilds: number; dropped: number } {
    this.members.clear(); this.byAcc.clear(); this.guilds.clear(); this.left.clear();
    if (!data || typeof data !== 'object' || !Array.isArray(data.members)) throw new Error('banner row: no members');
    let dropped = 0;
    for (const r of data.members) {
      if (!r || typeof r.id !== 'string' || !UUID.test(r.id) || typeof r.acc !== 'string' || !r.acc || r.acc.length > 64 || !BN.isSide(r.side) || !fin(r.at) || this.members.has(r.id) || this.byAcc.has(r.acc) || this.members.size >= BANNER.maxMembers
        || (r.resignAt !== null && r.resignAt !== undefined && !fin(r.resignAt)) || (r.guild !== null && r.guild !== undefined && !(Number.isSafeInteger(r.guild) && r.guild > 0))) { dropped++; continue; }
      const m: Sworn = { id: r.id, acc: r.acc, name: typeof r.name === 'string' ? r.name.slice(0, 40) : '', side: r.side, at: r.at, resignAt: fin(r.resignAt) ? r.resignAt : null, guild: fin(r.resignAt) ? null : r.guild ?? null };
      this.members.set(m.id, m); this.byAcc.set(m.acc, m.id);
    }
    for (const g of Array.isArray(data.guilds) ? data.guilds : []) { if (Array.isArray(g) && Number.isSafeInteger(g[0]) && g[0] > 0 && BN.isSide(g[1])) this.guilds.set(g[0], g[1]); else dropped++; }
    for (const l of Array.isArray(data.left) ? data.left : []) { if (this.left.size < BANNER.maxLeft && l && typeof l.id === 'string' && UUID.test(l.id) && typeof l.acc === 'string' && fin(l.at) && !this.members.has(l.id)) this.left.set(l.id, { acc: l.acc, at: l.at }); else dropped++; }
    return { members: this.members.size, guilds: this.guilds.size, dropped };
  }
}

/* the living system: one row per realm (key 'banner') */
export function bannerSystem(banner: () => Banner | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}, guildExists?: (g: number) => boolean) {
  return { key: 'banner', version: 1,
    restore(saved: { version: number; data: any } | null) {
      const b = banner(); if (!b) return;
      if (!saved) { b.unpack({ members: [] }); return; }
      if (saved.version !== 1) throw new Error('banner row: unknown version ' + saved.version);
      const r = b.unpack(saved.data), pruned = guildExists ? b.prune(guildExists) : 0;   // restored after the guilds: a guild id never outlives its guild
      note('banner restored', Object.assign(r, { pruned }));
    },
    snapshot: () => { const b = banner(); return b ? b.pack() : { members: [], guilds: [], left: [] }; } };
}

export type BannerCmd = { op: string; side?: Side; confirm?: boolean };
