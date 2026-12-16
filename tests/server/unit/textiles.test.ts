/* CRAFT-06 textiles (docs/design/TEXTILES.md, src/textiles.js SF.TEXTILE): wool carved from sheep, flax picked from the farms'
   crop rows, spun at a spinning wheel, woven at a loom into the cloth every tailoring recipe takes; the bedroll and the dye tub
   get a player route. The rules are shared; the server reads the farms and the sheep from the exported game data. The home
   stations themselves (locked-down wheel and loom, who may use them, a whole spin and weave online) are in housing.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources, spotAt } from '../../../server/src/world/gather';
import { carvable } from '../../../server/src/world/camping';
import { stationFor } from '../../../server/src/world/craft';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const X = SF.TEXTILE;
const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
const CROP = 35;   // game.js T.CP, the farms' crop rows
let n = 0;
function weaver() {
  const v = R.validateCreation({ name: 'Wenna', look: CR.defaultLook('female'), str: 40, dex: 30, int: 10, skills: [['tailoring', 50], ['camping', 30], ['cooking', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out };
}
function join(w: World, name: string, x: number, y: number, ch = weaver()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const listCost = (r: any) => SF.recipeLines(r).reduce((t: number, l: any) => t + (SF.PRICES[l.item || 'pine'] || 0) * l.qty, 0);

test('the chain: fibres, spun and woven into the one cloth every garment takes; the wheel and loom are home stations', () => {
  for (const id of [X.WOOL, X.FLAX, X.YARN, X.THREAD]) { assert.ok(SF.ITEMS[id] && SF.ITEMS[id].stack && SF.ITEMS[id].trade, id); assert.ok(SF.PRICES[id] >= 1, id + ' priced'); }
  const r = (id: string) => SF.RECIPE[id];
  assert.equal(r('spin_yarn').station, 'spin'); assert.equal(r('spin_thread').station, 'spin'); assert.equal(r('weave_wool').station, 'loom'); assert.equal(r('weave_linen').station, 'loom');
  assert.equal(r('weave_wool').out, 'cloth'); assert.equal(r('weave_linen').out, 'cloth');
  assert.equal(JSON.stringify(SF.recipeLines(r('spin_yarn'))), JSON.stringify([{ item: 'wool', qty: 1 }])); assert.equal(r('spin_yarn').qty, 3);
  assert.equal(JSON.stringify(SF.recipeLines(r('weave_linen'))), JSON.stringify([{ item: 'thread', qty: 4 }])); assert.equal(r('weave_linen').qty, 6);
  for (const id of X.RECIPES) { assert.equal(r(id).skill, 'tailoring'); assert.equal(r(id).tool, undefined, 'the wheel and loom are the tools'); }
  assert.equal(SF.FURN.stationOf('fn_spinwheel'), 'spin'); assert.equal(SF.FURN.stationOf('fn_loom'), 'loom');
  assert.equal(r('fn_spinwheel').skill, 'carpentry'); assert.equal(r('fn_loom').prim, 'wood', 'any wood, as every log piece');
  assert.ok(ECO.shops.tailor.includes('fn_spinwheel') && ECO.shops.tailor.includes('fn_loom'), 'the tailor sells both online');
  assert.ok(ECO.shops.tailor.includes('cloth'), 'the keeper still sells cloth (the safety net until CRAFT-16)');
  /* no public wheel or loom in the world (home stations only) */
  assert.ok(!RES.stations.some((s: any) => s[0] === 'spin' || s[0] === 'loom'));
  assert.equal(stationFor(RES.stations, r('spin_yarn'), 92, 300).why, 'Move next to the spinning wheel.');
  assert.equal(stationFor(RES.stations, r('weave_wool'), 92, 300).why, 'Move next to the loom.');
});

test('quality: yarn, thread and woven cloth are commodities (exceptional is prestige only, no mark); bedroll and dye tub carry the mark', () => {
  for (const id of ['yarn', 'thread', 'cloth']) assert.equal(SF.qualityOf(id), 'commodity', id);
  assert.equal(SF.qualityOf('wool'), 'none'); assert.equal(SF.qualityOf('flax'), 'none');
  const sk = SF.newSkills(); sk.tailoring.v = 1000; sk.carpentry.v = 1000; const ch = { name: 'Wenna', id: 'w', skills: sk, str: 60, dex: 30, int: 10, statLocks: {} };
  const cl = SF.craftOutputs(ch, SF.craftPlan(ch, { items: [], ver: 0 }, SF.RECIPE.weave_wool), true, { mark: true }, true)[0];
  assert.equal(cl.id, 'cloth'); assert.equal(cl.qty, 6); assert.equal(cl.quality, 'exceptional'); assert.equal(cl.maker, undefined, 'a commodity stack carries no mark');
  for (const id of ['bedroll', 'dye_tub']) {
    const it = SF.craftOutputs(ch, SF.craftPlan(ch, { items: [], ver: 0 }, SF.RECIPE[id]), true, { mark: true }, true)[0];
    assert.equal(it.maker, 'Wenna', id + ' marked'); assert.equal(R.checkStoredItem({ item_def: id, qty: 1, container: 'pack', slot: null, props: it }), null, id + ' stores');
  }
  assert.equal(R.checkStoredItem({ item_def: 'cloth', qty: 6, container: 'pack', slot: null, props: { quality: 'exceptional' } }), null);
});

test('economy: the bedroll and dye tub cost more to make than a keeper pays back, less than the shelf price', () => {
  for (const id of ['bedroll', 'dye_tub']) {
    const r = SF.RECIPE[id], cost = listCost(r), back = SF.sellPrice({ id });
    assert.ok(cost > back, `${id}: inputs ${cost} g above the ${back} g buy-back (no gold from the keepers)`);
    assert.ok(cost < SF.PRICES[id], `${id}: inputs ${cost} g below the ${SF.PRICES[id]} g shelf, so a crafter can undercut it`);
  }
  /* a fibre spun and woven: four yarn (four wool's third... one and a third wool) make six cloth */
  assert.ok(SF.RECIPE.weave_wool.qty * SF.PRICES.cloth > SF.RECIPE.weave_wool.inputs.yarn * SF.PRICES.yarn, 'weaving adds worth');
});

test('wool: a sheep carves wool beside its hide and meat (exported species)', () => {
  const sh = DATA.species.sheep, sk: any = sh && sh.skin; assert.ok(sh && carvable(sh) && sk); assert.equal(JSON.stringify(sk.wool), JSON.stringify([2, 3]));
  assert.ok(sk.hide && sk.meat, 'the deer base parts stay');
  assert.ok(!Object.values(DATA.species).some((s: any) => s !== sh && s.skin && s.skin.wool), 'only sheep give wool');
});

test('flax: the farms\' crop rows are forage grounds giving flax, and an online forage stroke there yields it', () => {
  assert.equal(RES.forage[String(CROP)], 'flax');
  let crops = 0, at: { x: number; y: number } | null = null, tile: [number, number] | null = null;
  for (let y = 0; y < RES.H; y++) for (let x = 0; x < RES.W; x++) if (tileAt(x, y) === CROP) {
    crops++; const s = spotAt(RES, tileAt, x, y, false); assert.ok(s && s.skill === 'forage', 'crop row ' + x + ',' + y + ' is a forage ground');
    if (!at) for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0]]) { const px = x + .5 + dx, py = y + .5 + dy; if (!at && COL.canStand(T.world, px, py) && tileAt(Math.floor(px), Math.floor(py)) !== CROP) { at = { x: px, y: py }; tile = [x, y]; } }
  }
  assert.ok(crops > 500, 'flax grows on the farms: ' + crops + ' rows');
  assert.ok(at && tile, 'a crop row with somewhere to stand beside it');
  const { w, out } = world(); const a = join(w, 'Wenna', at!.x, at!.y);
  assert.equal(w.gather('Wenna', { op: 'start', x: tile![0], y: tile![1] }), null);
  ticks(w, SF.GATHER_TIME.forage * 3 + 1);
  const st = out.filter(m => m[0] === a && m[1] === 'gather').map(m => m[2]);
  assert.ok(st.some(m => m.k === 'stroke' && m.hit), 'a stroke that yields');
  assert.ok(SF.count(a.ch.pack, 'flax') >= 1, 'flax in the pack');
});
