/* Player vendors on the server (UOR-4a, docs/design/VENDORS.md, docs/server/VENDORS.md).
   A vendor is a hireling standing in a house. Its owner (the character who placed it) puts backpack items up for sale with a price
   and a short description; anyone who may enter the house buys them, paying from the backpack's gold, then the bank's; the
   vendor keeps the gold it takes and draws its wage from it once a realm day (shared/housing.js H.VENDOR, H.vendorWage). When it
   cannot be paid it quits: it sells nothing more and keeps the goods and gold for its owner, who dismisses it to take everything
   back (into the backpack, the rest into the bank).

   Saving. A realm's vendors are one living-world row (game.world_state key 'vendors', VendorBook.pack). What passes between a
   character and a vendor (a contract placed, goods stocked or taken back, a purchase, gold given or collected, a dismissal) is
   written in that character's own item transaction, with the row (the gateway's write carries 'vendors' while vendorDue): both or
   neither, so nothing is duplicated or lost, as a trade's two sides are.
   To keep the row from ever running ahead of a character's items, a vendor changed by a character is that character's until the
   write that carries the change commits (dirtyBy): meanwhile nobody else may deal with it ('busy'), every write of that character
   carries the vendor as it is now, and every other write of the row (the world's own saves, another character's write) carries it
   as it was before the change (base: the last state the database may hold, or nothing for a vendor not yet written). When the
   character's write commits with the vendor's latest revision the vendor is clean again; if more changed since, the written state
   becomes the new base. The wage is the world's: it is taken only from a clean vendor, and its journal row (category
   'vendor_wage', a sink) waits in the ledger until a write of the row carries it (Ledger.sys, key 'vendors').
   The journal holds a vendor's gold under the holder 'vendor:<id>' and the supply audit counts the gold in the saved row
   (ledger.ts heldGold), so the audit balances per vendor as it does per character. */
import crypto = require('node:crypto');
import HS = require('../../../shared/housing');
import { publicItem, shownItem } from './items';
import adapter = require('../../../shared/game-rules-adapter');
import type { Keeper } from './economy';

/* rowBudget: bytes the realm's one vendors row may grow to (LIVING.maxRowBytes is 2 MB; a vendor changed and not yet written is
   carried twice, now and as it was); vendorMax: the most one vendor may take (60 goods with long descriptions and item properties
   come to about 25 KB). A change that could take the row past its budget is refused, never applied and then left unsaved. One row
   per vendor is the follow-up before a realm outgrows this (docs/server/VENDORS.md). */
export const VENDORS = { maxPerRealm: 4000, maxPulseS: 120, rowBudget: 1_400_000, vendorMax: 48_000 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
export const holder = (id: string) => 'vendor:' + id;

export interface Good { it: any; price: number; desc: string }
/* a good in the saved row */
export interface GoodRow { s: string; d: string; n: number; p?: Record<string, unknown>; $: number; t: string }
export interface VendorRow { id: string; h: string; o: string; a: string; on: string; n: string; x: number; y: number; g: number; w: number; q?: 1; aw?: 1; pk?: number; at: number; it: unknown[] }
export interface Vendor {
  id: string; realmId: string; house: string; owner: string; account: string; ownerName: string; name: string; x: number; y: number;
  gold: number; goods: Good[]; worked: number; quit: boolean; placedAt: number;
  /* peak: the most the stall listed since the last wage (the wage is charged on it, so emptying the stall for a moment does not
     dodge it); kept: saved goods that failed the restore checks, written back untouched for a Game Master (never served) */
  peak: number; kept: unknown[];
  /* saving: the revision (every change), the character whose write carries the latest change (null: clean), the state other writes
     carry meanwhile (null: not in the database yet), what that character's write in flight carries, and gone (dismissed, its
     removal not yet written) */
  rev: number; dirtyBy: string | null; base: VendorRow | null; inDb: boolean; sent: { rev: number; row: VendorRow | null } | null; gone: boolean;
  /* away: sent out of the house by the house's owner. It stands nowhere and sells nothing; its goods and gold go to its hirer's bank
     in the hirer's own write, the next time the hirer is in the world (World.vendorHome) */
  away: boolean;
  keeper: Keeper;
}

const NO_PROP = new Set(['uid', 'sid', 'id', 'qty']);
export function goodRow(g: Good): GoodRow { const p = publicItem(g.it); const o: GoodRow = { s: p.id, d: p.itemDef, n: p.qty, $: g.price, t: g.desc }; if (Object.keys(p.props).length) o.p = p.props; return o; }
export function rowOf(v: Vendor): VendorRow {
  const r: VendorRow = { id: v.id, h: v.house, o: v.owner, a: v.account, on: v.ownerName, n: v.name, x: r3(v.x), y: r3(v.y), g: v.gold, w: Math.floor(v.worked), at: v.placedAt, it: (v.goods.map(goodRow) as unknown[]).concat(v.kept) };
  if (v.quit) r.q = 1; if (v.away) r.aw = 1; if (v.peak > 0) r.pk = v.peak; return r;
}
/* what the stall lists, and the wage on the day's peak */
export const listed = (goods: Good[]) => { let t = 0; for (const g of goods) t += g.price; return t; };
export function wageOf(v: Vendor) { return HS.vendorWage([{ price: Math.max(v.peak || 0, listed(v.goods)) }]); }
export function notePeak(v: Vendor) { v.peak = Math.max(v.peak || 0, listed(v.goods)); }

/* what a buyer sees: each good with its price and description (never the owner's ids) */
export function goodsView(v: Vendor, SF?: any, viewer?: string) { return v.goods.map(g => Object.assign(SF ? shownItem(SF, g.it, viewer) : publicItem(g.it), { price: g.price, desc: g.desc })); }

export class VendorBook {
  readonly byId = new Map<string, Vendor>();
  readonly byNid = new Map<number, Vendor>();
  /* kept: saved vendors that failed the restore checks, written back untouched; frozen: a row that could not be read at all is
     written back as it was and every vendor command is refused until a Game Master looks at it */
  kept: unknown[] = []; frozen: unknown = null;
  private sizes = new WeakMap<object, { rev: number; n: number }>();
  constructor(readonly realmId: string) {}
  /* about how many bytes the row takes (each vendor's row size is cached for its revision) */
  bytes(): number {
    let n = this.kept.length ? Buffer.byteLength(JSON.stringify(this.kept)) : 0;
    for (const v of this.byId.values()) {
      if (v.gone) continue;
      let c = this.sizes.get(v); if (!c || c.rev !== v.rev) this.sizes.set(v, c = { rev: v.rev, n: Buffer.byteLength(JSON.stringify(rowOf(v))) + 1 });
      n += c.n * (v.dirtyBy ? 2 : 1);
    }
    return n;
  }
  /* may the row grow by one more vendor's worth? */
  roomy(): boolean { return this.bytes() + VENDORS.vendorMax <= VENDORS.rowBudget; }
  live(): Vendor[] { return [...this.byId.values()].filter(v => !v.gone); }
  inHouse(houseId: string) { return this.live().filter(v => v.house === houseId && !v.away); }
  ownedBy(characterId: string) { return this.live().filter(v => v.owner === characterId); }
  /* ---- saving ---- */
  /* the row: each vendor as the given writer's write may carry it (see the head of this file) */
  pack(writer?: string): { v: any[] } {
    if (this.frozen) return this.frozen as { v: any[] };
    const out: any[] = this.kept.slice();
    for (const v of this.byId.values()) {
      if (v.dirtyBy && v.dirtyBy !== writer) { if (v.base) out.push(v.base); continue; }
      const row = v.gone ? null : rowOf(v);
      if (row) out.push(row);
      if (v.dirtyBy && v.dirtyBy === writer) v.sent = { rev: v.rev, row };
    }
    return { v: out };
  }
  /* does this character's next write carry the row? */
  due(characterId: string) { for (const v of this.byId.values()) if (v.dirtyBy === characterId) return true; return false; }
  /* the write of this character that carried the row committed */
  written(characterId: string): Vendor[] {
    const cleaned: Vendor[] = [];
    for (const v of [...this.byId.values()]) {
      if (v.dirtyBy !== characterId || !v.sent) continue;
      const s = v.sent; v.sent = null;
      if (s.rev === v.rev) { v.dirtyBy = null; v.base = null; v.inDb = !v.gone; cleaned.push(v); if (v.gone) this.drop(v); }
      else { v.base = s.row; v.inDb = !!s.row; }
    }
    return cleaned;
  }
  /* that write failed: the base stays what the database holds */
  failed(characterId: string) { for (const v of this.byId.values()) if (v.dirtyBy === characterId) v.sent = null; }
  /* a character is about to change the vendor: from now on its writes carry it, and everyone else's carry the state before */
  touch(v: Vendor, by: string) {
    if (v.dirtyBy && v.dirtyBy !== by) throw new Error('vendor ' + v.id + ' is being changed by another character');
    if (!v.dirtyBy) { v.base = v.inDb ? rowOf(v) : null; v.dirtyBy = by; }
    v.rev++;
  }
  /* why a character may not deal with this vendor right now (another's change of it is not saved yet) */
  busy(v: Vendor, by: string): string | null { return v.dirtyBy && v.dirtyBy !== by ? 'The vendor is busy with another customer. Try again in a moment.' : null; }
  add(v: Vendor) { this.byId.set(v.id, v); this.byNid.set(v.keeper.nid, v); }
  drop(v: Vendor) { this.byId.delete(v.id); if (this.byNid.get(v.keeper.nid) === v) this.byNid.delete(v.keeper.nid); }
  clear() { this.byId.clear(); this.byNid.clear(); this.kept = []; this.frozen = null; }
  /* the wage: once a clean vendor has worked a realm day, its wage comes out of its gold, or it quits. dt: realm seconds. */
  pulse(dt: number, paid: (v: Vendor, wage: number) => void, quits: (v: Vendor, wage: number) => void) {
    const step = Math.max(0, Math.min(VENDORS.maxPulseS, dt || 0)); if (!step) return;
    for (const v of this.byId.values()) {
      if (v.gone || v.quit) continue;
      v.worked += step;
      if (v.dirtyBy || v.worked < HS.VENDOR.DAY) continue;
      const wage = wageOf(v);
      if (v.gold >= wage) { v.gold -= wage; v.worked -= HS.VENDOR.DAY; v.peak = listed(v.goods); v.rev++; paid(v, wage); }
      else { v.quit = true; v.worked = 0; v.rev++; quits(v, wage); }
    }
  }
}

/* a saved row back into vendors. Every good is checked by the rules' stored-item check (the adapter's checkStoredItem); seen: item
   ids already in use. A malformed vendor or good is dropped and counted, never invented; a row that is not a vendors row throws. */
export function unpackVendors(data: any, SF: any, seen = new Set<string>()) {
  const rules = adapter.load(), check = (it: { item_def: string; qty: number }) => rules.checkStoredItem({ item_def: it.item_def, qty: it.qty, container: 'pack', slot: null });
  if (!data || typeof data !== 'object' || !Array.isArray(data.v)) throw new Error('vendors row: no vendors');
  const out: Omit<Vendor, 'keeper'>[] = [], why: string[] = [], kept: unknown[] = []; let dropped = 0;
  const str = (s: unknown, n: number) => typeof s === 'string' && s.length > 0 && s.length <= n;
  const ids = new Set<string>();
  for (const r of data.v) {
    const bad = (w: string) => { dropped++; if (why.length < 20) why.push(w); };
    if (out.length >= VENDORS.maxPerRealm) { bad('too many vendors'); kept.push(r); continue; }
    if (!r || typeof r !== 'object' || !UUID.test(String(r.id)) || ids.has(r.id) || !UUID.test(String(r.h)) || !UUID.test(String(r.o)) || !UUID.test(String(r.a))) { bad('bad ids'); kept.push(r); continue; }
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || r.x < 0 || r.y < 0 || r.x > 1e5 || r.y > 1e5) { bad('bad place'); kept.push(r); continue; }
    if (!Number.isSafeInteger(r.g) || r.g < 0 || !Array.isArray(r.it)) { bad('bad gold or goods'); kept.push(r); continue; }
    const goods: Good[] = [], keptGoods: unknown[] = [];
    for (const g of r.it) {
      if (goods.length >= HS.VENDOR.GOODS) { bad('too many goods'); keptGoods.push(g); continue; }
      const ok = g && typeof g === 'object' && UUID.test(String(g.s)) && typeof g.d === 'string' && Object.prototype.hasOwnProperty.call(SF.ITEMS, g.d) && Number.isSafeInteger(g.n) && g.n > 0
        && check({ item_def: g.d, qty: g.n }) === null && HS.vendorPriceOk(g.$) && (g.p === undefined || (g.p && typeof g.p === 'object' && !Array.isArray(g.p)));
      if (!ok) { bad('bad good'); keptGoods.push(g); continue; }
      /* QA-011b (#492): a good met with an id already in use is kept aside marked dup, so it stays aside on every later restart, even
         once the other copy was sold and its id no longer shows in the row. Never reissued, never deleted; a Game Master settles it. */
      if (seen.has(g.s) || g.dup === 1) { bad('item id used twice'); keptGoods.push(g.dup === 1 ? g : Object.assign({}, g, { dup: 1 })); continue; }
      seen.add(g.s);
      const it: any = {}; if (g.p) for (const k of Object.keys(g.p)) if (!NO_PROP.has(k)) it[k] = g.p[k];
      it.id = g.d; it.qty = g.n; it.sid = g.s; it.uid = SF.newItem('gold', 1).uid;   // a session uid, as items.ts stamp gives one
      if (!SF.itemShapeOk(it)) { bad('bad good'); seen.delete(g.s); keptGoods.push(g); continue; }
      goods.push({ it, price: g.$, desc: HS.vendorDesc(g.t) });
    }
    ids.add(r.id);
    out.push({ id: r.id, realmId: '', house: r.h, owner: r.o, account: r.a, ownerName: str(r.on, 64) ? r.on : 'Someone', name: HS.vendorName(r.n, HS.vendorFirstName(r.id)), x: r.x, y: r.y,
      gold: r.g, goods, worked: Number.isFinite(r.w) ? Math.max(0, Math.min(HS.VENDOR.DAY, r.w)) : 0, quit: r.q === 1, placedAt: Number.isFinite(r.at) ? r.at : 0,
      peak: Number.isSafeInteger(r.pk) && r.pk > 0 ? r.pk : 0, kept: keptGoods,
      rev: 1, dirtyBy: null, base: null, inDb: true, sent: null, gone: false, away: r.aw === 1 });
  }
  return { vendors: out, dropped, why, kept };
}

/* a fresh vendor's fields (World.vendorPlace adds the keeper) */
export function freshVendor(o: { realmId: string; house: string; owner: string; account: string; ownerName: string; x: number; y: number; now: number }): Omit<Vendor, 'keeper'> {
  const id = crypto.randomUUID();
  return { id, realmId: o.realmId, house: o.house, owner: o.owner, account: o.account, ownerName: o.ownerName, name: HS.vendorFirstName(id), x: o.x, y: o.y, gold: 0, goods: [], worked: 0, quit: false,
    placedAt: o.now, peak: 0, kept: [], rev: 0, dirtyBy: null, base: null, inDb: false, sent: null, gone: false, away: false };
}

/* the living system: one row per realm (key 'vendors'). Restored after the ground (item ids are checked against everything restored
   before it is not possible here: see docs/server/VENDORS.md); the wage runs in the pulse. */
export function vendorsSystem(o: { book: () => VendorBook | null; restore: (data: any) => { vendors: number; goods: number; dropped: number; why: string[] }; freeze: (data: unknown) => void; pulse: () => void },
  note: (what: string, extra: Record<string, unknown>) => void = () => {}) {
  return { key: 'vendors', version: 1,
    /* never throws: a row this process cannot read (a newer version after a rollback, a broken shape) is kept frozen and written
       back as it was, rather than the realm starting with no vendors and overwriting their goods and gold */
    restore(saved: { version: number; data: any } | null) {
      if (!saved) { o.restore({ v: [] }); return; }
      if (saved.version !== 1 || !saved.data || typeof saved.data !== 'object' || !Array.isArray(saved.data.v)) { o.freeze(saved.data); note('vendors row unreadable: kept frozen, every vendor closed', { version: saved.version }); return; }
      note('vendors restored', o.restore(saved.data));
    },
    pulse() { o.pulse(); },
    snapshot: (ctx?: { writer?: string }) => { const b = o.book(); return b ? b.pack(ctx && ctx.writer) : { v: [] }; } };
}
