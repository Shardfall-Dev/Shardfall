/* MP-04-01, Living World step 2: the living market online (server/src/world/market.ts, docs/server/MARKET.md): shelves, prices
   that follow them, essentials that never run out, restock on the world clock from the towns' stores that the townsfolk fill, the
   keeper's curve for what it buys, and the living system 'market' (nobody online, save, restore, downtime). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy, sellPrice } from '../../../server/src/world/economy';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { marketSystem, MARKET, TOWN_STORES } from '../../../server/src/world/market';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const C = SIM.MKT_CFG;
const HOUR = Math.round(300 / MV.STEP);   // ticks in a game hour (a 120-minute day)
let n = 0;
function trader() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world(folk = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: folk ? loadTownsfolk(ROOT, T.hash) : null });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out };
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function beside(w: World, name: string, who: string) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const ch = trader(); const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = p.x; a.s.y = p.y; SF.addItem(a.ch.pack, SF.newItem('gold', 20000)); return { a, k };
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const gold = (c: any) => SF.count(c, 'gold');
const row = (v: any, id: string) => v.stock.find((r: any) => r.itemDef === id);

test('the counter shows the shelf: today’s price, how many, and “sold out” once the last of a good is bought; the price rises as it empties', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Buyer', 'Harl, smith'); const m = w.marketOf('realm')!;
  w.counter('Buyer', { op: 'open', at: k.nid }); const v0 = last(out, a, 'counter'), tg = SIM.mktTarget(SF.PRICES.dagger, false);
  assert.deepEqual([row(v0, 'dagger').price, row(v0, 'dagger').have], [SF.PRICES.dagger, tg], 'a full shelf at the list price');
  const prices: number[] = [];
  for (let i = 0; i < tg; i++) { const g0 = gold(a.ch.pack); assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'dagger' }), null); prices.push(g0 - gold(a.ch.pack)); }
  assert.ok(prices.every((p, i) => !i || p >= prices[i - 1]) && prices[prices.length - 1] > prices[0], 'dearer as the shelf empties: ' + prices);
  assert.ok(prices[prices.length - 1] <= Math.round(SF.PRICES.dagger * C.hi), 'never past ×1.5');
  assert.equal(row(last(out, a, 'counter'), 'dagger').left, 'sold out');
  const g1 = gold(a.ch.pack); assert.match(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'dagger' })!, /Sold out/); assert.equal(gold(a.ch.pack), g1, 'a refusal takes nothing');
  assert.equal(m.shelf(k.post).s.dagger, 0);
  /* only what is left: 'There are only 2 left.' */
  m.shelf(k.post).s.ironbar = 2; assert.match(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'ironbar', qty: 5 })!, /only 2 left/);
});

test('essentials never run out: below a few the keeper sells from emergency stock at the top price', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Healer', 'Gus, provisioner'); const m = w.marketOf('realm')!;
  m.shelf(k.post).s.bandage = 0; w.counter('Healer', { op: 'open', at: k.nid });
  const r = row(last(out, a, 'counter'), 'bandage'); assert.equal(r.have, C.minStack); assert.equal(r.left, 'last stock'); assert.equal(r.price, Math.round(SF.PRICES.bandage * C.hi));
  const g0 = gold(a.ch.pack); assert.equal(w.counter('Healer', { op: 'buy', at: k.nid, itemDef: 'bandage', qty: 5 }), null);
  assert.equal(g0 - gold(a.ch.pack), 5 * Math.round(SF.PRICES.bandage * C.hi)); assert.equal(m.stats.emergency, 5);
});

test('a purchase the backpack refuses puts the goods back on the shelf; the purse takes what a buyer pays', () => {
  const { w } = world(); const { a, k } = beside(w, 'Laden', 'Harl, smith'); const m = w.marketOf('realm')!, s = m.shelf(k.post);
  SF.addItem(a.ch.pack, SF.newItem('gold', 8000)); s.s.ringmail_tunic = 40; let why: string | null = null, bought = 0;   // CRAFT-16a: no shop sells plate; mail at its reference price
  for (let i = 0; i < 40 && !why; i++) { why = w.counter('Laden', { op: 'buy', at: k.nid, itemDef: 'ringmail_tunic' }); if (!why) bought++; }
  assert.match(why!, /too heavy/i); assert.equal(Math.round(s.s.ringmail_tunic), 40 - bought, 'the refused one is still on the shelf');
  const purse = w.pursesOf('realm')!; purse.of(k.post.key).g = 0; const g0 = gold(a.ch.pack);
  SF.removeQty(a.ch.pack, 'plate_chest', 99); w.inventoryChanged(a, false);
  assert.equal(w.counter('Laden', { op: 'buy', at: k.nid, itemDef: 'dagger' }), null); assert.equal(purse.gold(k.post.key), g0 - gold(a.ch.pack));
});

test('selling: a good the keeper sells goes on the shelf and a glut pays less; a good it does not sell pays the flat rate and is not tracked', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Seller', 'Harl, smith'); const m = w.marketOf('realm')!, s = m.shelf(k.post);
  const bars = SF.newItem('ironbar', 200); SF.addItem(a.ch.pack, bars, { kg: 1e9 }); w.inventoryChanged(a, false);
  const flat = sellPrice(SF, ECO, bars)!, n0 = s.s.ironbar;
  w.counter('Seller', { op: 'open', at: k.nid }); assert.equal(last(out, a, 'counter').offers[bars.sid], flat, 'at its target the curve is 1');
  assert.equal(w.counter('Seller', { op: 'sell', at: k.nid, item: bars.sid, qty: 40 }), null); assert.equal(s.s.ironbar, n0 + 40, 'onto the shelf');
  const after = last(out, a, 'counter').offers[bars.sid]; assert.ok(after < flat && after >= Math.floor(flat * C.sellLo), 'a glut pays less: ' + after);
  s.s.ironbar = 0; w.counter('Seller', { op: 'open', at: k.nid }); assert.equal(last(out, a, 'counter').offers[bars.sid], Math.floor(flat * C.sellHi), 'a shortage pays a little more');
  const meat = a.ch.pack.items.find((i: any) => i.id === 'cookedmeat'); assert.equal(last(out, a, 'counter').offers[meat.sid], sellPrice(SF, ECO, meat));
  assert.equal(w.counter('Seller', { op: 'sell', at: k.nid, item: meat.sid, qty: 1 }), null); assert.equal(s.s.cookedmeat, undefined, 'not the smith’s good: not tracked');
});

test('restock on the world clock: a quarter of the target a game hour; goods made from a material draw on the town’s stores, a trickle without', () => {
  const { w } = world(); w.placeKeepers('realm'); const m = w.marketOf('realm')!;
  const gus = keeper(w, 'Gus, provisioner'), brega = keeper(w, 'Brega, forgemistress'), ash = keeper(w, 'Ash, fletcher');
  assert.equal(m.inputOf('plate_chest', 'mynoc'), 'forge', 'Mynoc’s smith works from the forge yard'); assert.equal(m.inputOf('pine', 'skara'), 'pine'); assert.equal(m.inputOf('plate_chest', 'abeerdoom'), null, 'Abeerdoom is supplied from afar');
  const g = m.shelf(gus.post), b = m.shelf(brega.post), f = m.shelf(ash.post);
  const tgLute = SIM.mktTarget(SF.PRICES.lute, false), tgPine = SIM.mktTarget(SF.PRICES.pine, true), tgPlate = SIM.mktTarget(SF.PRICES.ringmail_tunic, false);   // CRAFT-16a: mail, since no shop sells plate
  g.s.lute = 0; b.s.ringmail_tunic = 0; f.s.pine = 0; m.stores.mynoc.forge = 0; m.stores.skara.pine = 1000;
  w.tick += HOUR; m.shelf(gus.post); m.shelf(brega.post); m.shelf(ash.post);
  assert.ok(Math.abs(g.s.lute - tgLute * C.restock) < 1e-6, 'from afar: a quarter an hour ' + g.s.lute);
  assert.ok(Math.abs(b.s.ringmail_tunic - tgPlate * C.restock * C.trickle) < 1e-6, 'no ore at the forge yard: a trickle ' + b.s.ringmail_tunic);
  assert.ok(Math.abs(f.s.pine - tgPine * C.restock) < 1e-6, 'logs in store: a quarter an hour'); assert.ok(m.stores.skara.pine < 1000, 'the logs are used: ' + m.stores.skara.pine);
  m.stores.mynoc.forge = 500; w.tick += HOUR * 10; m.shelf(brega.post);
  assert.equal(b.s.ringmail_tunic, tgPlate, 'full again, never past the target'); assert.ok(m.stores.mynoc.forge < 500);
  b.s.ringmail_tunic = tgPlate + 4; w.tick += HOUR; m.shelf(brega.post); assert.ok(b.s.ringmail_tunic < tgPlate + 4 && b.s.ringmail_tunic > tgPlate, 'a glut is sold off slowly');
});

test('the townsfolk fill the stores: Mynoc’s piles are the market’s, a haul sold goes into its town’s stores, only a material the town keeps', () => {
  const { w } = world(true); w.placeKeepers('realm'); w.placeFolk('realm'); const m = w.marketOf('realm')!;
  assert.equal(w.folk.get('realm')!.ore, m.stores.mynoc as any, 'one set of piles');
  assert.ok(m.store('vespar', 'fish', 8)); assert.equal(m.stores.vespar.fish, 8);
  assert.ok(!m.store('abeerdoom', 'ore', 8) && !m.store('vespar', 'ore', 8) && !m.store('vespar', 'fish', -3), 'nowhere to put it');
  assert.deepEqual(Object.keys(m.stores).sort(), Object.keys(TOWN_STORES).sort());
});

test('the living system: nobody online the pulse restocks every shop; saved and restored with the time away; bad rows and gone shops dropped', () => {
  const { w } = world(); w.placeKeepers('realm'); const m = w.marketOf('realm')!, posts = w.shopPosts();
  const sys = marketSystem(() => w.marketOf('realm'), () => w.shopPosts()); const gus = keeper(w, 'Gus, provisioner');
  m.shelf(gus.post).s.lute = 0; m.stores.vespar.fish = 12;
  w.tick += HOUR; sys.pulse!(5); assert.ok(m.shops.size === posts.length, 'every shop touched'); assert.ok(m.shelf(gus.post).s.lute > 0, 'restocked with nobody there');
  m.shelf(gus.post).s.lute = 0; const snap = JSON.parse(JSON.stringify(sys.snapshot()));
  assert.equal(snap.rows.length, posts.length); assert.ok(snap.rows.every((r: any) => r.g === undefined), 'the purse is D-03’s, not here'); assert.equal(snap.stores.vespar.fish, 12);
  assert.ok(JSON.stringify(snap).length < 64_000, 'a small row: ' + JSON.stringify(snap).length);
  const bad = Object.assign({}, snap, { rows: snap.rows.concat([{ k: 'gone:shop', t: 0, s: { dagger: 1 } }, { nope: 1 }]), stores: Object.assign({}, snap.stores, { vespar: { fish: 12, gold: 5 }, atlantis: { ore: 1 } }) });
  const { w: w2 } = world(); w2.placeKeepers('realm'); w2.tick = w.tick + HOUR * 2; const m2 = w2.marketOf('realm')!;
  marketSystem(() => w2.marketOf('realm'), () => w2.shopPosts()).restore({ version: MARKET.version, data: bad }, 600);
  assert.ok(!m2.shops.has('gone:shop')); assert.equal(m2.shops.size, posts.length); assert.equal(m2.stores.vespar.fish, 12); assert.equal((m2.stores.vespar as any).gold, undefined);
  const lute = m2.shelf(keeper(w2, 'Gus, provisioner').post).s.lute; assert.ok(Math.abs(lute - SIM.mktTarget(SF.PRICES.lute, false) * C.restock * 2) < 1e-6, 'two game hours away restocked it: ' + lute);
  assert.throws(() => sys.restore({ version: 2, data: snap }, 0), /unknown version/); assert.throws(() => sys.restore({ version: 1, data: {} }, 0), /no shelves/);
  sys.restore(null, 0); assert.equal(m.shops.size, 0); assert.equal(m.stores.vespar.fish, 0);
});
