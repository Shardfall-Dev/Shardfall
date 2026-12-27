/* Server Living World step 1 (docs/server/LIVING_WORLD.md): a realm is made with the server and lives with nobody in it;
   its creatures, their ids, the spawners' timers and the dice come back after a restart and catch up on the time away;
   creatures nobody is near settle; bad rows, a database that cannot be read and a second server process are all safe. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, SETTLE_AFTER, type Creature } from '../../../server/src/world/creatures';
import { World, PULSE_TICKS } from '../../../server/src/world/world';
import { Living, LIVING, defaultSystems, type WorldSystem } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;   // 12:00 (a 120-minute day: 300 s per game hour, 09:00 at the epoch)
/* one server process: a world and its Living on a shared store, at a wall-clock time the test moves */
async function server(store: MemoryWorldStore, clock: { ms: number }, make?: (w: World, id: string) => WorldSystem[]) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const logs: [string, string, any][] = [];
  const living = new Living(w, store, { now: () => clock.ms, log: (level, msg, extra) => logs.push([level, msg, extra]) });
  await living.boot([REALM], make ? id => make(w, id) : undefined);
  return { w, living, logs, p: w.populations.get(REALM)! };
}
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };
const join = (w: World, name: string, x: number, y: number) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: ctx.stamMax, ctx, ch: ch() }).actor;
const faces = (p: { creatures: Set<Creature> }) => [...p.creatures].map(c => [c.id, c.type, c.sp.key, Math.round(c.s.x * 10) / 10, Math.round(c.s.y * 10) / 10].join('|')).sort();
const somebody = { nid: 999_999, s: { x: 0, y: 0 }, speed: 0, ghost: false };

test('nobody online: the realm is made with the server, its creatures stand in the world, and it ticks and pulses without a single character', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w, living, p } = await server(store, clock);
  assert.equal(w.actors.size, 0); assert.ok(p.creatures.size > 600, 'creatures: ' + p.creatures.size); assert.ok(w.keepers.size >= 20, 'keepers at their posts: ' + w.keepers.size);
  assert.deepEqual(living.info().realm, [{ id: REALM, epoch: 1, awayS: 0, systems: ['core', 'population', 'ground', 'purses', 'market', 'guilds', 'banner', 'boards', 'contracts', 'herald', 'escorts', 'vendors', 'houseclock', 'housedebts', 'wild_camps'], fresh: ['core', 'population', 'ground', 'purses', 'market', 'guilds', 'banner', 'boards', 'contracts', 'herald', 'escorts', 'vendors', 'houseclock', 'housedebts', 'wild_camps'], rejected: [] }]);   // MP-08h-05: the houses' upkeep clock   // MP-08c: the guilds; BW-03: the banner war
  const ids = new Set([...p.creatures].map(c => c.id)); assert.equal(ids.size, p.creatures.size, 'every creature has its own actor id');
  for (const c of p.creatures) assert.match(c.id, new RegExp('^mon:' + c.type + ':\\d+$'));
  const spawned0 = p.stats.spawned; run(w, 12);
  assert.equal(w.stats.errors, 0); assert.equal(living.stats.pulses, Math.floor(12 / MV.STEP / PULSE_TICKS)); assert.equal(p.stats.active, 0, 'nobody is near: no creature is stepped');
  // the average, not the slowest pulse: the first pulse also pays for JIT warm-up, and one pulse can be hit by a collection or by
  // the other unit files running in parallel (25.7 ms once on a runner); a pulse that really got slow raises every one of them
  const avgPulse = living.stats.pulseMs / living.stats.pulses;
  assert.ok(avgPulse < 20, 'a pulse of an empty world is cheap: ' + avgPulse.toFixed(2) + ' ms on average (slowest ' + living.stats.maxPulseMs.toFixed(2) + ' ms)');
  assert.ok(p.stats.spawned >= spawned0, 'the spawners keep their hours');
});

test('a restart: every creature comes back as itself (id, species, spawner, place), no spawner over its cap, and new ids never repeat old ones', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock);
  run(a.w, 3); await a.living.save();
  assert.deepEqual([...store.rows.get(REALM)!.keys()].sort(), ['banner', 'boards', 'contracts', 'core', 'escorts', 'ground', 'guilds', 'herald', 'houseclock', 'housedebts', 'market', 'population', 'purses', 'vendors', 'wild_camps']);
  const before = faces(a.p), highest = Math.max(...[...a.p.creatures].map(c => +c.id.split(':')[2]));
  const b = await server(store, clock);   // the same moment: nothing is owed
  assert.equal(b.living.info().realm[0].epoch, 2); assert.deepEqual(b.living.info().realm[0].fresh, []);
  assert.deepEqual(faces(b.p), before);
  for (const s of b.p.spawners) assert.ok(s.n <= Math.max(s.max, s.nightMax || 0), s.key + ' holds ' + s.n);
  assert.equal(b.p.spawners.reduce((n, s) => n + s.n, 0), b.p.creatures.size, 'spawner counts match the creatures');
  const packs = (p: typeof a.p) => [...p.creatures].filter(c => c.leader).map(c => c.id + '>' + c.leader!.id).sort();
  assert.deepEqual(packs(b.p), packs(a.p), 'packs keep their leaders'); assert.ok(packs(b.p).length > 10);
  const key = b.p.spawners.find(s => !s.pack)!.key, c = b.p.spawnAt(key, [...b.p.creatures][0].s.x, [...b.p.creatures][0].s.y)!;
  assert.ok(+c.id.split(':')[2] > highest, 'a creature born after the restart gets a number never used before: ' + c.id);
});

test('a thinned region stays thin through a quick restart, keeps its respawn timer, and refills for the time the server was down', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock);
  const sp = a.p.spawners.filter(s => !s.nightMax && !s.boss && !s.pack && s.n >= 3 && s.n === s.max && !s.delay).sort((x, y) => y.n - x.n)[0]; assert.ok(sp, 'a full spawner');
  const full = sp.n, victims = [...a.p.creatures].filter(c => c.sp === sp).slice(0, 2), dead = victims.map(c => c.id);
  for (const c of victims) assert.equal(a.p.hurt(c, 99_999, somebody), true);
  assert.equal(sp.n, full - 2); run(a.w, 2); await a.living.save();
  const left = (store.rows.get(REALM)!.get('population')!.data as any).timers[sp.key]; assert.ok(left > 10, 'the spawner is waiting to refill: ' + left + ' s');

  clock.ms += 5_000;   // back after five seconds
  const b = await server(store, clock), sb = b.p.spawners.find(s => s.key === sp.key)!;
  assert.equal(sb.n, full - 2, 'still thin'); assert.ok(![...b.p.creatures].some(c => dead.includes(c.id)), 'the dead stay dead');
  assert.ok(Math.abs((sb.next - b.p.now) - (left - 5)) <= 1.01, 'the timer ran on while the server was down');
  await b.living.save();

  clock.ms += 3 * 3600_000;   // back after three hours
  const c = await server(store, clock), sc = c.p.spawners.find(s => s.key === sp.key)!;
  assert.equal(sc.n, full, 'refilled while nobody was there'); assert.equal(c.living.info().realm[0].awayS, 3 * 3600);
  for (const s of c.p.spawners) assert.ok(s.n <= Math.max(s.max, s.nightMax || 0), s.key);
  assert.equal(new Set([...c.p.creatures].map(o => o.id)).size, c.p.creatures.size, 'no id twice');
});

test('the dice are saved: a restart goes on with the next rolls instead of replaying the first ones', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock);
  const d0 = a.w.dice(); assert.ok(d0 !== null);
  const fresh = [a.p.rand(), a.p.rand(), a.p.rand()]; await a.living.save();
  const b = await server(store, clock);
  assert.equal(b.w.dice(), d0); const next = [b.p.rand(), b.p.rand(), b.p.rand()];
  assert.notDeepEqual(next, fresh); const again = SIM.stream(1999, 'creatures:' + REALM); assert.notEqual(next[0], again(), 'not the stream from its start');
});

test('creatures nobody is near settle: one left chasing and hurt is home, healed and idle half a minute after the last character leaves', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w, p } = await server(store, clock);
  // a lone one: with the wilds this busy (v0.94) the first hostile found can have a neighbour that joins the chase and settles too
  const lone = (o: any) => ![...p.creatures].some(q => q !== o && Math.hypot(q.s.x - o.s.x, q.s.y - o.s.y) < 40);
  const c = [...p.creatures].find(o => p.enemyOfPlayers(o.d) && !o.leader && o.sp.max >= 1 && !o.d.boss && lone(o) && p.stand(o.s.x + 3, o.s.y))!; assert.ok(c);   // the hero can stand 3 m off (else join puts it beside the creature, already in reach)
  const far = (x: number, y: number) => ({ x: x + 400 < T.world.W - 50 ? x + 400 : x - 400, y });
  const hero = join(w, 'Hero', c.s.x + 3, c.s.y); run(w, .1);
  p.hurt(c, Math.floor(c.max / 2), hero); assert.equal(c.state, 'stalk'); assert.ok(c.hp < c.max);
  w.remove('Hero'); run(w, 1); const frozen = [c.s.x, c.s.y];
  run(w, SETTLE_AFTER - 10); assert.equal(c.state, 'stalk', 'not yet'); assert.deepEqual([c.s.x, c.s.y], frozen);
  run(w, 20);
  assert.equal(c.state, 'idle'); assert.equal(c.hp, c.max); assert.equal(c.target, 0); assert.ok(Math.hypot(c.s.x - c.home.x, c.s.y - c.home.y) < .01, 'at home'); assert.equal(p.stats.settled, 1);
  // never in sight: with a character by its home it stays as it is until that character meets it
  const d = [...p.creatures].find(o => o !== c && p.enemyOfPlayers(o.d) && !o.leader && Math.hypot(o.s.x - c.s.x, o.s.y - c.s.y) > 300)!; assert.ok(d);
  d.state = 'return'; d.hp = 1; const away = far(d.home.x, d.home.y); d.s.x = away.x; d.s.y = away.y; (w as any).place(d);
  join(w, 'Watcher', d.home.x + 20, d.home.y); run(w, SETTLE_AFTER + 15);
  assert.equal(d.hp, 1, 'its home is in someone’s live radius: it is not put there'); assert.equal(p.stats.settled, 1);
  assert.equal(w.stats.errors, 0);
});

test('a row that cannot be restored is kept as <key>.rejected and only that system starts fresh; the boot goes on', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock); await a.living.save();
  const coreNext = (store.rows.get(REALM)!.get('core')!.data as any).ids.next; assert.ok(coreNext > 600);
  store.rows.get(REALM)!.set('population', { key: 'population', version: 1, data: { v: 1, rows: 'not rows', timers: {} } });
  const b = await server(store, clock);
  assert.deepEqual(b.living.info().realm[0].rejected, ['population']); assert.deepEqual(b.living.info().realm[0].fresh, ['population']); assert.equal(b.living.stats.restoreErrors, 1);
  assert.ok(b.p.creatures.size > 600, 'filled fresh'); assert.ok(b.logs.some(l => l[0] === 'error' && /population\.rejected/.test(l[1])));
  assert.ok(Math.min(...[...b.p.creatures].map(c => +c.id.split(':')[2])) >= coreNext, 'the id counter was restored: fresh creatures get new numbers');
  await b.living.save();
  assert.deepEqual((store.rows.get(REALM)!.get('population.rejected')!.data as any).rows, 'not rows');
  assert.ok(Array.isArray((store.rows.get(REALM)!.get('population')!.data as any).rows));
  // single bad creature rows are dropped and counted by the game's own validator, the rest restored
  const data = store.rows.get(REALM)!.get('population')!.data as any, n = data.rows.length;
  data.rows[0] = data.rows[1].slice(); data.rows[2][1] = 'dragon_that_does_not_exist'; data.rows[3][3] = 'x'; data.rows[4][2] = 'no-such-spawner';
  const c = await server(store, clock);
  assert.deepEqual(c.living.info().realm[0].rejected, []); assert.equal(c.p.creatures.size, n - 4);
  const note = c.logs.find(l => l[1] === 'population restored')![2]; assert.equal(note.dropped, 4); assert.deepEqual(Object.assign({}, note.why), { duplicate: 1, species: 1, number: 1, spawner: 1 });
});

test('a database that cannot be read stops the boot: a saved world is never replaced by a fresh one', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock); await a.living.save();
  const saved = JSON.stringify(store.rows.get(REALM)!.get('population')!.data); store.failLoad = true;
  await assert.rejects(server(store, clock), /not reachable/);
  assert.equal(JSON.stringify(store.rows.get(REALM)!.get('population')!.data), saved);
});

test('one writer per realm: a server process replaced by a newer one is fenced and writes nothing more', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const old = await server(store, clock); await old.living.save();
  const young = await server(store, clock); assert.equal(young.living.info().realm[0].epoch, 2);
  const c = [...old.p.creatures][0]; old.p.hurt(c, 99_999, somebody);   // the old process's world moves on
  const kept = JSON.stringify(store.rows.get(REALM)!.get('population')!.data);
  await old.living.save();
  assert.equal(old.living.stats.fenced, true); assert.ok(old.logs.some(l => l[0] === 'fatal'));
  assert.equal(JSON.stringify(store.rows.get(REALM)!.get('population')!.data), kept, 'the old process wrote nothing');
  const n = store.saves; await old.living.save(); assert.equal(store.saves, n);
  await young.living.save(); assert.equal(young.living.stats.fenced, false);
});

test('MP-02-01: the owner check fences a replaced process, tells its listeners once, and hands out no more write fences', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const old = await server(store, clock);
  assert.deepEqual(old.living.fenceFor(REALM), { realmId: REALM, epoch: 1 }); assert.equal(old.living.fenceFor('no-such-realm'), null);
  let told = 0; old.living.whenFenced(() => told++);
  await old.living.checkOwner(); assert.equal(old.living.stats.fenced, false, 'still the owner');
  store.failOwns = true; await server(store, clock); await old.living.checkOwner();
  assert.equal(old.living.stats.fenced, false, 'a database that cannot be read is not a takeover'); assert.ok(old.logs.some(l => l[0] === 'warn'));
  store.failOwns = false; await old.living.checkOwner();
  assert.equal(old.living.stats.fenced, true); assert.equal(told, 1); assert.equal(old.living.fenceFor(REALM), null);
  assert.ok(old.logs.some(l => l[0] === 'fatal'));
  await old.living.checkOwner(); old.living.fence(REALM, 'again'); assert.equal(told, 1, 'fenced once, for good');
  let late = 0; old.living.whenFenced(() => late++); assert.equal(late, 1, 'a listener added after the fact is told at once');
  const n = store.saves; await old.living.save(); assert.equal(store.saves, n, 'nothing more is saved');
});

test('saving: unchanged rows are not rewritten but the realm’s last-saved moment moves; a failed save is counted and tried again', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w, living } = await server(store, clock, (w, id) => defaultSystems(w, id).concat([{ key: 'still', version: 1, restore() {}, snapshot: () => ({ a: 1 }) }]));
  await living.save(); assert.equal(living.stats.rowsSaved, 16);   // random camps; SBX-7: and the herald's adverts; SBX-4: and the contracts; MP-08h-05: and the houses' upkeep clock and debts; BW-03: and the banner war; UOR-9b: and the notice boards; D-03: the shops' purses are a row too; MP-04-01: and the market; MP-08c: and the guilds; UOR-4a: and the vendors
  clock.ms += 60_000; await living.save();
  assert.ok(living.stats.rowsSaved < 18, 'the unchanged row was not rewritten'); assert.equal(store.owners.get(REALM)!.savedAt, clock.ms);
  store.failSave = true; w.populations.get(REALM)!.rand(); await living.save(); assert.equal(living.stats.saveErrors, 1);
  store.failSave = false; const rows = living.stats.rowsSaved; await living.save(); assert.equal(living.stats.rowsSaved, rows + 1, 'the changed row went out with the next save');
});

test('a system that throws in its pulse or its snapshot is skipped and counted; the others and the tick go on; an oversized row is not written', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; let pulses = 0, bad = true;
  const { w, living } = await server(store, clock, (w, id) => defaultSystems(w, id).concat([
    { key: 'broken', version: 1, restore() {}, pulse() { throw new Error('boom'); }, snapshot() { if (bad) throw new Error('boom'); return { ok: 1 }; } },
    { key: 'steady', version: 1, restore() {}, pulse(dt) { assert.equal(dt, PULSE_TICKS * MV.STEP); pulses++; }, snapshot: () => ({ pulses }) },
    { key: 'huge', version: 1, restore() {}, snapshot: () => ({ blob: 'x'.repeat(LIVING.maxRowBytes) }) }]));
  w.onError = () => {}; run(w, 10.05);
  assert.equal(pulses, 2); assert.equal(w.stats.errors, 2); assert.equal(w.tick, 201);
  await living.save();
  assert.deepEqual([...store.rows.get(REALM)!.keys()].sort(), ['banner', 'boards', 'contracts', 'core', 'escorts', 'ground', 'guilds', 'herald', 'houseclock', 'housedebts', 'market', 'population', 'purses', 'steady', 'vendors', 'wild_camps']); assert.equal(living.stats.skippedRows, 1);
  bad = false; await living.save(); assert.ok(store.rows.get(REALM)!.has('broken'));
  await assert.rejects(server(new MemoryWorldStore(), clock, (w, id) => defaultSystems(w, id).concat([{ key: 'Bad.Key', version: 1, restore() {}, snapshot: () => 1 }])), /not valid/);
});

test('a map that changed under a saved world: a creature whose spot is no longer standable goes home, or is dropped and its spawner refills', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock); await a.living.save();
  const data = store.rows.get(REALM)!.get('population')!.data as any, n = data.rows.length;
  let wall: [number, number] | null = null;
  for (let y = 5; y < T.world.H - 5 && !wall; y += 3) for (let x = 5; x < T.world.W - 5 && !wall; x += 3) if (!a.p.stand(x + .5, y + .5)) wall = [x + .5, y + .5];
  assert.ok(wall); const one = data.rows[5], two = data.rows[6];
  one[3] = wall![0]; one[4] = wall![1];                                         // stands in a wall, home is fine
  two[3] = wall![0]; two[4] = wall![1]; two[6] = wall![0]; two[7] = wall![1];   // spot and home both gone
  const b = await server(store, clock); const back = [...b.p.creatures].find(c => c.id === one[0])!;
  assert.ok(back && Math.hypot(back.s.x - one[6], back.s.y - one[7]) < .11, 'put at its home');
  assert.ok(![...b.p.creatures].some(c => c.id === two[0])); assert.equal(b.p.creatures.size, n - 1);
  assert.equal(b.logs.find(l => l[1] === 'population restored')![2].why.footing, 1);
});

test('a creature standing a hair outside a wall comes back where it stood: a saved place rounded into the wall never sends it home', async () => {
  // v0.358: at night a lizardman was born at 906.2514,1310.8530; its place was saved as 906.3,1310.9, inside the wall, and it came back on its leader's spot
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { p } = await server(store, clock), P = p as any, r1 = (v: number) => Math.round(v * 10) / 10;
  let edge = 0; const lost: string[] = [];
  for (const c of [...p.creatures].slice(0, 1500)) for (let i = -8; i < 8; i++) for (const [x, y] of [[c.s.x + i, c.s.y], [c.s.x, c.s.y + i]]) {
    // the last standable point before a wall, along the row or the column, to a thousandth of a metre
    const [dx, dy] = y === c.s.y ? [1, 0] : [0, 1]; if (!P.stand(x, y) || P.stand(x + dx, y + dy)) continue;
    let a = 0, b = 1; while (b - a > .001) { const m = (a + b) / 2; if (P.stand(x + dx * m, y + dy * m)) a = m; else b = m; }
    const px = x + dx * a, py = y + dy * a; if (P.stand(r1(px), r1(py))) continue;
    edge++; const n = P.nudge(r1(px), r1(py)); if (!n || !P.stand(n[0], n[1]) || r1(n[0]) !== r1(px) || r1(n[1]) !== r1(py)) lost.push(px.toFixed(4) + ',' + py.toFixed(4));
  }
  assert.ok(edge > 100, 'places at a wall that round into it: ' + edge); assert.ok(lost.length <= edge * .01, `${lost.length} of ${edge} would be sent home: ` + lost.slice(0, 5).join(' '));
  assert.ok(P.nudge(906.3, 1310.9), 'the lizardman of Scalemire');
});
