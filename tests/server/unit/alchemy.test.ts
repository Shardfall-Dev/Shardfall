/* CRAFT-09 alchemy as a trade (docs/design/ALCHEMY.md): the potion families, vials, kegs and the PvP review of exceptional potions,
   in the shared rules (src/alchemy.js SF.ALCH) and online. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { inPocket } from '../../../server/src/world/travel';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const SID = '0b6f5c3e-8a1d-4c7e-9f2a-1d2e3f4a5b6c';

function hero(magery = 0) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  ch.skills.magery.v = magery; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const ledger = new Ledger(() => NOON); w.ledger = ledger;
  return { w, out, ledger };
}
const join = (w: World, name: string, x: number, y: number, ch = hero()) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok && stand(x, y)) return { x, y }; }
  throw new Error('no open patch');
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };


const env = (type: string, p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type, p });
const okMsg = (type: string, p: object) => P.parseClient(env(type, p)).ok;


test('rules: the potion families in strengths, each on its family cooldown, priced under the buy-back line', () => {
  const C = SF.CONSUMABLES, fam = (ids: string[], f: string) => { for (const id of ids) { assert.ok(C[id], id); assert.equal(C[id].fam, f, id); assert.ok(SF.RECIPE[id], id + ' has a recipe'); } };
  fam(['draught_lesser', 'draught', 'greater_draught'], 'heal'); fam(['antidote_lesser', 'antidote'], 'cure'); fam(['stamtonic', 'stamtonic_greater'], 'stam');
  fam(['manatonic'], 'mana'); fam(['elixir_str', 'elixir_str_greater'], 'str'); fam(['elixir_agi', 'elixir_agi_greater'], 'agi'); fam(['nightsight'], 'night'); fam(['cinder', 'cinder_greater'], 'flask');
  assert.ok(C.draught_lesser.heal < C.draught.heal && C.draught.heal < C.greater_draught.heal);
  assert.ok(C.elixir_str.amt < C.elixir_str_greater.amt && C.elixir_str_greater.amt <= 10, 'elixirs stay small (PvP review)');
  /* no new NPC buy-back arbitrage: what a shop really pays (after the buy-back cap) stays under the ingredient cost */
  for (const id of ['vial', 'draught_lesser', 'antidote_lesser', 'stamtonic', 'manatonic', 'stamtonic_greater', 'elixir_str', 'elixir_str_greater', 'elixir_agi', 'elixir_agi_greater', 'nightsight', 'cinder_greater', 'potion_keg']) {
    const r = SF.RECIPE[id]; let cost = 0; for (const k in r.inputs) cost += SF.PRICES[k] * r.inputs[k];
    const it = SF.newItem(id, 1); assert.ok(SF.capBuyback(id, SF.sellPrice(it), it) * r.qty < cost, id + ' buy-back under cost');
  }
  /* vials have a player route from gathered reed ash and shell dust */
  assert.equal(JSON.stringify(SF.RECIPE.vial.inputs), JSON.stringify({ reedash: 2, shelldust: 1 })); assert.equal(SF.RECIPE.vial.out, 'vial');
});
test('rules: exceptional restores +5 % (heal, refresh, mana) only; a lesser antidote cures only the weaker poisons', () => {
  const A = SF.ALCH, C = SF.CONSUMABLES, ex = { id: 'draught', quality: 'exceptional' };
  assert.equal(A.mult(ex, C.draught), 1.05); assert.equal(A.mult({ id: 'draught' }, C.draught), 1);
  for (const id of ['antidote', 'elixir_str_greater', 'nightsight', 'cinder', 'cinder_greater']) assert.equal(A.mult({ id, quality: 'exceptional' }, C[id]), 1, id + ' prestige only');
  assert.equal(A.cureOf(C.antidote_lesser, { tier: 2 }), 'cured'); assert.equal(A.cureOf(C.antidote_lesser, { tier: 3 }), 'weak'); assert.equal(A.cureOf(C.antidote, { tier: 4 }), 'cured'); assert.equal(A.cureOf(C.antidote, null), 'none');
  /* the elixirs ride the spells' one-strongest-boon rule: no stacking */
  const mods: any = {}; MG.applyStatMod(mods, 'str', 10, 100); assert.equal(MG.applyStatMod(mods, 'str', 5, 200), false); assert.equal(MG.statDelta(mods, 'str', 50), 10);
});
test('rules: a keg holds one kind, one quality, one maker; pouring gives vials back, drawing needs one; no upgrade by pouring', () => {
  const A = SF.ALCH, pack = SF.newContainer('pack'), keg = SF.newItem(A.KEG, 1), ex = SF.newItem('draught', 5, { quality: 'exceptional' }), plain = SF.newItem('draught', 3), sword = SF.newItem('sword', 1);
  pack.items.push(keg, ex, plain, sword);
  assert.match(A.kegFill(pack, keg, sword).reason, /Only potions/); assert.match(A.kegDraw(pack, keg).reason, /empty/);
  const kg0 = SF.containerKg(pack);
  const r = A.kegFill(pack, keg, ex, { slots: 99, kg: 999 }); assert.ok(r.ok); assert.equal(keg.n, 5); assert.equal(keg.pq, 'exceptional'); assert.equal(SF.count(pack, 'vial'), 5);
  assert.ok(Math.abs(SF.containerKg(pack) - kg0 - 5 * SF.ITEMS.vial.kg) < 1e-9, 'the keg weighs what it holds');
  assert.match(A.kegFill(pack, keg, plain).reason, /One kind and one quality/);
  const d = A.kegDraw(pack, keg, 2); assert.ok(d.ok); assert.equal(d.item.quality, 'exceptional'); assert.equal(keg.n, 3); assert.equal(SF.count(pack, 'vial'), 3);
  /* no vials, no draw; the cap */
  SF.removeQty(pack, 'vial', 3); assert.match(A.kegDraw(pack, keg, 1).reason, /empty vial/);
  const big = SF.newItem('draught', 200, { quality: 'exceptional' }); pack.items.push(big); const f = A.kegFill(pack, keg, big); assert.equal(f.moved, A.KEG_CAP - 3); assert.match(A.kegFill(pack, keg, big).reason, /full/);
  /* drawn empty, it forgets the kind */
  pack.items.push(SF.newItem('vial', 100)); assert.ok(A.kegDraw(pack, keg, 100).ok); assert.equal(keg.pot, undefined); assert.ok(A.kegFill(pack, keg, plain).ok); assert.equal(keg.pq, undefined);
  /* the weight cap refuses a pour whose vials would not fit */
  const k2 = SF.newItem(A.KEG, 1), p2 = SF.newItem('cinder', 10); pack.items.push(k2, p2); assert.match(A.kegFill(pack, k2, p2, { slots: 99, kg: SF.containerKg(pack) }).reason, /heavy/);
  /* stored shape */
  assert.equal(R.checkStoredItem({ item_def: A.KEG, qty: 1, container: 'pack', slot: null, props: { pot: 'draught', n: 4 } }), null);
  for (const props of [{ pot: 'sword', n: 1 }, { pot: 'draught', n: 101 }, { pot: 'draught', n: 0 }, { pot: 'draught', n: 2, pq: 'low' }, { n: 3 }]) assert.equal(R.checkStoredItem({ item_def: A.KEG, qty: 1, container: 'pack', slot: null, props }), 'bad keg', JSON.stringify(props));
});
test('protocol: the keg item ops are checked', () => {
  assert.ok(okMsg('item', { op: 'kegfill', item: SID, into: SID })); assert.ok(!okMsg('item', { op: 'kegfill', item: SID })); assert.ok(!okMsg('item', { op: 'kegfill', item: SID, into: SID, qty: 2 }));
  assert.ok(okMsg('item', { op: 'kegdraw', item: SID })); assert.ok(okMsg('item', { op: 'kegdraw', item: SID, qty: 10 })); assert.ok(!okMsg('item', { op: 'kegdraw', item: SID, qty: 101 })); assert.ok(!okMsg('item', { op: 'kegdraw', item: SID, into: SID }));
});
test('online: kegs pour and draw on the server; exceptional heals +5 %; elixirs boost without stacking; night sight; a lesser antidote is refused on a strong poison', () => {
  const { w, out } = world(); const o = openPatch(3); const ch = hero();
  ch.pack.items.push(SF.newItem(SF.ALCH.KEG, 1), SF.newItem('draught', 4, { quality: 'exceptional' }), SF.newItem('draught', 2), SF.newItem('elixir_str_greater', 1), SF.newItem('elixir_str', 1), SF.newItem('nightsight', 1), SF.newItem('antidote_lesser', 1));
  const a = join(w, 'Ilse', o.x, o.y, ch); const items = a.ch.pack.items, find = (id: string, q?: string) => items.find((i: any) => i.id === id && (i.quality || 'normal') === (q || 'normal'));
  const keg = find(SF.ALCH.KEG), ex = find('draught', 'exceptional');
  assert.equal(w.item('Ilse', { op: 'kegfill', item: ex.sid, into: keg.sid }), null); assert.equal(keg.n, 4); assert.equal(SF.count(a.ch.pack, 'vial'), 4);
  assert.match(w.item('Ilse', { op: 'kegfill', item: find('draught').sid, into: keg.sid })!, /One kind/);
  assert.equal(w.item('Ilse', { op: 'kegdraw', item: keg.sid, qty: 1 }), null); assert.equal(keg.n, 3);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'keg'));
  w.step(); const drawn = find('draught', 'exceptional'); assert.ok(drawn && drawn.sid, 'the drawn potion has a server id');
  /* exceptional: 24 × 1.05 */
  a.hp = 10; assert.equal(w.item('Ilse', { op: 'use', item: drawn.sid }), null); assert.ok(Math.abs(a.hp - (10 + 24 * 1.05)) < 1e-9, String(a.hp));
  /* elixirs: the greater one holds, the lesser is not added on top */
  const str0 = a.ch.str; for (let i = 0; i < 40; i++) w.step();
  assert.equal(w.item('Ilse', { op: 'use', item: find('elixir_str_greater').sid }), null); assert.equal(a.ch.str, str0 + 10);
  for (let i = 0; i < 40; i++) w.step();
  assert.match(w.item('Ilse', { op: 'use', item: find('elixir_str').sid })!, /cooldown/, 'one strength elixir per family cooldown');
  /* night sight */
  assert.equal(w.item('Ilse', { op: 'use', item: find('nightsight').sid }), null); assert.ok((a.mg as any).night > 0);
  /* a lesser antidote refuses a greater poison and is kept */
  (w as any).poisonOn(a, 3); for (let i = 0; i < 40; i++) w.step();
  assert.match(w.item('Ilse', { op: 'use', item: find('antidote_lesser').sid })!, /too strong/); assert.equal(SF.count(a.ch.pack, 'antidote_lesser'), 1);
});
