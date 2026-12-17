/* GA2 tick spikes (gameplay audit II, PR #637): a creature's death walked the whole population (about 3,300 a realm) to clear the
   leader and trip references to it, and walked every spawner to find a town cemetery's; a tick with many kills (an area spell, a
   crowd of hunters) paid that once per death. Now only a creature that ever led others (`led`: a pack leader at birth, a trip's
   leader, a leader restored from a save) is looked for, and the cemetery spawners are kept by species. This file holds the
   invariant the walk kept: no living creature names a dead leader, no trip remembers one, and a cemetery's dead still drop its loot. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature, type Population } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF;
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 3 }, combat: { SF, seed: 4 } });
  w.setSink(() => {}); w.onError = () => {}; w.openRealm('realm', false);
  return { w, p: w.population('realm')! };
}
const kill = (p: Population, c: Creature) => p.hurt(c, 1e9, { nid: 999999, s: { x: c.s.x, y: c.s.y, sect: 0 }, speed: 0, ghost: false } as any);
function noDeadRefs(p: Population, what: string) {
  for (const c of p.creatures) {
    if (c.leader) assert.ok(p.creatures.has(c.leader) && !c.leader.dead, what + ': ' + c.type + ' follows a dead leader');
    if (c.leader) assert.ok(c.leader.led, what + ': a leader is marked led');
    if (c.trip) for (const [o, was] of c.trip.was) if (was) assert.ok(p.creatures.has(was) || !p.creatures.has(o), what + ': a trip remembers a dead leader');
  }
}

test('packs: the leader is marked; its death frees its followers; a follower\'s death leaves the pack led', () => {
  const { w, p } = world(); for (let i = 0; i < 40; i++) w.step();
  const followers = [...p.creatures].filter(c => c.leader && !c.trip);
  assert.ok(followers.length > 20, 'packs spawned with leaders (' + followers.length + ')');
  const L = followers[0].leader!, mine = followers.filter(c => c.leader === L);
  assert.equal(L.led, true);
  const f = mine.find(c => c !== L)!; assert.ok(kill(p, f)); assert.equal(f.led, undefined, 'a plain follower never led');
  for (const o of mine) if (o !== f) assert.equal(o.leader, L, 'the rest still follow');
  assert.ok(kill(p, L));
  for (const o of mine) if (o !== f) assert.equal(o.leader, null, 'the fallen leader is nobody\'s now');
  noDeadRefs(p, 'after the pack');
});

test('a realm-wide massacre leaves no reference to the dead (leaders, trips under way)', () => {
  const { w, p } = world(22); for (let i = 0; i < 200; i++) w.step();
  for (const id of [...(p as any).sortieAt.keys()]) (p as any).sortieAt.set(id, 0);   // every camp sends its trip now
  for (let i = 0; i < Math.round(30 / MV.STEP); i++) w.step();
  const trips = [...p.creatures].filter(c => c.trip).length; assert.ok(trips > 0, 'trips are under way (' + trips + ')');
  let n = 0, k = 0; const all = [...p.creatures];
  for (const c of all) { if (k++ % 3) continue; if (!c.pet && !c.dead && p.creatures.has(c) && kill(p, c)) n++; if (n % 50 === 0) noDeadRefs(p, 'after ' + n); }
  assert.ok(n > 300, n + ' killed'); noDeadRefs(p, 'after the massacre');
  for (let i = 0; i < 400; i++) w.step(); noDeadRefs(p, 'after the survivors went on');
});

test('a leader restored from a save (pack / unpack) is marked, so its death still frees its pack', () => {
  const { w, p } = world(); for (let i = 0; i < 40; i++) w.step();
  const f = [...p.creatures].find(c => c.leader && !c.trip)!; assert.ok(f, 'a follower');
  const save = p.pack();
  const { p: p2 } = world(); const r = p2.unpack(save, 0); assert.ok(r.restored > 100, r.restored + ' restored');
  const f2 = [...p2.creatures].find(c => c.id === f.id)!, L2 = f2 && f2.leader;
  assert.ok(L2, 'the follower comes back led'); assert.equal(L2!.led, true, 'the restored leader is marked');
  assert.ok(kill(p2, L2!)); assert.equal(f2.leader, null, 'its death frees the follower'); noDeadRefs(p2, 'after the restore');
});

test('a town cemetery\'s dead still drop its first loot (the species lookup)', () => {
  const { w } = world(); const s = DATA.spawners.find((o: any) => o.region && String(o.region).startsWith('cemetery:'))!; assert.ok(s, 'a cemetery spawner');
  let withCem = 0, away = 0;
  for (let i = 0; i < 40; i++) {
    const r = (w as any).creatureRemains('realm', s.type, DATA.species[s.type], s.x, s.y, 0, 'x', false);
    const far = (w as any).creatureRemains('realm', s.type, DATA.species[s.type], s.x + s.r + 60, s.y, 0, 'x', false);
    if (r.cont.items.length > far.cont.items.length) withCem++;
    away += far.cont.items.length;
  }
  assert.ok(withCem > 0, 'beside its cemetery a ' + s.type + ' carries the cemetery loot (' + withCem + '/40)');
});
