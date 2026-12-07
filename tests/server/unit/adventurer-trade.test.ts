/* MP-04-04e, Living World step 6 part 4 (cont.): the adventurers' loot, market and bank online (server/src/world/adventurers.ts;
   docs/server/ADVENTURERS.md "Loot, market and bank"). They loot their own kills (off the ground: journal 'scavenge'), sell the loot
   to their town's keepers out of D-03's purses (onto the living market's shelves), buy their supplies off the shelves (the price into
   the purses, up to the cap) or from outside where no keeper in town deals in a good, bank what they do not need, and carry it all on
   their body when they fall. Saved with the living system 'adventurers'. */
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
import { adventurersSystem, ADVENT, type Adv } from '../../../server/src/world/adventurers';
import { PURSES } from '../../../server/src/world/purses';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number, seed = 5) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const L = new Ledger(); w.ledger = L;
  w.openRealm('realm');
  return { w, out, c, L, A: w.advsOf('realm')!, mk: w.marketOf('realm')!, P: w.pursesOf('realm')! };
}
const steps = (w: World, n: number, c?: { t: number }) => { for (let i = 0; i < n; i++) { w.step(); if (c) c.t += 50; } };
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
const remainsOf = (w: World) => [...(w as any).remains.values()] as any[];
const named = (A: { list: Adv[] }, n: string) => A.list.find(a => a.d.name.startsWith(n))!;
const shopsOf = (town: string) => ECO.posts.filter(p => p.kind === 'shop' && p.town === town);
const rows = (L: Ledger, realm = 'realm') => L.takeGround(realm);
/* one errand in town now (decide runs about once a second) */
function errand(w: World, a: Adv) { a.mode = 'town'; a.f.s.x = a.d.home[0]; a.f.s.y = a.d.home[1]; (w as any).place(a.f); a.busyAt = 0; a.thinkAt = 0; for (let k = 0; k <= FOLK.thinkTicks; k++) w.step(); }

test('a kill of its own near a character: it walks to the remains, rummages, takes gold and goods off the ground (journal scavenge)', () => {
  const { w, A, L } = world(10);
  const a = named(A, 'Brenna'), G = a.d.grounds.find(g => !g.road)!; a.g = a.d.grounds.indexOf(G); a.wi = G.path.length; a.f.s.x = G.x; a.f.s.y = G.y; (w as any).place(a.f); a.mode = 'hunt';
  const v = join(w, a.f.s.x + 6, a.f.s.y + 2); v.hp = 1e6;
  const r = (w as any).addRemains('realm', { name: 'grey wolf remains', items: [SF.newItem('gold', 37), SF.newItem('hide', 3), SF.newItem('leather', 1)], x: a.f.s.x + 4, y: a.f.s.y, sect: 0, life: 600, mon: 'wolf', killer: 'Brenna' });
  rows(L);
  A.killed(a.f.nid, { id: r.id, x: r.s.x, y: r.s.y, n: r.cont.items.length }); a.mode = 'fight'; a.thinkAt = 0;
  const g0 = a.gold; let walked = false;
  for (let k = 0; k < 20 * 12 && a.lootQ; k++) { w.step(); if ((a.mode as string) === 'loot' && a.f.speed > 0) walked = true; }
  assert.equal(a.lootQ, null, 'looted'); assert.ok(walked, 'it walked over');
  assert.ok(Math.hypot(a.f.s.x - r.s.x, a.f.s.y - r.s.y) <= ADVENT.lootReach + .3, 'from beside it');
  assert.equal(a.gold, g0 + 37, 'the gold into its purse');
  const kept = r.cont.items.map((it: any) => it.id); assert.deepEqual(kept, ['leather'], 'too heavy to bother with'); assert.deepEqual(a.pack, [{ id: 'hide', qty: 3 }].map(o => Object.assign({}, a.pack[0], o)));
  for (const it of r.cont.items) assert.ok(!((SF.PRICES[it.id] || 0) >= 2 && (SF.ITEMS[it.id].kg || 0) <= 4), 'it leaves only what it does not want: ' + it.id);
  assert.equal(A.stats.loots, 1); assert.ok(a.haul >= 37);
  const j = rows(L).filter(e => e.op === 'scavenge'); assert.equal(j.length, 1); assert.equal(j[0].category, 'scavenge'); assert.equal(j[0].gold, -37); assert.equal(j[0].moves.ground, -37);
  assert.notEqual(a.mode, 'loot', 'back to what it did');
});

test('nobody online: kills are looted at once, the loot sold in town out of the purses, supplies bought off the shelves, the rest banked', () => {
  const { w, A, c, P, L } = world(10);
  const purses0 = new Map(ECO.posts.filter(p => p.kind === 'shop').map(p => [p.key, P.gold(p.key)]));
  steps(w, 20 * 60 * 25, c);
  assert.ok(A.stats.loots > 0, JSON.stringify(A.stats)); if (process.env.ADV_DEBUG) console.log(JSON.stringify(A.stats), A.list.map(a => [a.d.id, a.gold, a.bank, a.pack.length, a.sup]));
  assert.ok(A.stats.sold > 0 && A.stats.soldGold > 0, 'loot sold: ' + JSON.stringify(A.stats));
  assert.ok(A.stats.bought > 0 && A.stats.spent > 0, 'supplies bought: ' + JSON.stringify(A.stats));
  const towns = new Set(A.list.map(a => a.d.town)); let moved = 0;
  for (const p of ECO.posts) if (p.kind === 'shop' && towns.has(p.town!) && P.gold(p.key) !== purses0.get(p.key)) moved++;
  assert.ok(moved > 0, 'their towns\' purses paid and were paid');
  const j = L.takeGround('realm'); assert.ok(j.some(e => e.op === 'scavenge' && e.category === 'scavenge'), 'scavenge rows');
  for (const e of j) if (e.op === 'scavenge') assert.ok(e.gold <= 0, 'a sink, never a source');
  for (const a of A.list) assert.ok(a.bank >= 0 && a.gold >= 0 && Number.isSafeInteger(a.bank) && Number.isSafeInteger(a.gold), a.d.id + ' purse and bank whole');
});

test('selling: to a keeper of its town who deals in it, from the purse, only what the purse covers; what no keeper will ever buy is left behind', () => {
  const { w, A, mk, P } = world(10);
  const a = named(A, 'Brenna'), shops = shopsOf('mynoc');
  const tanner = shops.find(p => mk.def(p, 'hide'))!; assert.ok(tanner, 'a Mynoc keeper deals in hide');
  const s0 = mk.shelf(tanner).s.hide ?? SIM.mktTarget(SF.PRICES.hide, true), p0 = P.gold(tanner.key);
  a.pack = [{ id: 'hide', qty: 10 }, { id: 'journal', qty: 1 }]; a.haul = 50; a.gold = 10; a.bank = 0;
  errand(w, a);
  assert.equal(a.pack.length, 0, 'sold, and the unsellable left behind'); assert.equal(a.haul, 0); assert.equal(A.stats.leftBehind, 1);
  const paid = p0 - P.gold(tanner.key); assert.ok(paid > 0); assert.equal(a.gold, 10 + A.stats.soldGold); assert.ok(Math.abs(A.stats.soldGold - paid) <= 1, 'paid out of the purse');
  assert.ok(Math.abs(mk.shelf(tanner).s.hide - (s0 + 10)) < .01, 'onto the shelf');
  /* every Mynoc purse empty: nothing sold, the goods wait for the next visit */
  for (const p of shops) P.of(p.key).g = 0;
  a.pack = [{ id: 'hide', qty: 4 }]; a.haul = 20; const sold = A.stats.sold; errand(w, a);
  assert.equal(A.stats.sold, sold); assert.deepEqual(a.pack, [{ id: 'hide', qty: 4 }]); assert.equal(a.haul, 0, 'it no longer counts as fresh loot');
});

test('restocking: off the shelves of its town at today\'s prices, into the keepers\' purses up to the cap; from outside where nobody in town deals in it', () => {
  const { w, A, mk, P } = world(10);
  const a = named(A, 'Brenna'), shops = shopsOf('mynoc').filter(p => mk.def(p, 'bandage'));
  assert.ok(shops.length > 0, 'Mynoc sells bandages');
  const before = new Map(shops.map(p => [p.key, { g: P.of(p.key).g, n: mk.have(p, 'bandage') }]));
  a.sup.bandage = 0; a.gold = 30; a.bank = 200; a.pack = [];
  errand(w, a);
  assert.equal(a.sup.bandage, SIM.ADV_CFG.stock.bandage, 'topped up');
  let fill = 0, taken = 0; for (const p of shops) { const b = before.get(p.key)!; fill += P.of(p.key).g - b.g; taken += b.n - mk.have(p, 'bandage'); }
  assert.equal(taken, SIM.ADV_CFG.stock.bandage, 'off the shelves'); assert.ok(fill > 0, 'into the purses');
  assert.equal(30 + 200 - a.gold - a.bank, Math.round(fill), 'it paid what the purses got, from its purse first');
  /* a purse at its cap takes no more (D-03) */
  for (const p of shops) P.of(p.key).g = PURSES.cap;
  a.sup.bandage = 0; errand(w, a); for (const p of shops) assert.ok(P.of(p.key).g <= PURSES.cap);
  /* Dara the archer in Moonglen: no fletcher there, the arrows come from outside at the list price */
  const d = named(A, 'Dara'); assert.ok(!shopsOf('moonglen').some(p => mk.def(p, 'arrow')));
  d.sup.arrow = 0; d.gold = 0; d.bank = 500; const o0 = A.stats.outside; errand(w, d);
  assert.equal(d.sup.arrow, SIM.ADV_CFG.stock.arrow); assert.equal(A.stats.outside - o0, SIM.ADV_CFG.stock.arrow); assert.equal(d.bank, 500 - SIM.ADV_CFG.stock.arrow * SF.PRICES.arrow);
  /* the mage's reagents: a set is one of each its spells need, bought off Nettle's shelf */
  const e = named(A, 'Elsbeth'); e.sup.reagent = 0; e.spare = {}; e.gold = 0; e.bank = 2000; errand(w, e);
  assert.equal(e.sup.reagent, SIM.ADV_CFG.stock.reagent); assert.ok(e.bank < 2000);
  /* nothing to pay with: it does not try again for a while (SIM.advChoose skip.shop) */
  a.sup.bandage = 0; a.gold = 0; a.bank = 0; errand(w, a); assert.equal(a.sup.bandage, 0); assert.ok(w.now - a.noShop < 1);
});

test('the bank: a purse above 80 goes to the bank, 60 kept in hand', () => {
  const { w, A } = world(10);
  const a = named(A, 'Corvin'); a.pack = []; a.gold = 300; a.bank = 10; a.sup = { bandage: 12, draught: 2, arrow: 0, reagent: 0 };
  errand(w, a); assert.equal(a.gold, ADVENT.bankKeep); assert.equal(a.bank, 10 + 300 - ADVENT.bankKeep);
});

test('its body holds everything it carried: the loot, its supplies and its purse; the living system keeps pack, bank and loose reagents', () => {
  const { w, A } = world(10);
  const a = named(A, 'Fenwick'); a.pack = [{ id: 'hide', qty: 6 }]; a.gold = 55; a.bank = 321; a.spare = { garlic: 2 }; a.sup.bandage = 5; a.sup.reagent = 3; a.haul = 90;
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const o = world(10), A2 = o.A; adventurersSystem(() => A2).restore({ version: ADVENT.version, data: snap }, 0);
  const b = named(A2, 'Fenwick'); assert.deepEqual(b.pack, [{ id: 'hide', qty: 6 }]); assert.equal(b.bank, 321); assert.equal(b.gold, 55); assert.deepEqual(b.spare, { garlic: 2 }); assert.equal(b.haul, 90);
  /* a bad pack row is dropped, not trusted */
  const bad = JSON.parse(JSON.stringify(snap)); bad.list.find((r: any) => r.id === a.d.id).pack = [{ id: 'nosuchthing', qty: 1 }, { id: 'gold', qty: 999 }, { id: 'hide', qty: -2 }, { id: 'hide', qty: 2, sid: 'x1' }];
  A2.unpack(bad, 0); assert.deepEqual(b.pack, []);
  /* the fall */
  (w as any).advsOf('realm'); const v = join(w, a.f.s.x + 30, a.f.s.y); void v;
  a.fr.hp = 1; A.hurt(a.fr, 5, null);
  const body = remainsOf(w).find(r => r.owner === a.d.id)!; assert.ok(body, 'its body');
  const n = (id: string) => body.cont.items.filter((it: any) => it.id === id).reduce((s: number, it: any) => s + it.qty, 0);
  assert.equal(n('hide'), 6); assert.equal(n('bandage'), 5); assert.equal(n('garlic'), 2 + 3, 'loose reagents and its sets'); assert.ok(n('gold') > 0, 'its purse');
  assert.deepEqual(a.pack, []); assert.equal(a.bank, 321, 'the bank stays');
  /* back ten minutes later with nothing but its bank: it buys its supplies in town */
  a.fr.dead = w.now - 800; v.s.x = 10; v.s.y = 10; (w as any).place(v); for (let k = 0; k < 20 * 8 && a.sup.bandage === 0; k++) w.step();
  assert.equal(a.fr.dead, null); assert.ok(a.sup.bandage > 0 && a.bank < 321, 'restocked from its bank');
});
