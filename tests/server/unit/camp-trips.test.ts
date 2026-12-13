/* MP-04-04b (Server Living World step 6, second part): camp trips and creatures against creatures online. The game's camps
   send members out (src/ecology.js ecoCampTick, src/patrols.js): Kragmaw's orcs patrol the nearest road, the Ashen Barrows dead
   walk it at night, Cutpurse Hollow's bandits lie in wait beside it, Greywolf's pack travels to its hunting grounds. Creatures
   fight and hunt each other by the offline rules (ecoThink: faction hostility, territory, prey when hungry), stepped blow by blow
   near a character and settled at once by SIM.resolveEncounter far from everyone (patEncTick). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, ACTIVE_RADIUS, type Creature, type Population } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i))); };
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)) }, combat: { SF } });
  const out: any[] = []; w.setSink((_a, t, p) => { if (t === 'combat') out.push(p); });
  return { w, out, p: w.population('realm')! };
}
const join = (w: World, name: string, x: number, y: number) => { const c = ch(), ctx = MV.ctxFor(SF, c);
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: { x, y }, stam: ctx.stamMax, ctx, ch: c }).actor; };
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
const keyOf = (type: string) => { const s = DATA.spawners.find(o => o.type === type && !o.camp); assert.ok(s, 'a ' + type + ' spawner exists'); return s!.key; };
const camp = (id: string) => DATA.camps.find(c => c.id === id)!;
/* send camp `id`'s next trip now */
const sendNow = (p: Population, id: string) => { (p as any).sortieAt.set(id, 0); };
/* an open patch far from every camp and spawner, so nothing else wanders into a test fight */
function quietPatch(): { x: number; y: number } {
  for (let y = 200; y < 1300; y += 11) for (let x = 300; x < 2400; x += 13) {
    if (DATA.spawners.some(s => Math.hypot(s.x - x, s.y - y) < 70)) continue;
    let ok = true; for (let k = 0; k < 16 && ok; k++) { const a = k / 16 * 6.283; for (const d of [3, 6, 9]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    if (ok) return { x, y };
  }
  throw new Error('no quiet patch');
}
/* everyone else stays put: only the creatures under test live (the rest of the world's own fights would move the dice) */
const clearAround = (p: Population, x: number, y: number, r: number, keep: Creature[]) => { for (const c of [...p.creatures]) if (!keep.includes(c) && Math.hypot(c.s.x - x, c.s.y - y) < r) p.banish(c); };
/* Kragmaw's road without the wild creatures that happen to stand by it: the patrol tests watch the patrol walk, not whether a stray
   ettin or troll of the wilds 40 m off wins a fight with it (which hangs on the creature stream, so on every spawner added anywhere) */
const quietRoad = (p: Population, id: string) => { const k = camp(id), mine = [...p.creatures].filter(c => c.sp.camp === id), pts: [number, number][] = [[k.x, k.y]];
  for (const t of Object.values(k.trips || {})) for (const r of t.routes) pts.push(...r);
  for (const [x, y] of pts) clearAround(p, x, y, 50, mine); };

test('the build exports where each camp travels: road routes both ways, the short sortie, and who raids instead', () => {
  const k = camp('kragmaw'); assert.ok(k.trips && k.trips.patrol, 'Kragmaw patrols'); assert.ok(k.trips!.patrol.routes.length >= 1 && k.trips!.patrol.routes[0].length >= 2, 'down a road, a waypoint every 22 m');
  for (const r of k.trips!.patrol.routes) for (const [x, y] of r) assert.ok(stand(x, y), 'every waypoint is standable: ' + x + ',' + y);
  assert.ok(camp('barrows').trips!.haunt.routes.length >= 1, 'the Barrows dead walk the road'); assert.equal(camp('barrows').trips!.haunt.short, null, 'and nowhere else');
  assert.ok(camp('cutpurse').trips!.lurk, 'Cutpurse Hollow lies in wait'); assert.equal(camp('cutpurse').trips!.lurk.wait, 60);
  assert.equal(camp('brigands').raids, true, 'Brigand’s Rest raids instead (src/ambush.js)');
  assert.ok(camp('scalemire').trips!.patrol, 'Scalemire’s lizardmen patrol');
  assert.equal(camp('greywolf').trips, undefined, 'a pack hunts: its grounds come from the prey spawners');
  assert.deepEqual(DATA.species.dire_wolf.prey, ['deer', 'hare', 'boar']); assert.equal(DATA.species.orc.sortie!.kind, 'patrol'); assert.equal(DATA.species.skeleton.sortie!.night, true);
});

test('far from everyone, Kragmaw’s patrol walks down its road and back at the game’s pace, then its members are their own again', () => {
  const { w, p } = world(12); const k = camp('kragmaw'); quietRoad(p, 'kragmaw'); sendNow(p, 'kragmaw'); run(w, 1.1);
  const tr = p.trips.get('kragmaw'); assert.ok(tr, 'a trip went out'); assert.equal(tr!.kind, 'patrol'); assert.equal(p.stats.patrols, 1);
  const L = tr!.leader, members = [...tr!.was.keys()]; assert.equal(members.length, 2, 'two orcs (ecology.js sortie size)'); assert.ok(members.every(o => o.trip === tr));
  assert.equal(members.find(o => o !== L)!.leader, L, 'the other follows the leader');
  const far = tr!.pts[tr!.pts.length - 1]; let best = Infinity, out = 0;
  for (let s = 0; s < 900 && p.trips.get('kragmaw') === tr; s += 5) { run(w, 5); if (!L.dead) { best = Math.min(best, Math.hypot(L.s.x - far.x, L.s.y - far.y)); out = Math.max(out, Math.hypot(L.s.x - k.x, L.s.y - k.y)); } }
  assert.ok(out > 40, 'it left the camp: ' + out.toFixed(1) + ' m');
  if (p.stats.tripsFallen === 0) {
    assert.ok(best < 1, 'it reached the far end of the road');
    assert.equal(p.trips.get('kragmaw'), undefined, 'the trip ended'); assert.equal(p.stats.tripsHome, 1);
    assert.ok(Math.hypot(L.s.x - L.home.x, L.s.y - L.home.y) < 3, 'the leader is home');
    for (const o of members) assert.equal(o.trip, undefined);
  }
  const pace = DATA.species.orc.speed * .55 * MV.MOVE_SCALE, legs = tr!.pts.reduce((a, q, i) => a + (i ? Math.hypot(q.x - tr!.pts[i - 1].x, q.y - tr!.pts[i - 1].y) : 0), 0);
  assert.ok(legs / pace > 20, 'a real walk: ' + (legs / pace).toFixed(0) + ' s of road one way');
});

test('beside a character the patrol walks its road step by step, the other orc at its heels', () => {
  const { w, p } = world(12); const k = camp('kragmaw'); quietRoad(p, 'kragmaw'); const a = join(w, 'Scout', k.x + 6, k.y + 6); a.hidden = true; run(w, .2);
  sendNow(p, 'kragmaw'); run(w, 1.1); const tr = p.trips.get('kragmaw')!; assert.ok(tr); const L = tr.leader, o = [...tr.was.keys()].find(x => x !== L)!;
  assert.equal(L.liveTick, (p as any).ticks, 'stepped: someone is near');
  const x0 = L.s.x, y0 = L.s.y; let far = 0;
  // the leader steers straight at its waypoint and gives up on one it cannot reach after PATROL_CFG.legTime, so where the creature stream
  // happened to start it decides whether it walks at once or only after that wait: allow for the wait, then it must walk
  for (let k = 0; k < Math.ceil((SIM.PATROL_CFG.legTime + 24) / 12) + 1 && far <= 6; k++) { run(w, 12); far = Math.max(far, Math.hypot(L.s.x - x0, L.s.y - y0)); }
  assert.ok(far > 6, 'it walked: ' + far.toFixed(1) + ' m'); assert.match(L.act, /^patrol \((out|home)\)$|looking around/);
  let gap = Math.hypot(o.s.x - L.s.x, o.s.y - L.s.y); for (let t = 0; t < 6 && gap >= 6; t++) { run(w, .5); gap = Math.min(gap, Math.hypot(o.s.x - L.s.x, o.s.y - L.s.y)); }   // a step behind at a bend is still at its heels
  assert.ok(gap < 6, 'the other keeps up: ' + gap.toFixed(1) + ' m');
});

test('the dead walk only at night; a raiding camp sends no trips', () => {
  { const { w, p } = world(12); sendNow(p, 'barrows'); sendNow(p, 'brigands'); run(w, 1.1); assert.equal(p.trips.get('barrows'), undefined, 'no night walk at noon'); assert.equal(p.trips.get('brigands'), undefined, 'Brigand’s Rest raids, it never scouts'); }
  { const { w, p } = world(23); sendNow(p, 'barrows'); run(w, 1.1); const tr = p.trips.get('barrows'); assert.ok(tr, 'at night the dead walk'); assert.equal(tr!.kind, 'haunt'); assert.equal(tr!.leader.type, 'skeleton'); }
});

test('Greywolf’s pack travels to a hunting ground among the prey spawners 60 to 160 m away, and may hunt only there', () => {
  const { w, p } = world(19); const g = camp('greywolf'); sendNow(p, 'greywolf'); run(w, 1.1);   // 19:00: wolves keep the dusk and the night (by day they rest and send no hunt)
  const tr = p.trips.get('greywolf'); assert.ok(tr, 'the pack went hunting'); assert.equal(tr!.kind, 'hunt'); assert.ok(tr!.ground);
  const d = Math.hypot(tr!.ground!.x - g.x, tr!.ground!.y - g.y); assert.ok(d > 50 && d < 175, 'the ground is a journey away: ' + d.toFixed(0) + ' m');
  assert.ok(DATA.spawners.some(s => !s.camp && DATA.species.dire_wolf.prey!.includes(s.type) && Math.hypot(s.x - tr!.ground!.x, s.y - tr!.ground!.y) < 12), 'beside a prey spawner');
  assert.equal((p as any).mayHunt(tr!.leader), Math.hypot(tr!.leader.s.x - tr!.ground!.x, tr!.leader.s.y - tr!.ground!.y) < 30, 'on the way out it hunts nothing');
});

test('near a character, a hungry predator hunts prey blow by blow; the prey bolts; a kill leaves remains and the hunter feeds', () => {
  const { w, out, p } = world(12); const q = quietPatch(); const a = join(w, 'Watcher', q.x - 14, q.y); a.hidden = true; (a as any).viewing = true; (a as any).viewing = true;   // hidden: nobody goes for the watcher; viewing: it is told what it sees
  run(w, .2); clearAround(p, q.x, q.y, 40, []);
  const wolf = p.spawnAt(keyOf('dire_wolf'), q.x, q.y)!, hare = p.spawnAt(keyOf('hare'), q.x + 4, q.y)!; assert.ok(wolf && hare);
  wolf.fedAt = -1e9; hare.hp = 1;
  let saw = false; for (let i = 0; i < 400 && !hare.dead; i++) { w.step(); if (wolf.target === hare.nid) saw = true; }
  assert.ok(saw, 'the wolf went after the hare: ' + wolf.why); assert.ok(p.stats.hunts >= 1);
  assert.equal(hare.dead, true, 'and caught it'); assert.ok(out.some(e => e.k === 'tele' && e.a === wolf.nid && e.t === hare.nid), 'those near see it strike'); assert.ok(w.stats.creatureKills >= 1, 'stepped blow by blow, not settled'); assert.equal(p.stats.fightsSettled, 0);
  assert.ok([...(w as any).remains.values()].some((r: any) => r.mon === 'hare' && r.killer === DATA.species.dire_wolf.n), 'remains, credited to the wolf');
  assert.ok(wolf.feed && wolf.fedAt > 0, 'it feeds at the kill'); assert.equal(p.hungry(wolf), false);
});

test('creatures of hostile kinds fight near a character: an orc goes for a dire wolf (orcs and predators are enemies)', () => {
  const { w, p } = world(12); const q = quietPatch(); const a = join(w, 'Watcher', q.x - 14, q.y); a.hidden = true; (a as any).viewing = true;
  run(w, .2); clearAround(p, q.x, q.y, 40, []);
  const orc = p.spawnAt(DATA.spawners.find(s => s.type === 'orc')!.key, q.x, q.y)!, wolf = p.spawnAt(keyOf('dire_wolf'), q.x + 5, q.y)!;
  wolf.fedAt = p.now;   // sated: it does not hunt, but it is still the orc's enemy
  run(w, 3); assert.ok(orc.target === wolf.nid || wolf.target === orc.nid, 'they fight: ' + orc.why + ' / ' + wolf.why); assert.ok(p.stats.mvm >= 1);
  assert.equal(p.enemy(orc, wolf), true); assert.equal(p.enemy(wolf, wolf), false);
});

test('a fight between creatures far from everyone is settled at once by the game’s rules; the loser dies once, leaving remains', () => {
  const { w, out, p } = world(12); const q = quietPatch(); clearAround(p, q.x, q.y, 40, []);
  const wolf = p.spawnAt(keyOf('dire_wolf'), q.x, q.y)!, hare = p.spawnAt(keyOf('hare'), q.x + 2, q.y)!;
  wolf.state = 'stalk'; wolf.target = hare.nid; hare.state = 'flee'; hare.threat = wolf.nid; hare.fleeUntil = 99;
  const n0 = p.stats.killed; run(w, 1.1);
  assert.equal(p.stats.fightsSettled, 1, 'settled, not stepped (nobody within ' + ACTIVE_RADIUS + ' tiles)');
  if (hare.dead) {
    assert.equal(p.stats.killed, n0 + 1); assert.equal(p.creatures.has(hare), false);
    assert.ok([...(w as any).remains.values()].some((r: any) => r.mon === 'hare'), 'its remains'); assert.ok(wolf.feed, 'the wolf eats');
  } else { assert.equal(p.stats.fightFled, 1, 'or it got away'); assert.ok(Math.hypot(hare.s.x - wolf.s.x, hare.s.y - wolf.s.y) > 4, 'out of reach'); }
  assert.equal(wolf.target, 0); assert.ok(wolf.hp >= 1);
  assert.equal(out.length, 0, 'nobody was told: nobody was near');
  run(w, 1.1); assert.equal(p.stats.fightsSettled, 1, 'once');
});

test('a fight with a character in it is never settled at a distance', () => {
  const { w, p } = world(12); const q = quietPatch(); clearAround(p, q.x, q.y, 40, []);
  const wolf = p.spawnAt(keyOf('dire_wolf'), q.x, q.y)!, hare = p.spawnAt(keyOf('hare'), q.x + 2, q.y)!;
  wolf.state = 'stalk'; wolf.target = hare.nid; hare.state = 'stalk'; hare.target = 999_999;   // the hare is (somehow) after a character
  run(w, 2.2); assert.equal(p.stats.fightsSettled, 0);
});

test('trips and fights are not saved: a member saved far from home walks back after a restart; the population row keeps its packs', () => {
  const { w, p } = world(12); quietRoad(p, 'kragmaw'); sendNow(p, 'kragmaw'); run(w, 1.1); const tr = p.trips.get('kragmaw')!; assert.ok(tr);
  run(w, 60); const saved = p.pack(); const away = [...tr.was.keys()].filter(o => !o.dead && Math.hypot(o.s.x - o.home.x, o.s.y - o.home.y) > 25).map(o => o.id);
  assert.ok(away.length >= 1, 'a member is out on the road'); const { p: p2 } = world(12); p2.clear(); p2.unpack(saved, 0);
  for (const c of p2.creatures) { assert.equal(c.trip, undefined); if (away.includes(c.id)) assert.equal(c.state, 'return', c.id + ' walks home'); }
});
