/* 2026-12-17 AI navigation audit stage 5 (docs/qa/2026-12-17-ai-navigation-stage4.md, follow-up 2): an escorted traveller and Hale
   (Tobin's guard) wedged against something used to be set down where they should be (escort.ts after 2 s, merchant.ts at once):
   a visible jump. Now they walk round (server/src/world/walkround.ts, a small sliced budget of its own), never more than a step a tick. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk, FOLK } from '../../../server/src/world/townsfolk';
import { Escorts } from '../../../server/src/world/escort';
import { freeLine, ROUND } from '../../../server/src/world/walkround';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clockAt(hour)), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  w.setSink(() => {}); w.openRealm('realm'); return w;
}
function join(w: World, name: string, x: number, y: number) {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor as Actor;
}
const free = freeLine((x, y) => COL.canStand(T.world, x, y));
/* a spot rmin-rmax m from (cx, cy) a body can stand on, with something between it and (cx, cy) that a straight walk cannot pass */
function behindSomething(cx: number, cy: number, rmin: number, rmax: number) {
  for (let r = rmin; r <= rmax; r += .5) for (let k = 0; k < 48; k++) {
    const a = k / 48 * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (!COL.canStand(T.world, x, y) || free(x, y, cx, cy)) continue;
    const p = { x, y }, s = { ...p }; let gained = false;   // and a straight walk truly sticks (not a corner it slides round)
    for (let i = 0; i < 60; i++) { const dx = cx - s.x, dy = cy - s.y, l = Math.hypot(dx, dy); if (l < 1) { gained = true; break; } COL.moveBy(T.world, s, dx / l * .1, dy / l * .1); }
    if (!gained) return p;
  }
  return null;
}

test('stage 5: an escorted traveller wedged behind a fence walks round to its character, no jump', () => {
  const w = world(), cx = 1292.5, cy = 331.5, a = join(w, 'Wren', cx, cy);   // outside the Mynoc cemetery fence
  const E = new Escorts(), j = E.begin('Wren', { id: 's1', name: 'Pilgrim', kind: 'pilgrim', from: 'mynoc', to: 'vespar' }, 9_000_001, 'realm', cx, cy, 'pilgrim', T.world);
  j.f.s.x = 1292.5; j.f.s.y = 325.5;   // inside it, the fence between them (the AI-01 spot)
  const pace = SF.WALK * SF.ESCORT.SPEED * MV.MOVE_SCALE, rc = () => (w as any).roundOf('realm');
  let jump = 0, best = Infinity, x = j.f.s.x, y = j.f.s.y, secs = 0;
  for (let i = 0; i < 30 / MV.STEP; i++) { w.step(); E.walk(j, a.s.x, a.s.y, T.world, MV.STEP, pace, rc()); secs += MV.STEP;
    jump = Math.max(jump, Math.hypot(j.f.s.x - x, j.f.s.y - y)); x = j.f.s.x; y = j.f.s.y; best = Math.min(best, Math.hypot(x - a.s.x, y - a.s.y)); if (best < 2.5) break; }
  console.log('escort fence:', JSON.stringify({ B: rc().B.stats, nav: j.nav && { route: j.nav.route, path: j.nav.path && j.nav.path.length, wi: j.nav.wi, s: !!j.nav.search, planAt: j.nav.planAt }, at: [j.f.s.x, j.f.s.y], best: +best.toFixed(2), secs: +secs.toFixed(1), jump: +jump.toFixed(2), rounds: E.stats.rounds }));
  assert.ok(best < 2.5, `with its character again (nearest ${best.toFixed(2)} m)`);
  assert.ok(jump < .5, 'walked, never set down: largest tick move ' + jump.toFixed(2)); assert.ok(E.stats.rounds >= 1, 'it went round');
  assert.ok(COL.canStand(T.world, j.f.s.x, j.f.s.y));
});

test('stage 5: Hale wedged off his place walks round to it in sight, no jump; the search stays inside its small budget', () => {
  const w = world(21), m = w.folk.get('realm')!.merchant!; for (let i = 0; i <= FOLK.thinkTicks; i++) w.step();
  assert.equal(m.st.phase, 'selling', 'at night he is at his stall'); const b = TD_beside(m), h = m.hale!;
  const p = behindSomething(b[0], b[1], 6, 11); assert.ok(p, 'a spot near his place with something in the way');
  join(w, 'Watcher', b[0] + 3, b[1] + 3);   // seen: he may not be set down
  h.s.x = p!.x; h.s.y = p!.y; (w as any).place(h);
  let jump = 0, best = Infinity, x = h.s.x, y = h.s.y, secs = 0, maxNodes = 0; const B = (w as any).roundOf('realm').B;
  for (let i = 0; i < 30 / MV.STEP; i++) { const n0 = B.stats.nodes; w.step(); maxNodes = Math.max(maxNodes, B.stats.nodes - n0); secs += MV.STEP;
    jump = Math.max(jump, Math.hypot(h.s.x - x, h.s.y - y)); x = h.s.x; y = h.s.y; best = Math.min(best, Math.hypot(x - b[0], y - b[1])); if (best < .5) break; }
  console.log('hale wedge:', JSON.stringify({ from: [+p!.x.toFixed(1), +p!.y.toFixed(1)], to: b, best: +best.toFixed(2), secs: +secs.toFixed(1), jump: +jump.toFixed(2), maxNodesTick: maxNodes }));
  assert.ok(best < .5, `at his place (nearest ${best.toFixed(2)} m)`);
  assert.ok(jump < .5, 'walked: largest tick move ' + jump.toFixed(2));
  assert.ok(maxNodes <= ROUND.tickNodes + ROUND.slice, 'within the budget: ' + maxNodes + ' nodes in a tick');
  assert.equal(w.stats.errors, 0);
});
const TD_beside = (m: any): [number, number] => FD.trader!.beside[m.st.town] as [number, number];

test('stage 5: Hale with a fence between him and his place (the Mynoc cemetery) goes round by the gate in sight, no jump', () => {
  const w = world(21), m = w.folk.get('realm')!.merchant!; for (let i = 0; i <= FOLK.thinkTicks; i++) w.step();
  const h = m.hale!, spot: [number, number] = [1292.5, 331.5], keep = (m as any).data.beside[m.st.town];
  (m as any).data.beside[m.st.town] = spot;   // his place for this test: outside the fence (the AI-01 spot)
  try {
    join(w, 'Watcher', 1292.5, 336.5); h.s.x = 1292.5; h.s.y = 325.5; (w as any).place(h);
    const B = (w as any).roundOf('realm').B, n0 = B.stats.nodes; let jump = 0, best = Infinity, x = h.s.x, y = h.s.y, secs = 0, maxNodes = 0;
    for (let i = 0; i < 40 / MV.STEP; i++) { const k = B.stats.nodes; w.step(); maxNodes = Math.max(maxNodes, B.stats.nodes - k); secs += MV.STEP;
      jump = Math.max(jump, Math.hypot(h.s.x - x, h.s.y - y)); x = h.s.x; y = h.s.y; best = Math.min(best, Math.hypot(x - spot[0], y - spot[1])); if (best < .5) break; }
    console.log('hale fence:', JSON.stringify({ best: +best.toFixed(2), secs: +secs.toFixed(1), jump: +jump.toFixed(2), nodes: B.stats.nodes - n0, maxNodesTick: maxNodes, plans: B.stats.plans }));
    assert.ok(best < .5, `at his place (nearest ${best.toFixed(2)} m)`);
    assert.ok(jump < .5, 'walked round, never set down while seen: largest tick move ' + jump.toFixed(2));
    assert.ok(maxNodes <= ROUND.tickNodes + ROUND.slice, 'within the budget: ' + maxNodes + ' nodes in a tick');
    const nav = ((w as any).metrics.snapshot() as any).nav;   // /api/metrics 'nav': the walk-round plans and nodes are reported (the soak report samples them)
    assert.ok(nav && nav.round && nav.round.plans >= 1 && nav.round.nodes > 0 && nav.creatures && nav.guards && nav.folk, 'nav gauge: ' + JSON.stringify(nav && nav.round));
    assert.equal(w.stats.errors, 0);
  } finally { (m as any).data.beside[m.st.town] = keep; }
});
