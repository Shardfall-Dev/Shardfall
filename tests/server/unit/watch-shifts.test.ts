/* MP-04-03c, Abeerdoom's guard shifts online (server/src/world/watch.ts shiftStep; src/abeerdoom-life.js ablGuardThink, ablResume):
   the eight patrol guards are exported with their rounds and walks; the hour alone says where they stand when nobody watches; seen,
   they walk their round point by point, and at the change of shift the relief walks from the barracks to the post, the old shift
   waits there, hands over (heard by a character close by) and walks back to rest. After a fight a guard goes back to his walk. */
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
import { SHIFT, type Guard, type Watch } from '../../../server/src/world/watch';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
/* a world whose clock reads the hour we set (the world's own tick time does not move it) */
const probe = worldClock(SIM, () => CLOCK_EPOCH_MS), sph = SIM.CLOCK.dayMinutes * 60 / 24;
const msAt = (h: number) => CLOCK_EPOCH_MS + ((((h - probe.hour()) % 24) + 24) % 24) * sph * 1000;
function world(h: number) {
  const clk = { ms: msAt(h) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clk.ms), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = (e: unknown) => { throw e; };
  w.openRealm('realm', false); w.populations.get('realm')!.clear();
  const W = w.watches.get('realm')! as Watch, shifts = W.list.filter(g => g.sh);
  return { w, out, W, shifts, setHour: (hh: number) => { clk.ms = msAt(hh); } };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
const at = (g: Guard, p: [number, number], r = 1) => Math.hypot(g.s.x - p[0], g.s.y - p[1]) < r;
const named = (shifts: Guard[], name: string) => shifts.find(g => g.name === name)!;

test('the export: eight shift guards at four sites, every leg of every round and every walk to and from rest on standable ground', () => {
  assert.deepEqual(WD.day, [6, 18]);
  assert.equal(WD.sites!.length, 4); assert.equal(WD.shifts!.length, 8);
  const ok = (l: [number, number][]) => { for (let i = 1; i < l.length; i++) { const k = Math.max(1, Math.ceil(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) * 6)); for (let j = 0; j <= k; j++) if (!COL.canStand(T.world, l[i - 1][0] + (l[i][0] - l[i - 1][0]) * j / k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * j / k)) return false; } return true; };
  for (const st of WD.sites!) {
    assert.equal(st.legs.length, st.route.length, st.id + ': a leg from every point of the round');
    st.legs.forEach((l, j) => { assert.deepEqual(l[0], st.route[j]); assert.deepEqual(l[l.length - 1], st.route[(j + 1) % st.route.length]); assert.ok(ok(l), st.id + ' leg ' + j); });
  }
  for (const sh of WD.shifts!) {
    const st = WD.sites![sh.site], p = WD.posts[sh.i];
    assert.equal(p[2], 'abeerdoom'); assert.ok(Math.hypot(p[0] - st.route[0][0], p[1] - st.route[0][1]) < 2.5, p[3] + ': his post is the round\'s first point');
    assert.deepEqual(sh.out[0], sh.rest); assert.deepEqual(sh.out[sh.out.length - 1], st.route[0]); assert.deepEqual(sh.back[0], st.route[0]); assert.deepEqual(sh.back[sh.back.length - 1], sh.rest);
    assert.ok(ok(sh.out) && ok(sh.back), p[3] + ': the walks to the post and back');
  }
  for (let s = 0; s < 4; s++) assert.deepEqual(WD.shifts!.filter(sh => sh.site === s).map(sh => sh.k).sort(), [0, 1], 'a day and a night guard at every site');
});

test('nobody watching, the hour says where they are: day shift on its round at noon, night shift at rest; and the other way at midnight', () => {
  for (const h of [12, 0]) {
    const { w, shifts } = world(h); assert.equal(shifts.length, 8);
    steps(w, 5);
    for (const g of shifts) {
      const S = g.sh!, day = S.d.k === 0, on = h === 12 ? day : !day;
      assert.equal(S.st, on ? 'on' : 'off', g.name + ' at ' + h);
      if (on) assert.ok(S.site.route.some(p => at(g, p, 1.5)), g.name + ' stands at a point of his round'); else assert.ok(at(g, S.d.rest), g.name + ' rests');
    }
  }
});

test('nobody watching, a change of shift happens at once: the night shift is on its round, the day shift at rest', () => {
  const { w, W, shifts, setHour } = world(16);
  steps(w, 5); for (const g of shifts) assert.equal(g.sh!.st, g.sh!.d.k === 0 ? 'on' : 'off');
  setHour(19); steps(w, 20 * 200);   // the old shift's hold at the post gives up after 150 s at most
  for (const g of shifts) {
    const S = g.sh!;
    if (S.d.k === 1) { assert.equal(S.st, 'on', g.name); assert.ok(S.site.route.some(p => at(g, p, 1.5)), g.name + ' on his round'); }
    else { assert.equal(S.st, 'off', g.name); assert.ok(at(g, S.d.rest), g.name + ' back at rest'); }
  }
  assert.ok(W.stats.jumps > 0); assert.equal(W.stats.doors, 0, 'nobody saw: no door was touched');
});

test('seen, a guard walks his round at the townsfolk\'s pace and stands at each point', () => {
  const { w, shifts } = world(12); const g = named(shifts, 'Watchman Perrin'), S = g.sh!;   // the Exchange Square round
  const a = join(w, 'Ann', S.site.route[S.wp][0] + 1, S.site.route[S.wp][1]); a.hp = 1e6;
  const seen: number[] = []; let maxV = 0, moving = false;
  for (let i = 0; i < 20 * 120; i++) {
    w.step(); a.s.x = g.s.x + 1; a.s.y = g.s.y; (w as any).place(a);   // she keeps beside him
    if (g.speed > 0) { moving = true; maxV = Math.max(maxV, g.speed); }
    if (!S.path && (!seen.length || seen[seen.length - 1] !== S.wp)) seen.push(S.wp);
  }
  assert.ok(moving, 'he walked'); assert.ok(seen.length >= 3, 'from point to point: ' + seen.join(' '));
  assert.ok(maxV <= SF.WALK * MV.MOVE_SCALE * SHIFT.pace + 1e-6, 'never faster than the townsfolk\'s walk: ' + maxV);
});

test('seen, the change of shift: the relief walks from rest to the post, the old shift waits there, they hand over, he walks back to rest', () => {
  const { w, out, W, shifts, setHour } = world(16);
  const day = named(shifts, 'Watchman Ulric'), night = named(shifts, 'Watchwoman Aldith'), P = day.sh!.site.route[0];
  const a = join(w, 'Bo', P[0] + 2, P[1] + 1); a.hp = 1e6;
  steps(w, 20); assert.equal(day.sh!.st, 'on'); assert.equal(night.sh!.st, 'off');
  const h0 = day.sh!.d.off, h1 = night.sh!.d.off;
  setHour((18 + Math.max(h0, h1) + .05) % 24);   // both shifts have turned over by the hour
  const rest = [night.s.x, night.s.y]; let walkedOut = false, handed = false;
  for (let i = 0; i < 20 * 400 && !handed; i++) {
    w.step();
    if ((night.sh!.st as string) === 'out' && night.sh!.path && Math.hypot(night.s.x - rest[0], night.s.y - rest[1]) > 1) walkedOut = true;
    if (W.stats.handovers) handed = true;
  }
  assert.ok(walkedOut, 'the relief walked out from rest'); assert.ok(handed, 'the shift was handed over');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'guard' && m[2].t === night.nid && /Post is mine/.test(m[2].say)), 'she heard the relief');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'guard' && m[2].t === day.nid && /All quiet at the castle gate/.test(m[2].say)), 'and the old shift');
  assert.equal(day.sh!.st as string, 'back');
  for (let i = 0; i < 20 * 120 && (day.sh!.st as string) !== 'off'; i++) w.step();
  assert.equal(day.sh!.st as string, 'off'); assert.ok(at(day, day.sh!.d.rest, 1.5), 'he is back at rest');
});

test('after a fight a shift guard goes back to the walk he was on', () => {
  const { w, shifts } = world(12); const g = named(shifts, 'Watchman Cormac'), S = g.sh!;   // the East Gate round
  const a = join(w, 'Cy', g.s.x + 1, g.s.y); a.hp = 1e6;
  for (let i = 0; i < 20 * 60 && !S.path; i++) { w.step(); a.s.x = g.s.x + 1; a.s.y = g.s.y; (w as any).place(a); }
  assert.ok(S.path, 'he set out'); const end = S.path![S.path!.length - 1];
  const p0 = { x: g.s.x, y: g.s.y };
  for (let k = 0; k < 32; k++) { const x = p0.x + Math.cos(k / 32 * Math.PI * 2) * 3, y = p0.y + Math.sin(k / 32 * Math.PI * 2) * 3; if (COL.canStand(T.world, x, y)) { g.s.x = x; g.s.y = y; break; } }
  S.strayed = true;   // as a fight leaves him
  let arrived = false;
  for (let i = 0; i < 20 * 90 && !arrived; i++) { w.step(); a.s.x = g.s.x + 1; a.s.y = g.s.y; (w as any).place(a); if (!S.path && at(g, end, 1)) arrived = true; }
  assert.ok(arrived, 'he reached the point he was walking to');
});

test('no standing guard has his post on a stop of the shift guards\' rounds: one stood inside the other (2026-12-27)', () => {
  const walkers = new Set(WD.shifts!.map(q => q.i));
  WD.posts.forEach((p, i) => { if (!walkers.has(i)) for (const st of WD.sites!) for (const q of st.route) assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) > .6, `${p[3]} at ${p[0]}, ${p[1]}`); });
});
