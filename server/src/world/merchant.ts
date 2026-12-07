/* The travelling merchant online — Living World step 7, MP-04-01b (docs/server/MERCHANT.md).
   The offline game's Tobin (src/townlife.js traderThink, traderUnload) and Hale, his caravan guard (src/ambush.js escortThink), in
   every realm:
     · at a market he sells for an hour of game time (SIM.scheduleAt's clock: asleep at night, a meal at noon), then, once that hour
       is up and it is day (6:00 to 17:00 of the game clock), sets out along the cart road to the next town of his route with a cart
       loaded for the leg (SIM.traderCargo: up to six of his goods worth about 160 gold); goods still on the cart from a leg that did
       not end go out again, as offline;
     · the road is the game's own (server/data/townsfolk.json trader.roads, exported by tools/export-world.py with the game's search
       and checked standable sample by sample with every door shut), so the server needs no search for a 640 m walk. He walks it at
       the game's merchant pace (SF.WALK × .6), a third faster (× 1.35) while a creature that would fight a citizen is in sight within
       14 m (traderThink lifeDanger(e, 14), the townsfolk's danger test);
     · arriving, his cargo goes onto the shelves of the town's shops that sell those goods (the living market, Market.deliver: up to
       twice a shelf's target, SIM.mktDeliver), the rest is sold off to the world; his purse takes a quarter of the cargo's list value
       (at most 400), and he says "Fresh goods from the road!" to anyone in earshot;
     · Hale walks a step behind him on the road and stands beside him at the market (straight towards that point, through the
       realm's collision, as a townsperson walks; far away he is simply there).
   One speed, always: where Tobin is follows from how far along the road he has come, with or without anyone watching, so a trip takes
   as long with nobody online and the cargo reaches the market when it would. Saved (rule 7 of docs/server/LIVING_WORLD.md) as the
   living system 'merchant': phase, town, destination, distance along the road, when the selling hour ends, trips, purse and cargo.
   A restart catches up the time away on the road (arriving if it was long enough); a selling hour is on the world clock already.
   Not yet: raids on his cargo by Brigand's Rest (src/ambush.js), striking him or Hale, and trading with him at his stall. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { SimApi } from '../../../shared/game-rules-adapter';
import type { WorldSystem } from './living';
import { newFolk, type Folk, type FolkData, type Spot } from './townsfolk';

export interface TraderData {
  id: string; name: string; role: string; prof: string; town: string; route: string[];
  markets: Record<string, Spot>; beside: Record<string, Spot>; roads: Record<string, Spot[]>; shop: string[];
  escort: { id: string; name: string; role: string } | null;
}
export const TRADER = {
  version: 1,
  pace: .6,             // traderThink lifeGo: SF.WALK × .6
  hurry: 1.35,          // townlife.js lifeTick: navStep(e, dt × 1.35) while L.hurry
  fearR: 14,            // lifeDanger(e, 14)
  leave: [6, 17],       // he sets out only between these hours
  sellHours: 1,         // at a market at least this many game hours
  value: 160,           // SIM.traderCargo's value
  goldCap: 400, cut: .25, gold: 120,   // traderUnload: a quarter of the cargo's value, at most 400; he starts with 120
  behind: 1.8,          // Hale's distance behind him on the road
  escortPace: .85,      // Hale catching up (ambush.js escortThink: SF.WALK × .85)
  escortJump: 12,       // further than this from where he should be: Hale is simply there
  hear: 16,             // a line overhead only with someone in earshot (the townsfolk's FOLK.hearChat)
  maxCargo: 6,
};
export type MerchantPhase = 'selling' | 'travel';
export interface Cargo { id: string; qty: number }
export interface MerchantState { phase: MerchantPhase; town: string; dest: string | null; d: number; until: number; legs: number; gold: number; cargo: Cargo[] }
export interface MerchantHost {
  now(): number; hour(): number; hourSeconds(): number;
  world(realmId: string): COL.World;
  nextNid(): number; place(f: Folk): void;
  told(f: Folk, say?: string): void;
  danger(realmId: string, x: number, y: number, r: number): unknown;
  hears(realmId: string, x: number, y: number, r: number): boolean;
  deliver?(town: string, cargo: Cargo[]): number;    // MP-04-01: onto the town's shelves (Market.deliver); how many were taken
  prices(): Record<string, number>;
  validItem(id: string): boolean;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const TOWN_NAME: Record<string, string> = { mynoc: 'Mynoc', vespar: 'Vespar' };
const townName = (t: string) => TOWN_NAME[t] || t.charAt(0).toUpperCase() + t.slice(1);

/* the exported trader: the file is ours, but a hand edit or a bad export must stop the boot, not walk him into the sea */
export function checkTrader(t: any): TraderData | null {
  if (t === undefined || t === null) return null;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), spot = (p: unknown) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (!t || typeof t.id !== 'string' || typeof t.name !== 'string' || !Array.isArray(t.route) || t.route.length < 2 || !t.route.every((x: unknown) => typeof x === 'string')) throw new Error('townsfolk.json: bad trader');
  for (let i = 0; i < t.route.length; i++) {
    const a = t.route[i], b = t.route[(i + 1) % t.route.length], r = t.roads && t.roads[a + '>' + b];
    if (!spot(t.markets && t.markets[a]) || !spot(t.beside && t.beside[a])) throw new Error('townsfolk.json: the trader has no stand at ' + a);
    if (!Array.isArray(r) || r.length < 2 || !r.every(spot)) throw new Error('townsfolk.json: the trader has no road ' + a + '>' + b);
    if (Math.hypot(r[0][0] - t.markets[a][0], r[0][1] - t.markets[a][1]) > .01 || Math.hypot(r[r.length - 1][0] - t.markets[b][0], r[r.length - 1][1] - t.markets[b][1]) > .01) throw new Error('townsfolk.json: the trader\'s road ' + a + '>' + b + ' does not join the markets');
  }
  if (!Array.isArray(t.shop) || !t.shop.every((x: unknown) => typeof x === 'string')) throw new Error('townsfolk.json: bad trader goods');
  if (t.escort !== null && t.escort !== undefined && (typeof t.escort.id !== 'string' || typeof t.escort.name !== 'string')) throw new Error('townsfolk.json: bad trader escort');
  return { id: t.id, name: t.name, role: t.role || 'trader', prof: 'trader', town: t.route[0], route: t.route, markets: t.markets, beside: t.beside, roads: t.roads, shop: t.shop, escort: t.escort || null };
}

/* a road with its running length, for "the point d metres along" */
class Road {
  readonly cum: number[] = [0]; readonly len: number;
  constructor(readonly pts: Spot[]) { for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.cum[this.cum.length - 1]; }
  at(d: number): { x: number; y: number; dx: number; dy: number } {
    const p = this.pts; d = Math.max(0, Math.min(this.len, d));
    let i = 1; while (i < p.length - 1 && this.cum[i] < d) i++;
    const l = this.cum[i] - this.cum[i - 1] || 1, k = (d - this.cum[i - 1]) / l;
    return { x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, y: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, dx: p[i][0] - p[i - 1][0], dy: p[i][1] - p[i - 1][1] };
  }
}

export class Merchant {
  readonly tobin: Folk; readonly hale: Folk | null;
  readonly st: MerchantState;
  private roads = new Map<string, Road>();
  private hurry = false;
  stats = { departures: 0, arrivals: 0, delivered: 0, offered: 0, hurried: 0 };
  constructor(readonly realmId: string, readonly data: TraderData, private SIM: SimApi, private host: MerchantHost, private walk: number, private rng: () => number) {
    for (const [k, r] of Object.entries(data.roads)) this.roads.set(k, new Road(r));
    const home = data.markets[data.town];
    this.tobin = newFolk(host.nextNid(), realmId, { id: data.id, name: data.name, role: data.role, prof: 'trader', town: data.town, home, blocks: [] } as FolkData);
    this.hale = data.escort ? newFolk(host.nextNid(), realmId, { id: data.escort.id, name: data.escort.name, role: data.escort.role || 'guard', prof: 'guard', town: data.town, home: data.beside[data.town], blocks: [] } as FolkData) : null;
    this.st = { phase: 'selling', town: data.town, dest: null, d: 0, until: 0, legs: 0, gold: TRADER.gold, cargo: [] };
    this.settle();
  }
  get bodies(): Folk[] { return this.hale ? [this.tobin, this.hale] : [this.tobin]; }
  next(town: string) { const r = this.data.route; return r[(Math.max(0, r.indexOf(town)) + 1) % r.length]; }
  road(): Road | null { return this.st.dest ? this.roads.get(this.st.town + '>' + this.st.dest) || null : null; }
  speed() { return this.walk * TRADER.pace * MV.MOVE_SCALE; }
  cargoValue(c: Cargo[] = this.st.cargo) { const P = this.host.prices(); return c.reduce((a, it) => a + (P[it.id] || 0) * it.qty, 0); }

  /* every tick: along the road; Hale after him */
  step(dt: number) {
    const s = this.st, t = this.tobin; t.changed = false; if (this.hale) this.hale.changed = false;
    if (s.phase === 'travel') {
      const r = this.road(); if (!r) { this.arrive(); return; }
      const v = this.speed() * (this.hurry ? TRADER.hurry : 1); s.d = Math.min(r.len, s.d + v * dt);
      const p = r.at(s.d); this.moveTo(t, p.x, p.y, p.dx, p.dy, v);
      if (s.d >= r.len) this.arrive();
    }
    this.escort(dt);
  }
  /* once a second: set out when the selling hour is up and it is day; on the road, danger in sight; at the market, what he is doing */
  think() {
    const s = this.st, h = this.host.hour(), now = this.host.now(), t = this.tobin;
    if (s.phase === 'selling') {
      if (now > s.until && h >= TRADER.leave[0] && h < TRADER.leave[1]) { this.depart(); return; }
      this.doing(t, 'trade', h >= 19 || h < 6 ? 'sleep' : h >= 12 && h < 13 ? 'eat' : 'trade');
      if (this.hale) this.doing(this.hale, 'escort', h >= 19 || h < 6 ? 'sleep' : 'watch');
      return;
    }
    const th = !!this.host.danger(this.realmId, t.s.x, t.s.y, TRADER.fearR);
    if (th && !this.hurry) this.stats.hurried++;
    this.hurry = th;
  }
  depart() {
    const s = this.st, to = this.next(s.town);
    if (!this.roads.has(s.town + '>' + to)) return;
    if (!s.cargo.length) s.cargo = this.SIM.traderCargo(this.data.shop.filter(id => this.host.validItem(id)), this.host.prices(), this.rng, TRADER.value).slice(0, TRADER.maxCargo).map(c => ({ id: c.id, qty: c.qty }));
    s.phase = 'travel'; s.dest = to; s.d = 0; this.hurry = false; this.stats.departures++;
    this.doing(this.tobin, 'travel', 'walk', 'On to ' + townName(to) + '!');
    if (this.hale) this.doing(this.hale, 'escort', 'walk');
  }
  /* traderUnload: the cargo onto the town's shelves; a quarter of its worth into his purse; an hour at the market */
  arrive() {
    const s = this.st, to = s.dest || this.next(s.town), c = s.cargo, v = this.cargoValue(c);
    s.phase = 'selling'; s.town = to; s.dest = null; s.d = 0; s.legs++; this.hurry = false; this.stats.arrivals++;
    s.until = this.host.now() + this.host.hourSeconds() * TRADER.sellHours;
    if (c.length) { this.stats.offered += c.reduce((a, it) => a + it.qty, 0); this.stats.delivered += this.host.deliver ? this.host.deliver(to, c) : 0; s.gold = Math.min(TRADER.goldCap, s.gold + Math.floor(v * TRADER.cut)); }
    s.cargo = [];
    const m = this.data.markets[to]; this.moveTo(this.tobin, m[0], m[1], 0, 0, 0); this.tobin.d.town = to; if (this.hale) this.hale.d.town = to;
    this.doing(this.tobin, 'trade', 'trade', this.host.hears(this.realmId, m[0], m[1], TRADER.hear) ? 'Fresh goods from the road!' : undefined);
    if (this.hale) this.doing(this.hale, 'escort', 'watch');
  }
  /* where he should be now, at once: at his stand, or along the road (a fresh realm, a restore) */
  settle() {
    const s = this.st, r = this.road();
    if (s.phase === 'travel' && r) { const p = r.at(s.d); this.moveTo(this.tobin, p.x, p.y, p.dx, p.dy, 0); this.tobin.act = 'travel'; this.tobin.doing = 'walk'; }
    else { const m = this.data.markets[s.town]; this.moveTo(this.tobin, m[0], m[1], 0, 0, 0); this.tobin.act = this.tobin.doing = 'trade'; }
    this.tobin.d.town = s.town; this.tobin.sent = this.tobin.act + '|' + this.tobin.doing;
    if (this.hale) { const h = this.haleSpot(); this.moveTo(this.hale, h.x, h.y, 0, 0, 0); this.hale.d.town = s.town; this.hale.act = 'escort'; this.hale.doing = s.phase === 'travel' ? 'walk' : 'watch'; this.hale.sent = this.hale.act + '|' + this.hale.doing; }
  }
  /* Hale's place: a step behind on the road (at the start, between his stand and the road), beside the stand at a market */
  private haleSpot(): { x: number; y: number } {
    const s = this.st, r = this.road();
    if (s.phase === 'travel' && r) {
      if (s.d >= TRADER.behind) { const p = r.at(s.d - TRADER.behind); return { x: p.x, y: p.y }; }
      const b = this.data.beside[s.town], a = r.pts[0], k = s.d / TRADER.behind; return { x: b[0] + (a[0] - b[0]) * k, y: b[1] + (a[1] - b[1]) * k };
    }
    const b = this.data.beside[s.town]; return { x: b[0], y: b[1] };
  }
  private escort(dt: number) {
    const e = this.hale; if (!e) return;
    const g = this.haleSpot(), dx = g.x - e.s.x, dy = g.y - e.s.y, l = Math.hypot(dx, dy);
    if (l > TRADER.escortJump) { this.moveTo(e, g.x, g.y, dx, dy, 0); return; }
    if (l < .05) { if (e.speed) { e.speed = 0; e.changed = true; } return; }
    const v = this.walk * TRADER.escortPace * MV.MOVE_SCALE, sp = Math.min(l, v * dt), x0 = e.s.x, y0 = e.s.y;
    const moved = COL.moveBy(this.host.world(this.realmId), e.s, dx / l * sp, dy / l * sp);
    if (moved < sp * .3 && l > 2.5) { this.moveTo(e, g.x, g.y, dx, dy, v); return; }   // wedged and falling behind: on the road again (the road is clear ground)
    const sp0 = e.speed; e.speed = moved / dt;
    if (e.s.x !== x0 || e.s.y !== y0) { e.s.sect = MV.facing(e.s.sect, dx, dy) ?? e.s.sect; e.changed = true; this.host.place(e); } else if (sp0 !== e.speed) e.changed = true;
  }
  private moveTo(f: Folk, x: number, y: number, dx: number, dy: number, v: number) {
    const moved = f.s.x !== x || f.s.y !== y; f.s.x = x; f.s.y = y;
    if (dx || dy) f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect;
    if (moved || f.speed !== v) { f.speed = v; f.changed = true; }
    if (moved) this.host.place(f);
  }
  private doing(f: Folk, act: string, doing: string, say?: string) {
    const k = act + '|' + doing; f.act = act; f.doing = doing;
    if (k !== f.sent || say) { f.sent = k; this.host.told(f, say); }
  }

  /* the save: plain JSON, the cargo as { id, qty } */
  pack() { const s = this.st; return { phase: s.phase, town: s.town, dest: s.dest, d: Math.round(s.d * 100) / 100, until: s.until, legs: s.legs, gold: s.gold, cargo: s.cargo.map(c => ({ id: c.id, qty: c.qty })) }; }
  /* back from the save, then the time away caught up on the road (a selling hour is world time already) */
  unpack(data: any, away: number) {
    if (!data || typeof data !== 'object') throw new Error('merchant row: no state');
    const R = this.data.route, s = this.st;
    if (data.phase !== 'selling' && data.phase !== 'travel') throw new Error('merchant row: bad phase');
    if (!R.includes(data.town)) throw new Error('merchant row: unknown town ' + data.town);
    if (data.phase === 'travel' && (data.dest !== this.next(data.town) || !this.roads.has(data.town + '>' + data.dest))) throw new Error('merchant row: no road to ' + data.dest);
    if (!fin(data.d) || data.d < 0 || !fin(data.until) || !Number.isSafeInteger(data.legs) || data.legs < 0 || !fin(data.gold) || data.gold < 0 || !Array.isArray(data.cargo)) throw new Error('merchant row: bad numbers');
    const cargo: Cargo[] = []; let dropped = 0;
    for (const c of data.cargo) { if (c && typeof c.id === 'string' && this.host.validItem(c.id) && Number.isSafeInteger(c.qty) && c.qty > 0 && c.qty <= 1000 && cargo.length < TRADER.maxCargo) cargo.push({ id: c.id, qty: c.qty }); else dropped++; }
    Object.assign(s, { phase: data.phase, town: data.town, dest: data.phase === 'travel' ? data.dest : null, d: data.phase === 'travel' ? data.d : 0, until: data.until, legs: data.legs, gold: Math.min(TRADER.goldCap, data.gold), cargo });
    let arrived = false;
    if (s.phase === 'travel') { const r = this.road()!; s.d = Math.min(r.len, s.d + this.speed() * Math.max(0, fin(away) ? away : 0)); if (s.d >= r.len) { this.arrive(); arrived = true; } }
    this.settle();
    return { phase: s.phase, town: s.town, dest: s.dest, d: Math.round(s.d), cargo: s.cargo.length, dropped, arrived };
  }
  /* a fresh realm: at the first market with an empty cart */
  reset() { Object.assign(this.st, { phase: 'selling', town: this.data.town, dest: null, d: 0, until: 0, legs: 0, gold: TRADER.gold, cargo: [] }); this.hurry = false; this.settle(); }
}

/* the living system: one row per realm (key 'merchant') */
export function merchantSystem(merchant: () => Merchant | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'merchant', version: TRADER.version,
    restore(saved, away) {
      const m = merchant(); if (!m) return;
      if (!saved) { m.reset(); return; }
      if (saved.version !== TRADER.version) throw new Error('merchant row: unknown version ' + saved.version);
      note('merchant restored', Object.assign(m.unpack(saved.data, away), { awayS: Math.round(away) }));
    },
    snapshot: () => { const m = merchant(); return m ? m.pack() : null; } };
}
