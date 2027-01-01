/* MP-04-02, townsfolk online (server/src/world/townsfolk.ts, docs/server/TOWNSFOLK.md): the build's townsfolk with a daily routine
   stand where the world clock says while nobody is near (the nobody-online test: time passes, they move by their schedule, a
   restart puts them back where the clock says), and walk there on a path, through doors, when somebody can see them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import FT = require('../../../shared/folktalk');
import WXR = require('../../../shared/weather');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, checkTownsfolk, FOLK, type Folk } from '../../../server/src/world/townsfolk';
import { World, type Actor } from '../../../server/src/world/world';
import { loadResources, spotAt } from '../../../server/src/world/gather';
import { cpuMs } from './timing';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const TALK = new Set(FT.all());   // 2026-12-24: small talk (folktalk.test.ts)
const HOUR_MS = 300_000;   // a 120-minute day
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
/* a moment when no town has weather worth a word: rain sends strollers under a roof (folktalk.test.ts), and the sky follows the real clock */
const FAIR = (() => { const at = Object.values(FD.shelters).filter(l => l.length).map(l => l[0]); for (let t = CLOCK_EPOCH_MS; ; t += 600_000) if (at.every(([x, y]) => FT.sky(WXR.at(t, x, y)) === '')) return t; })();
function world(hour: number, T0 = T, DATA0 = DATA) {
  const c = { t: clockAt(hour) };
  const w = new World(T0, { creatures: { data: DATA0, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD }); w.wallNow = () => FAIR;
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
/* MP-04-02c: at the block's place, or on an inn chair within reach of it (a meal or the evening's gathering) */
const placed = (f: Folk, spots: number[][]) => f.seated ? FD.seats[f.seat][0] === f.s.x && FD.seats[f.seat][1] === f.s.y && spots.some(([x, y]) => Math.abs(f.s.x - x) + Math.abs(f.s.y - y) <= FOLK.sitReach + .01) : atOneOf(f, spots);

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
  for (const f of T0.list) assert.ok(placed(f, spotsAt(f, 10)), f.d.id + ' at ten');
  for (const hour of [13.2, 18.5, 23.4, 3, 7.1]) {
    setHour(hour); steps(w, FOLK.thinkTicks + 1);
    for (const f of T0.list) { assert.ok(placed(f, spotsAt(f, hour)), f.d.id + ' at ' + hour); assert.equal(f.act, f.d.blocks[SIM.scheduleAt(f.d.blocks, hour)!.i][2]); assert.equal(f.goal, null); }
  }
  assert.equal(T0.stats.walks, 0, 'with nobody to see them, nobody walks');
  const asleep = T0.list.filter(f => f.act === 'sleep').length; setHour(2); steps(w, FOLK.thinkTicks + 1);
  assert.ok(T0.list.filter(f => f.act === 'sleep').length > T0.list.length / 2, 'most are asleep at two in the morning (' + asleep + ' at seven)');
});

test('a restart puts everyone back where the clock says: nothing to save, nothing to catch up', () => {
  const a = world(15.5); a.w.openRealm('realm'); a.setHour(19.25); steps(a.w, FOLK.thinkTicks + 1);
  const b = world(19.25); b.w.openRealm('realm'); steps(b.w, FOLK.thinkTicks + 1);   // the first look at the clock (MP-04-02c: the evening crowd takes its chairs)
  const byId = new Map(folkOf(b.w).list.map(f => [f.d.id, f]));
  for (const f of folkOf(a.w).list) { const g = byId.get(f.d.id)!; assert.equal(g.act, f.act, f.d.id); assert.equal(g.bi, f.bi, f.d.id); assert.equal(g.seat, f.seat, f.d.id + ' takes the same chair');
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
    const homeB = p.d.blocks.findIndex(b => b[2] === 'home'), next = p.d.blocks[(homeB + 1) % p.d.blocks.length];   // 2026-12-11: a standing block has stops a step or two apart (pottering); any of them counts
    if (homeB < 0 || ['wander', 'stroll', 'haul'].includes(next[2])) continue;
    const near = (spots: number[][], x: number, y: number, r: number) => spots.some(s => Math.hypot(s[0] - x, s[1] - y) < r);
    const [hx, hy] = p.d.blocks[homeB][3][0], [nx, ny] = next[3][0]; if (Math.hypot(nx - hx, ny - hy) > 40) continue;
    let door = -1; for (let i = 0; i < rw.doors.length; i++) { const [mx, my] = COL.doorMid(rw.doors[i]); if (Math.hypot(mx - hx, my - hy) < 7) door = i; } if (door < 0) continue;
    if (++tried > 6) break;
    const hb = p.d.blocks[homeB]; set2((hb[0] + (((hb[1] - hb[0]) % 24 + 24) % 24) / 2) % 24); steps(w2, FOLK.thinkTicks + 1);
    if (!near(p.d.blocks[homeB][3], p.s.x, p.s.y, .6)) continue;
    const spot = COL.nearestStand(rw, hx + 4, hy + 4, 8); if (!spot) continue;
    w2.remove('Wren'); const me2 = join(w2, spot.x, spot.y);
    set2(next[0] + .05); const n0 = w2.stats.doors;
    for (let t = 0; t < 20 * 90 && (p.goal || t < 30); t++) w2.step();
    if (w2.stats.doors > n0 && !p.goal) { opened = true; assert.ok(out2.some(m => m[0] === me2 && m[1] === 'door' && m[2].by === p.nid && m[2].open), 'the realm hears the door open');
      assert.ok(near(next[3], p.s.x, p.s.y, FOLK.there + .1), p.d.id + ' got out');
      steps(w2, 40); assert.ok(out2.some(m => m[0] === me2 && m[1] === 'door' && m[2].by === p.nid && !m[2].open), 'and close behind'); break; }
  }
  assert.ok(opened, 'someone walked out through a shut door (' + tried + ' tried)');
});

/* What a tick cost this process: the smaller of its wall time (which also counts waiting while the other unit files have the CPU) and
   its CPU time (which also counts V8's helper threads). The work of the tick itself is in both, so neither kind of noise is charged to it. */
const workMs = (fn: () => void) => { const c0 = cpuMs(), w0 = performance.now(); fn(); return Math.min(performance.now() - w0, cpuMs() - c0); };
/* The slowest of 4,200 ticks also catches the odd pause of a slow CI runner (40.6 ms on #805, 40.3 ms on #821, neither near this code).
   A tick that is really slow is slow every time the day is played, a pause is not: so a day over a budget is played again, up to
   three times, and a budget that none of the days kept fails the test. Every day starts on freshly loaded ground: searches over ground already
   looked at are cheap, and a second day on warm ground would hide a slow search. */
const DAYS = 3, COST = { idle: 2, avg: 3, worst: 40 };
function dayCost() {
  const T0 = loadTerrain(ROOT), { w, setHour } = world(5.5, T0, loadPopulation(ROOT, T0)); w.openRealm('realm'); const F = folkOf(w);
  const idle = workMs(() => steps(w, 400)) / 400;
  const ab = F.list.filter(f => f.d.town === 'abeerdoom'), cx = ab.reduce((a, f) => a + f.d.home[0], 0) / ab.length, cy = ab.reduce((a, f) => a + f.d.home[1], 0) / ab.length;
  const p = COL.nearestStand(T0.world, cx, cy, 20)!; join(w, p.x, p.y);
  let n = 0, sum = 0, worst = 0, at = 0;
  for (let h = 5.5; h < 23; h += .25) { setHour(h); for (let i = 0; i < 60; i++) { const ms = workMs(() => w.step()); sum += ms; n++; if (ms > worst) { worst = ms; at = h; } } }
  assert.ok(F.stats.walks > 5, 'people walked past the watcher (' + F.stats.walks + ')'); assert.equal(F.stats.gaveUp, 0, 'nobody gave up a walk');
  return { idle, avg: sum / n, worst, at };
}

test('the townsfolk cost little: a realm with nobody near them, and a watcher in Abeerdoom through a whole day', () => {
  const days: ReturnType<typeof dayCost>[] = []; let over = ['idle', 'avg', 'worst'] as (keyof typeof COST)[];
  while (over.length && days.length < DAYS) { const d = dayCost(); days.push(d); over = over.filter(k => d[k] >= COST[k]); }
  const said = days.map(d => `an empty realm ${d.idle.toFixed(3)} ms a tick, a watcher in Abeerdoom ${d.avg.toFixed(3)} on average and ${d.worst.toFixed(1)} at worst (hour ${d.at})`).join('; ');
  console.log('townsfolk cost:', said);
  assert.deepEqual(over, [], `over budget (${over.map(k => k + ' ' + COST[k] + ' ms').join(', ')}) on each of ${DAYS} days: ${said}`);
});

/* ---------- MP-04-02b: fear and shelter, talk lines ---------- */
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const popOf = (w: World) => w.populations.get('realm')!;
/* a townsperson at this hour with wild ground in sight within 4-10 m (a creature may stand there), and that point */
function exposed(w: World, notIn?: Set<string>) {
  const p = popOf(w);
  for (const f of folkOf(w).list) {
    if (notIn && notIn.has(f.d.id)) continue;
    for (let r = 4; r <= 10; r += 2) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, x = f.s.x + Math.cos(a) * r, y = f.s.y + Math.sin(a) * r;
      if (p.stand(x, y) && p.los(f.s.x, f.s.y, x, y)) return { f, x, y };
    }
  }
  throw new Error('nobody stands near wild ground');
}

test('the export: every town of the townsfolk has shelters on standable ground, and the game\'s lines; bad ones stop the boot', () => {
  for (const town of new Set(FD.people.map(f => f.town))) {
    assert.ok(FD.shelters[town] && FD.shelters[town].length, town + ' has shelters');
    for (const [x, y] of FD.shelters[town]) assert.ok(COL.canStand(T.world, x, y), town + ' shelter ' + x + ',' + y);
  }
  assert.deepEqual(FD.lines.shelter, ['Get inside! Something is out there!']); assert.deepEqual(FD.lines.sleep, ['Zzz…']);
  assert.ok(FD.lines.social.length >= 3 && FD.lines.eat.length >= 1);
  assert.throws(() => checkTownsfolk({ format: 1, people: FD.people.slice(0, 1), shelters: { vespar: [[1, 'x']] } }), /bad shelters/);
  assert.throws(() => checkTownsfolk({ format: 1, people: FD.people.slice(0, 1), lines: { social: [] } }), /bad lines/);
});

test('fear: a hostile creature in sight sends a townsperson to shelter; calm again, back to the hour\'s block', () => {
  const { w, setHour } = world(11); w.openRealm('realm'); const F = folkOf(w);
  const { f, x, y } = exposed(w); const blockAct = f.act;
  const bear = popOf(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(bear);
  steps(w, FOLK.thinkTicks + 1);
  assert.equal(f.act, 'shelter', f.d.id + ' shelters from the bear'); assert.equal(f.safety, 1); const n = F.stats.frights; assert.ok(n >= 1);
  assert.equal(f.goal, null, 'nobody sees: there at once');
  const h = f.d.home;
  assert.ok(Math.hypot(h[0] - f.s.x, h[1] - f.s.y) < FOLK.there || (FD.shelters[f.d.town] || []).some(([sx, sy]) => Math.hypot(sx - f.s.x, sy - f.s.y) < 1.5), 'at home or in a building of ' + f.d.town);
  steps(w, FOLK.thinkTicks * 3); assert.equal(F.stats.frights, n, 'one shout per fright, not one a second');
  bear.dead = true;
  setHour(11.05); steps(w, FOLK.thinkTicks + 1); assert.equal(f.act, 'shelter', 'still shaken three minutes later');
  setHour(11.2); steps(w, FOLK.thinkTicks + 1);
  assert.equal(f.act, f.d.blocks[SIM.scheduleAt(f.d.blocks, 11.2)!.i][2], 'calm: back to the day'); assert.ok(f.safety < FOLK.calm);
  assert.equal(blockAct, f.act);
});

test('seen: the fright is shouted overhead and the townsperson walks to shelter; a deer frightens nobody', () => {
  const { w, out } = world(11); w.openRealm('realm'); const F = folkOf(w);
  const { f, x, y } = exposed(w);
  const deer = popOf(w).spawnAt(keyOf('deer'), x, y)!; assert.ok(deer);
  const spot = COL.nearestStand(T.world, f.s.x + 2, f.s.y + 2, 6)!; const me = join(w, spot.x, spot.y);
  steps(w, FOLK.thinkTicks * 2 + 1); assert.equal(F.stats.frights, 0, 'a deer is no danger'); assert.notEqual(f.act, 'shelter');
  deer.dead = true;
  const bear = popOf(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(bear);
  steps(w, FOLK.thinkTicks + 1);
  const said = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === f.nid && m[2].say);
  assert.equal(said.length, 1, 'the shout reached the watcher'); assert.equal(said[0][2].say, FD.lines.shelter[0]);
  assert.equal(f.act, 'shelter');
  const told = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === f.nid).pop()!; assert.equal(told[2].act, 'shelter');
  assert.ok(f.goal || f.doing === 'shelter', 'on the way, or already there');
});

test('talk lines: a word at supper with company near, Zzz asleep, only in earshot', () => {
  // asleep at two in the morning, a watcher within 14 m
  const { w, out } = world(2); w.openRealm('realm'); const F = folkOf(w);
  steps(w, FOLK.thinkTicks * 30); assert.equal(F.stats.lines, 0, 'nobody to hear: nothing said');
  const sleeper = F.list.find(f => f.act === 'sleep' && f.doing === 'sleep')!; assert.ok(sleeper);
  const spot = COL.nearestStand(T.world, sleeper.s.x + 3, sleeper.s.y + 3, 8)!; const me = join(w, spot.x, spot.y);
  steps(w, 20 * 16);
  const z = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === sleeper.nid && m[2].say === 'Zzz…');
  assert.ok(z.length >= 1, 'Zzz overhead'); assert.ok(z.length <= 4, 'every seven seconds or so (' + z.length + ' in 16 s)');
  // supper or the evening's gathering: two at the same thing near each other
  let found = false;
  for (const hour of [12.5, 18.5, 19.5, 20.5, 21.5, 13.2]) {
    const s = world(hour); s.w.openRealm('realm'); const L = folkOf(s.w).list;
    const a = L.find(f => (f.act === 'social' || f.act === 'eat') && f.doing === f.act && L.some(o => o !== f && o.doing === f.act && Math.hypot(o.s.x - f.s.x, o.s.y - f.s.y) < FOLK.chatR));
    if (!a) continue;
    const p = COL.nearestStand(T.world, a.s.x + 2, a.s.y + 2, 6)!; const me2 = join(s.w, p.x, p.y);
    steps(s.w, 20 * 70);
    const lines = s.out.filter(m => m[0] === me2 && m[1] === 'folk' && m[2].say && m[2].say !== 'Zzz…');
    assert.ok(lines.length >= 1, 'a word at ' + hour);
    for (const m of lines) { const who = L.find(f => f.nid === m[2].nid)!; assert.ok((FD.lines[who.act] || []).includes(m[2].say) || TALK.has(m[2].say), m[2].say + ' is one of the game\'s ' + who.act + ' lines or its small talk'); }
    found = true; break;
  }
  assert.ok(found, 'two townsfolk at supper or the gathering near each other');
});

/* MP-04-02c: the inns' chairs (townlife.js lifeSit) */
test('the export: the inns\' chairs on standable ground, none upstairs; bad ones stop the boot', () => {
  assert.ok(FD.seats.length >= 20, 'chairs ' + FD.seats.length);
  for (const [x, y, tx, ty] of FD.seats) { assert.ok(COL.canStand(T.world, x, y), 'a chair at ' + x + ',' + y); assert.ok(Math.hypot(tx - x, ty - y) < 3, 'its table is beside it'); assert.ok(!(x >= 2100 && x <= 2600 && y >= 12 && y <= 120), 'not upstairs'); }
  assert.throws(() => checkTownsfolk({ format: 1, people: [FD.people[0]], seats: [[1, 2, 3]] }), /bad seats/);
});

test('chairs, nobody online: about seven in ten of the evening crowd sit, each on a chair of their own facing the table, and get up for the next block', () => {
  const { w, setHour } = world(17.5); w.openRealm('realm'); const F = folkOf(w);
  setHour(19.4); steps(w, FOLK.thinkTicks * 2 + 1);
  const crowd = F.list.filter(f => f.act === 'social' || f.act === 'eat'), seated = crowd.filter(f => f.seated);
  assert.ok(seated.length >= 5, 'seated ' + seated.length + ' of ' + crowd.length); assert.ok(seated.length < crowd.length, 'not everyone sits');
  assert.equal(new Set(seated.map(f => f.seat)).size, seated.length, 'one patron to a chair');
  for (const f of seated) { const c = FD.seats[f.seat]; assert.equal(f.s.x, c[0]); assert.equal(f.s.y, c[1]); assert.equal(MV.facing(f.s.sect, c[2] - c[0], c[3] - c[1]) ?? f.s.sect, f.s.sect, f.d.id + ' faces the table'); assert.equal(f.doing, f.act); }
  assert.equal(F.stats.seated, seated.length);
  // the sitting is over (about an hour of game time): up, back to the block's place, and not again for a while
  const one = seated[0]; one.seatUntil = w.now - 1; steps(w, FOLK.thinkTicks + 1);
  assert.equal(one.seated, false); assert.ok(one.seatCool > w.now + 60, 'not again at once'); assert.ok(atOneOf(one, one.d.blocks[one.bi][3]), 'back at the block\'s place');
  setHour(23.5); steps(w, FOLK.thinkTicks + 1);
  for (const f of seated) if (f.act !== 'social' && f.act !== 'eat') { assert.equal(f.seated, false, f.d.id + ' got up'); assert.equal(f.seat, -1); }
  assert.ok(seated.some(f => !f.seated), 'someone went on with the night');
});

test('chairs, seen: a patron walks to the chair (the one they take unseen), is told sitting, and a fright gets them up', () => {
  // a social block somebody reaches the hall for, with a watcher beside the hall
  for (const hour of [18.5, 19.5, 20.5, 12.5, 13.2]) {
    const pre = world(hour); pre.w.openRealm('realm'); steps(pre.w, FOLK.thinkTicks + 1);   // who sits tonight (by person, day and block), unseen
    const sitter = folkOf(pre.w).list.find(o => o.seated && Math.hypot(FD.seats[o.seat][0] - o.d.blocks[o.bi][3][0][0], FD.seats[o.seat][1] - o.d.blocks[o.bi][3][0][1]) > 2); if (!sitter) continue;
    const s = world(hour); s.w.openRealm('realm'); const F = folkOf(s.w);
    const f = F.list.find(o => o.d.id === sitter.d.id)!;
    const p = COL.nearestStand(T.world, f.s.x + 2, f.s.y + 2, 6)!; const me = join(s.w, p.x, p.y);
    let walked = false, t = 0;
    for (; t < 20 * 120 && !(f.seated); t++) { s.w.step(); if (f.goal && f.seat >= 0) walked = true; }
    if (!f.seated) continue;   // this one stood this evening (three in ten do)
    assert.ok(walked, 'walked to the chair'); assert.equal(f.seat, sitter.seat, 'the same chair as unseen');
    const told = s.out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === f.nid);
    assert.equal(told[told.length - 1][2].sit, 1, 'told sitting'); assert.equal(told[told.length - 1][2].doing, f.act);
    assert.equal((F.payload(f) as any).sit, 1, 'and a newcomer sees them seated');
    // a fright (creatures keep off town ground, so the fright is set here as a bear in sight would) gets them up and off to shelter
    const chair = f.seat; f.safety = 1; steps(s.w, FOLK.thinkTicks + 1);
    assert.equal(f.act, 'shelter'); assert.equal(f.seated, false); assert.equal(f.seat, -1);
    assert.ok(!F.list.some(o => o.seat === chair), 'the chair is free again');
    assert.equal(s.out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === f.nid).pop()![2].sit, undefined, 'told standing');
    return;
  }
  assert.fail('nobody sat down in sight of the watcher');
});

/* MP-04-02d: hauls (townlife.js lifeGather / lifeSell, abeerdoom-life.js ablDo 'haul') */
const RES = loadResources(ROOT, T.hash);
function workWorld(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD, resources: RES }); w.wallNow = () => FAIR;
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out, c };
}
const gatherSkill = (f: { prof: string }) => f.prof === 'woodcutter' ? 'lumberjacking' : 'mining';
const nodesNear = (x: number, y: number, skill: string) => { const out: [number, number][] = [];
  for (let ty = Math.floor(y - FOLK.nodeReach); ty <= y + FOLK.nodeReach; ty++) for (let tx = Math.floor(x - FOLK.nodeReach); tx <= x + FOLK.nodeReach; tx++) {
    if (Math.hypot(tx + .5 - x, ty + .5 - y) > FOLK.nodeReach) continue; const s = spotAt(RES, (a, b) => COL.tileAt(T.world, a, b), tx, ty, false); if (s && s.skill === skill) out.push([tx, ty]); }
  return out; };

test('the export: every miner and woodcutter works beside a rock face or tree, sells at a buyer, and the porters walk a round of four legs', () => {
  const workers = FD.people.filter(f => f.prof !== 'fisher' && f.blocks.some(b => b[2] === 'gather'));
  assert.ok(workers.length >= 6, 'workers ' + workers.length);
  for (const f of workers) {
    assert.ok(f.blocks.some(b => b[2] === 'trade'), f.id + ' has a buyer');
    for (const b of f.blocks) if (b[2] === 'gather') assert.ok(nodesNear(b[3][0][0], b[3][0][1], gatherSkill(f)).length > 0, f.id + ' works beside a ' + gatherSkill(f) + ' node at ' + b[3][0]);
  }
  const porters = FD.people.filter(f => f.prof === 'porter'); assert.equal(porters.length, 4);
  for (const f of porters) for (const b of f.blocks) if (b[2] === 'haul') { assert.equal(b[3].length, 4, f.id + ' walks four legs');
    assert.ok(Math.hypot(b[3][3][0] - b[3][0][0], b[3][3][1] - b[3][0][1]) > 30, 'from the ship to the market drop'); }
});

test('hauls, nobody online: strokes from the realm\'s own nodes, eight in hand, off to the buyer, sold, back to work; an empty face gives nothing', () => {
  const { w } = workWorld(9); w.openRealm('realm'); const F = folkOf(w);
  const miner = F.list.find(f => f.d.id === 'npc:durn-miner')!, wood = F.list.find(f => f.d.id === 'npc:fennick-woodcutter')!, fish = F.list.find(f => f.d.id === 'npc:nell-fisherwoman')!;
  for (const f of [miner, wood, fish]) { assert.equal(f.act, 'gather', f.d.id); assert.equal(f.carry, 0); }
  const work = miner.d.blocks[miner.bi][3][0], buyer = miner.d.blocks.find(b => b[2] === 'trade')![3][0];
  // 8 strokes at 6 s: about 48 s of work, then the run (unseen: there at once), the sale, 20 s at the buyer and back
  let ranOff = false, sold = 0;
  for (let t = 0; t < 20 * 75; t++) { w.step(); if (miner.haul && miner.act === 'trade') { ranOff = true; if (miner.carry === 0) sold++; } }
  assert.ok(ranOff, 'off to the buyer with full hands'); assert.ok(F.stats.hauls >= 2, 'the woodcutter too (' + F.stats.hauls + ')'); assert.ok(F.stats.sold >= 2, 'sold');
  assert.ok(F.stats.strokes >= 16, 'strokes ' + F.stats.strokes);
  for (let t = 0; t < 20 * 30; t++) w.step();
  assert.equal(miner.act, 'gather', 'back to work'); assert.equal(miner.haul, false); assert.ok(Math.hypot(miner.s.x - work[0], miner.s.y - work[1]) < FOLK.there, 'at the face again');
  assert.ok(miner.carry < FOLK.carry); assert.ok(sold > 0); assert.ok(Math.hypot(buyer[0] - work[0], buyer[1] - work[1]) > 10, 'the buyer is away from the work');
  // the realm's own nodes lost the strokes: the same stock a player mines
  const nodes = w.nodesOf('realm')!; const worked = [...nodes.map.values()].filter(n => n.n < n.max);
  assert.ok(worked.length >= 2, 'faces and trees worked ' + worked.length);
  assert.ok(fish.carry >= 2 || F.stats.sold >= 3, 'the fisher lands a fish every other cast');
  // every face beside the miner run dry: no stroke yields until the refill
  const at = nodesNear(miner.s.x, miner.s.y, 'mining'); assert.ok(at.length);
  for (const [x, y] of at) { const st = nodes.stock({ skill: 'mining', tier: 0, x, y, tile: 0 }, w.now, () => .5); st.n = 0; st.t = w.now + 3600; }
  const c0 = miner.carry, s0 = F.stats.strokes; for (let t = 0; t < 20 * 20; t++) w.step();
  assert.equal(miner.carry, c0, 'nothing from an empty face'); assert.ok(F.stats.strokes > s0, 'the others go on');
});

test('hauls, seen: the miner walks the haul to the buyer in sight; a porter walks the round in order and drops a crate at the market', () => {
  const { w, out } = workWorld(9); w.openRealm('realm'); const F = folkOf(w);
  const miner = F.list.find(f => f.d.id === 'npc:durn-miner')!; const p = COL.nearestStand(T.world, miner.s.x + 2, miner.s.y + 1, 6)!; const me = join(w, p.x, p.y);
  miner.carry = FOLK.carry - 1; miner.strokeAt = 0;
  let walked = false; for (let t = 0; t < 20 * 10 && !walked; t++) { w.step(); if (miner.haul && miner.goal) walked = true; }
  assert.ok(walked, 'walks to the buyer, in sight'); assert.equal(miner.doing, 'walk');
  const told = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === miner.nid).pop()!; assert.equal(told[2].act, 'trade');
  // a porter's round, unseen: the legs in order, a crate from the ship to the market drop
  const porter = F.list.find(f => f.d.id === 'npc:odrun-porter')!; assert.equal(porter.act, 'haul');
  const legs = porter.d.blocks[porter.bi][3], seen: number[] = [];
  for (let t = 0; t < 20 * 60; t++) { w.step(); if (!porter.goal && seen[seen.length - 1] !== porter.si) seen.push(porter.si); }
  assert.ok(seen.length >= 6, 'legs walked ' + seen.join(','));
  for (let i = 1; i < seen.length; i++) assert.equal(seen[i], (seen[i - 1] + 1) % legs.length, 'in order');
  assert.ok(F.stats.crates >= 1, 'a crate down at the market drop');
});

/* MP-04-02e: beds upstairs (src/storeys.js): the export, nobody online, and a walk up the stair in sight */
const floorBox = (id: string) => FD.storeys.find(st => st.id === id)!;
const inBox = (b: number[], x: number, y: number) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
const sleepSpot = (f: { blocks: any[] }) => f.blocks.find(b => b[2] === 'sleep')![3][0] as number[];

test('the export: the upper floors\' stairs, the beds upstairs on them, and the King\'s Rest\'s lodgers; a bed on no floor stops the boot', () => {
  assert.ok(FD.storeys.length >= 5, 'floors ' + FD.storeys.length);
  for (const st of FD.storeys) { assert.ok(COL.canStand(T.world, st.foot[0], st.foot[1]) && COL.canStand(T.world, st.landing[0], st.landing[1]), st.id); assert.ok(inBox(st.box, st.landing[0], st.landing[1]) && !inBox(st.box, st.foot[0], st.foot[1]), st.id); }
  const up = FD.people.filter(f => FD.storeys.some(st => inBox(st.box, sleepSpot(f)[0], sleepSpot(f)[1])));
  assert.ok(up.length >= 6, 'asleep upstairs: ' + up.map(f => f.id).join(', '));
  const lodgers = FD.people.filter(f => f.prof === 'lodger'); assert.equal(lodgers.length, 3);
  const inn = floorBox('kingsrest'); for (const f of lodgers) assert.ok(inBox(inn.box, sleepSpot(f)[0], sleepSpot(f)[1]), f.id + ' sleeps in a guest room of the King\'s Rest');
  assert.equal(new Set(lodgers.map(f => sleepSpot(f).join())).size, 3, 'a bed each');
  const bad = JSON.parse(JSON.stringify({ format: 1, world: FD.world, people: [up[0]], storeys: FD.storeys.filter(st => !inBox(st.box, sleepSpot(up[0])[0], sleepSpot(up[0])[1])) }));
  assert.throws(() => checkTownsfolk(bad), /sleeps on no floor/);
  assert.throws(() => checkTownsfolk({ format: 1, people: [], storeys: [{ id: 'x', foot: [1, 1], landing: [1, 1], box: [0, 0, 5, 5] }] }), /does not join/);
});

test('beds upstairs, nobody online: at night the sleepers are in their bedrooms upstairs, by day back down in the town', () => {
  const { w, setHour } = world(3); w.openRealm('realm'); const F = folkOf(w);
  const up = F.list.filter(f => F.floorOf(sleepSpot(f.d)[0], sleepSpot(f.d)[1]) >= 0); assert.ok(up.length >= 6);
  for (const f of up) { assert.equal(f.act, 'sleep', f.d.id); assert.ok(F.floorOf(f.s.x, f.s.y) >= 0, f.d.id + ' upstairs at three'); }
  setHour(14); steps(w, FOLK.thinkTicks + 1);
  for (const f of up) assert.ok(F.floorOf(f.s.x, f.s.y) < 0, f.d.id + ' down in the town at two in the afternoon');
  assert.equal(F.stats.walks, 0);
});

test('beds upstairs, seen: from the landing one watches a lodger come up the stair to bed, and go down in the morning', () => {
  const lod = FD.people.find(f => f.prof === 'lodger')!, sb = lod.blocks.findIndex(b => b[2] === 'sleep'), prev = lod.blocks[(sb + lod.blocks.length - 1) % lod.blocks.length];
  const inn = floorBox('kingsrest'), bed = sleepSpot(lod);
  const { w, out, setHour } = world((prev[0] + ((prev[1] - prev[0] + 24) % 24) / 2) % 24); w.openRealm('realm'); const F = folkOf(w);
  const f = F.list.find(o => o.d.id === lod.id)!; assert.ok(F.floorOf(f.s.x, f.s.y) < 0, 'down in the inn of an evening');
  const me = join(w, inn.landing[0] + .6, inn.landing[1] + 1.2); steps(w, 2);
  setHour((lod.blocks[sb][0] + .05) % 24);
  let walkedUp = 0, tookStair = false;
  for (let t = 0; t < 20 * 120 && !(f.act === 'sleep' && !f.goal && tookStair); t++) {
    w.step(); if (!tookStair && F.floorOf(f.s.x, f.s.y) >= 0) { tookStair = true; assert.ok(Math.hypot(f.s.x - inn.landing[0], f.s.y - inn.landing[1]) < 3, 'up the stair to the landing, at ' + [f.s.x, f.s.y]); }
    if (f.goal && F.floorOf(f.s.x, f.s.y) >= 0) { walkedUp++; assert.ok(COL.canStand(w.worldOf('realm'), f.s.x, f.s.y)); }
  }
  assert.ok(tookStair, 'took the stair'); assert.ok(walkedUp > 3, 'walked to the bed upstairs in sight (' + walkedUp + ' ticks)');
  assert.ok(Math.hypot(f.s.x - bed[0], f.s.y - bed[1]) < FOLK.there + .1, 'at the bed, not ' + [f.s.x, f.s.y]); assert.equal(f.doing, 'sleep');
  assert.ok(out.some(m => m[0] === me && m[1] === 'actor.enter' && m[2].nid === f.nid), 'one sees them arrive upstairs');
  // the morning: down the stair (the walk from the bed to the landing seen, the rest unseen: there at once)
  const nb = lod.blocks[(sb + 1) % lod.blocks.length]; setHour((nb[0] + .05) % 24);
  let last = [f.s.x, f.s.y]; for (let t = 0; t < 20 * 60 && F.floorOf(f.s.x, f.s.y) >= 0; t++) { last = [f.s.x, f.s.y]; w.step(); }
  assert.equal(F.floorOf(f.s.x, f.s.y), -1, 'down in the town'); assert.equal(f.act, nb[2]);
  assert.ok(Math.hypot(last[0] - inn.landing[0], last[1] - inn.landing[1]) < FOLK.there + .1, 'by the stair: last seen upstairs at the landing, ' + last);
});

/* MP-04-02f: Mynoc's routines (src/mynoc-people.js mypDo): the apprentice's fetch round, the drill, the muster, the one-off lines and the ore runs */
const byId = (w: World, id: string) => folkOf(w).list.find(f => f.d.id === id)!;

test('the export: the forge apprentice fetches between two standable spots, and the muster call is the game\'s; bad steps stop the boot', () => {
  const jory = FD.people.find(f => f.id === 'npc:jory-forge-apprentice')!; const l = jory.steps!.fetch;
  assert.equal(l.length, 2); for (const p of l) assert.ok(COL.canStand(T.world, p[0], p[1]), 'standable ' + p);
  assert.ok(Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) > 2, 'a walk between the rack and the hearth');
  assert.ok(FD.lines.mustercall && FD.lines.mustercall.length >= 2);
  for (const k of ['handover', 'deliver', 'survey', 'campfire', 'wash']) assert.ok(FD.lines[k] && FD.lines[k].length, 'line ' + k);
  const bad = JSON.parse(JSON.stringify({ format: 1, people: [Object.assign({}, jory, { steps: { fetch: [[1, 1]] } })] }));
  assert.throws(() => checkTownsfolk(bad), /bad steps/);
});

test('ore runs, nobody online: the miners fill the camp, the carter loads it, weighs it in and takes some on to the forge yard', () => {
  const { w } = workWorld(9); w.openRealm('realm'); const F = folkOf(w);
  for (let t = 0; t < 20 * 75; t++) w.step();
  assert.ok(F.ore.camp >= FOLK.carry, 'a Mynoc miner left the haul at the camp: ' + F.ore.camp);
  assert.ok(F.stats.walks === 0);
  const { w: w2, setHour } = world(5.75); w2.openRealm('realm'); const G = folkOf(w2), garth = byId(w2, 'npc:garth-ore-carter');
  assert.equal(garth.act, 'home'); G.ore.camp = 30;
  setHour(6.5); steps(w2, FOLK.thinkTicks + 1);
  assert.equal(garth.act, 'cartload'); assert.equal(garth.carry, FOLK.cartLoad, 'a full cart'); assert.equal(G.ore.camp, 30 - FOLK.cartLoad);
  setHour(7.4); steps(w2, FOLK.thinkTicks);
  assert.equal(garth.act, 'cartweigh'); assert.equal(garth.carry, 0); assert.equal(G.ore.ore, FOLK.cartLoad, 'weighed in');
  setHour(8.1); steps(w2, FOLK.thinkTicks);
  assert.equal(garth.act, 'cartforge'); assert.equal(G.ore.forge, FOLK.cartForge); assert.equal(G.ore.ore, FOLK.cartLoad - FOLK.cartForge);
  // the next run reloads only what the camp has, and the forge yard takes at most once in ten minutes
  setHour(10.5); steps(w2, FOLK.thinkTicks); assert.equal(garth.carry, 6, 'what was left at the camp');
  assert.equal(G.stats.loads, 2); assert.equal(G.stats.walks, 0, 'nobody walked: nobody saw');
});

test('Mynoc seen: the apprentice walks his fetch round, recruits swing at the drill, the carter\'s cart is told, a line on arrival in earshot', () => {
  const { w, out, setHour } = world(10); w.openRealm('realm'); const F = folkOf(w);
  const jory = byId(w, 'npc:jory-forge-apprentice'), l = jory.d.steps!.fetch; assert.equal(jory.act, 'fetch');
  const me = join(w, l[0][0] + .5, l[0][1] + 1); steps(w, 2);
  const visits = new Set<number>(); let walked = 0;
  for (let t = 0; t < 20 * 40; t++) { w.step(); if (jory.goal) { walked++; assert.ok(COL.canStand(w.worldOf('realm'), jory.s.x, jory.s.y)); } else l.forEach((p, i) => { if (Math.hypot(jory.s.x - p[0], jory.s.y - p[1]) < FOLK.there) visits.add(i); }); }
  assert.equal(visits.size, 2, 'at the rack and at the hearth'); assert.ok(walked > 5, 'walked in sight'); assert.ok(F.stats.fetches >= 2);
  // the drill: a recruit's swings are told to one who sees them, nobody else
  const rook = byId(w, 'npc:rook-recruit'); assert.equal(rook.act, 'drill');
  const near = COL.nearestStand(T.world, rook.s.x + 2, rook.s.y + 1, 6)!; me.s.x = near.x; me.s.y = near.y; (w as any).place(me); steps(w, 20 * 12);
  const swings = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === rook.nid && m[2].swing === 1);
  assert.ok(swings.length >= 2, 'swings ' + swings.length);
  // the carter: at a cart block his payload carries the load, and a change of it is told
  const garth = byId(w, 'npc:garth-ore-carter'); setHour(9); steps(w, FOLK.thinkTicks + 1);
  const gp = COL.nearestStand(T.world, garth.s.x + 1.5, garth.s.y + 1, 6)!; me.s.x = gp.x; me.s.y = gp.y; (w as any).place(me); steps(w, 2);
  const enter = out.filter(m => m[0] === me && m[1] === 'actor.enter' && m[2].nid === garth.nid).pop();
  assert.ok(enter && enter[2].cart === 0 && /^cart/.test(enter[2].act), 'the cart, empty, at the pull-off');
  F.ore.camp = 12; setHour(10.2); out.length = 0;
  for (let t = 0; t < 20 * 120 && garth.carry === 0; t++) w.step();
  assert.equal(garth.carry, 12); assert.ok(out.some(m => m[0] === me && m[1] === 'folk' && m[2].nid === garth.nid && m[2].cart === 12), 'the loaded cart is told');
  // a one-off line on arrival: the courier waiting at the weigh house says it once in earshot
  const pim = byId(w, 'npc:pim-courier'), wait = pim.d.blocks.find(b => b[2] === 'wait')!;
  me.s.x = wait[3][0][0] + .8; me.s.y = wait[3][0][1] + .8; const st = COL.nearestStand(T.world, me.s.x, me.s.y, 4)!; me.s.x = st.x; me.s.y = st.y; (w as any).place(me);
  setHour(15.4); steps(w, 2); out.length = 0; setHour(wait[0] + .05);
  for (let t = 0; t < 20 * 90 && !(pim.act === 'wait' && !pim.goal); t++) w.step(); steps(w, 2);
  const said = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === pim.nid && m[2].say);
  assert.equal(said.length, 1, 'one line, once'); assert.ok(FD.lines.wait.includes(said[0][2].say));
});

/* MP-04-02g: Abeerdoom's tending and docking (src/abeerdoom-life.js ablDo stroll, dock, tend, serve) */
test('the export: Abeerdoom\'s work blocks (dock, tend, serve) get four standable spots of their place, as a stroll', () => {
  const work = FD.people.filter(f => f.town === 'abeerdoom').flatMap(f => f.blocks.filter(b => b[2] === 'dock' || b[2] === 'tend' || b[2] === 'serve'));
  assert.ok(work.length >= 20, 'work blocks ' + work.length);
  for (const b of work) { assert.equal(b[3].length, 4); for (const p of b[3]) assert.ok(COL.canStand(T.world, p[0], p[1]), 'standable ' + p); }
  for (const k of ['dock', 'tend', 'serve', 'stroll']) assert.ok(FD.lines[k] && FD.lines[k].length, 'line ' + k);
});

test('Abeerdoom seen: a docker works along the quay, a stroke now and then is told, lines on arrival in earshot; unseen, no strokes', () => {
  const { w, out } = world(9); w.openRealm('realm'); const F = folkOf(w);
  const dock = byId(w, 'npc:halvard-docker'); assert.equal(dock.act, 'dock');
  steps(w, 20 * 30); assert.equal(F.stats.docked, 0, 'nobody sees: no strokes'); assert.equal(F.stats.walks, 0);
  const near = COL.nearestStand(T.world, dock.s.x + 1.5, dock.s.y - 1.5, 6)!; const me = join(w, near.x, near.y); steps(w, 2); out.length = 0;
  const visits = new Set<number>(); const l = dock.d.blocks[dock.bi][3];
  for (let t = 0; t < 20 * 200; t++) { w.step(); if (dock.goal) assert.ok(COL.canStand(w.worldOf('realm'), dock.s.x, dock.s.y)); else l.forEach((p, i) => { if (Math.hypot(dock.s.x - p[0], dock.s.y - p[1]) < FOLK.there) visits.add(i); }); }
  assert.ok(visits.size >= 3, 'moved between spots of the quay: ' + visits.size);
  const mine = out.filter(m => m[0] === me && m[1] === 'folk' && m[2].nid === dock.nid);
  assert.ok(mine.filter(m => m[2].swing === 1).length >= 10, 'strokes told'); assert.ok(F.stats.docked >= 10);
  const said = mine.filter(m => m[2].say).map(m => m[2].say);
  for (const s of said) assert.ok(FD.lines.dock.includes(s), 'a docker\'s line: ' + s);
  const sayT = out.map((m, i) => [m, i] as const).filter(([m]) => m[0] === me && m[1] === 'folk' && m[2].nid === dock.nid && m[2].say);
  assert.ok(sayT.length <= 200 / FOLK.spotSay + 1, 'not more than one in 40 s: ' + sayT.length);
});

/* 2026-12-11 (owner, 2026-12-11: "a lot were standing"): a standing block (the evening at the hall, a muster, a shift at work, an hour at
   home) has stops a step or two apart, and a watched townsperson moves between them instead of standing a whole block on one spot */
test('nobody stands frozen through a block: standing blocks have stops to potter between, and the evening crowd moves under a watching eye', () => {
  const POTTER = new Set(['social', 'eat', 'home', 'study', 'work', 'muster', 'wash', 'campfire', 'wait', 'tend', 'inspect', 'survey', 'notice', 'lead', 'feed', 'unload', 'receive', 'deliver']);
  let standing = 0, single = 0;
  for (const p of FD.people) for (const b of p.blocks) if (POTTER.has(b[2])) { standing++; if (b[3].length < 2) single++; }
  assert.ok(standing > 200 && single <= standing * .1, single + ' of ' + standing + ' standing blocks have one spot only');
  for (const p of FD.people) for (const b of p.blocks) for (let i = 0; i < b[3].length; i++) for (let j = 0; j < i; j++)
    if (POTTER.has(b[2]) && !(p.town === 'abeerdoom' && ['dock', 'tend', 'serve'].includes(b[2]))) assert.ok(Math.hypot(b[3][i][0] - b[3][j][0], b[3][i][1] - b[3][j][1]) < 6, p.id + ' ' + b[2] + ': its stops stay together');
  const { w, setHour } = world(18.6); w.openRealm('realm'); const F = folkOf(w);
  const crowd = F.list.filter(f => f.d.town === 'vespar' && f.act === 'social');
  assert.ok(crowd.length >= 4, crowd.length + ' at the Vespar hall in the evening');
  const c = crowd[0]; const spot = COL.nearestStand(T.world, c.s.x + 2, c.s.y + 2, 6)!; join(w, spot.x, spot.y);
  const start = new Map(crowd.map(f => [f, [f.s.x, f.s.y]])), path = new Map(crowd.map(f => [f, 0]));
  for (let t = 0; t < 20 * 60; t++) { const before = crowd.map(f => [f.s.x, f.s.y]); w.step(); crowd.forEach((f, i) => path.set(f, path.get(f)! + Math.hypot(f.s.x - before[i][0], f.s.y - before[i][1]))); }
  const still = crowd.filter(f => path.get(f)! < .4 && !f.seated);
  assert.ok(still.length <= crowd.length * .25, still.map(f => f.d.id).join(', ') + ' stood a whole minute on one spot');
  assert.ok(start.size === crowd.length); setHour(18.6);
});

test('two sent to one stop stand side by side, not inside each other (2026-12-27)', () => {
  const { w, setHour } = world(12); w.openRealm('realm'); const F = folkOf(w), at = COL.nearestStand(T.world, 412, 1052, 6)!; const me = join(w, at.x, at.y); me.gmHidden = true;
  const APART = new Set(['social', 'eat', 'stroll', 'wander', 'home', 'notice', 'wait', 'campfire']); let pairs = 0, seen = 0;
  for (const h of [12, 18.6, 20]) { setHour(h); for (let i = 0; i < 20 * 45; i++) { w.step(); if (i % 100) continue;
    const L = F.list.filter(f => APART.has(f.act) && !f.goal && !f.seated); seen += L.length;
    for (let a = 0; a < L.length; a++) for (let b = 0; b < a; b++) if (Math.hypot(L[a].s.x - L[b].s.x, L[a].s.y - L[b].s.y) < .3) pairs++; } }
  assert.ok(seen > 500, seen + ' looked at'); assert.ok(pairs <= seen * .004, pairs + ' times two on one spot, of ' + seen);
});
test('two already standing in one another step apart at their next stop, however near it is (2027-01-01)', () => {
  const { w } = world(12); w.openRealm('realm'); const F = folkOf(w) as any, at = COL.nearestStand(T.world, 412, 1052, 6)!; const me = join(w, at.x, at.y); me.gmHidden = true;
  const [a, b] = F.list.filter((f: Folk) => !f.seated).slice(0, 2); for (const f of [a, b]) { f.goal = null; F.put(f, at.x, at.y); }
  const g = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [at.x + Math.cos(i * Math.PI / 4) * .8, at.y + Math.sin(i * Math.PI / 4) * .8]).find(p => COL.canStand(T.world, p[0], p[1]))!;
  F.goTo(b, g[0], g[1]); assert.ok(b.goal, 'on the move, though the stop is within a step'); for (let i = 0; i < 40 && b.goal; i++) F.walkStep(b, .05);
  assert.ok(Math.hypot(a.s.x - b.s.x, a.s.y - b.s.y) >= .4, 'no longer inside each other');
  F.put(a, at.x + 30, at.y); F.goTo(b, at.x, at.y); assert.equal(b.goal, null, 'with nobody in the same place, near enough is still there');
});
