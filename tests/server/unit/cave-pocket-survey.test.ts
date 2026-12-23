import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import { inspectPocketSite, surveyCavePockets } from '../../../tools/qa/cave_pocket_survey';

test('a water pocket must exclude terrain, both stair endpoints, existing pockets and reserves', () => {
  const tiles = new Uint8Array(144).fill(COL.WATER);
  const blk = new Uint8Array(64);
  blk[COL.WATER] = 1;
  const make = (stairs: number[][] = []) =>
    COL.makeWorld({ W: 12, H: 12, tiles: tiles.slice(), blk, soft: new Float32Array(64), rects: [], stairs });
  const box = { x: 2, y: 2, width: 5, height: 5 };
  assert.equal(inspectPocketSite(make(), box, [], []).clear, true);

  const changed = make();
  COL.setTile(changed, 6, 6, 1);
  const terrain = inspectPocketSite(changed, box, [], []);
  assert.equal(terrain.nonWater, 1);
  assert.equal(terrain.standable, 1);
  assert.equal(terrain.clear, false);

  const stairs = [[9, 9, 2.5, 2.5, 0], [6, 6, 9.5, 9.5, 0], [7, 7, 10.5, 10.5, 0]];
  const links = inspectPocketSite(make(stairs), box, [], []);
  assert.deepEqual(links.stairs, stairs.slice(0, 2));
  assert.equal(links.clear, false);
  assert.deepEqual(inspectPocketSite(make(), box, [[6, 6, 3, 'overlap'], [7, 7, 3, 'outside']], []).adjoiningPockets, ['overlap']);
  assert.equal(inspectPocketSite(make(), box, [], [{ x: 6, y: 6, width: 1, height: 1 }]).reserved, true);
  assert.throws(() => inspectPocketSite(make(), { ...box, x: -1 }, [], []), /bounds/);
});

test('the exported survey reports the overlap between padded candidate footprints', () => {
  const root = path.join(__dirname, '../../..');
  const result = surveyCavePockets(root);
  assert.ok(result.authored.length > 0);
  assert.equal(result.sites.length, 5);
  assert.deepEqual(result.sharedMargins, [[1, 3], [1, 4], [2, 3], [3, 4]]);
  assert.deepEqual(surveyCavePockets(root), result);
});
