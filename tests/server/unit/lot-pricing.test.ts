/* GP-01 (gameplay audit 2026-12-17, PR #631; owner call "shops pay per lot"): no recipe makes gold by buying its inputs from a shop
   and selling the product back to one (src/pricing.js header). A good worth under a coin to make at GM (bandages, cloth, lockpicks,
   nails) is paid by the lot (SF.LOT_RATE, SF.lotGold), not a whole coin each. Before: 2 cloth at 2 gold made 5 bandages sold for 5,
   +141 gold over 200 crafts. Player-to-player sales are untouched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import TT = require('../../../shared/towntrade');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadEconomy, buy, sell, sellPrice } from '../../../server/src/world/economy';
import { Market } from '../../../server/src/world/market';
import * as C from '../../../server/src/world/craft';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF;
const post = (role: string) => ECO.posts.find((p: any) => p.kind === 'shop' && p.role === role)!;
function crafter(skill?: string) {
  const c: any = { name: 'Lot', id: 'lot', str: 100, dex: 50, int: 100, skills: SF.newSkills(), statLocks: { str: 'lock', dex: 'lock', int: 'lock' }, pack: SF.newContainer('pack'), bank: SF.newContainer('bank'), equip: {} };
  if (skill) c.skills[skill].v = 1000; return c;
}
const gold = (c: any) => SF.count(c.pack, 'gold') + SF.count(c.bank, 'gold');

test('GP-01: the audit\'s cloth → bandage loop (buy cloth, tailor, sell bandages to a smith) no longer makes gold', () => {
  let t = 0; const market = new Market(SF, SIM, ECO, () => t, () => 300);
  const c = crafter('tailoring'); SF.addItem(c.pack, SF.newItem('gold', 1000)); const g0 = gold(c);
  const supply = post('provisioner'), sink = post('smith'); let crafts = 0, sold = 0;
  for (let j = 0; j < 200; j++) {
    t += 300; const purse = { g: 1000, t: 0 };
    if (!c.pack.items.some((x: any) => x.id === 'sewkit')) assert.equal(buy(SF, ECO, c, supply, 'sewkit', 1, purse, market).ok, true);
    assert.equal(buy(SF, ECO, c, supply, 'cloth', 2, purse, market).ok, true);
    const p = C.planFor(SF, c, { op: 'start', rid: 'bandage' }) as any; let i = 0;
    const v: any = C.attempt(SF, c, p, () => i++ === 0 ? (j % 50 === 49 ? .999 : 0) : .99, t, false);
    if (!v.success) continue; crafts++;
    const it = c.pack.items.find((x: any) => x.id === 'bandage'); const r = sell(SF, ECO, c, sink, it, it.qty, purse, market);
    assert.equal(r.ok, true, JSON.stringify(r)); sold += 5;
  }
  assert.equal(crafts, 196); assert.equal(sold, 980);
  assert.ok(gold(c) < g0, `the loop loses gold now: ${g0} -> ${gold(c)}`);
});

test('GP-01: every recipe, every town: a shop never pays more for the product than the same town\'s shops charge for its inputs', () => {
  const sold = new Set<string>(); for (const r in ECO.shops) for (const id of ECO.shops[r]) sold.add(id);
  const towns = [...new Set(ECO.posts.map((p: any) => p.town).filter(Boolean))] as string[];
  const bad: unknown[] = []; let checked = 0;
  for (const r of SF.RECIPES) {
    if (!SF.BUYBACK_CAP[r.out]) continue;
    const ch = crafter(r.skill), p = SF.craftPlan(ch, { items: [], ver: 0 }, r, r.defMat, r.defSec);
    if (!(p.chance > 0) || !p.lines.every((l: any) => sold.has(l.id) && !SF.npcPlayerOnly(l.id))) continue;
    for (const town of towns) {
      const bp = (id: string) => Math.max(1, Math.round((ECO.prices[id] ?? SF.PRICES[id]) * Math.min(SIM.MKT_CFG.hi, TT.mulOf(SF, town, id))));
      const all = p.lines.reduce((a: number, l: any) => a + bp(l.id) * l.qty, 0), lost = p.lines.reduce((a: number, l: any) => a + bp(l.id) * l.fail, 0);
      const cost = (all * p.chance + lost * (1 - p.chance)) / p.chance;
      let pay = 0; for (const ex of [{}, { quality: 'exceptional', exceptional: true }]) {
        const it = SF.newItem(r.out, r.qty || 1, Object.assign({ material: r.defMat }, ex)), each = sellPrice(SF, ECO, it, 1, TT.mulOf(SF, town, r.out));
        if (each !== null) pay = Math.max(pay, SF.lotGold(it, r.qty || 1, each));
      }
      checked++; if (pay > cost + 1e-9) bad.push([r.id, town, +cost.toFixed(2), pay]);
    }
  }
  assert.ok(checked > 500, 'checked ' + checked);
  assert.deepEqual(bad, [], 'recipes that make gold from shops');
});

test('GP-01: goods under a coin each are sold by the lot; every other good as before', () => {
  assert.deepEqual(Object.keys(SF.LOT_RATE).sort(), ['bandage', 'cloth', 'lockpick', 'nail']);
  for (const id in SF.LOT_RATE) assert.ok(SF.LOT_RATE[id] > 0 && SF.LOT_RATE[id] < 1 && SF.LOT_RATE[id] <= (SF.REF_COST[id].gm + .005) * SF.REF.capShare, id);
  const smith = post('smith'), c = crafter(); SF.addItem(c.pack, SF.newItem('bandage', 1));
  const one = c.pack.items.find((x: any) => x.id === 'bandage');
  const r1 = sell(SF, ECO, c, smith, one, 1, { g: 1000, t: 0 });
  assert.deepEqual(r1, { ok: false, reason: SF.lotLine(one) }, 'one bandage is worth under a coin'); assert.equal(one.qty, 1, 'and stays');
  SF.addItem(c.pack, SF.newItem('bandage', 9)); const purse = { g: 1000, t: 0 };
  const r10 = sell(SF, ECO, c, smith, one, 10, purse);
  assert.deepEqual(r10, { ok: true, gold: Math.floor(10 * SF.LOT_RATE.bandage) }); assert.equal(purse.g, 1000 - (r10 as any).gold);
  assert.equal(SF.count(c.pack, 'bandage'), 0);
  /* a short purse pays for the lot it covers, never a coin it does not have */
  SF.addItem(c.pack, SF.newItem('bandage', 20)); const b = c.pack.items.find((x: any) => x.id === 'bandage'), small = { g: 3, t: 0 };
  const rs = sell(SF, ECO, c, smith, b, 20, small) as any;
  assert.equal(rs.ok, true); assert.ok(rs.gold <= 3 && rs.gold >= 2, JSON.stringify(rs)); assert.equal(small.g, 3 - rs.gold);
  assert.equal(SF.count(c.pack, 'bandage'), 20 - SF.lotFor(b, 20, 1, 3));
  /* an ordinary good: each × n */
  const bars = SF.newItem('ironbar', 3); SF.addItem(c.pack, bars); const each = sellPrice(SF, ECO, bars)!;
  assert.deepEqual(sell(SF, ECO, c, smith, bars, 3, { g: 1000, t: 0 }), { ok: true, gold: each * 3 });
  assert.equal(SF.lotGold(bars, 3, each), each * 3); assert.equal(SF.lotMin(bars), 1);
});
