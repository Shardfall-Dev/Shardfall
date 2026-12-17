/* Server Economy v1: the counters (bankers and shopkeepers at their posts), buying and selling at the build's prices, the bank,
   gold conservation and the protocol v6 counter message. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { loadEconomy, sellPrice, stockOf, ECONOMY, SHORT_PURSE, PART_PURSE } from '../../../server/src/world/economy';
import { PURSES, pursesSystem } from '../../../server/src/world/purses';
import { defaultSystems } from '../../../server/src/world/living';
import { allItems, rowsOf } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function trader(stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; const saved: string[] = []; const trades: any[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.onTrade = t => trades.push(t);
  return { w, out, saved, trades };
}
function join(w: World, name: string, x: number, y: number, ch = trader()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
/* a character standing beside a keeper (within the counter's reach) */
function beside(w: World, name: string, who: string, ch = trader()) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  const a = join(w, name, p.x, p.y, ch); a.s.x = p.x; a.s.y = p.y; assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) <= ECO.reach, who + ' within reach');
  return { a, k };
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const gold = (c: any) => SF.count(c, 'gold');
const units = (ch: any) => { const m: Record<string, number> = {}; for (const it of allItems(ch)) m[it.id] = (m[it.id] || 0) + it.qty; return m; };

test('protocol v6+: counter commands are validated; a price or an amount of gold is never accepted', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p }));
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(P.PROTOCOL_VERSION >= 6);
  for (const p of [{ op: 'open', at: 3 }, { op: 'buy', at: 3, itemDef: 'bandage', qty: 10 }, { op: 'buy', at: 3, itemDef: 'plate_chest' }, { op: 'sell', at: 3, item: id }, { op: 'sell', at: 3, item: id, qty: 4 },
    { op: 'deposit', at: 3, item: id }, { op: 'depositgold', at: 3 }, { op: 'depositworn', at: 3, slot: 'weapon' }, { op: 'withdraw', at: 3, item: id }])
    assert.ok(ok(p).ok, JSON.stringify(p));
  for (const p of [{ op: 'steal', at: 3 }, { op: 'open' }, { op: 'open', at: 0 }, { op: 'open', at: 'banker' }, { op: 'buy', at: 3 }, { op: 'buy', at: 3, itemDef: 'Bandage!' }, { op: 'buy', at: 3, itemDef: 'bandage', price: 0 },
    { op: 'sell', at: 3, item: id, gold: 999 }, { op: 'sell', at: 3 }, { op: 'sell', at: 3, item: 'sword' }, { op: 'buy', at: 3, itemDef: 'bandage', qty: 0 }, { op: 'buy', at: 3, itemDef: 'bandage', qty: 2.5 }, { op: 'withdraw', at: 3 }, { op: 'depositworn', at: 3 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
  assert.equal(P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'trade', p: {} })).ok, false, 'a trade message needs its op (MP-06-02: trade is a client message now)');
  assert.ok(P.SERVER.includes('counter'));
});

test('the exported counters are the build’s: every bank and shop, stock that exists, the price list the rules use', () => {
  assert.equal(ECO.world, T.hash);
  assert.ok(ECO.posts.length >= 20); assert.equal(ECO.posts.filter(p => p.kind === 'bank').length, 10);   // v0.77: Abeerdoom adds two bankers at West Bank and two at East Bank
  for (const name of ['Odile, banker', 'Gus, provisioner', 'Harl, smith', 'Crow, camp strongbox', 'Quill, Vespar banker', 'Sela, college bank']) assert.ok(ECO.posts.some(p => p.name === name), name);
  assert.ok(!ECO.posts.some(p => p.role === 'trader'), 'the travelling merchant has no post');
  for (const p of ECO.posts) { assert.ok(COL.nearestStand(T.world, p.x, p.y, 3), p.name + ' stands in the world'); if (p.kind === 'shop') assert.ok(ECO.shops[p.role] && ECO.shops[p.role].length, p.name + ' sells something'); }
  for (const r of Object.keys(ECO.shops)) for (const id of ECO.shops[r]) { assert.ok(SF.ITEMS[id], r + ' ' + id); assert.equal(ECO.prices[id], SF.PRICES[id], 'price of ' + id); }
  for (const id of Object.keys(ECO.prices)) assert.equal(ECO.prices[id], SF.PRICES[id], 'the server rules price ' + id + ' like the build');
  assert.throws(() => loadEconomy(ROOT, 'deadbeef'), /exported for world/);
});

test('keepers stand at their posts and are announced like any body in view (actor.enter kind npc)', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Look', 'Gus, provisioner');
  assert.equal(w.keepers.size, ECO.posts.length); w.step();
  const e = out.find(m => m[0] === a && m[1] === 'actor.enter' && m[2].nid === k.nid); assert.ok(e, 'the provisioner is announced');
  assert.deepEqual({ kind: e![2].kind, role: e![2].role, counter: e![2].counter, name: e![2].name }, { kind: 'npc', role: 'provisioner', counter: 'shop', name: 'Gus, provisioner' });
  const x = k.s.x; for (let i = 0; i < 40; i++) w.step(); assert.equal(k.s.x, x, 'a keeper keeps the post');
  join(w, 'Second', a.s.x, a.s.y); assert.equal(w.keepers.size, ECO.posts.length, 'one set of keepers per realm');
});

test('a shop: open shows the stock at the build’s prices and what it pays; buying charges gold and saves at once', () => {
  const { w, out, saved, trades } = world(); const { a, k } = beside(w, 'Buyer', 'Gus, provisioner');
  assert.equal(w.counter('Buyer', { op: 'open', at: k.nid }), null);
  const v = last(out, a, 'counter'); assert.equal(v.kind, 'shop'); assert.equal(v.gold, 100);
  assert.equal(JSON.stringify(v.stock), JSON.stringify(stockOf(SF, ECO, k.post, w.marketOf('realm'))));   // MP-04-01: the living market's shelf assert.ok(v.stock.some((s: any) => s.itemDef === 'bandage' && s.price === SF.PRICES.bandage));
  assert.ok(Object.keys(v.offers).every(sid => a.ch.pack.items.some((i: any) => i.sid === sid && !i.starter)), 'offers only for what it would buy');
  const b0 = SF.count(a.ch.pack, 'bandage');
  assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'bandage', qty: 10 }), null);
  assert.equal(gold(a.ch.pack), 100 - SF.PRICES.bandage * 10); assert.equal(SF.count(a.ch.pack, 'bandage'), b0 + 10);
  assert.deepEqual(saved, ['Buyer']); assert.ok(last(out, a, 'inv')); assert.equal(last(out, a, 'counter').gold, gold(a.ch.pack));
  assert.deepEqual(trades.map(t => [t.op, t.itemDef, t.gold]), [['buy', 'bandage', -SF.PRICES.bandage * 10]]);
  assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'hatchet' }), null);
  const hatchet = a.ch.pack.items.find((i: any) => i.id === 'hatchet'); assert.ok(hatchet && typeof hatchet.sid === 'string', 'a bought item gets a server id');
});

test('buying is refused for what the shop does not sell, without the gold, beyond the carrying capacity, or more than one non-stacking item', () => {
  const { w, saved } = world(); const { a, k } = beside(w, 'Poor', 'Gus, provisioner'); const before = JSON.stringify(units(a.ch));
  assert.match(w.counter('Poor', { op: 'buy', at: k.nid, itemDef: 'plate_chest' })!, /not for sale here/);
  assert.match(w.counter('Poor', { op: 'buy', at: k.nid, itemDef: 'nosuchthing' })!, /not for sale here/);
  assert.match(w.counter('Poor', { op: 'buy', at: k.nid, itemDef: 'hatchet', qty: 2 })!, /one at a time/);
  assert.match(w.counter('Poor', { op: 'buy', at: k.nid, itemDef: 'bandage', qty: ECONOMY.maxBuy + 1 })!, /not for sale/);
  assert.equal(JSON.stringify(units(a.ch)), before, 'refusals change nothing');
  SF.removeQty(a.ch.pack, 'gold', gold(a.ch.pack));
  assert.match(w.counter('Poor', { op: 'buy', at: k.nid, itemDef: 'bandage' })!, /Not enough gold/);
  const h = beside(w, 'Laden', 'Harl, smith', trader({ str: 10, dex: 25, int: 45 })); SF.addItem(h.a.ch.pack, SF.newItem('gold', 8000));
  w.marketOf('realm')!.shelf(h.k.post).s.ringmail_tunic = 40;   // MP-04-01: a smith with mail enough to reach the weight limit (CRAFT-16a: no shop sells plate)
  let why: string | null = null; for (let i = 0; i < 40 && !why; i++) why = w.counter('Laden', { op: 'buy', at: h.k.nid, itemDef: 'ringmail_tunic' });
  assert.match(why!, /too heavy/i, 'mail until the weight limit stops it');
  assert.match(w.counter('Laden', { op: 'buy', at: h.k.nid, itemDef: 'plate_chest' })!, /not for sale/, 'CRAFT-16a: plate is player-made only'); assert.ok(SF.containerKg(h.a.ch.pack) <= SF.EQ.capFor(h.a.ch).kg + 1e-9);
  assert.ok(!saved.includes('Poor'), 'a refused purchase changes and saves nothing');
});

test('selling: anything tradeable at 40 % (a worn tool by its uses), never gold or starter gear; any shop buys', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Seller', 'Gus, provisioner');   // MP-04-01: a keeper who does not sell bars pays the flat rate for them
  const ore = SF.newItem('ironbar', 5); SF.addItem(a.ch.pack, ore); w.inventoryChanged(a, false);
  const g0 = gold(a.ch.pack), each = Math.max(1, Math.floor(SF.PRICES.ironbar * .4));
  assert.equal(sellPrice(SF, ECO, ore), each);
  assert.equal(w.counter('Seller', { op: 'sell', at: k.nid, item: ore.sid, qty: 2 }), null);
  assert.equal(gold(a.ch.pack), g0 + each * 2); assert.equal(ore.qty, 3);
  assert.equal(w.counter('Seller', { op: 'sell', at: k.nid, item: ore.sid, qty: 3 }), null); assert.ok(!a.ch.pack.items.includes(ore));
  assert.equal(gold(a.ch.pack), g0 + each * 5);
  const coins = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.match(w.counter('Seller', { op: 'sell', at: k.nid, item: coins.sid })!, /will not buy/);
  const journal = a.ch.pack.items.find((i: any) => i.starter); assert.match(w.counter('Seller', { op: 'sell', at: k.nid, item: journal.sid })!, /starter/);
  const meat = a.ch.pack.items.find((i: any) => i.id === 'cookedmeat'); assert.match(w.counter('Seller', { op: 'sell', at: k.nid, item: meat.sid, qty: meat.qty + 1 })!, /that many/);
  assert.match(w.counter('Seller', { op: 'sell', at: k.nid, item: '99999999-9999-4999-8999-999999999999' })!, /not in your backpack/);
  const tool = SF.newItem('pickaxe', 1, { cond: 100 }); tool.uses = 25; assert.equal(sellPrice(SF, ECO, tool), Math.max(1, Math.floor(SF.basePrice('pickaxe') * .4 * .25)));
  assert.equal(w.counter('Seller', { op: 'open', at: k.nid }), null); const offers = last(out, a, 'counter').offers;
  assert.equal(offers[meat.sid], SF.capBuyback('cookedmeat', Math.max(1, Math.floor(SF.basePrice('cookedmeat') * .4))));   // CRAFT-16a: never over the cap assert.equal(offers[journal.sid], undefined); assert.equal(offers[coins.sid], undefined);
});

test('the bank: deposit, all gold, a worn piece, withdraw within capacity — one account, saved, units conserved', () => {
  const { w, out, saved } = world(); const { a, k } = beside(w, 'Saver', 'Odile, banker'); const total0 = units(a.ch);
  assert.equal(w.counter('Saver', { op: 'open', at: k.nid }), null); assert.equal(last(out, a, 'counter').bank.length, 0);
  assert.equal(w.counter('Saver', { op: 'depositgold', at: k.nid }), null);
  assert.equal(gold(a.ch.pack), 0); assert.equal(gold(a.ch.bank), 100); assert.equal(last(out, a, 'counter').gold, 100);
  const meat = a.ch.pack.items.find((i: any) => i.id === 'cookedmeat'); assert.equal(w.counter('Saver', { op: 'deposit', at: k.nid, item: meat.sid }), null);
  assert.ok(a.ch.bank.items.includes(meat));
  assert.equal(w.counter('Saver', { op: 'depositworn', at: k.nid, slot: 'weapon' }), null);
  assert.equal(a.ch.equip.weapon, null); assert.ok(a.ch.bank.items.some((i: any) => i.id === 'sword'));
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'look'), 'others see the sword go');
  const rows = rowsOf(a.ch); assert.equal(rows.filter(r => r.container === 'bank').length, 3, 'the bank is in the saved rows');
  assert.deepEqual(units(a.ch), total0, 'nothing made or lost');
  const coins = a.ch.bank.items.find((i: any) => i.id === 'gold'); assert.equal(w.counter('Saver', { op: 'withdraw', at: k.nid, item: coins.sid }), null);
  assert.equal(gold(a.ch.pack), 100); assert.deepEqual(units(a.ch), total0);
  assert.match(w.counter('Saver', { op: 'withdraw', at: k.nid, item: '99999999-9999-4999-8999-999999999999' })!, /not in your bank/);
  assert.equal(w.counter('Saver', { op: 'depositgold', at: k.nid }), null);
  assert.match(w.counter('Saver', { op: 'depositgold', at: k.nid })!, /no gold/);
  assert.match(w.counter('Saver', { op: 'depositworn', at: k.nid, slot: 'weapon' })!, /Nothing is worn/);
  assert.ok(saved.filter(s => s === 'Saver').length >= 5, 'saved after every change');
  // the same account at another bank (game.js: one account at every bank)
  const far = keeper(w, 'Quill, Vespar banker'); const p = COL.nearestStand(T.world, far.s.x, far.s.y + 1.2, 6)!; a.s.x = p.x; a.s.y = p.y;
  assert.equal(w.counter('Saver', { op: 'open', at: far.nid }), null); assert.equal(last(out, a, 'counter').bank.length, a.ch.bank.items.length);
  // withdrawing beyond the carrying capacity is refused
  const heavy = SF.EQ.make('plate_chest', { origin: 'npc' }); a.ch.bank.items.push(heavy); w.inventoryChanged(a, false);
  for (let i = 0; i < 60; i++) SF.addItem(a.ch.pack, SF.EQ.make('plate_chest', { origin: 'npc' }));
  assert.match(w.counter('Saver', { op: 'withdraw', at: far.nid, item: heavy.sid })!, /heavy/i);
});

test('the bank: part of a stack comes out (a stack heavier than the pack can carry is no longer stuck); ids stay unique, units conserved (#492)', () => {
  const { w, out, saved } = world(); const { a, k } = beside(w, 'Splitter', 'Odile, banker'); const ch = a.ch;
  assert.equal(w.counter('Splitter', { op: 'open', at: k.nid }), null);
  const ore = SF.newItem('ore', 5000); ch.bank.items.push(ore); w.inventoryChanged(a, false);
  const total0 = units(ch); const sid0 = ore.sid; assert.ok(sid0, 'the banked stack has a persistent id');
  // the whole stack is too heavy for the pack: refused (the old dead end)
  assert.match(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: sid0 })!, /heav|carry/i);
  // bad amounts are refused before anything changes
  for (const qty of [0, -3, 1.5, 5001]) assert.ok(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: sid0, qty } as any), 'qty ' + qty + ' refused');
  assert.deepEqual(units(ch), total0); assert.equal(ore.qty, 5000);
  // a part comes out: the rest stays banked under the same id, the part is a new stack with its own id
  assert.equal(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: sid0, qty: 40 }), null);
  assert.equal(ore.qty, 4960); assert.equal(ore.sid, sid0); assert.ok(ch.bank.items.includes(ore));
  const part = ch.pack.items.filter((i: any) => i.id === 'ore'); assert.equal(part.reduce((n: number, i: any) => n + i.qty, 0), 40);
  assert.deepEqual(units(ch), total0, 'nothing made or lost');
  const sids = allItems(ch).map((i: any) => i.sid); assert.ok(sids.every((s: any) => typeof s === 'string' && s), 'every item has an id'); assert.equal(new Set(sids).size, sids.length, 'ids unique');
  // taking more joins the stack in the pack; the saved rows hold exactly the same ore
  assert.equal(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: sid0, qty: 10 }), null);
  assert.equal(ch.pack.items.filter((i: any) => i.id === 'ore').reduce((n: number, i: any) => n + i.qty, 0), 50); assert.equal(ore.qty, 4950);
  const rows = rowsOf(ch).filter((r: any) => r.item_def === 'ore' || r.def === 'ore' || r.id === 'ore'); assert.ok(rows.length >= 1);
  assert.ok(saved.filter(s => s === 'Splitter').length >= 2, 'saved after every change');
  // a whole stack that fits still moves whole, with its id; a part of something that does not stack is refused
  const meat = SF.newItem('cookedmeat', 3); ch.bank.items.push(meat); w.inventoryChanged(a, false); const meat0 = SF.count(ch.pack, 'cookedmeat');
  assert.equal(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: meat.sid, qty: 3 }), null); assert.equal(SF.count(ch.pack, 'cookedmeat'), meat0 + 3); assert.ok(!ch.bank.items.includes(meat));
  const sword = SF.EQ.make('sword', { origin: 'npc' }); ch.bank.items.push(sword); w.inventoryChanged(a, false);
  assert.ok(w.counter('Splitter', { op: 'withdraw', at: k.nid, item: sword.sid, qty: 2 }), 'a sword does not split');
  assert.ok(out.length > 0);
});

test('the counter is checked every time: reach, the right kind of keeper, a ghost, another realm, an unknown keeper', () => {
  const { w } = world(); const { a, k } = beside(w, 'Check', 'Gus, provisioner'); const bank = keeper(w, 'Odile, banker');
  assert.match(w.counter('Check', { op: 'depositgold', at: k.nid })!, /no bank/);
  if (Math.hypot(bank.s.x - a.s.x, bank.s.y - a.s.y) > ECO.reach + .5) assert.match(w.counter('Check', { op: 'open', at: bank.nid })!, /no longer at the counter/);
  const b = beside(w, 'Banker2', 'Odile, banker'); assert.match(w.counter('Banker2', { op: 'buy', at: b.k.nid, itemDef: 'bandage' })!, /does not trade/);
  a.s.x += 8; assert.match(w.counter('Check', { op: 'buy', at: k.nid, itemDef: 'bandage' })!, /no longer at the counter/); a.s.x -= 8;
  a.ghost = true; assert.match(w.counter('Check', { op: 'open', at: k.nid })!, /cannot see you/); a.ghost = false;
  assert.match(w.counter('Check', { op: 'open', at: 999999 })!, /no one at that counter/);
  const other = w.add({ characterId: 'Elsewhere', accountId: 'acc-x', realmId: 'realm-2', info: { characterId: 'Elsewhere', name: 'E', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: a.s.x, y: a.s.y }, stam: 50, ctx: MV.ctxFor(SF, trader()), ch: trader(), bound: 'quay' }).actor;
  other.s.x = a.s.x; other.s.y = a.s.y; assert.match(w.counter('Elsewhere', { op: 'open', at: k.nid })!, /no one at that counter/, 'keepers belong to their realm');
  const plain = new World(T, {}); assert.match(plain.counter('x', { op: 'open', at: 1 })!, /not available/);
});

test('gold is conserved through the bank and only buying and selling change it, by exactly the posted prices', () => {
  const { w } = world(); const s = beside(w, 'Ledger', 'Gus, provisioner'); const g0 = gold(s.a.ch.pack) + gold(s.a.ch.bank);
  w.counter('Ledger', { op: 'buy', at: s.k.nid, itemDef: 'bandage', qty: 3 }); w.counter('Ledger', { op: 'buy', at: s.k.nid, itemDef: 'cloth', qty: 2 });
  const spent = SF.PRICES.bandage * 3 + SF.PRICES.cloth * 2;
  const band = s.a.ch.pack.items.find((i: any) => i.id === 'bandage'), nb = band.qty; w.counter('Ledger', { op: 'sell', at: s.k.nid, item: band.sid, qty: nb });
  const got = SF.lotGold(band, nb, SF.capBuyback('bandage', Math.max(1, Math.floor(SF.basePrice('bandage') * .4))));   // GP-01: bandages are sold by the lot
  assert.ok(got >= 1, 'the lot pays');
  assert.equal(gold(s.a.ch.pack) + gold(s.a.ch.bank), g0 - spent + got);
});

/* ---------- owner decision D-03 (MP-06-01): shop purses, docs/server/SHOP_PURSES.md ---------- */
test('D-03: a shop pays out of its purse: part of a sale when short, nothing when empty; the counter shows what it can pay', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Dumper', 'Harl, smith'); const purses = w.pursesOf('realm')!;
  assert.equal(w.counter('Dumper', { op: 'open', at: k.nid }), null); assert.equal(last(out, a, 'counter').purse, PURSES.purse, 'a fresh purse is full');
  const bars = SF.newItem('ironbar', 500); SF.addItem(a.ch.pack, bars, { kg: 1e9 }); w.inventoryChanged(a, false);
  const each = sellPrice(SF, ECO, bars)!, g0 = gold(a.ch.pack) + gold(a.ch.bank), b0 = gold(a.ch.bank), can = Math.floor(PURSES.purse / each);
  assert.equal(w.counter('Dumper', { op: 'sell', at: k.nid, item: bars.sid, qty: 500 }), null);
  assert.equal(gold(a.ch.pack) + gold(a.ch.bank), g0 + can * each, 'paid for as many as the purse covers'); assert.equal(bars.qty, 500 - can, 'the rest stays in the pack');
  assert.equal(gold(a.ch.bank) - b0, can * each, 'QA 12-17 F3: still far past the carrying limit (500 bars), so the coins go into the bank');
  const v = last(out, a, 'counter'); assert.ok(v.say.startsWith(PART_PURSE), v.say); assert.equal(v.purse, PURSES.purse - can * each);
  assert.equal(w.counter('Dumper', { op: 'sell', at: k.nid, item: bars.sid, qty: 1 }), v.offers[bars.sid] > v.purse ? SHORT_PURSE : null);   // MP-04-01: a glut of bars pays less
  purses.of(k.post.key).g = 0;
  assert.equal(w.counter('Dumper', { op: 'sell', at: k.nid, item: bars.sid, qty: 1 }), SHORT_PURSE, 'an empty purse buys nothing');
  const gus = keeper(w, 'Gus, provisioner'); assert.equal(purses.gold(gus.post.key), PURSES.purse, 'each shop has its own purse');
  const there = w.add({ characterId: 'Realm2', accountId: 'acc-r2', realmId: 'realm-2', info: { characterId: 'Realm2', name: 'R', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: a.s.x, y: a.s.y }, stam: 50, ctx: MV.ctxFor(SF, trader()), ch: trader(), bound: null } as any);
  void there; assert.equal(w.pursesOf('realm-2')!.gold(k.post.key), PURSES.purse, 'and each realm its own');
});

/* QA #492 Stage 4 (the 30-game-day sandbox sim's item audit): a sale a short purse cuts down is journaled with the quantity that was
   sold, not the quantity asked for; the economy journal's item trail then adds up to the pieces that exist */
test('D-03 + MP-02-04: a sale cut short by the purse journals the units actually sold', () => {
  const { w } = world(); const L = new Ledger(); w.ledger = L; const { a, k } = beside(w, 'Halfsale', 'Harl, smith');
  const bars = SF.newItem('ironbar', 500); SF.addItem(a.ch.pack, bars, { kg: 1e9 }); w.inventoryChanged(a, false); L.takeCharacter('Halfsale');
  const each = sellPrice(SF, ECO, bars)!, can = Math.floor(PURSES.purse / each); assert.ok(can > 0 && can < 500);
  assert.equal(w.counter('Halfsale', { op: 'sell', at: k.nid, item: bars.sid, qty: 500 }), null);
  assert.equal(bars.qty, 500 - can, 'the purse bought only part of the stack');
  const row = L.takeCharacter('Halfsale').find(e => e.op === 'counter.sell')!;
  assert.deepEqual(row.items.map(m => [m.def, m.qty, m.from]), [['ironbar', can, 'Halfsale']], 'the row moves what was sold');
  assert.equal(row.gold, can * each);
  /* the rest sold whole to a fresh purse: the row says every unit of it */
  w.pursesOf('realm')!.of(k.post.key).g = PURSES.cap; const left = bars.qty;
  assert.equal(w.counter('Halfsale', { op: 'sell', at: k.nid, item: bars.sid, qty: left }), null);
  const sold = left - (a.ch.pack.items.includes(bars) ? bars.qty : 0), row2 = L.takeCharacter('Halfsale').find(e => e.op === 'counter.sell')!;
  assert.deepEqual(row2.items.map(m => [m.def, m.qty]), [['ironbar', sold]]);
});

test('D-03: purchases fill the purse up to its cap; a drained purse refills by the hour toward its baseline, never past it', () => {
  const { w } = world(); const { a, k } = beside(w, 'Shopper', 'Gus, provisioner'); const purses = w.pursesOf('realm')!, key = k.post.key;
  SF.addItem(a.ch.pack, SF.newItem('gold', 10000));
  purses.of(key).g = PURSES.cap - 5; assert.equal(w.counter('Shopper', { op: 'buy', at: k.nid, itemDef: 'bandage', qty: 10 }), null);
  assert.equal(purses.gold(key), PURSES.cap, 'what is above the cap leaves the economy');
  purses.of(key).g = 100; const t0 = w.tick, perHour = Math.round(3600 / MV.STEP);
  w.tick = t0 + perHour; assert.equal(purses.gold(key), 100 + PURSES.refillPerHour, 'one hour refills refillPerHour');
  w.tick = t0 + perHour * 100; assert.equal(purses.gold(key), PURSES.purse, 'never past the baseline by refilling');
  purses.of(key).g = PURSES.cap; w.tick += perHour; assert.equal(purses.gold(key), PURSES.cap, 'a purse above its baseline keeps what it was paid');
});

test('D-03: purses are a living system: saved, restored with the downtime refilled, bad rows and gone shops dropped', () => {
  const { w } = world(); w.placeKeepers('realm'); const purses = w.pursesOf('realm')!, sys = pursesSystem(() => w.pursesOf('realm'));
  const keys = ECO.posts.filter(p => p.kind === 'shop').map(p => p.key); assert.ok(keys.length >= 50, 'every shop: ' + keys.length);
  purses.of(keys[0]).g = 10; purses.of(keys[1]).g = 2000.4;
  const snap = JSON.parse(JSON.stringify(sys.snapshot())); assert.equal(Object.keys(snap.g).length, keys.length); assert.equal(snap.g[keys[0]], 10);
  sys.restore({ version: 1, data: Object.assign({}, snap, { g: Object.assign({}, snap.g, { 'gone:shop': 5, [keys[2]]: -4 }) }) }, 3600 * 2);
  assert.equal(purses.gold(keys[0]), 10 + 2 * PURSES.refillPerHour, 'the two hours away refilled it'); assert.equal(purses.gold(keys[1]), 2000);
  assert.equal(purses.gold(keys[2]), PURSES.purse, 'a bad value is a full purse'); assert.ok(!purses.map.has('gone:shop'));
  assert.throws(() => sys.restore({ version: 2, data: snap }, 0), /unknown version/); assert.throws(() => sys.restore({ version: 1, data: {} }, 0), /no purses/);
  sys.restore(null, 0); assert.equal(purses.gold(keys[0]), PURSES.purse, 'a fresh world starts with full purses');
  assert.ok(defaultSystems(w, 'realm').some(s => s.key === 'purses'), 'registered with the realm');
});

test('MP-06-01: the server pays the game’s own buy-back for gear (SF.GEAR_SELL premium, reduced by wear)', () => {
  const plain = SF.EQ.make('plate_chest', { origin: 'npc' }), worn = SF.EQ.make('plate_chest', { origin: 'npc' }); worn.cond = 1;
  assert.equal(sellPrice(SF, ECO, plain), SF.sellPrice(plain, .4)); assert.ok(sellPrice(SF, ECO, worn)! < sellPrice(SF, ECO, plain)!, 'a worn piece pays less');
  const best = SF.EQ.make('plate_chest', { origin: 'npc', mat: 'valorite', quality: 'exceptional' });
  assert.ok(sellPrice(SF, ECO, best)! <= Math.floor(SF.PRICES.plate_chest * .4 * SF.GEAR_SELL.cap), 'never above ×2');
});
