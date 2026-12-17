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
  assert.ok(m.price(mySmith, 'ringmail_tunic')! < m.price(abSmith, 'ringmail_tunic')!, 'mail cheaper at the mining town (CRAFT-16a: no shop sells plate): ' + m.price(mySmith, 'ringmail_tunic') + ' vs ' + m.price(abSmith, 'ringmail_tunic'));
  assert.equal(m.price(mySmith, 'ringmail_tunic'), Math.round(SF.PRICES.ringmail_tunic * TT.mul('mynoc', 'metal')));
  const pay = (p: Post, id: string, qty = 1) => sellPrice(SF, ECO, SF.newItem(id, qty, null), m.def(p, id) ? m.sellMul(p, id) : 1, m.townMul(p, id))!;
  const myTanner = shops.find(p => p.town === 'mynoc' && p.role === 'tanner')!, vTailor = post('Merrin, tailor'), mgMage = post('Magister Orrin');
  assert.ok(pay(myTanner, 'silverjack') > pay(vTailor, 'silverjack'), 'sea fish pays better inland than at the port');   // CRAFT-16a: a cooked steak is held to its buy-back cap
  assert.ok(pay(vTailor, 'ingot_copper') > pay(myTanner, 'ingot_copper'), 'ingots pay better at the port than at the mines: ' + pay(vTailor, 'ingot_copper') + ' vs ' + pay(myTanner, 'ingot_copper'));
  assert.ok(pay(vTailor, 'ringmail_tunic') > pay(mySmith, 'ringmail_tunic'), 'plate pays better far from the forges');
  assert.ok(pay(mgMage, 'scroll.01') < pay(vTailor, 'scroll.01'), 'scrolls pay least in the mage town');   // CRAFT-16a: a first-circle scroll, under its buy-back cap
  /* scarce in a town that lacks it: dear twice over, never past the curve's top */
  m.shelf(abSmith).s.ringmail_tunic = 0; m.shelf(post('Harl, smith')).s.ringmail_tunic = 0;
  const vespSmithLike = { key: 'x', role: 'smith', kind: 'shop', name: 'x', x: 0, y: 0, town: 'vespar' } as Post;
  m.shelf(vespSmithLike).s.ringmail_tunic = 0; assert.equal(m.price(vespSmithLike, 'ringmail_tunic'), Math.round(SF.PRICES.ringmail_tunic * C.hi), 'capped at ×1.5');
  m.gaps = false; const m2 = market(); m2.gaps = false; assert.equal(m2.price(mySmith, 'ringmail_tunic'), SF.PRICES.ringmail_tunic, 'off: the list price');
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

/* ---------- trade goods (owner yes 2026-12-14: a real but bounded trader's run; docs/design/TOWN_TRADE.md "Trade goods") ---------- */
import { buy } from '../../../server/src/world/economy';
import { setup as routeSetup, sweepRoutes, solo, botFarm } from '../../../tools/economy/trade_routes';

test('trade goods: real items with a list price, each sold by exactly one keeper of its home town, wanted elsewhere, never at home', () => {
  const ids = Object.keys(TT.CARGO); assert.ok(ids.length >= 5, 'a few goods: ' + ids.length);
  for (const id of ids) {
    const c = TT.CARGO[id], d = SF.ITEMS[id]; assert.ok(d && d.trade && d.stack && d.cat === 'cargo', id + ' is a tradeable stacking item');
    assert.equal(ECO.prices[id], SF.PRICES[id], id + ': the exported price is the build\'s'); assert.ok(SF.PRICES[id] > 0);
    assert.ok(d.kg >= 15, id + ' is heavy: a back carries a few'); assert.equal(TT.kindOf(id, d), null, id + ' has no plain-goods kind');
    const sellers = shops.filter(p => TT.cargoFor(p.town, p.role).includes(id)); assert.equal(sellers.length, 1, id + ' has one home keeper: ' + sellers.map(p => p.name));
    assert.equal(TT.townOf(sellers[0].town), c.home); assert.equal(TT.want(c.home, id), 0, id + ' is not wanted at home');
    assert.ok(Object.keys(c.want).length >= 3, id + ' is wanted in several towns');
    for (const [t, w] of Object.entries(c.want)) { assert.ok(towns.has(t) && t !== c.home, t); assert.ok(w > TT.TRADE.BUY_TOP && w <= TT.TRADE.WANT_MAX, id + ' ' + t + ' ' + w); }
  }
  assert.equal(TT.want(null, 'tg_saltfish'), 0, 'a keeper with no town pays the plain buy-back');
  assert.equal(TT.want('skaraland', 'tg_saltfish'), TT.want('skara', 'tg_saltfish'));
});

test('trade goods: no loop at one counter, a flood stops paying within one load, the demand recovers, the purse pays', () => {
  const m = market(), home = shops.find(p => p.town === 'vespar' && p.role === 'fishmonger')!, myn = shops.filter(p => p.town === 'mynoc');
  const L = ECO.prices.tg_saltfish, w = TT.want('mynoc', 'tg_saltfish');
  /* the home keeper sells at the curve × BUY, and pays only the plain buy-back for it: buying and selling back always loses */
  const low = m.price(home, 'tg_saltfish')!; assert.equal(low, Math.round(L * TT.TRADE.BUY));
  const back = sellPrice(SF, ECO, SF.newItem('tg_saltfish', 1, null), 1, m.townMul(home, 'tg_saltfish'))!;
  assert.equal(m.cargoEach(home, 'tg_saltfish'), null); assert.ok(back < Math.round(L * TT.TRADE.BUY_LO), 'home pays ' + back + ' < the lowest it sells for');
  /* a town that wants it pays want × list for the first, less for each one after; past the break-even it loses */
  const B = myn[0]; assert.equal(m.cargoEach(B, 'tg_saltfish'), Math.round(L * w));
  const even = Math.ceil(TT.TRADE.DEPTH * (1 - TT.TRADE.BUY_TOP / w));
  const q = m.cargoQuote(B, 'tg_saltfish', 200); assert.equal(q.qty, 200);
  m.cargoSold(B, 'tg_saltfish', even); assert.ok(m.cargoEach(B, 'tg_saltfish')! <= Math.round(L * TT.TRADE.BUY_TOP), 'after ' + even + ' even a dear buy loses');
  m.cargoSold(B, 'tg_saltfish', 100); assert.equal(m.cargoEach(myn[1], 'tg_saltfish'), Math.round(L * w * TT.TRADE.FLOOR), 'the whole town is flooded, not one keeper');
  assert.ok(m.cargoEach(B, 'tg_saltfish')! < back * 1.2, 'a flooded town pays about the plain buy-back');
  /* recovery: DRAIN units a game hour (the market's hour, 300 s here) */
  let t = 1000; const m2 = new Market(SF, SIM, ECO, () => t, () => 300);
  m2.cargoSold(B, 'tg_saltfish', 10); const p0 = m2.cargoEach(B, 'tg_saltfish')!; t += 300 * 5; assert.ok(m2.cargoEach(B, 'tg_saltfish')! > p0, 'it recovers');
  t += 300 * 100; assert.equal(m2.cargoEach(B, 'tg_saltfish'), Math.round(L * w), 'fully');
  /* save and restore keep the demand; a bad row is dropped */
  m2.cargoSold(B, 'tg_saltfish', 12); const saved = JSON.parse(JSON.stringify(m2.pack(ECO.posts)));
  const m3 = new Market(SF, SIM, ECO, () => t, () => 300); m3.unpack(saved, ECO.posts); assert.equal(m3.cargoEach(B, 'tg_saltfish'), m2.cargoEach(B, 'tg_saltfish'));
  m3.unpack({ rows: saved.rows, stores: saved.stores }, ECO.posts); assert.equal(m3.cargoEach(B, 'tg_saltfish'), Math.round(L * w), 'an older row without demand: every town wants');
  assert.deepEqual(TT.demandLoad({ mynoc: { tg_saltfish: { n: -1, t: 0 }, bread: { n: 3, t: 0 } }, nowhere: { tg_furs: { n: 3, t: 0 } } }), {});
});

test('trade goods at the counter: bought only at the home keeper, sold unit by unit out of the purse, a short purse sells part', () => {
  const m = market(), home = shops.find(p => p.town === 'mynoc' && p.role === 'smith')!, other = shops.find(p => p.town === 'abeerdoom' && p.role === 'smith')!;
  const ch: any = { str: 60, pack: { items: [SF.newItem('gold', 5000, null)], ver: 0 }, equip: {}, skills: {} };
  assert.equal((buy(SF, ECO, ch, other, 'tg_ironware', 1, undefined, m) as any).reason, 'That is not for sale here.', 'not at another town\'s smith');
  const purseH = { g: 0, t: 0 } as any, r = buy(SF, ECO, ch, home, 'tg_ironware', 2, purseH, m); assert.ok(r.ok, JSON.stringify(r));
  assert.equal(purseH.g, -(r as any).gold, 'the price goes into the home keeper\'s purse');
  const crates = ch.pack.items.find((i: any) => i.id === 'tg_ironware'); crates.sid = 'c'; assert.equal(crates.qty, 2);
  const mg = shops.find(p => p.town === 'moonglen')!, purse = { g: Math.round(ECO.prices.tg_ironware * TT.want('moonglen', 'tg_ironware') * 1.5), t: 0 } as any, g0 = SF.count(ch.pack, 'gold');
  const s = sell(SF, ECO, ch, mg, crates, 2, purse, m); assert.ok(s.ok); assert.equal((s as any).note, 'That is all I can pay for today.');
  assert.equal(crates.qty, 1, 'one sold, one kept'); assert.equal(SF.count(ch.pack, 'gold') - g0, Math.round(ECO.prices.tg_ironware * TT.want('moonglen', 'tg_ironware')));
  assert.ok(purse.g >= 0 && purse.g < ECO.prices.tg_ironware * TT.want('moonglen', 'tg_ironware'));
});

test('the route sweep: some trade runs pay, modestly; plain shop goods never; a bot farm stays inside the bound', () => {
  const s = routeSetup(), sw = sweepRoutes(s);
  assert.equal(sw.plainPaying, 0, 'no plain shop good pays between towns');
  assert.ok(sw.paying >= 10 && sw.rows.every(r => r.cargo), 'trade goods pay on ' + sw.paying + ' routes');
  const runs = solo(s), best = runs[0];
  assert.ok(runs.filter(r => r.perHour > 0).length >= 20, 'many runs pay');
  assert.ok(best.perHour >= 1000 && best.perHour <= 3000, 'the best run pays modestly: ' + best.perHour + ' gold an hour (' + best.legs + ')');
  const f = botFarm(s, 30, 6); assert.ok(f.total <= f.bound, f.total + ' <= ' + f.bound); assert.ok(f.perHour <= 8000, 'the whole realm\'s trade an hour: ' + f.perHour);
});
