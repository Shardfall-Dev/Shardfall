/* MP-05-09g Wyrmhold's blood channels online: wading through one slows a character by SF.TRAP.slow, as src/wyrmhold.js whTick's
   trap slow does offline. The channels are exported as server/data/resources.json `wades`, set on the ground (shared/collision.js
   setWades) and read by the shared movement step, so the server, the client's prediction and its replay slow on the same steps. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function fighter() {
  const v = R.validateCreation({ name: 'Wade', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
const inPocket = (b: number[], zone: string) => RES.pockets.some(([x0, y0, s, z]) => z === zone && b[0] >= x0 && b[2] <= x0 + s && b[1] >= y0 && b[3] <= y0 + s);

test('the export: Wyrmhold’s blood channels, six on the Slaughter Pits (wh3) and four in the altar hall level (wh4), as the game makes them', () => {
  assert.equal(RES.wades.length, 10);
  assert.equal(RES.wades.filter(b => inPocket(b, 'wh3')).length, 6);
  assert.equal(RES.wades.filter(b => inPocket(b, 'wh4')).length, 4);
  for (const b of RES.wades) { assert.ok(b[2] - b[0] === 2 && Math.abs(b[3] - b[1] - .7) < 1e-9, 'a channel piece is 2 m along x and .7 across'); let open = 0; for (let x = b[0] + .05; x < b[2]; x += .1) if (COL.canStand(T.world, x, (b[1] + b[3]) / 2)) open++; assert.ok(open >= 4, 'a channel is waded through, not a wall'); }
});

test('setWades / wadeAt: half-open boxes, bad entries dropped, a realm view shares the ground’s list', () => {
  const w = COL.view(T.world);
  assert.equal(COL.setWades(w, [[10, 10, 12, 11], [5, 5, 4, 6], ['x', 1, 2, 3], null as any, [1, 2]]), 1);
  assert.equal(COL.wadeAt(w, 10, 10), true); assert.equal(COL.wadeAt(w, 11.99, 10.99), true);
  assert.equal(COL.wadeAt(w, 12, 10.5), false); assert.equal(COL.wadeAt(w, 9.99, 10.5), false);
  assert.equal(COL.hash(w), T.hash, 'wades are never in the world’s hash');
  const w2 = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  assert.deepEqual(w2.wades, RES.wades, 'the server sets the exported channels on the ground (and sends them in the welcome)');
  assert.ok(COL.wadeAt(w2.worldOf('realm'), RES.wades[0][0] + 1, RES.wades[0][1] + .35), 'every realm’s view wades the same channels');
});

test('the shared step: a wader goes at three quarters of the pace (1 − SF.TRAP.slow) while standing in a channel, and at full pace beside it', () => {
  assert.equal(MV.WADE, SF.TRAP.slow);
  const ch = fighter(), ctx = MV.ctxFor(SF, ch), b = RES.wades[0], cx = b[0] + .3, cy = (b[1] + b[3]) / 2;
  const wet = COL.view(T.world); COL.setWades(wet, RES.wades);
  const dry = COL.view(T.world); COL.setWades(dry, []);
  const walk = (w: COL.World) => { const s: any = { x: cx, y: cy, stam: ctx.stamMax, sect: 0, t: 0 }; return MV.step(w, s, { x: 1, y: 0, want: 1 }, ctx, COL).moved; };
  const a = walk(wet), d = walk(dry);
  assert.ok(d > 0);
  assert.ok(Math.abs(a / d - (1 - SF.TRAP.slow)) < 1e-9, `slowed ${a} vs ${d}`);
});

test('online: a character wading a channel on the server is slowed, and walks at full pace once out of it', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  w.setSink(() => {}); w.openRealm('realm', false);
  const ch = fighter(), b = RES.wades[0], y = (b[1] + b[3]) / 2;
  const a = w.add({ characterId: 'wade', accountId: 'acc-wade', realmId: 'realm', info: { characterId: 'wade', name: 'Wade', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: b[0] + .2, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
  a.s.x = b[0] + .2; a.s.y = y;
  const one = (dir: number) => { const x0 = a.s.x; a.inputs.push({ s: ++n, x: dir, y: 0, w: 1, r: false } as any); w.step(); return Math.abs(a.s.x - x0); };
  const inside = one(1);
  a.s.x = b[0] - 1.5; const outside = one(-1);   // the floor west of the channel
  assert.ok(outside > 0, 'it can walk there');
  assert.ok(Math.abs(inside / outside - .75) < 1e-6, `in the channel ${inside}, beside it ${outside}`);
});
