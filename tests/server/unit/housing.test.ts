/* Player housing, MP-08h-01 (docs/design/HOUSING.md): the shared rules (node tests/housing.test.js, run here so the server's unit
   job checks them too) and the server's housing mask (server/data/housing.bin.gz) against the terrain it was exported with. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import cp = require('node:child_process');
import H = require('../../../shared/housing');
import COL = require('../../../shared/collision');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, housingReasonAt } from '../../../server/src/world/housing';

const ROOT = path.join(__dirname, '..', '..', '..');

test('the shared housing rules: plans, placement, roles, upkeep and decay (tests/housing.test.js)', () => {
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tests', 'housing.test.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n') || r.stderr);
  assert.match(r.stdout, /ALL PASS/);
});

test('the housing mask loads for the exported terrain and agrees with it', () => {
  const T = loadTerrain(ROOT), M = loadHousingMask(ROOT, T.hash);
  assert.equal(M.W, T.world.W); assert.equal(M.H, T.world.H);
  assert.throws(() => loadHousingMask(ROOT, 'not-this-world'), /exported for world/);
  const ab = T.spawns.abeerdoom; assert.notEqual(housingReasonAt(M, Math.floor(ab.x), Math.floor(ab.y)), 'ok', 'no house in Abeerdoom');
  assert.equal(housingReasonAt(M, -1, 5), 'edge'); assert.equal(housingReasonAt(M, 1.5, 5), 'edge');
  let open = 0; const bad: [number, number][] = [];
  for (let i = 0; i < M.mask.length; i += 37) if (M.mask[i] === 0) { open++; const x = i % M.W, y = (i - x) / M.W; if (!COL.canStand(T.world, x + .5, y + .5)) bad.push([x, y]); }
  assert.ok(open > 1000, 'open land for houses'); assert.deepEqual(bad.slice(0, 5), [], 'every open tile is ground a character can stand on (server collision)');
  let placed = 0; for (let y = 800; y < M.H - 20 && placed < 3; y += 11) for (let x = 900; x < M.W - 20 && placed < 3; x += 13) if (H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) placed++;
  assert.equal(placed, 3, 'cottages fit in the wilds');
});
