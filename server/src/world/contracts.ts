/* SBX-4 — contracts and bounties on the notice boards, online (docs/design/CONTRACTS.md, docs/server/CONTRACTS.md).
   The rules are src/boards.js SF.CONTRACT (shared with the offline page). A player posts a job at a town's bank and the bank holds
   the reward: escrow. Every gold piece of a reward is in exactly one place at every instant: a character's items, or this realm's
   'contracts' row (game.world_state key 'contracts'), never both and never neither.

   Records. The row holds two kinds of record:
     · a contract ('c'): an open job with its reward, posted by a character (owner o);
     · an owed parcel ('o'): gold and goods the bank keeps for a character (owner o) to collect at any bank: a lapsed or cancelled
       reward, a bounty earned, the goods a delivery brought for the poster.
   Saving: the vendors' one-writer rule (vendors.ts), record by record. What passes between a character and the row (a post, a
   cancel, a claim, a delivery, a collection) is written in that character's own item transaction with the row (the gateway's
   write carries 'contracts' while contractDue): both or neither. A record changed by a character is that character's until the
   write carrying the change commits (dirtyBy): meanwhile nobody else may touch it ('busy'), that character's writes carry it as it
   is now, and every other write (the world's saves, another character's) carries it as it was before (base; nothing for a record
   the database does not hold yet). The world itself changes only clean records, and never moves gold out of the row when it does:
   a contract that lapses becomes a parcel for its poster, a bounty earned becomes a parcel for its killer (both inside the row,
   so the holder's gold is unchanged and no journal row is needed). A bounty earned is made the target's own change, written with
   its death (QA-016, #492; World.contractWin), and a win that waited on a busy contract the killer's own.
   The journal holds the row's gold under the one holder 'contracts' (ledger.ts heldGold sums the row's g), so the supply audit
   balances it as it does a character. */
import crypto = require('node:crypto');
import adapter = require('../../../shared/game-rules-adapter');
import { publicItem } from './items';

/* rowBudget: bytes the realm's row may grow to (LIVING.maxRowBytes is 2 MB; a record changed and not yet written is carried twice);
   recMax: the most one record may take (20 pieces with properties come to about 10 KB); maxRecords: contracts and parcels in a realm */
export const CONTRACTS = { maxRecords: 6000, rowBudget: 1_200_000, recMax: 16_000, pulseEvery: 5, takenRow: 2000 };   // takenRow: characters whose taken hunts the row keeps, the latest (about 130 bytes each)
export const HOLDER = 'contracts';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NO_PROP = new Set(['uid', 'sid', 'id', 'qty']);

interface Saving { rev: number; dirtyBy: string | null; base: any | null; inDb: boolean; sent: { rev: number; row: any | null } | null; gone: boolean }
export interface Contract extends Saving {
  k: 'c'; id: string; kind: 'deliver' | 'hunt' | 'bounty'; town: string; owner: string; acct: string; by: string; at: number; exp: number; reward: number; fee: number; note: string;
  item?: string; qty?: number; to?: string; mon?: string; n?: number; target?: string; tn?: string; tacct?: string;
}
export interface Parcel extends Saving { k: 'o'; id: string; owner: string; acct: string; gold: number; goods: any[]; why: 'lapsed' | 'cancelled' | 'bounty' | 'goods'; title: string; at: number }
export type Rec = Contract | Parcel;

/* a good in the saved row: its id, kind, quantity and properties (as vendors.ts goodRow) */
export function goodRow(it: any) { const p = publicItem(it); const o: any = { s: p.id, d: p.itemDef, n: p.qty }; if (Object.keys(p.props).length) o.p = p.props; return o; }
export function rowOf(r: Rec): any {
  if (r.k === 'o') return { k: 'o', id: r.id, o: r.owner, a: r.acct, g: r.gold, it: r.goods.map(goodRow), y: r.why, s: r.title, at: r.at };
  const o: any = { k: 'c', id: r.id, ki: r.kind, tw: r.town, o: r.owner, a: r.acct, by: r.by, at: r.at, x: r.exp, g: r.reward, f: r.fee, nt: r.note };
  if (r.kind === 'deliver') Object.assign(o, { it: r.item, q: r.qty, to: r.to }); else if (r.kind === 'hunt') Object.assign(o, { m: r.mon, n: r.n }); else Object.assign(o, { t: r.target, tn: r.tn, ta: r.tacct });
  return o;
}
const fresh = (): Saving => ({ rev: 0, dirtyBy: null, base: null, inDb: false, sent: null, gone: false });
export function newContract(o: Omit<Contract, keyof Saving | 'k' | 'id'>): Contract { return Object.assign({ k: 'c' as const, id: crypto.randomUUID() }, o, fresh()); }
export function newParcel(o: Omit<Parcel, keyof Saving | 'k' | 'id'>): Parcel { return Object.assign({ k: 'o' as const, id: crypto.randomUUID() }, o, fresh()); }

export class ContractBook {
  readonly byId = new Map<string, Rec>();
  /* kept: saved records that failed the restore checks, written back untouched (their gold still counts); frozen: a row that could not
     be read at all is written back as it was and every contract command is refused until a Game Master looks at it */
  kept: unknown[] = []; frozen: unknown = null;
  /* earned bounties waiting for their contract to be clean (a world change never touches a record another character is changing) */
  wins: { id: string; killer: string; acct: string; name: string }[] = [];
  /* hunts taken up: character → contract id → kills counted (World.contractTaken, shared by every realm's book). Saved beside the records as
     t, never gold: a crash loses at most the kills since the last save */
  taken = new Map<string, Map<string, number>>();
  takenOut(): Record<string, Record<string, number>> | null {
    const o: [string, Record<string, number>][] = [];
    for (const [who, t] of this.taken) { const m: Record<string, number> = {}; for (const [id, n] of t) { const c = this.byId.get(id); if (c && !c.gone && c.k === 'c') m[id] = n; } if (Object.keys(m).length) o.push([who, m]); }
    return o.length ? Object.fromEntries(o.slice(-CONTRACTS.takenRow)) : null;
  }
  takenIn(t: unknown) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return;
    for (const [who, m] of Object.entries(t as Record<string, unknown>).slice(-CONTRACTS.takenRow)) {
      if (!UUID.test(who) || !m || typeof m !== 'object') continue; const has = new Map<string, number>();
      for (const [id, n] of Object.entries(m as Record<string, unknown>)) { const c = this.byId.get(id); if (c && c.k === 'c' && c.kind === 'hunt' && Number.isSafeInteger(n) && (n as number) >= 0) has.set(id, Math.min(n as number, c.n!)); }
      if (has.size) this.taken.set(who, has);
    }
  }
  private sizes = new WeakMap<object, { rev: number; n: number }>();
  constructor(readonly realmId: string) {}
  bytes(): number {
    let n = this.kept.length ? Buffer.byteLength(JSON.stringify(this.kept)) : 0;
    for (const r of this.byId.values()) {
      if (r.gone) { if (r.dirtyBy && r.base) n += Buffer.byteLength(JSON.stringify(r.base)); continue; }
      let c = this.sizes.get(r); if (!c || c.rev !== r.rev) this.sizes.set(r, c = { rev: r.rev, n: Buffer.byteLength(JSON.stringify(rowOf(r))) + 1 });
      n += c.n * (r.dirtyBy ? 2 : 1);
    }
    return n;
  }
  roomy(extra = CONTRACTS.recMax): boolean { return this.byId.size < CONTRACTS.maxRecords && this.bytes() + extra <= CONTRACTS.rowBudget; }
  contracts(): Contract[] { const o: Contract[] = []; for (const r of this.byId.values()) if (!r.gone && r.k === 'c') o.push(r); return o; }
  parcels(owner: string): Parcel[] { const o: Parcel[] = []; for (const r of this.byId.values()) if (!r.gone && r.k === 'o' && r.owner === owner) o.push(r); return o; }
  /* gold the row holds now (contracts' rewards and parcels' gold), for tests and the GM view */
  held(): number { let g = 0; for (const r of this.byId.values()) if (!r.gone) g += r.k === 'c' ? r.reward : r.gold; return g; }
  /* ---- saving (as VendorBook) ---- */
  pack(writer?: string): { r: any[]; t?: Record<string, Record<string, number>> } {
    if (this.frozen) return this.frozen as { r: any[] };
    const out: any[] = this.kept.slice();
    for (const r of this.byId.values()) {
      if (r.dirtyBy && r.dirtyBy !== writer) { if (r.base) out.push(r.base); continue; }
      const row = r.gone ? null : rowOf(r);
      if (row) out.push(row);
      if (r.dirtyBy && r.dirtyBy === writer) r.sent = { rev: r.rev, row };
    }
    const t = this.takenOut(); return t ? { r: out, t } : { r: out };
  }
  due(characterId: string) { for (const r of this.byId.values()) if (r.dirtyBy === characterId) return true; return false; }
  written(characterId: string) {
    for (const r of [...this.byId.values()]) {
      if (r.dirtyBy !== characterId || !r.sent) continue;
      const s = r.sent; r.sent = null;
      if (s.rev === r.rev) { r.dirtyBy = null; r.base = null; r.inDb = !r.gone; if (r.gone) this.byId.delete(r.id); }
      else { r.base = s.row; r.inDb = !!s.row; }
    }
  }
  failed(characterId: string) { for (const r of this.byId.values()) if (r.dirtyBy === characterId) r.sent = null; }
  touch(r: Rec, by: string) {
    if (r.dirtyBy && r.dirtyBy !== by) throw new Error('contract record ' + r.id + ' is being changed by another character');
    if (!r.dirtyBy) { r.base = r.inDb ? rowOf(r) : null; r.dirtyBy = by; }
    r.rev++;
  }
  busy(r: Rec, by: string): string | null { return r.dirtyBy && r.dirtyBy !== by ? 'The clerk is busy with that one. Try again in a moment.' : null; }
  add(r: Rec) { this.byId.set(r.id, r); }
  /* a world change: only a clean record; the old one leaves at once (no write needs it: the next row written has its successor) */
  replace(old: Rec, next: Rec) {
    if (old.dirtyBy) throw new Error('a world change on a record a character is changing');
    /* inDb: the gold is in the database already (as the old record, or as this one once a save carries it), so a character who
       touches it next keeps it as the base every other write carries (security review H1: never a window with neither) */
    this.byId.delete(old.id); next.inDb = true; this.byId.set(next.id, next);
  }
  clear() { this.byId.clear(); this.kept = []; this.frozen = null; this.wins = []; }
}

/* a saved row back into records. Goods are checked by the rules' stored-item check; a malformed record is kept (written back as it
   was, its gold still counted by the audit), never invented or dropped. A row that is not a contracts row throws. */
export function unpackContracts(data: any, SF: any) {
  const rules = adapter.load(), C = SF.CONTRACT, B = SF.BOARD;
  const check = (it: { item_def: string; qty: number }) => rules.checkStoredItem({ item_def: it.item_def, qty: it.qty, container: 'pack', slot: null });
  if (!data || typeof data !== 'object' || !Array.isArray(data.r)) throw new Error('contracts row: no records');
  const out: Rec[] = [], kept: unknown[] = [], why: string[] = [], ids = new Set<string>(), seen = new Set<string>();
  const bad = (w: string, r: unknown) => { kept.push(r); if (why.length < 20) why.push(w); };
  const str = (s: unknown, n: number) => typeof s === 'string' && [...s].length <= n;   // code points, as SF.BOOK.clean cuts (review M2)
  const num = (n: unknown) => Number.isFinite(n);
  const gold = (g: unknown) => Number.isSafeInteger(g) && (g as number) >= 0 && (g as number) <= C.REWARD_MAX;
  for (const r of data.r) {
    if (out.length >= CONTRACTS.maxRecords) { bad('too many records', r); continue; }
    if (!r || typeof r !== 'object' || !UUID.test(String(r.id)) || ids.has(r.id) || !UUID.test(String(r.o)) || !UUID.test(String(r.a)) || !gold(r.g) || !num(r.at)) { bad('bad ids or gold', r); continue; }
    if (r.k === 'o') {
      if (!Array.isArray(r.it) || r.it.length > C.QTY_MAX || !['lapsed', 'cancelled', 'bounty', 'goods'].includes(r.y) || !str(r.s, 120)) { bad('bad parcel', r); continue; }
      /* QA-011 (#492): a persistent item id must be unique in the whole row, inside one parcel as across parcels (an id joins seen
         only once its whole parcel passes, so a parcel kept aside claims none). A parcel repeating an id is kept aside with its gold,
         never reissued (a new id would turn one stored piece into two), and marked dup so it stays aside on every later restart,
         even once the other copy has been collected and no longer shows in the row. A Game Master settles it by hand. */
      if (r.dup === 1) { bad('item id used twice', r); continue; }
      const goods: any[] = [], mine = new Set<string>(); let ok = true, dup = false;
      for (const g of r.it) {
        if (g && typeof g === 'object' && (seen.has(g.s) || mine.has(g.s))) { dup = true; break; }
        const fine = g && typeof g === 'object' && UUID.test(String(g.s)) && typeof g.d === 'string' && Object.prototype.hasOwnProperty.call(SF.ITEMS, g.d) && Number.isSafeInteger(g.n) && g.n > 0
          && check({ item_def: g.d, qty: g.n }) === null && (g.p === undefined || (g.p && typeof g.p === 'object' && !Array.isArray(g.p)));
        if (!fine) { ok = false; break; }
        mine.add(g.s);
        const it: any = {}; if (g.p) for (const k of Object.keys(g.p)) if (!NO_PROP.has(k)) it[k] = g.p[k];
        it.id = g.d; it.qty = g.n; it.sid = g.s; it.uid = SF.newItem('gold', 1).uid;
        if (!SF.itemShapeOk(it)) { ok = false; break; }
        goods.push(it);
      }
      if (dup) { bad('item id used twice', Object.assign({}, r, { dup: 1 })); continue; }
      if (!ok) { bad('bad goods', r); continue; }
      for (const it of goods) seen.add(it.sid);
      ids.add(r.id);
      out.push(Object.assign({ k: 'o' as const, id: r.id, owner: r.o, acct: r.a, gold: r.g, goods, why: r.y, title: r.s, at: r.at }, fresh(), { inDb: true, rev: 1 }));
      continue;
    }
    if (r.k !== 'c' || !C.KINDS.includes(r.ki) || !B.TOWNS.includes(r.tw) || !str(r.by, C.BY) || !num(r.x) || !Number.isSafeInteger(r.f) || r.f < 0 || !str(r.nt, C.NOTE) || r.g < 1) { bad('bad contract', r); continue; }
    const c: Contract = Object.assign({ k: 'c' as const, id: r.id, kind: r.ki, town: r.tw, owner: r.o, acct: r.a, by: r.by, at: r.at, exp: Math.min(r.x, r.at + C.TTL_MS), reward: r.g, fee: r.f, note: r.nt }, fresh(), { inDb: true, rev: 1 });
    if (r.ki === 'deliver') { if (C.goodRefusal(r.it) || !Number.isSafeInteger(r.q) || r.q < 1 || r.q > C.qtyMax(r.it) || !B.TOWNS.includes(r.to)) { bad('bad delivery', r); continue; } Object.assign(c, { item: r.it, qty: r.q, to: r.to }); }
    else if (r.ki === 'hunt') { if (!Object.prototype.hasOwnProperty.call(C.HUNT, r.m) || !Number.isSafeInteger(r.n) || r.n < 1 || r.n > C.HUNT_MAX) { bad('bad hunt', r); continue; } Object.assign(c, { mon: r.m, n: r.n }); }
    else { if (!UUID.test(String(r.t)) || !UUID.test(String(r.ta)) || !str(r.tn, 64)) { bad('bad bounty', r); continue; } Object.assign(c, { target: r.t, tn: r.tn, tacct: r.ta }); }
    ids.add(r.id); out.push(c);
  }
  return { records: out, kept, why };
}

/* the living system: one row per realm (key 'contracts'); lapsing and earned bounties in the pulse */
export function contractsSystem(o: { book: () => ContractBook | null; restore: (data: any) => { contracts: number; parcels: number; kept: number; why: string[] }; freeze: (data: unknown) => void; pulse: () => void },
  note: (what: string, extra: Record<string, unknown>) => void = () => {}) {
  return { key: 'contracts', version: 1,
    /* never throws: a row this process cannot read is kept frozen and written back as it was, rather than the realm starting with
       no contracts and overwriting the gold held for them */
    restore(saved: { version: number; data: any } | null) {
      if (!saved) { o.restore({ r: [] }); return; }
      if (saved.version !== 1 || !saved.data || typeof saved.data !== 'object' || !Array.isArray(saved.data.r)) { o.freeze(saved.data); note('contracts row unreadable: kept frozen, every contract closed', { version: saved.version }); return; }
      note('contracts restored', o.restore(saved.data));
    },
    pulse() { o.pulse(); },
    snapshot: (ctx?: { writer?: string }) => { const b = o.book(); return b ? b.pack(ctx && ctx.writer) : { r: [] }; } };
}
