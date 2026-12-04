/* MP-05-01 travel online: the game's stairs (dungeon stairs to the LEVELS pockets, house stairs to the upper floors of
   src/storeys.js) are part of the exported world and are taken inside shared/movement.js step, on the server and in the
   client's prediction alike. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const W = T.world;
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
const fresh = (x: number, y: number) => ({ x, y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 } as MV.MoveState);
/* a standable spot just off a stair tile, and a direction that walks straight onto it (tried by walking it). A stairway two tiles
   wide is two links to one landing, so either of its tiles counts */
function approach(st: COL.Stair) {
  for (const k of [1.1, 1.6, 2.2]) for (const [dx, dy] of DIRS) {
    const x = st[0] + .5 + dx * k, y = st[1] + .5 + dy * k; if (!COL.canStand(W, x, y) || COL.stairAt(W, x, y)) continue;
    const s = fresh(x, y); let r = null; for (let i = 0; i < 40 && !r; i++) r = MV.step(W, s, { x: -dx, y: -dy, want: 1 }, ctx, COL).stair;
    if (r && r[2] === st[2] && r[3] === st[3]) return { x, y, d: { x: -dx, y: -dy } };
  }
  return null;
}
/* the stair you arrive beside when you take st: the one whose own destination lies on st's tile side (its pair) */
const pairOf = (st: COL.Stair) => W.stairs.find(o => o !== st && Math.hypot(o[0] + .5 - st[2], o[1] + .5 - st[3]) < 2.5) || null;

test('the exported world carries the game’s stairs: dungeon and house stairs, every end standable, none landing on a stair', () => {
  const dungeon = W.stairs.filter(s => !s[4]), house = W.stairs.filter(s => s[4]);
  assert.ok(dungeon.length >= 30, 'dungeon stairs: ' + dungeon.length); assert.ok(house.length >= 6, 'house stairs: ' + house.length);
  for (const s of W.stairs) {
    assert.ok(COL.canStand(W, s[0] + .5, s[1] + .5), `stair ${s} can be stood on`);
    assert.ok(COL.canStand(W, s[2], s[3]), `stair ${s} lands on standable ground`);
    assert.equal(COL.stairAt(W, s[2], s[3]), null, `stair ${s} does not land on another stair`);
    assert.ok(approach(s), `stair ${s} can be walked onto`);
    assert.ok(pairOf(s), `stair ${s} has a way back`);
  }
  // the house stairs lead into the storey sea (src/storeys.js STOREY_SEA, x 2100-2600, y 12-120) and back out of it
  for (const s of house) { const up = s[2] >= 2100 && s[3] <= 120, from = s[0] >= 2100 && s[1] <= 120; assert.ok(up !== from, `house stair ${s} links a town and an upper floor`); }
});

test('the stairs are part of the world hash and survive encode / decode', () => {
  const back = COL.decode(COL.encode(W)); assert.deepEqual(back.stairs, W.stairs); assert.equal(COL.hash(back), T.hash);
  const moved = COL.makeWorld({ W: W.W, H: W.H, tiles: W.tiles, blk: W.blk, soft: W.soft, rects: W.rects, stairs: W.stairs.map((s, i) => i ? s : [s[0], s[1], s[2] + 1, s[3], s[4]]) });
  assert.notEqual(COL.hash(moved), T.hash, 'a client whose stair leads elsewhere is refused (owEnter compares the hash)');
  assert.throws(() => COL.makeWorld({ W: 4, H: 4, tiles: new Uint8Array(16), blk: [], soft: [], rects: [], stairs: [[1.5, 1, 2, 2, 0]] }), /whole tile/);
});

test('walking onto a stair takes you to its other end; you do not bounce; after the rest you can walk back', () => {
  let tried = 0;
  for (const st of W.stairs) {
    const a = approach(st)!, s = fresh(a.x, a.y); let took: COL.Stair | null = null;
    for (let i = 0; i < 40 && !took; i++) took = MV.step(W, s, { x: a.d.x, y: a.d.y, want: 1 }, ctx, COL).stair;
    assert.ok(took && took[2] === st[2] && took[3] === st[3], `walked onto ${st}`); assert.equal(s.x, st[2]); assert.equal(s.y, st[3]);
    assert.ok(COL.canStand(W, s.x, s.y));
    assert.equal(s.sc, s.t! + MV.STAIR_CD[st[4] ? 1 : 0]);
    // standing still on the landing takes nothing
    for (let i = 0; i < 60; i++) assert.equal(MV.step(W, s, { x: 0, y: 0, want: 0 }, ctx, COL).stair, null);
    // the way back: set down on the pair's tile within the rest, nothing happens; once the rest is over it takes you back
    const back = pairOf(st)!; const b = fresh(back[0] + .5, back[1] + .5); b.t = 10; b.sc = 10.5;
    assert.equal(MV.step(W, b, { x: 0, y: 0, want: 0 }, ctx, COL).stair, null, 'resting');
    let r: COL.Stair | null = null; for (let i = 0; i < 20 && !r; i++) r = MV.step(W, b, { x: 0, y: 0, want: 0 }, ctx, COL).stair;
    assert.deepEqual(r, back); tried++;
  }
  assert.equal(tried, W.stairs.length);
});

test('prediction and server agree: replaying the same intents from the same state takes the same stair on the same step', () => {
  const st = W.stairs.find(s => !s[4])!; const a = approach(st)!;
  const run = () => { const s = fresh(a.x, a.y); const log: string[] = []; for (let i = 0; i < 80; i++) { const r = MV.step(W, s, { x: a.d.x, y: a.d.y, want: 1, sprint: i % 3 === 0 }, ctx, COL); log.push(`${s.x},${s.y},${s.sc},${r.stair ? 1 : 0}`); } return log; };
  assert.deepEqual(run(), run());
});

function world(radius = 20) { const w = new World(T, { viewRadius: radius }); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out }; }
const info = (n: string) => ({ characterId: n, name: n, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
const add = (w: World, id: string, x: number, y: number) => w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info: info(id), position: { x, y }, stam: 50, ctx }).actor;

test('the world moves a character down a dungeon stair: watchers above lose it, watchers below see it arrive, its weapon is lowered', () => {
  const { w, out } = world(); const st = W.stairs.find(s => !s[4] && Math.hypot(s[2] - s[0], s[3] - s[1]) > 100)!; const a = approach(st)!;
  const hero = add(w, 'hero', a.x, a.y), above = add(w, 'above', a.x + (a.d.x ? 0 : 1.5), a.y + (a.d.y ? 0 : 1.5)), below = add(w, 'below', st[2] + 2, st[3]);
  w.step(); hero.armed = 12345;
  const sees = (v: Actor, o: Actor, t: string) => out.some(([x, k, q]) => x === v && k === t && q.nid === o.nid);
  assert.ok(sees(above, hero, 'actor.enter')); assert.ok(!sees(below, hero, 'actor.enter'));
  out.length = 0; let n = 0;
  while (hero.s.x !== st[2] && n < 40) { w.input('hero', [{ s: n, x: a.d.x, y: a.d.y, w: 1 }]); w.step(); n++; }
  assert.equal(hero.s.x, st[2]); assert.equal(hero.s.y, st[3]); assert.equal(w.stats.stairs, 1);
  assert.equal(hero.armed, 0, 'nobody fights across a stair'); assert.equal(hero.speed, 0, 'a stair is not a sprint');
  assert.ok(hero.dirty, 'the new place is saved with the next positions write');
  w.step(); w.step();
  assert.ok(sees(above, hero, 'actor.leave'), 'the watcher above lost it'); assert.ok(sees(below, hero, 'actor.enter'), 'the watcher below saw it arrive');
  assert.ok(sees(hero, below, 'actor.enter')); assert.ok(sees(hero, above, 'actor.leave'));
  const st2 = out.filter(([x, k]) => x === hero && k === 'state').pop()![2];
  assert.equal(st2.you.x, st[2]); assert.ok(st2.you.sc > 0, 'the rest is sent so the client predicts it too');
  // nothing the client sends can move it anywhere else: a later intent walks from the landing
  for (let i = 0; i < 20; i++) w.step(); assert.equal(w.stats.stairs, 1, 'standing on the landing takes no stair');
});

test('a character standing on a stair when it enters the world is taken by it at once (the stair is the place, not the step)', () => {
  const { w } = world(); const st = W.stairs[0]; const hero = add(w, 'h', st[0] + .5, st[1] + .5);
  w.step(); assert.equal(hero.s.x, st[2]); assert.equal(hero.s.y, st[3]);
});
