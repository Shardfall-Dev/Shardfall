/* Busy ground regrows faster (server/src/world/regrowth.ts, docs/server/GATHERING.md "Busy ground"): a lone gatherer's nodes refill
   in their region's time, a crowd's sooner (never more than CROWD.max times, never under CROWD.minRefill), each gatherer counts once
   and only while working; and an hour of a crowd (tools/economy/gather_crowd.ts) stays gatherable without anyone yielding more than
   one gatherer alone. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources, spotAt, Nodes, EXHAUSTED } from '../../../server/src/world/gather';
import { CROWD, Crowd } from '../../../server/src/world/regrowth';
import { World, type Actor } from '../../../server/src/world/world';
import { report, play } from '../../../tools/economy/gather_crowd';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
const QUAY_ROCK = [74, 281];
const rock = () => spotAt(RES, tileAt, QUAY_ROCK[0], QUAY_ROCK[1], false)!;

test('one gatherer alone: the region’s refill time, whatever it does', () => {
  const c = new Crowd(RES, SF), s = rock();
  for (let t = 0; t < 600; t += 2) c.worked('lone', s, t);
  assert.equal(c.headsNear(s, 600), 1); assert.equal(c.speedAt(s, 600), 1);
  assert.equal(c.refill(s, SF.REGIONS[0].refill, 600), SF.REGIONS[0].refill);
  assert.ok(c.supplyNear(s) > 0, 'the Quay faces give something by themselves');
});

test('a crowd hastens the refill, within CROWD.max and CROWD.minRefill; each head counts once, only while working', () => {
  const c = new Crowd(RES, SF), s = rock(), base = SF.REGIONS[0].refill;
  for (let i = 0; i < 12; i++) c.worked('m' + i, s, 0);
  assert.equal(c.headsNear(s, 0), 12);
  const v = c.speedAt(s, 0); assert.ok(v > 1 && v <= CROWD.max, 'hastened: ' + v);
  assert.ok(Math.abs(c.refill(s, base, 0) - Math.max(CROWD.minRefill, base / v)) < 1e-9);
  for (let i = 12; i < 400; i++) c.worked('m' + i, s, 0);
  assert.equal(c.speedAt(s, 0), CROWD.max, 'never more than CROWD.max');
  assert.ok(c.refill(s, base, 0) >= CROWD.minRefill, 'never under CROWD.minRefill');
  /* the same character working a node far away counts there, not here */
  const far = { skill: 'mining', tier: 0, x: s.x + CROWD.cell * 5, y: s.y };
  for (let i = 0; i < 400; i++) c.worked('m' + i, far, 10);
  assert.equal(c.headsNear(s, 10), 0, 'a character counts in one place at a time');
  assert.equal(c.headsNear(far, 10), 400);
  /* a crowd that went home stops counting after CROWD.headS */
  assert.equal(c.headsNear(far, 10 + CROWD.headS + 1), 0); c.prune(10 + CROWD.headS + 1); assert.equal(c.size, 0);
  /* other kinds and grades are their own ground */
  for (let i = 0; i < 50; i++) c.worked('l' + i, { skill: 'lumberjacking', tier: 0, x: s.x, y: s.y }, 500);
  assert.equal(c.headsNear(s, 500), 0, 'woodcutters do not hasten the rock');
  assert.equal(c.refill({ skill: 'fishing', tier: 0, x: s.x, y: s.y }, 0, 500), 0, 'fishing has no node');
});

function world() {
  const DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), ECO = loadEconomy(ROOT, T.hash);
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  w.setSink(() => {}); return w;
}
let n = 0;
function miner() {
  const v = R.validateCreation({ name: 'Greta', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['mining', 50], ['lumberjacking', 30], ['fishing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (!SF.findTool(ch.pack, 'pickaxe')) ch.pack.items.push(SF.newItem('pickaxe', 1));
  return ch;
}
function join(w: World, name: string, x: number, y: number): Actor {
  const ch = miner();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  return null;
}

test('online: a face emptied by one miner refills in its region’s time; on busy ground, sooner; standing at a spent face counts', () => {
  const s = rock(), at = beside(s.x, s.y)!, base = SF.REGIONS[0].refill;
  /* alone */
  let w = world(); join(w, 'Solo', at.x, at.y);
  let st = w.nodesOf('realm')!.stock(s, w.now, () => .5); st.n = 1;
  assert.equal(w.gather('Solo', { op: 'start', x: s.x, y: s.y }), null);
  for (let i = 0; i < 200 && st.n > 0; i++) w.step();
  if (st.n > 0) { st.n = 1; for (let i = 0; i < 400 && st.n > 0; i++) w.step(); }
  assert.equal(st.n, 0); assert.ok(Math.abs(st.t - w.now - base) < 3, 'alone: the region’s refill');
  /* a crowd at the same face: they all asked to work it (one found it spent: still working this ground) */
  w = world(); const crowd = Array.from({ length: 16 }, (_, i) => join(w, 'C' + i, at.x, at.y));
  st = w.nodesOf('realm')!.stock(s, w.now, () => .5); st.n = 0; st.t = w.now + 999;
  for (const a of crowd) assert.equal(w.gather(a.characterId, { op: 'start', x: s.x, y: s.y }), EXHAUSTED);
  assert.equal(w.nodesOf('realm')!.crowd.headsNear(s, w.now), 16, 'a crowd at a spent face still counts');
  st.n = 1; st.t = 0;
  assert.equal(w.gather('C0', { op: 'start', x: s.x, y: s.y }), null);
  for (let i = 0; i < 600 && st.n > 0; i++) { w.step(); if (st.n > 0 && !crowd[0].task) w.gather('C0', { op: 'start', x: s.x, y: s.y }); }
  assert.equal(st.n, 0, 'the last stroke was taken');
  const left = st.t - w.now; assert.ok(left < base * .9 && left >= CROWD.minRefill - 1, 'busy ground: sooner (' + left.toFixed(1) + ' s of ' + base + ')');
  assert.ok(w.nodesOf('realm') instanceof Nodes);
});

test('an hour of a crowd (tools/economy/gather_crowd.ts, short): every ground stays gatherable, nobody beats a lone gatherer', () => {
  const r = report({ heads: 90, minutes: 20, seed: 3 });
  assert.deepEqual(r.fails, []);
  const before = play({ heads: 90, minutes: 20, seed: 3, before: true }).perHead[0], after = play({ heads: 90, minutes: 20, seed: 3 }).perHead[0];
  const sum = (q: number[]) => q.reduce((a, b) => a + b, 0);
  /* one seed's dice move this between about 1.17 and 1.41 (seeds 3 to 5, 2026-12-23; 1.21 to 1.25 before the starter ring's trees changed
     the shared stream), so the bar sits under the spread: the speed-up must show, not a lucky seed */
  assert.ok(sum(after) > sum(before) * 1.1, `the Quay faces yield more a head with busy ground (${sum(before).toFixed(1)} → ${sum(after).toFixed(1)})`);
});
