/* MP-04-02 — townsfolk online (Server Living World step 4, docs/server/TOWNSFOLK.md).
   The offline game's townsfolk with a daily routine (src/townlife.js, src/mynoc-people.js, src/abeerdoom-life.js) live in every
   realm: miners go to the face, porters haul at the docks, citizens stroll and meet at the inns at noon, everyone goes home at
   night. Who they are and where each block of their day takes them is exported from the build (server/data/townsfolk.json,
   tools/export-world.py, src/online.js onTownsfolkSource): the game's own lifePlace, worked out for every block. The schedule
   is read with the game's own SIM.scheduleAt on the world clock.
   Two speeds (docs/server/LIVING_WORLD.md, rule 4):
     · abstract: where a townsperson stands follows from the clock. When a block begins and nobody can see either where they
       stand or where they are going, they are simply there. With nobody online that is everyone, at the cost of one schedule
       look-up per person a second; nothing is saved, because a restart puts everyone where the clock says (no catch-up to do);
     · live: when someone can see either end, they walk, on a tile path (SIM.newSearch, the game's own search, smoothed by
       SIM.smoothPath) at the game's townsfolk pace (SF.WALK × .55), opening a shut door in their way and closing it behind
       them as offline (game.js navStep), never stepping where the realm's collision (doors, walls of magic) says no. A walker
       nobody can see any more finishes the walk at once. Searches share a node budget per tick (as game.js navTick).
   Wandering blocks (wander, stroll) move on between the exported stops every 14-30 s. Townsfolk are bodies in the interest grid
   (actor.enter kind 'folk'); a change of what they are doing is sent as folk { nid, act, doing } to those who see them, so the
   page dresses them for work or rest as offline (the wardrobe, src/wardrobe.js outfitState).
   MP-04-02b, fear and shelter (game.js lifeThink / lifeDanger): once a second each townsperson looks for a creature that would
   fight a citizen (ecology.js ecoEnemy, the factions) within 12 m and in sight; one in sight frightens them (safety 1, falling
   by 6 an hour as SIM.NEEDS.safety), and the first fright shouts the game's shelter line overhead. While safety is over 0.3 they
   drop their day and make for shelter (lifePlace 'shelter': home within 45 m, else the nearest building of their town,
   exported); calm again, they take up the hour's block. Talk lines (lifeDo): at a meal or the evening's gathering a townsperson
   with someone else at the same thing within 3.5 m says one of the game's lines every 25-61 s, and a sleeper says "Zzz…" every
   7 s, only when a character is near enough to hear (16 m, 14 m asleep); folk { nid, act, doing, say }.
   MP-04-02c, the inns' chairs (townlife.js lifeSit): at a meal or the evening's gathering, arrived at the hall, about seven in ten
   take a free chair near them (server/data/townsfolk.json seats), walk to it (or are there at once, unseen) and sit facing the
   table for about an hour of game time, folk { …, sit: 1 }; then they stand, step back to the block's place and may sit again.
   MP-04-02d, hauls (townlife.js lifeGather / lifeSell, abeerdoom-life.js ablDo 'haul'): at work in a gather block a miner or a
   woodcutter takes a stroke every 6 s from the realm's own rock face or tree beside them (the nodes players work, so a face can run
   dry under them), a fisher lands a fish every other cast; with 8 in hand they take the haul to their buyer (the place of their
   'trade' block), sell it and go back to work. A scheduled trade block sells what they carry on arrival. Abeerdoom's porters walk
   their round leg by leg (the ship, customs, the King's Warehouse, the market drop), 4-7 s at each, a crate from the ship to the
   drop. What they carry is not saved (a restart starts them empty-handed); a sale goes into the town's stores, which the living market's shops make goods from (MP-04-01, server/src/world/market.ts).
   MP-04-02e, beds upstairs (src/storeys.js storeyBedFor / storeyVia): Abeerdoom's citizens whose house has an upper floor sleep
   in its bedroom, and the King's Rest's three lodgers in their guest rooms (exported where the bed is, in the floor's pocket in the
   north-east sea; townsfolk.json storeys: each floor's stair foot on the street, its landing and its box). A walk between floors
   goes to the stair (the foot below, the landing above), takes it in one step as offline, and walks on; unseen, they are simply
   there as before.
   MP-04-02f, Mynoc's routines (src/mynoc-people.js mypDo): the forge apprentice fetches between the rack at the forge's door and the
   hearth (exported steps.fetch) every 10-13 s while anyone sees him; recruits at the drill swing every 4-6 s (folk { swing: 1 }, to
   those who see them); the shift boss calls the muster when his crew stands with him; arriving for a handover, a delivery, a notice,
   a survey, the campfire and the other one-off acts, a townsperson says the act's line once if anyone is in earshot. The ore runs:
   Mynoc's miners leave their hauls at the mining camp (the town's camp pile), the ore carter loads up to 24 there, weighs them in at
   the weigh house (the town's ore) and takes up to 10 on to the forge yard once every 10 minutes; the cart is drawn behind him while
   a cart block lasts, heaped while it is loaded (folk { cart }). The piles are the realm's, saved with the market's stores (MP-04-01); the forge yard's is what Mynoc's metal goods are made from.
   MP-04-02g, Abeerdoom's tending and docking (src/abeerdoom-life.js ablDo): the dockers and haulers at the quays and the mine yard,
   the gardener on Crown Green, the grooms at the mews and the scullion at the castle kitchen move between four spots of their place
   (exported, as a stroll's) every 22-38 s, and take a stroke every 5-8 s while anyone sees them (folk { swing: 1 }, the lunge offline);
   arriving at a stop of a stroll or of work, one time in three they say the act's line in earshot, then nothing for 40 s.
   2026-12-23, the day's talk and the rain (shared/folktalk.js, docs/design/TOWN_DAYS.md): at a meal or the evening's gathering a remark
   may be answered by the neighbour it was said to, three seconds later; what is said fits the hour, the sky over the town and
   what the town has just seen (a fright or a crime is its news for FT.NEWS_S). Someone standing at a stop of a stroll, at home
   or at work says a word to a character who comes within FOLK.greetR. When it is wet over a town (host.sky, asked once per
   town every FOLK.skyEvery seconds), what is spent in the open with nothing that must be done (FT.RAIN_OUT: a stroll, a wander, a
   meal or an evening out of doors) is spent under a roof instead: indoors at an inn or hall, or at home where the town has none
   (exported: people[].out, the blocks in the open, and people[].rain; src/online.js onTownsfolkSource). They leave a few seconds
   apart and come out once it has been dry a while. Nobody at work moves. All of it runs inside the once-a-second think, and the
   talk only where a character is in earshot, so it costs nothing with nobody near.
   Not here: guards (their own system since MP-04-03, server/src/world/watch.ts), the travelling merchant and the adventurers (their
   own walks, merchant.ts and adventurers.ts), and the routines of those who keep a counter (Brega's forge, the veteran's drill, the
   fiddler's sets: MP-04-02h, server/src/world/keepers.ts, at their posts). */
import fs = require('node:fs');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import FT = require('../../../shared/folktalk');   // 2026-12-23: small talk for the hour, the sky and the town's news
import type { SimApi, SimSearch } from '../../../shared/game-rules-adapter';
import { newSearch } from './gridsearch';   // 2026-12-17 (AI-04): SIM.newSearch node for node, cheaper
import { Merchant, checkTrader, type TraderData, type Cargo, type MerchantHost } from './merchant';   // MP-04-01b
import { checkKeepers, type KeeperRoutine } from './keepers';   // MP-04-02h
import { Adventurers, checkAdventurers, checkAdvTowns, type AdvData, type AdvHost, type AdvTowns } from './adventurers';   // MP-04-04d
import { checkExpeditions, type ExpData } from './expeditions';   // MP-04-04e part 3
import { Roadlife, checkRoadlife, type RoadlifeData, type RoadHost } from './roadlife';   // Living World part 2

export type Spot = [number, number];
/* [from, to, act, spots]: one block of the day (src/townlife.js LIFE_SCHED), with where the game sends this person for it */
export type FolkBlock = [number, number, string, Spot[]];
export interface FolkData { id: string; name: string; role: string; prof: string; town: string; home: Spot; blocks: FolkBlock[]; steps?: Record<string, Spot[]>; out?: number[]; rain?: { act: string; spots: Spot[] } }   // steps: MP-04-02f, a routine's spots by act
/* MP-04-02b: where each town's frightened run when home is far, and the game's overhead lines by act (townlife.js LIFE_LINES) */
/* MP-04-02c: an inn chair, [x, y, tx, ty]: where a patron sits and the point of the table he faces (src/mynoc.js ANN.seatMap) */
export type Seat = [number, number, number, number];
/* MP-04-02e: an upper floor (src/storeys.js): its stair foot on the street, the landing at the top in its pocket, and the pocket's box */
export interface Storey { id: string; foot: Spot; landing: Spot; box: [number, number, number, number] }
export interface TownsfolkData { world: string; build: string; people: FolkData[]; shelters: Record<string, Spot[]>; lines: Record<string, string[]>; seats: Seat[]; storeys: Storey[]; trader?: TraderData | null; adventurers?: AdvData[]; advTowns?: AdvTowns | null; expeditions?: ExpData | null; roadlife?: RoadlifeData | null; keepers?: KeeperRoutine[] }

export const FOLK = {
  pace: .55,            // game.js lifeGo: townsfolk walk at SF.WALK × .55
  thinkTicks: 20,       // a schedule look-up a second (game.js lifeTick thinks every ~0.9 s)
  seenPad: 4,           // a character sees this far past the view radius (the leave margin): out of it, nobody sees a jump
  arrive: .35,          // a waypoint is reached this close (game.js navStep)
  there: 1.2,           // and the goal (game.js lifeDo)
  onTop: .4, apart: .5, apartR: .85,   // two at the same stop: closer than this is on top of each other; the second stands this far from it
  dwell: [14, 30],      // seconds at a wandering stop before the next (game.js lifeDo wander, src/abeerdoom-life.js stroll)
  budget: 1500,         // search nodes per tick per realm (game.js NAV.budget is 3000 for everything; the server's tick serves everyone)
  budgetMs: 1.5,        // and at most this long: a search over new ground (nothing cached yet) costs far more per node
  slice: 48,            // nodes per slice between two looks at the time
  /* 2026-12-17 (AI-04): the tick's budget is shared out fairly. Every walker waiting on a search joins the realm's queue; each tick
     the queue is served round-robin from where the last tick stopped, the budget over the number waiting (at least `minShare`, at most
     `quantum` nodes each), until `fairPart` of the budget (nodes and time) is spent; the rest goes to the shortest walk waiting. So no
     walker waits more than a few ticks for its next share however many set out at once (at least 1/roundTicks of the queue is given
     minShare nodes every tick, past the time by graceMs at most if the clock ran out first), and short walks set out first (before, the first in the list
     took the whole budget and later walkers got nothing for 40 to 50 s). Walkers setting out from the same tile to the same stop share
     one search (a schedule change sends a household out together). `waits` completed searches are kept for the telemetry. */
  quantum: 64, minShare: 12, fairPart: .8, roundTicks: 16, graceMs: .25, waits: 256,
  maxNodes: 120000,     // one search (game.js lifeGo); Abeerdoom's long walks round its river take more and a wider box
  bigNodes: 400000, pad: 40, bigPad: 130, bigWalk: 90,
  stuckS: 1.5,          // no ground gained for this long: sidestep; twice: plan again; four times: give up (game.js navStep)
  closeEnough: 4.5,     // stuck this close to the stop: there (game.js lifeTick's watchdog)
  retryS: 10,           // a walk that gave up is tried again this much later (or finished out of sight)
  doorReach: 1.4,       // a shut door this close in the way is opened (game.js navStep)
  doorClose: 2.2,       // and closed once this far past it (game.js navCloseDoors)
  cacheMax: 512,
  /* MP-04-02b (game.js lifeThink, lifeDo; src/world.js SIM.NEEDS.safety) */
  fearR: 12,            // a hostile creature this close and in sight frightens (lifeDanger(e, 12))
  shout: .5,            // a fright from under this safety shouts the shelter line
  calm: .3,             // over this, still shaken: shelter
  safetyFall: 6,        // safety lost per game hour
  homeShelter: 45,      // home is the shelter if this close, else the nearest building of the town
  chatR: 3.5, hearChat: 16, hearSleep: 14, chatEvery: [25, 3, 13], zzzEvery: 7,
  /* 2026-12-23 (shared/folktalk.js) */
  replyS: 3,            // a neighbour answers a remark this many seconds later
  greetR: 5,            // a character this close to someone standing in the street, at home or at work gets a word
  greetLook: [6, 5],    // nobody that close: look again in 6 + (hash % 5) seconds
  greetEvery: [50, 40], // a word said: the next no sooner than 50 + (hash % 40) seconds later
  skyEvery: 10,         // the sky over a town is asked this often (seconds)
  /* MP-04-02c (townlife.js lifeSit, LIFE_SIT) */
  sitReach: 7.5 * 1.4,  // a chair this far (|dx| + |dy|) from where the patron stands at the hall
  sitAgain: 20,         // whether they sat or not, ask again this many seconds later
  sitOdds: 7,           // in ten: sit at all, by person, day and block
  sitBy: 45,            // seconds to reach the chair, else it is skipped by everyone for sitBad
  sitBad: 600,
  sitOn: .6,            // within this of the chair on arrival: sat down
  sitHours: [.8, .15, 7],   // game hours seated: .8 + (id % 7) × .15
  sitCool: .6,          // game hours before sitting again
  /* MP-04-02d (townlife.js LIFE_CARRY, lifeGather, SIM.decide's commit; abeerdoom-life.js ablDo 'haul') */
  carry: 8,             // hands full: off to the buyer
  strokeS: 6,           // a stroke (or a cast) every this many seconds at work
  nodeReach: 2.5,       // the rock face or tree worked is within this of where they stand
  sellStay: 20,         // seconds at the buyer after a sale before going back to work
  legDwell: [4, 4],     // a porter's leg: 4 + (hash % 4) seconds
  dropSay: 30,          // a porter's line at the market drop, at most this often
  /* MP-04-02f (src/mynoc-people.js mypDo) */
  fetchS: [10, 4],      // the apprentice's next leg: 10 + (hash % 4) seconds
  drillS: [4, 3],       // a recruit's next swing: 4 + (hash % 3) seconds
  musterS: 30, musterR: 8,   // the shift boss looks for his crew within 8 m every 30 s
  cartLoad: 24, cartForge: 10, forgeEvery: 600,   // the carter's load, what goes on to the forge yard and how often
  /* MP-04-02g (src/abeerdoom-life.js ablDo stroll, dock, tend, serve) */
  workDwell: [22, 9],   // seconds at a work stop: 22 + (hash % 9) × 2 (a stroll's is FOLK.dwell, 14-30 as offline)
  workStroke: [5, 4],   // a stroke at the quay, the border or the kitchen every 5 + (hash % 4) seconds
  spotSay: 40,          // arriving at a stop: one time in three a line, then none for this long
};
/* MP-04-02g: Abeerdoom's work at a place (ablDo): a stroke now and then, a few steps on to the next spot of the place */
const APART: Record<string, 1> = { social: 1, eat: 1, stroll: 1, wander: 1, home: 1, notice: 1, wait: 1, campfire: 1 };   // acts where a step aside changes nothing (never a bed, a rock face, a counter or a routine's own spot)
const ABL_WORK: Record<string, 'docked' | 'tended'> = { dock: 'docked', tend: 'tended', serve: 'tended' };
/* MP-04-02f: the acts that say their line once on arrival (mypDo: deliver, receive, … wash; handover) */
const ONCE: Record<string, 1> = { handover: 1, deliver: 1, receive: 1, parts: 1, notice: 1, lead: 1, feed: 1, survey: 1, tend: 1, inspect: 1, unload: 1, campfire: 1, wait: 1, cartwait: 1, wash: 1 };
/* what a gatherer's haul is (src/townlife.js LIFE_ITEM) */
const LIFE_ITEM: Record<string, string> = { miner: 'ore', woodcutter: 'pine', fisher: 'fish' };
/* Mynoc's ore piles (LIFE.stock.mynoc offline): the camp the miners fill, the weigh house's, the forge yard's */
export interface OrePiles { camp: number; ore: number; forge: number }

export function loadTownsfolk(repoRoot: string, worldHash?: string): TownsfolkData {
  const m = JSON.parse(fs.readFileSync(path.join(repoRoot, 'server', 'data', 'townsfolk.json'), 'utf8'));
  if (worldHash && m.world !== worldHash) throw new Error(`townsfolk.json was exported for world ${m.world}, the terrain is ${worldHash} — run python3 tools/export-world.py`);
  return checkTownsfolk(m);
}
/* the file is ours, but a hand edit or a bad export must stop the boot, not walk someone into the sea */
export function checkTownsfolk(m: any): TownsfolkData {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const spot = (p: unknown) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
  if (!m || m.format !== 1 || !Array.isArray(m.people)) throw new Error('townsfolk.json: not format 1');
  const ids = new Set<string>();
  for (const f of m.people) {
    if (!f || typeof f.id !== 'string' || ids.has(f.id) || typeof f.name !== 'string' || typeof f.role !== 'string' || typeof f.town !== 'string' || !spot(f.home)) throw new Error('townsfolk.json: bad person ' + (f && f.id));
    ids.add(f.id);
    if (!Array.isArray(f.blocks) || !f.blocks.length) throw new Error('townsfolk.json: ' + f.id + ' has no day');
    for (const b of f.blocks) if (!Array.isArray(b) || !num(b[0]) || !num(b[1]) || typeof b[2] !== 'string' || !Array.isArray(b[3]) || !b[3].length || !b[3].every(spot)) throw new Error('townsfolk.json: ' + f.id + ' has a bad block');
    if (f.out !== undefined && (!Array.isArray(f.out) || !f.out.every((i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < f.blocks.length))) throw new Error('townsfolk.json: ' + f.id + ' has bad blocks in the open');
    if (f.rain !== undefined && (!f.rain || (f.rain.act !== 'social' && f.rain.act !== 'home') || !Array.isArray(f.rain.spots) || !f.rain.spots.length || !f.rain.spots.every(spot))) throw new Error('townsfolk.json: ' + f.id + ' has a bad place for the rain');
    if (f.steps !== undefined && (!f.steps || typeof f.steps !== 'object' || Object.values(f.steps).some(l => !Array.isArray(l) || l.length < 2 || !l.every(spot)))) throw new Error('townsfolk.json: ' + f.id + ' has bad steps');
  }
  const shelters: Record<string, Spot[]> = {}, lines: Record<string, string[]> = {};
  if (m.shelters !== undefined) { if (!m.shelters || typeof m.shelters !== 'object') throw new Error('townsfolk.json: bad shelters');
    for (const [t, l] of Object.entries(m.shelters)) { if (!Array.isArray(l) || !l.every(spot)) throw new Error('townsfolk.json: bad shelters of ' + t); shelters[t] = l as Spot[]; } }
  if (m.lines !== undefined) { if (!m.lines || typeof m.lines !== 'object') throw new Error('townsfolk.json: bad lines');
    for (const [k, l] of Object.entries(m.lines)) { if (!Array.isArray(l) || !l.length || !l.every(t => typeof t === 'string' && t.length > 0 && t.length <= 200)) throw new Error('townsfolk.json: bad lines for ' + k); lines[k] = l as string[]; } }
  let seats: Seat[] = [];
  if (m.seats !== undefined) { if (!Array.isArray(m.seats) || !m.seats.every((c: unknown) => Array.isArray(c) && c.length === 4 && c.every(num))) throw new Error('townsfolk.json: bad seats'); seats = m.seats; }
  let storeys: Storey[] = [];
  if (m.storeys !== undefined) { if (!Array.isArray(m.storeys) || !m.storeys.every((st: any) => st && typeof st.id === 'string' && spot(st.foot) && spot(st.landing) && Array.isArray(st.box) && st.box.length === 4 && st.box.every(num) && st.box[0] < st.box[2] && st.box[1] < st.box[3])) throw new Error('townsfolk.json: bad storeys'); storeys = m.storeys; }
  const floor = (p: Spot) => storeys.findIndex(st => p[0] >= st.box[0] && p[0] < st.box[2] && p[1] >= st.box[1] && p[1] < st.box[3]);
  for (const st of storeys) if (floor(st.landing) < 0 || floor(st.foot) >= 0) throw new Error('townsfolk.json: the stair of ' + st.id + ' does not join the street to its floor');
  for (const f of m.people) for (const b of f.blocks) for (const p of b[3]) if (p[0] >= 2100 && p[0] <= 2600 && p[1] <= 120 && floor(p) < 0) throw new Error('townsfolk.json: ' + f.id + ' sleeps on no floor with a stair');
  return { world: m.world, build: m.build, people: m.people, shelters, lines, seats, storeys, trader: checkTrader(m.trader), ...((list: AdvData[]) => ({ adventurers: list, advTowns: checkAdvTowns(m.advTowns, list) }))(checkAdventurers(m.adventurers)), expeditions: checkExpeditions(m.expeditions), roadlife: checkRoadlife(m.roadlife), keepers: checkKeepers(m.keepers) };   // MP-04-01b: the travelling merchant; MP-04-02h: the keepers' routines
}

export interface Folk {
  kind: 'folk'; nid: number; realmId: string; s: { x: number; y: number; sect: number }; speed: number; changed: boolean; cell: number; slot: number;
  crowd?: MV.CrowdState;                // crowd steering (crowdDir), never saved
  d: FolkData;
  day: FolkBlock[];                     // the blocks of the day (d.blocks), and after them the hours spent out of the rain (rainB)
  bi: number; si: number;               // the block of the day (an index into day) and the stop within it
  act: string; doing: string;           // what the block is; what they are doing now ('walk' on the way, as game.js L.doing)
  goal: { x: number; y: number } | null;
  path: number[][] | null; wi: number; search: SimSearch | null; big: boolean; retried: boolean;
  dwellUntil: number; retryAt: number;
  prog: { t: number; d: number }; stuck: number; replans: number;
  opened: number[];                     // the doors this walker opened and has to close behind it
  sent: string;                         // act|doing as last told
  safety: number;                       // MP-04-02b: fright, 1 at a fresh one, falling by FOLK.safetyFall an hour (SIM.NEEDS.safety)
  chatAt: number; zzzAt: number;        // the next overhead line at a meal or gathering, and asleep
  reply: string; replyAt: number;       // 2026-12-23: the answer owed to a neighbour's remark, and when it is said
  rainB: number; wet: boolean;          // 2026-12-23: the index in day of the time under a roof when it rains (-1: none), and doing so now
  seat: number; seated: boolean;        // MP-04-02c: the chair taken (-1: none), and sitting on it
  seatBy: number; seatUntil: number; seatCool: number;
  carry: number; strokeAt: number; casts: number;   // MP-04-02d: the haul in hand (a porter: the crate), the next stroke, a fisher's casts
  haul: boolean; backAt: number;        // on a run to the buyer with full hands, and when to go back to work after the sale
  final: { x: number; y: number } | null; hop: Spot | null;   // MP-04-02e: walking to a stair, where they go on to once it is taken, and its other end
  leg: number; stepAt: number; said: number; forgedAt: number;   // MP-04-02f: a routine's leg and next step, the block whose line was said, the carter's last forge run
  /* 2026-12-17 (AI-04): waiting for a path (queued) or walking one; when the search joined the queue and was last given nodes, and
     how many it was given; the cache key of the path being walked (dropped from the cache if the walk sticks on it) */
  nav: 'idle' | 'queued' | 'walking'; qAt: number; qServed: number; qNodes: number; ckey: string;
}
/* a body for the interest grid, standing at home (MP-04-01b: the travelling merchant and his guard are folk too, server/src/world/merchant.ts) */
export function newFolk(nid: number, realmId: string, d: FolkData): Folk {
  return { kind: 'folk', nid, realmId, s: { x: d.home[0], y: d.home[1], sect: 2 }, speed: 0, changed: false, cell: -1, slot: -1, d,
    day: d.rain ? d.blocks.concat([[0, 0, d.rain.act, d.rain.spots]]) : d.blocks, bi: -1, si: 0, act: 'home', doing: 'home', goal: null, path: null, wi: 0, search: null, big: false, retried: false, dwellUntil: 0, retryAt: 0,
    prog: { t: 0, d: Infinity }, stuck: 0, replans: 0, opened: [], sent: '', safety: 0, chatAt: 0, zzzAt: 0, reply: '', replyAt: 0, rainB: d.rain ? d.blocks.length : -1, wet: false, seat: -1, seated: false, seatBy: 0, seatUntil: 0, seatCool: 0,
    carry: 0, strokeAt: 0, casts: 0, haul: false, backAt: 0, final: null, hop: null, leg: 0, stepAt: 0, said: -1, forgedAt: -Infinity,
    nav: 'idle', qAt: 0, qServed: 0, qNodes: 0, ckey: '' };
}
/* the creature that frightened a townsperson (MP-04-02b) */
export interface FolkThreat { nid: number; x: number; y: number }
/* crowd steering (2026-12-14; shared/movement.js crowdSteer, src/living.js crowdDir): the bodies within CROWD.look of a walker (the
   world's interest grid), into one reused buffer, and the way to step round them. skip: the nid of one body the walker means to reach
   (a creature's quarry), and whoever stands at the walker's goal (gx, gy; CROWD.atGoal: the one it walks up to), never stepped round; only: step round that kind of body alone (a creature on the hunt minds its packmates,
   not the people it might go for). Townsfolk, the road's passers-by and creatures use it; the record (crowd) is never saved. */
export interface CrowdBody { nid: number; kind: string; s: { x: number; y: number }; ghost?: boolean; hidden?: boolean; dead?: boolean }
export type NearFn = (realmId: string, x: number, y: number, r: number, fn: (b: CrowdBody) => void) => void;
const CROWD_BUF = new Float64Array(64);
export function crowdDir(near: NearFn | undefined, realmId: string, me: { nid: number; s: { x: number; y: number }; crowd?: MV.CrowdState }, ux: number, uy: number, dt: number, now: number, gx: number, gy: number, spd: number, skip = -1, only = ''): [number, number] {
  if (!near) return [ux, uy];
  const st = me.crowd; if (st && st.quiet !== undefined && now < st.quiet && !st.off) return [ux, uy];   // nobody was near a moment ago (MV.CROWD.quiet): a lone walker looks a few times a second, not every tick
  let n = 0; near(realmId, me.s.x, me.s.y, MV.crowdSeek(spd), b => { if (n >= 32 || b.nid === me.nid || b.nid === skip || b.kind === 'remains' || Math.hypot(b.s.x - gx, b.s.y - gy) < MV.CROWD.atGoal || (only && b.kind !== only) || b.ghost || b.hidden || b.dead) return; CROWD_BUF[2 * n] = b.s.x; CROWD_BUF[2 * n + 1] = b.s.y; n++; });
  if (!n && !(st && st.off)) { if (st) st.quiet = now + MV.CROWD.quiet; else me.crowd = { quiet: now + MV.CROWD.quiet }; return [ux, uy]; }
  return MV.crowdSteer(me.crowd || (me.crowd = {}), me.s.x, me.s.y, ux, uy, CROWD_BUF, n, now, dt, Math.hypot(gx - me.s.x, gy - me.s.y) - .6, spd);
}
import type { RoundCtx } from './walkround';
export interface FolkHost {
  now(): number; hour(): number; hourSeconds(): number; day(): number;   // world seconds, game hour, seconds in a game hour, the game day
  world(realmId: string): COL.World;    // the realm's walkable view (its doors, its fields)
  round?(realmId: string): RoundCtx;    // 2026-12-17 (stage 5): a walk round something in the way (walkround.ts), this tick's budget
  seen(realmId: string, x: number, y: number): boolean;   // can any character in the realm see this point
  nextNid(): number; place(f: Folk): void;
  door(realmId: string, i: number, open: boolean, f: Folk): boolean;   // open or close a door for a walker (false: refused)
  told(f: Folk, say?: string, swing?: boolean): void;    // what the person is doing changed, a line said overhead or a swing (MP-04-02f): tell those who see them
  danger(realmId: string, x: number, y: number, r: number): FolkThreat | null;   // MP-04-02b: the nearest creature in sight that would fight a citizen
  hears(realmId: string, x: number, y: number, r: number, seen?: boolean): boolean;   // MP-04-02b: a living character within r (seen: and not hidden, so a greeting never gives away someone in hiding)
  sky?(realmId: string, x: number, y: number): FT.Sky;   // 2026-12-23: the weather worth a word over this point ('' fair, or no weather known)
  stroke(realmId: string, x: number, y: number, skill: 'mining' | 'lumberjacking', r: number): boolean;   // MP-04-02d: one from a stocked node within r (false: none)
  piles?(): OrePiles | null;            // MP-04-01: Mynoc's piles, the market's stores for the town (else the realm keeps its own, unsaved)
  sold?(town: string, item: string, q: number): void;   // MP-04-01: a haul sold into the town's stores (townlife.js lifeSell)
  /* MP-04-01b, the travelling merchant (server/src/world/merchant.ts): his cargo onto a town's shelves, the build's prices, which
     item ids exist, his dice. Without prices there is no merchant. */
  deliver?(town: string, cargo: Cargo[]): number;
  prices?(): Record<string, number>;
  validItem?(id: string): boolean;
  rng?(): number;
  fight?: Partial<MerchantHost>;   // MP-04-01c: blows, deaths, the abandoned cargo and the raids (world.ts)
  adv?: AdvHost;                    // MP-04-04d: the wandering adventurers (world.ts); without it there are none
  road?: RoadHost;                  // Living World part 2: bards, criers and encounters (world.ts); without it there are none
  near?: NearFn;                    // 2026-12-14: bodies near a point (crowd steering); without it walkers walk through each other, as before
}

/* the tile search's view of the ground: standable tile centres and free steps, cached per tile (game.js navStatic / navCanStep),
   on the ground as exported (every door open). One per ground, shared by every realm. */
export class Ground {
  private pass: Uint8Array; private edge: Uint8Array; private edgeOk: Uint8Array;
  constructor(readonly w: COL.World) { const n = w.W * w.H; this.pass = new Uint8Array(n); this.edge = new Uint8Array(n); this.edgeOk = new Uint8Array(n); }
  passable = (x: number, y: number) => {
    const w = this.w; if (x < 0 || y < 0 || x >= w.W || y >= w.H) return false;
    const k = y * w.W + x, v = this.pass[k]; if (v) return v === 1;
    const ok = COL.canStand(w, x + .5, y + .5); this.pass[k] = ok ? 1 : 2; return ok;
  };
  free(ax: number, ay: number, bx: number, by: number) {   // the body can go straight from a to b (sampled, as game.js segFree)
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6));
    for (let i = 1; i <= n; i++) if (!COL.canStand(this.w, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  }
  canStep = (x: number, y: number, nx: number, ny: number) => {
    const t = (ny - y + 1) * 3 + nx - x + 1, k = y * this.w.W + x, bit = 1 << (t > 4 ? t - 1 : t);   // eight directions, eight bits
    if (!(this.edge[k] & bit)) {
      const ok = this.free(x + .5, y + .5, nx + .5, ny + .5); this.edge[k] |= bit; if (ok) this.edgeOk[k] |= bit;
      /* tick cost (2026-12-23): the step back crosses the same points, so between two standable tiles it has the same answer: half the
         line tests of a search over new ground (tests/server/unit/gridsearch.test.ts checks it on the world) */
      const kb = ny * this.w.W + nx; if (this.pass[k] === 1 && this.pass[kb] === 1) { const back = 1 << (t > 4 ? 8 - t : 7 - t); this.edge[kb] |= back; if (ok) this.edgeOk[kb] |= back; }
    }
    return !!(this.edgeOk[k] & bit);
  };
  clear = (ax: number, ay: number, bx: number, by: number) => this.free(ax + .5, ay + .5, bx + .5, by + .5);
  /* the nearest tile whose centre one can stand on and walk to straight from (x, y), within r (game.js navSnap): a path starts and
     ends on open ground, not in the corner between a bed and a wall */
  snap(x: number, y: number, r = 3): [number, number] {
    const fx = Math.floor(x), fy = Math.floor(y); if (this.passable(fx, fy)) return [fx, fy];
    for (let k = 1; k <= r; k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === k && this.passable(fx + dx, fy + dy) && this.free(x, y, fx + dx + .5, fy + dy + .5)) return [fx + dx, fy + dy];
    return [fx, fy];
  }
}
const grounds = new WeakMap<COL.World, Ground>();
export const groundOf = (w: COL.World) => { let g = grounds.get(w); if (!g) grounds.set(w, g = new Ground(w)); return g; };
const hashOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;
/* string-pull a tile path into few waypoints, as SIM.smoothPath, but looking at most SMOOTH_AHEAD tiles ahead from each corner: the
   game's version tries every later point from each corner, which on a 300-tile walk round Abeerdoom's river is tens of thousands
   of swept checks in one tick; a corner every 24 tiles at most changes nothing a player can see */
const SMOOTH_AHEAD = 24;
export function smooth(path: number[][], clear: (ax: number, ay: number, bx: number, by: number) => boolean) {
  if (path.length < 3) return path.slice(); const out = [path[0]]; let i = 0;
  while (i < path.length - 1) { let j = Math.min(path.length - 1, i + SMOOTH_AHEAD); while (j > i + 1 && !clear(path[i][0], path[i][1], path[j][0], path[j][1])) j--; out.push(path[j]); i = j; }
  return out;
}

export class Townsfolk {
  readonly list: Folk[] = [];
  readonly byNid = new Map<number, Folk>();
  private ground: Ground;
  private cache = new Map<string, number[][]>();
  private left = 0; private until = 0;   // this tick's search budget: nodes, and the time it ends
  private tick = 0;
  stats = { walks: 0, jumps: 0, searches: 0, cached: 0, failed: 0, gaveUp: 0, doors: 0, walking: 0, frights: 0, sheltering: 0, lines: 0, greets: 0, exchanges: 0, rained: 0, sat: 0, seated: 0, strokes: 0, hauls: 0, sold: 0, crates: 0, stairs: 0,
    fetches: 0, swings: 0, musters: 0, loads: 0, weighed: 0, forged: 0, docked: 0, tended: 0,
    /* 2026-12-17 (AI-04) navigation telemetry: walkers waiting for a path now, the oldest wait now and the longest any of them has gone
       without nodes, waits (s, enqueue to a finished search) over the last FOLK.waits searches, nodes a finished search took, searches
       cancelled before they finished, cached paths dropped because a walk stuck on them, walkers stuck now (two windows or more) */
    pending: 0, queueAgeMax: 0, starveMax: 0, starvePeak: 0, waitP50: 0, waitP95: 0, waitP99: 0, waitMax: 0, nodesAvg: 0, cancelled: 0, staleRoutes: 0, stuckNow: 0, shared: 0, nodes: 0, searchMs: 0, fullTicks: 0, timeTicks: 0 };
  private queue: Folk[] = []; private cursor = 0; private inflight = new Map<string, SimSearch>();   // 2026-12-17 (AI-04): walkers waiting on a search, served round-robin; a search under way by its route key, shared
  private waits: number[] = []; private nodesDone: number[] = [];
  readonly ore: OrePiles;   // MP-04-02f: Mynoc's ore piles in this realm (MP-04-01: the market's stores for Mynoc, saved with it)
  private seatOcc: Int32Array; private seatBad: Float64Array;   // MP-04-02c: who has each chair (nid, 0 free), and until when nobody tries it
  private lastHour = -1;
  /* 2026-12-23: per town, the sky (asked every FOLK.skyEvery seconds at the town's first shelter), and its news and until when */
  private towns = new Map<string, { at: Spot | null; sky: FT.Sky; skyAt: number; rainFrom: number; rainTo: number; news: FT.News; newsUntil: number; said?: string[] }>();
  readonly merchant: Merchant | null = null;   // MP-04-01b: Tobin and Hale on the cart road (not in list: their own walk)
  readonly adventurers: Adventurers | null = null;   // MP-04-04d: the wandering adventurers (not in list: their own walk)
  readonly roadlife: Roadlife | null = null;   // Living World part 2: bards, criers and the road's passers-by (not in list: their own walk)

  constructor(readonly realmId: string, base: COL.World, private data: TownsfolkData, private SIM: SimApi, private host: FolkHost, private walk: number) {
    this.ground = groundOf(base);
    this.ore = (host.piles && host.piles()) || { camp: 0, ore: 0, forge: 0 };
    this.seatOcc = new Int32Array(data.seats.length); this.seatBad = new Float64Array(data.seats.length);
    const hour = host.hour();
    for (const d of data.people) {
      const f = newFolk(host.nextNid(), realmId, d);
      const b = this.blockAt(f, hour);
      if (b >= 0) { f.bi = b; f.si = this.firstStop(f, b); const p = this.stop(f); this.put(f, p[0], p[1]); f.act = f.doing = d.blocks[b][2]; f.sent = f.act + '|' + f.doing; f.dwellUntil = host.now() + this.dwellOf(f); }
      else this.put(f, d.home[0], d.home[1]);
      this.list.push(f); this.byNid.set(f.nid, f); host.place(f);
    }
    if (data.trader && host.prices) {
      const H = host, m = new Merchant(realmId, data.trader, SIM, { now: H.now, hour: H.hour, hourSeconds: H.hourSeconds, world: H.world, nextNid: H.nextNid, place: H.place, told: (f, say) => H.told(f, say), round: H.round,
        danger: H.danger, hears: H.hears, deliver: H.deliver, prices: H.prices!, validItem: H.validItem || (() => true), seen: H.seen, ...(H.fight || {}) }, walk / FOLK.pace, H.rng || (() => .5));
      this.merchant = m; for (const f of m.bodies) { this.byNid.set(f.nid, f); host.place(f); }
    }
    if (data.adventurers && data.adventurers.length && host.adv) {
      const A = new Adventurers(realmId, data.adventurers, SIM, host.adv, walk / FOLK.pace, host.adv.rng, data.advTowns || null, data.expeditions || null);
      this.adventurers = A; for (const f of A.bodies) { this.byNid.set(f.nid, f); host.place(f); }
    }
    if (data.roadlife && host.road) {   // Living World part 2: its bodies come and go (the passers-by), so they join byNid as they are placed
      const R = host.road, by = this.byNid;
      this.roadlife = new Roadlife(realmId, data.roadlife, Object.assign({ near: host.near }, R, { place: (f: Folk) => { by.set(f.nid, f); R.place(f); }, unplace: (f: Folk) => { by.delete(f.nid); R.unplace(f); } }), walk / FOLK.pace, { G: this.ground, SIM });   // 2026-12-14: the passers-by walk on the townsfolk's ground and search
    }
  }
  private townOf(town: string) { let t = this.towns.get(town); if (!t) { const s = this.shelters(town); t = { at: s.length ? s[0] : null, sky: '', skyAt: -Infinity, rainFrom: 0, rainTo: -Infinity, news: '', newsUntil: 0 }; this.towns.set(town, t); } return t; }
  /* the sky over a town, asked of the host at most every FOLK.skyEvery seconds */
  skyOf(town: string, now: number): FT.Sky {
    const t = this.townOf(town);
    if (now - t.skyAt >= FOLK.skyEvery) { t.skyAt = now; t.sky = t.at && this.host.sky ? this.host.sky(this.realmId, t.at[0], t.at[1]) : ''; FT.rainStep(t, t.sky, now); }
    return t.sky;
  }
  /* is this block left for a roof just now? */
  private rainy(f: Folk, b: number, now: number) {
    if (f.rainB < 0 || !FT.RAIN_OUT[f.d.blocks[b][2]] || !f.d.out || !f.d.out.includes(b)) return false;
    this.skyOf(f.d.town, now); return FT.inRain(this.townOf(f.d.town), now, hashOf(f.d.id));
  }
  /* something the town will talk about for a while (a fright here; a crime seen: world.ts witnessed) */
  news(town: string, kind: FT.News) { const t = this.townOf(town); t.news = kind; t.newsUntil = this.host.now() + FT.NEWS_S; }
  private ctx(f: Folk, now: number): FT.TalkCtx {
    const t = this.townOf(f.d.town); if (t.news && now >= t.newsUntil) t.news = '';
    return { act: f.act, hour: this.host.hour(), sky: this.skyOf(f.d.town, now), town: f.d.town, news: t.news, roof: f.wet || !(f.d.out && f.d.out.includes(f.bi)) };
  }
  private blockAt(f: Folk, hour: number) { const b = this.SIM.scheduleAt(f.d.blocks, hour); return b ? b.i : -1; }
  private firstStop(f: Folk, b: number) { const n = f.day[b][3].length; return n > 1 ? hashOf(f.d.id + ':' + b + ':' + Math.floor(this.host.now() / 60)) % n : 0; }
  private stop(f: Folk): Spot { const s = f.day[f.bi][3]; return s[f.si % s.length]; }
  private dwellOf(f: Folk) {
    if (this.round(f)) return FOLK.legDwell[0] + hashOf(f.d.id) % FOLK.legDwell[1];
    if (this.ablWork(f)) return FOLK.workDwell[0] + (hashOf(f.d.id + f.si) % FOLK.workDwell[1]) * 2;   // MP-04-02g
    return FOLK.dwell[0] + hashOf(f.d.id + f.si) % (FOLK.dwell[1] - FOLK.dwell[0] + 1);
  }
  private ablWork(f: Folk) { return f.d.town === 'abeerdoom' && !!ABL_WORK[f.act]; }
  private wandering(f: Folk) { return f.bi >= 0 && f.day[f.bi][3].length > 1 && !f.haul; }
  private round(f: Folk) { return f.act === 'haul' && f.bi >= 0 && f.day[f.bi][3].length > 1; }   // MP-04-02d: a porter's round, its stops in order
  /* stand at a point (a free spot near it if the realm's doors or fields are in the way) */
  private put(f: Folk, x: number, y: number) {
    const w = this.host.world(this.realmId);
    if (!COL.canStand(w, x, y)) { const n = COL.nearestStand(w, x, y, 3); if (n) { x = n.x; y = n.y; } }
    f.s.x = x; f.s.y = y; f.changed = true;
  }
  private setDoing(f: Folk, doing: string) { f.doing = doing; this.tell(f); }
  private tell(f: Folk) { const k = f.act + '|' + f.doing + (f.seated ? '|sit' : '') + (f.d.prof === 'carter' ? '|' + f.carry : ''); if (k !== f.sent) { f.sent = k; this.host.told(f); } }   // once per change of either (the carter's load too)

  /* one tick: searches run within the budget, walkers walk; once a second everyone checks the clock */
  step(dt: number) {
    this.tick++; this.left = FOLK.budget; this.until = performance.now() + FOLK.budgetMs; let walking = 0, pending = 0, stuck = 0;
    this.serve();
    for (const f of this.list) {
      f.changed = false; const sp = f.speed;
      if (f.goal) { if (f.search) pending++; else walking++; if (f.stuck >= 2) stuck++; this.walkStep(f, dt); }
      else if (f.opened.length) this.closeDoors(f, 0);
      if (!f.goal) f.speed = 0;
      if (f.speed !== sp) f.changed = true;
    }
    this.stats.walking = walking; this.stats.pending = pending; this.stats.stuckNow = stuck;
    if (this.merchant) this.merchant.step(dt);   // MP-04-01b
    if (this.adventurers) this.adventurers.step(dt);   // MP-04-04d
    if (this.roadlife) this.roadlife.step(dt);   // Living World part 2 (its own once-a-second think)
    if (this.tick % FOLK.thinkTicks === 0) { this.telemetry(); this.think(); if (this.merchant) this.merchant.think(); }
    if (this.adventurers && this.tick % FOLK.thinkTicks === 14) { this.adventurers.think(); this.adventurers.settleAll(); }   // tick cost (2026-12-23): a tick of their own, not the townsfolk's
  }
  /* 2026-12-17 (AI-04): the tick's search budget, shared round-robin over the walkers waiting on a search, FOLK.quantum nodes each,
     from where the last tick stopped. A walker whose search is gone (a new goal, a jump, a fright) leaves the queue when it comes up. */
  private serve() {
    const Q = this.queue, now = this.host.now(), left0 = this.left; if (!Q.length) return;
    const t0 = performance.now(), until = this.until, fairUntil = t0 + (until - t0) * FOLK.fairPart, fairLeft = Math.floor(this.left * FOLK.fairPart);
    /* first, the fair round: the fair part of the budget spread over everyone waiting, from where the last tick stopped (each a
       little when many wait; nobody goes long without nodes) */
    let i = this.cursor, spent = 0, served = 0; const share = Math.max(FOLK.minShare, Math.min(FOLK.quantum, Math.floor(fairLeft / Q.length)));
    const need = Math.ceil(Q.length / FOLK.roundTicks), hard = until + FOLK.graceMs;   // at least this many served a tick, whatever the clock says: the whole queue within roundTicks
    while (Q.length && this.left > 0 && ((spent < fairLeft && performance.now() < fairUntil) || (served < need && performance.now() < hard))) {
      if (i >= Q.length) i = 0;
      const f = Q[i]; if (this.drop(Q, i, f)) continue;
      const mine = served < need ? Math.min(FOLK.minShare, this.left) : Math.min(share, this.left), used = this.give(f, mine, served < need ? hard : fairUntil); spent += used; served++;
      if (f.search!.status !== 'running') { Q.splice(i, 1); this.done(f, now); continue; }   // walkStep takes the path (or the failure) this tick
      i++;
    }
    this.cursor = Q.length ? i % Q.length : 0;
    /* then the rest to the shortest walk waiting (its search is the likeliest to finish soon): most walkers, whose trips are short,
       set out in a second or two while the long walks across the city still get their fair share */
    while (Q.length && this.left > 0 && performance.now() < until) {
      for (let k = Q.length - 1; k >= 0; k--) this.drop(Q, k, Q[k]);   // gone or over: out first (the indices below stay put)
      let bi = -1, bd = Infinity;
      for (let k = 0; k < Q.length; k++) { const f = Q[k], g = f.goal!, d = Math.abs(g.x - f.s.x) + Math.abs(g.y - f.s.y); if (d < bd) { bd = d; bi = k; } }
      if (bi < 0) break;
      const f = Q[bi]; this.give(f, this.left, until);
      if (f.search!.status !== 'running') { Q.splice(bi, 1); this.done(f, now); } else break;   // the budget or the time ran out on it
    }
    if (this.cursor >= Q.length) this.cursor = 0;
    this.stats.nodes += left0 - this.left; this.stats.searchMs += performance.now() - t0; if (this.left <= 0) this.stats.fullTicks++; else if (Q.length) this.stats.timeTicks++;   // the budget's use: nodes, time, ticks it ran out by nodes or by time
  }
  /* a queued walker whose search is gone or over leaves the queue (true) */
  private drop(Q: Folk[], i: number, f: Folk) {
    const S = f.search; if (S && S.status === 'running' && f.nav === 'queued') return false;
    Q.splice(i, 1); if (f.nav === 'queued' && !S) { f.nav = 'idle'; this.stats.cancelled++; } return true;
  }
  /* up to n nodes of f's search, in slices, before `until`; the nodes used */
  private give(f: Folk, n: number, until: number) {
    const S = f.search!; let q = n, st: string = S.status, used = 0;
    while (st === 'running' && q > 0 && performance.now() < until) { const before = S.expanded; st = S.step(Math.min(FOLK.slice, q)); const u = Math.max(1, S.expanded - before); q -= u; used += u; }
    this.left -= used; f.qNodes += used; f.qServed = this.host.now(); return used;
  }
  private done(f: Folk, now: number) {
    f.nav = 'walking'; for (const [k, S] of this.inflight) if (S === f.search) { this.inflight.delete(k); break; } const W = FOLK.waits;
    this.waits.push(now - f.qAt); if (this.waits.length > W) this.waits.shift();
    this.nodesDone.push(f.qNodes); if (this.nodesDone.length > W) this.nodesDone.shift();
  }
  /* once a second: the queue's state now and the waits of the last finished searches (stats) */
  private telemetry() {
    const now = this.host.now(); let age = 0, starve = 0, n = 0;
    if (this.inflight.size) { const held = new Set(this.queue.map(f => f.search)); for (const [k, S] of this.inflight) if (!held.has(S)) this.inflight.delete(k); }   // nobody waits on it any more
    for (const f of this.queue) if (f.nav === 'queued' && f.search) { n++; age = Math.max(age, now - f.qAt); starve = Math.max(starve, now - f.qServed); }
    const w = this.waits.slice().sort((a, b) => a - b), q = (p: number) => w.length ? Math.round(w[Math.min(w.length - 1, Math.floor(w.length * p))] * 100) / 100 : 0;
    Object.assign(this.stats, { pending: n, queueAgeMax: Math.round(age * 100) / 100, starveMax: Math.round(starve * 100) / 100, starvePeak: Math.max(this.stats.starvePeak, Math.round(starve * 100) / 100), waitP50: q(.5), waitP95: q(.95), waitP99: q(.99), waitMax: w.length ? Math.round(w[w.length - 1] * 100) / 100 : 0,
      nodesAvg: this.nodesDone.length ? Math.round(this.nodesDone.reduce((a, b) => a + b, 0) / this.nodesDone.length) : 0 });
  }
  /* the queue, for tests and the metrics: walkers waiting, the oldest wait and the longest without nodes now (s) */
  queueState() { const now = this.host.now(); let age = 0, starve = 0, n = 0; for (const f of this.queue) if (f.nav === 'queued' && f.search) { n++; age = Math.max(age, now - f.qAt); starve = Math.max(starve, now - f.qServed); } return { n, age, starve }; }
  /* the schedule: a new block, the next wandering stop, a walk that gave up and is due again; before it, danger (MP-04-02b) */
  think() {
    const hour = this.host.hour(), now = this.host.now();
    let gone = this.lastHour < 0 ? 0 : hour - this.lastHour; if (gone < 0) gone += 24; this.lastHour = hour;
    const fall = FOLK.safetyFall * gone; let sheltering = 0;
    for (const f of this.list) {
      let b = this.blockAt(f, hour); if (b < 0) continue;
      if (f.reply && now >= f.replyAt) { const t = f.reply; f.reply = ''; if (!f.goal && f.act !== 'shelter') this.say(f, t); }   // the answer to a neighbour's remark
      if (f.safety > 0) f.safety = Math.max(0, f.safety - fall);
      if (this.host.danger(this.realmId, f.s.x, f.s.y, FOLK.fearR)) {   // game.js lifeThink: a creature in sight
        if (f.safety < FOLK.shout) { this.stats.frights++; this.news(f.d.town, 'beast'); this.say(f, this.line('shelter', f, now)); }
        f.safety = 1;
      }
      if (f.safety > FOLK.calm) {   // still shaken: to shelter, whatever the hour says (a forced choice in SIM.decide)
        sheltering++;
        if (f.act !== 'shelter') { this.shelter(f); continue; }
        if (f.goal) { if (this.unseen(f)) this.jump(f, f.goal!.x, f.goal!.y); continue; }
        if (f.retryAt > 0 && now >= f.retryAt) { f.retryAt = 0; this.shelter(f); }
        continue;
      }
      if (f.act === 'shelter') f.bi = -1;   // calm again: back to the hour's block
      if (this.rainy(f, b, now)) {   // 2026-12-23: a stroll in the rain is spent under a roof
        b = f.rainB;
        if (!f.wet) { f.wet = true; this.stats.rained++; if (f.bi >= 0 && this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) this.say(f, FT.fresh(this.townOf(f.d.town), k => FT.rainCry(k, f.day[b][2] === 'social'), hashOf(f.d.id) + Math.floor(now))); }
      } else f.wet = false;
      if (b !== f.bi) {
        this.stand(f, now, false); f.haul = false; f.bi = b; f.si = this.firstStop(f, b); f.act = f.day[b][2];
        this.go(f); this.tell(f); this.mealSeat(f, now); continue;   // there at once (unseen): a chair now, as a restart would find them
      }
      if (f.goal) {
        if (f.seat >= 0 && !f.seated && now > f.seatBy) { this.seatBad[f.seat] = now + FOLK.sitBad; this.stand(f, now, false); this.go(f); continue; }   // the chair is out of reach: skipped for ten minutes
        if (this.unseen(f)) this.jump(f, f.goal!.x, f.goal!.y); continue; }   // nobody watches any more: there
      if (f.seated && now > f.seatUntil) { this.stand(f, now, true); this.go(f); continue; }   // up again, back to the block's place
      if (this.mealSeat(f, now)) continue;
      if (f.haul) {   // MP-04-02d: on a run to the buyer
        if (now >= f.backAt) { f.haul = false; f.act = f.day[b][2]; this.go(f); this.tell(f); }   // sold: back to work
        else if (f.retryAt > 0 && now >= f.retryAt) { f.retryAt = 0; const p = this.buyerOf(f)!; this.goTo(f, p[0], p[1]); }   // a walk that gave up, again
        continue;
      }
      if (this.work(f, now)) continue;
      if (this.routine(f, now)) continue;
      if (this.wandering(f) && !f.seated && now >= f.dwellUntil) { f.si = (f.si + 1) % f.day[b][3].length; this.go(f); continue; }
      if (now >= f.retryAt && f.retryAt > 0) { f.retryAt = 0; this.go(f); continue; }
      if (!f.goal) this.chatter(f, now);
    }
    this.stats.sheltering = sheltering; let seated = 0; for (const f of this.list) if (f.seated) seated++; this.stats.seated = seated;
  }
  /* MP-04-02b, game.js lifePlace 'shelter': home if it is near, else the nearest building of the town; a few steps apart there */
  private shelterOf(f: Folk): Spot {
    const h = f.d.home; if (Math.hypot(h[0] - f.s.x, h[1] - f.s.y) < FOLK.homeShelter) return h;
    let best: Spot | null = null, bd = Infinity;
    for (const p of this.shelters(f.d.town)) { const d = Math.hypot(p[0] - f.s.x, p[1] - f.s.y); if (d < bd) { bd = d; best = p; } }
    if (!best) return h;
    const a = (hashOf(f.d.id) % 8) * Math.PI / 4, x = best[0] + Math.cos(a) * .8, y = best[1] + Math.sin(a) * .8;
    return COL.canStand(this.host.world(this.realmId), x, y) && this.ground.free(best[0], best[1], x, y) ? [x, y] : best;
  }
  private shelters(town: string) { return this.data.shelters[town] || []; }
  private shelter(f: Folk) { this.stand(f, this.host.now(), false); f.haul = false; f.act = 'shelter'; const [x, y] = this.shelterOf(f); this.goTo(f, x, y); this.tell(f); }
  /* game.js lifeDo: a word at a meal or the evening's gathering with someone at the same thing near; asleep, Zzz; only in earshot */
  private chatter(f: Folk, now: number) {
    const act = f.act;
    if (act === 'sleep' && f.doing === 'sleep') {
      if (now >= f.zzzAt && this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearSleep)) { f.zzzAt = now + FOLK.zzzEvery; this.say(f, this.line('sleep', f, now)); }
      return;
    }
    if (f.doing !== act || now < f.chatAt) return;
    const h = hashOf(f.d.id);
    if (act !== 'social' && act !== 'eat') {   // 2026-12-23: a word to a character who comes close to someone in the street, at home or at work
      if (!FT.GREET_ACTS[act] || f.reply) return;
      if (!this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.greetR, true)) { f.chatAt = now + FOLK.greetLook[0] + h % FOLK.greetLook[1]; return; }
      f.chatAt = now + FOLK.greetEvery[0] + h % FOLK.greetEvery[1]; this.stats.greets++;
      const c = this.ctx(f, now), n = h + Math.floor(now);
      this.say(f, FT.fresh(this.townOf(f.d.town), k => (n % 3 ? '' : FT.line(c, k)) || FT.greet(c, k), n));   // two times in three a greeting, else a remark
      return;
    }
    const [base, step, mod] = FOLK.chatEvery; f.chatAt = now + base + (h % mod) * step;
    if (!this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) return;
    const o = this.list.find(o => o !== f && !o.goal && o.doing === act && Math.hypot(o.s.x - f.s.x, o.s.y - f.s.y) < FOLK.chatR);
    if (!o) return;
    if (!f.seated) { f.s.sect = MV.facing(f.s.sect, o.s.x - f.s.x, o.s.y - f.s.y) ?? f.s.sect; f.changed = true; }   // seated, they keep facing the table
    const c = this.ctx(f, now), n = h + Math.floor(now), T = this.townOf(f.d.town), pair = o.reply ? null : FT.fresh(T, k => FT.exchange(c, k), n);
    if (pair) { this.say(f, pair[0]); o.reply = pair[1]; o.replyAt = now + FOLK.replyS; o.chatAt = Math.max(o.chatAt, now + FOLK.replyS + 8); this.stats.exchanges++; }   // the neighbour answers, and says nothing else meanwhile
    else this.say(f, FT.fresh(T, k => FT.line(c, k), n) || this.line(act, f, now));
  }
  /* MP-04-02c, townlife.js lifeSit: arrived at a meal or the evening's gathering, about seven in ten (by person, day and block) take
     the free chair that suits them near where they stand and walk to it; the rest stay standing. Asked every 20 s at most. */
  private mealSeat(f: Folk, now: number) { return !f.goal && !f.seated && f.seat < 0 && (f.act === 'eat' || f.act === 'social') && f.doing === f.act && now >= f.seatCool && this.sit(f, now); }
  private sit(f: Folk, now: number) {
    f.seatCool = now + FOLK.sitAgain;
    const seats = this.data.seats; if (!seats.length) return false;
    const day = this.host.day();
    if (hashOf(f.d.id + ':' + day + ':' + f.bi) % 10 >= FOLK.sitOdds) return false;
    const w = this.host.world(this.realmId), h = hashOf(f.d.id); let best = -1, bs = Infinity;
    for (let i = 0; i < seats.length; i++) {
      const c = seats[i]; if (this.seatOcc[i] || this.seatBad[i] > now) continue;
      const d = Math.abs(c[0] - f.s.x) + Math.abs(c[1] - f.s.y); if (d > FOLK.sitReach) continue;
      const sc = d + ((h * 7 + i * 13) % 50) / 10; if (sc < bs && COL.canStand(w, c[0], c[1])) { bs = sc; best = i; }
    }
    if (best < 0) return false;
    this.seatOcc[best] = f.nid; f.seat = best; f.seatBy = now + FOLK.sitBy; this.stats.sat++;
    this.goTo(f, seats[best][0], seats[best][1]); return true;
  }
  /* on the chair: exactly there, facing the table, for about an hour of game time */
  private sitDown(f: Folk) {
    const c = this.data.seats[f.seat], now = this.host.now(), sph = this.host.hourSeconds(), [a, b, m] = FOLK.sitHours;
    if (Math.hypot(c[0] - f.s.x, c[1] - f.s.y) > FOLK.sitOn) { this.seatBad[f.seat] = now + FOLK.sitBad; this.stand(f, now, false); return; }   // stopped short (stuck): skip that chair
    f.s.x = c[0]; f.s.y = c[1]; f.s.sect = MV.facing(f.s.sect, c[2] - c[0], c[3] - c[1]) ?? f.s.sect; f.changed = true; this.host.place(f);
    f.seated = true; f.seatUntil = now + sph * (a + (hashOf(f.d.id) % m) * b);
  }
  /* off the chair (time's up, a new block, a fright): free it; after a sitting, not again for a while */
  private stand(f: Folk, now: number, sat: boolean) {
    if (f.seat < 0) return;
    if (this.seatOcc[f.seat] === f.nid) this.seatOcc[f.seat] = 0;
    f.seat = -1; f.seated = false; f.seatCool = sat ? now + this.host.hourSeconds() * FOLK.sitCool : 0;
  }

  /* MP-04-02d, townlife.js lifeGather: at work in a gather block, a stroke every 6 s from the rock face or tree beside them (the
     realm's own nodes: an empty one gives nothing until it refills), a fish every other cast; with full hands, to the buyer */
  private work(f: Folk, now: number) {
    if (f.act !== 'gather' || f.doing !== 'gather' || now < f.strokeAt) return false;
    f.strokeAt = now + FOLK.strokeS;
    if (f.carry < FOLK.carry) {
      if (f.d.prof === 'fisher') { if (++f.casts % 2 === 0) { f.carry++; this.stats.strokes++; } }
      else { const sk = f.d.prof === 'woodcutter' ? 'lumberjacking' : 'mining'; if (this.host.stroke(this.realmId, f.s.x, f.s.y, sk, FOLK.nodeReach)) { f.carry++; this.stats.strokes++; } }
    }
    if (f.carry < FOLK.carry) return false;
    const buyer = this.buyerOf(f); if (!buyer) return false;   // nobody to sell to: they wait with full hands until the trade block
    f.haul = true; f.backAt = Infinity; f.act = 'trade'; this.stats.hauls++; this.goTo(f, buyer[0], buyer[1]); this.tell(f); return true;
  }
  /* MP-04-02f (mypDo): what happens at the block's place over time. Only what someone could see is done: unseen, nobody would know */
  private routine(f: Folk, now: number) {
    if (f.goal || f.doing !== f.act) return false;
    const h = hashOf(f.d.id);
    switch (f.act) {
      case 'fetch': {   // the apprentice between the rack and the hearth
        const l = f.d.steps && f.d.steps.fetch; if (!l) return false;
        if (now < f.stepAt) return true; f.stepAt = now + FOLK.fetchS[0] + h % FOLK.fetchS[1];
        if (!this.host.seen(this.realmId, f.s.x, f.s.y)) return true;
        f.leg = (f.leg + 1) % l.length; this.stats.fetches++; this.goTo(f, l[f.leg][0], l[f.leg][1]); return true;
      }
      case 'drill': {   // a swing at the practice target
        if (now < f.stepAt) return true; f.stepAt = now + FOLK.drillS[0] + h % FOLK.drillS[1];
        if (this.host.seen(this.realmId, f.s.x, f.s.y)) { this.stats.swings++; this.host.told(f, undefined, true); }
        return true;
      }
      case 'dock': case 'tend': case 'serve': {   // MP-04-02g (ablDo): Abeerdoom's dockers, gardener, grooms and scullion at work, a stroke now and then
        if (f.d.town !== 'abeerdoom' || now < f.stepAt) return false;
        f.stepAt = now + FOLK.workStroke[0] + h % FOLK.workStroke[1];
        if (this.host.seen(this.realmId, f.s.x, f.s.y)) { this.stats[ABL_WORK[f.act]]++; this.host.told(f, undefined, true); }
        return false;   // and on to the next spot of the place when the stop's time is up, as a stroll
      }
      case 'muster': {   // the shift boss calls it when his crew stands with him
        if (f.d.prof !== 'shiftboss' || now < f.stepAt) return f.d.prof === 'shiftboss';
        f.stepAt = now + FOLK.musterS;
        const crew = this.list.some(o => o !== f && !o.goal && o.act === 'muster' && Math.hypot(o.s.x - f.s.x, o.s.y - f.s.y) < FOLK.musterR);
        if (crew) { this.stats.musters++; if (this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) this.say(f, this.line('mustercall', f, now)); }
        return true;
      }
    }
    return false;
  }
  /* MP-04-02f: arrived for a block, Mynoc's ore runs and the one-off lines (mypDo cartload, cartweigh, cartforge; deliver …) */
  private mynoc(f: Folk, now: number) {
    const P = this.ore;
    if (f.d.prof === 'carter') {
      if (f.act === 'cartload') { const n = Math.min(P.camp, FOLK.cartLoad - f.carry); if (n > 0) { P.camp -= n; f.carry += n; this.stats.loads++; } }
      else if (f.act === 'cartweigh' && f.carry > 0) { P.ore += f.carry; this.stats.weighed += f.carry; f.carry = 0; }
      else if (f.act === 'cartforge' && now - f.forgedAt >= FOLK.forgeEvery) { f.forgedAt = now; const n = Math.min(P.ore, FOLK.cartForge); P.ore -= n; P.forge += n; this.stats.forged += n; }
      this.tell(f);   // the cart's load, if it changed
    }
    const key = this.host.day() * 64 + f.bi;
    if (ONCE[f.act] && f.said !== key) {   // once a block a day, as offline (L.didAct)
      f.said = key; if (this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) this.say(f, this.line(f.act, f, now));
    }
  }
  /* the buyer: where the person's own 'trade' block takes them (townlife.js lifeBuyer, exported) */
  private buyerOf(f: Folk): Spot | null { for (const b of f.d.blocks) if (b[2] === 'trade') return b[3][0]; return null; }
  /* arrived: a sale at the buyer (townlife.js lifeSell), a porter's leg (abeerdoom-life.js ablDo 'haul') */
  private there(f: Folk) {
    const now = this.host.now();
    if (f.act === 'trade' && f.carry > 0) {
      if (f.d.town === 'mynoc' && /^crew|^miner$/.test(f.d.prof)) this.ore.camp += f.carry;   // MP-04-02f: Mynoc's miners leave the ore at the mining camp (mypStockKey)
      else if (this.host.sold) this.host.sold(f.d.town, LIFE_ITEM[f.d.prof] || 'ore', f.carry);   // MP-04-01: the town's stores (townlife.js lifeSell), what its shops make goods from
      f.carry = 0; this.stats.sold++; if (f.haul) f.backAt = now + FOLK.sellStay; return;
    }
    if (f.d.town === 'mynoc') this.mynoc(f, now);
    else if (f.d.town === 'abeerdoom' && (f.act === 'stroll' || ABL_WORK[f.act]) && !f.haul) this.ablSay(f, now);
    if (!this.round(f)) return;
    const n = f.day[f.bi][3].length;
    if (f.si % n === 0) f.carry = 1;   // a crate off the ship
    else if (f.si % n === n - 1 && f.carry) {   // and down at the market drop
      f.carry = 0; this.stats.crates++;
      if (now >= f.chatAt && this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) { f.chatAt = now + FOLK.dropSay; this.say(f, this.line('haul', f, now)); }
    }
  }
  /* MP-04-02g (ablDo): at a new stop of a stroll or of work, one time in three a line in earshot, then quiet for FOLK.spotSay */
  private ablSay(f: Folk, now: number) {
    if (now < f.chatAt || (hashOf(f.d.id) + Math.floor(now)) % 3 !== 0 || !this.host.hears(this.realmId, f.s.x, f.s.y, FOLK.hearChat)) return;
    f.chatAt = now + FOLK.spotSay; this.say(f, this.line(f.act, f, now));
  }
  private line(kind: string, f: Folk, now: number) { const l = this.data.lines[kind]; return l && l.length ? l[hashOf(f.d.id + ':' + Math.floor(now)) % l.length] : ''; }
  private say(f: Folk, t: string) { if (!t) return; this.stats.lines++; this.host.told(f, t); }
  /* set off for the block's stop: there at once if nobody can see either end, else on foot */
  private go(f: Folk) { const [x, y] = this.apart(f, this.stop(f)); this.goTo(f, x, y); }
  /* 2026-12-27: two people with the same stop (a table, a fountain, an inn's hearth) stood exactly on each other and looked like one:
     whoever comes second takes a free spot a step away, still within FOLK.there of the stop */
  private apart(f: Folk, s: Spot): Spot {
    if (!APART[f.act]) return s;
    const taken = (x: number, y: number) => this.list.some(o => { if (o === f) return false; const p = o.final || o.goal || o.s; return Math.abs(p.x - x) < FOLK.apart && Math.abs(p.y - y) < FOLK.apart; });
    if (!taken(s[0], s[1])) return s;
    const w = this.host.world(this.realmId), h = hashOf(f.d.id);
    for (let k = 0; k < 8; k++) { const a = ((h + k) % 8) * Math.PI / 4, x = s[0] + Math.cos(a) * FOLK.apartR, y = s[1] + Math.sin(a) * FOLK.apartR; if (COL.canStand(w, x, y) && this.ground.free(s[0], s[1], x, y) && !taken(x, y)) return [x, y]; }
    return s;
  }
  /* does this one stand in somebody who is not walking? */
  private onTop(f: Folk) { return this.list.some(o => o !== f && !o.goal && Math.hypot(o.s.x - f.s.x, o.s.y - f.s.y) < FOLK.onTop); }
  private goTo(f: Folk, x: number, y: number) {
    this.dropWalk(f);
    const near = Math.hypot(x - f.s.x, y - f.s.y);
    if (near < FOLK.there && !(near > FOLK.arrive && this.onTop(f))) { this.arrived(f); return; }   // 2027-01-01: two standing in one another and near enough to their next stops never stepped apart
    if (!this.host.seen(this.realmId, f.s.x, f.s.y) && !this.host.seen(this.realmId, x, y)) { this.jump(f, x, y); return; }
    const a = this.floorOf(f.s.x, f.s.y), b = this.floorOf(x, y);
    if (a !== b) {   // MP-04-02e (storeys.js storeyVia): down first, then up the other house's stair; each search stays on one floor
      const st = this.data.storeys[a >= 0 ? a : b], [px, py] = a >= 0 ? st.landing : st.foot;
      f.final = { x, y }; f.hop = a >= 0 ? st.foot : st.landing; x = px; y = py;
      if (Math.hypot(x - f.s.x, y - f.s.y) < FOLK.there) { this.arrived(f); return; }
    }
    f.goal = { x, y }; f.big = false; f.retried = false; f.stuck = 0; f.replans = 0; f.prog = { t: this.host.now(), d: Infinity };
    this.plan(f); this.setDoing(f, 'walk'); this.stats.walks++;
  }
  private jump(f: Folk, x: number, y: number) { if (f.final) { x = f.final.x; y = f.final.y; }   // on the way to a stair: where it leads
    this.dropWalk(f); this.put(f, x, y); this.host.place(f); this.stats.jumps++; this.arrived(f); }
  private arrived(f: Folk) {
    if (f.final && f.hop) {   // MP-04-02e: at the stair: up (or down) it in one step, as the player's stair link, then on
      const g = f.final, [qx, qy] = f.hop; this.dropWalk(f); this.put(f, qx, qy); this.host.place(f); this.stats.stairs++; this.goTo(f, g.x, g.y); return;
    }
    this.dropWalk(f); f.dwellUntil = this.host.now() + this.dwellOf(f); f.retryAt = 0; if (f.seat >= 0 && !f.seated) this.sitDown(f); this.setDoing(f, f.act); this.there(f); }
  /* a walker nobody sees, nor where they are going (MP-04-02e: nor where the stair leads them) */
  private unseen(f: Folk) { const g = f.goal!, r = this.realmId; return !this.host.seen(r, f.s.x, f.s.y) && !this.host.seen(r, g.x, g.y) && !(f.final && this.host.seen(r, f.final.x, f.final.y)); }
  private dropWalk(f: Folk) { if (f.search && f.nav === 'queued') this.stats.cancelled++; f.goal = null; f.path = null; f.search = null; f.wi = 0; f.final = null; f.hop = null; f.nav = 'idle'; f.ckey = ''; }   // a search in the queue is cancelled (it leaves when it comes up)
  /* MP-04-02e: the upper floor a point is on (its index in the exported storeys), or -1 on the ground */
  floorOf(x: number, y: number) { const l = this.data.storeys; for (let i = 0; i < l.length; i++) { const b = l[i].box; if (x >= b[0] && x < b[2] && y >= b[1] && y < b[3]) return i; } return -1; }
  private giveUp(f: Folk) { this.stats.gaveUp++; if (f.seat >= 0 && !f.seated) { this.seatBad[f.seat] = this.host.now() + FOLK.sitBad; this.stand(f, this.host.now(), false); } this.dropWalk(f); f.retryAt = this.host.now() + FOLK.retryS; this.setDoing(f, f.act); }
  /* a path from here to the goal: from the cache, a straight line, or a search that runs over the next ticks */
  private plan(f: Folk, stale = false) {
    const G = this.ground, g = f.goal!, [sx, sy] = G.snap(f.s.x, f.s.y), [gx, gy] = G.snap(g.x, g.y);
    if (stale && f.ckey && this.cache.delete(f.ckey)) this.stats.staleRoutes++;   // 2026-12-17: the cached path a walk stuck on is dropped (the next search finds the way as it is now)
    if (f.search && f.nav === 'queued') this.stats.cancelled++;
    f.path = null; f.search = null; f.wi = 1; f.nav = 'walking'; f.ckey = '';
    if (G.free(f.s.x, f.s.y, g.x, g.y)) { f.path = [[f.s.x, f.s.y], [g.x, g.y]]; return; }
    const key = sx + ',' + sy + '>' + gx + ',' + gy; const hit = this.cache.get(key);
    if (hit) { this.stats.cached++; f.path = this.exact(hit, g, f); f.ckey = key; return; }
    const far = Math.hypot(gx - sx, gy - sy) > FOLK.bigWalk, big = f.big || far, pad = big ? FOLK.bigPad : FOLK.pad, W = G.w.W, H = G.w.H;
    const live = this.inflight.get(key);
    if (live && live.status === 'running') { f.search = live; this.stats.shared++; }   // 2026-12-17: the same walk is being searched already: wait on it
    else { f.search = newSearch({ sx, sy, gx, gy, passable: G.passable, canStep: G.canStep, minCost: 1, maxNodes: big ? FOLK.bigNodes : FOLK.maxNodes, goalR: 1.5,
      bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
    this.inflight.set(key, f.search); this.stats.searches++; }
    f.nav = 'queued'; f.qAt = f.qServed = this.host.now(); f.qNodes = 0; this.queue.push(f);   // 2026-12-17 (AI-04): the queue gives it nodes (serve)
  }
  /* tile path → waypoints at tile centres, the last one the exact stop */
  private exact(tiles: number[][], g: { x: number; y: number }, f: Folk) { const p = tiles.map(([x, y]) => [x + .5, y + .5]); p.unshift([f.s.x, f.s.y]); p.push([g.x, g.y]); return p; }
  private walkStep(f: Folk, dt: number) {
    const g = f.goal!;
    if (f.search) {
      const st: string = f.search.status;
      if (st === 'running') return;   // 2026-12-17 (AI-04): waiting for its share of the queue (serve), standing still: not walking
      f.nav = 'walking';
      if (st === 'found') {
        const tiles = smooth(f.search.path!, this.ground.clear); f.search = null;
        if (this.cache.size >= FOLK.cacheMax) this.cache.clear();
        const [sx, sy] = this.ground.snap(f.s.x, f.s.y), [gx, gy] = this.ground.snap(g.x, g.y);
        f.ckey = sx + ',' + sy + '>' + gx + ',' + gy; this.cache.set(f.ckey, tiles);
        f.path = this.exact(tiles, g, f); f.wi = 1; f.prog = { t: this.host.now(), d: Infinity }; return;
      }
      this.stats.failed++; f.search = null;
      if (!f.retried) { f.retried = true; f.big = true; this.plan(f); return; }   // once more, with the big box
      if (this.unseen(f)) this.jump(f, g.x, g.y); else this.giveUp(f);
      return;
    }
    const path = f.path; if (!path) return;
    if (f.wi >= path.length || Math.hypot(g.x - f.s.x, g.y - f.s.y) < (f.wi >= path.length - 1 ? FOLK.arrive : 0)) { this.arrived(f); return; }
    const [tx, ty] = path[f.wi], dx = tx - f.s.x, dy = ty - f.s.y, l = Math.hypot(dx, dy);
    if (l < FOLK.arrive) { if (f.wi >= path.length - 1) { this.arrived(f); return; }
      /* 2026-12-14 (game.js navStep, PR #169): a waypoint is a corner, often a doorway's. Close enough counts only if the body can go
         straight on from where it stands; else it takes the last centimetres to the point itself. Turning early it clipped the door
         frame and slid along the wall; and progress to the next waypoint is measured afresh (against the last one's distance every
         corner counted as a stuck check) */
      const nx = path[f.wi + 1]; if (l < .05 || this.ground.free(f.s.x, f.s.y, nx[0], nx[1])) { f.wi++; f.prog = { t: this.host.now(), d: Infinity }; f.stuck = 0; return; } }
    const w = this.host.world(this.realmId), sp = Math.min(l, this.walk * MV.MOVE_SCALE * dt);
    const x0 = f.s.x, y0 = f.s.y;
    /* 2026-12-14: round whoever is in the way (crowdDir, as game.js navStep); not by a shut door, not on the last stretch to the goal */
    let moved = -1; if (this.host.near && !f.opened.length) { const [ux, uy] = crowdDir(this.host.near, this.realmId, f, dx / l, dy / l, dt, this.host.now(), g.x, g.y, this.walk * MV.MOVE_SCALE);
      if (ux !== dx / l || uy !== dy / l) { moved = COL.moveBy(w, f.s, ux * sp, uy * sp); if (moved < sp * MV.CROWD.free) { f.s.x = x0; f.s.y = y0; moved = -1; } } }   // the way round is walled (a corridor, a stair head): straight on, as before
    if (moved < 0) moved = COL.moveBy(w, f.s, dx / l * sp, dy / l * sp);
    if (moved < sp * .3) {
      const d = this.shutDoorNear(w, f); if (d >= 0) { if (this.host.door(this.realmId, d, true, f)) { f.opened.push(d); this.stats.doors++; } return; }
      const side = f.stuck % 2 ? 1 : -1; moved += COL.moveBy(w, f.s, -side * dy / l * sp, side * dx / l * sp);   // slide round whatever stands there
    }
    f.speed = moved / dt; if (f.s.x !== x0 || f.s.y !== y0) { f.changed = true; f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; this.host.place(f); }
    if (f.opened.length) this.closeDoors(f, FOLK.doorClose);
    const now = this.host.now(), dw = Math.hypot(tx - f.s.x, ty - f.s.y);
    if (now - f.prog.t >= FOLK.stuckS) {
      if (!(dw < f.prog.d - .3)) {
        f.stuck++; f.prog.t = now;   // MP-04-02f: measured against the best so far, so a walker sliding to and fro against a corner still counts as stuck
        if (f.stuck === 2) { if (++f.replans > 3) return this.stuckOut(f); this.plan(f, true); }
        else if (f.stuck >= 4) return this.stuckOut(f);
      } else { f.stuck = 0; f.prog = { t: now, d: dw }; }
    }
  }
  private stuckOut(f: Folk) { const g = f.goal!; if (Math.hypot(g.x - f.s.x, g.y - f.s.y) < FOLK.closeEnough) { this.arrived(f); return; }   // game.js lifeTick's watchdog: close enough counts as there
    if (this.unseen(f)) this.jump(f, g.x, g.y); else this.giveUp(f); }
  private shutDoorNear(w: COL.World, f: Folk) {
    let best = -1, bd = FOLK.doorReach;
    for (let i = 0; i < w.doors.length; i++) { if (COL.doorOpen(w, i)) continue; const [mx, my] = COL.doorMid(w.doors[i]); const d = Math.hypot(mx - f.s.x, my - f.s.y); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  /* close the doors this walker opened once it is minD past them (the host refuses while anyone stands in the doorway) */
  private closeDoors(f: Folk, minD: number) {
    const w = this.host.world(this.realmId);
    for (let k = f.opened.length - 1; k >= 0; k--) {
      const i = f.opened[k], [mx, my] = COL.doorMid(w.doors[i]); if (Math.hypot(mx - f.s.x, my - f.s.y) <= minD) continue;
      if (!COL.doorOpen(w, i) || this.host.door(this.realmId, i, false, f)) f.opened.splice(k, 1);
    }
  }
  payload(f: Folk) {
    const d = f.d;
    return { kind: 'folk', nid: f.nid, x: r2(f.s.x), y: r2(f.s.y), sect: f.s.sect, speed: r2(f.speed), id: d.id, name: d.name, role: d.role, prof: d.prof, town: d.town, hx: d.home[0], hy: d.home[1], act: f.act, doing: f.doing, ...(f.seated ? { sit: 1 } : {}), ...(d.prof === 'carter' ? { cart: f.carry } : {}), ...(d.prof === 'trader' && this.merchant && this.merchant.st.dest ? { dest: this.merchant.st.dest } : {}), ...this.fightPayload(f), ...this.advPayload(f) };
  }
  /* MP-04-01c: Tobin's and Hale's health, so a page can show it (and strike them) */
  private fightPayload(f: Folk) { const fr = (this.merchant && this.merchant.combatant(f.nid)) || (this.adventurers && this.adventurers.combatant(f.nid)); if (fr) return { hp: Math.ceil(fr.hp), max: fr.max };
    const rl = this.roadlife; return rl && rl.rescue && f.d.id.startsWith('road:') ? rl.rescue.health(f) : {}; }   // road: a passer-by who can be bandaged, never attacked
  /* MP-04-04d: an adventurer's look (the wardrobe dresses it by body and cloth, as advMake) and archetype */
  private advPayload(f: Folk) { const a = this.adventurers && this.adventurers.of(f.nid); return a ? { look: { body: a.d.body, cloth: a.d.cloth }, style: a.d.style, ...(a.town !== a.d.town ? { lives: a.town } : {}), ...(a.noto !== 'innocent' ? { noto: a.noto === 'murderer' ? 'm' : 'c' } : {}) } : {}; }   // noto: an outlaw grey or red (MP-04-04e part 3)
}
