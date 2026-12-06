/* MP-04-04a (Server Living World step 6, first part): camps online. The game's camps (src/ecology.js ecoGenerate, SIM.newCamp)
   are exported with their strength and recovery; on the server a camp whose last member dies is cleared: nobody comes back for
   its recovery time, then one member every trickle seconds until it is full. The record is saved with the population and moves
   on by the time the server was down; a member that leaves without dying (tamed, sunk at dawn, banished) clears nothing. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type PopulationData, type Creature } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash); const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const join = (w: World, name: string, x: number, y: number) => { const c = ch(), ctx = MV.ctxFor(SF, c); return w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: ctx.stamMax, ctx, ch: c }).actor; };
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const CAMP = 'silkwood';   // giant spiders (3) and a dread spider (1): no packs, no night dead, so every return is one member
const RECOVER = 30, TRICKLE = 5;
/* the real data with Silkwood's recovery shortened and its spawners on a one-second pace, so a test sees a whole recovery */
const QUICK: PopulationData = Object.assign({}, DATA, {
  camps: DATA.camps.map(c => c.id === CAMP ? Object.assign({}, c, { recover: RECOVER, trickle: TRICKLE }) : c),
  spawners: DATA.spawners.map(s => s.camp === CAMP ? Object.assign({}, s, { delay: 1 }) : s) });
const somebody = { nid: 999_999, s: { x: 0, y: 0 }, speed: 0, ghost: false };
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };
async function server(store: MemoryWorldStore, clock: { ms: number }, data = QUICK) {
  const w = new World(T, { creatures: { data, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const living = new Living(w, store, { now: () => clock.ms, log: () => {} });
  await living.boot([REALM]);
  return { w, living, p: w.populations.get(REALM)! };
}
const members = (p: { creatures: Set<Creature> }) => [...p.creatures].filter(c => c.sp.camp === CAMP);
const wipe = (p: any) => { for (const c of members(p)) assert.equal(p.hurt(c, 99_999, somebody), true); };

test('the build exports every camp with the game’s strength and recovery, and every camp spawner names one', () => {
  const ids = new Set(DATA.camps.map(c => c.id));
  for (const id of ['kragmaw', 'greywolf', 'brigands', 'cutpurse', 'barrows', 'silkwood', 'trollgate', 'scalemire', 'harpyroost', 'hollowdeep', 'wyrmhold']) assert.ok(ids.has(id), id);
  for (const s of DATA.spawners) if (s.camp) assert.ok(ids.has(s.camp), s.key);
  for (const c of DATA.camps) {
    const sum = DATA.spawners.filter(s => s.camp === c.id).reduce((n, s) => n + s.max, 0);
    assert.ok(c.cap >= sum, c.id + ' holds its spawners: ' + c.cap + ' >= ' + sum);
    assert.equal(c.recover, c.kind === 'guard' ? 900 : 1500, c.id); assert.equal(c.trickle, 75, c.id);   // ecology.js: dungeon mouths 15 min, camps 25 min
  }
});

test('a camp whose last member dies is cleared: silent for its recovery time, then one member every trickle until it is full', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w, p } = await server(store, clock);
  const heard: any[] = []; const sink = (w as any).sink.bind(w); (w as any).sink = (a: any, type: string, payload: any) => { if (payload && payload.k === 'camp') heard.push(payload); return sink(a, type, payload); };
  const full = members(p).length; assert.equal(full, 4, 'Silkwood is full at boot'); assert.equal(p.campInfo(CAMP)!.alive, 4);
  const one = members(p)[0]; assert.equal(p.hurt(one, 99_999, somebody), true);
  assert.equal(p.campInfo(CAMP)!.cleared, false, 'one death does not clear a camp');
  run(w, 3); assert.equal(members(p).length, 4, 'a camp still standing refills at its spawners’ pace');
  wipe(p); const info = p.campInfo(CAMP)!;
  assert.equal(info.cleared, true); assert.equal(info.clears, 1); assert.equal(info.alive, 0); assert.ok(info.quietFor > RECOVER - 1);
  assert.equal(p.stats.campsCleared, 1); assert.equal(w.stats.campsCleared, 1);
  run(w, RECOVER - 2); assert.equal(members(p).length, 0, 'nothing stirs while the camp recovers');
  run(w, 4); assert.equal(members(p).length, 1, 'the first one comes back');
  run(w, TRICKLE - 3); assert.equal(members(p).length, 1, 'then one per trickle, not all at once');
  run(w, 2); assert.equal(members(p).length, 2);
  run(w, TRICKLE * 3); assert.equal(members(p).length, 4, 'full again');
  const back = p.campInfo(CAMP)!; assert.equal(back.cleared, false); assert.equal(back.alive, 4); assert.equal(back.clears, 1);
  assert.equal(p.stats.campsRecovered, 1); assert.equal(p.stats.campReturns, 4);
  assert.deepEqual(heard, [], 'nobody was near to hear it');
});

test('those near the camp are told it falls silent; a member that leaves without dying never clears it', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w, p } = await server(store, clock);
  const camp = DATA.camps.find(c => c.id === CAMP)!; const got: any[] = [];
  const sink = (w as any).sink.bind(w); (w as any).sink = (a: any, type: string, payload: any) => { if (type === 'combat' && payload.k === 'camp') got.push([a.characterId, payload]); return sink(a, type, payload); };
  const near = join(w, 'Near', camp.x - 30, camp.y), far = join(w, 'Far', camp.x - 60, camp.y); (near as any).viewing = true; (far as any).viewing = true;
  const [a, ...rest] = members(p);
  assert.ok(p.banish(a)); for (const c of rest) p.hurt(c, 99_999, somebody);   // one banished, then the rest killed: the last death clears
  assert.equal(p.campInfo(CAMP)!.cleared, true);
  assert.deepEqual(got, [['Near', { k: 'camp', ph: 'cleared', camp: CAMP, name: 'Silkwood', clears: 1 }]], 'only the one within view of the camp');
  w.remove('Near'); w.remove('Far');
  run(w, RECOVER + TRICKLE * 4 + 2); assert.equal(members(p).length, 4);
  for (const c of members(p)) assert.ok(p.banish(c)); assert.equal(p.campInfo(CAMP)!.cleared, false, 'all of them gone without dying: not cleared');
  assert.equal(p.campInfo(CAMP)!.alive, 0);
});

test('a restart: a cleared camp stays silent for what is left of its recovery, and gets back only the members it would have while away', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock);
  wipe(a.p); run(a.w, 10); await a.living.save();
  const row = (store.rows.get(REALM)!.get('population')!.data as any).camps[CAMP];
  assert.equal(row.cleared, true); assert.equal(row.clears, 1); assert.ok(row.rec >= RECOVER - 11 && row.rec <= RECOVER - 9, 'seconds left of the recovery: ' + row.rec);

  clock.ms += 5_000;   // back after five seconds: still recovering
  const b = await server(store, clock);
  assert.equal(members(b.p).length, 0, 'still silent'); const ib = b.p.campInfo(CAMP)!;
  assert.equal(ib.cleared, true); assert.equal(ib.clears, 1); assert.ok(Math.abs(ib.quietFor - (row.rec - 5)) <= 1.01, 'its recovery ran on: ' + ib.quietFor);
  await b.living.save();

  const quiet = (store.rows.get(REALM)!.get('population')!.data as any).camps[CAMP].rec;
  clock.ms += (quiet + TRICKLE + 1) * 1000;   // back just after two trickles' worth of returns
  const c = await server(store, clock);
  assert.equal(members(c.p).length, 2, 'two came back while the server was down, not the whole camp');
  assert.equal(c.p.campInfo(CAMP)!.cleared, true, 'still recovering'); assert.equal(c.p.campInfo(CAMP)!.alive, 2);
  await c.living.save();

  clock.ms += 3600_000;   // an hour later: full
  const d = await server(store, clock);
  assert.equal(members(d.p).length, 4); assert.equal(d.p.campInfo(CAMP)!.cleared, false); assert.equal(d.p.campInfo(CAMP)!.clears, 1, 'the count of clearances is kept');
});

test('a camp never cleared is unchanged by a restart, a row saved before camps were kept still restores, and a bad camp record is read safely', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const a = await server(store, clock, DATA);
  const kr = () => [...a.p.creatures].filter(c => c.sp.camp === 'kragmaw').length, k0 = kr(); assert.ok(k0 >= 8, 'Kragmaw at boot: ' + k0);
  await a.living.save();
  const pop = store.rows.get(REALM)!.get('population')! as any; delete pop.data.camps;   // as written by the server before MP-04-04a
  const b = await server(store, clock, DATA);
  assert.equal([...b.p.creatures].filter(c => c.sp.camp === 'kragmaw').length, k0);
  assert.equal(b.p.campInfo('kragmaw')!.alive, k0); assert.equal(b.p.campInfo('kragmaw')!.cleared, false);
  await b.living.save();
  const pop2 = store.rows.get(REALM)!.get('population')! as any;
  pop2.data.camps.kragmaw = { ever: true, cleared: true, rec: 1e12, next: -5, clears: -3 }; pop2.data.camps.nowhere = { cleared: true };
  const c = await server(store, clock, DATA); const ic = c.p.campInfo('kragmaw')!;
  assert.ok(ic.quietFor <= 1500, 'a recovery never longer than the camp’s own: ' + ic.quietFor); assert.equal(ic.clears, 0);
  assert.equal(c.p.campInfo('nowhere'), null);
});
