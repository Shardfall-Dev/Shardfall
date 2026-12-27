/* MP-05-09e the dungeons' summoners online: the Gilded Wyrm's brood, the Lich's risen knights, the Archdaemon's flood and bound
   daemons, the Tithe-priests' bound daemons, on the offline game's rules (src/giltmaw.js gmTick, src/sorrowstone.js srTick,
   src/wyrmhold.js whTick). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { SUMMON, bossStage, bossCall, inPool, summonSpawner } from '../../../server/src/world/summons';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const led = new Ledger(); w.ledger = led; w.openRealm('realm', false);
  return { w, out, saved, led };
}
function join(w: World, name: string, x: number, y: number, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1) => { a.ch.pack.items.push(SF.newItem(id, qty)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}
const standable = (c: number[]) => { try { beside(c[0], c[1]); return true; } catch { return false; } };


const SM = RES.summons;
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !s.key.startsWith('fx:') && !s.key.startsWith('sm:'))!;
/* the realm's population with the summoner standing at its post and a character at its side, the creature fighting her */
function fight(type: string) {
  const { w, out, led } = world(); const p = w.population('realm', false)!; const s = spawner(type);
  const c = p.spawnAt(s.key, s.x, s.y)!; assert.ok(c, 'a ' + type + ' at its post');
  const at = beside(Math.floor(s.x), Math.floor(s.y)); const a = join(w, 'Nim', at.x, at.y);
  c.state = 'stalk'; c.target = a.nid;
  return { w, out, led, p, c, a };
}
const summons = (out: [Actor, string, any][]) => out.filter(m => m[1] === 'combat' && m[2].k === 'summon').map(m => m[2]);
const called = (p: any, type: string) => [...p.creatures].filter((m: any) => m.type === type);

test('the summons are the game build’s: a spawner for each called kind that never fills, the Lich’s four places, the altar and its pools', () => {
  for (const t of ['kings_reflection', 'wyrm_brood', 'risen_knight', 'bound_daemon']) {
    const s = DATA.spawners.find(o => o.key === summonSpawner(t)); assert.ok(s, t); assert.equal(s!.max, 0); assert.ok(DATA.species[t], t);
  }
  assert.equal(SM.risen.length, 4); assert.ok(SM.altar); assert.equal(SM.pools.length, 6);
  for (const t of ['gilded_wyrm', 'sorrow_lich', 'archdaemon', 'tithe_priest', 'tithe_high_priest']) assert.ok(spawner(t), t);
});

test('the rules: life stages, what each stage calls and where, the pools', () => {
  assert.equal(bossStage('gilded_wyrm', 501, 1000), 0); assert.equal(bossStage('gilded_wyrm', 500, 1000), 1);
  assert.equal(bossStage('sorrow_lich', 700, 900), 0); assert.equal(bossStage('sorrow_lich', 600, 900), 1); assert.equal(bossStage('sorrow_lich', 300, 900), 2);
  assert.equal(bossStage('archdaemon', 100, 1600), 2); assert.equal(bossStage('daemon', 1, 100), 0);
  const b = bossCall('gilded_wyrm', 1, 10, 10, SM)!; assert.equal(b.call!.type, 'wyrm_brood'); assert.deepEqual(b.call!.at, [[8.2, 10.6], [10, 11.2], [11.8, 10.6]]); assert.equal(b.call!.fade, 45);
  assert.deepEqual(bossCall('sorrow_lich', 1, 0, 0, SM)!.call!.at, SM.risen.slice(0, 2)); assert.deepEqual(bossCall('sorrow_lich', 2, 0, 0, SM)!.call!.at, SM.risen.slice(2, 4));
  assert.equal(bossCall('sorrow_lich', 1, 0, 0, SM)!.call!.fade, 60);
  assert.ok(bossCall('archdaemon', 1, 0, 0, SM)!.flood); assert.deepEqual(bossCall('archdaemon', 2, 0, 0, SM)!.call!.at, [[SM.altar![0] - 2, SM.altar![1] + 1.6], [SM.altar![0] + 2, SM.altar![1] + 1.6]]);
  const [px, py] = SM.pools[0]; assert.ok(inPool(SM, px + .5, py)); assert.ok(!inPool(SM, px, py + 1)); assert.ok(!inPool(SM, px + 1.2, py));
});

test('the False King splits at half his life, once: two reflections stalk his foe, carry nothing and fade after 40 s', () => {
  const { w, out, p, c, a } = fight('false_king');
  ticks(w, 1.5); assert.equal(summons(out).length, 0, 'whole at full life');
  c.hp = Math.floor(c.max * .5); ticks(w, 1.2);
  const s = summons(out); assert.equal(s.length, 1); assert.equal(s[0].say, 'Which of us is the King?'); assert.equal(s[0].woke.length, 2);
  const two = called(p, 'kings_reflection'); assert.equal(two.length, 2); for (const m of two) { assert.equal(m.target, a.nid); assert.equal(m.max, 60); }
  c.hp = 5; ticks(w, 2); assert.equal(summons(out).length, 1, 'once');
  ticks(w, 39); assert.equal(called(p, 'kings_reflection').length, 0, 'faded');
});

test('the Gilded Wyrm calls three of its brood at half its life, once; they stalk its foe and slither back after 45 s', () => {
  const { w, out, p, c, a } = fight('gilded_wyrm');
  ticks(w, 1.5); assert.equal(summons(out).length, 0, 'nothing at full life');
  c.hp = Math.floor(c.max * .5); ticks(w, 1.2);
  const s = summons(out); assert.equal(s.length, 1); assert.equal(s[0].kind, 'gilded_wyrm'); assert.equal(s[0].say, '*the hoard stirs*'); assert.equal(s[0].woke.length, 3);
  const brood = called(p, 'wyrm_brood'); assert.equal(brood.length, 3);
  for (const m of brood) { assert.equal(m.target, a.nid); assert.equal(m.sp.key, 'sm:wyrm_brood'); }
  c.hp = 5; ticks(w, 2); assert.equal(summons(out).length, 1, 'each stage once');
  ticks(w, 44); assert.equal(called(p, 'wyrm_brood').length, 0, 'slithered back');
  assert.equal(out.filter(m => m[1] === 'combat' && m[2].k === 'banished').length >= 3, true);
});

test('the Lich raises two grave knights at its sarcophagi at two thirds and two more at one third; they crumble after a minute', () => {
  const { w, out, p, c } = fight('sorrow_lich');
  c.hp = Math.floor(c.max * 2 / 3); ticks(w, 1.2);
  let s = summons(out); assert.equal(s.length, 1); assert.equal(s[0].stage, 1); assert.equal(s[0].say, '*Rise, my sorrowing lords*');
  const k1 = called(p, 'risen_knight'); assert.equal(k1.length, 2);
  for (const [i, m] of k1.entries()) assert.ok(Math.hypot(m.s.x - SM.risen[i][0], m.s.y - SM.risen[i][1]) < 4 || Math.hypot(m.s.x - c.s.x, m.s.y - c.s.y) < 4, 'risen at a sarcophagus (and walked at most a second)');
  c.hp = Math.floor(c.max / 3); ticks(w, 1);
  s = summons(out); assert.equal(s.length, 2); assert.equal(s[1].stage, 2); assert.equal(called(p, 'risen_knight').length, 4);
  ticks(w, 59); assert.equal(called(p, 'risen_knight').length, 2, 'the first two crumbled');
  ticks(w, 2); assert.equal(called(p, 'risen_knight').length, 0);
});

test('a heavy blow past both stages at once calls both (the Lich)', () => {
  const { w, out, p, c } = fight('sorrow_lich');
  c.hp = 1; ticks(w, 1.2);
  assert.deepEqual(summons(out).map(s => s.stage), [1, 2]); assert.equal(called(p, 'risen_knight').length, 4);
});

test('the Archdaemon floods its hall at two thirds: the near are told, a character in a pool burns 12 a second for 40 s', () => {
  const { w, out, c, a } = fight('archdaemon');
  const [px, py] = SM.pools.find(q => COL.canStand(T.world, q[0], q[1]))!;
  c.hp = Math.floor(c.max * 2 / 3); c.state = 'idle'; c.target = 0; ticks(w, 1.2);
  const s = summons(out); assert.equal(s.length, 1); assert.equal(s[0].say, '*DROWN IN WHAT YOU OWE*'); assert.deepEqual(s[0].woke, []);
  const told = msgs(out, a, 'combat').filter(m => m.k === 'flood'); assert.equal(told.length, 1); assert.ok(told[0].left >= 39 && told[0].left <= 40);
  a.s.x = px; a.s.y = py; const hp0 = a.hp = 400; ticks(w, 3);
  const burns = msgs(out, a, 'combat').filter(m => m.k === 'burn' && m.t === a.nid);
  assert.ok(burns.length >= 2 && burns.length <= 3, 'once a second'); assert.equal(a.hp, hp0 - 12 * burns.length);
  a.s.x = px + 3; const hp1 = a.hp; ticks(w, 2); assert.equal(a.hp, hp1, 'out of the pool, no burn');
  ticks(w, 40); a.s.x = px; a.s.y = py; const hp2 = a.hp; ticks(w, 2); assert.equal(a.hp, hp2, 'the flood has drained');
  assert.equal(msgs(out, a, 'combat').filter(m => m.k === 'flood').length, 1, 'told once');
});

test('at one third the Archdaemon tears two bound daemons out of the altar fire; they are pulled back after 45 s', () => {
  const { w, out, p, c, a } = fight('archdaemon');
  c.hp = Math.floor(c.max / 3); ticks(w, 1.2);
  const s = summons(out); assert.deepEqual(s.map(o => o.stage), [1, 2]); assert.equal(s[1].say, '*COME, MY BOUND*');
  const bound = called(p, 'bound_daemon'); assert.equal(bound.length, 2); for (const m of bound) assert.equal(m.target, a.nid);
  ticks(w, 46); assert.equal(called(p, 'bound_daemon').length, 0);
});

test('a Tithe-priest fighting a character within 10 m calls a bound daemon, then waits 40 s; an idle or far priest calls nothing', () => {
  const { w, out, p, c, a } = fight('tithe_priest');
  c.state = 'idle'; c.target = 0; ticks(w, 2); assert.equal(summons(out).length, 0, 'idle');
  c.state = 'stalk'; c.target = a.nid; ticks(w, 1.2);
  let s = summons(out); assert.equal(s.length, 1); assert.equal(s[0].kind, 'tithe_priest'); assert.equal(s[0].say, '*By the Tithe, rise!*'); assert.equal(called(p, 'bound_daemon').length, 1);
  ticks(w, 30); c.state = 'stalk'; c.target = a.nid; assert.equal(summons(out).length, 1, 'waits 40 s');
  a.ghost = true; ticks(w, 12); assert.equal(summons(out).length, 1, 'not on a ghost'); a.ghost = false;
  c.state = 'stalk'; c.target = a.nid; ticks(w, 1.2); assert.equal(summons(out).length, 2, 'again after 40 s');
});

test('the summoned carry nothing and are not brought back after a restart', () => {
  const { w, p, c } = fight('gilded_wyrm');
  c.hp = 1; ticks(w, 1.2); assert.equal(called(p, 'wyrm_brood').length, 3);
  for (const t of ['kings_reflection', 'wyrm_brood', 'risen_knight', 'bound_daemon']) { const d = DATA.species[t] as any; assert.ok(!d.rare, t + ' has no rare drop'); }
  const saved = p.pack(); const { w: w2 } = world(); const p2 = w2.population('realm', false)!; const r = p2.unpack(saved, 5);
  assert.equal(called(p2, 'wyrm_brood').length, 0); assert.ok(r.dropped >= 3);
});
