/* QA #434 regressions for player ships (QA-001, QA-003, QA-006, QA-008, QA-009, QA-010; docs/server/SHIPS.md).
   - QA-001: a step's delta is where she ended minus where she began, the snap after a "one" order included.
   - QA-003: a long step (a slow frame offline) is checked along its way, never only at its end.
   - QA-006/QA-010: whoever and whatever rides on deck (characters, pets, a pile) keeps the same spot of her deck through a "one"
     order from a place between tiles, and the spatial grid holds everyone at their final place.
   - QA-008: only an order's own words are orders ("constructor", "toString" … are not).
   - QA-009: a ship that sinks far out at sea puts everyone aboard on land: the nearest land, else the character's town, and a pet
     beside its master; nobody is left standing in the open sea. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import SHX = require('../../../shared/ships');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { World, type Actor } from '../../../server/src/world/world';
import { SHIPWRIGHT, SHIPS, seaOf } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const REALM = 'anniabreen', NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = (name: string) => { const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['animaltaming', 20]], town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 3 }, combat: { SF, seed: 4 }, economy: ECO, resources: RES });
  w.setSink(() => {}); w.openRealm(REALM, false); return w;
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
const SEA = seaOf(T.world, RES.pockets as any);
const SPOT = (() => {
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy }; } }
  throw new Error('no shore');
})();
const PET = (owner: string) => [{ id: 'mon:hound:' + owner, type: 'hound', hp: 30, order: 'follow', x: SPOT.lx, y: SPOT.ly, loyal: 90 }];
function join(w: World, name: string, pets?: unknown) {
  const c = ch(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: SPOT.lx, y: SPOT.ly }, stam: SF.maxStam(c), ctx: MV.ctxFor(SF, c), ch: c, bound: 'quay', pets }).actor;
  a.s.x = SPOT.lx; a.s.y = SPOT.ly; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const petsOf = (w: World, a: Actor) => [...(w as any).petLive.values()].filter((c: any) => c.pet && c.pet.owner === a.characterId);
function launch(w: World, a: Actor) {
  const deed = Object.assign(SF.newItem('shipdeed_sloop', 1), {}); a.ch.pack.items.push(deed); stamp(SF, allItems(a.ch));
  assert.equal(w.shipValue(a.characterId, { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null);
  return [...w.ships.values()][0];
}
const cellOk = (w: World, b: any) => b.cell === (w as any).cellOf(b.s.x, b.s.y) && (w as any).grid.get(b.cell)?.has(b);
const OPEN = { W: 200, H: 200, water: () => true, pockets: [] };

test('QA-001: a step\'s delta is always her final place minus where she began, the snap after a "one" order included', () => {
  let checked = 0;
  for (const kind of Object.keys(SHX.KINDS)) for (let f = 0; f < 4; f++) for (const mv of Object.keys(SHX.MOVES)) for (const [fx, fy] of [[.5, .5], [.13, .87], [.71, .29], [.98, .02], [.37, .5]]) {
    const s: any = { id: 's', kind, x: 100 + fx, y: 100 + fy, f, anchor: false, cmd: mv, left: 1 };
    const x0 = s.x, y0 = s.y; let sx = 0, sy = 0, stop: string | null = null;
    for (let i = 0; i < 400 && !stop; i++) { const m = SHX.step(s, MV.STEP, OPEN as any, []); sx += m.dx; sy += m.dy; stop = m.stop; }
    assert.equal(stop, 'arrived', `${kind} f${f} ${mv}`);
    assert.ok(Math.abs(sx - (s.x - x0)) < 1e-9 && Math.abs(sy - (s.y - y0)) < 1e-9, `${kind} f${f} ${mv} from (${fx}, ${fy}): carried ${sx.toFixed(3)},${sy.toFixed(3)} but she moved ${(s.x - x0).toFixed(3)},${(s.y - y0).toFixed(3)}`);
    assert.equal(s.x % 1, .5); assert.equal(s.y % 1, .5);
    checked++;
  }
  assert.equal(checked, 2 * 4 * 8 * 5);
});

test('QA-003: a long step is checked along its way, so she never jumps a strip of land', () => {
  const sea = { W: 200, H: 200, water: (tx: number) => tx !== 105, pockets: [] };   // one column of land at x 105
  const s: any = { id: 's', kind: 'sloop', x: 102.5, y: 100.5, f: 1, anchor: false, cmd: 'fwd' };   // facing east, bow 3.5 from her middle
  const m = SHX.step(s, 4, sea as any, []);   // 10.4 tiles in one step: her whole hull at the end lies clear past the land
  assert.equal(m.stop, 'blocked'); assert.equal(s.x, 102.5);
  assert.equal(SHX.clearRefusal(sea as any, 'sloop', 102.5 + 10.4, 100.5, 1, []), null, 'the end alone is clear (the case the sweep catches)');
});

test('QA-008: only an order\'s own words are orders', () => {
  for (const t of ['constructor', 'toString', '__proto__', 'hasOwnProperty one', 'valueOf', 'tillerman constructor', 'one constructor'])
    assert.equal(SHX.parse(t), null, t);
  assert.deepEqual(SHX.parse('Forward one'), { op: 'move', move: 'fwd', one: true });
  const s: any = { id: 's', kind: 'sloop', x: 100.5, y: 100.5, f: 0, anchor: false, cmd: null };
  assert.deepEqual(SHX.order(s, { op: 'move', move: 'constructor' }, OPEN, []), { line: null }); assert.equal(s.cmd, null);
  s.cmd = 'constructor'; assert.deepEqual(SHX.step(s, 1, OPEN as any, []), { dx: 0, dy: 0, stop: null }); assert.equal(s.x, 100.5);
  assert.equal(SHX.move('toString'), null); assert.deepEqual(SHX.move('fl'), [1, -1]);
});

test('QA-006/QA-010: characters, pets and a pile keep their spot on deck through a "one" order from between tiles; the grid follows', () => {
  const w = world(); const a = join(w, 'Mara', PET('Mara')), r = launch(w, a), sh = r.ship!;
  assert.equal(petsOf(w, a).length, 1, 'a hound follows');
  assert.equal(w.ship('Mara', { op: 'board' }), null); assert.equal(a.ship, r.nid);
  const pet = petsOf(w, a)[0]; assert.ok(SHX.onDeck(sh, pet.s.x, pet.s.y), 'the hound boarded with her');
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.equal(w.item('Mara', { op: 'drop', item: g.sid, qty: 3 }), null);
  const pile = [...w.remains.values()].find(o => o.pile)!; assert.ok(pile);
  w.ship('Mara', { op: 'order', text: 'Raise anchor' });
  /* sail part of a tile, so she lies between tile middles */
  let word = ''; for (const o of ['Forward', 'Back', 'Left', 'Right']) { const x0 = sh.x, y0 = sh.y; w.ship('Mara', { op: 'order', text: o }); ticks(w, .25); w.ship('Mara', { op: 'order', text: 'Stop' }); ticks(w, .05);
    if (Math.hypot(sh.x - x0, sh.y - y0) > .2) { word = o; break; } }
  assert.ok(word, 'she sailed'); assert.ok(Math.abs(sh.x % 1 - .5) > .05 || Math.abs(sh.y % 1 - .5) > .05, 'between tile middles');
  const local = () => [a, pet, pile].map(b => SHX.toLocal(sh, b.s.x, b.s.y));
  const before = local();
  assert.equal(w.ship('Mara', { op: 'order', text: word + ' one' }), null); ticks(w, 1.5);
  assert.equal(sh.cmd, null); assert.equal(sh.x % 1, .5); assert.equal(sh.y % 1, .5);
  const after = local();
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(after[i][0] - before[i][0]) < 1e-6 && Math.abs(after[i][1] - before[i][1]) < 1e-6, ['Mara', 'the hound', 'the pile'][i] + ' kept the same spot of her deck: ' + JSON.stringify([before[i], after[i]]));
  assert.ok(SHX.deckOk(sh, a.s.x, a.s.y)); assert.ok(SHX.onDeck(sh, pet.s.x, pet.s.y)); assert.ok(SHX.onDeck(sh, pile.s.x, pile.s.y));
  for (const b of [a, pet, pile, r]) assert.ok(cellOk(w, b), 'the grid holds it where it is');
});

test('QA-010: a passenger moved back onto her deck by the land check is in the grid at the place it ends at', () => {
  const w = world(); const a = join(w, 'Mara'), r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  w.ship('Mara', { op: 'order', text: 'Raise anchor' });
  /* put her off the deck past the rail (as a stale place could): the ships tick puts her back on deck */
  const star = SHX.star(sh.f); a.s.x = sh.x + star[0] * 1.45; a.s.y = sh.y + star[1] * 1.45; (w as any).place(a);
  assert.equal(SHX.deckOk(sh, a.s.x, a.s.y), false);
  let moved = false; for (const o of ['Forward', 'Back', 'Left', 'Right']) { const x0 = sh.x, y0 = sh.y; w.ship('Mara', { op: 'order', text: o }); w.step(); if (sh.x !== x0 || sh.y !== y0) { moved = true; break; } }
  assert.ok(moved);
  assert.ok(SHX.deckOk(sh, a.s.x, a.s.y), 'back on deck'); assert.ok(cellOk(w, a), 'the grid follows the corrected place');
});

/* a place on the open sea a sloop may lie with no land within the ships' reach */
const DEEP = (() => {
  for (let y = 20; y < SEA.H - 20; y += 37) for (let x = 20; x < SEA.W - 20; x += 37) {
    const cx = x + .5, cy = y + .5; if (SHX.clearRefusal(SEA, 'sloop', cx, cy, 0, [])) continue;
    if (!SHX.landNear(cx, cy, SHIPS.landReach + 2, stand)) return { x: cx, y: cy };
  }
  throw new Error('no deep sea');
})();

test('QA-009: sinking far out at sea puts everyone aboard on land (the town when no land is near) and a pet beside its master', () => {
  const w = world(); const a = join(w, 'Mara', PET('Mara')), r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null); const pet = petsOf(w, a)[0]; assert.ok(SHX.onDeck(sh, pet.s.x, pet.s.y));
  /* she sailed far out (moved as the ships tick moves her and everyone aboard) */
  const dx = DEEP.x - sh.x, dy = DEEP.y - sh.y; sh.x += dx; sh.y += dy; r.s.x = sh.x; r.s.y = sh.y; (w as any).place(r);
  for (const b of [a, pet]) { b.s.x += dx; b.s.y += dy; (w as any).place(b); }
  assert.equal(SHX.clearRefusal(SEA, sh.kind, sh.x, sh.y, sh.f, []), null);
  assert.equal(a.ship, r.nid);
  sh.used = w.now - SHX.DAY * SHX.DECAY_DAYS - 1; ticks(w, 6);
  assert.equal(w.ships.size, 0, 'she sank'); assert.equal(a.ship, undefined);
  assert.ok(stand(a.s.x, a.s.y), 'Mara stands on land, not in the open sea: ' + a.s.x.toFixed(1) + ',' + a.s.y.toFixed(1));
  const town = T.spawns.quay; assert.ok(Math.hypot(a.s.x - town.x, a.s.y - town.y) < 15, 'at her own town');
  assert.ok(stand(pet.s.x, pet.s.y), 'the hound stands on land'); assert.ok(Math.hypot(pet.s.x - a.s.x, pet.s.y - a.s.y) < 4, 'beside her');
  for (const b of [a, pet]) assert.ok(cellOk(w, b));
  /* and she can walk from there */
  const x0 = a.s.x, y0 = a.s.y; for (let i = 0; i < 20; i++) { w.input('Mara', [{ s: a.lastSeq + 1 + a.inputs.length, x: 1, y: 0, w: 1 }, ]); w.step(); }
  for (let i = 0; i < 20 && Math.hypot(a.s.x - x0, a.s.y - y0) < .3; i++) { w.input('Mara', [{ s: a.lastSeq + 1 + a.inputs.length, x: 0, y: 1, w: 1 }]); w.step(); }
  assert.ok(Math.hypot(a.s.x - x0, a.s.y - y0) > .3, 'not stuck');
});
