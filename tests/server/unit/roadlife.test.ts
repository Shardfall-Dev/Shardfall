/* Living World part 2 online (server/src/world/roadlife.ts, shared/roadlife.js, docs/design/LIVING_WORLD_2.md): the bards stand where the
   world clock puts them (the same rule and the same roads as offline), the criers call the hour and the realm's news to those in
   earshot, the encounters come in from the exported grid with the starter grounds' rule, their beasts are never saved, and everything
   leaves once nobody can see it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import fs = require('node:fs');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, checkTownsfolk } from '../../../server/src/world/townsfolk';
import { checkRoadlife, ROAD } from '../../../server/src/world/roadlife';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const RD = FD.roadlife!;
const HOUR_MS = 300_000;   // a 120-minute day
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out, c, clock: worldClock(SIM, () => c.t), setMs: (ms: number) => { c.t = ms; } };
}
const roadOf = (w: World) => w.folk.get('realm')!.roadlife!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}

test('the export: every bard\'s road on standable ground, a crier\'s post in each town, the encounter grid and spawners; a bad file stops the boot', () => {
  const w = T.world, open = w, was = w.doors.map((d, i) => COL.doorOpen(w, i)); w.doors.forEach((d, i) => COL.setDoor(w, i, true));   // the bards walk through the inns' doors
  let n = 0;
  for (const b of RL.BARDS) b.stops.forEach((s, i) => {
    const r = RD.roads[RL.roadKey(b, i)]; assert.ok(r && r.length >= 2, 'road ' + RL.roadKey(b, i));
    const pace = RL.lengthOf(r) / (s[2] * 300) / SF.WALK;   // metres a second over the walking pace (a game hour is 300 s)
    assert.ok(pace > .3 && pace < .8, `${RL.roadKey(b, i)} walks at ${pace.toFixed(2)} × the walking pace`);
    for (let k = 1; k < r.length; k++) { const m = Math.max(1, Math.ceil(Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]) * 4)); for (let q = 0; q <= m; q++) { assert.ok(COL.canStand(open, r[k - 1][0] + (r[k][0] - r[k - 1][0]) * q / m, r[k - 1][1] + (r[k][1] - r[k - 1][1]) * q / m), RL.roadKey(b, i)); n++; } }
  });
  w.doors.forEach((d, i) => COL.setDoor(w, i, was[i])); assert.ok(n > 500, 'sampled ' + n);
  assert.ok(RL.BARDS.some(b => new Set(b.stops.map(s => RL.townOfVenue(s[0]))).size > 1), 'at least one bard walks between towns');
  for (const t of ['abeerdoom', 'mynoc', 'vespar', 'skara', 'moonglen']) assert.ok(RD.towns[t] && RD.towns[t].crier, 'a crier in ' + t);
  assert.ok(RD.grid.codes.filter(Boolean).length > 300, 'encounter cells');
  for (const t of RL.encTypes()) if (DATA.species[t]) assert.ok(DATA.spawners.some(s => s.key === 'enc:' + t && s.max === 0), 'spawner enc:' + t);
  assert.throws(() => checkRoadlife(Object.assign({}, RD, { roads: {} })), /no road/);
  assert.throws(() => checkRoadlife(Object.assign({}, RD, { grid: { w: 2, h: 2, cell: 48, codes: [1] } })), /grid/);
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'townsfolk.json'), 'utf8')); delete raw.roadlife; assert.equal(checkTownsfolk(raw).roadlife, null);   // an older export: no bards, criers or encounters
});

test('the bards stand where the clock says, at a venue or on the road, with nobody watching; seen, they walk', () => {
  const W0 = world(10); W0.w.openRealm('realm'); const rl = roadOf(W0.w);
  assert.equal(rl.bards.length, RL.BARDS.length); assert.ok(rl.criers.length >= 6);
  const expect = (b: (typeof RL.BARDS)[number], h: number) => { const at = RL.bardAt(b, h); return at.phase === 'play' ? RD.venues[at.venue]! : (({ x, y }) => [x, y])(RL.along(RD.roads[RL.roadKey(b, at.i)], at.f)!); };
  for (let k = 0; k < 40; k++) {
    W0.setMs(clockAt(10) + k * 37_000); W0.w.step(); const h = RL.absHours(W0.clock.day!(), W0.clock.hour());
    for (const B of rl.bards) { const e = expect(B.b, h); assert.ok(Math.hypot(B.f.s.x - e[0], B.f.s.y - e[1]) < .3, `${B.b.id} at ${B.f.s.x},${B.f.s.y}, the clock says ${e}`); }
  }
  /* Elsbet walks the cart road: find an hour on it, watch her from beside it, and see her move at a walk */
  const el = rl.bards.find(B => B.b.id === 'elsbet')!; let ms = clockAt(10);
  for (let k = 0; k < 400; k++) { const c = worldClock(SIM, () => ms), at = RL.bardAt(el.b, RL.absHours(c.day!(), c.hour())); if (at.phase === 'road' && at.i === 1 && at.f > .2 && at.f < .6) break; ms += 30_000; }
  W0.setMs(ms); W0.w.step(); const x0 = el.f.s.x, y0 = el.f.s.y, near = COL.nearestStand(T.world, x0 + 3, y0 + 3, 8)!; const me = join(W0.w, near.x, near.y);
  steps(W0.w, 2); assert.ok(W0.out.some(m => m[0] === me && m[1] === 'actor.enter' && m[2].nid === el.f.nid && m[2].role === 'bard' && m[2].act === 'walk'), 'the walking bard is announced');
  for (let i = 0; i < 40; i++) { W0.setMs(ms + i * 50); W0.w.step(); }
  const moved = Math.hypot(el.f.s.x - x0, el.f.s.y - y0); assert.ok(moved > 2 && moved < 8, 'walked ' + moved.toFixed(2) + ' m in 2 s'); assert.ok(el.f.speed > 0);
});

test('a crier calls the hour and the realm\'s news to those in earshot, and nothing to nobody', () => {
  const W0 = world(13); W0.w.openRealm('realm'); const rl = roadOf(W0.w), cr = rl.criers.find(C => C.town === 'abeerdoom')!;
  steps(W0.w, 20 * 50); assert.equal(rl.stats.calls, 0, 'nobody in earshot, no calls');
  const near = COL.nearestStand(T.world, cr.f.s.x + 4, cr.f.s.y + 2, 6)!; const me = join(W0.w, near.x, near.y);
  W0.w.event('realm', 500, 500, { k: 'camp', ph: 'cleared', camp: 'kragmaw', name: 'Kragmaw' });
  W0.w.event('realm', 500, 500, { k: 'death', t: 1, name: DATA.species.hollow_mother ? DATA.species.hollow_mother.n : 'nobody' });
  assert.ok(rl.news.some(n => n.k === 'camp' && n.camp === 'Kragmaw'), 'a cleared camp is news');
  if (DATA.species.hollow_mother) assert.ok(rl.news.some(n => n.k === 'boss'), 'a slain boss is news');
  const said = () => W0.out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === cr.f.nid && m[2].say).map(m => m[2].say as string);
  for (let i = 0; i < 20 * 40 * 7; i++) { W0.setMs(clockAt(13) + i * 50); W0.w.step(); }
  const lines = said(); assert.ok(lines.length >= 5, 'calls ' + lines.length);
  assert.ok(lines.some(l => /^Oyez! .*Abeerdoom/.test(l)), 'the hour: ' + lines.join(' | '));
  assert.ok(lines.some(l => /Kragmaw|has fallen/.test(l)), 'the news: ' + lines.join(' | '));
});

test('encounters: rolled from the grid, people walk to town and talk, beasts are passing creatures never saved; all leave unseen', () => {
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w), g = RD.grid;
  /* a far, non-starter cell with open ground in its middle */
  let cell: number[] | null = null;
  for (let i = 0; i < g.codes.length && !cell; i++) { const c = RL.decode(g.codes[i]); if (!c || c.starter || c.band < 2) continue; const x = (i % g.w) * 48 + 24, y = Math.floor(i / g.w) * 48 + 24, s = COL.nearestStand(T.world, x, y, 6); if (s && !W0.w.populations.get('realm')!.prot(s.x, s.y)) cell = [i % g.w, Math.floor(i / g.w), s.x, s.y, g.codes[i]]; }
  assert.ok(cell); const [cx, cy, x, y, code] = cell!; const me = join(W0.w, x, y);
  const want = (kind: string) => { for (let s = 0; s < 5000; s++) { const r = RL.encRoll(code, cx, cy, s); if (r && r.kind === kind) return r; } throw new Error('no ' + kind); };
  const E1 = rl.start(want('pilgrims'), { x, y })!; assert.ok(E1 && E1.members.length >= 2 && E1.members.every(m => m.f));
  const E2 = rl.start(want('bandits'), { x, y })!; assert.ok(E2 && E2.members.length >= 2 && E2.members.every(m => m.c && m.c.passing && m.c.d.n));
  const pop = W0.w.populations.get('realm')!; const saved = JSON.stringify(pop.pack());
  for (const m of E2.members) assert.ok(!saved.includes('"' + m.c!.id + '"'), 'an encounter\'s beast is not saved');
  assert.ok(rl.news.some(n => n.k === 'enc' && n.what === 'brigands'), 'brigands on the road are news');
  const goal = E1.goal!, d0 = Math.hypot(E1.members[0].f!.s.x - goal[0], E1.members[0].f!.s.y - goal[1]);
  for (let i = 0; i < 20 * 30; i++) W0.w.step();
  const f0 = E1.members[0].f!; assert.ok(Math.hypot(f0.s.x - goal[0], f0.s.y - goal[1]) < d0 - 5, 'the pilgrims walk towards the shrine'); assert.ok(COL.canStand(W0.w.worldOf('realm'), f0.s.x, f0.s.y));
  assert.ok(W0.out.some(m => m[0] === me && m[1] === 'actor.enter' && m[2].nid === f0.nid && m[2].role === 'pilgrim'), 'the pilgrims are announced');
  /* the character goes far away, the time runs out: the pilgrims and any brigand not on someone leave */
  W0.w.remove('Wren');
  for (const E of rl.enc) E.t0 -= RL.ENC.life + 1;
  for (const E of [E2]) for (const m of E.members) if (m.c) { m.c.state = 'idle'; m.c.target = 0 as any; }
  steps(W0.w, 3);
  assert.ok(!rl.enc.includes(E1) && !rl.bodies.includes(f0), 'the pilgrims are gone');
  assert.ok(!rl.enc.includes(E2) && E2.members.every(m => !pop.byNid.has(m.c!.nid)), 'the brigands are gone');
});

test('the starter grounds roll only the peaceful kinds and single starter-fair beasts; the roll is the same for the same cell and slot', () => {
  for (const band of [1, 2, 3]) for (const kind of RL.KINDS) for (let s = 0; s < 400; s++) {
    const r = RL.encRoll(RL.code(band, kind, true), 7, 9, s); if (!r) continue;
    assert.notEqual(r.kind, 'bandits');
    if (r.kind === 'pack') { assert.equal(r.beasts!.length, 1); assert.equal(r.beasts![0][1], 1); assert.ok(RL.STARTER_FAIR.includes(r.beasts![0][0])); }
  }
  assert.deepEqual(RL.encRoll(RL.code(2, 'forest', false), 3, 4, 77), RL.encRoll(RL.code(2, 'forest', false), 3, 4, 77));
  assert.equal(RL.encRoll(0, 3, 4, 77), null);
});

test('tick cost: encounters a character can see stay past their time without asking the realm every tick for every member (soak 2026-12-12)', () => {
  /* The 2-hour soak's tick doubled over the first hour: encounters next to idle characters stay (nobody may watch one vanish), fill
     up to the cap, and each one used to list every character and ask who could see each member every tick, a cost of encounters ×
     characters that grew all hour. Now the characters are listed once a tick and an old encounter's leave test runs every
     ROAD.leaveEvery ticks. */
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w), g = RD.grid;
  let cell: number[] | null = null;
  for (let i = 0; i < g.codes.length && !cell; i++) { const c = RL.decode(g.codes[i]); if (!c || c.starter || c.band < 2) continue; const x = (i % g.w) * 48 + 24, y = Math.floor(i / g.w) * 48 + 24, s = COL.nearestStand(T.world, x, y, 6); if (s && !W0.w.populations.get('realm')!.prot(s.x, s.y)) cell = [i % g.w, Math.floor(i / g.w), s.x, s.y, g.codes[i]]; }
  const [cx, cy, x, y, code] = cell!; join(W0.w, x, y); for (let k = 0; k < 6; k++) join(W0.w, x + 2 + k, y, 'Idle' + k);
  const kinds: string[] = [];
  for (let s = 0; s < 5000 && rl.enc.length < 6; s++) { const r = RL.encRoll(code, cx, cy, s); if (r && r.people && !kinds.includes(r.kind + s % 3)) { kinds.push(r.kind + s % 3); rl.start(r, { x, y }); } }
  assert.ok(rl.enc.length >= 3, 'encounters started: ' + rl.enc.length);
  for (const E of rl.enc) { E.t0 -= RL.ENC.life + 1; E.walk = false; }   // over their time, standing beside the characters
  const host = (rl as any).host; let chars = 0, seen = 0; const c0 = host.chars, s0 = host.seen;
  host.chars = (r: string) => { chars++; return c0(r); }; host.seen = (r: string, px: number, py: number) => { seen++; return s0(r, px, py); };
  const n = rl.enc.length, members = rl.enc.reduce((a, E) => a + E.members.length, 0), TK = 200;
  steps(W0.w, TK);
  assert.equal(rl.enc.length, n, 'seen encounters stay');
  assert.ok(chars <= TK + TK / 20 + 2, `the characters are listed once a tick for every encounter (${chars} lists in ${TK} ticks)`);   // + the once-a-second roll
  assert.ok(seen <= members * Math.ceil(TK / ROAD.leaveEvery) + members, `who can see a member is asked every ${ROAD.leaveEvery} ticks, not every tick (${seen} asks, ${members} members, ${TK} ticks)`);
  for (const id of ['Wren', 'Idle0', 'Idle1', 'Idle2', 'Idle3', 'Idle4', 'Idle5']) W0.w.remove(id);
  steps(W0.w, ROAD.leaveEvery + 1);
  assert.equal(rl.enc.length, 0, 'unseen, they all go within a leave test');
});

test('a character who stands still has at most ROAD.cap encounters about them, as offline, however many slots go by (soak 2026-12-12)', () => {
  /* The soak's encounters stayed beside idle characters (seen) and new ones kept coming slot after slot until the realm's cap
     (3 for every 4 characters): hundreds of extra bodies in view by the hour, and the interest scan grew with them. */
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w), g = RD.grid;
  let cell: number[] | null = null;
  for (let i = 0; i < g.codes.length && !cell; i++) { const c = RL.decode(g.codes[i]); if (!c || c.starter || c.band < 2) continue; const x = (i % g.w) * 48 + 24, y = Math.floor(i / g.w) * 48 + 24, s = COL.nearestStand(T.world, x, y, 6); if (s && !W0.w.populations.get('realm')!.prot(s.x, s.y)) cell = [i % g.w, Math.floor(i / g.w), s.x, s.y, g.codes[i]]; }
  const [, , x, y] = cell!; for (let k = 0; k < 12; k++) join(W0.w, x + (k % 4) * .8, y + Math.floor(k / 4) * .8, 'Idle' + k);   // the realm's cap is 9 encounters
  const w = W0.w as any; let most = 0;
  for (let k = 0; k < 120; k++) { w.tick += Math.round(RL.ENC.slot / MV.STEP); rl.think(); most = Math.max(most, rl.around(x, y)); }
  assert.ok(rl.stats.encounters >= ROAD.cap, 'encounters came: ' + rl.stats.encounters);
  assert.ok(most <= ROAD.cap && rl.enc.length <= ROAD.cap, `at most ${ROAD.cap} about them (most ${most}, ${rl.enc.length} in the realm)`);
});

test('the passers-by walk on a path, not straight: pilgrims in and round Abeerdoom\'s cemetery reach the shrine (owner\'s report 2026-12-14)', () => {
  /* walking straight with a sidestep (RL.stepToward) they pressed against the cemetery's iron fence for good */
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w), shrine = RD.towns.abeerdoom.shrine, me = join(W0.w, 320, 840);
  const starts: Spot2[] = [[298, 814], [330, 860], [324, 800], [286, 840]], wd = W0.w.worldOf('realm');
  const E = rl.start({ kind: 'pilgrims', seed: 'fence', ang: 0, people: { role: 'pilgrim', tag: 'pilgrim', names: starts.map((_, i) => 'Brother ' + i) } } as any, { x: 320, y: 840 })!;
  assert.ok(E && E.members.length === starts.length); E.town = 'abeerdoom'; E.goal = shrine; E.walk = true;
  E.members.forEach((m, i) => { assert.ok(COL.canStand(wd, starts[i][0], starts[i][1]), 'start ' + starts[i]); m.f!.s.x = starts[i][0]; m.f!.s.y = starts[i][1]; });
  const goalOf = (i: number) => [shrine[0] + (i % 2 ? .9 : -.9) * i, shrine[1] + .7 * i];
  for (let k = 0; k < 20 * 300; k++) { E.t0 = W0.c.t; const f = E.members[0].f!; me.s.x = f.s.x + 2; me.s.y = f.s.y; W0.w.step(); W0.setMs(W0.c.t + 50); }
  E.members.forEach((m, i) => { const g = goalOf(i), d = Math.hypot(m.f!.s.x - g[0], m.f!.s.y - g[1]); assert.ok(d < 4, `pilgrim ${i} from ${starts[i]} is ${d.toFixed(1)} m from the shrine (at ${m.f!.s.x.toFixed(1)}, ${m.f!.s.y.toFixed(1)})`); });
  assert.ok(rl.stats.searches > 0, 'they searched for a way');
});
test('passers-by go to a town they can walk to: pilgrims on the mainland north of Brackenwold never head for its island shrine (2026-12-14)', () => {
  /* Brackenwold stands on an island; by the crow's flight its shrine was the nearest from the mainland across the strait, and the
     pilgrims sent there found no route, three tries, and stood */
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w); join(W0.w, 821, 760);
  for (let k = 0; k < 600; k++) { W0.w.step(); W0.setMs(W0.c.t + 50); }   // the lands, a slice a tick
  for (const [x, y] of [[765, 790], [821, 786], [868, 790]]) {
    const E = rl.start({ kind: 'pilgrims', seed: 'strait' + x, ang: -Math.PI / 2, people: { role: 'pilgrim', tag: 'pilgrim', names: ['Brother Hew'] } } as any, { x, y })!;
    assert.ok(E, 'an encounter north of the strait'); const f = E.members[0].f!;
    assert.ok(f.s.y < 800, 'on the mainland: ' + f.s.x.toFixed(0) + ',' + f.s.y.toFixed(0));
    assert.notEqual(E.town, 'skara', 'not bound for Brackenwold across the water, from ' + x + ',' + y);
    assert.ok(E.town && RD.towns[E.town], 'bound for a town: ' + E.town);
  }
});
test('crowds online: two parties of pilgrims meeting head on step round each other and both get there (2026-12-14)', () => {
  const W0 = world(11); W0.w.openRealm('realm'); const rl = roadOf(W0.w), wd = W0.w.worldOf('realm');
  let o: Spot2 | null = null;   // open ground 16 x 4 away from town (the same search as the creature crowd test, on the realm's ground)
  for (let y = 420; y < 1400 && !o; y += 9) for (let x = 640; x < 2500 && !o; x += 11) { let ok = true; for (let dy = -3; dy <= 3 && ok; dy += .5) for (let dx = -9; dx <= 9 && ok; dx += .5) ok = COL.canStand(wd, x + dx, y + dy) && rl['host'].wild('realm', x + dx, y + dy); if (ok) o = [x + .5, y + .5]; }
  assert.ok(o, 'open wild ground'); const me = join(W0.w, o![0], o![1] - 20);
  const mk = (x: number, y: number, gx: number, seed: string) => { const E = rl.start({ kind: 'pilgrims', seed, ang: 0, people: { role: 'pilgrim', tag: 'pilgrim', names: ['A', 'B', 'C'] } } as any, { x, y })!;
    E.walk = true; E.goal = [gx, y]; E.members.forEach((m, i) => { m.f!.s.x = x; m.f!.s.y = y + (i - 1) * .9; }); return E; };
  const A = mk(o![0] - 7, o![1], o![0] + 7, 'ha'), B = mk(o![0] + 7, o![1] + .3, o![0] - 7, 'hb');
  let closest = 99;
  for (let k = 0; k < 20 * 20; k++) { A.t0 = B.t0 = W0.c.t; me.s.x = o![0]; me.s.y = o![1] - 20; W0.w.step(); W0.setMs(W0.c.t + 50);
    for (const a of A.members) for (const b of B.members) closest = Math.min(closest, Math.hypot(a.f!.s.x - b.f!.s.x, a.f!.s.y - b.f!.s.y)); }
  const there = (E: typeof A) => E.members.filter(m => Math.hypot(m.f!.s.x - (E.goal![0] + (m.i % 2 ? .9 : -.9) * m.i), m.f!.s.y - (E.goal![1] + .7 * m.i)) < 1.5).length;
  assert.ok(closest > .42, 'nobody walked through anyone: ' + closest.toFixed(2) + ' m at closest');
  assert.equal(there(A) + there(B), 6, 'all six there');
});
type Spot2 = [number, number];

test('the crier\'s words: the nearest hour, and a ship or a beast opens its sentence with a capital (2026-12-27)', () => {
  const nm = (t: string) => t;
  assert.match(RL.hourCall(8.9, 'Vespar'), /^Oyez! Nine o'clock/); assert.match(RL.hourCall(9.1, 'Vespar'), /^Oyez! Nine o'clock/); assert.match(RL.hourCall(23.8, 'Vespar'), /^Oyez! Midnight/);
  assert.match(RL.shipLine('quay', 9.5)!, /! The Saltwind from/); assert.match(RL.shipLine('quay', 11.5)!, /^The Saltwind is in/);
  assert.match(RL.newsLine({ k: 'boss', boss: 'the Slate Warden', t: 1 }, nm)!, /^Hear ye! The Slate Warden has fallen/);
  const said = (town: string) => { const o = new Set<string>(); for (let k = 0; k < 600; k++) o.add(RL.crierLine(town, nm, 12, 12, k * RL.CRY.every, [])!); return [...o].join(' '); };
  assert.match(said('vespar'), /Rooms to let at the inn/); assert.doesNotMatch(said('southwatch'), /inn|order of the watch/, 'Southwatch has neither an inn nor a watch');
});
