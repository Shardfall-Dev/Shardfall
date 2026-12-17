/* QA launch 2026-12-17 finding 3 (docs/qa/2026-12-17-launch/README.md on audit/launch-20261217-cargo): a merchant's payout was added
   to the backpack with no carrying check, so a seller near the limit ended over it (86 kg → 86.054 kg at a 86 kg limit). Policy
   (SF.PAYOUT_OVERFLOW, src/equipment.js): 'bank', the owner card's recommended answer and the deed buy-back's rule (#596): the full
   payout, the coins that fit in the backpack, the rest in the bank; 'refuse' (the other answer) refuses before anything moves.
   Either way: the seller is never left past the limit, the sale is atomic and the gold that leaves the purse is the gold that arrives. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import TT = require('../../../shared/towntrade');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
import { loadEconomy, sellPrice, sell } from '../../../server/src/world/economy';
import { Market } from '../../../server/src/world/market';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const EQ = SF.EQ;
let n = 0;
function trader(stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = () => {}; w.onTrade = () => {};
  return { w, out };
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function beside(w: World, name: string, who: string, ch = trader()) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = p.x; a.s.y = p.y; return { a, k };
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const room = (ch: any) => EQ.capFor(ch).kg - SF.containerKg(ch.pack);   // kg left before the limit (negative: past it)
/* fill the backpack with coins until it is exactly at the limit (gold weighs 1 g a coin) */
function fillToLimit(ch: any) { const c = EQ.goldRoom(ch); if (c > 0) SF.addItem(ch.pack, SF.newItem('gold', c, null)); assert.ok(room(ch) >= -1e-9 && room(ch) < SF.ITEMS.gold.kg, 'at the limit: ' + room(ch)); }
const policy = (p: string, f: () => void) => { const was = SF.PAYOUT_OVERFLOW; SF.PAYOUT_OVERFLOW = p; try { f(); } finally { SF.PAYOUT_OVERFLOW = was; } };

test('the policy switch and helpers: default bank; goldRoom, payGold split, payNote', () => {
  assert.equal(SF.PAYOUT_OVERFLOW, 'bank', 'the recommended answer is the default');
  const ch = trader({ str: 50, dex: 20, int: 10 }); fillToLimit(ch);
  assert.equal(EQ.goldRoom(ch), 0);
  const b0 = SF.count(ch.bank, 'gold'), p0 = SF.count(ch.pack, 'gold'), r = EQ.payGold(ch, 104);
  assert.deepEqual({ ...r }, { pack: 0, bank: 104 }); assert.equal(SF.count(ch.bank, 'gold') - b0, 104); assert.equal(SF.count(ch.pack, 'gold'), p0);
  assert.match(EQ.payNote(r), /104 gold, more than you can carry, goes into your bank/); assert.equal(EQ.payNote({ pack: 5, bank: 0 }), '');
  SF.removeQty(ch.pack, 'gold', 30); const r2 = EQ.payGold(ch, 50); assert.deepEqual({ ...r2 }, { pack: 30, bank: 20 }, 'what fits goes to the pack'); assert.ok(room(ch) >= -1e-9);
  assert.deepEqual({ ...EQ.payGold(ch, 0) }, { pack: 0, bank: 0 });
});

test('the reported case online: STR 50 at the limit sells a light valuable (a vendor contract: 500 gold, 0.1 kg); the pack stays within the limit, the payout is whole, the journal splits it', () => {
  const { w, out } = world(); const L = new Ledger(); w.ledger = L;
  const ch = trader({ str: 50, dex: 20, int: 10 }); for (const s in ch.equip) ch.equip[s] = null;   // empty equipment, as in the report
  const { a, k } = beside(w, 'Heavy', 'Harl, smith', ch);
  const scroll = SF.newItem('vendor_contract', 1, null); SF.addItem(ch.pack, scroll); fillToLimit(ch); w.inventoryChanged(a, false); L.takeCharacter('Heavy');
  const each = sellPrice(SF, ECO, scroll)!; assert.ok(each * SF.ITEMS.gold.kg > SF.ITEMS.vendor_contract.kg, 'its price outweighs it: ' + each);
  const purse0 = w.pursesOf('realm')!.gold(k.post.key), all0 = goldOf(SF, ch), bank0 = SF.count(ch.bank, 'gold');
  assert.equal(w.counter('Heavy', { op: 'sell', at: k.nid, item: scroll.sid }), null);
  assert.ok(!ch.pack.items.includes(scroll), 'it is sold');
  const paid = goldOf(SF, ch) - all0, gone = purse0 - w.pursesOf('realm')!.gold(k.post.key);
  assert.ok(paid > 0 && paid === gone, 'what left the purse (' + gone + ') is what the seller got (' + paid + ')');
  assert.ok(room(ch) >= -1e-9, 'never past the limit: ' + room(ch) + ' kg');
  assert.ok(SF.count(ch.bank, 'gold') > bank0, 'the coins that did not fit are in the bank');
  assert.match(last(out, a, 'counter').say, /goes into your bank/, 'the keeper says where they went');
  const row = L.takeCharacter('Heavy').find(e => e.op === 'counter.sell')!;
  assert.equal(row.category, 'shop_sell'); assert.equal(row.gold, paid, 'one source row for the whole payout');
  assert.equal((row.detail as any).pack + (row.detail as any).bank, paid, 'detail splits it pack/bank');
});

test('selling heavy goods makes room for their price: a seller at the limit selling iron bars gets every coin in the pack', () => {
  const { w } = world(); const { a, k } = beside(w, 'Smithy', 'Harl, smith');
  const bars = SF.newItem('ironbar', 20, null); SF.addItem(a.ch.pack, bars, { kg: 1e9 }); fillToLimit(a.ch); w.inventoryChanged(a, false);
  const bank0 = SF.count(a.ch.bank, 'gold'), p0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.counter('Smithy', { op: 'sell', at: k.nid, item: bars.sid, qty: 5 }), null);
  assert.ok(SF.ITEMS.ironbar.kg * 5 > (SF.count(a.ch.pack, 'gold') - p0) * SF.ITEMS.gold.kg, 'the bars weighed more than their price');
  assert.equal(SF.count(a.ch.bank, 'gold'), bank0, 'nothing went to the bank'); assert.ok(SF.count(a.ch.pack, 'gold') > p0); assert.ok(room(a.ch) >= -1e-9);
});

test('already past the limit (strength lost): the whole payout goes to the bank; the pack does not grow', () => {
  const { w } = world(); const { a, k } = beside(w, 'Weak', 'Gus, provisioner');
  const meat = a.ch.pack.items.find((i: any) => i.id === 'cookedmeat'); assert.ok(meat, 'starter meat');
  fillToLimit(a.ch); SF.addItem(a.ch.pack, SF.newItem('ironbar', 10, null)); w.inventoryChanged(a, false);   // 10 bars past the limit
  const kg0 = SF.containerKg(a.ch.pack), all0 = goldOf(SF, a.ch), bank0 = SF.count(a.ch.bank, 'gold');
  assert.equal(w.counter('Weak', { op: 'sell', at: k.nid, item: meat.sid, qty: 1 }), null);
  const paid = goldOf(SF, a.ch) - all0; assert.ok(paid > 0);
  assert.equal(SF.count(a.ch.bank, 'gold') - bank0, paid, 'all of it in the bank'); assert.ok(SF.containerKg(a.ch.pack) <= kg0 + 1e-9, 'the pack is no heavier');
});

test('a trade good sold where it is wanted (cargo path) pays the same way: within the limit, purse = payout', () => {
  const m = new Market(SF, SIM, ECO, () => 1000, () => 300), mg = ECO.posts.find(p => p.kind === 'shop' && p.town === 'moonglen')!;
  const ch = trader({ str: 40, dex: 30, int: 10 }); const crates = SF.newItem('tg_ironware', 3, null); crates.sid = 'c';
  crates.kgMul = 1e-9;   // pretend the crates weigh nothing, so selling them makes no room: the coins must still never pass the limit
  SF.addItem(ch.pack, crates, { kg: 1e9 }); fillToLimit(ch); const purse = { g: 100000, t: 0 } as any, all0 = goldOf(SF, ch);
  const r = sell(SF, ECO, ch, mg, crates, 3, purse, m) as any; assert.ok(r.ok, JSON.stringify(r)); assert.ok(TT.want('moonglen', 'tg_ironware') > 0);
  assert.equal(goldOf(SF, ch) - all0, r.gold); assert.equal(100000 - purse.g, r.gold); assert.ok(room(ch) >= -1e-9, 'within the limit');
  assert.match(r.note, /goes into your bank/);
});

test("'refuse' policy (the other answer): a sale whose coins cannot be carried is refused and nothing moves", () => {
  policy('refuse', () => {
    const { w } = world(); const L = new Ledger(); w.ledger = L; const { a, k } = beside(w, 'Nope', 'Harl, smith');
    const scroll = SF.newItem('vendor_contract', 1, null); SF.addItem(a.ch.pack, scroll); fillToLimit(a.ch); w.inventoryChanged(a, false); L.takeCharacter('Nope');
    const purses = w.pursesOf('realm')!, p0 = purses.gold(k.post.key), g0 = goldOf(SF, a.ch), snap = JSON.stringify(a.ch.pack.items), bank = JSON.stringify(a.ch.bank.items);
    assert.match(w.counter('Nope', { op: 'sell', at: k.nid, item: scroll.sid })!, /could not carry that much gold/);
    assert.equal(purses.gold(k.post.key), p0, 'purse untouched'); assert.equal(goldOf(SF, a.ch), g0); assert.equal(JSON.stringify(a.ch.pack.items), snap, 'pack untouched'); assert.equal(JSON.stringify(a.ch.bank.items), bank);
    assert.equal(L.takeCharacter('Nope').filter(e => e.op === 'counter.sell').length, 0, 'no journal row');
    /* heavy goods still sell: their own weight makes room for their price */
    const bars = SF.newItem('ironbar', 5, null); SF.removeQty(a.ch.pack, 'gold', Math.ceil(SF.itemKg(bars) / SF.ITEMS.gold.kg)); SF.addItem(a.ch.pack, bars, EQ.capFor(a.ch)); w.inventoryChanged(a, false);   // still at the limit, now carrying bars
    assert.equal(w.counter('Nope', { op: 'sell', at: k.nid, item: bars.sid, qty: 5 }), null); assert.ok(room(a.ch) >= -1e-9);
  });
});
