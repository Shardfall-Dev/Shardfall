/* MP-04-02, townsfolk online (server/src/world/townsfolk.ts, docs/server/TOWNSFOLK.md): the build's townsfolk with a daily routine
   stand where the world clock says while nobody is near (the nobody-online test: time passes, they move by their schedule, a
   restart puts them back where the clock says), and walk there on a path, through doors, when somebody can see them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, checkTownsfolk, FOLK, type Folk } from '../../../server/src/world/townsfolk';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const HOUR_MS = 300_000;   // a 120-minute day
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out, c, setHour: (h: number) => { c.t = clockAt(h); } };
}
const folkOf = (w: World) => w.folk.get('realm')!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
function hero() {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
function join(w: World, x: number, y: number) {
  const ch = hero();
  return w.add({ characterId: 'Wren', accountId: 'acc', realmId: 'realm', info: { characterId: 'Wren', name: 'Wren', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
/* where the schedule puts f at this hour (the block's spots) */
const spotsAt = (f: Folk, hour: number) => { const b = SIM.scheduleAt(f.d.blocks, hour)!; return f.d.blocks[b.i][3]; };
const atOneOf = (f: Folk, spots: number[][], r = FOLK.there) => spots.some(([x, y]) => Math.hypot(f.s.x - x, f.s.y - y) <= r);

test('the export: every scheduled townsperson, each block of the day on standable ground; a bad file stops the boot', () => {
  assert.ok(FD.people.length >= 60, 'townsfolk ' + FD.people.length);
  for (const town of ['vespar', 'mynoc', 'skara', 'moonglen', 'abeerdoom']) assert.ok(FD.people.some(f => f.town === town), town);
  for (const f of FD.people) {
    assert.ok(/^npc:/.test(f.id), f.id);
    let cover = 0; for (const b of f.blocks) { cover += ((b[1] - b[0]) % 24 + 24) % 24; for (const [x, y] of b[3]) assert.ok(COL.canStand(T.world, x, y), f.id + ' ' + b[2] + ' at ' + x + ',' + y); }
    assert.ok(Math.abs(cover - 24) < .05, f.id + ' has a whole day (' + cover + ' h)');
  }
  const keeperNames = new Set((require(path.join(ROOT, 'server', 'data', 'economy.json')).posts as any[]).map(p => p.name));
  assert.ok(!FD.people.some(f => keeperNames.has(f.name)), 'nobody who keeps a counter online walks away from it');
  const bad = JSON.parse(JSON.stringify({ format: 1, world: FD.world, people: FD.people.slice(0, 2) }));
  bad.people[1].blocks[0][3] = [];
  assert.throws(() => checkTownsfolk(bad), /bad block/);
  assert.throws(() => checkTownsfolk({ format: 1, people: [FD.people[0], FD.people[0]] }), /bad person/);
});

test('nobody online: everyone stands where the clock says, and moves on by the schedule as the hours pass', () => {
  const { w, setHour } = world(10); w.openRealm('realm');
  const T0 = folkOf(w); assert.equal(T0.list.length, FD.people.length); assert.equal(w.stats.townsfolk, FD.people.length);
  for (const f of T0.list) assert.ok(atOneOf(f, spotsAt(f, 10)), f.d.id + ' at ten');
  for (const hour of [13.2, 18.5, 23.4, 3, 7.1]) {
    setHour(hour); steps(w, FOLK.thinkTicks + 1);
    for (const f of T0.list) { assert.ok(atOneOf(f, spotsAt(f, hour)), f.d.id + ' at ' + hour); assert.equal(f.act, f.d.blocks[SIM.scheduleAt(f.d.blocks, hour)!.i][2]); assert.equal(f.goal, null); }
  }
  assert.equal(T0.stats.walks, 0, 'with nobody to see them, nobody walks');
  const asleep = T0.list.filter(f => f.act === 'sleep').length; setHour(2); steps(w, FOLK.thinkTicks + 1);
  assert.ok(T0.list.filter(f => f.act === 'sleep').length > T0.list.length / 2, 'most are asleep at two in the morning (' + asleep + ' at seven)');
});

test('a restart puts everyone back where the clock says: nothing to save, nothing to catch up', () => {
  const a = world(15.5); a.w.openRealm('realm'); a.setHour(19.25); steps(a.w, FOLK.thinkTicks + 1);
  const b = world(19.25); b.w.openRealm('realm');
  const byId = new Map(folkOf(b.w).list.map(f => [f.d.id, f]));
  for (const f of folkOf(a.w).list) { const g = byId.get(f.d.id)!; assert.equal(g.act, f.act, f.d.id); assert.equal(g.bi, f.bi, f.d.id);
    if (f.d.blocks[f.bi][3].length === 1) assert.ok(Math.hypot(g.s.x - f.s.x, g.s.y - f.s.y) < .01, f.d.id + ' stands in the same place'); }
});

/* a townsperson, a block boundary and a character placed to see the start of the walk */
function walker(minD = 8, maxD = 30) {
  for (const d of FD.people) for (let i = 0; i < d.blocks.length; i++) {
    const a = d.blocks[i], b = d.blocks[(i + 1) % d.blocks.length]; if (a[3].length !== 1 || b[3].length !== 1) continue;
    const [x0, y0] = a[3][0], [x1, y1] = b[3][0], dd = Math.hypot(x1 - x0, y1 - y0);
    if (dd >= minD && dd <= maxD && b[2] !== a[2]) return { d, from: (a[0] + (((a[1] - a[0]) % 24 + 24) % 24) / 2) % 24, to: b[0] + .05, a: [x0, y0], b: [x1, y1] };
  }
  throw new Error('no walk found');
}

test('seen: the townsperson walks to the next block on foot, on standable ground, and is shown as walking, then at work', () => {
  const k = walker(); const { w, out, setHour } = world(k.from); w.openRealm('realm');
  const f = folkOf(w).list.find(o => o.d.id === k.d.id)!; assert.ok(Math.hypot(f.s.x - k.a[0], f.s.y - k.a[1]) < .6);
  const near = COL.nearestStand(T.world, k.a[0] + 3, k.a[1] + 3, 6)!; const me = join(w, near.x, near.y);
  steps(w, 2); const enter = out.find(m => m[0] === me && m[1] === 'actor.enter' && m[2].nid === f.nid);
  assert.ok(enter, 'the townsperson is announced'); assert.equal(enter![2].kind, 'folk'); assert.equal(enter![2].id, k.d.id); assert.equal(enter![2].name, k.d.name);
  setHour(k.to); let walked = 0, saw: string[] = [];
  for (let t = 0; t < 20 * 90 && (f.goal || !walked); t++) {
    w.step(); const rw = w.worldOf('realm'); if (f.goal) { walked++; assert.ok(COL.canStand(rw, f.s.x, f.s.y), 'standing at ' + f.s.x + ',' + f.s.y); }
  }
  for (const m of out) if (m[0] === me && m[1] === 'folk' && m[2].nid === f.nid) saw.push(m[2].doing);
  assert.ok(walked > 20, 'it walked (' + walked + ' ticks)'); assert.equal(f.goal, null, 'and arrived');
  assert.ok(Math.hypot(f.s.x - k.b[0], f.s.y - k.b[1]) < FOLK.there + .1, 'at ' + k.b + ', not ' + [f.s.x, f.s.y]);
  assert.equal(saw[0], 'walk'); assert.equal(saw[saw.length - 1], k.d.blocks[SIM.scheduleAt(k.d.blocks, k.to)!.i][2]);
  assert.ok(out.some(m => m[0] === me && m[1] === 'state' && m[2].moves.some((r: number[]) => r[0] === f.nid)), 'its steps are sent like anyone else\'s');
});

test('a walker nobody can see any more is simply there; a walker shut out by doors opens them and closes them behind', () => {
  const k = walker(); const { w, setHour } = world(k.from); w.openRealm('realm');
  const f = folkOf(w).list.find(o => o.d.id === k.d.id)!; const near = COL.nearestStand(T.world, k.a[0] + 3, k.a[1] + 3, 6)!; const me = join(w, near.x, near.y);
  setHour(k.to); steps(w, FOLK.thinkTicks + 1); assert.ok(f.goal, 'it set off on foot');
  w.remove('Wren');
  steps(w, FOLK.thinkTicks + 1); assert.equal(f.goal, null); assert.ok(Math.hypot(f.s.x - k.b[0], f.s.y - k.b[1]) < .6, 'there');
  assert.ok(me);
  // doors: every door in the realm shut; someone who lives behind one walks out under a watching eye
  const { w: w2, out: out2, setHour: set2 } = world(5);
  w2.openRealm('realm'); const rw = w2.worldOf('realm'); for (let i = 0; i < rw.doors.length; i++) COL.setDoor(rw, i, false);
  const people = folkOf(w2).list; let tried = 0, opened = false;
  for (const p of people) {
    const homeB = p.d.blocks.findIndex(b => b[2] === 'home' && b[3].length === 1), next = p.d.blocks[(homeB + 1) % p.d.blocks.length];
    if (homeB < 0 || next[3].length !== 1) continue;
    const [hx, hy] = p.d.blocks[homeB][3][0], [nx, ny] = next[3][0]; if (Math.hypot(nx - hx, ny - hy) > 40) continue;
    let door = -1; for (let i = 0; i < rw.doors.length; i++) { const [mx, my] = COL.doorMid(rw.doors[i]); if (Math.hypot(mx - hx, my - hy) < 7) door = i; } if (door < 0) continue;
    if (++tried > 6) break;
    const hb = p.d.blocks[homeB]; set2((hb[0] + (((hb[1] - hb[0]) % 24 + 24) % 24) / 2) % 24); steps(w2, FOLK.thinkTicks + 1);
    if (Math.hypot(p.s.x - hx, p.s.y - hy) > .6) continue;
    const spot = COL.nearestStand(rw, hx + 4, hy + 4, 8); if (!spot) continue;
    w2.remove('Wren'); const me2 = join(w2, spot.x, spot.y);
    set2(next[0] + .05); const n0 = w2.stats.doors;
    for (let t = 0; t < 20 * 90 && (p.goal || t < 30); t++) w2.step();
    if (w2.stats.doors > n0 && !p.goal) { opened = true; assert.ok(out2.some(m => m[0] === me2 && m[1] === 'door' && m[2].by === p.nid && m[2].open), 'the realm hears the door open');
      assert.ok(Math.hypot(p.s.x - nx, p.s.y - ny) < FOLK.there + .1, p.d.id + ' got out');
      steps(w2, 40); assert.ok(out2.some(m => m[0] === me2 && m[1] === 'door' && m[2].by === p.nid && !m[2].open), 'and close behind'); break; }
  }
  assert.ok(opened, 'someone walked out through a shut door (' + tried + ' tried)');
});

test('the townsfolk cost little: a realm with nobody near them, and a watcher in Abeerdoom through a whole day', () => {
  const { w, setHour } = world(5.5); w.openRealm('realm'); const F = folkOf(w);
  let t0 = performance.now(); steps(w, 400); const idle = (performance.now() - t0) / 400;
  assert.ok(idle < 2, 'an empty realm: ' + idle.toFixed(3) + ' ms a tick');
  const ab = F.list.filter(f => f.d.town === 'abeerdoom'), cx = ab.reduce((a, f) => a + f.d.home[0], 0) / ab.length, cy = ab.reduce((a, f) => a + f.d.home[1], 0) / ab.length;
  const p = COL.nearestStand(T.world, cx, cy, 20)!; join(w, p.x, p.y);
  let n = 0, worst = 0; t0 = performance.now();
  for (let h = 5.5; h < 23; h += .25) { setHour(h); for (let i = 0; i < 60; i++) { const a = performance.now(); w.step(); worst = Math.max(worst, performance.now() - a); n++; } }
  const avg = (performance.now() - t0) / n;
  assert.ok(F.stats.walks > 5, 'people walked past the watcher (' + F.stats.walks + ')'); assert.equal(F.stats.gaveUp, 0, 'nobody gave up a walk');
  assert.ok(avg < 3, 'a watcher in Abeerdoom: ' + avg.toFixed(3) + ' ms a tick on average'); assert.ok(worst < 40, 'and ' + worst.toFixed(1) + ' ms at worst');
});
