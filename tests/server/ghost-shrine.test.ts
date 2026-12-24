/* PL-08-01: a Greenhand's ghost is never carried across water. On the real map a fall 270 m east of Abeerdoom is nearer, in a
   straight line, to the shrine on Brackenwold's island than to any shrine that can be walked to. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../shared/collision');
import GH = require('../../shared/greenhand');
import { loadTerrain } from '../../server/src/world/terrain';

test('the island shrines serve only their own dead', () => {
  const T = loadTerrain(path.join(__dirname, '..', '..'));
  const spots = T.shrines.map(s => ({ id: s.id, x: s.x + .5, y: s.y + .5 }));
  const isles = GH.islands((x, y) => COL.canStand(T.world, x, y), spots);
  const at = (x: number, y: number) => GH.sameLand(spots, isles, x, y).map(s => s.id);
  assert.deepEqual(spots.filter((s, i) => isles[i]).map(s => s.id), ['quay', 'camp', 'skara', 'moonglen']);
  assert.ok(!at(687.5, 995.5).includes('skara') && at(687.5, 995.5).includes('abeerdoom'), 'east of Abeerdoom: the mainland');
  const skara = T.shrines.find(s => s.id === 'skara')!;
  assert.deepEqual(at(skara.x + .5, skara.y + 5.5), ['skara'], 'on Brackenwold: its own shrine');
});
