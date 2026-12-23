/* MP-04-01b, Living World step 7: the travelling merchant online (server/src/world/merchant.ts, docs/server/MERCHANT.md). Tobin
   sells an hour at a market, sets out by day along the exported cart road with a loaded cart, Hale a step behind; arriving, the cargo
   goes onto the town's shelves (the living market) and a quarter of its worth into his purse. The nobody-online test: the trip takes
   as long with nobody watching, is saved as the living system 'merchant' and caught up after a restart. */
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
import { Merchant, merchantSystem, checkTrader, TRADER, type MerchantHost } from '../../../server/src/world/merchant';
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
function join(w: World, x: number, y: number) {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: 'Wren', accountId: 'acc', realmId: 'realm', info: { characterId: 'Wren', name: 'Wren', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}

test('the export: Tobin, Hale, his goods and a cart road between each market and the next, walkable with every door shut', () => {
  assert.equal(TD.name, 'Tobin, travelling merchant'); assert.equal(TD.escort!.name, 'Hale, caravan guard');
  assert.deepEqual(TD.route, ['mynoc', 'vespar']);
  for (const id of ['bandage', 'arrow', 'ironbar', 'pickaxe']) assert.ok(TD.shop.includes(id), id);
  const w = COL.view(T.world); w.doors.forEach((_d, i) => COL.setDoor(w, i, false));
  for (const [k, r] of Object.entries(TD.roads)) {
    const L = len(r); assert.ok(L > 500 && L < 800, k + ' is ' + Math.round(L) + ' m');
    for (let i = 1; i < r.length; i++) { const n = Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6);
      for (let j = 0; j <= n; j++) assert.ok(COL.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * j / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * j / n), k + ' leg ' + i); }
  }
  for (const t of TD.route) { assert.ok(COL.canStand(T.world, ...TD.markets[t])); assert.ok(COL.canStand(T.world, ...TD.beside[t])); }
  const bad = JSON.parse(JSON.stringify(TD)); bad.roads['mynoc>vespar'][0] = [0, 0];
  assert.throws(() => checkTrader(bad), /does not join/);
  const none = JSON.parse(JSON.stringify(TD)); delete none.roads['vespar>mynoc'];
  assert.throws(() => checkTrader(none), /no road/);
});

test('nobody online: he sells his hour, sets out by day with a loaded cart, walks the road at his pace and unloads at Vespar', () => {
  const { w, m, out } = world(10), F = w.folk.get('realm')!;
  assert.equal(m.st.phase, 'selling'); assert.equal(m.st.town, 'mynoc');
  assert.deepEqual([m.tobin.s.x, m.tobin.s.y], TD.markets.mynoc); assert.ok(F.byNid.get(m.tobin.nid) === m.tobin && F.byNid.get(m.hale!.nid) === m.hale);
  assert.ok(!F.list.includes(m.tobin), 'he keeps no schedule of the townsfolk');
  steps(w, FOLK.thinkTicks + 1);   // a fresh realm: his hour is long over, it is ten in the morning
  assert.equal(m.st.phase, 'travel'); assert.equal(m.st.dest, 'vespar'); assert.equal(m.tobin.act, 'travel'); assert.equal(m.tobin.doing, 'walk');
  const cargo = m.st.cargo.map(c => ({ ...c })); assert.ok(cargo.length > 0 && cargo.length <= 6);
  const v = m.cargoValue(); assert.ok(v > 100 && v <= TRADER.value, 'the cart is worth ' + v);
  assert.ok(cargo.every(c => TD.shop.includes(c.id)));
  const d0 = m.st.d; steps(w, 200); const sp = (m.st.d - d0) / (200 * MV.STEP);
  assert.ok(Math.abs(sp - SF.WALK * TRADER.pace * MV.MOVE_SCALE) < .01, 'his pace ' + sp);
  assert.ok(Math.hypot(m.hale!.s.x - m.tobin.s.x, m.hale!.s.y - m.tobin.s.y) < 3, 'Hale a step behind him');
  assert.ok(out.every(([, t]) => t !== 'folk'), 'nobody to tell');
  /* a stretch of road later: still on the road, never off it */
  for (let k = 0; k < 10; k++) { steps(w, 40); assert.ok(COL.canStand(T.world, m.tobin.s.x, m.tobin.s.y)); }
  const mk = w.marketOf('realm')!, before = mk.stats.delivered, gold = m.st.gold;
  m.st.d = len(TD.roads['mynoc>vespar']) - .5; steps(w, 20);
  assert.equal(m.st.phase, 'selling'); assert.equal(m.st.town, 'vespar'); assert.equal(m.st.legs, 1); assert.deepEqual(m.st.cargo, []);
  assert.deepEqual([m.tobin.s.x, m.tobin.s.y], TD.markets.vespar);
  assert.ok(mk.stats.delivered > before, 'goods onto the shelves of Vespar (' + (mk.stats.delivered - before) + ')');
  assert.equal(m.st.gold, Math.min(TRADER.goldCap, gold + Math.floor(v * TRADER.cut)));
  assert.ok(Math.abs(m.st.until - (w.now + 300)) < 2, 'an hour at the market');
  steps(w, 60); assert.ok(Math.hypot(m.hale!.s.x - TD.beside.vespar[0], m.hale!.s.y - TD.beside.vespar[1]) < .2, 'Hale beside his stand');
});

test('he leaves only by day once his hour is up; a night at the market, asleep; back to Mynoc in the morning', () => {
  const { w, m, setHour } = world(10);
  steps(w, FOLK.thinkTicks + 1); m.st.d = len(TD.roads['mynoc>vespar']); steps(w, 2); assert.equal(m.st.town, 'vespar');
  steps(w, FOLK.thinkTicks * 2); assert.equal(m.st.phase, 'selling', 'within his hour');
  m.st.until = 0; setHour(20); steps(w, FOLK.thinkTicks + 1); assert.equal(m.st.phase, 'selling'); assert.equal(m.tobin.doing, 'sleep'); assert.equal(m.hale!.doing, 'sleep');
  setHour(17.2); steps(w, FOLK.thinkTicks + 1); assert.equal(m.st.phase, 'selling'); assert.equal(m.tobin.doing, 'trade');
  setHour(12.5); m.st.until = w.now + 100; steps(w, FOLK.thinkTicks + 1); assert.equal(m.tobin.doing, 'eat');
  m.st.until = 0; setHour(7); steps(w, FOLK.thinkTicks + 1); assert.equal(m.st.phase, 'travel'); assert.equal(m.st.dest, 'mynoc');
});

test('someone at the market sees him: entered as a townsperson who is the merchant, his call on setting out and on arriving', () => {
  const { w, m, out } = world(10);
  const a = join(w, TD.markets.mynoc[0] + 3, TD.markets.mynoc[1] + 1); steps(w, 2);
  const enter = out.find(([v, t, p]) => v === a && t === 'actor.enter' && p.nid === m.tobin.nid)?.[2];
  assert.ok(enter, 'Tobin entered'); assert.equal(enter.kind, 'folk'); assert.equal(enter.prof, 'trader'); assert.equal(enter.name, TD.name); assert.equal(enter.id, TD.id);
  assert.ok(out.some(([v, t, p]) => v === a && t === 'actor.enter' && p.nid === m.hale!.nid && p.prof === 'guard'), 'Hale entered');
  steps(w, FOLK.thinkTicks);
  const go = out.find(([v, t, p]) => v === a && t === 'folk' && p.nid === m.tobin.nid && p.say);
  assert.ok(go, 'a word on setting out'); assert.equal(go![2].say, 'On to Vespar!'); assert.equal(go![2].dest, 'vespar'); assert.equal(go![2].act, 'travel');
  steps(w, 40); assert.ok(out.some(([v, t, p]) => v === a && t === 'state' && p.moves.some((r: number[]) => r[0] === m.tobin.nid)), 'his steps are sent');
  /* a character at Vespar market hears him arrive */
  a.s.x = TD.markets.vespar[0] + 2; a.s.y = TD.markets.vespar[1] + 1; (w as any).place(a);
  m.st.d = len(TD.roads['mynoc>vespar']) - .2; steps(w, 4);
  assert.ok(out.some(([v, t, p]) => v === a && t === 'folk' && p.nid === m.tobin.nid && p.say === 'Fresh goods from the road!'));
});

test('the living system: saved mid-road, caught up after a restart (arriving if the time away was long enough); bad rows refused', () => {
  const { w, m } = world(10); steps(w, FOLK.thinkTicks + 1); steps(w, 400);
  const sys = merchantSystem(() => m), snap = JSON.parse(JSON.stringify(sys.snapshot()));
  assert.equal(snap.phase, 'travel'); assert.ok(snap.d > 40); assert.ok(snap.cargo.length > 0);
  const b = world(10), sys2 = merchantSystem(() => b.m);
  sys2.restore({ version: TRADER.version, data: snap }, 60);
  const sp = SF.WALK * TRADER.pace * MV.MOVE_SCALE;
  assert.equal(b.m.st.phase, 'travel'); assert.ok(Math.abs(b.m.st.d - (snap.d + sp * 60)) < .05); assert.deepEqual(b.m.st.cargo, snap.cargo);
  assert.ok(Math.hypot(b.m.tobin.s.x - m.tobin.s.x, b.m.tobin.s.y - m.tobin.s.y) > 100, 'further along the road');
  const c = world(10), sys3 = merchantSystem(() => c.m), mk = c.w.marketOf('realm')!, d0 = mk.stats.delivered;
  sys3.restore({ version: TRADER.version, data: snap }, 3600);
  assert.equal(c.m.st.phase, 'selling'); assert.equal(c.m.st.town, 'vespar'); assert.deepEqual(c.m.st.cargo, []); assert.ok(mk.stats.delivered > d0);
  assert.deepEqual([c.m.tobin.s.x, c.m.tobin.s.y], TD.markets.vespar);
  for (const bad of [{ ...snap, phase: 'flying' }, { ...snap, town: 'atlantis' }, { ...snap, dest: 'mynoc' }, { ...snap, d: -1 }, { ...snap, cargo: 'lots' }])
    assert.throws(() => merchantSystem(() => world(10).m).restore({ version: TRADER.version, data: bad }, 0), /merchant row/);
  assert.throws(() => sys3.restore({ version: 99, data: snap }, 0), /unknown version/);
  const odd = world(10); merchantSystem(() => odd.m).restore({ version: TRADER.version, data: { ...snap, cargo: [{ id: 'no_such_thing', qty: 3 }, snap.cargo[0]] } }, 0);
  assert.deepEqual(odd.m.st.cargo, [snap.cargo[0]], 'an unknown good is dropped');
  const fresh = world(10); fresh.m.st.legs = 4; merchantSystem(() => fresh.m).restore(null, 0); assert.equal(fresh.m.st.legs, 0); assert.equal(fresh.m.st.town, 'mynoc');
});

test('danger on the road: a creature that would fight a citizen in sight, and he hurries; goods left on the cart go out again', () => {
  let danger = false, now = 1, hour = 10, told: string[] = [];
  const host: MerchantHost = { now: () => now, hour: () => hour, hourSeconds: () => 300, world: () => T.world, nextNid: (() => { let n = 1; return () => n++; })(), place: () => {}, told: (_f, s) => { if (s) told.push(s); },
    danger: () => danger ? {} : null, hears: () => true, deliver: () => 0, prices: () => ECO.prices, validItem: id => !!SF.ITEMS[id] };
  const m = new Merchant('realm', TD, SIM, host, SF.WALK, SIM.stream(7, 'test'));
  m.think(); assert.equal(m.st.phase, 'travel'); assert.deepEqual(told, ['On to Vespar!']);
  const sp = SF.WALK * TRADER.pace * MV.MOVE_SCALE;
  let d = m.st.d; m.step(1); assert.ok(Math.abs(m.st.d - d - sp) < 1e-6);
  danger = true; m.think(); d = m.st.d; m.step(1); assert.ok(Math.abs(m.st.d - d - sp * TRADER.hurry) < 1e-6, 'hurrying'); assert.equal(m.stats.hurried, 1);
  danger = false; m.think(); d = m.st.d; m.step(1); assert.ok(Math.abs(m.st.d - d - sp) < 1e-6);
  /* an unfinished leg: the cart as it was goes out again */
  const cargo = m.st.cargo.slice(); m.st.phase = 'selling'; m.st.dest = null; m.st.until = 0; m.think();
  assert.deepEqual(m.st.cargo, cargo);
  /* without the market the cart is still unloaded: arriving empties it */
  m.st.d = 1e9; m.step(.05); assert.equal(m.st.phase, 'selling'); assert.deepEqual(m.st.cargo, []); assert.deepEqual(told.slice(-1), ['Fresh goods from the road!']);
});

test('Tobin delivers only recovered cargo after a partial loss and does not unload it on the next restore', () => {
  const { w, m } = world(10);
  const stores = [{ id: 'cloth', qty: 6 }, { id: 'bandage', qty: 8 }, { id: 'arrow', qty: 3 }];
  m.st.cargo = stores.map(line => ({ ...line }));
  m.depart();
  m.st.d = 150;
  steps(w, 2);
  const tobin = m.fighterOf(m.tobin)!;
  m.hurt(tobin, tobin.max * .7, { nid: 1, name: 'road bandit', creature: true, raider: true, raiders: 2 });
  assert.deepEqual(m.st.cargo, []);
  const pile = [...w.remains.values()].find(r => r.id === m.st.lost?.id);
  assert.ok(pile);
  const counts = (items: { id: string; qty: number }[]) => Object.fromEntries(items.map(it => [it.id, it.qty]));
  assert.deepEqual(counts(pile.cont.items), { cloth: 6, bandage: 8, arrow: 3 });
  const player = join(w, pile.s.x, pile.s.y);
  const cloth = pile.cont.items.find((it: any) => it.id === 'cloth');
  const playerCloth = () => player.ch.pack.items.filter((it: any) => it.id === 'cloth').reduce((n: number, it: any) => n + it.qty, 0);
  const before = playerCloth();
  assert.equal(w.item(player.characterId, { op: 'take', from: pile.nid, item: cloth.sid, qty: 2 }), null);
  assert.equal(playerCloth() - before, 2);
  assert.deepEqual(counts(pile.cont.items), { cloth: 4, bandage: 8, arrow: 3 });

  const pop = w.populations.get('realm')!;
  for (const c of [...pop.creatures]) {
    if (!c.pet && Math.hypot(c.s.x - m.tobin.s.x, c.s.y - m.tobin.s.y) < 80) pop.banish(c);
  }
  for (let k = 0; k < 1200 && m.st.lost; k++) w.step();
  assert.equal(m.st.lost, null);
  assert.deepEqual(counts(m.st.cargo), { cloth: 4, bandage: 8, arrow: 3 });
  assert.ok(!w.remains.has(pile.nid));

  const snapshot = (merchant: Merchant) => JSON.parse(JSON.stringify(merchantSystem(() => merchant).snapshot()));
  const restore = (merchant: Merchant, data: unknown, away: number) => merchantSystem(() => merchant).restore({ version: TRADER.version, data }, away);
  const reloaded = world(10);
  const market = reloaded.w.marketOf('realm')!;
  const posts = ECO.posts.filter(p => p.kind === 'shop' && p.town === 'vespar');
  const stock = (mk: typeof market, id: string) => posts.reduce((n, p) => n + (mk.shelf(p).s[id] ?? 0), 0);
  const clothBefore = stock(market, 'cloth'), bandagesBefore = stock(market, 'bandage');
  const travel = snapshot(m);
  restore(reloaded.m, travel, 3600);
  assert.equal(reloaded.m.st.town, 'vespar');
  assert.equal(reloaded.m.st.legs, travel.legs + 1);
  assert.deepEqual(reloaded.m.st.cargo, []);
  assert.equal(stock(market, 'cloth') - clothBefore, 4);
  assert.equal(stock(market, 'bandage') - bandagesBefore, 8);
  assert.equal(market.stats.delivered, 12);
  assert.equal(reloaded.m.stats.offered, 15);
  assert.equal(stock(market, 'arrow'), 0);
  assert.equal(reloaded.m.st.gold, Math.min(TRADER.goldCap, travel.gold + Math.floor(m.cargoValue() * TRADER.cut)));

  const again = world(10), restoredMarket = again.w.marketOf('realm')!;
  restoredMarket.unpack(JSON.parse(JSON.stringify(market.pack(ECO.posts))), ECO.posts);
  restore(again.m, snapshot(reloaded.m), 3600);
  assert.equal(again.m.st.legs, reloaded.m.st.legs);
  assert.equal(again.m.st.gold, reloaded.m.st.gold);
  assert.equal(stock(restoredMarket, 'cloth'), stock(market, 'cloth'));
  assert.equal(stock(restoredMarket, 'bandage'), stock(market, 'bandage'));
  assert.equal(restoredMarket.stats.delivered, 0);
});
