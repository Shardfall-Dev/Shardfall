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
   MP-04-01c, blows and raids (src/npcfight.js, src/npcdeath.js, src/ambush.js; docs/server/MERCHANT.md): Tobin and Hale have health
   (NPC_FIGHT, the offline fighting profiles) and can be struck by creatures and characters. Struck, Tobin hurries on and cries for
   help (every 6 s at most); struck by a raider while badly hurt (SIM.cargoDrop), he abandons the cart: the cargo lies on the road
   as real items, and once the raiders are gone (nothing hostile within 14 m of it) he walks back for what is left within
   AMB_CFG.recover metres of the road. Hale goes for whatever attacks either of them within AMB_CFG.escortR of the cart (a creature,
   or a character the law makes a target) and swings his glaive on his own swing timer. At 0 health one dies: a body with what he
   wore and carried (Tobin's cargo and purse), and he is back ten minutes later (SIM.npcdReady: Tobin at Mynoc's market with an
   empty cart, Hale beside him), as offline. Tobin waits up to AMB_CFG.escortWait for a dead Hale before setting out.
   MP-04-01d, his stall (docs/server/MERCHANT.md "His stall"): while he is at a market (phase 'selling') and alive he keeps a shop
   counter as offline (townlife.js lifeTalk: SHOPS.trader while selling): `stall` is his post (kind 'shop', role 'trader', key
   'trader|<name>'), whose town is the market he is at, so the living market keeps his own shelf (restocked from that town's stores,
   src/market.js mktTownOf) and owner decision D-03 his purse; the world opens it at his nid (world.ts stallAt). On the road, dead or
   gone he trades with nobody. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { SimApi } from '../../../shared/game-rules-adapter';
import type { WorldSystem } from './living';
import { newFolk, type Folk, type FolkData, type Spot } from './townsfolk';
import type { Post } from './economy';

export interface TraderData {
  id: string; name: string; role: string; prof: string; town: string; route: string[];
  markets: Record<string, Spot>; beside: Record<string, Spot>; roads: Record<string, Spot[]>; shop: string[];
  escort: { id: string; name: string; role: string } | null;
  raid?: { camp: string; spot: Spot; path: Spot[] } | null;   // MP-04-01c: Brigand's Rest, the ambush point and the way down to it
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
/* stage 5: Hale far behind in sight runs to catch up (he is no longer set down beside Tobin where he can be seen) */
const TRAILER_BOOST = 1.6;
export type MerchantPhase = 'selling' | 'travel';
export interface Cargo { id: string; qty: number }
export interface MerchantState { phase: MerchantPhase; town: string; dest: string | null; d: number; until: number; legs: number; gold: number; cargo: Cargo[];
  lost: { id: string; d: number } | null; waitFrom: number | null }   // MP-04-01c: the cargo he abandoned (a pile on the road, d along it), waiting for Hale
/* MP-04-01c: the offline fighting profiles (src/npcfight.js NPC_FIGHT) of the merchant and his guard; skills are UO values (0-100) */
export interface FightProfile { str: number; dex: number; int: number; hp: number; weapon: string | null; shield?: string | null; skills: Record<string, number>; wear: string[] }
export const NPC_FIGHT: Record<'trader' | 'guard', FightProfile> = {
  trader: { str: 50, dex: 50, int: 40, hp: 1, weapon: 'dagger', skills: { fencing: 35, tactics: 30, wrestling: 30 }, wear: ['shirt', 'trousers', 'boots'] },
  guard: { str: 85, dex: 70, int: 40, hp: 1.6, weapon: 'glaive', skills: { swordsmanship: 90, tactics: 90, anatomy: 70, parrying: 60, wrestling: 60 }, wear: ['chain_coif', 'chain_tunic', 'chain_leggings', 'boots'] } };
/* one of the two as a combatant: health, death (the world clock second he died, null alive), his foe (Hale) and swing timer */
export interface Fighter { f: Folk; prof: 'trader' | 'guard' | 'adventurer'; style?: string; hp: number; max: number; dead: number | null; lastHit: number; foe: number; helpAt: number; sw: { t: number; ready: boolean };
  ch?: any }   // MP-04-04e: an adventurer's own body (skills, stats, worn kit), kept between blows so it learns and wears
/* who struck: a creature (raider: one of the raid on him; raiders: how many of the raid are on him) or a character */
export interface Blow { nid: number; name: string; creature: boolean; raider: boolean; raiders: number; id?: string }
export const FIGHT = {
  cry: 6,               // seconds between two cries for help (npcFlee e.helpAt)
  regen: 1 / 240,       // a share of his health a second out of a fight (recovery.js, about four minutes from nothing)
  fight: 6,             // seconds after a blow he counts as in a fight
  shock: 1.5,           // AMB_CFG.shock: frozen as raiders burst from cover
  danger: 14,           // ambTraderDetour: nothing hostile this close to his goods before he goes back for them
  backPace: .6,         // walking back for his goods (SF.WALK × .6)
  pick: 1.3,            // close enough to load the goods again
  chase: 1,             // Hale runs at his foe at SF.WALK (guardFightTick allyStep)
};
const CRIES = { creature: ['Help! Guards!', 'Guards! Guards!', 'Get it off me!'], person: ['Help! Murder!', 'Guards! Guards!', 'Stop! Help!'] };
const DROP_LINES = ['Take it! Take the goods!', 'Take the cart, just let me go!', 'It is yours, all of it!'];
const BACK_LINES = ['Still here, thank the gods.', 'Not all lost, then.', 'Back on the cart with you.'];
import { roundNav, roundStep, freeLine, type RoundCtx, type RoundNav } from './walkround';
export interface MerchantHost {
  now(): number; hour(): number; hourSeconds(): number;
  world(realmId: string): COL.World;
  round?(realmId: string): RoundCtx;   // 2026-12-17 (stage 5): Hale walks round what is in his way (walkround.ts)
  nextNid(): number; place(f: Folk): void;
  told(f: Folk, say?: string): void;
  danger(realmId: string, x: number, y: number, r: number): unknown;
  hears(realmId: string, x: number, y: number, r: number): boolean;
  deliver?(town: string, cargo: Cargo[]): number;    // MP-04-01: onto the town's shelves (Market.deliver); how many were taken
  prices(): Record<string, number>;
  validItem(id: string): boolean;
  /* MP-04-01c: blows, deaths and the abandoned cargo (world.ts); all optional, so a merchant without them never fights */
  maxHp?(prof: 'trader' | 'guard'): number;
  unplace?(f: Folk): void;
  seen?(realmId: string, x: number, y: number): boolean;
  died?(fr: Fighter, by: Blow | null, cargo: Cargo[], gold: number): void;
  dropCargo?(realmId: string, x: number, y: number, cargo: Cargo[]): string | null;
  pileAt?(realmId: string, id: string): { x: number; y: number; n: number } | null;
  takeBack?(realmId: string, id: string): Cargo[];
  escortFoe?(realmId: string, tobin: Folk, hale: Folk, r: number): number;
  foeAt?(realmId: string, nid: number): { x: number; y: number } | null;
  escortSwing?(fr: Fighter, nid: number, dd: number): void;
  reach?(prof: 'trader' | 'guard'): number;
  departed?(): void;
  raiding?(): boolean;
  hostileNear?(realmId: string, x: number, y: number, r: number): boolean;
  npcd?(): { back: number; unseen: number };
  cried?(x: number, y: number): void;   // MP-04-04d: Tobin cried for help (the adventurers within AMB_CFG.help come)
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
  const rd = t.raid; if (rd !== undefined && rd !== null && (typeof rd.camp !== 'string' || !spot(rd.spot) || !Array.isArray(rd.path) || rd.path.length < 2 || !rd.path.every(spot))) throw new Error('townsfolk.json: bad trader raid');
  return { id: t.id, name: t.name, role: t.role || 'trader', prof: 'trader', town: t.route[0], route: t.route, markets: t.markets, beside: t.beside, roads: t.roads, shop: t.shop, escort: t.escort || null, raid: rd || null };
}

/* MP-04-01d: his stall's post key (the counters' 'role|name', as economy.json's posts) */
export const stallKey = (t: { role: string; name: string }) => (t.role || 'trader') + '|' + t.name;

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
  private haleNav: RoundNav | null = null;   // stage 5: his walk round something in his way (never saved)
  readonly st: MerchantState;
  private roads = new Map<string, Road>();
  private hurry = false;
  private shockUntil = 0;
  readonly fighters = new Map<number, Fighter>();   // MP-04-01c: Tobin and Hale by nid
  readonly stall: Post;   // MP-04-01d: his shop counter while he sells (its town: the market he is at)
  stats = { departures: 0, arrivals: 0, delivered: 0, offered: 0, hurried: 0, blows: 0, drops: 0, recovered: 0, deaths: 0, returns: 0, haleSwings: 0 };
  constructor(readonly realmId: string, readonly data: TraderData, private SIM: SimApi, private host: MerchantHost, private walk: number, private rng: () => number) {
    for (const [k, r] of Object.entries(data.roads)) this.roads.set(k, new Road(r));
    const home = data.markets[data.town];
    this.tobin = newFolk(host.nextNid(), realmId, { id: data.id, name: data.name, role: data.role, prof: 'trader', town: data.town, home, blocks: [] } as FolkData);
    this.hale = data.escort ? newFolk(host.nextNid(), realmId, { id: data.escort.id, name: data.escort.name, role: data.escort.role || 'guard', prof: 'guard', town: data.town, home: data.beside[data.town], blocks: [] } as FolkData) : null;
    this.st = { phase: 'selling', town: data.town, dest: null, d: 0, until: 0, legs: 0, gold: TRADER.gold, cargo: [], lost: null, waitFrom: null };
    const m0 = data.markets[data.town]; this.stall = { key: stallKey(data), role: data.role, kind: 'shop', name: data.name, x: m0[0], y: m0[1], town: data.town };
    for (const [f, prof] of [[this.tobin, 'trader'], [this.hale, 'guard']] as [Folk | null, 'trader' | 'guard'][]) if (f) {
      const max = Math.max(1, Math.round(host.maxHp ? host.maxHp(prof) : 1));
      this.fighters.set(f.nid, { f, prof, hp: max, max, dead: null, lastHit: -1e9, foe: 0, helpAt: -1e9, sw: { t: -1e9, ready: true } });
    }
    this.settle();
  }
  /* which way his cart is going on the road, in radians (aftermath.ts) */
  get heading() { const r = this.road(); if (!r) return 0; const p = r.at(this.st.d); return Math.atan2(p.dy, p.dx); }
  /* ---------- MP-04-01c: blows ---------- */
  get fights() { return !!this.host.maxHp; }
  fighterOf(f: Folk | null) { return f ? this.fighters.get(f.nid) || null : null; }
  /* one of them alive and in the world, by nid (a creature's quarry, a character's target) */
  combatant(nid: number): Fighter | null { if (!this.fights) return null; const fr = this.fighters.get(nid); return fr && fr.dead === null ? fr : null; }
  get tobinUp() { const fr = this.fighterOf(this.tobin); return !!fr && fr.dead === null; }
  get haleUp() { const fr = this.fighterOf(this.hale); return !!fr && fr.dead === null; }
  /* a blow landed (damageNpc): Tobin hurries and cries; struck by a raider badly hurt, he drops the cart (ambMerchantHit); Hale takes
     the striker as his foe when the law lets him (the host decides by escortFoe each second); at 0 he dies. Returns true: killed. */
  hurt(fr: Fighter, dmg: number, by: Blow | null): boolean {
    if (fr.dead !== null || !(dmg >= 0)) return false;
    const now = this.host.now(), f = fr.f; fr.lastHit = now; this.stats.blows++;
    if (fr.prof === 'trader' && by && by.raider && this.st.cargo.length && fr.hp - dmg > 0 && this.SIM.cargoDrop((fr.hp - dmg) / Math.max(1, fr.max), this.cargoValue(), by.raiders)) this.dropCargo();
    fr.hp -= dmg;
    if (fr.hp <= 0) { fr.hp = 0; this.die(fr, by); return true; }
    if (fr.prof === 'trader') { if (this.st.phase === 'travel') this.hurry = true; if (by && now - fr.helpAt > FIGHT.cry) { fr.helpAt = now; const l = by.creature ? CRIES.creature : CRIES.person; this.host.told(f, l[Math.floor(this.rng() * l.length)]); if (this.host.cried) this.host.cried(f.s.x, f.s.y); } }   // MP-04-04d: adventurers close enough hear it (ambCallHelp)
    return false;
  }
  /* AMB_CFG.shock: raiders burst from cover and he stands frozen a moment */
  shock() { this.shockUntil = this.host.now() + FIGHT.shock; }
  private dropCargo() {
    const s = this.st, t = this.tobin; if (!this.host.dropCargo) return;
    const id = this.host.dropCargo(this.realmId, t.s.x, t.s.y, s.cargo); if (!id) return;
    s.lost = s.phase === 'travel' ? { id, d: s.d } : null; s.cargo = []; this.stats.drops++;
    this.host.told(t, DROP_LINES[Math.floor(this.rng() * DROP_LINES.length)]);
  }
  /* npcDies: a body with what he wore and carried (Tobin: the cargo and his purse); out of the world until he comes back */
  private die(fr: Fighter, by: Blow | null) {
    const now = this.host.now(); fr.dead = now; fr.foe = 0; this.stats.deaths++;
    const tob = fr.prof === 'trader', cargo = tob ? this.st.cargo : [], gold = tob ? Math.floor(this.st.gold) : 0;
    if (tob) { this.st.cargo = []; this.st.gold = 0; this.st.lost = null; this.hurry = false; }
    if (this.host.died) this.host.died(fr, by, cargo, gold);
    fr.f.speed = 0; if (this.host.unplace) this.host.unplace(fr.f);
  }
  /* npcdReturn: back where nobody watches it happen if that can be helped (SIM.npcdReady); Tobin at the first market of his route
     with an empty cart, as offline (npcdeath.js: the merchant starts again at Mynoc), Hale beside him */
  private returns() {
    const now = this.host.now(), cfg = this.host.npcd ? this.host.npcd() : { back: 600, unseen: 120 };
    for (const fr of this.fighters.values()) {
      if (fr.dead === null) continue; const waited = now - fr.dead; if (waited < cfg.back) continue;
      const tob = fr.prof === 'trader';
      if (tob) { const m = this.data.markets[this.data.town]; if (waited < cfg.back + cfg.unseen && this.host.seen && this.host.seen(this.realmId, m[0], m[1])) continue;
        Object.assign(this.st, { phase: 'selling', town: this.data.town, dest: null, d: 0, until: 0, cargo: [], gold: TRADER.gold, lost: null, waitFrom: null }); this.hurry = false; }
      else { const h = this.haleSpot(); if (waited < cfg.back + cfg.unseen && this.host.seen && this.host.seen(this.realmId, h.x, h.y)) continue; }
      fr.dead = null; fr.hp = fr.max; fr.foe = 0; fr.lastHit = -1e9; this.stats.returns++;
      fr.f.cell = -1; this.settle(); if (!tob && this.tobinUp === false) { const h = this.haleSpot(); this.moveTo(fr.f, h.x, h.y, 0, 0, 0); }
      this.host.place(fr.f);
    }
  }
  /* MP-04-01d: why he will not trade now (null: his stall is open). Offline lifeTalk: on the road he names the market to find him at */
  stallShut(): string | null {
    if (this.fights && !this.tobinUp) return 'There is no one at that counter.';
    if (this.st.phase !== 'selling') return 'On the road to ' + townName(this.st.dest || this.next(this.st.town)) + '. Find me at the market there.';
    return null;
  }
  get bodies(): Folk[] { return this.hale ? [this.tobin, this.hale] : [this.tobin]; }
  next(town: string) { const r = this.data.route; return r[(Math.max(0, r.indexOf(town)) + 1) % r.length]; }
  road(): Road | null { return this.st.dest ? this.roads.get(this.st.town + '>' + this.st.dest) || null : null; }
  speed() { return this.walk * TRADER.pace * MV.MOVE_SCALE; }
  cargoValue(c: Cargo[] = this.st.cargo) { const P = this.host.prices(); return c.reduce((a, it) => a + (P[it.id] || 0) * it.qty, 0); }

  /* every tick: along the road; Hale after him */
  step(dt: number) {
    const s = this.st, t = this.tobin; t.changed = false; if (this.hale) this.hale.changed = false;
    const up = !this.fights || this.tobinUp;
    if (s.phase === 'travel' && up && this.host.now() >= this.shockUntil) {
      const r = this.road(); if (!r) { this.arrive(); return; }
      if (this.goingBack()) {   // MP-04-01c (ambTraderDetour): back along the road for his goods
        const v = this.walk * FIGHT.backPace * MV.MOVE_SCALE; s.d = Math.max(s.lost!.d, s.d - v * dt);
        const p = r.at(s.d); this.moveTo(t, p.x, p.y, -p.dx, -p.dy, v);
      } else {
        const v = this.speed() * (this.hurry ? TRADER.hurry : 1); s.d = Math.min(r.len, s.d + v * dt);
        const p = r.at(s.d); this.moveTo(t, p.x, p.y, p.dx, p.dy, v);
        if (s.d >= r.len) this.arrive();
      }
    } else if (t.speed) { t.speed = 0; t.changed = true; }
    this.escort(dt);
  }
  /* once a second: set out when the selling hour is up and it is day; on the road, danger in sight; at the market, what he is doing */
  think() {
    const s = this.st, h = this.host.hour(), now = this.host.now(), t = this.tobin;
    if (this.fights) { this.returns(); this.regen(now); this.pickFoe(); if (!this.tobinUp) return; this.recover(); }
    if (s.phase === 'selling') {
      if (now > s.until && h >= TRADER.leave[0] && h < TRADER.leave[1] && !this.waitHale(now)) { this.depart(); return; }
      this.doing(t, 'trade', h >= 19 || h < 6 ? 'sleep' : h >= 12 && h < 13 ? 'eat' : 'trade');
      if (this.hale) this.doing(this.hale, 'escort', h >= 19 || h < 6 ? 'sleep' : 'watch');
      return;
    }
    const th = !!this.host.danger(this.realmId, t.s.x, t.s.y, TRADER.fearR) || (this.fights && now - this.fighterOf(t)!.lastHit < FIGHT.fight);   // struck, he keeps hurrying
    if (th && !this.hurry) this.stats.hurried++;
    this.hurry = th;
  }
  /* ambWaitEscort: with Hale dead he waits for him at most AMB_CFG.escortWait before the road */
  private waitHale(now: number) {
    const s = this.st; if (!this.hale || this.haleUp || !this.fights) { s.waitFrom = null; return false; }
    if (s.waitFrom === null) s.waitFrom = now;
    if (now - s.waitFrom > this.SIM.AMB_CFG.escortWait) { s.waitFrom = null; return false; }
    return true;
  }
  /* out of a fight, health comes back slowly */
  private regen(now: number) { for (const fr of this.fighters.values()) if (fr.dead === null && fr.hp < fr.max && now - fr.lastHit > FIGHT.fight) fr.hp = Math.min(fr.max, fr.hp + fr.max * FIGHT.regen); }
  /* Hale's foe (guardFightTick / npcCallGuards): whatever attacks either of them within his reach of the cart, if the law lets him */
  private pickFoe() {
    const hf = this.fighterOf(this.hale); if (!hf || hf.dead !== null || !this.host.escortFoe) return;
    if (hf.foe && this.host.foeAt && this.host.foeAt(this.realmId, hf.foe)) { const p = this.host.foeAt(this.realmId, hf.foe)!, o = this.tobinUp ? this.tobin.s : this.hale!.s; if (Math.hypot(p.x - o.x, p.y - o.y) < this.SIM.AMB_CFG.escortR + 12) return; }
    hf.foe = this.host.escortFoe(this.realmId, this.tobin, this.hale!, this.SIM.AMB_CFG.escortR);
  }
  /* ambTraderDetour: once nobody hostile is near his abandoned goods, he goes back for them along the road (within recover m) */
  private goingBack() { const L = this.st.lost; return !!L && this.st.phase === 'travel' && this.st.d > L.d + .01 && !this.hurry; }
  private recover() {
    const s = this.st, L = s.lost; if (!L) return;
    if (s.phase !== 'travel' || !this.host.pileAt) { s.lost = null; return; }
    const p = this.host.pileAt(this.realmId, L.id);
    if (!p || !p.n || s.d - L.d > this.SIM.AMB_CFG.recover) { s.lost = null; return; }
    if ((this.host.raiding && this.host.raiding()) || (this.host.hostileNear && this.host.hostileNear(this.realmId, p.x, p.y, FIGHT.danger))) { s.d = Math.max(s.d, L.d + .02); return; }   // not while they are about
    if (s.d - L.d > FIGHT.pick && Math.hypot(this.tobin.s.x - p.x, this.tobin.s.y - p.y) > FIGHT.pick) return;
    const got = this.host.takeBack ? this.host.takeBack(this.realmId, L.id) : [];
    s.lost = null; if (!got.length) return;
    for (const c of got) { const o = s.cargo.find(x => x.id === c.id); if (o) o.qty += c.qty; else s.cargo.push({ id: c.id, qty: c.qty }); }
    this.stats.recovered += got.length; this.host.told(this.tobin, BACK_LINES[Math.floor(this.rng() * BACK_LINES.length)]);
  }
  depart() {
    const s = this.st, to = this.next(s.town);
    if (!this.roads.has(s.town + '>' + to)) return;
    if (!s.cargo.length) s.cargo = this.SIM.traderCargo(this.data.shop.filter(id => this.host.validItem(id)), this.host.prices(), this.rng, TRADER.value).slice(0, TRADER.maxCargo).map(c => ({ id: c.id, qty: c.qty }));
    s.phase = 'travel'; s.dest = to; s.d = 0; s.lost = null; this.hurry = false; this.stats.departures++;
    this.doing(this.tobin, 'travel', 'walk', 'On to ' + townName(to) + '!');
    if (this.hale) this.doing(this.hale, 'escort', 'walk');
    if (this.host.departed) this.host.departed();   // MP-04-01c: Brigand's Rest may send a raid (ambOnDepart)
  }
  /* traderUnload: the cargo onto the town's shelves; a quarter of its worth into his purse; an hour at the market */
  arrive() {
    const s = this.st, to = s.dest || this.next(s.town), c = s.cargo, v = this.cargoValue(c);
    s.phase = 'selling'; s.town = to; s.dest = null; s.d = 0; s.legs++; s.lost = null; this.hurry = false; this.stats.arrivals++;
    s.until = this.host.now() + this.host.hourSeconds() * TRADER.sellHours;
    if (c.length) { this.stats.offered += c.reduce((a, it) => a + it.qty, 0); this.stats.delivered += this.host.deliver ? this.host.deliver(to, c) : 0; s.gold = Math.min(TRADER.goldCap, s.gold + Math.floor(v * TRADER.cut)); }
    s.cargo = [];
    const m = this.data.markets[to]; this.moveTo(this.tobin, m[0], m[1], 0, 0, 0); this.tobin.d.town = to; if (this.hale) this.hale.d.town = to; this.atStall();
    this.doing(this.tobin, 'trade', 'trade', this.host.hears(this.realmId, m[0], m[1], TRADER.hear) ? 'Fresh goods from the road!' : undefined);
    if (this.hale) this.doing(this.hale, 'escort', 'watch');
  }
  /* where he should be now, at once: at his stand, or along the road (a fresh realm, a restore) */
  settle() {
    const s = this.st, r = this.road();
    if (s.phase === 'travel' && r) { const p = r.at(s.d); this.moveTo(this.tobin, p.x, p.y, p.dx, p.dy, 0); this.tobin.act = 'travel'; this.tobin.doing = 'walk'; }
    else { const m = this.data.markets[s.town]; this.moveTo(this.tobin, m[0], m[1], 0, 0, 0); this.tobin.act = this.tobin.doing = 'trade'; }
    this.tobin.d.town = s.town; this.tobin.sent = this.tobin.act + '|' + this.tobin.doing; this.atStall();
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
  /* 2026-12-17 (AI audit stage 5): Hale walks back to his place, round what is in his way (walkround.ts), instead of being set down on
     the road once wedged; set down there only from far off (TRADER.escortJump: a restore, Tobin moved on) and only while nobody sees
     where he stands (as an adventurer: nobody watches him vanish); seen, he runs up instead */
  private escort(dt: number) {
    const e = this.hale; if (!e) return;
    const hf = this.fighterOf(e); if (hf && hf.dead !== null) return;
    if (hf && hf.foe && this.fight(hf, dt)) return;   // MP-04-01c: at his foe
    const g = this.haleSpot(), l0 = Math.hypot(g.x - e.s.x, g.y - e.s.y), seen = (x: number, y: number) => !!(this.host.seen && this.host.seen(this.realmId, x, y));
    if (l0 > TRADER.escortJump && !seen(e.s.x, e.s.y)) { this.haleNav = null; this.moveTo(e, g.x, g.y, g.x - e.s.x, g.y - e.s.y, 0); return; }
    if (l0 < .05) { if (e.speed) { e.speed = 0; e.changed = true; } this.haleNav = null; return; }
    const w = this.host.world(this.realmId), R = this.host.round ? this.host.round(this.realmId) : null;
    let tx = g.x, ty = g.y;
    if (R && (l0 > 2.5 || this.haleNav)) { const N = this.haleNav || (this.haleNav = roundNav()); [tx, ty] = roundStep(N, e.s.x, e.s.y, g.x, g.y, R.now, R.B, R.route, freeLine((x, y) => COL.canStand(w, x, y))); if (!N.route && l0 < 2.5) this.haleNav = null; }
    const dx = tx - e.s.x, dy = ty - e.s.y, l = Math.hypot(dx, dy); if (l < .01) return;
    const v = this.walk * TRADER.escortPace * MV.MOVE_SCALE * (l0 > TRADER.escortJump ? TRAILER_BOOST : 1), sp = Math.min(l, v * dt), x0 = e.s.x, y0 = e.s.y;
    let moved = COL.moveBy(w, e.s, dx / l * sp, dy / l * sp);
    if (moved < sp * .3) moved += COL.moveBy(w, e.s, -dy / l * sp * .5, dx / l * sp * .5);   // slide along it; a window that gains nothing sends him round
    const sp0 = e.speed; e.speed = moved / dt;
    if (e.s.x !== x0 || e.s.y !== y0) { e.s.sect = MV.facing(e.s.sect, dx, dy) ?? e.s.sect; e.changed = true; this.host.place(e); } else if (sp0 !== e.speed) e.changed = true;
  }
  /* guardFightTick: straight at his foe (sliding round what is in the way), and a swing once in reach (the world keeps his timer) */
  private fight(hf: Fighter, dt: number): boolean {
    const e = hf.f, p = this.host.foeAt ? this.host.foeAt(this.realmId, hf.foe) : null; if (!p) { hf.foe = 0; return false; }
    const dx = p.x - e.s.x, dy = p.y - e.s.y, l = Math.hypot(dx, dy), reach = this.host.reach ? this.host.reach('guard') : 1.5;
    if (l <= reach * .9) { if (e.speed) { e.speed = 0; e.changed = true; } e.s.sect = MV.facing(e.s.sect, dx, dy) ?? e.s.sect; if (this.host.escortSwing) { this.stats.haleSwings++; this.host.escortSwing(hf, hf.foe, l); } return true; }
    const v = this.walk * FIGHT.chase * MV.MOVE_SCALE, sp = Math.min(l - reach * .8, v * dt);
    if (sp <= 0) return true;
    const x0 = e.s.x, y0 = e.s.y; COL.moveBy(this.host.world(this.realmId), e.s, dx / l * sp, dy / l * sp);
    e.speed = Math.hypot(e.s.x - x0, e.s.y - y0) / dt; e.s.sect = MV.facing(e.s.sect, dx, dy) ?? e.s.sect; e.changed = true; this.host.place(e);
    return true;
  }
  /* MP-04-01d: his stall is where he sells, in the town he is at */
  private atStall() { const m = this.data.markets[this.st.town]; this.stall.town = this.st.town; this.stall.x = m[0]; this.stall.y = m[1]; }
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
  pack() {
    const s = this.st, now = this.host.now(), fr = (f: Folk | null) => { const x = this.fighterOf(f); return x ? { hp: Math.round(x.hp * 10) / 10, dead: x.dead === null ? null : Math.round(now - x.dead) } : null; };
    return { phase: s.phase, town: s.town, dest: s.dest, d: Math.round(s.d * 100) / 100, until: s.until, legs: s.legs, gold: s.gold, cargo: s.cargo.map(c => ({ id: c.id, qty: c.qty })),
      lost: s.lost ? { id: s.lost.id, d: s.lost.d } : null, tobin: fr(this.tobin), hale: fr(this.hale) };   // MP-04-01c (additive: a row without them reads as both alive and whole)
  }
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
    Object.assign(s, { phase: data.phase, town: data.town, dest: data.phase === 'travel' ? data.dest : null, d: data.phase === 'travel' ? data.d : 0, until: data.until, legs: data.legs, gold: Math.min(TRADER.goldCap, data.gold), cargo,
      lost: data.phase === 'travel' && data.lost && typeof data.lost.id === 'string' && fin(data.lost.d) && data.lost.d >= 0 ? { id: data.lost.id, d: data.lost.d } : null, waitFrom: null });
    /* MP-04-01c: health and deaths; a death is on the world clock (seconds ago, the time away counts as waited) */
    const now = this.host.now();
    for (const [f, row] of [[this.tobin, data.tobin], [this.hale, data.hale]] as [Folk | null, any][]) {
      const x = this.fighterOf(f); if (!x) continue; x.foe = 0; x.lastHit = -1e9;
      x.hp = row && fin(row.hp) && row.hp > 0 ? Math.min(x.max, row.hp) : x.max;
      x.dead = row && fin(row.dead) && row.dead >= 0 ? now - row.dead - Math.max(0, fin(away) ? away : 0) : null;
      if (x.dead !== null) { x.hp = 0; if (this.host.unplace) this.host.unplace(x.f); }
    }
    if (this.fights && !this.tobinUp) { s.cargo = []; s.lost = null; }
    let arrived = false;
    if (s.phase === 'travel' && (!this.fights || this.tobinUp)) { const r = this.road()!; s.d = Math.min(r.len, s.d + this.speed() * Math.max(0, fin(away) ? away : 0)); if (s.d >= r.len) { this.arrive(); arrived = true; } }
    this.settle();
    return { phase: s.phase, town: s.town, dest: s.dest, d: Math.round(s.d), cargo: s.cargo.length, dropped, arrived };
  }
  /* a fresh realm: at the first market with an empty cart */
  reset() {
    Object.assign(this.st, { phase: 'selling', town: this.data.town, dest: null, d: 0, until: 0, legs: 0, gold: TRADER.gold, cargo: [], lost: null, waitFrom: null }); this.hurry = false;
    for (const x of this.fighters.values()) { if (x.dead !== null) { x.dead = null; x.f.cell = -1; } x.hp = x.max; x.foe = 0; }
    this.settle(); for (const x of this.fighters.values()) if (x.f.cell < 0) this.host.place(x.f);
  }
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
