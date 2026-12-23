/* SBX-9 rares (docs/design/RARES.md): decorations never made and never sold by a keeper, found seldom on bosses, strong creatures,
   deep dungeon chests, dug treasure chests and (in the Hearthwake season) the creatures of the wilds. One table (src/furniture.js
   SF.RARES) rolled by the offline game (game.js killMon, chestLoot, treasureLoot) and the server (items.ts rollLoot, chests.ts
   chestLoot, treasure.ts treasureLoot). A rare is furniture (drawn, turned, locked down) with no stats, no recipe and no merchant. */
import test from 'node:test';
import assert from 'node:assert/strict';
import H = require('../../../shared/housing');
import adapter = require('../../../shared/game-rules-adapter');
import { rollLoot } from '../../../server/src/world/items';
import { chestLoot } from '../../../server/src/world/chests';
import { treasureLoot } from '../../../server/src/world/treasure';
import { sellPrice } from '../../../server/src/world/economy';

const SF = adapter.load().SF, RA = SF.RARES, F = SF.FURN;
function seeded(s: number) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const count = (n: number, f: (rng: () => number) => any[], seed = 7) => { const rng = seeded(seed); let k = 0; for (let i = 0; i < n; i++) k += f(rng).filter((it: any) => RA.is(it)).length; return k; };

/* these are the live chances (SF.RARES.CH), which the tiered roll replaces once it is on (raredrops.test.ts) */
const live = (f: () => void) => { const D = RA.DROPS, was = D.ON; D.ON = false; try { f(); } finally { D.ON = was; } };

test('SBX-9: every rare is furniture with art, tradeable, nosell, no recipe, no stats, no keeper sells it', () => {
  assert.ok(RA.LIST.length >= 15, 'a collection worth chasing');
  const sold = new Set<string>(); for (const ids of Object.values(F.SHOPS) as string[][]) ids.forEach(id => sold.add(id));
  for (const [id, , , src] of RA.LIST) {
    const d = SF.ITEMS[id]; assert.ok(d && d.trade && d.nosell && d.rare && d.furn && d.cat === 'furniture', id);
    assert.ok(F.BY[id] && F.BY[id].facings.length >= 1 && F.art(id, 0), id + ' has art');
    assert.equal(SF.RECIPE[id], undefined, id + ' is never made');
    assert.ok(!sold.has(id), id + ' no keeper sells it');
    for (const k of ['slot', 'dmg', 'ar', 'fam', 'stack', 'wear']) assert.equal(d[k], undefined, id + ' has no ' + k);
    assert.ok(RA.POOL[src].includes(id) && (src === 'winter' || RA.DUNGEON.includes(id)), id + ' pool');
    assert.equal(sellPrice(SF, { shops: {}, prices: {} } as any, { id, qty: 1 }), null, id + ': no merchant buys it (no gold printed)');
    assert.equal(H.downRefusal({ role: 'owner', inside: true, plan: 'cottage_timber', used: { down: 0, secure: 0 }, it: { id, qty: 1 }, def: d }), null, id + ' locks down');
    assert.equal(F.arrangeRefusal({ role: 'owner', inside: true, near: true, it: { id, qty: 1 } }), null, id + ' can be turned and nudged');
  }
  for (const boss of Object.values(RA.BOSS) as string[]) assert.ok(RA.POOL[boss] && RA.POOL[boss].length, boss);
  assert.ok(RA.POOL.winter.length >= 2 && !RA.DUNGEON.some((id: string) => RA.POOL.winter.includes(id)), 'winter rares only in the season');
});

test('SBX-9: bosses drop their own dungeon\'s rares; weak creatures never; winter rares only while Hearthwake runs', () => live(() => {
  const rng = seeded(3), seen = new Set<string>();
  let n = 0; for (let i = 0; i < 4000; i++) { const it = RA.kill('false_king', { boss: 1, diff: 92 }, rng, false); if (it) { n++; seen.add(it.id); } }
  assert.ok(n > 4000 * RA.CH.boss * .7 && n < 4000 * RA.CH.boss * 1.3, 'boss chance ' + n);
  assert.equal(JSON.stringify([...seen].sort()), JSON.stringify(RA.POOL.keep.slice().sort()), 'only the Keep\'s rares');
  for (let i = 0; i < 20000; i++) assert.equal(RA.kill('rat', { diff: 5 }, rng, true), null, 'a rat never carries a rare, even in winter');
  let w = 0, wOff = 0; for (let i = 0; i < 40000; i++) { const it = RA.kill('wolf', { diff: 30 }, rng, true); if (it) { w++; assert.ok(RA.POOL.winter.includes(it.id)); } if (RA.kill('wolf', { diff: 30 }, rng, false)) wOff++; }
  assert.ok(w > 0 && w < 40000 * RA.CH.winter * 1.5, 'winter drops ' + w); assert.equal(wOff, 0, 'no winter rare out of season');
  let s = 0; for (let i = 0; i < 100000; i++) if (RA.kill('troll', { diff: 80 }, rng, false)) s++;
  assert.ok(s > 100000 * RA.CH.strong * .6 && s < 100000 * RA.CH.strong * 1.4, 'strong creatures, seldom: ' + s);
}));

test('SBX-9 server: rollLoot, chestLoot and treasureLoot carry rares at the shared chances', () => live(() => {
  const boss = { loot: { gold: [1, 2] }, boss: true, diff: 95 } as any;
  const k = count(3000, rng => rollLoot(SF, boss, rng, undefined, { type: 'bellkeeper' }));
  assert.ok(k > 3000 * RA.CH.boss * .7 && k < 3000 * RA.CH.boss * 1.3, 'boss rares ' + k);
  assert.equal(count(3000, rng => rollLoot(SF, boss, rng)), 0, 'no type given (a test or an old caller): no rares');
  const c2 = count(20000, rng => chestLoot(SF, 2, rng)), c1 = count(20000, rng => chestLoot(SF, 1, rng));
  assert.ok(c2 > 20000 * RA.CH.chest * .6 && c2 < 20000 * RA.CH.chest * 1.4, 'deep chests ' + c2); assert.equal(c1, 0, 'shallow chests never');
  const t5 = count(5000, rng => treasureLoot(SF, 5, rng, (l: number) => SF.newItem('gold', l)));
  assert.ok(t5 > 5000 * (RA.CH.tmap[5] + RA.CH.chest) * .6, 'level 5 hoards ' + t5);
}));
