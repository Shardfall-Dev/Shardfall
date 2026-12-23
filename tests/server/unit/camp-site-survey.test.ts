import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import H = require('../../../shared/housing');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask } from '../../../server/src/world/housing';
import { campSiteFault, surveyCampSites } from '../../../tools/qa/camp_site_survey';

test('camp footprints reject excluded corners, collisions, and invalid bounds', () => {
  const tiles = new Uint8Array(64).fill(1);
  const blk = new Uint8Array(64);
  const world = COL.makeWorld({ W: 8, H: 8, tiles, blk, soft: new Float32Array(64), rects: [] });
  const mask = { W: 8, H: 8, mask: new Uint8Array(64), count: {}, spots: 0 };
  const site = { x: 2, y: 2, width: 3, height: 3 };
  assert.equal(campSiteFault(world, mask, site), null);
  for (const reason of ['road', 'town', 'pocket', 'starter'] as const) {
    mask.mask[4 * 8 + 4] = H.R[reason];
    assert.equal(campSiteFault(world, mask, site), reason);
  }
  mask.mask[4 * 8 + 4] = H.R.ok;
  world.tiles[4 * 8 + 4] = 2;
  world.blk[2] = 1;
  assert.equal(campSiteFault(world, mask, site), 'collision');
  assert.equal(campSiteFault(world, mask, { ...site, x: 6 }), 'bounds');
  assert.equal(campSiteFault(world, mask, { ...site, x: -.5 }), 'invalid');
});

test('the exported world survey is deterministic and accounts for every sampled footprint', () => {
  const root = path.join(__dirname, '../../..');
  const terrain = loadTerrain(root);
  const mask = loadHousingMask(root, terrain.hash);
  const result = surveyCampSites(root);
  assert.deepEqual(surveyCampSites(root), result);
  assert.equal(result.world, terrain.hash);
  assert.ok(result.camps.some(camp => camp.id === 'silkwood'));
  assert.ok(result.camps.some(camp => camp.nearest));
  for (const { counts, nearest } of result.camps) {
    assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), (2 * result.radius + 1) ** 2);
    if (nearest) assert.equal(campSiteFault(terrain.world, mask, nearest), null);
    else assert.equal(counts.clear ?? 0, 0);
  }
});
