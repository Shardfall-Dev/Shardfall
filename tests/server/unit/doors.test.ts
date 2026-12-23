/* MP-05-01b doors online: every kit doorway of the game is in the exported world (shared/collision.js doors, in game.js DOORS
   order); whether it is open is the realm's live state on the server (World.door), told to everyone in the realm, and a closed
   door blocks walking on the server, in the client's prediction and for creatures alike. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, type Actor } from '../../../server/src/world/world';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const W = T.world;
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const fresh = (x: number, y: number) => ({ x, y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 } as MV.MoveState);
/* the two sides of a doorway, a tile out, and the way across */
const sides = (d: COL.Door) => { const [mx, my] = COL.doorMid(d); return d[2] ? { a: [mx - 1, my], b: [mx + 1, my], dir: { x: 1, y: 0 } } : { a: [mx, my - 1], b: [mx, my + 1], dir: { x: 0, y: 1 } }; };
const walk = (w: COL.World, x: number, y: number, dir: { x: number; y: number }, n = 30) => { const s = fresh(x, y); for (let i = 0; i < n; i++) MV.step(w, s, { x: dir.x, y: dir.y, want: 1 }, ctx, COL); return s; };

test('the exported world carries every kit doorway, all open, and their places are part of the world hash', () => {
  assert.ok(W.doors.length >= 100, 'doors: ' + W.doors.length);
  assert.equal(W.shut.length, W.doors.length); assert.ok(W.shut.every(v => v === 0), 'a fresh world has every door open, as the game starts');
  for (const d of W.doors) { const [mx, my] = COL.doorMid(d); assert.ok(COL.canStand(W, mx, my), `door ${d} can be walked through while open`); }
  const back = COL.decode(COL.encode(W)); assert.deepEqual(back.doors, W.doors); assert.equal(COL.hash(back), T.hash);
  const v = COL.view(W); COL.setDoor(v, 0, false); assert.equal(COL.hash(v), T.hash, 'whether a door is open is live state, not the world');
  const moved = COL.makeWorld({ W: W.W, H: W.H, tiles: W.tiles, blk: W.blk, soft: W.soft, rects: W.rects, stairs: W.stairs, doors: W.doors.map((d, i) => i ? d : [d[0] + 1, d[1], d[2], d[3] + 1, d[4], d[5] + 1, d[6]]) });
  assert.notEqual(COL.hash(moved), T.hash, 'a client whose doors stand elsewhere is refused');
  assert.throws(() => COL.makeWorld({ W: 4, H: 4, tiles: new Uint8Array(16), blk: [], soft: [], rects: [], doors: [[1, 1, 0, 2, 1, 1, 1]] }), /collider/);
});

test('a closed door blocks walking through it, on each side and in either direction; a view keeps its own doors', () => {
  const v = COL.view(W), u = COL.view(W);
  for (let i = 0; i < W.doors.length; i++) {
    const d = W.doors[i], s = sides(d); const [mx, my] = COL.doorMid(d);
    assert.ok(COL.canStand(v, s.a[0], s.a[1]) && COL.canStand(v, s.b[0], s.b[1]), `door ${i} has room on both sides`);
    const through = walk(v, s.a[0], s.a[1], s.dir); assert.ok(Math.hypot(through.x - s.a[0], through.y - s.a[1]) > 1.5, `door ${i} open: you walk through`);
    COL.setDoor(v, i, false);
    assert.equal(COL.canStand(v, mx, my), false, `door ${i} closed: its leaf blocks`);
    const a = walk(v, s.a[0], s.a[1], s.dir), b = walk(v, s.b[0], s.b[1], { x: -s.dir.x, y: -s.dir.y });
    assert.ok(s.dir.x ? a.x < mx && b.x > mx : a.y < my && b.y > my, `door ${i} closed: nobody walks through from either side`);
    assert.ok(COL.canStand(u, mx, my), 'another realm’s view is untouched'); assert.ok(COL.canStand(W, mx, my), 'the terrain itself is untouched');
    COL.setDoor(v, i, true); assert.ok(COL.canStand(v, mx, my));
  }
  assert.equal(COL.setDoor(v, W.doors.length, false), false); assert.equal(COL.setDoor(v, -1, false), false); assert.equal(COL.setDoor(v, 1.5, false), false);
});

test('the protocol accepts door { i, open } and nothing else', () => {
  const parse = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'door', p }));
  assert.ok(parse({ i: 3, open: false }).ok);
  for (const bad of [{ i: 3 }, { i: -1, open: true }, { i: 1.5, open: true }, { i: '3', open: true }, { i: 3, open: 1 }, { i: 3, open: true, x: 1 }]) assert.equal(parse(bad).ok, false, JSON.stringify(bad));
  assert.ok(P.SERVER.includes('door'));
});

function world(radius = 20) { const w = new World(T, { viewRadius: radius }); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out }; }
const info = (n: string) => ({ characterId: n, name: n, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
const add = (w: World, id: string, x: number, y: number, realmId = 'anniabreen', ghost = false) => w.add({ characterId: id, accountId: 'acc-' + id, realmId, info: info(id), position: { x, y }, stam: 50, ctx, ghost }).actor;
const D = 0, door = W.doors[D], S = sides(door), [MX, MY] = COL.doorMid(door);
const later = (w: World, s = .5) => { for (let i = 0; i < s / MV.STEP; i++) w.step(); };

test('a character beside a door closes and opens it; everyone near hears it at once, anyone farther when they come near; another realm does not', () => {
  const { w, out } = world();
  const hero = add(w, 'hero', S.a[0], S.a[1]), far = add(w, 'far', W.doors[W.doors.length - 1][0] + .5, W.doors[W.doors.length - 1][1] - 1), other = add(w, 'other', S.b[0], S.b[1], 'elsewhere');
  w.step(); out.length = 0;
  assert.equal(w.door('hero', D, false), null);
  assert.deepEqual(w.doorsShut('anniabreen'), [D]); assert.deepEqual(w.doorsShut('elsewhere'), []);
  const heard = (v: Actor) => out.filter(([x, k]) => x === v && k === 'door').map(([, , p]) => p);
  assert.deepEqual(heard(hero), [{ i: D, open: false, by: hero.nid }]); assert.deepEqual(heard(far), [], 'a character far away is not told yet');
  assert.deepEqual(heard(other), [], 'another realm’s door is another door');
  assert.equal(COL.canStand(w.worldOf('anniabreen'), MX, MY), false); assert.ok(COL.canStand(w.worldOf('elsewhere'), MX, MY));
  // the same wish again (two players pressing at once, a press repeated across lag) changes nothing and is not refused
  out.length = 0; later(w); assert.equal(w.door('hero', D, false), null); assert.deepEqual(heard(hero), []);
  // within the debounce a second use is swallowed, as the game's useDoor does
  assert.equal(w.door('hero', D, true), null); assert.deepEqual(w.doorsShut('anniabreen'), [], 'opened');
  assert.equal(w.door('hero', D, false), null); assert.deepEqual(w.doorsShut('anniabreen'), [], 'too soon: swallowed');
  later(w); assert.equal(w.door('hero', D, false), null); assert.deepEqual(w.doorsShut('anniabreen'), [D]);
  assert.equal(w.stats.doors, 3);
  /* the one far off comes near: it is told how the door stands now (once, without who used it), so its prediction blocks on it */
  w.step(); assert.deepEqual(heard(far), []); far.s.x = MX + 30; far.s.y = MY; w.step(); assert.deepEqual(heard(far), [{ i: D, open: false, late: true }]);
  w.step(); far.s.x = MX + 2; w.step(); assert.equal(heard(far).length, 1);
  /* a change on its way there is heard once too; a resync carries every door, so nothing is owed after it */
  later(w); far.s.x = MX + 300; w.step(); out.length = 0; assert.equal(w.door('hero', D, true), null); later(w); assert.equal(w.door('hero', D, false), null); assert.deepEqual(heard(far), []);
  w.reannounce('far'); far.s.x = MX + 3; w.step(); assert.deepEqual(heard(far), []);
  /* a hidden character's door says only that it moved */
  later(w); out.length = 0; hero.hidden = true; assert.equal(w.door('hero', D, true), null); assert.deepEqual(heard(far), [{ i: D, open: true }]);
});

test('the server refuses a door out of reach, a ghost, an unknown door, and closing on anyone standing in it', () => {
  const { w } = world();
  const hero = add(w, 'hero', S.a[0], S.a[1]); w.step();
  const away = add(w, 'away', S.a[0] + (S.dir.x ? -4 : 0), S.a[1] + (S.dir.y ? -4 : 0)); w.step();
  assert.equal(w.door('away', D, false), 'Walk up to the door.');
  assert.equal(w.door('hero', W.doors.length, false), 'There is no door there.');
  add(w, 'ghost', S.b[0], S.b[1], 'anniabreen', true); assert.equal(w.door('ghost', D, false), 'You cannot do that as a ghost.');
  const inway = add(w, 'inway', MX, MY); w.step(); assert.equal(inway.s.x, MX);
  assert.equal(w.door('hero', D, false), 'Something is standing in the doorway.'); assert.deepEqual(w.doorsShut('anniabreen'), []);
  assert.equal(w.stats.doorsRefused, 1);
  w.remove('inway'); assert.equal(w.door('hero', D, false), null, 'the doorway is clear now'); assert.equal(hero.s.x, S.a[0]);
  // opening is never refused for someone standing beside it
  later(w); assert.equal(w.door('hero', D, true), null);
});

test('on the server a closed door stops a walking character; open, it walks through', () => {
  const { w } = world();
  const hero = add(w, 'hero', S.a[0], S.a[1]); w.step();
  assert.equal(w.door('hero', D, false), null);
  for (let n = 0; n < 30; n++) { w.input('hero', [{ s: n, x: S.dir.x, y: S.dir.y, w: 1 }]); w.step(); }
  assert.ok(S.dir.x ? hero.s.x < MX : hero.s.y < MY, 'stopped at the door');
  later(w); assert.equal(w.door('hero', D, true), null);
  for (let n = 30; n < 60; n++) { w.input('hero', [{ s: n, x: S.dir.x, y: S.dir.y, w: 1 }]); w.step(); }
  assert.ok(S.dir.x ? hero.s.x > MX + .5 : hero.s.y > MY + .5, 'through the open door');
});

test('creatures stand on the realm’s doors too: a closed door is no footing for them, in that realm only', () => {
  const SIM = adapter.loadSim(), DATA = loadPopulation(ROOT, T);
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 } });
  add(w, 'hero', S.a[0], S.a[1]); add(w, 'there', S.a[0], S.a[1], 'elsewhere'); w.step();
  const here = w.populations.get('anniabreen')!, there = w.populations.get('elsewhere')!;
  const open = here.stand(MX, MY); assert.equal(there.stand(MX, MY), open);
  assert.equal(w.door('hero', D, false), null);
  assert.equal(here.stand(MX, MY), false, 'a closed door blocks a creature'); assert.equal(there.stand(MX, MY), open, 'the other realm’s door is still open');
});
