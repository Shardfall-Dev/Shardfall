/* 2026-12-18 (owner: "pets still stuck", a red deer frozen against the sea shore on the Abeerdoom east road): fleeing creatures online
   never pin themselves against water, a cliff or a wall. creatures.ts 'flee' turns along what is ahead (shared/movement.js fleeWay)
   and gives up a flight that gets nowhere (fleeStuck: under FLEE.gain m in FLEE.window s), walking home by route instead; the game
   (src/game.js aiMon 'flee') uses the same rules (tests/world-smoke/riverflee.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
const world = () => { const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 1999 } }); w.setSink(() => {}); return w; };
const join = (w: World, name: string, x: number, y: number) => { const ch = person(); return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor; };
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);

/* the longest a creature stays in 'flee' without moving FLEE.gain m in half a second steps, over n seconds */
function pinned(w: World, c: Creature, secs: number) {
  const per = Math.round(.5 / MV.STEP); let still = 0, worst = 0, x = c.s.x, y = c.s.y, i = 0, fled = false;
  for (; i < secs / MV.STEP; i++) { w.step(); if (c.state === 'flee') fled = true;
    if (i % per === per - 1) { const mv = Math.hypot(c.s.x - x, c.s.y - y); x = c.s.x; y = c.s.y; if (c.state === 'flee' && mv < .3) { still += .5; worst = Math.max(worst, still); } else still = 0; } }
  return { worst, fled };
}

test('the pure rule: a flight that gets nowhere in FLEE.window s is given up; one that runs is not', () => {
  const o: { fleeProg?: { t: number; x: number; y: number } | null } = {};
  assert.equal(MV.fleeStuck(o, 0, 0, 0), false, 'the first look only starts the clock');
  assert.equal(MV.fleeStuck(o, .2, 0, 1), false, 'not judged before the window ends');
  assert.equal(MV.fleeStuck(o, .1, .1, MV.FLEE.window), true, 'shuffling on the spot for a window: stuck');
  assert.equal(MV.fleeStuck(o, 3, 0, MV.FLEE.window * 2), false, 'metres in a window: running');
  assert.equal(MV.fleeStuck(o, 3, 0, MV.FLEE.window * 6), false, 'a flight long after the last one starts afresh');
});

test('Abeerdoom east shore: a red deer startled toward the sea runs along the beach instead of freezing (owner, 2026-12-18)', () => {
  const w = world();
  const dx = 706.73, dy = 833.73; assert.ok(stand(dx, dy), 'the deer stands on the beach where the owner saw it');
  let px = 0, py = 0; for (const [ox, oy] of [[-4, -2], [-4, 0], [-3, -3], [-4, 2]]) if (!px && stand(dx + ox, dy + oy)) { px = dx + ox; py = dy + oy; }
  assert.ok(px, 'room inland for a character');
  const a = join(w, 'Walker', px, py), p = w.populations.get('realm')!; p.clear();
  const c = p.spawnAt(keyOf('deer'), dx, dy)!; assert.ok(c);
  const r = pinned(w, c, 12);
  assert.ok(r.fled, 'it bolted'); assert.ok(r.worst <= 2, 'never pinned against the water more than 2 s: ' + r.worst + ' s');
  assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) > 5 || c.state !== 'flee', 'it got away or settled');
  assert.equal(w.stats.errors, 0);
});

test('shores, cliffs and walls across the map: a startled deer is never pinned (sampled edges)', () => {
  const W = T.world; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spots: number[][] = [];
  for (let n = 0; spots.length < 40 && n < 200000; n++) {
    const x = 10 + Math.floor(rnd() * (W.W - 20)), y = 10 + Math.floor(rnd() * (W.H - 20)); if (!stand(x + .5, y + .5)) continue;
    for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { if (COL.canStand(W, x + ax + .5, y + ay + .5)) continue;
      let ok = true; for (let k = 1; k <= 6 && ok; k++) ok = stand(x - ax * k + .5, y - ay * k + .5);
      if (ok) { spots.push([x, y, ax, ay]); break; } }
  }
  assert.ok(spots.length >= 30, 'enough edges: ' + spots.length);
  const bad: any[] = []; let runs = 0;
  for (const [x, y, ax, ay] of spots) {
    const w = world();
    join(w, 'Walker', x + .5 - ax * 4, y + .5 - ay * 4); const p = w.populations.get('realm')!; p.clear();
    const c = p.spawnAt(keyOf('deer'), x + .5, y + .5); if (!c) continue; runs++;
    const r = pinned(w, c, 10); if (r.worst > 2) bad.push({ at: [x, y, ax, ay], worst: r.worst, end: [+c.s.x.toFixed(2), +c.s.y.toFixed(2)] });
    assert.equal(w.stats.errors, 0);
  }
  assert.ok(runs >= 30, 'runs ' + runs);
  assert.equal(bad.length, 0, 'pinned more than 2 s: ' + JSON.stringify(bad.slice(0, 6)));
});
