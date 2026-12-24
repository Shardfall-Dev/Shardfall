/* 2026-12-23 ("make enemies fight smarter"): a pack surrounds. The leader comes straight on; each follower takes its own side of the
   quarry (shared/movement.js packFlank, creatures.ts 'stalk'), so hounds bite from several sides instead of standing in a knot on
   the side they came from. Readable and beatable: the ones running round arrive later, never sooner; a pack without its leader
   comes straight on; water at your back keeps them in front of you; a Greenhand is never surrounded. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
const world = () => { const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 1999 } }); w.setSink(() => {}); return w; };
const join = (w: World, name: string, x: number, y: number, greenhand?: unknown) => { const ch = person(); return w.add({ characterId: name, accountId: 'acc-' + name, greenhand, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor; };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
const HOUNDS = DATA.spawners.find(o => o.type === 'hound' && (o.pack || 1) >= 3)!;
/* open ground: a 30 m square with nothing in it */
let OX = 0, OY = 0; outer: for (let y = 300; y < T.world.H - 300; y += 11) for (let x = 300; x < T.world.W - 300; x += 11) { let ok = true; for (let a = -15; a <= 15 && ok; a += 3) for (let b = -15; b <= 15 && ok; b += 3) ok = stand(x + a, y + b); if (ok) { OX = x; OY = y; break outer; } }

/* four hounds 7 m west of (x, y), the first their leader */
function pack(w: World, x: number, y: number, led = true) {
  const p = w.populations.get('realm')!; p.clear(); const pk: Creature[] = [];
  for (let i = 0; i < 4; i++) { const c = p.spawnAt(HOUNDS.key, x - 7 - (i % 2), y + (i - 1.5) * 1.2)!; assert.ok(c, 'a hound stands there'); pk.push(c); }
  if (led) for (const c of pk.slice(1)) { c.leader = pk[0]; pk[0].led = true; }
  return { p, pk };
}
/* the widest arc round the character with no hound in it, in degrees */
function emptyArc(a: { s: { x: number; y: number } }, pk: Creature[]) {
  const b = pk.map(c => Math.atan2(c.s.y - a.s.y, c.s.x - a.s.x) * 180 / Math.PI).sort((x, y) => x - y); let gap = 360 - (b[b.length - 1] - b[0]);
  for (let i = 1; i < b.length; i++) gap = Math.max(gap, b[i] - b[i - 1]); return gap;
}
const run = (w: World, a: any, secs: number, each?: (i: number) => void) => { for (let i = 0; i < secs / MV.STEP; i++) { a.hp = 9999; w.step(); if (each) each(i); } };
const dist = (a: any, c: Creature) => Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y);

test('the pure rule: the leader and a follower on its place come straight; a follower off its place runs round at arm\'s length, the shorter way', () => {
  const F = MV.packFlank, reach = 1.3;
  assert.equal(F(0, 0, -5, 0, -5, 0, 0, reach), null, 'slot 0 is the leader: straight');
  assert.equal(F(0, 0, -5, 0, -(MV.PACK.near + 1), 1, 1, reach), null, 'far off: the pack runs in together');
  assert.equal(F(0, 0, -5, 0, -1.2, 0, 1, reach), null, 'in reach: it fights');
  assert.equal(F(0, 0, -5, 0, 0, 0, 1, reach), null, 'on top of the quarry: nothing to turn');
  for (let slot = 1; slot < MV.PACK.slots.length; slot++) {
    const a = (180 + MV.PACK.slots[slot]) * Math.PI / 180;   // its place, the leader due west
    assert.equal(F(0, 0, -5, 0, Math.cos(a) * 3, Math.sin(a) * 3, slot, reach), null, 'slot ' + slot + ' on its place: in it goes');
    const g = F(0, 0, -5, 0, -4, .5, slot, reach); assert.ok(g, 'slot ' + slot + ' beside its leader: it runs round');
    const r = Math.hypot(g![0], g![1]); assert.ok(r >= reach + MV.PACK.ring - 1e-9 && r <= 4.1, 'at arm\'s length, drawing in: ' + r);
    const was = Math.atan2(.5, -4), now = Math.atan2(g![1], g![0]), want = a; const d0 = Math.abs(Math.atan2(Math.sin(want - was), Math.cos(want - was))), d1 = Math.abs(Math.atan2(Math.sin(want - now), Math.cos(want - now)));
    assert.ok(d1 < d0, 'slot ' + slot + ': nearer its place by the turn');
  }
  const seen = new Set<number>(); for (let n = 100; n < 104; n++) { const s = MV.packSlot(n); assert.ok(s >= 1 && s < MV.PACK.slots.length); seen.add(s); }
  assert.equal(seen.size, 4, 'packmates born in a row take four different places');
});

test('open ground: four hounds end up round the character, not in a knot, and the ones that ran round bite no sooner than the leader', () => {
  assert.ok(OX, 'open ground found');
  const w = world(), a = join(w, 'Walker', OX, OY), { p, pk } = pack(w, OX, OY);
  const first: number[] = pk.map(() => -1);
  run(w, a, 8, i => pk.forEach((c, k) => { if (first[k] < 0 && c.state === 'tele') first[k] = i * MV.STEP; }));
  assert.ok(p.stats.flanks > 0, 'followers ran round');
  for (const c of pk) assert.ok(dist(a, c) <= c.d.reach! + .6, 'every hound is at the character: ' + dist(a, c).toFixed(2));
  assert.ok(emptyArc(a, pk) <= 200, 'they stand round it: the widest empty arc is ' + emptyArc(a, pk).toFixed(0) + '°');
  assert.ok(first.every(t => t >= 0), 'all four have wound up a bite: ' + first);
  assert.ok(first.slice(1).every(t => t >= first[0]), 'no follower bites before the leader: ' + first);
  assert.equal(w.stats.errors, 0);

  // the same four with no leader: straight in, as a pack always came (the knot)
  const w2 = world(), a2 = join(w2, 'Walker', OX, OY), k2 = pack(w2, OX, OY, false);
  run(w2, a2, 8); assert.equal(k2.p.stats.flanks, 0, 'no leader, no shape');
  assert.ok(emptyArc(a2, k2.pk) > 200, 'they stand on the side they came from: ' + emptyArc(a2, k2.pk).toFixed(0) + '°');
});

test('beatable: the leader down, the rest come straight on; with the sea at your back they stay in front of you', () => {
  const w = world(), a = join(w, 'Walker', OX, OY), { p, pk } = pack(w, OX, OY);
  run(w, a, .3); const f0 = p.stats.flanks; assert.ok(f0 > 0, 'they began to fan out');
  (p as any).remove(pk[0], true); assert.ok(pk.slice(1).every(c => c.leader === null), 'the leader is gone from its followers');
  run(w, a, 6); assert.equal(p.stats.flanks, f0, 'no more running round once the leader has fallen');
  for (const c of pk.slice(1)) assert.ok(dist(a, c) <= c.d.reach! + .6, 'they still come for the character');

  // Abeerdoom east shore: the sea due east of (706.5, 833.5)
  const sx = 706.5, sy = 833.5; assert.ok(stand(sx, sy) && !stand(sx + 2, sy) && !stand(sx + 3, sy + 1), 'the sea is at the character\'s back');
  const w2 = world(), a2 = join(w2, 'Walker', sx, sy), k2 = pack(w2, sx, sy);
  run(w2, a2, 9);
  for (const c of k2.pk) { assert.ok(stand(c.s.x, c.s.y), 'no hound stands in the sea'); assert.ok(dist(a2, c) <= c.d.reach! + .9, 'none is held up by the water: ' + dist(a2, c).toFixed(2)); }
  assert.ok(k2.pk.every(c => c.s.x < sx + 1.2), 'none got behind the character');
  assert.equal(w2.stats.errors, 0);
});

test('a Greenhand is never surrounded, even one that struck first', () => {
  const w = world(), a = join(w, 'Newcomer', OX, OY, GH.fresh()), { p, pk } = pack(w, OX, OY);
  run(w, a, 3); assert.ok(pk.every(c => c.state === 'idle'), 'hounds leave a Greenhand be');
  for (const c of pk) p.provoked(c, a.nid, 'struck');
  run(w, a, 6); assert.equal(p.stats.flanks, 0, 'self-defence comes straight on');
});
