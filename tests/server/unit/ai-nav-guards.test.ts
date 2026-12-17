/* 2026-12-17 AI navigation audit (docs/qa/2026-12-17-ai-navigation-audit.md, PR #646), stage 2: the town watch's way round what
   stands in it (server/src/world/watch.ts GNAV). AI-03: a Mynoc warden whose straight walk at a criminal in sight is blocked goes
   round on a tile path, reaches him and strikes; then walks back to his post round the same obstacle, never jumping while seen;
   an innocent in the same place is left alone; routes stay inside the town's jurisdiction and the realm's plans a tick are bounded. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { World, type Actor } from '../../../server/src/world/world';
import { inJur, WATCH, GNAV, type Guard } from '../../../server/src/world/watch';
import { groundOf } from '../../../server/src/world/townsfolk';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0, uid = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  w.setSink(() => {}); w.ledger = new Ledger(); w.onError = () => {}; w.openRealm('realm', false); return w;
}
function join(w: World, name: string, x: number, y: number) {
  const id = '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0'), ch = person();
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor as Actor;
}
/* a fixed guard with a spot 5 m or more away, in his town and in his sight, that he cannot walk to straight but can on a short path
   (the audit's search, on the realm's ground) */
function pick(w: World) {
  const W = w.watches.get('realm')!, p = w.population('realm')!, G = groundOf(T.world);
  for (const g of W.list) {
    if (g.sh) continue;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) {
      const x = Math.floor(g.s.x + dx) + .5, y = Math.floor(g.s.y + dy) + .5, d = Math.hypot(x - g.s.x, y - g.s.y);
      if (d < 5 || d > WD.sight - 1 || !inJur(WD.jur[g.town], x, y) || !COL.canStand(T.world, x, y) || !p.los(g.s.x, g.s.y, x, y) || G.free(g.s.x, g.s.y, x, y)) continue;
      const [sx, sy] = G.snap(g.s.x, g.s.y), [gx, gy] = G.snap(x, y);
      const S = SIM.newSearch({ sx, sy, gx, gy, passable: G.passable, canStep: G.canStep, minCost: 1, maxNodes: 12000, goalR: .1, bounds: [Math.min(sx, gx) - 20, Math.min(sy, gy) - 20, Math.max(sx, gx) + 20, Math.max(sy, gy) + 20] });
      if (S.step(12000) !== 'found' || !S.path || S.path.length > 35) continue;
      return { W, g, x, y };
    }
  }
  throw new Error('no guard with a blocked straight walk');
}

test('AI-03: a warden goes round a fence to a criminal in sight, strikes, and walks back to his post round it', () => {
  const w = world(), { W, g, x, y } = pick(w), post = { ...g.post };
  W.list.splice(0, W.list.length, g);   // this one guard: his walk alone (the others would answer too)
  const a = join(w, 'Rook', x, y); join(w, 'Watcher', post.x + 3, post.y + 3);   // somebody sees both ends all along: no jump allowed
  w.lawOf('realm').crime(a.characterId, w.now, 'test');
  let best = Infinity, jump = 0, px = g.s.x, py = g.s.y, acquired = false, outside = 0;
  for (let i = 0; i < 1200 && !a.ghost; i++) {
    w.step(); acquired ||= g.foe === a.characterId; best = Math.min(best, Math.hypot(g.s.x - a.s.x, g.s.y - a.s.y));
    jump = Math.max(jump, Math.hypot(g.s.x - px, g.s.y - py)); px = g.s.x; py = g.s.y; if (!inJur(WD.jur[g.town], g.s.x, g.s.y, WATCH.letGo)) outside++;
  }
  const reach = (w as any).guardReach() * WATCH.reachMul;
  assert.ok(acquired, 'he saw the criminal'); assert.ok(a.ghost || best <= reach + .05, `he reached him (${best.toFixed(2)} m, reach ${reach.toFixed(2)})`);
  assert.ok(W.stats.routes >= 1, 'he routed'); assert.equal(outside, 0, 'never outside his jurisdiction');
  /* the fight is over (dead or let go): back to the post, walking */
  const st = w.watches.get('realm')!; g.foe = null; let home = false;
  for (let i = 0; i < 1200 && !home; i++) { w.step(); jump = Math.max(jump, Math.hypot(g.s.x - px, g.s.y - py)); px = g.s.x; py = g.s.y; home = Math.hypot(g.s.x - post.x, g.s.y - post.y) <= WATCH.home + .01; }
  assert.ok(home, 'back at his post: ' + Math.hypot(g.s.x - post.x, g.s.y - post.y).toFixed(2));
  assert.ok(jump < .5, 'walked all the way in sight, never put anywhere: largest tick move ' + jump.toFixed(2));
  w.step(); assert.equal(g.nav, undefined, 'the walk is over'); assert.ok(st.stats.deferred >= 0); assert.equal(w.stats.errors, 0);
});

test('AI-03 controls: an innocent there is left alone; plans a tick are bounded', () => {
  const w = world(), { W, g, x, y } = pick(w), post = { ...g.post };
  W.list.splice(0, W.list.length, g);
  join(w, 'Innocent', x, y);
  for (let i = 0; i < 200; i++) w.step();
  assert.equal(g.foe, null); assert.ok(Math.hypot(g.s.x - post.x, g.s.y - post.y) <= WATCH.home + .01, 'he stays at his post');
  assert.equal(W.stats.routes, 0, 'no route for nothing');
  assert.ok(GNAV.perTick >= 1 && GNAV.perTick <= 4 && GNAV.nodes <= 4000, 'a bounded budget');
});
