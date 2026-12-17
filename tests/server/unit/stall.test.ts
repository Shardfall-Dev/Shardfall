/* MP-04-01d: trading with the travelling merchant at his stall online (server/src/world/merchant.ts stall, world.ts keeperAt;
   docs/server/MERCHANT.md "His stall"). While Tobin is at a market and alive he keeps a shop counter as offline (townlife.js
   lifeTalk: SHOPS.trader while selling): his own shelf in the living market (restocked from the stores of the town he is at),
   his own D-03 purse, the counters' rules and journal. On the road he names the market to find him at; dead, nobody is there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk, FOLK } from '../../../server/src/world/townsfolk';
import { stallKey } from '../../../server/src/world/merchant';
import { marketSystem } from '../../../server/src/world/market';
import { pursesSystem, PURSES } from '../../../server/src/world/purses';
import { defaultSystems } from '../../../server/src/world/living';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const TD = FD.trader!;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  w.openRealm('realm');
  return { w, out, c, m: w.folk.get('realm')!.merchant!, setHour: (h: number) => { c.t = clockAt(h); } };
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const len = (r: number[][]) => r.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0);
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const gold = (c: any) => SF.count(c, 'gold');
function join(w: World, name: string, x: number, y: number) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: name + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
  a.s.x = p.x; a.s.y = p.y; SF.addItem(a.ch.pack, SF.newItem('gold', 2000)); return a;
}

test('at Mynoc market his stall is a shop: his goods off his own shelf, paid into his own purse, his sales from it', () => {
  const { w, m, out } = world(10), at = m.tobin.nid;
  const a = join(w, 'Wren', TD.markets.mynoc[0] + 1.5, TD.markets.mynoc[1] + .5);
  assert.equal(m.stall.key, stallKey(TD)); assert.equal(m.stall.kind, 'shop'); assert.equal(m.stall.role, 'trader'); assert.equal(m.stall.town, 'mynoc');
  assert.ok(!ECO.posts.some(p => p.key === m.stall.key), 'not one of the exported posts: his counter moves with him');
  assert.equal(w.counter('Wren', { op: 'open', at }), null);
  const v = last(out, a, 'counter'); assert.equal(v.nid, at); assert.equal(v.kind, 'shop'); assert.equal(v.role, 'trader'); assert.equal(v.name, TD.name);
  assert.deepEqual(v.stock.map((r: any) => r.itemDef).sort(), ECO.shops.trader.slice().sort(), 'SHOPS.trader, as offline');
  assert.equal(v.purse, PURSES.purse);
  const mk = w.marketOf('realm')!, shelf = mk.shelf(m.stall), b0 = shelf.s.bandage ?? SIM.mktTarget(SF.PRICES.bandage, true), g0 = gold(a.ch.pack);
  assert.equal(w.counter('Wren', { op: 'buy', at, itemDef: 'bandage', qty: 3 }), null);
  const paid = g0 - gold(a.ch.pack); assert.ok(paid > 0); assert.equal(SF.count(a.ch.pack, 'bandage') >= 3, true);
  assert.equal(mk.shelf(m.stall).s.bandage, b0 - 3, 'off his own shelf');
  assert.equal(w.pursesOf('realm')!.gold(m.stall.key), Math.min(PURSES.cap, PURSES.purse + paid), 'into his purse');
  assert.match(w.counter('Wren', { op: 'buy', at, itemDef: 'dagger' })!, /not for sale here/, 'only his own goods');
  /* selling to him: paid out of his purse */
  assert.match(w.counter('Wren', { op: 'sell', at, item: (() => { const x = SF.newItem('arrow', 5); SF.addItem(a.ch.pack, x, { kg: 1e9 }); w.inventoryChanged(a, false); return x.sid; })(), qty: 5 })!, /will not buy/, 'CRAFT-16a: arrows cost under half a coin to make; no shop buys them');
  const it = SF.newItem('silverjack', 20); SF.addItem(a.ch.pack, it, { kg: 1e9 }); w.inventoryChanged(a, false); const p0 = w.pursesOf('realm')!.gold(m.stall.key), g1 = gold(a.ch.pack);
  assert.equal(w.counter('Wren', { op: 'sell', at, item: it.sid, qty: 10 }), null);
  const got = gold(a.ch.pack) - g1; assert.ok(got > 0); assert.equal(w.pursesOf('realm')!.gold(m.stall.key), p0 - got);
  /* the counter's reach, as every counter (game.js atCounter) */
  a.s.x = TD.markets.mynoc[0] + 9; a.s.y = TD.markets.mynoc[1]; assert.match(w.counter('Wren', { op: 'open', at })!, /no longer at the counter/);
  /* his guard keeps no counter */
  assert.match(w.counter('Wren', { op: 'open', at: m.hale!.nid })!, /no one at that counter/);
});

test('on the road he trades with nobody; at Vespar his stall opens again, the shelf now drawing on Vespar', () => {
  const { w, m } = world(10), at = m.tobin.nid;
  steps(w, FOLK.thinkTicks + 1); assert.equal(m.st.phase, 'travel');
  const a = join(w, 'Pell', m.tobin.s.x + 1, m.tobin.s.y + .5); a.s.x = m.tobin.s.x + 1; a.s.y = m.tobin.s.y;
  assert.equal(w.counter('Pell', { op: 'open', at }), 'On the road to Vespar. Find me at the market there.');
  assert.equal(w.counter('Pell', { op: 'buy', at, itemDef: 'bandage' }), 'On the road to Vespar. Find me at the market there.');
  m.st.d = len(TD.roads['mynoc>vespar']) - .2; steps(w, 4); assert.equal(m.st.phase, 'selling'); assert.equal(m.stall.town, 'vespar');
  assert.deepEqual([m.stall.x, m.stall.y], TD.markets.vespar);
  a.s.x = TD.markets.vespar[0] + 1.2; a.s.y = TD.markets.vespar[1];
  assert.equal(w.counter('Pell', { op: 'buy', at, itemDef: 'bandage' }), null);
  assert.equal(w.marketOf('realm')!.townOf(m.stall), 'vespar');
});

test('dead, nobody is at his stall; murderers are refused as at every shop', () => {
  const { w, m } = world(10), at = m.tobin.nid;
  const a = join(w, 'Dunn', TD.markets.mynoc[0] + 1.5, TD.markets.mynoc[1] + .5);
  (w as any).notoOf = () => 'murderer';
  const g0 = gold(a.ch.pack); assert.notEqual(w.counter('Dunn', { op: 'buy', at, itemDef: 'bandage' }), null); assert.equal(gold(a.ch.pack), g0);
  (w as any).notoOf = () => 'innocent';
  const fr = m.fighterOf(m.tobin)!; m.hurt(fr, fr.max * 3, null); assert.ok(!m.tobinUp);
  assert.equal(w.counter('Dunn', { op: 'open', at }), 'There is no one at that counter.');
});

test('his shelf and purse are saved with the realm\'s and come back after a restart', () => {
  const { w, m } = world(10), at = m.tobin.nid;
  join(w, 'Iva', TD.markets.mynoc[0] + 1.5, TD.markets.mynoc[1] + .5);
  assert.equal(w.counter('Iva', { op: 'buy', at, itemDef: 'pickaxe' }), null);
  const keys = w.shopPostsOf('realm').map(p => p.key); assert.ok(keys.includes(m.stall.key)); assert.equal(keys.length, w.shopPosts().length + 1);
  const ms = marketSystem(() => w.marketOf('realm'), () => w.shopPostsOf('realm')), ps = pursesSystem(() => w.pursesOf('realm'));
  const mSnap = JSON.parse(JSON.stringify(ms.snapshot())), pSnap = JSON.parse(JSON.stringify(ps.snapshot()));
  assert.ok(pSnap.g[m.stall.key] > PURSES.purse, 'his purse in the row');
  const had = w.marketOf('realm')!.shelf(m.stall).s.pickaxe;
  const b = world(10); marketSystem(() => b.w.marketOf('realm'), () => b.w.shopPostsOf('realm')).restore({ version: 1, data: mSnap }, 0);
  pursesSystem(() => b.w.pursesOf('realm')).restore({ version: 1, data: pSnap }, 0);
  assert.equal(b.w.marketOf('realm')!.shelf(b.m.stall).s.pickaxe, had, 'his shelf came back');
  assert.equal(b.w.pursesOf('realm')!.gold(b.m.stall.key), Math.floor(pSnap.g[m.stall.key]), 'his purse came back');
  assert.ok(defaultSystems(b.w, 'realm').some(s => s.key === 'market'));
});
