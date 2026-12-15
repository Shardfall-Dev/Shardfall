/* The trade-route sweep (docs/design/TOWN_TRADE.md "Trade goods"): does carrying goods between towns pay, how much an hour, and
   does anything break the bounds? Run: node --import tsx tools/economy/trade_routes.ts   (exit 1 if a bound is broken)
   Uses the server's own market (server/src/world/market.ts: shelves, the curve, the towns' demand for trade goods) and D-03's purses
   (server/src/world/purses.ts) on the exported counters (server/data/economy.json), with the clock the server runs (a game hour is
   300 s of real time). Three parts:
     1. every route: every good a counter sells, bought in one town and sold in another at today's prices (fresh shelves, fresh demand);
        how many pay and by how much;
     2. one trader working one route for 3 real hours, walking (road 1.3 × the straight line at SF.WALK), buying a load at the home
        keeper, selling it across the keepers of the town that wants it, walking back empty: gold an hour, on foot and with a pack horse;
     3. a bot farm: 30 traders who teleport, carry anything and take every paying unit on every route, for 6 real hours: the realm's
        trade profit an hour, which must stay under the bound the rules promise (TT.boundPerHour over every town that wants a good,
        plus each town's first DEPTH), and the plain shop goods must never pay at all. */
import path = require('node:path');
import adapter = require('../../shared/game-rules-adapter');
import TT = require('../../shared/towntrade');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy, sellPrice, type Post } from '../../server/src/world/economy';
import { Market } from '../../server/src/world/market';
import { Purses, PURSES } from '../../server/src/world/purses';

export const HOUR = 300;   // seconds of real time in a game hour (the server's clock)
const ROOT = path.join(__dirname, '..', '..');

export function setup() {
  const T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash), SIM = adapter.loadSim(), SF = adapter.load().SF;
  const shops = ECO.posts.filter(p => p.kind === 'shop');
  const townOf = (p: Post) => TT.townOf(p.town);
  const towns = [...new Set(shops.map(townOf).filter(Boolean) as string[])].sort();
  const centre: Record<string, { x: number; y: number }> = {};
  for (const t of towns) { const ps = shops.filter(p => townOf(p) === t); centre[t] = { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length }; }
  const walkS = (a: string, b: string) => 1.3 * Math.hypot(centre[a].x - centre[b].x, centre[a].y - centre[b].y) / SF.WALK;
  return { SF, SIM, ECO, shops, towns, townOf, centre, walkS };
}
type S = ReturnType<typeof setup>;
function world(s: S) {
  let now = 1000;
  const m = new Market(s.SF, s.SIM, s.ECO, () => now, () => HOUR), P = new Purses(() => s.shops.map(p => p.key), () => now);
  return { m, P, tick: (dt: number) => { now += dt; }, get now() { return now; } };
}
const homeOf = (s: S, id: string) => s.shops.find(p => s.townOf(p) === TT.CARGO[id].home && p.role === TT.CARGO[id].role)!;

/* 1. every route at today's prices */
export function sweepRoutes(s: S) {
  const w = world(s), rows: { id: string; from: string; to: string; buy: number; pay: number; m: number; cargo: boolean }[] = [];
  let routes = 0, plainPaying = 0;
  for (const A of s.shops) for (const r of w.m.view(A) as any[]) {
    const id = r.itemDef, ta = s.townOf(A); if (!ta || !(r.have > 0)) continue;
    for (const tb of s.towns) { if (tb === ta) continue; let best = -Infinity;
      for (const B of s.shops) { if (s.townOf(B) !== tb) continue;
        const c = w.m.cargoEach(B, id); const q = c ?? sellPrice(s.SF, s.ECO, s.SF.newItem(id, 1), w.m.def(B, id) ? w.m.sellMul(B, id) : 1, w.m.townMul(B, id));
        if (q !== null && q > best) best = q; }
      if (best === -Infinity) continue; routes++;
      const m = best - r.price, cargo = TT.isCargo(id); if (m > 0 && !cargo) plainPaying++;
      if (m > 0) rows.push({ id, from: ta, to: tb, buy: r.price, pay: best, m, cargo });
    }
  }
  return { routes, paying: rows.length, plainPaying, rows: rows.sort((a, b) => b.m - a.m) };
}

/* 2. one trader for `hours` real hours on a loop of legs: at each leg's start buy a load of its good (none: walk empty), walk, sell it
   across the keepers of the town at the end. A one-way run is [X a>b, - b>a]; a round trip [X a>b, Y b>a]. */
type Leg = { id: string | null; from: string; to: string };
export function runLoop(s: S, legs: Leg[], carryKg: number, hours = 3) {
  const w = world(s), end = w.now + hours * 3600; let gold = 0, units = 0, laps = 0, i = 0;
  for (;;) {
    const L = legs[i % legs.length], t = s.walkS(L.from, L.to); if (w.now + t > end) break;
    let n = 0, cost = 0; const sellers = s.shops.filter(p => s.townOf(p) === L.to);
    if (L.id) { const id = L.id, home = homeOf(s, id), room = Math.floor(carryKg / s.SF.ITEMS[id].kg);
      while (n < Math.min(room, w.m.have(home, id))) {   // buy while the next unit still pays more than it costs, at the demand the load will meet
        const p = w.m.price(home, id)!, pay = w.m.cargoQuote(sellers[0], id, n + 1).gold - w.m.cargoQuote(sellers[0], id, n).gold;
        if (pay <= p) break; const b = w.m.buy(home, id, 1, Infinity); if (!b.ok) break; cost += b.cost; n++;
        const pu = w.P.of(home.key); pu.g = Math.min(PURSES.cap, pu.g + b.cost);
      } }
    w.tick(t); let left = n, got = 0;
    if (L.id) for (const B of sellers) { if (!left) break; const pu = w.P.of(B.key), q = w.m.cargoQuote(B, L.id, left, pu.g); if (!q.qty) continue; pu.g -= q.gold; w.m.cargoSold(B, L.id, q.qty); left -= q.qty; got += q.gold; }
    gold += got - cost; units += n - left; i++; if (i % legs.length === 0) laps++;   // what no purse could take is written off (a loss)
  }
  return { legs: legs.map(l => (l.id || '-') + ' ' + l.from + '>' + l.to).join(', '), lapMin: legs.reduce((a, l) => a + s.walkS(l.from, l.to), 0) / 60, laps, units, perHour: Math.round(gold / hours) };
}
/* every one-way run and every round trip (a good out, another good back), on foot (60 kg free) and with a pack horse */
export function solo(s: S) {
  const ids = Object.keys(TT.CARGO), out: (ReturnType<typeof runLoop> & { carry: string })[] = [];
  const carries: [string, number][] = [['foot', 60], ['horse', s.SF.SK.packKg('pack_horse') + 60]];
  for (const [cn, kg] of carries) {
    for (const x of ids) for (const to of Object.keys(TT.CARGO[x].want)) {
      const a = TT.CARGO[x].home; out.push(Object.assign(runLoop(s, [{ id: x, from: a, to }, { id: null, from: to, to: a }], kg), { carry: cn }));
      for (const y of ids) if (TT.CARGO[y].home === to && TT.want(a, y)) out.push(Object.assign(runLoop(s, [{ id: x, from: a, to }, { id: y, from: to, to: a }], kg), { carry: cn }));
    }
  }
  return out.sort((p, q) => q.perHour - p.perHour);
}

/* 3. the bot farm: many traders, every route, no travel, no weight; the realm's take an hour against the promised bound */
export function botFarm(s: S, bots = 30, hours = 6) {
  const w = world(s); let gold = 0;
  const step = 60, homes = Object.keys(TT.CARGO).map(id => ({ id, home: homeOf(s, id) }));
  for (let t = 0; t < hours * 3600; t += step) {
    for (let b = 0; b < bots; b++) for (const { id, home } of homes) for (const to of Object.keys(TT.CARGO[id].want)) {
      for (const B of s.shops.filter(p => s.townOf(p) === to)) {
        const pu = w.P.of(B.key), pay = w.m.cargoEach(B, id), p = w.m.price(home, id);
        if (pay === null || p === null || pay <= p || pu.g < pay || w.m.have(home, id) < 1) continue;
        const r = w.m.buy(home, id, 1, Infinity); if (!r.ok) continue; const hp = w.P.of(home.key); hp.g = Math.min(PURSES.cap, hp.g + r.cost);
        pu.g -= pay; w.m.cargoSold(B, id, 1); gold += pay - r.cost;
      }
    }
    w.tick(step);
  }
  /* the promise: after each town's first DEPTH units of each good, no more than DRAIN units a game hour at (want - BUY_LO) × list each */
  let perGameHour = 0, once = 0;
  for (const id of Object.keys(TT.CARGO)) for (const to of Object.keys(TT.CARGO[id].want)) { const L = s.ECO.prices[id], wnt = TT.want(to, id); perGameHour += TT.boundPerHour(L, wnt); once += TT.TRADE.DEPTH * L * (wnt - TT.TRADE.BUY_LO); }
  /* and the home shelves: a quarter of the target (SIM.mktTarget) a game hour, each unit at most (the best want - BUY_LO) × list over its cost */
  let supply = 0, shelf = 0;
  for (const id of Object.keys(TT.CARGO)) { const L = s.ECO.prices[id], tg = s.SIM.mktTarget(L, true), top = Math.max(...Object.keys(TT.CARGO[id].want).map(t => TT.want(t, id))) - TT.TRADE.BUY_LO;
    supply += s.SIM.MKT_CFG.restock * tg * L * top; shelf += tg * L * top; }
  const demandPerHour = perGameHour * 3600 / HOUR, supplyPerHour = supply * 3600 / HOUR;
  const bound = Math.min(once + demandPerHour * hours, shelf + supplyPerHour * hours);
  return { bots, hours, perHour: Math.round(gold / hours), total: Math.round(gold), bound: Math.round(bound), boundPerHour: Math.round(Math.min(demandPerHour, supplyPerHour)) };
}

export function report(s = setup()) { return { sweep: sweepRoutes(s), runs: solo(s), farm: botFarm(s) }; }

if (require.main === module) {
  const r = report();
  console.log(`routes checked: ${r.sweep.routes}; paying: ${r.sweep.paying} (plain shop goods paying: ${r.sweep.plainPaying})`);
  for (const x of r.sweep.rows) console.log(`  ${x.id.padEnd(12)} ${x.from.padEnd(9)} > ${x.to.padEnd(9)} buy ${x.buy} pay ${x.pay} (+${x.m})`);
  console.log(`one trader, 3 real hours, walking (on foot 60 kg free, or with a pack horse): ${r.runs.length} runs, ${r.runs.filter(x => x.perHour > 0).length} pay`);
  for (const x of r.runs.slice(0, Number(process.env.TOP || 25))) console.log(`  ${String(x.perHour).padStart(5)} gold/h  ${x.carry.padEnd(5)} ${x.legs} (lap ${x.lapMin.toFixed(1)} min, ${x.laps} laps, ${x.units} sold)`);
  const foot = r.runs.find(x => x.carry === 'foot')!;
  console.log(`best solo: ${r.runs[0].perHour} gold an hour (${r.runs[0].carry}: ${r.runs[0].legs}); best on foot ${foot.perHour} (${foot.legs})`);
  console.log(`bot farm (${r.farm.bots} traders, ${r.farm.hours} h, no travel, no weight): ${r.farm.perHour} gold an hour, bound ${r.farm.bound} over the run (${r.farm.boundPerHour} an hour after the first loads)`);
  const bad = r.sweep.plainPaying > 0 || r.farm.total > r.farm.bound;
  console.log(bad ? 'FAIL a bound is broken' : 'ok   inside the bounds'); process.exit(bad ? 1 : 0);
}
