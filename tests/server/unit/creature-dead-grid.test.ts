/* 24 h staging soak (run 50067276536): from ~4.5 h of uptime the tick slowed for good (p99 12 → 45 ms, avg 6 → 9 ms). Population.step
   gathers the creatures near characters before any of them steps; one killed earlier in that same tick (bitten by another creature
   in its turn, World.creatureBites) was still stepped, and its move put it back on the world's grid after remove() had taken it off.
   It stayed there for good: an undead body that every later tick stepped, separated, showed to everyone near and counted as active,
   one more every few minutes, until the creatures' step cost had doubled. This file holds the invariant: no dead creature is ever on
   the grid or stepped, both for a kill staged in the middle of a step and over a long run of the ordinary world. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature, type Population } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let ms = CLOCK_EPOCH_MS + 3 * 300_000;   // game noon
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => ms), seed: 3 }, combat: { SF, seed: 4 } });
  w.setSink(() => {}); w.onError = () => {}; w.openRealm('realm');
  return { w, p: w.population('realm')! };
}
const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
const b = R.buildCharacter(v.value);
const ch = () => R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
/* a character standing at (x, y): the creatures around it are the ones that step */
function stand(w: World, id: string, x: number, y: number) {
  if (!COL.canStand(T.world, x, y)) { const n = COL.nearestStand(T.world, x, y, 12); if (n) { x = n.x; y = n.y; } }
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any,
    position: { x, y }, stam: 50, ctx: MV.ctxFor(SF, ch()), ch: ch() } as any).actor;
}
const kill = (p: Population, c: Creature) => p.hurt(c, 1e9, { nid: 999999, s: { x: c.s.x, y: c.s.y, sect: 0 }, speed: 0, ghost: false } as any);
const deadOnGrid = (w: World) => { let n = 0; for (const g of (w as any).grid.values()) for (const o of g) if (o.kind === 'creature' && o.dead) n++; return n; };

test('a creature killed earlier in the same step is neither stepped nor put back on the grid', () => {
  const { w, p } = world();
  const sp = DATA.spawners.find((s: any) => s.type === 'rat' && s.x && s.y)!; stand(w, 'watcher', sp.x + 3, sp.y);
  for (let i = 0; i < 40; i++) { ms += 50; w.step(); }
  /* in the first creature's turn, kill the last one gathered for this tick and move it a cell away (as a step would) */
  const P = p as any, act0 = P.act; let victim: Creature | null = null, tick = 0;
  P.act = function (c: Creature, period: string) {
    if (!victim) { const near = [...p.creatures].filter(o => o !== c && !o.pet && o.liveTick === P.ticks - 1);   // stepped last tick, not yet this one
      victim = near[near.length - 1] || null; if (victim) { tick = P.ticks; assert.ok(kill(p, victim)); victim.s.x += 9; } }
    return act0.call(this, c, period);
  };
  for (let i = 0; i < 3; i++) { ms += 50; w.step(); }
  P.act = act0;
  assert.ok(victim, 'a creature to kill was found');
  const V = victim as unknown as Creature;
  assert.equal(V.dead, true); assert.equal(p.creatures.has(V), false);
  assert.ok(V.liveTick < tick, 'the dead creature was not stepped after it died');
  assert.equal(deadOnGrid(w), 0, 'no dead creature on the grid');
});

test('a long run of the ordinary world (creatures biting creatures, camp fights) leaves no dead creature on the grid', () => {
  const { w, p } = world();
  /* characters beside the spawners where the creatures fight among themselves, so those creatures step */
  const sps = DATA.spawners.filter((s: any) => s.x && s.y && ['skeleton', 'rat', 'boar', 'wolf', 'spider', 'deer'].includes(s.type));
  for (let i = 0; i < 40 && i < sps.length; i++) stand(w, 'c' + i, sps[(i * 7) % sps.length].x + 4, sps[(i * 7) % sps.length].y);
  const killed0 = p.stats.killed;
  for (let i = 0; i < Math.round(600 / MV.STEP); i++) { ms += 50; w.step(); }   // ten minutes of world
  assert.ok(p.stats.killed > killed0, 'creatures died in the run (' + (p.stats.killed - killed0) + ')');
  assert.equal(deadOnGrid(w), 0, 'no dead creature on the grid');
  let n = 0; for (const g of (w as any).grid.values()) for (const o of g) if (o.kind === 'creature' && !o.pet && !p.creatures.has(o)) n++;
  assert.equal(n, 0, 'every creature on the grid is one the population holds');
});
