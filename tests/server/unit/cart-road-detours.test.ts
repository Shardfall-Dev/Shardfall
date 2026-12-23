import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, housingReasonAt } from '../../../server/src/world/housing';
import { roadDistance, surveyDetours } from '../../../tools/qa/cart_road_detours';

test('distance to the cart road uses its line segments and endpoints', () => {
  assert.equal(roadDistance([5, 6], [[0, 0], [10, 0], [10, 10]]), 5);
  assert.equal(roadDistance([-3, -4], [[0, 0], [10, 0]]), 5);
});

test('both surveyed detours reach a clear pickup footprint and rejoin the road', () => {
  const root = path.join(__dirname, '../../..');
  const terrain = loadTerrain(root);
  const mask = loadHousingMask(root, terrain.hash);
  terrain.world.doors.forEach((_, i) => COL.setDoor(terrain.world, i, false));
  const result = surveyDetours(root);
  assert.equal(result.world, terrain.hash);
  assert.equal(result.results.length, 2);
  const sites = new Set<string>();
  for (const leg of result.results) {
    assert.ok(leg.route && leg.site, leg.name + ' must have a walkable side route');
    assert.deepEqual(leg.route[0], leg.entry);
    assert.deepEqual(leg.route.at(-1), leg.exit);
    const siteKey = leg.site.join(',');
    assert.equal(leg.route.filter(p => p.join(',') === siteKey).length, 1);
    assert.ok(leg.routeM > leg.directM && leg.roadOffsetM >= 20);
    const [sx, sy] = leg.site;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        assert.equal(housingReasonAt(mask, Math.floor(sx + dx), Math.floor(sy + dy)), 'ok');
      }
    }
    const position = { x: leg.entry[0], y: leg.entry[1] };
    for (const [x, y] of leg.route.slice(1)) {
      const dx = (x - position.x) / 8, dy = (y - position.y) / 8;
      for (let j = 0; j < 8; j++) COL.moveBy(terrain.world, position, dx, dy);
      assert.ok(Math.hypot(position.x - x, position.y - y) < 1e-8, 'movement reached the next tile center');
      assert.equal(COL.stairAt(terrain.world, position.x, position.y), null);
    }
    sites.add(leg.site.join(','));
  }
  assert.equal(sites.size, 2);
});
