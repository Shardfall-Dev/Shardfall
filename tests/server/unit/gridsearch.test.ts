/* 2026-12-17 (AI-04): the server's tile search (server/src/world/gridsearch.ts) is the game's SIM.newSearch node for node: the same
   status, the same nodes expanded and the same path on real townsfolk routes (Abeerdoom's, round its river), sliced as the queue
   slices it, and the same failures (an unreachable goal, a node cap). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadTownsfolk, groundOf } from '../../../server/src/world/townsfolk';
import { newSearch } from '../../../server/src/world/gridsearch';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), SIM = adapter.loadSim(), FD = loadTownsfolk(ROOT, T.hash), G = groundOf(T.world);
function opts(x0: number, y0: number, x1: number, y1: number, maxNodes = 120000, pad = 40) {
  const [sx, sy] = G.snap(x0, y0), [gx, gy] = G.snap(x1, y1), W = G.w.W, H = G.w.H;
  return { sx, sy, gx, gy, passable: G.passable, canStep: G.canStep, minCost: 1, maxNodes, goalR: 1.5, bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] };
}
const run = (S: any, slice: number) => { while (S.step(slice) === 'running'); return S; };

test('the same search as SIM.newSearch on 120 real townsfolk routes', () => {
  const pairs: number[][] = [];
  for (const d of FD.people) { const pts = [d.home, ...d.blocks.flatMap((b: any) => b[3])]; for (let i = 1; i < pts.length && pairs.length < 120; i++) pairs.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]); }
  assert.ok(pairs.length >= 100);
  let found = 0;
  for (const [x0, y0, x1, y1] of pairs) {
    const a = run(SIM.newSearch(opts(x0, y0, x1, y1)), 48), b = run(newSearch(opts(x0, y0, x1, y1)), 37);
    assert.equal(b.status, a.status); assert.equal(b.expanded, a.expanded); assert.equal(JSON.stringify(b.path), JSON.stringify(a.path)); assert.equal(b.reason, a.reason); if (a.status === 'found') found++;
  }
  assert.ok(found >= 100, 'most routes are found: ' + found);
});

test('failures as SIM.newSearch: a node cap, and a goal in the sea', () => {
  const d = FD.people.find((p: any) => p.town === 'abeerdoom')!, [x0, y0] = d.home;
  for (const [x1, y1, cap] of [[x0 + 150, y0 + 40, 300], [5, 5, 120000]] as number[][]) {
    const a = run(SIM.newSearch(opts(x0, y0, x1, y1, cap, 10)), 48), b = run(newSearch(opts(x0, y0, x1, y1, cap, 10)), 48);
    assert.equal(b.status, 'failed'); assert.equal(b.status, a.status); assert.equal(b.reason, a.reason); assert.equal(b.expanded, a.expanded);
  }
});
