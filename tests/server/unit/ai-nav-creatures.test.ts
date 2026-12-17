/* 2026-12-17 AI navigation audit (docs/qa/2026-12-17-ai-navigation-audit.md, PR #646), stage 1: creatures walking home online
   (server/src/world/creatures.ts returnTo, RETURN). AI-01: a creature that chased its quarry round a fence walks home round it again
   (the Mynoc cemetery gate), judged by ground gained toward home, never by one step's movement, and never moves its home or jumps
   while it can be seen. AI-02: a creature held by Paralyzing Bind is not stuck: its home stays where it was and it walks home once
   the bind runs out. Open ground costs no search. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, RETURN, type Creature } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 1999 }, combat: { SF, seed: 9 } }); w.setSink(() => {}); return w;
}
const join = (w: World, name: string, x: number, y: number) => { const ch = person(); return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor as Actor; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const hd = (c: Creature, h: { x: number; y: number }) => Math.hypot(c.s.x - h.x, c.s.y - h.y);
/* walk the world on, n ticks; the largest single-tick move (a jump would show) and the nearest it came to home */
function run(w: World, c: Creature, home: { x: number; y: number }, n: number, stop = true) {
  let jump = 0, best = Infinity, x = c.s.x, y = c.s.y, ticks = 0;
  for (let i = 0; i < n; i++) { w.step(); ticks++; jump = Math.max(jump, Math.hypot(c.s.x - x, c.s.y - y)); x = c.s.x; y = c.s.y; best = Math.min(best, hd(c, home)); if (stop && c.state === 'idle' && hd(c, home) < 1.2) break; }
  return { jump, best, secs: ticks * MV.STEP };
}

test('AI-01: back over the Mynoc cemetery fence by the gate, home never moved, no jump in sight', () => {
  const w = world(20), a = join(w, 'Prey', 1292.5, 331.5), p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('skeleton'), 1292.5, 325.5)!; assert.ok(c); const home = { ...c.home };
  c.state = 'stalk'; c.target = a.nid;
  let reached = false; for (let i = 0; i < 600 && !reached; i++) { w.step(); reached = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 1.5; }
  assert.ok(reached, 'it got round the fence to its quarry (the chase, 2026-12-14)');
  join(w, 'Watcher', 1292.5, 360.5); w.remove('Prey'); c.thinkAt = 1e12;   // seen by someone it will not go for; no new quarry
  const st0 = { ...p.stats }, r = run(w, c, home, 1600);
  assert.deepEqual(c.home, home, 'home is where it was');
  assert.ok(r.best < 1.2 && (c.state as string) === 'idle', `home again (nearest ${r.best.toFixed(2)} m, state ${c.state})`);
  assert.ok(r.secs < 40, 'in reasonable time: ' + r.secs.toFixed(1) + ' s');
  assert.ok(r.jump < .5, 'walked, never put back while seen: largest tick move ' + r.jump.toFixed(2));
  assert.equal(p.stats.stuckHomes - st0.stuckHomes, 0); assert.ok(p.stats.retPlans - st0.retPlans >= 1, 'it routed');
  assert.ok(COL.canStand(T.world, c.s.x, c.s.y)); assert.equal(w.stats.errors, 0);
});

/* an open stretch: a hound chases a character a few metres, the character goes; Paralyzing Bind's hold is set as magic.ts pinRoot
   sets it (the spell's own path is the magic suites'); a watcher far off keeps it live */
function openSpot() {
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    let ok = true; for (let dy = -10; dy <= 10 && ok; dy += 2) for (let dx = -10; dx <= 10 && ok; dx += 2) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open ground');
}
test('AI-02: a creature held by a bind is not stuck: home kept, walks home when it ends, twice over', () => {
  const o = openSpot(), w = world(12), a = join(w, 'Binder', o.x + 6, o.y), p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('hound'), o.x, o.y)!; assert.ok(c); const home = { ...c.home };
  for (let i = 0; i < 80 && hd(c, home) < 2.5; i++) w.step();
  assert.ok(hd(c, home) >= 2.5, 'it went after the character');
  join(w, 'Watcher', o.x - 30, o.y); w.remove('Binder');
  for (let round = 0; round < 2; round++) {
    c.rootUntil = p.now + 10.4; (c as any).pinUntil = undefined;   // Paralyzing Bind at an ordinary roll (magic.ts)
    const x0 = c.s.x, y0 = c.s.y;
    for (let i = 0; i < Math.floor(10 / MV.STEP); i++) { w.step(); assert.deepEqual(c.home, home, 'home kept while held, round ' + round); }
    assert.ok(Math.hypot(c.s.x - x0, c.s.y - y0) < .01, 'held where it stood');
    if (round === 0) { const r = run(w, c, home, 400); assert.ok(r.best < 1.2 && c.state === 'idle', 'home once the bind ran out: ' + r.best.toFixed(2)); }
  }
  assert.deepEqual(c.home, home); assert.equal(p.stats.stuckHomes, 0); assert.equal(w.stats.errors, 0);
});

test('open ground: a walk home is straight and costs no search', () => {
  const o = openSpot(), w = world(12); join(w, 'Watcher', o.x - 30, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('hound'), o.x, o.y)!; assert.ok(c); const home = { ...c.home };
  c.s.x = o.x + 8; (w as any).place(c); c.state = 'return'; c.thinkAt = 1e12;
  const r = run(w, c, home, 400);
  assert.ok(r.best < 1.2 && (c.state as string) === 'idle'); assert.equal(p.stats.retPlans, 0, 'no search on open ground'); assert.equal(p.stats.retStalls, 0);
  assert.ok(RETURN.window > 0 && RETURN.putBack >= 8);
});
