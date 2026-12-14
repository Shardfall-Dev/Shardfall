/* QA #506 QA-025 / QA-026 and the treasure sweep (campaign 4): where a treasure map may point, and where a dug chest may stand.
   QA-025: when 400 tries find no spot, a map pointed at a fixed (300, 300) nobody checked; and ~1 map in 1,000 pointed at a sealed
   cliff plateau or islet no one can walk to (tools/qa/treasure_sweep.ts over the real world). A map now points only at ground that
   keeps every rule and joins the walkable world (treasure.ts ROOM), found by a full scan when the tries fail, or the map is not made.
   QA-026: a restored dug chest was checked for its bounds and a duplicate only; a house could be built over a dug chest, and a map's
   spot could end up under a house. A restored chest whose spot no longer keeps the rules moves to the nearest spot that does (the
   reward is never deleted); a house is not placed over a dug chest; a map whose spot a house now covers points at the nearest spot
   outside it when its owner comes to dig. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import fs = require('node:fs');
import COL = require('../../../shared/collision');
import H = require('../../../shared/housing');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { loadHousingMask, MemoryHouseStore } from '../../../server/src/world/housing';
import { inPocket } from '../../../server/src/world/travel';
import { mapSpot, mulberry, spotFault, chestFault, ROOM } from '../../../server/src/world/treasure';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash); const MASK = loadHousingMask(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'realm';
let n = 0; const uid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
function person() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
function world(housing = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger();
  if (housing) w.attachHousing(MASK, new MemoryHouseStore());
  w.openRealm(REALM, false);
  return { w, out };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; w.setHouseAway(name, 0); return a;
}
const give = (a: Actor, id: string, qty = 1, props?: any) => { const it = SF.newItem(id, qty, props); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver = (a.ch.pack.ver || 0) + 1; return it; };
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const PROBE = world().w, POP = PROBE.populations.get(REALM)!, prot = (x: number, y: number) => POP.prot(x, y);
const good = (s: { x: number; y: number } | null) => !!s && !spotFault(T.world, RES.pockets, prot, s.x, s.y);

/* a small world: water everywhere, with the land given as [x0, y0, x1, y1] boxes of grass */
function tiny(Wd: number, Hd: number, land: number[][]) {
  const tiles = new Uint8Array(Wd * Hd).fill(2);   // T.WA
  for (const [x0, y0, x1, y1] of land) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) tiles[y * Wd + x] = 0;   // T.G
  const blk = new Array(64).fill(0); blk[2] = 1;
  return COL.makeWorld({ W: Wd, H: Hd, tiles, blk, soft: [], rects: [] });
}
const none = () => false;

test('QA-025: a world with nowhere to dig gives no spot at all, never an unchecked (300, 300)', () => {
  const w = tiny(400, 400, []);
  for (let seed = 1; seed <= 50; seed++) assert.equal(mapSpot(seed, w, [], none), null, 'seed ' + seed);
  // ground too small to join the walkable world (a sealed islet) counts as nowhere
  const islet = tiny(400, 400, [[300, 300, 310, 310]]);
  for (let seed = 1; seed <= 50; seed++) assert.equal(mapSpot(seed, islet, [], none), null, 'islet, seed ' + seed);
});

test('QA-025: sparse land the 400 tries miss is still found, by a scan in the seed\'s own order', () => {
  // one roomy island (33 × 33 = 1,089 tiles of 360,000): the 400 tries miss it about 3 times in 10; the scan finds it then
  const w = tiny(600, 600, [[400, 120, 433, 153]]); const seen = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) {
    const s = mapSpot(seed, w, [], none);
    assert.ok(s && s.x >= 400 && s.x < 433 && s.y >= 120 && s.y < 153, `seed ${seed}: ${JSON.stringify(s)}`);
    assert.deepEqual(mapSpot(seed, w, [], none), s, 'the same seed, the same spot'); seen.add(s!.x + ',' + s!.y);
  }
  assert.ok(seen.size > 100, 'spread over the island, not one corner: ' + seen.size);
  // an islet beside it is never chosen
  const two = tiny(600, 600, [[400, 120, 433, 153], [100, 100, 110, 110]]);
  for (let seed = 1; seed <= 200; seed++) { const s = mapSpot(seed, two, [], none)!; assert.ok(!(s.x < 200 && s.y < 200), `seed ${seed} chose the islet ${JSON.stringify(s)}`); }
  assert.ok(ROOM >= 1000, 'the room a spot must join (sealed plateaus in the world are at most 318 tiles)');
});

/* on-foot reach from every town shrine over the real world (the sweep's oracle, tools/qa/treasure_sweep.ts) */
function reachFromTowns() {
  const W = T.world, reach = new Uint8Array(W.W * W.H), q: number[] = [], st = (x: number, y: number) => x >= 0 && y >= 0 && x < W.W && y < W.H && COL.canStand(W, x + .5, y + .5);
  const add = (x: number, y: number) => { const p = COL.nearestStand(W, x + .5, y + .5, 6); if (!p) return; const k = Math.floor(p.y) * W.W + Math.floor(p.x); if (!reach[k]) { reach[k] = 1; q.push(k); } };
  for (const s of JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'world.json'), 'utf8')).shrines) add(s.x, s.y);
  while (q.length) {
    const k = q.pop()!, x = k % W.W, y = (k - x) / W.W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, nk = ny * W.W + nx; if (st(nx, ny) && !reach[nk]) { reach[nk] = 1; q.push(nk); } }
    const s = COL.stairAt(W, x + .5, y + .5) as any; if (s) add(Math.floor(s[2]), Math.floor(s[3]));
  }
  return reach;
}
test('QA-025 sweep: 20,000 seeded maps on the real world all point at ground a character can walk to from a town', () => {
  const reach = reachFromTowns(), rng = mulberry(50620), bad: any[] = [];
  // seeds the full sweep found pointing at sealed cliff plateaus and an islet (tools/qa/treasure_sweep.ts 100000 506, before the fix)
  const sealed = [883410366, 693137432, 800081842, 247676682, 962244912, 97787368, 730838115, 735226288, 873242043, 658950137];
  const seeds = sealed.concat(Array.from({ length: 20000 }, () => Math.floor(rng() * 1e9)));
  for (const seed of seeds) {
    const s = mapSpot(seed, T.world, RES.pockets, prot);
    if (!good(s) || !reach[s!.y * T.world.W + s!.x]) bad.push({ seed, s });
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} of ${seeds.length} maps point where nobody can walk`);
});

test('QA-026: a restored dug chest that can no longer stand where it is moves to the nearest good spot; a broken row is dropped', () => {
  const { w } = world(), W = T.world;
  const find = (ok: (x: number, y: number) => boolean, x0 = 900, y0 = 700) => { for (let r = 0; r < 600; r++) for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (x >= 0 && y >= 0 && x < W.W && y < W.H && (Math.abs(x - x0) === r || Math.abs(y - y0) === r) && ok(x, y)) return [x, y]; throw new Error('none'); };
  const water = find((x, y) => !COL.canStand(W, x + .5, y + .5) && (W as any).tiles[y * W.W + x] === 2 && (() => { for (let d = 1; d < 6; d++) if (COL.canStand(W, x + .5 + d, y + .5)) return true; return false; })());
  const stair = [W.stairs.find((s: any) => !inPocket(RES.pockets, s[0], s[1]) && !prot(s[0] + .5, s[1] + .5))![0], W.stairs.find((s: any) => !inPocket(RES.pockets, s[0], s[1]) && !prot(s[0] + .5, s[1] + .5))![1]];
  const deep = find((x, y) => inPocket(RES.pockets, x, y) && COL.canStand(W, x + .5, y + .5) && !w.chestsOf(REALM).has(x + ',' + y), RES.pockets[0][0] + 45, RES.pockets[0][1] + 45);
  const town = find((x, y) => prot(x + .5, y + .5) && COL.canStand(W, x + .5, y + .5), Math.floor(T.spawns.abeerdoom.x), Math.floor(T.spawns.abeerdoom.y));
  const fine = (() => { const s = mapSpot(7, W, RES.pockets, prot)!; return [s.x, s.y]; })();
  const rows: any[] = [[water[0], water[1], 1, 30, 0], [stair[0], stair[1], 2, 45, 0], [deep[0], deep[1], 3, 60, 0], [town[0], town[1], 4, 75, 0], [fine[0], fine[1], 5, 90, 0],
    ['x', 1, 1, 30, 0], [fine[0], fine[1], 9, 30, 0], [-1, 5, 1, 30, 0], [fine[0], fine[1], 2, 30, 0]];   // three broken rows and a second chest on the same spot
  const r = w.restoreTreasure(REALM, rows);
  assert.deepEqual(r, { restored: 5, dropped: 4, moved: 2 }, 'the drowned and the stair chest move; the town and the dungeon-level chest stay where they stand (a wreck\'s chest comes ashore wherever its angler is); four broken rows are dropped');
  const chests = [...w.chestsOf(REALM).values()].filter(c => c.treasure);
  assert.equal(chests.length, 5, 'every legitimate reward is kept');
  for (const c of chests) assert.equal(chestFault(W, c.x, c.y), '', `chest of level ${c.treasure} at ${c.x},${c.y} can stand there`);
  const lvl = (l: number) => chests.find(c => c.treasure === l)!;
  assert.deepEqual([lvl(5).x, lvl(5).y], fine, 'a good spot stays');
  assert.ok(Math.hypot(lvl(1).x - water[0], lvl(1).y - water[1]) < 10, 'the drowned chest comes ashore close by');
  assert.ok(Math.hypot(lvl(2).x - stair[0], lvl(2).y - stair[1]) < 10, 'the chest off the stair stands beside it');
  assert.ok(good(lvl(1)) && good(lvl(2)), 'the moved chests stand where a map may point');
  assert.equal(lvl(2).trap, 45, 'its trap comes with it');
  assert.deepEqual([lvl(3).x, lvl(3).y, lvl(4).x, lvl(4).y], [deep[0], deep[1], town[0], town[1]], 'a chest in a dungeon level or on town ground stays');
  assert.deepEqual(w.treasureRows(REALM).map(x => x[2]).sort(), [1, 2, 3, 4, 5], 'and the next save holds them where they stand now');
});

/* a cottage on open land (door south) and a standing place south of its door */
function cottage(skip = 0) {
  let k = 0;
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11) {
    if (!H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const st = { x: x + 2.5, y: y + 6 + 3.5 }; if (!COL.canStand(T.world, st.x, st.y) || prot(st.x, st.y)) continue;
    if (k++ === skip) return { x, y, st };
  }
  throw new Error('no open land found');
}
const build = (w: World, a: Actor, s: { x: number; y: number }) => { const deed = give(a, 'deed_cottage_timber'); a.peaceAt = w.now - 11; return w.house(a.characterId, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }); };

test('QA-026: a house is not built over a dug treasure chest', () => {
  const { w } = world(true), s = cottage(), a = join(w, 'Mason', s.st.x, s.st.y);
  const r = w.restoreTreasure(REALM, [[s.x + 2, s.y + 2, 1, 30, 0]]); assert.equal(r.restored, 1);
  const why = build(w, a, s);
  assert.ok(why, 'refused while the chest stands there'); assert.equal(w.housesOf(REALM).size, 0);
  assert.ok(w.chestsOf(REALM).get((s.x + 2) + ',' + (s.y + 2)), 'the chest is still there');
});

test('QA-026: a map whose spot a house now covers points at the nearest open spot outside it, and digs nothing in the house', () => {
  const { w, out } = world(true), s = cottage(1), a = join(w, 'Mason', s.st.x, s.st.y);
  assert.equal(build(w, a, s), null, 'the cottage stands');
  const view = w.worldOf(REALM), h = [...w.housesOf(REALM).values()][0];
  const inside = { x: s.x + 2, y: s.y + 2 }; assert.ok(COL.houseAt(view, inside.x + .5, inside.y + .5), 'the spot is the house floor');
  // the owner walks in (the door is the owner's) and stands by the spot with a decoded map that points there
  a.s.x = inside.x + .5; a.s.y = inside.y + 1.5; assert.ok(COL.canStand(view, a.s.x, a.s.y));
  const map = give(a, 'tmap', 1, { level: 2, seed: 99, tx: inside.x, ty: inside.y, decoded: true }); give(a, 'pickaxe');
  assert.equal(w.item('Mason', { op: 'dig', item: map.sid }), null); ticks(w, 3.5);
  assert.ok(!w.chestsOf(REALM).get(inside.x + ',' + inside.y), 'no chest in the house');
  assert.ok(!map.dug, 'the map is not used up');
  assert.ok(!(map.tx === inside.x && map.ty === inside.y), 'the map points elsewhere now');
  assert.ok(!COL.houseAt(view, map.tx + .5, map.ty + .5) && good({ x: map.tx, y: map.ty }), `the new spot ${map.tx},${map.ty} is open ground outside the house`);
  assert.ok(Math.hypot(map.tx - inside.x, map.ty - inside.y) < 20, 'close by');
  const m = msgs(out, a, 'chest').filter(p => p.k === 'decoded').at(-1); assert.ok(m && m.x === map.tx && m.y === map.ty, 'the page pins the new spot');
  void h;
});

/* campaign 4 parity (#506): offline, digging is a Mining check against the level's window (game.js TASKS.dig, SK.digWindow: 0-50
   at level 1 up to 60-110 at level 5); a failure leaves the map undug ("Keep digging"). Online dug every map after 3 s whatever the
   digger's Mining. */
test('campaign 4: digging is a Mining check by the map\'s level, as offline; a failure keeps the map and teaches', () => {
  const { w, out } = world(); const s = mapSpot(7, T.world, RES.pockets, prot)!;
  let at: { x: number; y: number } | null = null;
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0]]) if (!at && COL.canStand(T.world, s.x + .5 + dx, s.y + .5 + dy)) at = { x: s.x + .5 + dx, y: s.y + .5 + dy };
  const a = join(w, 'Nim', at!.x, at!.y); a.ch.skills.mining = { v: 0, lock: 'up' };
  const map = give(a, 'tmap', 1, { level: 5, seed: 7, tx: s.x, ty: s.y, decoded: true }); give(a, 'pickaxe');
  (w as any).crng = () => .99; (w as any).rng = () => .99;
  assert.equal(w.item('Nim', { op: 'dig', item: map.sid }), null); ticks(w, 3.2);
  assert.ok(!map.dug, 'Mining 0 against a level-5 map (60-110) finds nothing yet');
  assert.ok(!w.chestsOf(REALM).has(s.x + ',' + s.y), 'no chest');
  assert.match(String(msgs(out, a, 'chest').at(-1)?.reason || ''), /Keep digging/);
  a.ch.skills.mining = { v: 1100, lock: 'up' }; (w as any).crng = () => .01; (w as any).rng = () => .01;
  assert.equal(w.item('Nim', { op: 'dig', item: map.sid }), null); ticks(w, 3.2);
  assert.ok(map.dug, 'a miner digs it up'); assert.ok(w.chestsOf(REALM).has(s.x + ',' + s.y));
});
