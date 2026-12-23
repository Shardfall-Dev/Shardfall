/* MP-04-04d — the wandering adventurers online (Living World step 6, part 4; docs/server/ADVENTURERS.md).
   The offline game's simulated players (src/adventurers.js, the pure rules in src/world.js SIM.ADV_CFG, ADV_STYLES, ADV_ROSTER,
   advChoose, advTarget, advSpell) in every realm, with the build's own fighting rules:
     · six named adventurers (Aldric, Brenna, Corvin, Dara, Elsbeth, Fenwick) live in Vespar, Mynoc and Moonglen, each standing at
       its home by the market (server/data/townsfolk.json `adventurers`, src/online.js onAdventurersSource);
     · the strategic layer is the game's own (SIM.advChoose about once a second): rest in town, hunt, fight, flee when badly hurt or
       outmatched (courage decides how early), go home when low on bandages, arrows or reagents, when night falls (the cautious) or
       when a hunt finds nothing for ADV_CFG.searchFor seconds; targets by SIM.advTarget (threat, distance, vulnerability; never a
       fight it expects to lose unless the creature is on it already);
     · they walk the exported way from home to one of their hunting grounds (advPickGround's rule over the spawners, a search the
       export did once) and look around it; near a character every step goes through the realm's collision, far from everyone they
       go on waypoint to waypoint at the same pace;
     · blows are the build's: a swing is playerSwing at a creature (characterSwing at a character it may fight), on its own swing
       timer; a creature's blow at it is creatureBlow against its outfit (world.ts); an archer spends an arrow a shot; the mage and the
       healer cast by SIM.advSpell (mana, the book chance, the cast time, a set of reagents a cast, the circle's resist against the
       creature); First Aid on itself with SF.firstAidCheck / firstAidResolve, a healing draught below ADV_CFG.potionAt;
     · near a character the fight is stepped blow by blow; with nobody near it is settled at once by SIM.resolveEncounter (as the
       camps' trips and the raids), so a hunt nobody watches ends as it would have;
     · they answer Tobin's cry for help (src/ambush.js ambCallHelp): one within AMB_CFG.help of him when he cries goes to him and
       takes on whatever is on him. Those of Mynoc and Vespar sometimes go out to watch the cart road by the ambush point while he is
       on it (the road watch, an online addition: offline an adventurer hears him only when a hunt happens to take it near the road);
     · the law treats them as people (innocent): striking one is a crime, killing one a murder count; they fight back in self-defence
       while the law gives them the right. At 0 health one dies: a body with what it wore and its purse, and it is back in its town
       ten minutes later (SIM.NPCD_CFG, as Tobin and Hale; offline the ghost walks to a healer and goes back for its body).
   Saved (rule 7 of docs/server/LIVING_WORLD.md) as the living system 'adventurers': where each is, what it is doing, its health,
   mana and supplies, a death on the world clock.
   MP-04-04e part 1: they loot their own kills (off the ground: journal sink 'scavenge'), sell the loot to their town's keepers out of
   D-03's purses (onto the living market's shelves), buy their supplies off the shelves (the price into the purses), bank, and carry
   it all on their body.
   MP-04-04e part 2: each keeps its own body (Fighter.ch: skills, stats, worn kit) so it learns and wears as offline; repairs in town
   (the price to its town's smith); its ghost walks to a healer, rises and goes back for its body (or buys lost kit again); Mynoc's and
   Vespar's move between the two towns along the exported road (townsfolk.json advTowns). Not yet: the outlaws of the Ashfen camp,
   dungeon expeditions, boats to Moonglen. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { SimApi } from '../../../shared/game-rules-adapter';
import type { WorldSystem } from './living';
import type { Fighter, Blow } from './merchant';
import { newFolk, type Folk, type FolkData, type Spot } from './townsfolk';
import { Expeditions, type ExpData, type ExpMember } from './expeditions';
import { roundStep, freeLine, type RoundNav, type RoundCtx } from './walkround';   // 2026-12-17 (AI audit stage 6)

export interface GroundData { x: number; y: number; key: string; type: string | null; diff: number; road?: boolean; path: Spot[] }
export interface AdvData { id: string; name: string; style: string; town: string; courage: number; body: string; cloth: string; home: Spot; grounds: GroundData[]; crim: 'murderer' | 'thief' | null }

/* the exported adventurers: a hand edit or a bad export must stop the boot */
export function checkAdventurers(list: any, styles?: Record<string, unknown>): AdvData[] {
  if (list === undefined || list === null) return [];
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), spot = (p: unknown) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (!Array.isArray(list)) throw new Error('townsfolk.json: bad adventurers');
  const ids = new Set<string>();
  for (const a of list) {
    if (!a || typeof a.id !== 'string' || ids.has(a.id) || typeof a.name !== 'string' || typeof a.style !== 'string' || typeof a.town !== 'string' || !num(a.courage) || a.courage < 0 || a.courage > 1 || !spot(a.home)) throw new Error('townsfolk.json: bad adventurer ' + (a && a.id));
    if (styles && !styles[a.style]) throw new Error('townsfolk.json: adventurer ' + a.id + ' has an unknown style ' + a.style);
    if (a.crim !== undefined && a.crim !== null && a.crim !== 'murderer' && a.crim !== 'thief') throw new Error('townsfolk.json: adventurer ' + a.id + ' has an unknown crime ' + a.crim);   // MP-04-04e part 3: the Ashfen outlaws
    ids.add(a.id);
    if (!Array.isArray(a.grounds) || !a.grounds.length) throw new Error('townsfolk.json: adventurer ' + a.id + ' has no hunting ground');
    for (const g of a.grounds) if (!g || !num(g.x) || !num(g.y) || typeof g.key !== 'string' || !Array.isArray(g.path) || g.path.length < 2 || !g.path.every(spot) || Math.hypot(g.path[0][0] - a.home[0], g.path[0][1] - a.home[1]) > .01) throw new Error('townsfolk.json: adventurer ' + a.id + ' has a bad ground ' + (g && g.key));
  }
  return list.map((a: any) => ({ id: a.id, name: a.name, style: a.style, town: a.town, courage: a.courage, body: a.body === 'female' ? 'female' : 'male', cloth: typeof a.cloth === 'string' ? a.cloth : '', home: a.home,
    grounds: a.grounds.map((g: any) => ({ x: g.x, y: g.y, key: g.key, type: typeof g.type === 'string' ? g.type : null, diff: num(g.diff) ? g.diff : 0, road: !!g.road, path: g.path })), crim: a.crim || null }));
}

/* MP-04-04e part 2: moving on to another town (src/online.js onAdvTownsSource, townsfolk.json advTowns): each town's hub (its first
   adventurer's home), up to three homes beside it for newcomers, each adventurer's way from its home to its town's hub, and the roads
   between the hubs ('a>b', a before b), searched once at export and string-pulled over standable ground */
export interface AdvTowns { hubs: Record<string, Spot>; guests: Record<string, Spot[]>; toHub: Record<string, Spot[]>; roads: Record<string, Spot[]> }
export function checkAdvTowns(t: any, list: AdvData[]): AdvTowns | null {
  if (t === undefined || t === null) return null;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), spot = (p: unknown): p is Spot => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  const way = (r: unknown) => Array.isArray(r) && r.length >= 2 && r.every(spot), near = (p: Spot, q: Spot) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .01;
  if (typeof t !== 'object' || !t.hubs || !t.guests || !t.toHub || !t.roads) throw new Error('townsfolk.json: bad advTowns');
  const law = list.filter(a => !a.crim), towns = new Set(law.map(a => a.town));   // MP-04-04e part 3: the outlaws never move on (advThink: !A.crim)
  for (const k of Object.keys(t.hubs)) if (!towns.has(k) || !spot(t.hubs[k])) throw new Error('townsfolk.json: advTowns bad hub ' + k);
  for (const k of towns) if (!t.hubs[k]) throw new Error('townsfolk.json: advTowns has no hub for ' + k);
  for (const k of Object.keys(t.guests)) if (!t.hubs[k] || !Array.isArray(t.guests[k]) || !t.guests[k].every(spot)) throw new Error('townsfolk.json: advTowns bad guest homes ' + k);
  for (const a of law) { const r = t.toHub[a.id]; if (!way(r) || !near(r[0], a.home) || !near(r[r.length - 1], t.hubs[a.town])) throw new Error('townsfolk.json: advTowns bad way to the hub for ' + a.id); }
  for (const k of Object.keys(t.roads)) { const [x, y] = k.split('>'), r = t.roads[k]; if (!t.hubs[x] || !t.hubs[y] || !(x < y) || !way(r) || !near(r[0], t.hubs[x]) || !near(r[r.length - 1], t.hubs[y])) throw new Error('townsfolk.json: advTowns bad road ' + k); }
  return { hubs: t.hubs, guests: t.guests, toHub: t.toHub, roads: t.roads };
}

export const ADVENT = {
  version: 1,
  pace: .6, run: .95,     // advGo: SF.WALK × .6 walking, × .95 running
  chase: .9,              // allyStep at a foe
  arrive: 1.2,            // a waypoint (or a point round the ground) is reached this close
  roam: 8,                // round its ground it looks at points this far from it
  roamDwell: 4,           // seconds at each such point
  watch: 300,             // seconds on the road watch, at most
  watchOdds: .6,          // a Mynoc or Vespar adventurer setting out while Tobin is on the road goes to watch it this often
  townMin: 20,            // seconds in town at least between two outings
  restRegen: .012, roadRegen: .1,   // advTick: a share of its health a second resting in town; a point a second on the road
  helpNear: 4,            // at the cry's point this close
  helpLinger: 20,         // seconds there with nothing to fight before going home
  stuckS: 3,              // no ground gained for this long walking straight: sidestep, then give the target up
  hear: 16,               // a line overhead only with someone in earshot
  sayGap: 8,
  power: 8,               // ecology.js ecoPower: an NPC combatant is its health × 8
  /* MP-04-04e: loot, market and bank (src/adventurers.js advLoot, advTown, advSell, advShop, advBank) */
  carry: 60,              // kg of loot it carries at most (advLoot)
  lootReach: 1.3,         // it loots its kill from this close (within 2 m, like you)
  lootWait: .6,           // seconds of rummaging before it takes the loot
  lootGiveUp: 25,         // seconds it tries to reach a kill before leaving it
  errand: 2.5,            // seconds between two errands in town (sell, shop, bank)
  bankAbove: 80, bankKeep: 60,   // advBank: a purse above 80 goes to the bank, 60 kept in hand
  keepBack: 20,           // advShop: 20 gold kept back when buying
  bank0: 150, gold0: 40,  // advMake: what a new adventurer has in the bank and in hand
  noShopFor: 120,         // seconds an errand it could not pay for is not tried again (SIM.advChoose skip.shop)
  packMax: 30,            // kinds of goods it keeps unsold in its pack; the oldest is left behind past this
  maxBank: 1e6,
  /* MP-04-04e part 2: wear and repairs (advRepair), the ghost's walk (advGhostTick, advResurrect, advReclaim), moving on (advThink) */
  repairAt: .95, repairRate: .4,   // advRepair: every piece under 95 % mended, at (missing share) × price × .4
  noRepairFor: 120,       // seconds a repair it could not pay for is not tried again (SIM.advChoose skip.repair)
  ghostPace: .7,          // advGhostTick: SF.WALK × .7 to a healer
  healerNear: 2.4,        // raised within this of the healer
  riseHp: .25, riseMana: .2,   // advResurrect: back at a quarter of its health, a fifth of its mana
  bodyNear: 2,            // it takes its things back within 2 m, like you
  bodyGiveUp: 150,        // seconds it tries to reach its body before leaving it to anyone (advReclaim)
  moveEvery: 3, moveOdds: .5,   // advThink: every third trip home, one time in two, it moves on to another town
  dryOutings: 2,          // two outings in a row without a kill: no game near this town, it moves on (advTravel 'no game near')
};
const BACK_LINES = ['Back to the hunt.', 'Time to earn my keep.', 'Off I go.'];
const FLEE_LINES = ['Fall back!', 'Too many of them!', 'I need to get out of here!'];
const HELP_LINES = ['I have it!', 'Hold on, friend!', 'Over here, beast!'];
const WON_LINES = ['Got it.', 'That is done.', 'Next!'];
const SELF_LINES = ['You will regret that!', 'Thief! Murderer!', 'Guards! Guards!'];
/* MP-04-04e part 3: the Ashfen outlaws (src/npcdeath.js, src/adventurers.js advThink / advProvoked) */
const PREY_LINES = ['Your purse or your life. Both, then.', 'Nobody will hear you out here.', 'Should have stayed in town.'];
const CRIM_BACK = ['You will regret that!', 'So that is how it is.'];
const KEEP = new Set(['bandage', 'draught', 'arrow']);   // ADV_KEEP: supplies it uses, never sold (reagents too)

export type AdvMode = 'town' | 'out' | 'hunt' | 'fight' | 'return' | 'flee' | 'help' | 'loot' | 'ghost' | 'reclaim' | 'travel' | 'exp';
export type Noto = 'innocent' | 'criminal' | 'murderer';
export interface Supplies { bandage: number; draught: number; arrow: number; reagent: number }
export interface Adv {
  d: AdvData; f: Folk; fr: Fighter; D: any;
  mode: AdvMode; was: AdvMode; modeAt: number; thinkAt: number;
  g: number; wi: number; walk: number;                   // the ground of this outing, the next waypoint of its way, distance banked for the unseen walk
  roam: { x: number; y: number } | null; roamUntil: number; gameAt: number;   // a point round the ground, how long it stays, the last time it had game
  help: { x: number; y: number } | null; helpAt: number; anchor: { x: number; y: number } | null;   // the cry it answers; where it left its way
  foeAt: number; mana: number; sup: Supplies; gold: number;
  tend: { kind: string; t1: number; slips: number } | null; prep: { id: string; t1: number; t: number; self: boolean } | null; castReady: number; potAt: number;
  prog: { t: number; d: number }; nav?: RoundNav; sayAt: number; townAt: number; safeAt: number;
  rec: { kills: number; deaths: number; trips: number; casts: number; bandages: number; helps: number; flees: number; loots: number; earned: number; sold: number; spent: number;
    gains: number; repairs: number; moves: number; rises: number; reclaimed: number };
  /* MP-04-04e: its pack of loot to sell (plain items, no server id), its bank, loose reagents (a set is one of each its spells need),
     the value looted since it last sold (SIM.advChoose value: 'pack full of loot'), its own kill to loot, errands in town */
  pack: any[]; bank: number; spare: Record<string, number>; haul: number;
  lootQ: { id: string; x: number; y: number; at: number } | null; lootBack: AdvMode; lootAt: number; busyAt: number; noShop: number;
  /* MP-04-04e part 2: the town it lives in now, its home and hunting grounds there (its own, or as a newcomer its town's hub's); a
     journey to another town (the way from its home to the hub, the road, the way to its new home); its body after a death and the
     healer its ghost walks to; outings in a row without a kill; the trip it last moved on at; a repair it could not pay for */
  town: string; home: Spot; G: GroundData[];
  trip: { to: string; home: Spot; path: Spot[]; wi: number } | null;
  body: string | null; bodyAt: number; healer: { x: number; y: number } | null; dry: number; outKills: number; movedTrip: number; noRepair: number; skillSum: number;
  /* MP-04-04e part 3: an outlaw's notoriety as last told, its next chance at prey (CRIM_CFG.crimeGap), the bodies it has robbed, whether
     its loot errand is a robbery; an expedition (expeditions.ts) or the way home from a dungeon */
  noto: Noto; nextCrime: number; robbed: string[]; rob: boolean; preyRatio: number;
  exp: ExpMember | null;
}
/* what the adventurers need of the world (world.ts) */
export interface FoeView { nid: number; x: number; y: number; hp: number; max: number; power: number; onMe: boolean; onFriend: boolean; hostile: boolean; live: boolean; creature: boolean }
/* MP-04-04e part 3: SIM.crimPrey's and SIM.crimBody's candidates */
export interface PreyView { nid: number; id: string; x: number; y: number; dist: number; ratio: number; guarded: boolean; hpF: number }
export interface BodyView { key: string; x: number; y: number; dist: number; items: number; lawful: boolean; guarded: boolean }
export interface AdvHost {
  now(): number; hour(): number;
  world(realmId: string): COL.World;
  round?(realmId: string): RoundCtx;   // 2026-12-17 (stage 6): a walk round what is in its way, in sight (walkround.ts)
  nextNid(): number; place(f: Folk): void; unplace(f: Folk): void;
  seen(realmId: string, x: number, y: number): boolean;
  hears(realmId: string, x: number, y: number, r: number): boolean;
  told(f: Folk, say?: string): void;
  maxHp(fr: Fighter): number;
  reach(fr: Fighter): { reach: number; ammo: boolean };
  foes(a: Adv, r: number): FoeView[];                       // creatures in sight it might fight (advFoes)
  foeAt(realmId: string, nid: number): { x: number; y: number } | null;   // its foe, a creature or a character it may fight
  rights(a: Adv, nid: number): boolean;                     // a character the law lets it fight (it was struck by it)
  swing(fr: Fighter, nid: number, dd: number): void;        // a blow at its foe on its own timer (escortSwing)
  spell(a: Adv, sp: any, nid: number, M: number, E: number): void;   // a damaging spell landed on its foe
  settle(a: Adv, nid: number): 'won' | 'lost' | 'fled' | 'stood' | null;   // a fight with nobody near (SIM.resolveEncounter)
  died(fr: Fighter, by: Blow | null, gold: number, items: { id: string; qty: number; cond?: number }[]): string;   // its body's remains id
  /* MP-04-04e: the living market (market.ts) and D-03's purses (purses.ts) of its town, and the ground (items.ts remains) */
  loot(a: Adv, remainsId: string, want: (it: any) => boolean, kg: number): any[] | null;   // its own kill's remains: what it takes (off the ground, journalled), null when gone
  heldKg?(a: Adv): number;                                  // what it holds as itself (npchold.ts): weight, never goods to sell
  sell(a: Adv, it: any): { n: number; gold: number } | null;   // to a keeper of its town, paid from the purse; null: no keeper will ever buy it
  prices(a: Adv, ids: string[]): Record<string, number>;     // mktTownPrices: the cheapest of its town's keepers with one on the shelf, else the list price
  purchase(a: Adv, id: string, qty: number, gold: number): { qty: number; cost: number } | null;   // mktAdvPurchase; null: no keeper in town deals in it
  /* MP-04-04e part 2 */
  repaid(a: Adv, gold: number): number;                     // a repair's price into its town's smith's purse (up to the cap); what went in
  healers(): { x: number; y: number }[];                    // where the healers who raise the dead stand
  bodyAt(id: string): { x: number; y: number } | null;      // its body, while it lies there
  reclaim(a: Adv, id: string): any[] | null;                // everything on its body, off the ground (journalled); null: gone
  make(id: string): any;                                    // a new piece of kit (SF.EQ.make)
  merchantOut(): boolean;                                   // Tobin is on his road
  /* MP-04-04e part 3: the outlaws and the law (world.ts; shared/law.js on the realm's law, the outlaw's id as its actor) */
  prey(a: Adv, r: number): PreyView[];                      // people a cutthroat might attack (crimPreyFor): characters, Tobin, the lawful adventurers
  bodies(a: Adv, r: number, want: (it: any) => boolean): BodyView[];   // people's bodies an outlaw might rob (crimBodyFor)
  robbing(a: Adv, id: string): void;                        // it takes from a person's body: inside its loot rights an innocent's is a crime (npcdLooted)
  noto(a: Adv): Noto;                                       // its notoriety (the realm's law)
  notoTold(a: Adv): void;                                   // it changed: tell those who see it
  lawState(a: Adv): { flag: number; counts: number[] };     // for the save, as a character's (seconds left, seconds since each count)
  lawAdopt(a: Adv, s: unknown): void;
  /* MP-04-04e part 3: dungeon expeditions (expeditions.ts) */
  power(a: Adv): number;                                    // advPower: its weapon skill, or Magery for a caster, the stronger
  preyIn(a: Adv, box: number[], cap: number, x: number, y: number): { nid: number; name: string; x: number; y: number } | null;   // expPrey
  rng: () => number;
  SF: any;
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const first = (n: string) => n.split(',')[0];
const near = (p: Spot, q: Spot) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .01;
const TOWN_N: Record<string, string> = { vespar: 'Vespar', mynoc: 'Mynoc', skara: 'Brackenwold', moonglen: 'Moonglen' };   // ADV_TOWN_N
const plain = (it: any) => { const o: any = {}; for (const k of Object.keys(it)) if (k !== 'sid') o[k] = it[k]; return o; };   // an item off the ground, without its ground id

export class Adventurers {
  readonly list: Adv[] = [];
  readonly byNid = new Map<number, Adv>();
  stats = { outings: 0, kills: 0, deaths: 0, returns: 0, flees: 0, casts: 0, fizzles: 0, bandages: 0, potions: 0, swings: 0, shots: 0, settled: 0, helps: 0, cries: 0, watches: 0, unstuck: 0,
    loots: 0, sold: 0, soldGold: 0, bought: 0, spent: 0, paidIn: 0, outside: 0, banked: 0, short: 0, leftBehind: 0,
    gains: 0, repairs: 0, repairGold: 0, repairIn: 0, moves: 0, rises: 0, ghostHops: 0, reclaimed: 0, lostBodies: 0, rekits: 0, rekitGold: 0,
    preys: 0, robberies: 0 };
  readonly X: Expeditions;   // MP-04-04e part 3: dungeon expeditions
  constructor(readonly realmId: string, data: AdvData[], readonly SIM: SimApi, readonly host: AdvHost, private walkSpeed: number, readonly rng: () => number, readonly towns: AdvTowns | null = null, exp: ExpData | null = null) {
    for (const d of data) {
      const D = (SIM.ADV_STYLES as any)[d.style]; if (!D) continue;
      const f = newFolk(host.nextNid(), realmId, { id: d.id, name: d.name, role: 'adventurer', prof: 'adventurer', town: d.town, home: d.home, blocks: [] } as FolkData);
      const fr: Fighter = { f, prof: 'adventurer', style: d.style, hp: 1, max: 1, dead: null, lastHit: -1e9, foe: 0, helpAt: -1e9, sw: { t: -1e9, ready: true } };
      fr.max = fr.hp = Math.max(1, Math.round(host.maxHp(fr)));
      const a: Adv = { d, f, fr, D, mode: 'town', was: 'town', modeAt: 0, thinkAt: 0, g: -1, wi: 0, walk: 0, roam: null, roamUntil: 0, gameAt: 0, help: null, helpAt: 0, anchor: null,
        foeAt: 0, mana: D.int, sup: this.stock(D), gold: ADVENT.gold0, tend: null, prep: null, castReady: 0, potAt: 0, prog: { t: 0, d: Infinity }, sayAt: 0, townAt: -1e9, safeAt: 0,
        rec: { kills: 0, deaths: 0, trips: 0, casts: 0, bandages: 0, helps: 0, flees: 0, loots: 0, earned: 0, sold: 0, spent: 0, gains: 0, repairs: 0, moves: 0, rises: 0, reclaimed: 0 },
        pack: [], bank: ADVENT.bank0, spare: {}, haul: 0, lootQ: null, lootBack: 'hunt', lootAt: 0, busyAt: 0, noShop: -1e9,
        town: d.town, home: d.home, G: d.grounds, trip: null, body: null, bodyAt: 0, healer: null, dry: 0, outKills: 0, movedTrip: -1, noRepair: -1e9, skillSum: 0,
        noto: 'innocent', nextCrime: 0, robbed: [], rob: false, preyRatio: 0, exp: null };
      a.skillSum = this.skillTenths(a);
      f.act = 'town'; f.doing = 'rest'; f.sent = 'town|rest';
      this.list.push(a); this.byNid.set(f.nid, a);
    }
    this.X = new Expeditions(this, exp);
  }
  byId(id: string) { return this.list.find(a => a.d.id === id) || null; }
  get cfg() { return this.SIM.ADV_CFG; }
  private get crimCfg() { return this.SIM.CRIM_CFG; }
  get bodies(): Folk[] { return this.list.map(a => a.f); }
  /* what an adventurer carries out of town (advMake's kit, topped up to ADV_CFG.stock as advShop buys) */
  private stock(D: any): Supplies {
    const S = this.cfg.stock, k = D.kit || {}, caster = D.style === 'mage' || D.style === 'healer';
    return { bandage: D.style === 'mage' ? 0 : Math.max(k.bandage || 0, S.bandage), draught: Math.max(k.draught || 0, S.draught), arrow: D.style === 'archer' ? Math.max(k.arrow || 0, S.arrow) : 0, reagent: caster ? Math.max(k.reagent || 0, S.reagent) : 0 };
  }
  combatant(nid: number): Fighter | null { const a = this.byNid.get(nid); return a && a.fr.dead === null ? a.fr : null; }
  of(nid: number) { return this.byNid.get(nid) || null; }
  caster(a: Adv) { return a.D.style === 'mage' || a.D.style === 'healer'; }
  /* its skills as it has learned them (skOf: the real value, tenths / 10) on its own body; its Intelligence (mana) likewise */
  skill(a: Adv, k: string) { const s = a.fr.ch && a.fr.ch.skills && a.fr.ch.skills[k]; return s ? s.v / 10 : (a.D.skills && a.D.skills[k]) || 0; }
  private int(a: Adv): number { return a.fr.ch && fin(a.fr.ch.int) ? a.fr.ch.int : a.D.int; }
  /* ---------- MP-04-04e part 2: learning (the shared skill engine with its own body as the character: advLearn, advCheck) ---------- */
  private learn(a: Adv, key: string, chance: number, ok: boolean, win?: number[]) { const ch = a.fr.ch; if (ch) this.host.SF.SK.use(ch, key, chance, ok, { rng: this.rng, now: this.host.now() }, win); }
  private check(a: Adv, key: string) { const ch = a.fr.ch; if (ch) this.host.SF.SK.check(ch, key, 0, 100, { rng: this.rng, now: this.host.now() }); }
  private skillTenths(a: Adv) { const sk = a.fr.ch && a.fr.ch.skills; let t = 0; if (sk) for (const k of Object.keys(sk)) t += sk[k].v || 0; return t; }
  /* what it learned since it last thought (its blows learn on its body in world.ts); its health follows its Strength (advLearn: e.max) */
  private learnt(a: Adv) {
    const t = this.skillTenths(a); if (t > a.skillSum) { a.rec.gains += t - a.skillSum; this.stats.gains += t - a.skillSum; } a.skillSum = t;
    const mx = Math.max(1, Math.round(this.host.maxHp(a.fr))); if (mx !== a.fr.max) { a.fr.max = mx; a.fr.hp = Math.min(mx, a.fr.hp); a.f.changed = true; }
  }
  private ground(a: Adv) { return a.g >= 0 ? a.G[a.g] || null : null; }
  say(a: Adv, lines: string[] | string, gap = ADVENT.sayGap) {
    const now = this.host.now(); if (now < a.sayAt || !this.host.hears(this.realmId, a.f.s.x, a.f.s.y, ADVENT.hear)) return;
    a.sayAt = now + gap; this.host.told(a.f, typeof lines === 'string' ? lines : lines[Math.floor(this.rng() * lines.length)]);
  }
  set(a: Adv, mode: AdvMode, doing: string) {
    if (a.mode !== mode) { a.was = a.mode; a.mode = mode; a.modeAt = this.host.now(); a.prog = { t: this.host.now(), d: Infinity }; }
    const k = mode + '|' + doing; a.f.act = mode; a.f.doing = doing; if (k !== a.f.sent) { a.f.sent = k; this.host.told(a.f); }
  }
  inTown(a: Adv) { return Math.hypot(a.f.s.x - a.home[0], a.f.s.y - a.home[1]) < 6; }
  private night() { const h = this.host.hour(); return h >= this.cfg.nightAt || h < this.cfg.dayStart; }
  seen(a: Adv) { return this.host.seen(this.realmId, a.f.s.x, a.f.s.y); }

  /* ---------- MP-04-01c: blows (world.ts calls hurt for a creature's or a character's blow) ---------- */
  hurt(fr: Fighter, dmg: number, by: Blow | null): boolean {
    const a = this.byNid.get(fr.f.nid); if (!a || fr.dead !== null || !(dmg >= 0)) return false;
    const now = this.host.now(); fr.lastHit = now;
    if (a.tend) a.tend.slips++;
    if (a.prep && dmg > 0) this.interrupt(a);   // advInterrupt: damage breaks the cast
    fr.hp -= dmg;
    if (fr.hp <= 0) { fr.hp = 0; this.die(a, by); return true; }
    if (by && (!fr.foe || !this.host.foeAt(this.realmId, fr.foe)) && a.mode !== 'flee' && this.host.foeAt(this.realmId, by.nid)) {   // one it can fight back (not a guard of the watch)
      if (by.creature || a.d.crim || this.host.rights(a, by.nid)) { fr.foe = by.nid; a.foeAt = now; if (!by.creature) this.say(a, a.d.crim ? CRIM_BACK : SELF_LINES, 4); this.set(a, 'fight', 'fight'); }   // advProvoked: an outlaw always fights back
    }
    return false;
  }
  /* advDies: a body with everything it wore and carried (world.ts folkDied), and its ghost stays in the world to walk to a healer */
  private die(a: Adv, by: Blow | null) {
    this.X.died(a);   // MP-04-04e part 3: on an expedition the other turns for home (expDied)
    const fr = a.fr; fr.dead = this.host.now(); fr.foe = 0; a.prep = null; a.tend = null; a.help = null; a.roam = null; a.trip = null; a.anchor = null; a.rob = false;
    a.rec.deaths++; this.stats.deaths++; a.lootQ = null;
    a.body = this.host.died(fr, by, a.gold, this.carried(a)) || null; a.gold = 0; a.sup = { bandage: 0, draught: 0, arrow: 0, reagent: 0 }; a.pack = []; a.spare = {}; a.haul = 0;
    a.f.speed = 0; a.healer = this.nearestHealer(a); this.set(a, 'ghost', 'walk');
  }
  private nearestHealer(a: Adv): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null, bd = Infinity;
    for (const h of this.host.healers()) { const d = Math.hypot(h.x - a.f.s.x, h.y - a.f.s.y); if (d < bd) { bd = d; best = h; } }
    return best;
  }
  /* advGhostTick: the ghost walks to the nearest healer and is raised beside it. After ADV_CFG.ghostWait one finds it (offline the ghost
     is put beside the healer): online only where nobody sees it happen */
  private ghostStep(a: Adv, dt: number, now: number): boolean {
    const h = a.healer || (a.healer = this.nearestHealer(a)), late = now - (a.fr.dead ?? now) > this.cfg.ghostWait;
    if (!h) { if (late) this.rise(a); return false; }
    if (!late || this.seen(a)) { const up = this.X.climb(a, dt, ADVENT.ghostPace); if (up !== null) { if (!this.X.levelOf(a.f.s.x, a.f.s.y)) a.healer = null; return up; } }   // MP-04-04e part 3: fallen in a dungeon, up its stairs first (advHealer: none down there)
    if (Math.hypot(h.x - a.f.s.x, h.y - a.f.s.y) <= ADVENT.healerNear) { this.rise(a); return false; }
    if (late && !this.seen(a)) {
      const w = this.host.world(this.realmId), p = COL.nearestStand(w, h.x + .9, h.y + .9, 3) || { x: h.x, y: h.y };
      if (!this.host.seen(this.realmId, p.x, p.y)) { a.f.s.x = p.x; a.f.s.y = p.y; a.f.changed = true; this.host.place(a.f); this.stats.ghostHops++; this.rise(a); return false; }
    }
    return this.straight(a, h.x, h.y, dt, ADVENT.ghostPace, ADVENT.healerNear * .8);
  }
  /* advResurrect: back at a quarter of its health and a fifth of its mana, then back for its body (or home to buy new kit) */
  private rise(a: Adv) {
    const fr = a.fr, now = this.host.now(); fr.dead = null; fr.hp = Math.max(1, Math.ceil(fr.max * ADVENT.riseHp)); a.mana = Math.ceil(this.int(a) * ADVENT.riseMana);
    fr.foe = 0; fr.lastHit = -1e9; a.healer = null; a.rec.rises++; this.stats.rises++; a.thinkAt = now + 1; a.busyAt = now; a.noShop = -1e9; a.noRepair = -1e9; a.f.changed = true;
    if (a.body && this.host.bodyAt(a.body)) { a.bodyAt = now; this.set(a, 'reclaim', 'walk'); } else this.lost(a);
  }
  /* its body is gone (looted bare, decayed) or out of its reach: home, to buy new kit from its bank (advRekit) */
  private lost(a: Adv) { if (a.body) this.stats.lostBodies++; a.body = null; this.homeFrom(a); }
  /* home from wherever it stands: back to the nearest point of its way and along it, or straight home without one */
  homeFrom(a: Adv) {
    if (this.X.levelOf(a.f.s.x, a.f.s.y)) { this.X.sendHome(a); return; }   // MP-04-04e part 3: in a dungeon: up its stairs and home along the way
    const g = this.ground(a); a.help = null; a.roam = null;
    if (g) { let bi = 0, bd = Infinity; g.path.forEach((p, i) => { const d = Math.hypot(p[0] - a.f.s.x, p[1] - a.f.s.y); if (d < bd) { bd = d; bi = i; } }); a.anchor = { x: g.path[bi][0], y: g.path[bi][1] }; a.wi = bi; this.set(a, 'return', 'walk'); }
    else { a.anchor = null; a.townAt = this.host.now(); this.set(a, 'town', 'walk'); }
  }
  /* advReclaim: to its body and everything off it, the kit back on; given up after ADVENT.bodyGiveUp (the body stays for anyone) */
  private reclaimStep(a: Adv, dt: number, now: number): boolean {
    const b = a.body ? this.host.bodyAt(a.body) : null; if (!b) { this.lost(a); return false; }
    if (Math.hypot(b.x - a.f.s.x, b.y - a.f.s.y) > ADVENT.bodyNear) {
      if (now - a.bodyAt > ADVENT.bodyGiveUp * (this.X.levelOf(b.x, b.y) ? 4 : 1)) { this.lost(a); return false; }   // a body in a dungeon is a longer walk
      const w = this.X.walkTo(a, b.x, b.y, dt, ADVENT.pace, ADVENT.bodyNear * .6); if (w !== null) return w;   // MP-04-04e part 3: down (or up) a dungeon's stairs to it
      return this.straight(a, b.x, b.y, dt, ADVENT.pace, ADVENT.bodyNear * .6);
    }
    const got = this.host.reclaim(a, a.body!); a.body = null;
    if (got) { const SF = this.host.SF, eq = a.fr.ch && a.fr.ch.equip; for (const it of got) { const sl = SF.ITEMS[it.id] && SF.ITEMS[it.id].slot; if (eq && sl && Object.hasOwn(eq, sl) && eq[sl] === null && !SF.ITEMS[it.id].stack) eq[sl] = plain(it); else this.stow(a, it, true); } }
    a.rec.reclaimed++; this.stats.reclaimed++; this.say(a, 'Got my gear back.', 4);
    this.homeFrom(a); return false;
  }
  /* Tobin cries for help (ambCallHelp): those close enough, out of town, not running and not badly hurt, come */
  cry(x: number, y: number) {
    this.stats.cries++; const r = this.SIM.AMB_CFG.help;
    for (const a of this.list) {
      if (a.fr.dead !== null || a.d.crim || a.exp || a.mode === 'town' || a.mode === 'flee' || a.fr.hp < a.fr.max * .6 || Math.hypot(a.f.s.x - x, a.f.s.y - y) > r) continue;
      if (!a.help) { a.rec.helps++; this.stats.helps++; if (!a.anchor) a.anchor = this.wayPoint(a); }
      a.help = { x, y }; a.helpAt = this.host.now();
      if (a.mode !== 'fight') this.set(a, 'help', 'walk');
    }
  }
  /* the waypoint of its way it left (to walk back to before going home) */
  private wayPoint(a: Adv): { x: number; y: number } | null {
    const g = this.ground(a); if (!g) return null; const i = Math.max(0, Math.min(g.path.length - 1, a.wi - 1)); return { x: g.path[i][0], y: g.path[i][1] };
  }

  /* ---------- every tick: walking, fighting, casting, bandages ---------- */
  step(dt: number) {
    const now = this.host.now();
    for (const a of this.list) {
      const f = a.f; f.changed = false; const sp = f.speed;
      if (a.fr.dead !== null) { if (a.mode === 'ghost' && !this.ghostStep(a, dt, now)) f.speed = 0; if (f.speed !== sp) f.changed = true; continue; }   // MP-04-04e: the ghost's walk
      this.vitals(a, dt, now);
      this.finishTend(a, now); this.finishCast(a, now);
      if (a.fr.dead !== null) continue;
      this.reflex(a, now);
      let moved = false;
      switch (a.mode) {
        case 'fight': moved = this.fightStep(a, dt); break;
        case 'out': moved = this.alongWay(a, dt, 1, ADVENT.pace); break;
        case 'return': moved = this.homeStep(a, dt, ADVENT.pace); break;
        case 'flee': moved = a.trip ? this.tripStep(a, dt, ADVENT.run) : this.homeStep(a, dt, ADVENT.run); break;
        case 'travel': moved = this.tripStep(a, dt, ADVENT.pace); break;
        case 'reclaim': moved = this.reclaimStep(a, dt, now); break;
        case 'exp': moved = this.X.step(a, dt, now); break;   // MP-04-04e part 3
        case 'hunt': moved = this.roamStep(a, dt, now); break;
        case 'help': moved = a.help ? this.straight(a, a.help.x, a.help.y, dt, ADVENT.run, ADVENT.helpNear) : false; break;
        case 'loot': moved = this.lootStep(a, dt, now); break;
        case 'town': moved = Math.hypot(f.s.x - a.home[0], f.s.y - a.home[1]) > .5 ? this.straight(a, a.home[0], a.home[1], dt, ADVENT.pace, .3) : false;break;
      }
      if (!moved) f.speed = 0;
      if (f.speed !== sp) f.changed = true;
    }
  }
  /* advTick: health back slowly (fast resting in town), mana by Meditation, out of a fight */
  private vitals(a: Adv, dt: number, now: number) {
    const fr = a.fr, fight = now - fr.lastHit < 6 || a.mode === 'fight', rest = a.mode === 'town' && !fight;
    if (!fight) fr.hp = Math.min(fr.max, fr.hp + (rest ? fr.max * ADVENT.restRegen : ADVENT.roadRegen) * dt);
    if (this.caster(a)) a.mana = Math.min(this.int(a), a.mana + this.host.SF.SK.manaRegen(this.int(a), this.skill(a, 'meditation'), 0, rest) * dt);
  }
  /* advReflex: a draught when low, a spell (heal or attack), a bandage */
  private reflex(a: Adv, now: number) {
    const C = this.cfg, fr = a.fr, hpF = fr.hp / fr.max, SF = this.host.SF; if (a.prep) return;
    if (hpF < C.potionAt && now > a.potAt && a.sup.draught > 0) { const P0 = SF.CONSUMABLES.draught; a.sup.draught--; a.potAt = now + P0.cd; fr.hp = Math.min(fr.max, fr.hp + P0.heal); this.stats.potions++; fr.f.changed = true; }
    if (this.caster(a) && now > a.castReady) { const sp = this.spellChoice(a); if (sp && this.cast(a, sp.id, sp.self)) return; }
    if (!a.tend && this.skill(a, 'healing') > 0 && hpF < C.bandageAt && a.sup.bandage > 0) {
      const c = SF.firstAidCheck({ ghost: false, poisoned: false, hp: fr.hp, max: fr.max, isPlayer: true }, { self: true, dist: 0, bandages: a.sup.bandage, busy: false });
      if (c.ok) { a.sup.bandage--; a.tend = { kind: c.kind, t1: now + c.time, slips: 0 }; }
    }
  }
  private finishTend(a: Adv, now: number) {
    const b = a.tend; if (!b || now < b.t1) return; a.tend = null; const fr = a.fr, SF = this.host.SF;
    if (b.kind !== 'heal' || fr.hp >= fr.max) return;   // the need changed: wasted
    const r = SF.firstAidResolve({ kind: 'heal', heal: this.skill(a, 'healing'), ana: this.skill(a, 'anatomy'), slips: b.slips, missing: fr.max - fr.hp }, this.rng);
    if (r.chance > 0) { this.learn(a, 'healing', r.chance, r.success); this.learn(a, 'anatomy', r.chance, r.success); }   // advTendTick: advLearn
    a.rec.bandages++; this.stats.bandages++; if (r.success) { fr.hp = Math.min(fr.max, fr.hp + r.amount); fr.f.changed = true; }
  }
  /* SIM.advSpell with what it has: its Magery, mana, health and a set of reagents for any spell */
  private spellChoice(a: Adv) {
    const MG = this.host.SF.MAGERY, M = this.skill(a, 'magery'), fr = a.fr, foe = a.mode === 'fight' && fr.foe ? this.host.foeAt(this.realmId, fr.foe) : null;
    return this.SIM.advSpell({ style: a.D.style, M, mana: a.mana, hpF: fr.hp / fr.max, poisoned: false, warded: true, foe: foe ? { dist: Math.hypot(foe.x - a.f.s.x, foe.y - a.f.s.y) } : null,
      has: () => a.sup.reagent > 0, chance: (id: string) => MG.bookChance(MG.SPELL[id], M) }, a.D.spells || [], (id: string) => MG.SPELL[id]);
  }
  private cast(a: Adv, id: string, self: boolean) {
    const sp = this.host.SF.MAGERY.SPELL[id], now = this.host.now(); if (!sp || a.mana < sp.mp || a.sup.reagent <= 0) return false;
    const t = self ? a.f.nid : a.fr.foe; if (!t) return false;
    a.sup.reagent--; a.mana -= sp.mp; a.prep = { id, t1: now + sp.prep, t, self }; a.rec.casts++; this.stats.casts++;
    if (sp.chant) this.say(a, sp.chant, 0);
    return true;
  }
  private interrupt(a: Adv) {
    const pr = a.prep; if (!pr) return; const MG = this.host.SF.MAGERY, sp = MG.SPELL[pr.id]; a.prep = null;
    a.sup.reagent++; a.mana = Math.min(this.int(a), a.mana + sp.mp - MG.interruptCost(sp.mp)); a.castReady = this.host.now() + MG.RECOVERY + .3;
  }
  private finishCast(a: Adv, now: number) {
    const pr = a.prep; if (!pr || now < pr.t1) return; a.prep = null; const MG = this.host.SF.MAGERY, sp = MG.SPELL[pr.id], M = this.skill(a, 'magery'), E = this.skill(a, 'evaluatingintelligence');
    a.castReady = now + MG.RECOVERY + .4;
    const ch = MG.bookChance(sp, M), ok = this.rng() < ch; this.learn(a, 'magery', ch, ok, this.host.SF.SK.magCircleWindow(sp.circle));   // advPrepTick: advLearn
    if (!ok) { this.stats.fizzles++; return; }
    if (sp.effect === 'heal') { const fr = a.fr; fr.hp = Math.min(fr.max, fr.hp + MG.rollBase(sp.id, M, this.rng)); fr.f.changed = true; return; }
    if (sp.effect !== 'direct' || pr.self) return;
    const p = this.host.foeAt(this.realmId, pr.t); if (!p || Math.hypot(p.x - a.f.s.x, p.y - a.f.s.y) > (sp.range || 9) + .5) return;
    this.host.spell(a, sp, pr.t, M, E); this.check(a, 'evaluatingintelligence');
  }

  /* ---------- movement ---------- */
  /* straight towards a point through the realm's collision (sliding round what is in the way); out of everyone's sight it is simply
     there at the same pace. True: it moved. Gives up after ADVENT.stuckS without gaining ground twice (prog). */
  straight(a: Adv, x: number, y: number, dt: number, pace: number, near: number): boolean {
    const f = a.f, dx = x - f.s.x, dy = y - f.s.y, l = Math.hypot(dx, dy); if (l <= near) return false;
    const v = this.walkSpeed * pace * MV.MOVE_SCALE, sp = Math.min(l - near * .5, v * dt); if (sp <= 0) return false;
    const x0 = f.s.x, y0 = f.s.y;
    if (!this.seen(a)) { f.s.x += dx / l * sp; f.s.y += dy / l * sp; a.nav = undefined; }
    else {
      /* 2026-12-17 (AI audit stage 6): in sight, round what is in its way on a tile path (walkround.ts: judged by ground gained over a
         second, sliced from the realm's small walk-round budget) rather than sliding along it until it gives its target up */
      const w = this.host.world(this.realmId), now = this.host.now(), R = this.host.round ? this.host.round(this.realmId) : null;
      let tx = x, ty = y;
      if (R) { const N = a.nav || (a.nav = { prog: null, route: false, path: null, wi: 0, search: null, planAt: 0, gx: x, gy: y });
        if (N.prog && now - N.prog.t > 3) { N.prog = null; N.route = false; N.path = null; N.search = null; }   // a walk begun afresh
        [tx, ty] = roundStep(N, f.s.x, f.s.y, x, y, now, R.B, R.route, freeLine((px, py) => COL.canStand(w, px, py))); }
      const ex = tx - f.s.x, ey = ty - f.s.y, el = Math.hypot(ex, ey) || 1, en = Math.min(sp, el);
      const mv = COL.moveBy(w, f.s, ex / el * en, ey / el * en), routing = !!(a.nav && a.nav.route && a.nav.path);
      if (l < a.prog.d - .2 || (routing && mv > en * .5)) a.prog = { t: now, d: l };   // on a route round, walking it is getting on
      else if (now - a.prog.t > ADVENT.stuckS) { this.stats.unstuck++; COL.moveBy(w, f.s, -ey / el * en, ex / el * en); a.prog = { t: now, d: l }; }
    }
    const m = Math.hypot(f.s.x - x0, f.s.y - y0); if (!m) return false;
    f.speed = m / dt; f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; f.changed = true; this.host.place(f); return true;
  }
  /* along its way: out (dir 1) to the ground, back (dir -1) home; the way is standable all along, so a straight walk to each waypoint */
  private alongWay(a: Adv, dt: number, dir: 1 | -1, pace: number): boolean {
    const g = this.ground(a); if (!g) return false; const P = g.path;
    if (dir > 0 && a.wi >= P.length) { a.gameAt = this.host.now(); a.roam = null; this.set(a, 'hunt', g.road ? 'watch' : 'walk'); return false; }
    if (dir < 0 && a.wi < 0) { this.arrived(a); return false; }
    const w = P[Math.max(0, Math.min(P.length - 1, a.wi))];
    if (Math.hypot(w[0] - a.f.s.x, w[1] - a.f.s.y) <= ADVENT.arrive) { a.wi += dir; return this.alongWay(a, dt, dir, pace); }
    const moved = this.straight(a, w[0], w[1], dt, pace, ADVENT.arrive * .6);
    if (!moved && this.host.now() - a.prog.t > ADVENT.stuckS * 3 && !this.seen(a)) { a.f.s.x = w[0]; a.f.s.y = w[1]; a.f.changed = true; this.host.place(a.f); this.stats.unstuck++; }   // wedged out of sight: on the way again
    return moved;
  }
  /* home: first back to the way it left (an anchor), then along the way backwards */
  private homeStep(a: Adv, dt: number, pace: number): boolean {
    if (a.anchor) {
      const k = a.anchor; if (Math.hypot(k.x - a.f.s.x, k.y - a.f.s.y) <= ADVENT.arrive) { a.anchor = null; return false; }
      const moved = this.straight(a, k.x, k.y, dt, pace, ADVENT.arrive * .6);
      if (!moved && !this.seen(a) && this.host.now() - a.prog.t > ADVENT.stuckS * 3) { a.f.s.x = k.x; a.f.s.y = k.y; a.anchor = null; a.f.changed = true; this.host.place(a.f); this.stats.unstuck++; }
      return moved;
    }
    if (!this.ground(a)) { this.arrived(a); return false; }
    if (a.wi > this.ground(a)!.path.length - 1) a.wi = this.ground(a)!.path.length - 1;
    return this.alongWay(a, dt, -1, pace);
  }
  arrived(a: Adv) {
    const now = this.host.now(); if (a.g >= 0 && a.outKills >= 0) a.dry = a.rec.kills > a.outKills ? 0 : a.dry + 1; a.outKills = -1;   // outings in a row without a kill (moveOn)
    a.g = -1; a.wi = 0; a.anchor = null; a.help = null; a.roam = null; a.townAt = now; a.rec.trips++; this.stats.returns++;
    a.busyAt = now; this.set(a, 'town', 'rest');   // MP-04-04e: it sells, restocks and banks at its town's market (errand)
  }
  /* round its ground: a point within ADVENT.roam, a few seconds there, the next */
  private roamStep(a: Adv, dt: number, now: number): boolean {
    const g = this.ground(a); if (!g) return false;
    if (g.road) { const moved = this.straight(a, g.x, g.y, dt, ADVENT.pace, .8); if (!moved) this.set(a, 'hunt', 'watch'); return moved; }   // the road watch: it stands by the road
    if (!a.roam || (now > a.roamUntil && Math.hypot(a.roam.x - a.f.s.x, a.roam.y - a.f.s.y) <= ADVENT.arrive)) {
      if (a.roam && now < a.roamUntil) return false;
      const w = this.host.world(this.realmId);
      for (let k = 0; k < 6; k++) { const ang = this.rng() * Math.PI * 2, r = 2 + this.rng() * (ADVENT.roam - 2), x = g.x + Math.cos(ang) * r, y = g.y + Math.sin(ang) * r; if (COL.canStand(w, x, y)) { a.roam = { x, y }; break; } }
      if (!a.roam) a.roam = { x: g.x, y: g.y };
      a.roamUntil = now + ADVENT.roamDwell + this.rng() * ADVENT.roamDwell; a.prog = { t: now, d: Infinity };
    }
    const moved = this.straight(a, a.roam.x, a.roam.y, dt, ADVENT.pace * .8, ADVENT.arrive * .6);
    if (!moved && now - a.prog.t > ADVENT.stuckS * 2) a.roam = { x: g.x, y: g.y };
    return moved;
  }
  /* advFight: at its foe; the mage keeps its distance and casts, the archer gives ground and shoots, the rest swing */
  private fightStep(a: Adv, dt: number): boolean {
    const fr = a.fr, now = this.host.now(), p = fr.foe ? this.host.foeAt(this.realmId, fr.foe) : null;
    if (!p) { fr.foe = 0; return false; }
    if (a.prep) return false;
    if (now - Math.max(fr.lastHit, a.foeAt, fr.sw.t) > 10) { fr.foe = 0; this.afterFight(a); return false; }   // ten seconds without a blow either way: out of reach
    const dd = Math.hypot(p.x - a.f.s.x, p.y - a.f.s.y), R = this.host.reach(fr);
    if (a.D.style === 'mage') {
      if (dd < 2.2) { if (dd <= R.reach * .9) { this.face(a, p); this.host.swing(fr, fr.foe, dd); return false; } return this.straight(a, a.f.s.x - (p.x - a.f.s.x), a.f.s.y - (p.y - a.f.s.y), dt, ADVENT.chase, 0); }
      if (dd > 8) return this.straight(a, p.x, p.y, dt, ADVENT.chase, 7);
      this.face(a, p); return false;
    }
    if (dd > R.reach * .9) return this.straight(a, p.x, p.y, dt, ADVENT.chase, R.reach * .8);
    this.face(a, p);
    if (R.ammo) { if (a.sup.arrow <= 0) { fr.foe = 0; this.afterFight(a); return false; } const t0 = fr.sw.t; this.host.swing(fr, fr.foe, dd); if (fr.sw.t !== t0) { a.sup.arrow--; this.stats.shots++; } return false; }
    const t0 = fr.sw.t; this.host.swing(fr, fr.foe, dd); if (fr.sw.t !== t0) this.stats.swings++;
    return false;
  }
  private face(a: Adv, p: { x: number; y: number }) { const s = MV.facing(a.f.s.sect, p.x - a.f.s.x, p.y - a.f.s.y) ?? a.f.s.sect; if (s !== a.f.s.sect) { a.f.s.sect = s; a.f.changed = true; } }
  private afterFight(a: Adv) {
    const was = a.mode === 'loot' || a.was === 'loot' ? a.lootBack : a.was, b0: AdvMode = a.help ? 'help' : was === 'fight' || was === 'flee' || was === 'loot' ? 'hunt' : was, back: AdvMode = b0 === 'town' ? 'return' : b0;
    a.thinkAt = 0;
    if (a.lootQ) { a.lootBack = back; a.lootAt = 0; this.set(a, 'loot', 'walk'); return; }   // advLoot: its own kill first
    this.set(a, back, 'walk');
  }

  /* ---------- MP-04-04e: looting its own kills (advLoot) ---------- */
  /* the world tells it of a kill of its own that left remains with something in them */
  killed(nid: number, r: { id: string; x: number; y: number; n: number }) {
    const a = this.byNid.get(nid); if (!a || a.fr.dead !== null || !(r.n > 0)) return;
    a.lootQ = { id: r.id, x: r.x, y: r.y, at: this.host.now() };
  }
  /* advWants: gold, its supplies, and goods worth 2 gold or more that weigh 4 kg or less */
  private wants(it: any): boolean {
    const SF = this.host.SF, d = it && SF.ITEMS[it.id]; if (!d) return false;
    if (it.id === 'gold' || KEEP.has(it.id) || this.isReagent(it.id)) return true;
    return (SF.PRICES[it.id] || 0) >= 2 && (d.kg || 0) <= 4;
  }
  private isReagent(id: string) { const R = this.host.SF.MAGERY && this.host.SF.MAGERY.REAGENTS; return !!R && Object.hasOwn(R, id); }
  /* the reagents its spells need (advRegsOf): a set is one of each */
  private regs(a: Adv): string[] { const MG = this.host.SF.MAGERY, need = new Set<string>(); for (const id of a.D.spells || []) for (const r of (MG.SPELL[id] && MG.SPELL[id].regs) || []) need.add(r); return [...need].sort(); }
  private fold(a: Adv) {
    const R = this.regs(a); if (!R.length) return; const n = Math.min(...R.map(r => a.spare[r] || 0)); if (!(n > 0)) return;
    a.sup.reagent += n; for (const r of R) { a.spare[r] -= n; if (!a.spare[r]) delete a.spare[r]; }
  }
  private packKg(a: Adv) { const SF = this.host.SF; let k = 0; for (const it of a.pack) k += ((SF.ITEMS[it.id] && SF.ITEMS[it.id].kg) || 0) * it.qty; return k + (this.host.heldKg ? this.host.heldKg(a) : 0); }
  /* the value of loot (shop prices): goods and gold beyond 80 in hand (advLootValue) */
  private worth(it: any) { return it.id === 'gold' ? it.qty : (this.host.SF.PRICES[it.id] || 0) * it.qty; }
  /* an item taken: gold to the purse, supplies to its supplies, the rest into the pack to sell */
  private stow(a: Adv, it: any, own = false): number {   // own: off its own body (not loot: nothing for the haul)
    const v = this.worth(it), q = it.qty | 0; if (!(q > 0)) return 0;
    if (it.id === 'gold') { a.gold += q; if (!own) a.haul += q; return v; }
    if (it.id === 'bandage') { a.sup.bandage += q; return v; }
    if (it.id === 'draught') { a.sup.draught += q; return v; }
    if (it.id === 'arrow' && a.D.style === 'archer') { a.sup.arrow += q; return v; }
    if (this.isReagent(it.id) && this.regs(a).includes(it.id)) { a.spare[it.id] = (a.spare[it.id] || 0) + q; this.fold(a); return v; }
    const SF = this.host.SF, o: any = {}; for (const k of Object.keys(it)) if (k !== 'sid' && k !== 'uid') o[k] = it[k];
    const ex = SF.ITEMS[it.id].stack ? a.pack.find(x => x.id === it.id) : null; if (ex) ex.qty += q; else a.pack.push(o);
    if (!own) a.haul += v; return v;
  }
  /* near a character it walks to the remains and rummages; with nobody near it simply has it */
  private lootStep(a: Adv, dt: number, now: number): boolean {
    const q = a.lootQ; if (!q || now - q.at > ADVENT.lootGiveUp) { a.lootQ = null; a.rob = false; this.afterFight(a); return false; }
    if (this.seen(a)) {
      if (Math.hypot(q.x - a.f.s.x, q.y - a.f.s.y) > ADVENT.lootReach) { a.lootAt = 0; return this.straight(a, q.x, q.y, dt, ADVENT.pace, ADVENT.lootReach * .8); }
      if (!a.lootAt) { a.lootAt = now + ADVENT.lootWait; this.set(a, 'loot', 'loot'); return false; }
      if (now < a.lootAt) return false;
    }
    this.take(a, q.id); a.lootQ = null; a.lootAt = 0; this.afterFight(a); return false;
  }
  private take(a: Adv, id: string) {
    if (a.rob) { this.host.robbing(a, id); a.rob = false; this.stats.robberies++; }   // MP-04-04e part 3: a person's body (npcdLooted: a crime inside its loot rights)
    const got = this.host.loot(a, id, it => this.wants(it), Math.max(0, ADVENT.carry - this.packKg(a))); if (!got || !got.length) return;
    let v = 0; for (const it of got) v += this.stow(a, it);
    a.rec.loots++; a.rec.earned += v; this.stats.loots++;
  }
  /* what it carries, for its body (advDies: the body holds everything): the loot, its supplies, its loose reagents */
  private carried(a: Adv): { id: string; qty: number; cond?: number }[] {
    const out: { id: string; qty: number; cond?: number }[] = [];
    for (const it of a.pack) out.push(Number.isFinite(it.cond) ? { id: it.id, qty: it.qty, cond: it.cond } : { id: it.id, qty: it.qty });
    if (a.sup.bandage > 0) out.push({ id: 'bandage', qty: a.sup.bandage }); if (a.sup.draught > 0) out.push({ id: 'draught', qty: a.sup.draught }); if (a.sup.arrow > 0) out.push({ id: 'arrow', qty: a.sup.arrow });
    const R = this.regs(a), sp: Record<string, number> = { ...a.spare }; for (const r of R) sp[r] = (sp[r] || 0) + a.sup.reagent;
    for (const r of Object.keys(sp).sort()) if (sp[r] > 0) out.push({ id: r, qty: sp[r] });
    return out;
  }

  /* ---------- MP-04-04e: in town (advTown): sell the loot, restock, bank ---------- */
  errand(a: Adv, now: number): boolean { return this.sellAll(a) || this.repair(a, now) || this.rekit(a) || this.shop(a, now) || this.toBank(a); }
  /* ---------- MP-04-04e part 2: its kit's wear (advWorst), repairs (advRepair) and buying lost kit back (advRekit) ---------- */
  private kit(a: Adv): any[] { const eq = a.fr.ch && a.fr.ch.equip; return eq ? Object.keys(eq).map(k => eq[k]).filter(Boolean) : []; }
  /* the worst piece it wears, as a share of its durability (SIM.advChoose worst) */
  worst(a: Adv): number { let w = 1; for (const it of this.kit(a)) if (it.maxc && fin(it.cond)) w = Math.min(w, it.cond / it.maxc); return w; }
  /* advRepair: every piece under 95 % made whole, at (missing share) × price × .4 each, as far as purse and bank allow; the price to its
     town's smith (world.ts advRepaid). Nothing it could pay for: not tried again for ADVENT.noRepairFor */
  private repair(a: Adv, now: number): boolean {
    if (now - a.noRepair < ADVENT.noRepairFor) return false;
    const SF = this.host.SF; let cost = 0, n = 0, worn = 0; const funds = a.gold + a.bank;
    for (const it of this.kit(a)) {
      if (!it.maxc || !fin(it.cond) || it.cond >= it.maxc * ADVENT.repairAt) continue; worn++;
      const c = Math.ceil((it.maxc - it.cond) / it.maxc * (SF.PRICES[it.id] || 20) * ADVENT.repairRate); if (cost + c > funds) continue;
      cost += c; it.cond = it.maxc; n++;
    }
    if (!n) { if (worn) a.noRepair = now; return false; }
    this.pay(a, cost); const into = this.host.repaid(a, cost);
    a.rec.repairs++; a.rec.spent += cost; this.stats.repairs += n; this.stats.repairGold += cost; this.stats.repairIn += into; this.stats.spent += cost; return true;
  }
  /* advRekit: the pieces of its archetype's kit it has lost (its body was gone), most important first, one an errand: off its town's
     shelves where a keeper deals in it (the price into the purse), else from outside at the list price, as its supplies; never while
     its body still lies out there */
  private rekit(a: Adv): boolean {
    if (a.body) return false; const eq = a.fr.ch && a.fr.ch.equip, SF = this.host.SF, D = a.D; if (!eq) return false;
    const want: string[] = []; if (D.weapon && !eq.weapon) want.push(D.weapon); if (D.shield && !eq.shield) want.push(D.shield);
    for (const id of D.wear || []) { const sl = SF.ITEMS[id] && SF.ITEMS[id].slot; if (sl && !eq[sl]) want.push(id); }
    for (const id of want) {
      const sl = SF.ITEMS[id].slot, funds = a.gold + a.bank, m = this.host.purchase(a, id, 1, funds), list = SF.PRICES[id] || 20;
      const got = m ? m.qty : funds >= list ? 1 : 0, cost = m ? m.cost : list; if (!(got > 0)) continue;
      this.pay(a, cost); if (m) this.stats.paidIn += cost; else this.stats.outside++;
      eq[sl] = this.host.make(id); a.rec.spent += cost; this.stats.rekits++; this.stats.rekitGold += cost; this.stats.spent += cost; return true;
    }
    return false;
  }
  /* advSell: everything it does not use, to the keepers of its town (market.ts, paid from D-03's purses); what no keeper will ever
     buy is left behind, what nobody can pay for today waits for the next visit (never the offline open-market fallback: no gold from
     outside the purses) */
  private sellAll(a: Adv): boolean {
    if (!a.pack.length) { a.haul = 0; return false; }
    let g = 0, n = 0;
    for (const it of a.pack.slice()) {
      const r = this.host.sell(a, it);
      if (!r) { a.pack.splice(a.pack.indexOf(it), 1); this.stats.leftBehind++; continue; }
      if (!(r.n > 0)) continue;
      it.qty -= r.n; if (it.qty <= 0) a.pack.splice(a.pack.indexOf(it), 1); g += r.gold; n += r.n;
    }
    while (a.pack.length > ADVENT.packMax) { a.pack.shift(); this.stats.leftBehind++; }
    a.haul = 0; if (!n) return false;
    a.gold += g; a.rec.sold += g; this.stats.sold += n; this.stats.soldGold += g; return true;
  }
  /* advShop: SIM.advShopping at its town's prices, bought off the keepers' shelves (the price into their purses); what no keeper in
     town deals in comes from outside at the list price (src/market.js mktAdvPurchase, a documented external source) */
  private shop(a: Adv, now: number): boolean {
    const R = this.regs(a), have: Record<string, number> = { bandage: a.sup.bandage, arrow: a.sup.arrow, draught: a.sup.draught };
    for (const r of R) have[r] = a.sup.reagent + (a.spare[r] || 0);
    const ids = ['bandage', 'arrow', 'draught', ...R], prices = this.host.prices(a, ids);
    let funds = a.gold + a.bank - ADVENT.keepBack;
    const plan = this.SIM.advShopping(a.D.style, have, funds, prices, R, this.X.shopCfg(a) || this.cfg) as { buys: { id: string; qty: number; cost: number }[] };
    let got = 0;
    for (const b of plan.buys) {
      if (funds <= 0) break;
      const m = this.host.purchase(a, b.id, b.qty, funds), each = b.cost / b.qty, q = m ? m.qty : Math.min(b.qty, Math.floor(funds / each)), c = m ? m.cost : q * each;
      if (!(q > 0)) { this.stats.short += b.qty; continue; }
      if (!m) this.stats.outside += q; else { this.stats.paidIn += c; if (q < b.qty) this.stats.short += b.qty - q; }   // paidIn: into the keepers' purses (up to their caps)
      this.pay(a, c); funds -= c; got++; a.rec.spent += c; this.stats.spent += c; this.stats.bought += q;
      if (b.id === 'bandage') a.sup.bandage += q; else if (b.id === 'arrow') a.sup.arrow += q; else if (b.id === 'draught') a.sup.draught += q; else a.spare[b.id] = (a.spare[b.id] || 0) + q;
    }
    this.fold(a);
    if (!got) { if (this.wantsShop(a)) a.noShop = now; return false; }
    return true;
  }
  private wantsShop(a: Adv) { const S = this.cfg.stock; return (a.D.style !== 'mage' && a.sup.bandage < S.bandage * .75) || (a.D.style === 'archer' && a.sup.arrow < S.arrow * .75) || (this.caster(a) && a.sup.reagent < S.reagent * .75); }
  /* advPay: from the purse first, the rest from the bank */
  private pay(a: Adv, n: number) { const c = Math.ceil(n), p = Math.min(c, a.gold); a.gold -= p; a.bank = Math.max(0, a.bank - (c - p)); }
  /* advBank: a purse above 80 goes to the bank, 60 kept in hand */
  private toBank(a: Adv): boolean { if (a.gold <= ADVENT.bankAbove) return false; const n = a.gold - ADVENT.bankKeep; a.gold -= n; a.bank = Math.min(ADVENT.maxBank, a.bank + n); this.stats.banked += n; return true; }

  /* ---------- about once a second: what to do (advThink, SIM.advChoose) ---------- */
  think() {
    const now = this.host.now();
    this.X.tick(now);   // MP-04-04e part 3: now and then two of one town set out for a dungeon (expTick)
    for (const a of this.list) {
      if (a.fr.dead !== null) continue;   // a ghost walks (ghostStep)
      if (now < a.thinkAt) continue; a.thinkAt = now + .8;
      if (a.d.crim) { const n = this.host.noto(a); if (n !== a.noto) { a.noto = n; this.host.notoTold(a); } }   // MP-04-04e part 3: grey or red, those who see it are told
      this.learnt(a);
      this.decide(a, now);
    }
  }
  private decide(a: Adv, now: number) {
    const C = this.cfg, fr = a.fr, inTown = a.mode === 'town' && this.inTown(a);
    // a person it fights: only while the law gives it the right; a creature: while it is there and within the leash
    let foe: FoeView | null = null;
    const cur = fr.foe ? this.host.foeAt(this.realmId, fr.foe) : null;
    if (cur && Math.hypot(cur.x - a.f.s.x, cur.y - a.f.s.y) < C.leash) { const list = this.host.foes(a, C.leash); foe = list.find(o => o.nid === fr.foe) || null;
      if (!foe && (a.d.crim || this.host.rights(a, fr.foe))) foe = { nid: fr.foe, x: cur.x, y: cur.y, hp: 1, max: 1, power: a.d.crim ? a.preyRatio * fr.hp * ADVENT.power : 0, onMe: true, onFriend: false, hostile: true, live: true, creature: false }; }   // a person: an outlaw regardless of the law (advThink)
    const ex = this.X.phase(a), walking = a.mode === 'out' || a.mode === 'return' || a.mode === 'travel' || a.mode === 'reclaim' || (a.mode === 'exp' && ex !== 'in');
    /* MP-04-04e part 3: a cutthroat picks its prey before any creature (crimPreyFor: out of town, at 70 % health or more, at most once
       every CRIM_CFG.crimeGap seconds; SIM.crimPrey: the weakest, nearest person it expects to beat, never where a guard would see it) */
    let prey = false;
    if (!foe && a.d.crim === 'murderer' && (a.mode === 'hunt' || a.mode === 'out' || a.mode === 'return') && now >= a.nextCrime && fr.hp >= fr.max * .7) {
      const K = this.crimCfg, pick = this.SIM.crimPrey(this.host.prey(a, K.sight), K) as PreyView | null;
      if (pick) { a.nextCrime = now + K.crimeGap; a.preyRatio = pick.ratio; prey = true; this.stats.preys++; foe = { nid: pick.nid, x: pick.x, y: pick.y, hp: 1, max: 1, power: pick.ratio * fr.hp * ADVENT.power, onMe: false, onFriend: false, hostile: true, live: true, creature: false }; }
    }
    if (!foe && a.mode !== 'town' && a.mode !== 'flee' && !walking) {
      const mine = fr.hp * ADVENT.power, seek = a.mode === 'hunt' || a.mode === 'help', goal = ex === 'in' ? this.X.goalOf(a) : 0;
      const road = !!this.ground(a)?.road, cands = this.host.foes(a, C.sight).filter(o => o.onMe || o.onFriend || (a.mode === 'help' ? o.hostile : seek && !road) || (goal > 0 && o.nid === goal && Math.hypot(o.x - a.f.s.x, o.y - a.f.s.y) < 7)).map(o => ({ id: o.nid, c: o, dist: Math.hypot(o.x - a.f.s.x, o.y - a.f.s.y), hpF: o.hp / Math.max(1, o.max), ratio: o.power / Math.max(1, mine), onMe: o.onMe, onFriend: o.onFriend, hostile: o.hostile }));
      const pick = this.SIM.advTarget(cands, a.d.courage, C.sight) as any; if (pick) foe = pick.c;
    } else if (!foe && walking) {   // on the way: only what is on it
      const on = this.host.foes(a, C.sight).filter(o => o.onMe); if (on.length) foe = on.sort((x, y) => Math.hypot(x.x - a.f.s.x, x.y - a.f.s.y) - Math.hypot(y.x - a.f.s.x, y.y - a.f.s.y))[0];
    }
    if (foe) a.gameAt = now;
    const s = { hpF: fr.hp / fr.max, manaF: this.caster(a) ? a.mana / Math.max(1, this.int(a)) : null, style: a.D.style, courage: a.d.courage, inTown, night: this.night(),
      bandages: a.sup.bandage, draughts: a.sup.draught, arrows: a.sup.arrow, reagents: a.sup.reagent, value: Math.max(0, a.haul - Math.min(a.gold, ADVENT.bankAbove)), worst: this.worst(a),
      foe: foe ? { ratio: foe.power / Math.max(1, fr.hp * ADVENT.power) } : null, cur: a.mode === 'loot' ? 'hunt' : a.mode, skip: { shop: now - a.noShop < ADVENT.noShopFor, repair: now - a.noRepair < ADVENT.noRepairFor } };
    if (a.mode === 'flee') {   // hysteresis (advThink): once running, it runs home until nothing has been after it for 6 s
      if (foe && foe.onMe) a.safeAt = now; if (now - a.safeAt < 6) return;
    }
    let d = this.SIM.advChoose(s, C);
    if (a.mode === 'town' && d.act === 'hunt' && now - a.townAt < ADVENT.townMin) d = { act: 'town', why: ['resting'] };
    if (d.act === 'fight' && foe) {
      if (fr.foe !== foe.nid) { fr.foe = foe.nid; a.foeAt = now; if (foe.onFriend && a.help) this.say(a, HELP_LINES); if (prey) this.say(a, PREY_LINES, 4); }
      if (a.mode !== 'fight') this.set(a, 'fight', 'fight');
      if (a.exp) this.X.fighting(a, now);   // MP-04-04e part 3: a trip's limits still count in a fight (expThink)
      return;
    }
    if (a.mode === 'fight') { const won = !cur; fr.foe = 0; if (won) { a.rec.kills++; this.stats.kills++; this.say(a, WON_LINES, 10); } if (d.act !== 'flee') this.afterFight(a); }
    if (a.exp && this.X.think(a, d, now)) return;   // MP-04-04e part 3: on a dungeon expedition, the party decides where to go (expThink)
    if (d.act === 'flee') { if (a.mode !== 'flee') { a.rec.flees++; this.stats.flees++; a.safeAt = now; this.say(a, FLEE_LINES, 4); if (!a.anchor && a.mode !== 'out' && a.mode !== 'return') a.anchor = this.wayPoint(a); } fr.foe = 0; a.help = null; a.lootQ = null; a.rob = false; this.set(a, 'flee', 'run'); return; }
    /* MP-04-04e part 3: an outlaw robs the dead it has no right to, as readily as those it has (crimBodyFor, SIM.crimBody): a person's
       body in sight with something worth carrying, not one it robbed before, never under a guard's eyes */
    if (a.d.crim && (a.mode === 'hunt' || a.mode === 'out' || a.mode === 'return')) {
      const K = this.crimCfg, b = this.SIM.crimBody(this.host.bodies(a, K.bodySight, it => this.wants(it)).filter(x => !a.robbed.includes(x.key)), K) as BodyView | null;
      if (b) { a.robbed.push(b.key); if (a.robbed.length > 64) a.robbed.shift(); a.lootQ = { id: b.key, x: b.x, y: b.y, at: now }; a.rob = true; a.lootBack = a.mode; a.lootAt = 0; this.set(a, 'loot', 'walk'); return; }
    }
    if (a.mode === 'town') {
      if (a.body && inTown && fr.hp >= fr.max * .9) { a.bodyAt = now; this.set(a, 'reclaim', 'walk'); return; }   // advThink: rested, back for its body first
      if (inTown && now >= a.busyAt && this.errand(a, now)) { a.busyAt = now + ADVENT.errand; this.set(a, 'town', 'trade'); return; }   // advTown: one errand at a time
      if (d.act === 'hunt' && !a.body) { if (!this.moveOn(a, now)) this.setOut(a, now); } else this.set(a, 'town', fr.hp < fr.max * .95 ? 'rest' : 'wait'); return; }
    if (a.mode === 'loot') return;   // its kill first (lootStep)
    if (a.mode === 'reclaim') {   // its body first; badly hurt near home, it rests in town before going back (v0.46.1)
      if (fr.hp < fr.max * .9 && Math.hypot(a.f.s.x - a.home[0], a.f.s.y - a.home[1]) < 45) { a.townAt = now; this.set(a, 'town', 'rest'); }
      return; }
    if (a.mode === 'travel') return;   // on its way to another town
    if (d.act === 'return' || d.act === 'town') { this.goHome(a); return; }
    if (a.mode === 'out' || a.mode === 'return') return;   // walking: nothing new
    if (a.mode === 'help') {
      if (a.help && Math.hypot(a.help.x - a.f.s.x, a.help.y - a.f.s.y) <= ADVENT.helpNear + 1 && now - a.helpAt > ADVENT.helpLinger && now - a.gameAt > ADVENT.helpLinger) { a.help = null; this.goHome(a); }
      else if (!a.help) this.goHome(a);
      return;
    }
    if (a.mode === 'hunt') {
      const g = this.ground(a);
      if (g && g.road) { if (now - a.modeAt > ADVENT.watch || (!this.host.merchantOut() && now - a.gameAt > C.searchFor)) this.goHome(a); return; }
      if (now - a.gameAt > C.searchFor) this.goHome(a);   // no game here: home (advGiveUp)
    }
  }
  private goHome(a: Adv) { if (a.trip) { if (a.mode !== 'travel') this.set(a, 'travel', 'walk'); return; } if (a.mode === 'return' || a.mode === 'town' || a.mode === 'travel') return; if (a.mode === 'hunt' || a.mode === 'help') { if (!a.anchor && a.mode === 'help') a.anchor = this.wayPoint(a); const g = this.ground(a); if (g) a.wi = Math.min(a.wi, g.path.length - 1); } this.set(a, 'return', 'walk'); }
  /* ---------- MP-04-04e part 2: moving on to another town (advThink, advTravel: §8 travelling between cities) ----------
     Setting out from town, every third trip home one time in two, or after ADVENT.dryOutings outings in a row without a kill (no game
     near this town), it moves on to another adventurers' town it has a road to: from its home to the town's hub, along the exported
     road, to its home there (its own in its own town; a newcomer's beside the hub elsewhere, hunting the hub's grounds). */
  private moveOn(a: Adv, now: number): boolean {
    const T = this.towns; if (!T || a.d.crim) return false;   // MP-04-04e part 3: the outlaws stay by their camp (advThink: !A.crim)
    const due = (a.rec.trips > 0 && a.rec.trips % ADVENT.moveEvery === 0 && a.movedTrip !== a.rec.trips && this.rng() < ADVENT.moveOdds) || a.dry >= ADVENT.dryOutings;
    if (!due) return false; a.movedTrip = a.rec.trips;
    const to = Object.keys(T.hubs).sort().filter(t => t !== a.town && !!T.roads[[a.town, t].sort().join('>')]); if (!to.length) { a.dry = 0; return false; }
    const t = to[Math.floor(this.rng() * to.length)], home = this.homeIn(a, t), trip = this.tripTo(a, t, home); if (!trip) return false;
    a.trip = trip; a.dry = 0; a.g = -1; a.wi = 0; a.anchor = null; a.rec.moves++; this.stats.moves++;
    this.say(a, 'On to ' + (TOWN_N[t] || t) + '!', 0); this.set(a, 'travel', 'walk'); return true;
  }
  /* its home in a town: its own in its own town, else a newcomer's home beside the hub that no other adventurer lives in now */
  private homeIn(a: Adv, t: string): Spot {
    if (t === a.d.town) return a.d.home;
    const G = (this.towns!.guests[t] || []).filter(p => !this.list.some(o => o !== a && (o.town === t || (o.trip && o.trip.to === t)) && near(o.trip && o.trip.to === t ? o.trip.home : o.home, p)));
    return G[0] || (this.towns!.guests[t] || [])[0] || this.towns!.hubs[t];
  }
  /* the way from its home now to the hub, the road, the way to its new home (consecutive repeats dropped) */
  private tripTo(a: Adv, t: string, home: Spot): { to: string; home: Spot; path: Spot[]; wi: number } | null {
    const T = this.towns!, key = [a.town, t].sort().join('>'), road = T.roads[key]; if (!road) return null;
    const leave = a.town === a.d.town ? T.toHub[a.d.id] : [a.home, T.hubs[a.town]];
    const arrive = t === a.d.town ? T.toHub[a.d.id].slice().reverse() : [T.hubs[t], home];
    const path: Spot[] = []; for (const p of [...leave, ...(a.town < t ? road : road.slice().reverse()), ...arrive]) if (!path.length || !near(path[path.length - 1], p)) path.push(p);
    return path.length >= 2 ? { to: t, home, path, wi: 1 } : null;
  }
  /* the hunting grounds of a town for a newcomer: those of the adventurer whose home is the hub, the way from its own home first */
  private groundsIn(t: string, home: Spot): GroundData[] {
    const hub = this.towns!.hubs[t], n = this.list.find(o => o.d.town === t && near(o.d.home, hub)); if (!n) return [];
    return n.d.grounds.map(g => ({ ...g, path: near(home, hub) ? g.path : [home, ...g.path] }));
  }
  /* along the journey; there: its new town, home and grounds */
  private tripStep(a: Adv, dt: number, pace: number): boolean {
    const tr = a.trip; if (!tr) return false; const P = tr.path;
    while (tr.wi < P.length && Math.hypot(P[tr.wi][0] - a.f.s.x, P[tr.wi][1] - a.f.s.y) <= ADVENT.arrive) tr.wi++;
    if (tr.wi >= P.length) { this.moveIn(a, tr.to, tr.home); a.trip = null; this.arrived(a); return false; }
    const w = P[tr.wi], moved = this.straight(a, w[0], w[1], dt, pace, ADVENT.arrive * .6);
    if (!moved && this.host.now() - a.prog.t > ADVENT.stuckS * 3 && !this.seen(a)) { a.f.s.x = w[0]; a.f.s.y = w[1]; a.f.changed = true; this.host.place(a.f); this.stats.unstuck++; }
    return moved;
  }
  private moveIn(a: Adv, t: string, home: Spot) { a.town = t; a.home = home; a.G = t === a.d.town ? a.d.grounds : this.groundsIn(t, home); a.g = -1; }
  /* out of town: a ground (the road watch while Tobin is on his road, now and then), not one another adventurer works now */
  private setOut(a: Adv, now: number) {
    const G = a.G, held = new Set(this.list.filter(o => o !== a && o.g >= 0).map(o => o.G[o.g].key));
    const road = G.findIndex(g => g.road), hunt = G.map((g, i) => i).filter(i => !G[i].road && !held.has(G[i].key));
    let g = -1;
    if (road >= 0 && !held.has('road') && this.host.merchantOut() && this.rng() < ADVENT.watchOdds) { g = road; this.stats.watches++; }
    else if (hunt.length) g = hunt[Math.floor(this.rng() * hunt.length)];
    if (g < 0) { a.townAt = now; return; }
    a.g = g; a.wi = 1; a.anchor = null; a.help = null; a.gameAt = now; a.outKills = G[g].road ? -1 : a.rec.kills; this.stats.outings++;
    this.say(a, BACK_LINES); this.set(a, 'out', 'walk');
  }

  /* far from everyone, a fight is settled at once (once a second, the world asks) */
  settleAll() {
    for (const a of this.list) {
      if (a.fr.dead !== null || a.mode !== 'fight' || !a.fr.foe || this.seen(a)) continue;
      const r = this.host.settle(a, a.fr.foe); if (!r) continue; this.stats.settled++;
      if (r === 'won') { a.fr.foe = 0; a.rec.kills++; this.stats.kills++; a.gameAt = this.host.now(); this.afterFight(a); }
      else if (r === 'fled') { a.fr.foe = 0; a.rec.flees++; this.stats.flees++; this.set(a, 'flee', 'run'); }
      else if (r === 'stood') { a.fr.foe = 0; this.afterFight(a); }
    }
  }

  /* ---------- the save (living system 'adventurers') ---------- */
  pack() {
    const now = this.host.now();
    return { v: ADVENT.version, stats: Object.assign({}, this.stats), exp: this.X.pack(now), list: this.list.map(a => {
      const mode = a.fr.dead !== null ? 'ghost' : a.trip ? 'travel' : a.exp || this.X.levelOf(a.f.s.x, a.f.s.y) ? 'exp' : a.mode === 'fight' || a.mode === 'flee' || a.mode === 'help' || a.mode === 'loot' ? 'return' : a.mode;   // MP-04-04e part 3: an expedition is not saved: it comes back as the way home
      return { id: a.d.id, mode, g: a.g, wi: a.wi, x: Math.round(a.f.s.x * 100) / 100, y: Math.round(a.f.s.y * 100) / 100, hp: Math.round(a.fr.hp * 10) / 10, mana: Math.round(a.mana),
        dead: a.fr.dead === null ? null : Math.round(now - a.fr.dead), sup: { ...a.sup }, gold: a.gold, anchor: a.anchor, rec: { ...a.rec },
        bank: a.bank, haul: a.haul, spare: { ...a.spare }, pack: a.pack.map(it => ({ ...it })),   // MP-04-04e
        ...this.packMore(a, now) };   // MP-04-04e part 2
    }) };
  }
  /* MP-04-04e part 2: the town it lives in, a journey, its body, what it has learned and how worn its kit is */
  private packMore(a: Adv, now: number) {
    const ch = a.fr.ch, skills: Record<string, number> = {}; if (ch) for (const k of Object.keys(ch.skills)) if (ch.skills[k].v > 0) skills[k] = ch.skills[k].v;
    const eq = ch ? ch.equip : {}, kit = Object.keys(eq).filter(k => eq[k]).map(k => ({ slot: k, id: eq[k].id, cond: Math.round(eq[k].cond * 100) / 100, maxc: eq[k].maxc }));
    return { town: a.town, home: a.home, trip: a.trip ? { to: a.trip.to, home: a.trip.home, wi: a.trip.wi } : null, body: a.body, bodyAgo: a.body ? Math.round(now - a.bodyAt) : 0,
      ...(a.d.crim ? { law: this.host.lawState(a), crime: Math.max(0, Math.round(a.nextCrime - now)), robbed: a.robbed.slice(-64) } : {}),   // MP-04-04e part 3: an outlaw's flag and murder counts, as a character's
      dry: a.dry, movedTrip: a.movedTrip, outKills: a.outKills, ...(ch ? { skills, stats: { str: ch.str, dex: ch.dex, int: ch.int }, kit } : {}) };
  }
  /* back: its town and home there (a newcomer's must be one of the town's), a journey rebuilt from where it was going, its body if it
     still lies there, its skills and stats (whole tenths within the cap), its kit (pieces of their own slot, wear within the piece's
     maximum). Rows from before part 2 have none of it and keep what they were made with. */
  private unpackMore(a: Adv, r: any) {
    const T = this.towns, SF = this.host.SF, ch = a.fr.ch;
    a.town = a.d.town; a.home = a.d.home; a.G = a.d.grounds; a.trip = null; a.body = null;
    if (T && typeof r.town === 'string' && T.hubs[r.town] && Array.isArray(r.home)) {
      const ok = r.town === a.d.town ? near(r.home, a.d.home) : (T.guests[r.town] || []).some(p => near(p, r.home));
      if (ok) { const home = r.town === a.d.town ? a.d.home : (T.guests[r.town] || []).find(p => near(p, r.home))!; this.moveIn(a, r.town, home); }
    }
    if (T && r.trip && typeof r.trip.to === 'string' && T.hubs[r.trip.to] && r.trip.to !== a.town && Array.isArray(r.trip.home)) {
      const home = r.trip.to === a.d.town ? a.d.home : (T.guests[r.trip.to] || []).find(p => near(p, r.trip.home));
      const tr = home ? this.tripTo(a, r.trip.to, home) : null; if (tr) { tr.wi = Number.isInteger(r.trip.wi) ? Math.max(1, Math.min(tr.path.length, r.trip.wi)) : 1; a.trip = tr; }
    }
    if (typeof r.body === 'string' && this.host.bodyAt(r.body)) { a.body = r.body; a.bodyAt = this.host.now() - (fin(r.bodyAgo) && r.bodyAgo >= 0 ? Math.min(r.bodyAgo, 1e6) : 0); }
    if (Number.isInteger(r.dry) && r.dry >= 0) a.dry = Math.min(r.dry, 10);
    if (Number.isInteger(r.movedTrip)) a.movedTrip = r.movedTrip;
    if (Number.isInteger(r.outKills) && r.outKills >= -1) a.outKills = Math.min(r.outKills, a.rec.kills);
    if (a.d.crim) {   // MP-04-04e part 3: its flag and murder counts back onto the realm's law (shared/law.js cleanState), its next chance at prey
      this.host.lawAdopt(a, r.law); a.noto = this.host.noto(a);
      a.nextCrime = this.host.now() + (fin(r.crime) && r.crime >= 0 ? Math.min(r.crime, this.crimCfg.crimeGap) : 0);
      a.robbed = Array.isArray(r.robbed) ? r.robbed.filter((k: unknown) => typeof k === 'string' && k.length < 80).slice(-64) : [];
    }
    if (!ch) return;
    if (r.skills && typeof r.skills === 'object') for (const k of Object.keys(ch.skills)) { const v = r.skills[k]; ch.skills[k].v = Number.isSafeInteger(v) && v >= 0 && v <= SF.SKILL_MAX ? v : 0; }
    if (r.stats && typeof r.stats === 'object') for (const k of ['str', 'dex', 'int'] as const) { const v = r.stats[k]; if (Number.isSafeInteger(v) && v >= SF.STAT_MIN && v <= SF.STAT_MAX) ch[k] = v; }
    if (Array.isArray(r.kit)) {
      for (const k of Object.keys(ch.equip)) ch.equip[k] = null;
      for (const p of r.kit) {
        if (!p || typeof p.slot !== 'string' || !Object.hasOwn(ch.equip, p.slot) || ch.equip[p.slot] || typeof p.id !== 'string' || !SF.ITEMS[p.id] || SF.ITEMS[p.id].slot !== p.slot || SF.ITEMS[p.id].stack) continue;
        const it = this.host.make(p.id); if (fin(p.maxc) && it.omax) it.maxc = Math.max(1, Math.min(it.omax, Math.round(p.maxc))); if (fin(p.cond)) it.cond = Math.max(0, Math.min(it.maxc ?? 100, p.cond)); ch.equip[p.slot] = it;
      }
    }
    a.skillSum = this.skillTenths(a); a.fr.max = Math.max(1, Math.round(this.host.maxHp(a.fr)));
  }
  /* back: each where it was, doing what it did (a fight or a flight becomes the walk home), a death on the world clock */
  unpack(s: any, away: number) {
    const res = { restored: 0, dropped: 0, dead: 0 }; if (!s || typeof s !== 'object' || s.v !== ADVENT.version || !Array.isArray(s.list)) return res;
    const now = this.host.now(), w = this.host.world(this.realmId);
    if (s.stats && typeof s.stats === 'object') for (const k of Object.keys(this.stats) as (keyof Adventurers['stats'])[]) if (fin(s.stats[k]) && s.stats[k] >= 0) this.stats[k] = s.stats[k];
    this.X.unpack(s.exp, now);   // MP-04-04e part 3: each dungeon's rest and counters
    for (const r of s.list) {
      const a = r && typeof r.id === 'string' ? this.list.find(o => o.d.id === r.id) : undefined;
      if (!a || !['town', 'out', 'hunt', 'return', 'ghost', 'reclaim', 'travel', 'exp'].includes(r.mode) || !fin(r.x) || !fin(r.y) || !fin(r.hp) || !Number.isInteger(r.g) || !Number.isInteger(r.wi)) { res.dropped++; continue; }
      this.unpackMore(a, r);   // MP-04-04e part 2: its town (and so its grounds) first
      const g = r.g >= 0 ? a.G[r.g] || null : null;
      if (r.g < -1 || r.g >= a.G.length || ((r.mode === 'out' || r.mode === 'hunt' || r.mode === 'return') && !g)) { this.moveIn(a, a.d.town, a.d.home); a.trip = null; a.body = null; res.dropped++; continue; }
      if (r.mode === 'travel' && !a.trip) r.mode = 'town'; if (r.mode === 'reclaim' && !a.body) r.mode = g ? 'return' : 'town';
      const exp = r.mode === 'exp'; if (exp) r.mode = 'town';   // MP-04-04e part 3: from a dungeon or its way: home (below)
      if (r.mode !== 'travel') a.trip = null;
      a.mode = r.mode; a.was = r.mode; a.g = r.g; a.wi = g ? Math.max(-1, Math.min(g.path.length, r.wi)) : 0; a.modeAt = now; a.gameAt = now; a.townAt = r.mode === 'town' ? now - ADVENT.townMin : -1e9;
      a.fr.hp = Math.max(1, Math.min(a.fr.max, r.hp)); a.mana = fin(r.mana) ? Math.max(0, Math.min(this.int(a), r.mana)) : this.int(a);
      if (r.sup && typeof r.sup === 'object') for (const k of ['bandage', 'draught', 'arrow', 'reagent'] as const) if (Number.isSafeInteger(r.sup[k]) && r.sup[k] >= 0) a.sup[k] = Math.min(r.sup[k], 500);
      if (Number.isSafeInteger(r.gold) && r.gold >= 0) a.gold = Math.min(r.gold, 10000);
      /* MP-04-04e: the bank, the loose reagents and the pack (known items only, whole quantities; anything else is dropped) */
      if (Number.isSafeInteger(r.bank) && r.bank >= 0) a.bank = Math.min(r.bank, ADVENT.maxBank);
      a.haul = fin(r.haul) && r.haul >= 0 ? Math.min(r.haul, 1e6) : 0;
      a.spare = {}; if (r.spare && typeof r.spare === 'object') for (const k of Object.keys(r.spare)) if (this.isReagent(k) && Number.isSafeInteger(r.spare[k]) && r.spare[k] > 0) a.spare[k] = Math.min(r.spare[k], 500);
      a.pack = []; if (Array.isArray(r.pack)) for (const it of r.pack.slice(0, ADVENT.packMax)) if (this.packItem(it)) a.pack.push({ ...it });
      a.anchor = r.anchor && fin(r.anchor.x) && fin(r.anchor.y) ? { x: r.anchor.x, y: r.anchor.y } : null;
      if (r.rec && typeof r.rec === 'object') for (const k of Object.keys(a.rec) as (keyof Adv['rec'])[]) if (Number.isSafeInteger(r.rec[k]) && r.rec[k] >= 0) a.rec[k] = r.rec[k];
      const p = COL.canStand(w, r.x, r.y) ? { x: r.x, y: r.y } : COL.nearestStand(w, r.x, r.y, 4) || { x: a.home[0], y: a.home[1] };
      a.f.s.x = p.x; a.f.s.y = p.y; a.f.changed = true; a.f.act = a.mode; a.f.doing = a.mode === 'town' ? 'rest' : 'walk'; a.f.sent = a.f.act + '|' + a.f.doing;
      a.fr.foe = 0; a.fr.lastHit = -1e9; a.prep = null; a.tend = null; a.help = null; a.roam = null;
      a.fr.dead = fin(r.dead) && r.dead >= 0 ? now - r.dead - Math.max(0, fin(away) ? away : 0) : null;
      if (a.fr.dead !== null) { a.fr.hp = 0; a.trip = null; a.healer = null; a.mode = 'ghost'; a.f.act = 'ghost'; a.f.doing = 'walk'; a.f.sent = 'ghost|walk'; res.dead++; }   // its ghost walks on to a healer
      else if (a.mode === 'ghost') { a.mode = 'town'; a.f.act = 'town'; a.f.sent = 'town|walk'; }
      this.host.place(a.f);
      if (exp && a.fr.dead === null) this.X.sendHome(a);
      res.restored++;
    }
    return res;
  }
  private packItem(it: any): boolean {
    const SF = this.host.SF; if (!it || typeof it !== 'object' || Array.isArray(it) || typeof it.id !== 'string' || !SF.ITEMS[it.id] || it.id === 'gold' || !Number.isSafeInteger(it.qty) || it.qty <= 0 || it.qty > 5000) return false;
    if (it.qty > 1 && !SF.ITEMS[it.id].stack) return false;
    for (const k of Object.keys(it)) { const v = it[k]; if (k === 'sid' || k === 'uid' || (v !== null && typeof v === 'object') || typeof v === 'function') return false; }
    return true;
  }
  reset() { this.X.reset(); for (const a of this.list) { a.exp = null; a.rob = false; a.robbed = []; a.nextCrime = 0; if (a.fr.dead !== null) { a.fr.dead = null; a.f.cell = -1; } this.moveIn(a, a.d.town, a.d.home); a.trip = null; a.body = null; a.healer = null; a.fr.hp = a.fr.max; a.mode = 'town'; a.g = -1; a.gold = ADVENT.gold0; a.bank = ADVENT.bank0; a.pack = []; a.spare = {}; a.haul = 0; a.lootQ = null; a.sup = this.stock(a.D); a.f.s.x = a.home[0]; a.f.s.y = a.home[1]; this.host.place(a.f); } }
}

/* the living system: one row per realm (key 'adventurers') */
export function adventurersSystem(advs: () => Adventurers | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'adventurers', version: ADVENT.version,
    restore(saved, away) {
      const A = advs(); if (!A) return;
      if (!saved) { A.reset(); return; }
      if (saved.version !== ADVENT.version) throw new Error('adventurers row: unknown version ' + saved.version);
      note('adventurers restored', Object.assign(A.unpack(saved.data, away), { awayS: Math.round(away) }));
    },
    snapshot: () => { const A = advs(); return A ? A.pack() : null; } };
}
