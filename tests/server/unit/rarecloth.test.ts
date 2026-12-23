/* Rare cloth colours, stage 2 of docs/design/RARE_DROPS_PLAN.md (src/furniture.js SF.RARES.DROPS.HUES): colours no dye tub holds, on plain
   cloth. A find 'cloak~bone' becomes an ordinary cloak with the props rhue, dye and nodye: no stat, no wear, no dye, no merchant. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import RH = require('../../../shared/rarehues');
import BN = require('../../../shared/banner');
import { wear, shownItem } from '../../../server/src/world/items';
import { sellPrice } from '../../../server/src/world/economy';

const api = adapter.load(), SF = api.SF, D = SF.RARES.DROPS;
const take = (id: string) => D.take({ v: 1, src: 'kill', id, g: 1 });
const row = (it: any, o: any = {}) => { const { id, uid, qty, ...props } = it; return { item_def: id, qty, container: 'pack', slot: null, props: { ...props, ...o } } as any; };
const every: string[] = [].concat(...D.CLOTHS.map(([hue, pieces]: [string, string[]]) => pieces.map(p => p + '~' + hue)));

test('the colours: shared ones are the rare animals\' own, and none is one a tub holds', () => {
  for (const [id, n, hex, g] of D.HUES) {
    if (Object.hasOwn(RH.HUES, id)) { const h = (RH.HUES as any)[id]; assert.deepEqual([n, hex, g], [h.n, h.c, h.g], id); }
    assert.ok(!SF.DYE.HUES.some((h: any) => h[2] === hex), id);
  }
  assert.equal(new Set(every).size, every.length, 'each coloured piece has one line'); for (const [hue] of D.HUES) assert.ok(every.some(id => id.endsWith('~' + hue)), hue + ' is on something');
});

test('every coloured piece is the plain piece and its colour, nothing more', () => {
  for (const id of every) {
    const it = take(id), [base, hue] = id.split('~'), plain = SF.EQ.make(base, { origin: 'loot' }), h = D.HUE[hue];
    assert.deepEqual([it.id, it.rhue, it.dye, it.nodye, it.qty], [base, hue, h.hex, true, 1]);
    for (const k of Object.keys(plain)) if (k !== 'uid') assert.equal(it[k], plain[k], id + ' ' + k);
    assert.equal(SF.EQ.baseRegionAR(it), SF.EQ.baseRegionAR(plain)); assert.equal(D.grade(it), h.g); assert.equal(D.grade(id), h.g); assert.ok(SF.RARES.is(it));
    assert.equal(api.checkStoredItem(row(it)), null, id + ' loads again');
  }
  assert.equal(SF.itemName(take('cloak~bone')), 'Bone white cloak'); assert.equal(SF.itemName(SF.EQ.make('cloak', {})), 'Cloak');
});

test('no tub, wash, oath, wear or merchant touches it', () => {
  const it = take('cloak~bone'), pack = SF.newContainer('pack', 'p'), tub = SF.newItem('dye_tub', 1); pack.items.push(it, tub, SF.newItem('dye_pot_plum', 1)); SF.DYE.pour(pack, tub, pack.items[2]);
  assert.match(SF.DYE.apply(pack, tub, it).reason, /rare colour/); assert.match(SF.DYE.wash(pack, it).reason, /does not wash out/);
  assert.equal(it.dye, D.HUE.bone.hex); assert.equal(SF.DYE.tubUses(tub), 4, 'and the tub is not used up');
  assert.ok(BN.gearCostOf(SF.ITEMS.cloak) && it.nodye, 'the quartermaster swears no nodye piece (world.ts bannerGear)');
  const c = it.cond; assert.deepEqual(wear(SF, it, 50), { worn: false, broke: false }); assert.equal(it.cond, c);
  assert.equal(sellPrice(SF, { shops: {}, prices: {} } as any, it), null); assert.match(SF.npcSellRefusal(it), /another player/);
  assert.ok(sellPrice(SF, { shops: {}, prices: {} } as any, SF.EQ.make('cloak', {}))! > 0, 'a plain cloak still sells');
  assert.equal(shownItem(SF, Object.assign({ sid: 's' }, it)).props.dye, D.HUE.bone.hex, 'the page is told the colour');
});

test('a made-up colour is never taken for one, from an offer or from a saved row', () => {
  for (const id of ['cloak~pink', 'plate_tunic~bone', 'leather_tunic~bone', 'garment~bone', 'cloak~bone~bone', 'cloak~', '~bone', 'cloak~constructor', 'constructor~bone']) { assert.equal(take(id), null, id); assert.equal(D.grade(id), 0, id); }
  const it = take('cloak~bone');
  assert.equal(api.checkStoredItem(row(it, { rhue: 'pink' })), 'bad rare colour'); assert.equal(api.checkStoredItem(row(it, { dye: '#ffffff' })), 'bad rare colour');
  assert.equal(api.checkStoredItem(row(it, { nodye: false })), 'bad rare colour'); assert.equal(api.checkStoredItem({ item_def: 'dagger', qty: 1, container: 'pack', slot: null, props: { rhue: 'bone' } } as any), 'bad rare colour');
});
