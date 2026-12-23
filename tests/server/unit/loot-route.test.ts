import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources, spotAt } from '../../../server/src/world/gather';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { World } from '../../../server/src/world/world';

const root = path.join(__dirname, '../../..');
const terrain = loadTerrain(root);
const resources = loadResources(root, terrain.hash);
const trader = loadTownsfolk(root, terrain.hash).trader!;
const rules = adapter.load();
const SF = rules.SF;
const SIM = adapter.loadSim();

function character() {
  const validated = rules.validateCreation({ name: 'Greta', look: SF.CREATION.defaultLook('female'), str: 45, dex: 25, int: 10,
    skills: [['mining', 50], ['lumberjacking', 30], ['fishing', 20]], town: 'quay' });
  assert.ok(validated.ok);
  const c = rules.buildCharacter(validated.value);
  const ch = rules.characterFromRows({ name: c.name, str: c.str, dex: c.dex, int: c.int, skills: c.skills,
    stat_locks: c.statLocks, appearance: c.appearance }, c.items.map((it, i) => ({ ...it, id: 'item-' + i })));
  ch.equip.weapon = null;
  ch.pack.items = [SF.newItem('pickaxe', 1)];
  return ch;
}

function walkRoad(road: [number, number][], context: MV.MoveCtx) {
  const map = COL.view(terrain.world);
  map.doors.forEach((_, i) => COL.setDoor(map, i, false));
  const position: MV.MoveState = { x: road[0][0], y: road[0][1], stam: context.stamMax };
  let steps = 0, distance = 0;
  for (let i = 1; i < road.length; i++) {
    const [x, y] = road[i];
    distance += Math.hypot(x - road[i - 1][0], y - road[i - 1][1]);
    for (let legSteps = 0; Math.hypot(x - position.x, y - position.y) > .21; legSteps++) {
      assert.ok(legSteps < 4000, 'could not reach road waypoint ' + i);
      const dx = x - position.x, dy = y - position.y, length = Math.hypot(dx, dy);
      const step = MV.step(map, position, { x: dx / length, y: dy / length, want: 1 }, context, COL);
      assert.ok(step.moved > 0 && !step.stair, 'blocked or left road at waypoint ' + i);
      steps++;
    }
  }
  return { distance: Math.round(distance), seconds: Math.round(steps * MV.STEP * 10) / 10, position };
}

function join(w: World, name: string, position: { x: number; y: number }) {
  const ch = character(), context = MV.ctxFor(SF, ch);
  return w.add({ characterId: name, accountId: name, realmId: 'realm',
    info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} },
    position, stam: context.stamMax, ctx: context, ch, bound: 'quay' }).actor;
}

test('cart road travel, staged loot and a same-skill mining comparison', t => {
  const context = MV.ctxFor(SF, character());
  const outbound = walkRoad(trader.roads['mynoc>vespar'], context);
  const returnTrip = walkRoad(trader.roads['vespar>mynoc'], context);
  const w = new World(terrain, { resources, creatures: { data: loadPopulation(root, terrain), sim: SIM,
    clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  w.openRealm('realm', false);
  const traveler = join(w, 'Traveler', outbound.position);
  const ore = SF.newItem('ore', 3), basket = SF.newItem('rare_fruit_basket', 1);
  const pile = (w as any).addRemains('realm', { x: traveler.s.x, y: traveler.s.y, sect: 0, life: 3600,
    name: 'Trial supplies', pile: true, items: [ore, basket] });
  for (const item of [ore, basket]) {
    assert.equal(w.item(traveler.characterId, { op: 'take', from: pile.nid, item: item.sid }), null);
  }
  assert.equal(SF.count(traveler.ch.pack, 'ore'), 3);
  assert.equal(SF.count(traveler.ch.pack, 'rare_fruit_basket'), 1);
  assert.ok(traveler.ch.pack.items.some((it: any) => it.sid === basket.sid));
  assert.ok(!w.remains.has(pile.nid));

  // Measure the first reachable grade-one face found near the Mynoc market.
  let face: { x: number; y: number; px: number; py: number } | undefined;
  const [mx, my] = trader.markets.mynoc.map(Math.floor);
  for (let r = 1; r <= 96 && !face; r++) {
    for (let dy = -r; dy <= r && !face; dy++) {
      for (let dx = -r; dx <= r && !face; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = mx + dx, y = my + dy;
        const spot = spotAt(resources, (x, y) => COL.tileAt(terrain.world, x, y), x, y, false);
        if (!spot || spot.skill !== 'mining' || spot.tier !== 0) continue;
        const near = COL.nearestStand(terrain.world, x + .5, y + .5, 1.6);
        if (near) face = { x, y, px: near.x, py: near.y };
      }
    }
  }
  assert.ok(face, 'grade-one face near Mynoc');
  const miner = join(w, 'Miner', { x: face.px, y: face.py });
  assert.equal(w.gather(miner.characterId, { op: 'start', x: face.x, y: face.y }), null);
  let exhaustedAt: number | undefined, parcelAt: number | undefined;
  for (let k = 1; k <= 120 / MV.STEP; k++) {
    w.step();
    if (parcelAt === undefined && SF.count(miner.ch.pack, 'ore') >= 3) parcelAt = k * MV.STEP;
    if (w.nodesOf('realm')?.peek(face.x, face.y)?.n === 0) { exhaustedAt = k * MV.STEP; break; }
  }
  assert.ok(parcelAt && exhaustedAt);
  t.diagnostic(JSON.stringify({ outbound, returnTrip, face, oreAtExhaustion: SF.count(miner.ch.pack, 'ore'), exhaustedAt, parcelAt }));
});
