/* Tick cost at 200 players (2026-12-18): idle creatures in sight walk every other tick (IDLE_EVERY), twice as far, and look round on
   their own beat as before; every creature shares one object shape. Nothing a player sees changes: the pace, the path and when a
   creature notices someone stay the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, IDLE_EVERY, type Creature } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
const info = (name: string) => ({ characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
function world(hour = 12) { const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 1999 } }); w.setSink(() => {}); return w; }
const join = (w: World, name: string, x: number, y: number): Actor => w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: info(name), position: { x, y }, stam: ctx.stamMax, ctx }).actor;
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => { const s = DATA.spawners.find(o => o.type === type); assert.ok(s, 'a ' + type + ' spawner exists'); return s!.key; };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
/* a quiet patch: nobody else, and no spawner refilling around it */
function quiet(w: World) { const p = pop(w); p.clear(); for (const s of p.spawners) s.next = Infinity; return p; }

test('every creature has one object shape: the fields set later on some are there from birth', () => {
  const w = world(); const a = join(w, 'Walker', 330, 300); const p = pop(w);
  for (let i = 0; i < 1200; i++) { if (i % 2 === 0) w.input('Walker', [{ s: i, x: Math.cos(i / 300), y: Math.sin(i / 300), w: 1 }]); w.step(); }
  assert.ok(a.s.x !== 330 || a.s.y !== 300);
  const shapes = new Set([...p.creatures].map(c => Object.keys(c).join(','))); assert.equal(shapes.size, 1, 'shapes: ' + shapes.size);
  const keys = Object.keys([...p.creatures][0]);
  for (const k of ['retNav', 'chaseNav', 'petNav', 'crowd', 'movedAt', 'pet', 'summon', 'practice', 'lured', 'held', 'ghStruck', 'pacified', 'provoked', 'mg', 'wfx', 'ccr', 'pcd', 'led', 'passing', 'gm', 'bag', 'lure'])
    assert.ok(keys.includes(k), k + ' is set at birth');
});

test('an idle creature in sight walks every other tick, twice as far: the same pace, and no move is sent on the ticks between', () => {
  assert.equal(IDLE_EVERY, 2, 'the client draws 120 ms behind: never more than every other tick');
  const w = world(12); const o = openPatch(14); join(w, 'Watcher', o.x + 18, o.y); const p = quiet(w);
  const sheep = p.spawnAt(keyOf('sheep'), o.x, o.y)!; assert.ok(sheep);
  const pace = sheep.d.speed * .35 * MV.MOVE_SCALE;   // its roaming pace (Population.idle, 'active')
  let moves = 0, both = 0, last = false, walked = 0;
  for (let i = 0; i < 400; i++) {
    const x0 = sheep.s.x, y0 = sheep.s.y; w.step();
    assert.equal(sheep.state, 'idle', sheep.why);
    const moved = sheep.s.x !== x0 || sheep.s.y !== y0, d = Math.hypot(sheep.s.x - x0, sheep.s.y - y0);
    if (moved) { moves++; walked += d; if (last) both++; assert.ok(d <= pace * MV.STEP * IDLE_EVERY + .2, 'one step covers two ticks at its pace: ' + d.toFixed(3)); }   // +.2: the push apart
    last = moved;
  }
  assert.ok(moves > 40, 'it roamed: ' + moves + ' steps');
  assert.equal(both, 0, 'never two ticks running');
  assert.ok(walked / (400 * MV.STEP) <= pace * 1.05, 'never faster than its roaming pace: ' + (walked / 20).toFixed(2) + ' m/s');
  assert.ok(p.stats.lazy > 0);
});

test('between its steps an idle creature sends nothing (changed is false); it still looks round every ~0.45 s', () => {
  const w = world(12); const o = openPatch(14); join(w, 'Watcher', o.x + 18, o.y); const p = quiet(w);
  const sheep = p.spawnAt(keyOf('sheep'), o.x, o.y)!;
  const t0 = p.stats.thinks; let off = 0;
  for (let i = 0; i < 180; i++) { const x0 = sheep.s.x, y0 = sheep.s.y; w.step(); if (sheep.s.x === x0 && sheep.s.y === y0 && (p as any).ticks % 2 !== sheep.nid % 2) { off++; assert.equal(sheep.changed, false); } }
  assert.ok(off > 50, 'ticks between its steps: ' + off);
  const every = Math.round((9 * MV.STEP + (sheep.nid % 10) * .01) / MV.STEP + .4999);   // its beat: 0.45 s and its own offset, as before
  /* up to one look more: the first comes early, at a tick of the creature's own number (nextLook), so which number the world hands out
     (it moves with every new spawner) must not decide the test */
  const n = p.stats.thinks - t0 - 180 / every;
  assert.ok(n >= -1 && n < 2, `a look every ${every} ticks: ${p.stats.thinks - t0} in 180`);
});

test('an idle creature notices a character as soon as before: at its next look, on either tick, then steps every tick', () => {
  for (const shift of [0, 1]) {   // both parities: the look that sees the character falls on a tick it walks and on one it waits
    const w = world(12); const o = openPatch(14); const a = join(w, 'Bait', o.x + 20, o.y); const p = quiet(w);
    for (let k = 0; k < shift; k++) w.step();
    const boar = p.spawnAt(keyOf('boar'), o.x, o.y)!; assert.ok(boar);
    for (let i = 0; i < 40; i++) w.step();
    assert.equal(boar.state, 'idle');
    a.s.x = boar.s.x + 2.5; a.s.y = boar.s.y; (w as any).place(a);
    const due = boar.thinkAt; let n = 0;
    while (boar.state === 'idle' && n < 40) { w.step(); n++; }
    assert.equal(boar.state, 'stalk', 'the boar defends its ground: ' + boar.why);
    assert.ok(p.now >= due - 1e-9 && p.now - due < MV.STEP + 1e-9, `it saw the character at its first look (${(p.now - due).toFixed(3)} s late)`);
    let run = 0; for (let i = 0; i < 6 && boar.state === 'stalk'; i++) { const x0 = boar.s.x, y0 = boar.s.y; w.step(); if (boar.s.x !== x0 || boar.s.y !== y0) run++; }
    assert.ok(run >= 4 || boar.state !== 'stalk', 'on the hunt it steps every tick: ' + run);
  }
});

test('creatures that come into sight together do not go on looking round on one tick; no look comes later than before (tick cost, 2026-12-23)', () => {
  const w = world(12); const o = openPatch(14); join(w, 'Far', 330, 300); const p = quiet(w); const list = Array.from({ length: 45 }, (_, i) => p.spawnAt(keyOf('sheep'), o.x + (i % 7) - 3, o.y + Math.floor(i / 7) - 3)!).filter(Boolean); assert.ok(list.length > 30);
  for (let i = 0; i < 60; i++) w.step();   // nobody near: none of them looks
  const looks: number[] = [], last = new Map<number, number>(); const think = (p as any).think; let gap = 0, n = 0;
  (p as any).think = function (c: Creature, ...a: any[]) { n++; if (last.has(c.nid)) gap = Math.max(gap, w.tick - last.get(c.nid)!); last.set(c.nid, w.tick); return think.call(this, c, ...a); };
  join(w, 'Watcher', o.x, o.y + 9); for (let i = 0; i < 100; i++) { n = 0; w.step(); looks.push(n); }
  assert.equal(last.size, list.length, 'everyone looked'); assert.ok(gap <= 11, 'at most 0.55 s between two looks: ' + gap);
  assert.ok(Math.max(...looks.slice(50)) <= list.length * .4, 'spread over the ticks: ' + looks.slice(50).join(' '));
});
