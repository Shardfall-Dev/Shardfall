/* 2026-12-17 AI navigation audit stage 5 (docs/qa/2026-12-17-ai-navigation-stage4.md, follow-up 1): a pet or summon walking to its owner
   or its quarry (server/src/world/creatures.ts followTo, FOLLOW). Before, it walked straight and stayed pressed on a fence until its
   owner was 24 m off, then appeared beside them. Now it walks round, from the walks-home search budget (RETURN, not raised), never a
   jump while its owner is near; on open ground it costs no search. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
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
/* a creature made the character's pet as taming leaves it (pets.ts PetState) */
function adopt(w: World, a: Actor, type: string, x: number, y: number): Creature {
  const c = pop(w).spawnAt(keyOf(type), x, y)!; assert.ok(c);
  c.pet = { owner: a.characterId, ownerName: a.characterId, row: 'row-' + c.nid, order: 'follow', tgt: 0, ready: 0, loyal: 1 }; c.state = 'idle'; c.target = 0; return c;
}
function follow(w: World, c: Creature, a: Actor, secs: number) {
  let jump = 0, best = Infinity, x = c.s.x, y = c.s.y, t = 0;
  for (let i = 0; i < secs / MV.STEP; i++) { w.step(); t += MV.STEP; jump = Math.max(jump, Math.hypot(c.s.x - x, c.s.y - y)); x = c.s.x; y = c.s.y; const d = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y); if (d < best) best = d; if (d < 2) break; }
  return { jump, best, secs: t };
}

test('stage 5: a pet inside the Mynoc cemetery walks round by the gate to its owner outside the fence, no jump', () => {
  const w = world(12), a = join(w, 'Owner', 1292.5, 331.5), p = pop(w); p.clear();
  const c = adopt(w, a, 'hound', 1292.5, 325.5), st0 = { ...p.stats };   // the AI-01 spot: the fence between them
  const r = follow(w, c, a, 30);
  console.log('pet fence:', JSON.stringify({ best: +r.best.toFixed(2), secs: +r.secs.toFixed(1), jump: +r.jump.toFixed(2) }));
  assert.ok(r.best < 2, `beside its owner (nearest ${r.best.toFixed(2)} m; before stage 5 it stayed 3.95 m off, pressed on the fence)`);
  assert.ok(r.secs < 20, 'in reasonable time: ' + r.secs.toFixed(1) + ' s');
  assert.ok(r.jump < .5, 'walked, never set down beside its owner: largest tick move ' + r.jump.toFixed(2));
  assert.ok(p.stats.petPlans - st0.petPlans >= 1, 'it routed'); assert.ok(COL.canStand(T.world, c.s.x, c.s.y)); assert.equal(w.stats.errors, 0);
});

test('stage 5: a pet sent at a creature behind the fence goes round to it', () => {
  const w = world(12), a = join(w, 'Owner', 1292.5, 333.5), p = pop(w); p.clear();
  const c = adopt(w, a, 'hound', 1292.5, 331.5), foe = p.spawnAt(keyOf('rat'), 1292.5, 325.5)!; foe.thinkAt = 1e12; foe.state = 'idle';   // the rat stays put inside
  c.pet!.order = 'attack'; c.pet!.tgt = foe.nid;
  let best = Infinity, jump = 0, x = c.s.x, y = c.s.y;
  for (let i = 0; i < 400; i++) { w.step(); jump = Math.max(jump, Math.hypot(c.s.x - x, c.s.y - y)); x = c.s.x; y = c.s.y; if (foe.dead) break; best = Math.min(best, Math.hypot(c.s.x - foe.s.x, c.s.y - foe.s.y)); }
  assert.ok(foe.dead || best < 1.5, `it reached its quarry (nearest ${best.toFixed(2)} m, quarry ${foe.dead ? 'slain' : 'alive'})`);
  assert.ok(jump < .5, 'no jump: ' + jump.toFixed(2)); assert.equal(w.stats.errors, 0);
});

test('stage 5: on open ground a pet follows straight and costs no search; an owner walking off is not a fence', () => {
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y);
  let o: { x: number; y: number } | null = null;
  for (let y = 400; y < 1400 && !o; y += 7) for (let x = 700; x < 2500 && !o; x += 9) { let ok = true; for (let dy = -12; dy <= 12 && ok; dy += 2) for (let dx = -2; dx <= 30 && ok; dx += 2) ok = stand(x + dx + .5, y + dy + .5); if (ok) o = { x: x + .5, y: y + .5 }; }
  assert.ok(o, 'an open stretch');
  const w = world(12), a = join(w, 'Owner', o!.x + 3, o!.y), p = pop(w); p.clear();
  const c = adopt(w, a, 'hound', o!.x, o!.y), st0 = { ...p.stats };
  for (let i = 0; i < 300; i++) { a.s.x = Math.min(o!.x + 28, a.s.x + .06); w.step(); }   // the owner walks 25 m east at about a walk
  assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 3, 'kept up');
  assert.equal(p.stats.petPlans - st0.petPlans, 0, 'no search on open ground');
});

test('2026-12-19: pets following one owner each take their own spot, never on top of each other (shared/petorders.js followSpot)', () => {
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y);
  let o: { x: number; y: number } | null = null;
  for (let y = 400; y < 1400 && !o; y += 7) for (let x = 700; x < 2500 && !o; x += 9) { let ok = true; for (let dy = -6; dy <= 6 && ok; dy += 1) for (let dx = -6; dx <= 6 && ok; dx += 1) ok = stand(x + dx + .5, y + dy + .5); if (ok) o = { x: x + .5, y: y + .5 }; }
  assert.ok(o, 'an open stretch');
  const w = world(12), a = join(w, 'Owner', o!.x, o!.y), p = pop(w); p.clear();
  const pets = [adopt(w, a, 'horse', o!.x + 3, o!.y), adopt(w, a, 'horse', o!.x + 3.1, o!.y + .1), adopt(w, a, 'rat', o!.x + 3, o!.y - .1)];
  for (let i = 0; i < 200; i++) w.step();
  let gap = Infinity; for (let i = 0; i < pets.length; i++) for (let j = i + 1; j < pets.length; j++) gap = Math.min(gap, Math.hypot(pets[i].s.x - pets[j].s.x, pets[i].s.y - pets[j].s.y));
  const far = Math.max(...pets.map(c => Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y)));
  console.log('follow spots:', JSON.stringify({ gap: +gap.toFixed(2), far: +far.toFixed(2) }));
  assert.ok(gap >= .45, 'each on its own spot: nearest two ' + gap.toFixed(2) + ' m apart');
  assert.ok(far < 3.5, 'all close behind their owner: furthest ' + far.toFixed(2) + ' m');
});
