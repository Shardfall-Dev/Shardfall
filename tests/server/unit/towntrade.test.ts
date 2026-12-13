/* SBX-5 town price gaps (shared/towntrade.js, docs/design/TOWN_TRADE.md): every town sells what it has plenty of for less and pays
   less for it, and pays better for what it lacks, in what a counter charges (SIM.mktPrice, the def's tf) and what it pays
   (economy.ts sellPrice); never past the curve's top; no shop-to-shop loop anywhere makes gold; a hauler is bounded by the purse. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import TT = require('../../../shared/towntrade');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadEconomy, sellPrice, sell, ECONOMY, type Post } from '../../../server/src/world/economy';
import { Market } from '../../../server/src/world/market';
import { PURSES } from '../../../server/src/world/purses';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SIM = adapter.loadSim(); const SF = adapter.load().SF; const C = SIM.MKT_CFG;
const market = () => new Market(SF, SIM, ECO, () => 1000, () => 300);
const shops = ECO.posts.filter(p => p.kind === 'shop');
const post = (name: string) => shops.find(p => p.name === name)!;
const towns = new Set(shops.map(p => p.town).filter(Boolean) as string[]);

test('the table: every factor inside FMIN..FMAX, every profiled town is a real town, each trading town has plenty and wants', () => {
  for (const [t, P] of Object.entries(TT.TOWNS)) {
    assert.ok(towns.has(t), t + ' is a town with shops');
    for (const [k, f] of Object.entries(P)) { assert.ok(k in TT.KINDS, k); assert.ok(f! >= TT.FMIN && f! <= TT.FMAX, t + ' ' + k + ' ' + f); }
    if (t !== 'abeerdoom') assert.ok(Object.values(P).some(f => f! < 1) && Object.values(P).some(f => f! > 1), t + ' has goods of its own and goods it lacks');
  }
  assert.equal(TT.mul(null, 'fish'), 1, 'a keeper with no town trades at 1'); assert.equal(TT.mul('vespar', null), 1);
  assert.equal(TT.mul('skaraland', 'wood'), TT.mul('skara', 'wood'), "Brackenwold's fields trade as Brackenwold");
  assert.equal(TT.kindOf('fish', SF.ITEMS.fish), 'fish'); assert.equal(TT.kindOf('ingot_verite', SF.ITEMS.ingot_verite), 'metal');
  assert.equal(TT.kindOf('plate_chest', SF.ITEMS.plate_chest), 'metal'); assert.equal(TT.kindOf('shortbow', SF.ITEMS.shortbow, SF.WEAPONS.shortbow), 'wood');
  assert.equal(TT.kindOf('pickaxe', SF.ITEMS.pickaxe, SF.WEAPONS.pickaxe), null, 'work tools cost the same everywhere');
  assert.equal(TT.kindOf('scroll.12', SF.ITEMS['scroll.12']), 'magic'); assert.equal(TT.kindOf('hide_wolf', SF.ITEMS.hide_wolf), 'hide');
  assert.match(TT.note('vespar'), /^Plenty here: fish.*Wanted here: ore and metalwork/);
  assert.equal(TT.note('quay'), '');
});

test('no shop-to-shop loop: the cheapest any counter ever sells a good for is above the most any counter anywhere pays for it', () => {
  const m = market(); let checked = 0;
  /* the most each good is ever paid, at any shop counter in any town: the curve's top (a shortage) × that town's factor */
  const bestPay: Record<string, number> = {};
  for (const id of Object.keys(ECO.prices)) { if (!SF.ITEMS[id]) continue; const it = SF.newItem(id, 1, null);
    for (const t of [null, ...towns]) { const p = sellPrice(SF, ECO, it, C.sellHi, TT.mulOf(SF, t, id)); if (p !== null) bestPay[id] = Math.max(bestPay[id] || 0, p); } }
  for (const p of shops) for (const d of m.defs(p)) {
    if (bestPay[d.id] === undefined) continue;
    const glut = { t: 0, g: 0, s: { [d.id]: SIM.mktTarget(d.price, d.stack) * 50 } };   // the cheapest the curve goes
    const low = (SIM as any).mktPrice(glut, d, C); checked++;
    assert.ok(low > bestPay[d.id] || low === 1, `${p.name} sells ${d.id} for ${low}, someone pays ${bestPay[d.id]}`);   // a 1-gold good is paid 1 at most: no gain
  }
  assert.ok(checked > 200, 'every good of every shop: ' + checked);
  /* and with the margin the rule promises: a counter's lowest is at least LO × FMIN of the list, the best pay at most rate × sellHi × FMAX */
  assert.ok(C.lo * TT.FMIN > ECONOMY.sellRate * C.sellHi * TT.FMAX);
});

test('the gaps: Vespar sells fish cheap and pays little for it, Mynoc pays well; metal the other way round; never past ×1.5', () => {
  const m = market();
  const vFish = post('Old Cray, fishmonger'), aFish = post('Dunstan Reel, fishmonger');
  assert.ok(m.price(vFish, 'fish')! <= m.price(aFish, 'fish')!, 'fish no dearer at the port');
  const mySmith = post('Brega, forgemistress'), abSmith = post('Bertram Stoneharrow, royal smith');
  assert.ok(m.price(mySmith, 'plate_chest')! < m.price(abSmith, 'plate_chest')!, 'plate cheaper at the mining town: ' + m.price(mySmith, 'plate_chest') + ' vs ' + m.price(abSmith, 'plate_chest'));
  assert.equal(m.price(mySmith, 'plate_chest'), Math.round(SF.PRICES.plate_chest * TT.mul('mynoc', 'metal')));
  const pay = (p: Post, id: string, qty = 1) => sellPrice(SF, ECO, SF.newItem(id, qty, null), m.def(p, id) ? m.sellMul(p, id) : 1, m.townMul(p, id))!;
  const myTanner = shops.find(p => p.town === 'mynoc' && p.role === 'tanner')!, vTailor = post('Merrin, tailor'), mgMage = post('Magister Orrin');
  assert.ok(pay(myTanner, 'seasteak') > pay(vTailor, 'seasteak'), 'sea steak pays better inland than at the port');
  assert.ok(pay(vTailor, 'ingot_copper') > pay(myTanner, 'ingot_copper'), 'ingots pay better at the port than at the mines: ' + pay(vTailor, 'ingot_copper') + ' vs ' + pay(myTanner, 'ingot_copper'));
  assert.ok(pay(vTailor, 'plate_chest') > pay(mySmith, 'plate_chest'), 'plate pays better far from the forges');
  assert.ok(pay(mgMage, 'scroll.40') < pay(vTailor, 'scroll.40'), 'scrolls pay least in the mage town');
  /* scarce in a town that lacks it: dear twice over, never past the curve's top */
  m.shelf(abSmith).s.plate_chest = 0; m.shelf(post('Harl, smith')).s.plate_chest = 0;
  const vespSmithLike = { key: 'x', role: 'smith', kind: 'shop', name: 'x', x: 0, y: 0, town: 'vespar' } as Post;
  m.shelf(vespSmithLike).s.plate_chest = 0; assert.equal(m.price(vespSmithLike, 'plate_chest'), Math.round(SF.PRICES.plate_chest * C.hi), 'capped at ×1.5');
  m.gaps = false; const m2 = market(); m2.gaps = false; assert.equal(m2.price(mySmith, 'plate_chest'), SF.PRICES.plate_chest, 'off: the list price');
});

test('a hauler is bounded by the purse: a thousand ingots carried to the port fetch at most what the keeper holds', () => {
  const m = market(); const vTailor = post('Merrin, tailor');
  const ch: any = { pack: { items: [], ver: 0 }, equip: {} };
  const bars = SF.newItem('ingot_copper', 1000, null); bars.sid = 'b'; ch.pack.items.push(bars);
  const purse = { g: PURSES.purse } as any;
  const r = sell(SF, ECO, ch, vTailor, bars, 1000, purse, m);
  assert.ok(r.ok); const got = (r as any).gold as number;
  assert.ok(got <= PURSES.purse, 'paid ' + got + ' of a ' + PURSES.purse + ' purse');
  assert.ok(got > PURSES.purse * .9, 'the purse is spent: ' + got); assert.ok(bars.qty > 0, 'the rest stays with the hauler: ' + bars.qty);
});
