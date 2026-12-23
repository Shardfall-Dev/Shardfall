/* What a robbery leaves on the cart road (server/src/world/aftermath.ts, docs/server/ROAD_AFTERMATH.md): made only by a real robbery,
   prints only as far as the robbers really got, seen by everyone near, read further by Tracking for the tracker alone, fading, saved,
   and nothing at all while the switch is off. */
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
import { Aftermath, aftermathSystem, heading, ROAD, type RaidView, type Watcher } from '../../../server/src/world/aftermath';
import { defaultSystems } from '../../../server/src/world/living';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const RD = FD.trader!.raid!;

/* ---------- alone, on an open field ---------- */
function field(way: [number, number][] = [[140, 100], [120, 100], [104, 100]]) {
  const h = { t: 1e12, raid: null as RaidView | null, list: [] as Watcher[] };
  const a = new Aftermath('realm', { wall: () => h.t, stand: () => true, raid: () => h.raid, way: () => way, watchers: () => h.list });
  const watcher = (x: number, y: number) => { const got: any[] = []; const w = { key: {}, x, y, send: (p: object) => { got.push(p); } }; h.list.push(w); return { w, got }; };
  return { a, h, watcher };
}
const rob = (i: number, took = true): RaidView => ({ phase: 'strike', members: [{ i, took }] });

test('the prints lengthen as the robbers go and stop where they stopped', () => {
  const { a, h } = field(); const raid = h.raid = rob(3);
  a.incident(100, 100, 'cart'); a.step();
  assert.equal(a.length(a.scenes[0]), 0, 'none while they fight'); assert.match(a.words(a.scenes[0]), /no trail/);
  raid.phase = 'home'; raid.members[0].i = 2; a.step(); assert.deepEqual(a.scenes[0].trail, [[104, 100]]);
  raid.members[0].i = 1; a.step(); assert.equal(a.length(a.scenes[0]), 20); assert.match(a.words(a.scenes[0]), /boot prints lead off to the east/);
  h.raid = null; a.step(); h.raid = { phase: 'home', members: [{ i: 0, took: true }] }; a.step();
  assert.equal(a.length(a.scenes[0]), 20, 'the next raid does not carry this trail on');
});
test('robbers who took nothing, or a cart wrecked with no raid about, leave no prints', () => {
  const { a, h } = field(); const raid = h.raid = rob(3, false); a.incident(100, 100, 'cart'); raid.phase = 'home'; raid.members[0].i = 0; a.step();
  assert.equal(a.length(a.scenes[0]), 0);
  const b = field(); b.a.incident(50, 50, 'body'); b.a.step(); assert.equal(b.a.length(b.a.scenes[0]), 0);
});
test('the cart lost and then its driver killed is one scene; a realm keeps only the latest few', () => {
  const { a, h } = field(); a.incident(100, 100, 'cart'); h.t += 60_000; a.incident(120, 100, 'body');
  assert.equal(a.scenes.length, 1); assert.equal(a.scenes[0].what, 'body'); assert.equal(a.scenes[0].x, 100);
  for (let i = 1; i <= 5; i++) a.incident(100 + i * 100, 100, 'cart');
  assert.equal(a.scenes.length, ROAD.keep); assert.equal(a.scenes.at(-1)!.x, 600);
});
test('everyone near sees the scene and the first prints; only the tracker sees further, and more with skill', () => {
  const { a, h, watcher } = field(); const raid = h.raid = rob(3); a.incident(100, 100, 'cart'); raid.phase = 'home'; raid.members[0].i = 0;
  const near = watcher(103, 100), other = watcher(101, 101), far = watcher(100 + ROAD.show + 60, 100); a.step();
  for (const v of [near, other]) { assert.equal(v.got.length, 1); assert.equal(v.got[0].ph, 'fresh'); assert.equal(v.got[0].p.length, 4); }
  assert.equal(far.got.length, 0);
  const reach = (v: { got: any[] }) => Math.max(...v.got.at(-1).m.map((q: number[]) => q[0]));
  assert.ok(reach(other) <= 100 + ROAD.open && reach(other) > 100 + ROAD.open - 2);
  a.step(); assert.equal(near.got.length, 1, 'told once, not every second');
  assert.match(a.read(near.w, 0)!, /east/); const novice = reach(near); assert.ok(novice > 100 + ROAD.open && novice <= 103 + ROAD.read);
  a.read(near.w, 40); assert.ok(reach(near) > novice + 15, 'a better tracker reads further');
  a.step(); assert.equal(other.got.length, 1, 'nobody else is told');
  near.w.x = 138; assert.match(a.read(near.w, 40)!, /end here/); assert.equal(reach(near) <= 140, true);
  near.w.y = 100 + ROAD.reach + 3; assert.equal(a.read(near.w, 100), null, 'not from across the field');
});
test('it weathers, then it is gone, and is taken down for those who saw it', () => {
  const { a, h, watcher } = field(); const raid = h.raid = rob(3); a.incident(100, 100, 'cart'); raid.phase = 'home'; raid.members[0].i = 0; const v = watcher(102, 100); a.step();
  a.read(v.w, 40); const fresh = v.got.at(-1).m.length;
  h.t += ROAD.old; a.step(); assert.equal(v.got.at(-1).ph, 'old'); assert.equal(v.got.at(-1).p.length, 3); assert.match(v.got.at(-1).say, /Faint boot prints/);
  a.read(v.w, 40); assert.ok(v.got.at(-1).m.length < fresh, 'old prints read half as far');
  h.t += ROAD.gone; a.step(); assert.deepEqual(v.got.at(-1), { k: 'road', id: 'r1', ph: 'gone' }); assert.equal(a.scenes.length, 0);
  const n = v.got.length; a.step(); assert.equal(v.got.length, n); assert.equal(a.read(v.w, 100), null);
});
test('walking away takes it down, coming back shows it again', () => {
  const { a, watcher } = field(); a.incident(100, 100, 'cart'); const v = watcher(100, 100); a.step(); v.w.x = 100 + ROAD.hide + 1; a.step(); assert.equal(v.got.at(-1).ph, 'gone');
  v.w.x = 100 + ROAD.show + 1; a.step(); assert.equal(v.got.length, 2); v.w.x = 110; a.step(); assert.equal(v.got.at(-1).ph, 'fresh');
});
test('saved: a restart keeps the scene, its age and its prints; downtime counts; a broken row is refused', async () => {
  const { a, h } = field(); const raid = h.raid = rob(3); a.incident(100, 100, 'body', 1); raid.phase = 'home'; raid.members[0].i = 1; a.step();
  const row = JSON.parse(JSON.stringify(aftermathSystem(() => a).snapshot()));
  const load = async (t: number, data: any = row) => { const b = field(); b.h.t = t; await aftermathSystem(() => b.a).restore({ version: 1, data } as any, 0); return b; };
  const b = await load(h.t + 60_000); assert.deepEqual(b.a.scenes, a.scenes); b.h.raid = { phase: 'home', members: [{ i: 0, took: true }] }; b.a.step(); assert.equal(b.a.length(b.a.scenes[0]), 20, 'the trail ends where the restart cut it');
  b.a.incident(900, 900, 'cart'); assert.equal(b.a.scenes[1].id, 'r2');
  assert.equal((await load(h.t + ROAD.gone)).a.scenes.length, 0);
  for (const bad of [{ v: 2, n: 0, scenes: [] }, { v: 1, n: 1, scenes: [{ ...row.scenes[0], x: null }] }, { v: 1, n: 1, scenes: [{ ...row.scenes[0], trail: [[1]] }] }]) await assert.rejects(load(h.t, bad), /road_scenes row/);
});
test('the words for a direction follow the map', () => { assert.equal(heading(1, 0), 'east'); assert.equal(heading(0, 1), 'south'); assert.equal(heading(-1, -1), 'north-west'); });

/* ---------- in the real world: Brigand's Rest robs Tobin ---------- */
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (hour - 9) * 300_000;
function world(on: boolean, seed = 5) {
  const c = { t: clockAt(10) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  w.aftermathOn = on; const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm');
  return { w, out, m: w.folk.get('realm')!.merchant!, raids: w.raidsOf('realm')! };
}
function join(w: World, x: number, y: number, id: string, skill: number) {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.tracking = Object.assign(ch.skills.tracking || { lock: 'up' }, { v: skill * 10 }); const p = COL.nearestStand(T.world, x, y, 6)!;
  w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any); return w.actors.get(id)!;
}
/* the same road, the same dice: run a robbery through to the end with nobody near */
function robbery(on: boolean, seed: number, until = 'over') {
  const o = world(on, seed), { w, m, raids } = o; raids.at = 0; for (let i = 0; i <= FOLK.thinkTicks; i++) w.step();
  m.st.d = 0; for (let i = 0; i < 20 * 40; i++) w.step();
  const pts = FD.trader!.roads['mynoc>vespar']; let best = 0, bd = Infinity, acc = 0;   // how far along his road the ambush point lies
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, L = Math.hypot(dx, dy), k = Math.max(0, Math.min(1, ((RD.spot[0] - ax) * dx + (RD.spot[1] - ay) * dy) / (L * L || 1)));
    const d = Math.hypot(ax + dx * k - RD.spot[0], ay + dy * k - RD.spot[1]); if (d < bd) { bd = d; best = acc + L * k; } acc += L; }
  m.st.d = best - 25; for (let k = 0; k < 20 * 180 && (raids.raid || !raids.stats.strikes) && !(raids.raid && raids.raid.phase === until); k++) w.step();
  return o;
}
const SEEDS = [5, 11, 23];
const robbed = SEEDS.find(s => robbery(true, s).raids.stats.robbed > 0);

test('a real robbery leaves a scene where it happened, with prints up toward the camp; examined and tracked by players', () => {
  assert.ok(robbed !== undefined, 'one of the seeds is robbed');
  const { w, out } = robbery(true, robbed!), a = w.aftermathOf('realm'); assert.equal(a.scenes.length, 1); const s = a.scenes[0];
  assert.ok(Math.hypot(s.x - RD.spot[0], s.y - RD.spot[1]) < SIM.AMB_CFG.reach + 10); assert.ok(a.length(s) > 15, 'prints: ' + a.length(s));
  const last = s.trail.at(-1)!; assert.ok(RD.path.some((p: number[]) => p[0] === last[0] && p[1] === last[1]), 'along the way they really took');
  const t = join(w, s.x, s.y, 'Tracker', 100), o = join(w, s.x + 1, s.y + 1, 'Bystander', 0); for (let i = 0; i < 25; i++) w.step();
  const road = (x: Actor) => out.filter(e => e[0] === x && e[1] === 'combat' && e[2].k === 'road').map(e => e[2]);
  assert.equal(road(o).length, 1); assert.ok(road(o)[0].say.length > 20); const seen = road(t).at(-1)!.m.length;
  (w as any).crng = () => .01;   // the Tracking check passes
  assert.equal(w.track('Tracker', { op: 'look', kind: 'people' }), null); for (let i = 0; i < 25; i++) w.step();
  assert.ok(road(t).filter(p => p.m).at(-1)!.m.length > seen, 'more prints for the tracker'); assert.equal(road(o).filter(p => p.ph !== 'gone').length, 1, 'the bystander hears nothing of it');
});
test('with nobody near, the robbers take their time home: the prints grow with them', () => {
  const o = robbery(true, robbed!, 'home'), a = o.w.aftermathOf('realm'), s = a.scenes[0], seen: number[] = [], t0 = o.w.now;
  for (let k = 0; k < 20 * 120 && o.raids.raid; k++) { o.w.step(); if (seen.at(-1) !== a.length(s)) seen.push(a.length(s)); }
  assert.ok(o.w.now - t0 > 10, 'not home at once: ' + (o.w.now - t0)); assert.ok(seen.length > 2, 'waypoint by waypoint: ' + seen);
});
test('switched off: no scene, no row, nothing sent; and the switch changes nothing else in the world', () => {
  const off = robbery(false, robbed!), on = robbery(true, robbed!);
  assert.equal(off.w.aftermaths.size, 0); assert.ok(!defaultSystems(off.w, 'realm').some(s => s.key === 'road_scenes')); assert.ok(defaultSystems(on.w, 'realm').some(s => s.key === 'road_scenes'));
  assert.equal(off.out.filter(e => e[2] && e[2].k === 'road').length, 0);
  assert.equal(on.w.dice(), off.w.dice(), 'the same dice'); assert.deepEqual(on.raids.stats, off.raids.stats); assert.deepEqual(on.m.st.cargo, off.m.st.cargo);
  const bodies = (w: World) => [...(w as any).remains.values()].map((r: any) => [r.name, r.cont.items.map((i: any) => [i.id, i.qty])]); assert.deepEqual(bodies(on.w), bodies(off.w), 'and the same goods on the ground');
});
