/* 2026-12-17 AI navigation audit stage 6 (docs/qa/2026-12-17-ai-navigation-stage4.md, follow-up 3): a camp trip's leader walking a
   leg (creatures.ts tripStep) and an adventurer walking to a point in sight (adventurers.ts straight) went straight and slid along a
   fence until the leg's time ran out or they gave their target up. Now they walk round (followTo / walkround.ts, budgets not raised),
   never more than a step a tick. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function join(w: World, name: string, x: number, y: number) {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor as Actor;
}
const IN = { x: 1292.5, y: 325.5 }, OUT = { x: 1292.5, y: 331.5 };   // the Mynoc cemetery fence between them (the AI-01 spot)

test('stage 6: a camp trip\'s leader with a fence across its leg walks round by the gate, no jump', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clockAt(12)) }, combat: { SF } }); w.setSink(() => {});
  join(w, 'Watcher', 1292.5, 345.5); const p = w.population('realm')!;
  (p as any).sortieAt.set('kragmaw', 0); for (let i = 0; i < 22; i++) w.step();
  const tr = p.trips.get('kragmaw'); assert.ok(tr, 'a trip went out');
  for (const o of [...p.creatures]) if (o !== tr!.leader && Math.hypot(o.s.x - IN.x, o.s.y - IN.y) < 40) p.banish(o);
  const L = tr!.leader; for (const o of tr!.was.keys()) if (o !== L) p.banish(o);
  (p as any).put(L, IN.x, IN.y); L.inView = (p as any).ticks; tr!.pts = [OUT, { x: OUT.x, y: OUT.y + 30 }]; tr!.i = 0; tr!.phase = 'out'; tr!.legAt = (p as any).t; L.state = 'idle'; L.thinkAt = 0;
  const legTime = SIM.PATROL_CFG.legTime; let best = Infinity, jump = 0, x = L.s.x, y = L.s.y, secs = 0, skips0 = p.stats.tripSkips;
  for (let i = 0; i < legTime / MV.STEP && tr!.i === 0 && L.trip; i++) { w.step(); secs += MV.STEP; jump = Math.max(jump, Math.hypot(L.s.x - x, L.s.y - y)); x = L.s.x; y = L.s.y; best = Math.min(best, Math.hypot(x - OUT.x, y - OUT.y)); }
  console.log('trip leg:', JSON.stringify({ best: +best.toFixed(2), secs: +secs.toFixed(1), jump: +jump.toFixed(2), i: tr!.i, skips: p.stats.tripSkips - skips0, plans: p.stats.petPlans, legTime }));
  assert.ok(best < 3, `it reached the waypoint across the fence (nearest ${best.toFixed(2)} m)`);
  assert.equal(p.stats.tripSkips - skips0, 0, 'the leg was walked, not skipped when its time ran out');
  assert.ok(jump < .5, 'walked: largest tick move ' + jump.toFixed(2)); assert.equal(w.stats.errors, 0);
});

test('stage 6: an adventurer in sight walking to a point across a fence goes round it, no jump, never gives it up', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clockAt(12)), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD }); w.setSink(() => {}); w.openRealm('realm');
  join(w, 'Watcher', 1292.5, 336.5); const A = w.folk.get('realm')!.adventurers!; assert.ok(A, 'adventurers live here'); const a = A.list[0];
  a.f.s.x = IN.x; a.f.s.y = IN.y; a.prog = { t: w.now, d: Infinity };
  let best = Infinity, jump = 0, x = a.f.s.x, y = a.f.s.y, secs = 0; const B = (w as any).roundOf('realm').B, n0 = B.stats.plans;
  for (let i = 0; i < 40 / MV.STEP; i++) {   // the world's clock on, the adventurer's own walk only (its day would send it elsewhere)
    (w as any).tick++; A.straight(a, OUT.x, OUT.y, MV.STEP, 1, .5); secs += MV.STEP;
    jump = Math.max(jump, Math.hypot(a.f.s.x - x, a.f.s.y - y)); x = a.f.s.x; y = a.f.s.y; best = Math.min(best, Math.hypot(x - OUT.x, y - OUT.y)); if (best < .6) break;
    assert.ok(w.now - a.prog.t <= 3 * 3 + .1, 'it never reaches the give-up window (' + (w.now - a.prog.t).toFixed(1) + ' s without getting on)'); }
  console.log('adventurer fence:', JSON.stringify({ best: +best.toFixed(2), secs: +secs.toFixed(1), jump: +jump.toFixed(2), plans: B.stats.plans - n0 }));
  assert.ok(best < .6, `at the point (nearest ${best.toFixed(2)} m)`); assert.ok(jump < .5, 'walked: ' + jump.toFixed(2)); assert.ok(B.stats.plans - n0 >= 1, 'it routed');
  assert.ok(COL.canStand(T.world, a.f.s.x, a.f.s.y));
});
