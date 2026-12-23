/* GP-02 (gameplay audit 2026-12-17, PR #631): a shop purchase is checked against the pack as it will be after paying (the coins weigh
   too), as the game's ACT.buy does. A refusal changes nothing: not the coins, not the pack's order, not the shelf, not the purse. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadEconomy, buy } from '../../../server/src/world/economy';
import { Market } from '../../../server/src/world/market';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF;
const post = (role: string) => ECO.posts.find((p: any) => p.kind === 'shop' && p.role === role)!;
function carrier(str: number) {
  return { name: 'Pack', id: 'pack', str, dex: 25, int: 10, skills: SF.newSkills(), statLocks: { str: 'lock', dex: 'lock', int: 'lock' }, pack: SF.newContainer('pack'), bank: SF.newContainer('bank'), equip: {} } as any;
}
const goldKg = () => SF.ITEMS.gold.kg;
const snap = (ch: any) => JSON.stringify(ch.pack.items.map((i: any) => [i.uid, i.id, i.qty]));

test('GP-02: a pack full of coins buys a lighter good: the price paid makes the room', () => {
  const ch = carrier(45), cap = SF.EQ.capFor(ch).kg, id = 'scroll.33', shop = post('outlaw');
  assert.ok(shop && (ECO.shops[shop.role] || []).includes(id), 'the outlaw shop sells ' + id);
  const g = Math.floor(cap / goldKg()); SF.addItem(ch.pack, SF.newItem('gold', g));
  const price = ECO.prices[id]; assert.ok(price * goldKg() > SF.ITEMS[id].kg, 'the coins paid weigh more than the scroll');
  const r = buy(SF, ECO, ch, shop, id, 1, { g: 1000, t: 0 });
  assert.deepEqual(r, { ok: true, gold: -price });
  assert.equal(SF.count(ch.pack, 'gold'), g - price); assert.equal(SF.count(ch.pack, id), 1);
  assert.ok(SF.containerKg(ch.pack) <= cap + 1e-9, 'never past the carrying limit');
});

test('GP-02: a good still too heavy after paying is refused and nothing moves (coins, order, shelf, purse)', () => {
  const ch = carrier(45), cap = SF.EQ.capFor(ch).kg, shop = post('provisioner'), id = 'cloth', n = 20;
  const t = 0, market = new Market(SF, SIM, ECO, () => t, () => 300);
  const before = market.view(shop).find((r: any) => r.itemDef === id);
  /* coins that pay for the cloth, then lead (ore) up to just under the limit: after paying, the cloth still does not fit */
  const price = market.price(shop, id)! * n; SF.addItem(ch.pack, SF.newItem('gold', price + 5));
  const room = cap - SF.containerKg(ch.pack), oreKg = SF.ITEMS.ore.kg;
  SF.addItem(ch.pack, SF.newItem('ore', Math.floor((room - SF.ITEMS[id].kg * n / 4) / oreKg)));
  assert.ok(SF.containerKg(ch.pack) - price * goldKg() + SF.ITEMS[id].kg * n > cap, 'the fixture is overweight after paying');
  const s0 = snap(ch), purse = { g: 500, t: 0 };
  const r = buy(SF, ECO, ch, shop, id, n, purse, market);
  assert.equal(r.ok, false); assert.match((r as any).reason, /heavy/i);
  assert.equal(snap(ch), s0, 'the pack is exactly as it was'); assert.equal(purse.g, 500, 'the purse took nothing');
  assert.deepEqual(market.view(shop).find((r: any) => r.itemDef === id), before, 'the shelf kept its goods');
});

test('GP-02: a refused purchase restores split gold in order and a lighter retry charges once', () => {
  const ch = carrier(45), shop = post('provisioner'), id = 'cloth', n = 20;
  const market = new Market(SF, SIM, ECO, () => 0, () => 300), purse = { g: 500, t: 0 };
  const quote = market.buy(shop, id, n, Number.MAX_SAFE_INTEGER);
  assert.ok(quote.ok);
  const price = quote.cost; quote.undo();
  assert.ok(price > 2);
  // Neither stack covers the price. Paying removes one and partially spends the other.
  const first = SF.newItem('gold', price - 1), last = SF.newItem('gold', 2);
  const room = SF.EQ.capFor(ch).kg - (price + 1) * goldKg();
  const ore = SF.newItem('ore', Math.floor(room / SF.ITEMS.ore.kg));
  ch.pack.items.push(first, ore, last);
  const before = snap(ch), shelf = market.view(shop).find(r => r.itemDef === id);
  const refused = buy(SF, ECO, ch, shop, id, n, purse, market);
  assert.ok(!refused.ok && /heavy/i.test(refused.reason));
  assert.equal(snap(ch), before);
  assert.equal(purse.g, 500);
  assert.equal(market.stats.bought, 0);
  assert.deepEqual(market.view(shop).find(r => r.itemDef === id), shelf);

  assert.ok(SF.removeQty(ch.pack, 'ore', ore.qty));
  assert.deepEqual(buy(SF, ECO, ch, shop, id, n, purse, market), { ok: true, gold: -price });
  assert.equal(SF.count(ch.pack, 'gold'), 1);
  assert.equal(SF.count(ch.pack, id), n);
  assert.equal(purse.g, 500 + price);
  assert.equal(market.stats.bought, n);
});

test('GP-02: the other refusals still change nothing: not enough gold, a full set of stacks', () => {
  const ch = carrier(100), shop = post('provisioner');
  SF.addItem(ch.pack, SF.newItem('gold', 1)); const s0 = snap(ch);
  const poor = buy(SF, ECO, ch, shop, 'cloth', 10, { g: 0, t: 0 });
  assert.equal(poor.ok, false); assert.equal((poor as any).reason, 'Not enough gold.'); assert.equal(snap(ch), s0);
  /* spending every coin frees the gold's stack, so a pack at its stack limit still takes the new good */
  const ch2 = carrier(100), price = ECO.prices.cloth; SF.addItem(ch2.pack, SF.newItem('gold', price));
  const r = buy(SF, ECO, ch2, shop, 'cloth', 1, { g: 0, t: 0 });
  assert.equal(r.ok, true); assert.equal(SF.count(ch2.pack, 'gold'), 0); assert.equal(SF.count(ch2.pack, 'cloth'), 1);
  assert.ok(ch2.pack.items.every((i: any) => SF.itemShapeOk(i)), 'every item keeps a sound shape');
});
