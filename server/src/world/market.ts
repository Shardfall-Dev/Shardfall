/* The living market online — Living World step 2, MP-04-01 (docs/server/MARKET.md).
   The offline market (src/market.js, Living World phase 7) on the server, with the game's own pure rules (src/world.js SIM.mkt*):
     · every shop counter of a realm (server/data/economy.json posts of kind 'shop') keeps a real shelf: so many of each good it
       sells (SIM.mktTarget: cheap stackables many, costly pieces few). Buying takes from it, one unit at a time at that unit's
       price (SIM.mktBuy); selling a good the keeper sells puts it back on the shelf (SIM.mktSell); a good it does not sell is not
       tracked (the offline rule);
     · prices follow the shelf within ×0.85 and ×1.5 of the list price (SIM.mktPrice), and what the keeper pays for a good it sells
       follows the same curve, ×0.6 to ×1.1 of the usual buy-back (SIM.mktSellMul): a glut pays less, a shortage a little more;
     · essentials (bandages, arrows, bolts, reagents, food, vials, the basic tools) never run out: below a few the keeper sells from
       emergency stock at the top price (SIM.mktHave);
     · restock on the world clock (SIM.mktTouch, a quarter of the target a game hour, 48 game hours at most at once): goods made
       from a raw material draw on their town's stores, which the realm's townsfolk fill (Vespar's fish, the woodcutters' logs of
       Brackenwold and Mynoc, the ore Mynoc's carter takes to the forge yard: server/src/world/townsfolk.ts); without them a shelf comes
       back only at a trickle (a fifth). A town that has no store of a material is supplied from afar (as offline: Abeerdoom);
     · stock above its target is sold off to the world slowly (decay);
     · deliveries (the travelling merchant's cargo, Living World step 7) fill a shelf up to twice its target (SIM.mktDeliver);
     · towns differ (SBX-5, shared/towntrade.js, docs/design/TOWN_TRADE.md): a town's factor for each kind of good, below 1 where it
       has plenty, above where it lacks it, in both what a counter charges and what it pays (townMul).
   The purse is not here: the keeper's gold is owner decision D-03's purse (server/src/world/purses.ts), which pays sellers and
   takes buyers' gold. The offline shop's own purse (`g`) is held at 0 and never used.
   World-owned state (rule 7 of docs/server/LIVING_WORLD.md): the shelves and the towns' stores are the living system 'market',
   saved every minute and at shutdown; a crash can roll a shelf back by at most a minute, never a character's property. Downtime
   needs no catch-up of its own: a shelf's clock is world time, so the first touch after a restart restocks for the time away
   (capped at 48 game hours by SIM.mktTouch). Every shop is touched every MARKET.touchEvery seconds of world time by the pulse,
   so the towns' stores are drawn on as goods are made even with nobody shopping. Pure apart from the clock it is given. */
import type { WorldSystem } from './living';
import type { EconomyData, Post } from './economy';
import TT = require('../../../shared/towntrade');   // SBX-5: town price gaps (the offline src/market.js mktTownMul)

export const MARKET = { touchEvery: 20, version: 1, maxStore: 1e5 };
/* the towns' stores and what each keeps (src/townlife.js LIFE.stock; Mynoc's piles: the mining camp, the weigh house's ore, the
   forge yard's, src/mynoc-people.js): a town not listed, or a material it does not keep, is supplied from afar */
export const TOWN_STORES: Record<string, string[]> = { vespar: ['fish'], mynoc: ['camp', 'ore', 'forge', 'pine'], skara: ['pine'], moonglen: [] };
export type Stores = Record<string, Record<string, number>>;
export interface MarketDef { id: string; price: number; stack: boolean; input: string | null; ess: boolean; tf: number }
export interface Shelf { t: number | null; g: number; s: Record<string, number>; m?: Record<string, number> }
export type BuyResult = { ok: true; cost: number; undo: () => void } | { ok: false; reason: string };

const MKT_ORE = /^(ringmail|chain|plate|bascinet|open_helm|closed_helm|metal_shield|kite_shield|ironbar|hammer|tongs|pickaxe|repairkit)/;
const MKT_WOOD = /^(pine|arrow|bolt|wooden_shield|buckler|shortbow|crossbow|heavycrossbow|strap)/;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/* a fresh realm's stores: every town's materials at 0 (LIFE.stock at a new game) */
export function newStores(): Stores { const o: Stores = {}; for (const t of Object.keys(TOWN_STORES)) { o[t] = {}; for (const k of TOWN_STORES[t]) o[t][k] = 0; } return o; }

export class Market {
  readonly shops = new Map<string, Shelf>();
  readonly stores: Stores = newStores();
  /* trade goods (shared/towntrade.js CARGO, docs/design/TOWN_TRADE.md): each town's demand for them (src/market.js MKT.demand) */
  demand: TT.DemandBook = {};
  private defsBy = new Map<string, MarketDef[]>();
  private nextTouch = -Infinity;
  readonly cfg: any;
  stats = { bought: 0, sold: 0, soldOut: 0, delivered: 0, made: 0, used: {} as Record<string, number>, emergency: 0 };
  constructor(private SF: any, private SIM: any, private eco: EconomyData, private now: () => number, private hourLen: () => number) {
    this.cfg = Object.assign({}, SIM.MKT_CFG, { purse: 0, purseCap: 0 });   // the keeper's gold is D-03's purse, not the shelf's
  }
  /* src/market.js mktTownOf: a keeper with no town deals as the Quay's (which keeps no stores) */
  townOf(post: Post): string { return post.town || 'quay'; }
  /* src/market.js mktInputOf: what a good is made from, in this town's stores (Mynoc's smith works from the forge yard's pile) */
  inputOf(id: string, town: string): string | null {
    const w = this.SF.WEAPONS && this.SF.WEAPONS[id]; let k: string | null = null;
    if (id === 'fish' || id === 'cookedfish') k = 'fish'; else if (w) k = w.ammo || w.mat !== 'metal' ? 'pine' : 'ore'; else if (MKT_ORE.test(id)) k = 'ore'; else if (MKT_WOOD.test(id)) k = 'pine';
    if (!k) return null; const keeps = TOWN_STORES[town]; if (!keeps) return null;
    if (k === 'ore' && town === 'mynoc') return 'forge';
    return keeps.includes(k) ? k : null;
  }
  /* the shop's item rows (src/market.js mktDefs): what its kind of keeper sells, at the build's prices */
  defs(post: Post): MarketDef[] {
    let d = this.defsBy.get(post.key); if (d) return d;
    const SF = this.SF, town = this.townOf(post), reg = (SF.MAGERY && SF.MAGERY.REAGENTS) || {};
    d = (this.eco.shops[post.role] || []).filter(id => SF.ITEMS[id] && this.eco.prices[id] > 0)
      .map(id => ({ id, price: this.eco.prices[id], stack: !!SF.ITEMS[id].stack, input: this.inputOf(id, town), ess: this.SIM.mktEssential(id, !!reg[id]), tf: this.townMul(post, id) }))
      .concat(this.cargoIds(post).map(id => ({ id, price: this.eco.prices[id], stack: !!SF.ITEMS[id].stack, input: null, ess: false, tf: TT.TRADE.BUY })));   // the home keeper's trade goods
    this.defsBy.set(post.key, d); return d;
  }
  def(post: Post, id: string): MarketDef | null { return this.defs(post).find(d => d.id === id) || null; }
  /* the shelf, brought up to now (made full the first time), drawing on the town's stores for what it makes */
  shelf(post: Post): Shelf {
    let s = this.shops.get(post.key) as Shelf; if (!s) this.shops.set(post.key, s = this.SIM.newShop(this.defs(post), this.cfg) as Shelf);
    const r = this.SIM.mktTouch(s, this.defs(post), this.now(), Math.max(1, this.hourLen()), this.stores[this.townOf(post)], this.cfg);
    this.stats.made += r.made; for (const k of Object.keys(r.used)) this.stats.used[k] = (this.stats.used[k] || 0) + r.used[k];
    return s;
  }
  /* the pulse: every shop caught up every MARKET.touchEvery seconds of world time (src/market.js mktTick) */
  pulse(posts: Post[]) {
    const now = this.now(); if (now < this.nextTouch) return; this.nextTouch = now + MARKET.touchEvery;
    for (const p of posts) if (p.kind === 'shop') this.shelf(p);
  }
  /* what is on the counter: today's price of the next unit, how many there are, and the label beside it (src/market.js mktLeft) */
  view(post: Post) {
    const s = this.shelf(post), C = this.cfg;
    return this.defs(post).map(d => {
      const have = this.SIM.mktHave(s, d, C), tg = this.SIM.mktTarget(d.price, d.stack);
      const left = have <= 0 ? 'sold out' : d.ess && have <= (d.stack ? C.minStack : C.min) ? 'last stock' : have <= Math.max(2, tg * .34) ? have + ' left' : '';
      return left ? { itemDef: d.id, price: this.SIM.mktPrice(s, d, C), stack: d.stack, have, left } : { itemDef: d.id, price: this.SIM.mktPrice(s, d, C), stack: d.stack, have };
    });
  }
  price(post: Post, id: string): number | null { const d = this.def(post, id); return d ? this.SIM.mktPrice(this.shelf(post), d, this.cfg) : null; }
  /* buying qty (src/market.js mktBuy): off the shelf, each unit at its own price; refused past the shelf or the gold. The shelf is
     changed only when ok; undo() puts it back if the backpack then refuses the goods. */
  buy(post: Post, id: string, qty: number, gold: number): BuyResult {
    const d = this.def(post, id); if (!d) return { ok: false, reason: 'That is not for sale here.' };
    const s = this.shelf(post), had = Object.hasOwn(s.s, id), n0 = s.s[id];
    const r = this.SIM.mktBuy(s, d, qty, gold, this.cfg); s.g = 0;
    if (!r.ok) {
      if (r.reason === 'not enough gold') return { ok: false, reason: 'Not enough gold.' };
      if (r.reason === 'sold out' || /left/.test(r.reason)) { this.stats.soldOut++; return { ok: false, reason: r.reason === 'sold out' ? 'Sold out. Come back later.' : 'There ' + (r.have === 1 ? 'is' : 'are') + ' only ' + r.have + ' left.' }; }
      return { ok: false, reason: 'That is not for sale here.' };
    }
    const below = d.ess ? Math.max(0, qty - Math.max(0, Math.floor(had ? n0 : this.SIM.mktTarget(d.price, d.stack)))) : 0;
    this.stats.bought += qty; this.stats.emergency += below;
    return { ok: true, cost: r.cost, undo: () => { if (had) s.s[id] = n0; else delete s.s[id]; this.stats.bought -= qty; this.stats.emergency -= below; } };
  }
  /* MP-04-04e: an adventurer's order (src/market.js mktAdvPurchase, SIM.mktBuyUpTo): up to qty while the shelf has one and `gold`
     covers it, each unit at its own price; the caller puts the cost into the keeper's purse */
  buyUpTo(post: Post, id: string, qty: number, gold: number): { qty: number; cost: number } {
    const d = this.def(post, id); if (!d) return { qty: 0, cost: 0 };
    const s = this.shelf(post), r = this.SIM.mktBuyUpTo(s, d, qty, gold, this.cfg); s.g = 0;
    this.stats.bought += r.qty; this.stats.emergency += r.emergency || 0; return { qty: r.qty, cost: r.cost };
  }
  /* how many one more buyer could have (SIM.mktHave: the shelf, or an essential's emergency stock) */
  have(post: Post, id: string): number { const d = this.def(post, id); return d ? this.SIM.mktHave(this.shelf(post), d, this.cfg) : 0; }
  /* SBX-5 (shared/towntrade.js): the keeper's town's factor for a good, in what it charges (the def's tf, inside SIM.mktPrice) and in
     the rate it pays (economy.ts sellPrice), for every good, sold here or not; Market.gaps false turns it off (tests, comparisons) */
  gaps = true;
  townMul(post: Post, id: string): number { return this.gaps ? TT.mulOf(this.SF, this.townOf(post), id) : 1; }
  /* trade goods (src/market.js mktCargoIds, mktWant, mktSell): what this keeper sells of them, what its town wants one for (0: not
     wanted, the plain buy-back), the next unit's pay at today's demand, a sale of up to qty out of `gold`, and the demand it leaves */
  cargoIds(post: Post): string[] { return TT.cargoFor(this.townOf(post), post.role).filter(id => this.SF.ITEMS[id] && this.eco.prices[id] > 0); }
  want(post: Post, id: string): number { return TT.want(this.townOf(post), id); }
  private demandNow(post: Post, id: string) { return TT.demandOf(this.demand, this.townOf(post), id, this.now(), Math.max(1, this.hourLen())); }
  cargoEach(post: Post, id: string): number | null { const w = this.want(post, id); return w ? TT.cargoEach(this.eco.prices[id], w, this.demandNow(post, id)) : null; }
  cargoQuote(post: Post, id: string, qty: number, gold?: number) { const w = this.want(post, id); return w ? TT.cargoQuote(this.eco.prices[id], w, this.demandNow(post, id), qty, gold) : { qty: 0, gold: 0 }; }
  cargoSold(post: Post, id: string, q: number) { this.stats.sold += q; TT.demandAdd(this.demand, this.townOf(post), id, q, this.now(), Math.max(1, this.hourLen())); }
  /* what the keeper pays, as a multiplier on the usual buy-back (src/market.js mktSellPrice): 1 for a good it does not sell */
  sellMul(post: Post, id: string): number { const d = this.def(post, id); return d ? this.SIM.mktSellMul(this.shelf(post), d, this.cfg) : 1; }
  /* sold to the keeper: a good it sells goes on its shelf (SIM.mktSell's shelf half; the purse paid already) */
  sold(post: Post, id: string, n: number) {
    this.stats.sold += n; const d = this.def(post, id); if (!d || !(n > 0)) return;
    const s = this.shelf(post); s.s[id] = (s.s[id] ?? this.SIM.mktTarget(d.price, d.stack)) + n;
  }
  /* a delivery to a town (src/market.js mktDeliver, the merchant's cargo): open counters first, each good up to twice the target;
     returns how many were taken (the rest is not wanted) */
  deliver(posts: Post[], town: string, cargo: { id: string; qty: number }[]): number {
    let n = 0; const ks = posts.filter(p => p.kind === 'shop' && this.townOf(p) === town);
    for (const it of cargo) { let left = Math.max(0, it.qty | 0); for (const k of ks) { if (!left) break; const d = this.def(k, it.id); if (!d) continue; const q = this.SIM.mktDeliver(this.shelf(k), d, left); n += q; left -= q; } }
    this.stats.delivered += n; return n;
  }
  /* a haul sold into a town's stores (src/townlife.js lifeSell): only a material the town keeps */
  store(town: string, key: string, q: number) { const S = this.stores[town]; if (!S || !Object.hasOwn(S, key) || !(q > 0)) return false; S[key] = Math.min(MARKET.maxStore, S[key] + q); return true; }

  /* every store back to 0, in place: Mynoc's piles are the same object the realm's townsfolk carry ore to and from */
  resetStores() { const f = newStores(); for (const t of Object.keys(f)) { const S = this.stores[t] || (this.stores[t] = {}); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, f[t]); } }
  /* the save: every known shop's shelf (SIM.mktRows, the offline save's own rows) and the towns' stores */
  pack(posts: Post[]) {
    for (const p of posts) if (p.kind === 'shop') this.shelf(p);
    const rows = this.SIM.mktRows(Object.fromEntries(this.shops), (id: string) => !!this.SF.ITEMS[id]).map((r: any) => { delete r.g; return r; });
    const stores: Stores = {}; for (const t of Object.keys(this.stores)) { stores[t] = {}; for (const k of Object.keys(this.stores[t])) stores[t][k] = Math.round(this.stores[t][k] * 100) / 100; }
    return { rows, stores, demand: TT.demandSave(this.demand, this.now(), Math.max(1, this.hourLen())) };   // demand: additive (an older row has none)
  }
  /* back from the save (SIM.mktLoad): shops that no longer exist and bad rows are dropped (a missing shop starts full), stores
     outside the towns' lists and bad values are dropped. Nothing else to catch up: the shelves' clocks are world time. */
  unpack(data: any, posts: Post[]): { shops: number; dropped: number; stores: number } {
    if (!data || typeof data !== 'object' || !Array.isArray(data.rows)) throw new Error('market row: no shelves');
    this.shops.clear(); this.nextTouch = -Infinity; this.demand = TT.demandLoad(data.demand);
    const known = new Set(posts.filter(p => p.kind === 'shop').map(p => p.key));
    const r = this.SIM.mktLoad(data.rows, (id: string) => !!this.SF.ITEMS[id], this.cfg); let dropped = r.dropped, stores = 0;
    for (const k of Object.keys(r.shops)) { if (!known.has(k)) { dropped++; continue; } const s = r.shops[k]; s.g = 0; this.shops.set(k, s); }
    this.resetStores();
    const S = data.stores && typeof data.stores === 'object' ? data.stores : {};
    for (const t of Object.keys(S)) for (const k of Object.keys(S[t] || {})) {
      const v = S[t][k]; if (!this.stores[t] || !Object.hasOwn(this.stores[t], k) || !fin(v) || v < 0) { dropped++; continue; }
      this.stores[t][k] = Math.min(MARKET.maxStore, v); stores++;
    }
    return { shops: this.shops.size, dropped, stores };
  }
}

/* the living system: one row per realm (key 'market'); the pulse keeps the shelves and the stores moving with nobody online */
export function marketSystem(market: () => Market | null, posts: () => Post[], note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'market', version: MARKET.version,
    restore(saved, away) {
      const m = market(); if (!m) return;
      if (!saved) { m.shops.clear(); m.resetStores(); m.demand = {}; return; }
      if (saved.version !== MARKET.version) throw new Error('market row: unknown version ' + saved.version);
      note('market restored', Object.assign(m.unpack(saved.data, posts()), { awayS: Math.round(away) }));
    },
    pulse() { const m = market(); if (m) m.pulse(posts()); },
    snapshot: () => { const m = market(); return m ? m.pack(posts()) : { rows: [], stores: {}, demand: {} }; } };
}
