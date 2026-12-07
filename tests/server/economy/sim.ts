/* MP-06-03 — the 30-game-day economy simulation online, seeded and accelerated (docs/server/ECONOMY_SIM.md).
   One realm of the REAL server world in this process (server/src/world/world.ts with its creatures, shops, purses, living market,
   travelling merchant, raids and the economy journal), no database and no sockets, run for N game days of world time in steps of a
   few seconds without waiting for them: the world clock is the tick counter, moved on by hand, and every step runs the living
   world's pulse (the same Living.pulse the server runs every 5 s) and the decay of remains.
   A seeded population of characters plays it: hunters at three tiers and miners, online about `online` at a time. What they do at
   a counter (sell, buy, train, bank) and to remains (take) are the server's own commands, journaled by the server's own code.
   Simulation-only shortcuts, the only places the sim does what the server would not (each one named SHORTCUT below):
     · travel is a teleport (to a creature, to remains, to a counter), and takes a fixed time;
     · a kill skips the fight: the creature is struck for its whole health once, and the world's own death and loot follow
       (Population.hurt, World.creatureRemains with the killer: the loot table, the gold, the journal's 'loot' row); the time a
       kill takes is the estimate of tools/economy/shop_purses.py (health / damage a second + 30 s of searching);
     · mining adds ore at the rate shop_purses.py estimates, with the journal row the server's gather writes (no gold);
     · bandages are used up one per three kills, with the journal row the server's 'use' writes (no gold);
     · a character's starting purse gets the 'starter' row the database's creation transaction writes;
     · nobody dies (the bots win every fight), nobody crafts, nobody trades with another player.
   The journal's rows are drained every step, as the server's writes would take them, and the books are checked every world hour:
     1. the gold the journal says exists (the sum of every row's gold) is the gold that exists (every character's pack and bank, and
        every remains on the ground), and every holder's moves add up to what it holds;
     2. every shop purse stays within 0 and its cap (D-03);
     3. the shops never paid out more than their opening purses, their refills over the hours gone and what buyers paid in
        (the D-03 faucet bound: shops × (purse + refill × hours) + purchases);
     4. no world system threw (World.stats.errors stays 0).
   The same seed gives the same report (the `digest`).
     npm run test:economy -- --days 30 --bots 30 --online 10 --seed 1 --report econ.json */
import path = require('node:path');
import crypto = require('node:crypto');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain, type Terrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy, sellPrice, type EconomyData, type Keeper, type Post } from '../../../server/src/world/economy';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { PURSES } from '../../../server/src/world/purses';
import { World, PULSE_TICKS, type Actor } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { Ledger, GROUND, goldOf, goldIn, type Entry } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const REALM = 'sim';

export interface SimOptions {
  seed: number; days: number; bots: number; online: number;
  miners?: number;        // share of the characters that mine instead of hunting (default 0.15)
  stepS?: number;         // world seconds a step (default 10)
  leak?: number;          // the audit's own check: this much gold put into the first character's pack at the start, with no journal row
  log?: (line: string) => void;
}
export interface DayRow {
  day: number; sources: Record<string, number>; sinks: Record<string, number>; net: number; supply: number;
  shopSellShare: number;  // shop_sell / every source but the starting purses, that day
  purses: { total: number; empty: number; atCap: number; low: number };
  market: { soldOut: number; emergency: number; priceIndex: number };
  wealth: { p50: number; p90: number; max: number };
  acts: { kills: number; noPrey: number; sales: number; salesRefused: number; buys: number; lessons: number; gear: number; ore: number; online: number };
  merchant: { arrivals: number; delivered: number };
}
export interface SimReport {
  seed: number; options: Required<Omit<SimOptions, 'log' | 'leak'>>; shops: number; creatures: number;
  days: DayRow[]; totals: { sources: Record<string, number>; sinks: Record<string, number>; supply: number; perDay: number; shopSellShare: number; lastWeekPct: number; perCharacter: number };
  checks: { hours: number; violations: string[] }; worldErrors: number; ms: number; digest: string;
}

/* ---------- seeded randomness (the conservation harness's) ---------- */
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pick: <T>(l: T[]): T => l[Math.floor(next() * l.length)] };
}
type Rng = ReturnType<typeof rng>;

/* ---------- the hunting grounds and work rates: tools/economy/shop_purses.py's, so the sim tests the model D-03 was set by ---------- */
export const GROUNDS = [
  { name: 'wilds', kinds: ['orc', 'bandit', 'skeleton', 'zombie', 'lizardman', 'headless_one'], dps: 3.6, share: .5 },
  { name: 'dungeon 1-3', kinds: ['ghoul', 'wraith', 'skeletal_mage', 'skeletal_knight', 'gargoyle', 'troll', 'mummy', 'orcish_mage'], dps: 6, share: .35 },
  { name: 'deep dungeon', kinds: ['grave_knight', 'pale_wraith', 'daemon', 'lich', 'tithe_priest', 'tithe_flayer'], dps: 6, share: .15 },
];
export const WORK = {
  search: 30,             // s of walking and looting between kills (shop_purses.py SEARCH)
  oreCycle: 34, ore: 25,  // a face of 12 strokes and 10 s walking: 25 ore (shop_purses.py ore_h)
  townEvery: 1800,        // a town visit every half hour online, or sooner when the pack is full
  travel: 120,            // s to reach town and the counters (SHORTCUT: teleport)
  bandagesPerKill: 1 / 3, bandages: 30,
  float: 3000,            // gold kept in the pack (3 kg); the rest is banked
  gearAt: 2500, gearShare: .25,   // a gear upgrade once a game day when the character is worth 2,500, at most a quarter of that
  lessonTenths: 50,       // a lesson: +5.0 in one skill, once a game day, up to the trainers' cap
};
const TOWNS = [['abeerdoom', .5], ['mynoc', .15], ['vespar', .1], ['skara', .1], ['moonglen', .05], ['quay', .1]] as const;
const COMBAT_SKILLS = ['swordsmanship', 'tactics', 'healing', 'anatomy', 'archery', 'macefighting', 'fencing', 'wrestling', 'parrying', 'magery', 'resistingspells'];

interface Bot {
  id: string; name: string; kind: 'hunter' | 'miner'; ground: number; town: string; a: Actor; r: Rng;
  home: Counter; busy: number; nextTown: number; online: boolean; full: boolean; killsSinceBandage: number; dayGear: number; dayLesson: number;
}
interface Counter { k: Keeper; x: number; y: number }

export async function runEconomySim(opts: SimOptions): Promise<SimReport> {
  const o = Object.assign({ miners: .15, stepS: 10, leak: 0 }, opts) as Required<SimOptions>; const log = opts.log || (() => {});
  const t0 = Date.now(), r = rng(o.seed);
  const T: Terrain = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), ECO: EconomyData = loadEconomy(ROOT, T.hash), R = adapter.load(), SF = R.SF;
  let w: World;
  const wall = () => CLOCK_EPOCH_MS + w.now * 1000;
  w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, wall), seed: o.seed * 7 + 5 }, combat: { SF, seed: o.seed * 7 + 9 }, economy: ECO, townsfolk: loadTownsfolk(ROOT, T.hash) });
  w.setSink(() => {});
  const L = new Ledger(wall); w.ledger = L;
  const store: any = { claim: async () => ({ epoch: 1, savedAt: null }), load: async () => [] };   // no database: nothing is saved, nothing restored
  const living = new Living(w, store, { now: wall, log: () => {} }); living.ledger = L;
  await living.boot([REALM]); w.placeKeepers(REALM);
  const W: any = w, pop = W.populations.get(REALM), market = w.marketOf(REALM)!, purses = w.pursesOf(REALM)!;
  const DAY = SIM.CLOCK.dayMinutes * 60, TPS = 1 / MV.STEP;

  /* the counters, by town: where a character stands to use them */
  const keepers = [...w.keepers.values()].filter(k => k.realmId === REALM);
  const at = (k: Keeper): Counter => { const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6) || { x: k.s.x, y: k.s.y }; return { k, x: p.x, y: p.y }; };
  const byTown = new Map<string, Counter[]>();
  for (const k of keepers) { const t = k.post.town || 'quay'; if (!byTown.has(t)) byTown.set(t, []); byTown.get(t)!.push(at(k)); }
  const counters = (town: string, kind: Post['kind']) => (byTown.get(town) || []).filter(c => c.k.post.kind === kind);
  const shopKeys = w.shopPostsOf(REALM).map(p => p.key);

  /* ---------- the characters ---------- */
  const bots: Bot[] = []; const journal: Entry[] = [];
  const pickTown = (rr: Rng) => { let x = rr.next(); for (const [t, s] of TOWNS) { if ((x -= s) < 0 && byTown.has(t)) return t; } return 'abeerdoom'; };
  for (let i = 0; i < o.bots; i++) {
    const br = rng(o.seed * 1000 + i + 1), miner = i < Math.round(o.bots * o.miners);
    const name = 'Sim' + String(i + 1).padStart(3, '0'), id = '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0');
    const look = SF.CREATION.defaultLook(br.next() < .5 ? 'male' : 'female');
    const v = R.validateCreation({ name: 'Simmer', look, str: 50, dex: 20, int: 10, skills: miner ? [['mining', 50], ['blacksmithy', 30], ['tactics', 20]] : [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
    if (!v.ok) throw new Error('character: ' + JSON.stringify(v));
    const b = R.buildCharacter(v.value);
    const ch = R.characterFromRows({ name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
      b.items.map((it: any, n: number) => Object.assign({ id: '00000000-0000-4' + String(i + 1).padStart(3, '0') + '-8000-' + String(n + 1).padStart(12, '0') }, it)));
    let g = -1; let ground = 0; { let x = br.next(); for (; ground < GROUNDS.length - 1; ground++) if ((x -= GROUNDS[ground].share) < 0) break; }
    const town = pickTown(br), home = counters(town, 'shop')[0] || at(keepers[0]);
    const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: REALM, info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any,
      position: { x: home.x, y: home.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
    teleport(a, home.x, home.y);
    g = goldOf(SF, a.ch);   // SHORTCUT: the creation transaction's 'starter' row
    if (g) L.character(id, { realm: REALM, op: 'starter', category: 'starter', gold: g, moves: { [id]: g } });
    bots.push({ id, name, kind: miner ? 'miner' : 'hunter', ground, town, a, r: br, home, busy: 0, nextTown: 0, online: false, full: false, killsSinceBandage: 0, dayGear: -1, dayLesson: -1 });
  }
  function teleport(a: Actor, x: number, y: number) { a.s.x = x; a.s.y = y; try { W.place(a); } catch { /* */ } }

  /* ---------- what the day saw ---------- */
  const zeroActs = () => ({ kills: 0, noPrey: 0, sales: 0, salesRefused: 0, buys: 0, lessons: 0, gear: 0, ore: 0, online: 0 });
  let acts = zeroActs(), dayRows: Record<string, number> = {}; const days: DayRow[] = [];
  const violations: string[] = []; let hours = 0;
  const holders = new Map<string, number>(); let supply = 0; const cum: Record<string, number> = {};
  const drain = () => {
    for (const b of bots) for (const e of L.takeCharacter(b.id)) journal.push(e);
    for (const e of L.takeGround(REALM)) journal.push(e);
    for (; drained < journal.length; drained++) {
      const e = journal[drained]; supply += e.gold;
      for (const k of Object.keys(e.moves)) holders.set(k, (holders.get(k) || 0) + e.moves[k]);
      if (e.gold && e.category) { dayRows[e.category] = (dayRows[e.category] || 0) + e.gold; cum[e.category] = (cum[e.category] || 0) + e.gold; }
    }
  };
  let drained = 0;
  const groundGold = () => { let g = 0; for (const rm of W.remains.values()) if (rm.realmId === REALM) g += goldIn(rm.cont.items); return g; };
  function audit(label: string) {
    drain(); hours++;
    const exists = bots.reduce((s, b) => s + goldOf(SF, b.a.ch), 0) + groundGold();
    if (exists !== supply) violations.push(`${label}: gold that exists ${exists} != the journal's supply ${supply}`);
    for (const b of bots) { const h = holders.get(b.id) || 0, g = goldOf(SF, b.a.ch); if (h !== g) violations.push(`${label}: ${b.name} holds ${g}, the journal says ${h}`); }
    if ((holders.get(GROUND) || 0) !== groundGold()) violations.push(`${label}: the ground holds ${groundGold()}, the journal says ${holders.get(GROUND) || 0}`);
    for (const k of shopKeys) { const p = purses.of(k).g; if (!(p >= 0 && p <= PURSES.cap)) violations.push(`${label}: purse ${k} is ${p}`); }
    const paidOut = cum.shop_sell || 0, paidIn = -(cum.shop_buy || 0), hoursGone = w.now / 3600;
    const A = w.advsOf(REALM), advIn = A ? A.stats.paidIn - A.stats.soldGold : 0;   // MP-04-04e: the adventurers pay into the purses for supplies and are paid from them for loot
    const bound = shopKeys.length * (PURSES.purse + PURSES.refillPerHour * hoursGone) + paidIn + advIn;
    if (paidOut > bound + 1) violations.push(`${label}: shops paid ${paidOut}, more than the D-03 bound ${Math.round(bound)}`);
    if (w.stats.errors) violations.push(`${label}: ${w.stats.errors} world system errors`);
    if (violations.length > 50) violations.length = 50;
  }

  /* ---------- commands, the server's own ---------- */
  const say = (b: Bot, what: string, why: string | null) => { if (why) log(`  ${b.name} ${what}: ${why}`); return why; };
  const gold = (b: Bot) => SF.count(b.a.ch.pack, 'gold');
  const sellable = (b: Bot, it: any) => it.id !== 'gold' && !it.starter && it.id !== 'bandage' && !Object.values(b.a.ch.equip).includes(it) && sellPrice(SF, ECO, it) !== null;
  function sellAll(b: Bot) {
    const shops = counters(b.town, 'shop'); if (!shops.length) return;
    const order = shops.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(b.r.next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (const it of b.a.ch.pack.items.slice()) {
      if (!sellable(b, it)) continue;
      for (const c of order) {
        if (!b.a.ch.pack.items.includes(it)) break;
        teleport(b.a, c.x, c.y); const q0 = it.qty, why = w.counter(b.id, { op: 'sell', at: c.k.nid, item: it.sid, qty: it.qty });
        if (!why && (!b.a.ch.pack.items.includes(it) || it.qty < q0)) acts.sales++;
      }
      if (b.a.ch.pack.items.includes(it)) acts.salesRefused++;
    }
  }
  /* the bank (counter deposit / withdraw, item split): a float of WORK.float gold stays in the pack, the rest is banked; a pack that
     ran low takes the bank's gold out when it can carry it, and banks the rest again */
  function bank(b: Bot, refill = true) {
    const bk = counters(b.town, 'bank')[0] || counters('quay', 'bank')[0]; if (!bk) return; teleport(b.a, bk.x, bk.y);
    if (refill && gold(b) < WORK.float / 3) {
      const st = b.a.ch.bank.items.find((i: any) => i.id === 'gold');
      if (st && st.qty <= 20000) say(b, 'withdraw', w.counter(b.id, { op: 'withdraw', at: bk.k.nid, item: st.sid }));
    }
    const extra = gold(b) - WORK.float; if (extra <= 0) return;
    const st = b.a.ch.pack.items.find((i: any) => i.id === 'gold'); if (!st) return;
    const before = new Set(b.a.ch.pack.items);
    if (st.qty > extra && say(b, 'split gold', w.item(b.id, { op: 'split', item: st.sid, qty: extra }))) return;
    const part = st.qty === extra ? st : b.a.ch.pack.items.find((i: any) => i.id === 'gold' && !before.has(i) && i.qty === extra) || st;
    say(b, 'bank', w.counter(b.id, { op: 'deposit', at: bk.k.nid, item: part.sid }));
  }
  function bandages(b: Bot) {
    const have = SF.count(b.a.ch.pack, 'bandage'); if (have >= WORK.bandages) return;
    const c = counters(b.town, 'shop').find(x => (ECO.shops[x.k.post.role] || []).includes('bandage')) || counters('quay', 'shop').find(x => (ECO.shops[x.k.post.role] || []).includes('bandage'));
    if (!c) return; teleport(b.a, c.x, c.y);
    if (!say(b, 'buy bandages', w.counter(b.id, { op: 'buy', at: c.k.nid, itemDef: 'bandage', qty: WORK.bandages - have }))) acts.buys++;
  }
  function lesson(b: Bot, day: number) {
    if (b.dayLesson === day) return; b.dayLesson = day;
    for (const c of counters(b.town, 'trainer')) {
      const teaches: string[] = ECO.trainers[c.k.post.role] || [];
      const k = teaches.find(s => COMBAT_SKILLS.includes(s) && b.a.ch.skills[s] && b.a.ch.skills[s].v < 330) || teaches.find(s => b.a.ch.skills[s] && b.a.ch.skills[s].v < 330);
      if (!k) continue; teleport(b.a, c.x, c.y);
      if (!w.counter(b.id, { op: 'train', at: c.k.nid, skill: k, upTo: Math.min(330, b.a.ch.skills[k].v + WORK.lessonTenths) })) { acts.lessons++; return; }
    }
  }
  const need = new Map<string, number>();
  const wearable = (id: string) => !!(SF.ITEMS[id]?.slot || SF.WEAPONS?.[id]);
  const strNeed = (id: string) => { let n = need.get(id); if (n === undefined) need.set(id, n = SF.EQ.strReq(SF.EQ.make(id, { origin: 'npc' })) || 0); return n as number; };
  function gear(b: Bot, day: number) {
    if (b.dayGear === day) return; const worth = goldOf(SF, b.a.ch); if (worth < WORK.gearAt) return; b.dayGear = day;
    const budget = Math.min(worth * WORK.gearShare, gold(b)), offers: { c: Counter; id: string; price: number }[] = [];
    for (const c of counters(b.town, 'shop').filter(x => x.k.post.role === 'armourer' || x.k.post.role === 'smith')) {
      for (const row of market.view(c.k.post) as any[]) if ((row.have ?? 0) > 0 && row.price <= budget && wearable(row.itemDef) && strNeed(row.itemDef) <= b.a.ch.str) offers.push({ c, id: row.itemDef, price: row.price });
    }
    if (!offers.length) return; offers.sort((x, y) => y.price - x.price || (x.id < y.id ? -1 : 1));
    const pick = offers[Math.floor(b.r.next() * Math.min(3, offers.length))];
    teleport(b.a, pick.c.x, pick.c.y);
    const before = new Set(b.a.ch.pack.items);
    if (say(b, 'buy ' + pick.id, w.counter(b.id, { op: 'buy', at: pick.c.k.nid, itemDef: pick.id }))) return;
    acts.gear++; const it = b.a.ch.pack.items.find((x: any) => !before.has(x) && x.id === pick.id);
    if (it && !say(b, 'equip ' + pick.id, w.item(b.id, { op: 'equip', item: it.sid }))) {
      /* what it replaced is in the pack: sold back if a shop will have it (starter pieces are not bought back: dropped, they rot) */
      for (const old of b.a.ch.pack.items.slice()) {
        if (old === it || before.has(old) === false || !SF.EQ || old.id === 'gold' || old.id === 'bandage' || !wearable(old.id)) continue;
        if (old.starter) { say(b, 'drop ' + old.id, w.item(b.id, { op: 'drop', item: old.sid })); continue; }
        teleport(b.a, pick.c.x, pick.c.y); if (!say(b, 'sell back ' + old.id, w.counter(b.id, { op: 'sell', at: pick.c.k.nid, item: old.sid }))) acts.sales++;
      }
    }
  }
  function townVisit(b: Bot, day: number) {
    sellAll(b); bank(b); lesson(b, day); bandages(b); gear(b, day); bank(b, false);
    teleport(b.a, b.home.x, b.home.y); b.full = false; b.nextTown = w.now + WORK.townEvery; b.busy = w.now + WORK.travel;
  }

  /* ---------- the hunt (SHORTCUT: no fight) ---------- */
  let prey: any[][] = GROUNDS.map(() => []); let preyAt = -1e9;
  const refreshPrey = () => { prey = GROUNDS.map(g => [...pop.creatures].filter((c: any) => g.kinds.includes(c.type) && !c.pet && !c.summon && !c.practice).sort((x: any, y: any) => x.nid - y.nid)); preyAt = w.now; };
  function hunt(b: Bot): boolean {
    if (w.now - preyAt > 300) refreshPrey();
    const list = prey[b.ground]; let c: any = null;
    for (let n = 0; n < 8 && list.length; n++) { const x = list[Math.floor(b.r.next() * list.length)]; if (!x.dead && pop.creatures.has(x)) { c = x; break; } }
    if (!c) { acts.noPrey++; b.busy = w.now + 60; return false; }
    const g = GROUNDS[b.ground], secs = c.max / g.dps + WORK.search;
    teleport(b.a, c.s.x, c.s.y);
    const x = c.s.x, y = c.s.y, sect = c.s.sect, before = new Set(W.remains.keys());
    if (!pop.hurt(c, c.hp + 1, b.a)) { b.busy = w.now + 10; return false; }
    W.creatureRemains(REALM, c.type, c.d, x, y, sect, b.a.info.name, false, b.a, c.bag); acts.kills++;
    let rm: any = null; for (const [nid, v] of W.remains) if (!before.has(nid)) rm = v;
    if (rm) {
      for (const it of rm.cont.items.slice()) {   // a player takes the gold and what a shop will pay for; the rest rots with the body
        if (it.id !== 'gold' && sellPrice(SF, ECO, it) === null) continue;
        const why = w.item(b.id, { op: 'take', from: rm.nid, item: it.sid });
        if (why) { b.full = true; break; }
      }
    }
    b.killsSinceBandage++;
    if (b.killsSinceBandage * WORK.bandagesPerKill >= 1 && SF.count(b.a.ch.pack, 'bandage') > 0) {   // SHORTCUT: a bandage used, as the server's 'use' journals it
      b.killsSinceBandage = 0; const bd = b.a.ch.pack.items.find((i: any) => i.id === 'bandage');
      SF.removeQty(b.a.ch.pack, 'bandage', 1); w.inventoryChanged(b.a, false);
      L.character(b.id, { realm: REALM, op: 'item.use', moves: {}, items: [{ sid: bd.sid, def: 'bandage', qty: 1, from: b.id }], detail: {} });
    }
    teleport(b.a, b.home.x, b.home.y);   // back out of every creature's reach: the world steps on between the characters' turns
    b.busy = w.now + secs; return true;
  }
  function mine(b: Bot) {   // SHORTCUT: the ore of one face, as the server's gather journals it
    const it = SF.newItem('ore', WORK.ore), r0 = SF.addItem(b.a.ch.pack, it, SF.EQ.capFor(b.a.ch));
    if (!r0.ok) { b.full = true; b.busy = w.now + 5; return; }
    w.inventoryChanged(b.a, false); acts.ore += WORK.ore;
    L.character(b.id, { realm: REALM, op: 'gather.mining', items: [{ def: 'ore', qty: WORK.ore, to: b.id }], detail: { sim: true } });
    b.busy = w.now + WORK.oreCycle;
  }

  /* ---------- the run ---------- */
  log(`economy sim: seed ${o.seed}, ${o.days} game days (${(o.days * DAY / 3600).toFixed(0)} h of world time), ${o.bots} characters, ~${o.online} online, ${shopKeys.length} shops, ${pop.creatures.size} creatures`);
  drain(); audit('start');
  const steps = Math.round(o.days * DAY / o.stepS), stepTicks = Math.round(o.stepS * TPS);
  let merchant0 = { arrivals: 0, delivered: 0 }, mk0 = { soldOut: 0, emergency: 0 };
  const mstats = () => { const m: any = (w.folk.get(REALM) as any)?.merchant; return m ? { arrivals: m.stats.arrivals | 0, delivered: m.stats.delivered | 0 } : { arrivals: 0, delivered: 0 }; };
  let lastHour = -1;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < stepTicks; k++) w.step();   // the world's own 50 ms ticks, as fast as they run: creatures, townsfolk, the merchant, decay, the living pulse
    const hour = Math.floor((w.now - 1e-6) / 3600), day = Math.floor((w.now - 1e-6) / DAY);   // the step that ends at w.now belongs to the hour and day it closes
    if (hour !== lastHour) {   // who plays this hour
      lastHour = hour;
      for (const b of bots) { const was = b.online; b.online = b.r.next() < o.online / o.bots; if (b.online && !was) { b.nextTown = w.now + WORK.townEvery; b.busy = w.now; } if (!b.online && was) townVisit(b, day); }
      audit('hour ' + hour);
      if (o.leak && hour === 0) { SF.addItem(bots[0].a.ch.pack, SF.newItem('gold', o.leak), { kg: 1e9 }); o.leak = 0; }
    }
    for (const b of bots) {
      if (!b.online) continue; acts.online += o.stepS / 3600;
      let guard = 0;
      while (b.busy <= w.now && guard++ < 20) {
        if (b.full || w.now >= b.nextTown) { townVisit(b, day); break; }
        if (b.kind === 'miner') mine(b); else hunt(b);
      }
    }
    if (Math.abs(w.now / DAY - Math.round(w.now / DAY)) < 1e-6 || s === steps - 1) {   // the day's books (a part day at the end of a short run)
      drain();
      const sources: Record<string, number> = {}, sinks: Record<string, number> = {};
      for (const k of Object.keys(dayRows)) (dayRows[k] >= 0 ? sources : sinks)[k] = dayRows[k];
      const made = Object.entries(sources).filter(([k]) => k !== 'starter').reduce((t, [, v]) => t + v, 0);
      const pv = shopKeys.map(k => purses.gold(k));
      let pi = 0, pn = 0; for (const p of w.shopPostsOf(REALM)) for (const row of market.view(p)) { const list = ECO.prices[row.itemDef]; if (list > 0) { pi += row.price / list; pn++; } }
      const ws = bots.map(b => goldOf(SF, b.a.ch)).sort((x, y) => x - y), q = (f: number) => ws[Math.min(ws.length - 1, Math.floor(f * ws.length))];
      const ms = mstats();
      days.push({ day: day + 1, sources, sinks, net: Object.values(dayRows).reduce((t, v) => t + v, 0), supply,
        shopSellShare: made ? Math.round(1000 * (sources.shop_sell || 0) / made) / 1000 : 0,
        purses: { total: pv.reduce((t, v) => t + v, 0), empty: pv.filter(v => v < 5).length, atCap: pv.filter(v => v >= PURSES.cap - 1).length, low: pv.filter(v => v < PURSES.purse / 4).length },
        market: { soldOut: market.stats.soldOut - mk0.soldOut, emergency: market.stats.emergency - mk0.emergency, priceIndex: pn ? Math.round(1000 * pi / pn) / 1000 : 1 },
        wealth: { p50: q(.5), p90: q(.9), max: ws[ws.length - 1] },
        acts: Object.assign({}, acts, { online: Math.round(acts.online * 10) / 10 }),
        merchant: { arrivals: ms.arrivals - merchant0.arrivals, delivered: ms.delivered - merchant0.delivered } });
      const d = days[days.length - 1];
      log(`day ${String(d.day).padStart(2)}: supply ${String(d.supply).padStart(8)} (${d.net >= 0 ? '+' : ''}${d.net}), loot ${sources.loot || 0}, shops paid ${sources.shop_sell || 0} (${Math.round(100 * d.shopSellShare)}%), bought ${-(sinks.shop_buy || 0)}, lessons ${-(sinks.training || 0)}, decay ${-(sinks.decay || 0)}; purses ${d.purses.total} (${d.purses.empty} empty), prices x${d.market.priceIndex}, kills ${acts.kills}, ore ${acts.ore}, sales refused ${acts.salesRefused}, no prey ${acts.noPrey}, hours online ${d.acts.online}`);
      dayRows = {}; acts = zeroActs(); merchant0 = ms; mk0 = { soldOut: market.stats.soldOut, emergency: market.stats.emergency };
    }
  }
  audit('end'); if (process.env.SIM_PROFILE) { const sys: any = (w.metrics.snapshot() as any).tick.systems; console.log(Object.entries(sys).sort((x: any, y: any) => y[1].totalMs - x[1].totalMs).slice(0, 12).map(([k, v]: any) => k + " " + Math.round(v.totalMs)).join(", ")); }

  const sources: Record<string, number> = {}, sinks: Record<string, number> = {};
  for (const k of Object.keys(cum)) (cum[k] >= 0 ? sources : sinks)[k] = cum[k];
  const made = Object.entries(sources).filter(([k]) => k !== 'starter').reduce((t, [, v]) => t + v, 0);
  const start = sources.starter || 0;
  const totals = { sources, sinks, supply, perDay: Math.round((supply - start) / Math.max(1, o.days)), shopSellShare: made ? Math.round(1000 * (sources.shop_sell || 0) / made) / 1000 : 0,
    /* the pace at the end: the last seven days' net, a day, as a share of the supply they started from */
    lastWeekPct: (() => { const n = Math.min(7, days.length), from = days.length > n ? days[days.length - n - 1].supply : (sources.starter || 0); return from ? Math.round(1000 * (supply - from) / n / from) / 10 : 0; })(),
    perCharacter: Math.round(supply / Math.max(1, o.bots)) };
  const body = { seed: o.seed, options: { seed: o.seed, days: o.days, bots: o.bots, online: o.online, miners: o.miners, stepS: o.stepS }, shops: shopKeys.length, creatures: pop.creatures.size, days, totals,
    checks: { hours, violations }, worldErrors: w.stats.errors };
  const digest = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16);
  return Object.assign(body, { ms: Date.now() - t0, digest });
}

/* ---------- the command line ---------- */
if (require.main === module) {
  const arg = (k: string, d: number) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const out = (() => { const i = process.argv.indexOf('--report'); return i > 0 ? process.argv[i + 1] : null; })();
  runEconomySim({ seed: arg('seed', 1), days: arg('days', 30), bots: arg('bots', 30), online: arg('online', 10), miners: arg('miners', .15), stepS: arg('step', 10), log: l => console.log(l) }).then(rep => {
    const t = rep.totals;
    console.log(`\n${rep.options.days} game days: supply ${t.supply} (${t.perCharacter} a character; +${t.perDay} a day, the last week +${t.lastWeekPct}% a day); shops' share of new gold ${Math.round(100 * t.shopSellShare)}%`);
    console.log('sources', JSON.stringify(t.sources)); console.log('sinks  ', JSON.stringify(t.sinks));
    console.log(`checks: ${rep.checks.hours} hourly audits, ${rep.checks.violations.length} violations, world errors ${rep.worldErrors}; digest ${rep.digest}; ${(rep.ms / 1000).toFixed(1)} s`);
    for (const v of rep.checks.violations) console.log('  VIOLATION ' + v);
    if (out) require('node:fs').writeFileSync(out, JSON.stringify(rep, null, 2));
    process.exit(rep.checks.violations.length || rep.worldErrors ? 1 : 0);
  }).catch(e => { console.error(e); process.exit(2); });
}
