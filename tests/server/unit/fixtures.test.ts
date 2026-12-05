/* MP-05-09d dungeon fixtures online: Gilt Maw's hoard piles, Sorrowstone's tombs and mourning shrines, Wyrmhold's captives' cages
   and offering bowls, on the offline game's rules (src/giltmaw.js gmTake, src/sorrowstone.js srRob / srPray, src/wyrmhold.js
   whFree / whTake and their ticks) with the server's random stream. */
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
import { FIX, fixtureReward, fixtureWakes, fixtureOmen, fxSpawner } from '../../../server/src/world/fixtures';
import { packGround, unpackGround } from '../../../server/src/world/ground';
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

/* a point a character can stand on within reach of a fixture */
function near(f: any) {
  const r = FIX.reach[f[0] as keyof typeof FIX.reach] - .2;
  for (let k = 0; k < 64; k++) { const ang = k * .39, d = .6 + (k % 4) * .3; if (d > r) continue; const x = f[1] + Math.cos(ang) * d, y = f[2] + Math.sin(ang) * d; if (COL.canStand(T.world, x, y)) return { x, y }; }
  throw new Error('nowhere to stand near ' + f.join(','));
}
const FX = RES.fixtures.list;
const idx = (kind: string, zone?: string) => FX.findIndex(f => f[0] === kind && (!zone || f[3] === zone));
const used = (out: [Actor, string, any][], a: Actor) => msgs(out, a, 'fixture').filter(m => m.k === 'state');
const fx = (w: World) => (w as any).fixturesOf('realm') as any[];

test('the fixtures are the game build’s: hoards, tombs, shrines, cages and bowls, each on a level with its numbers and spawners', () => {
  const n = (k: string) => FX.filter(f => f[0] === k).length;
  assert.equal(n('hoard'), 13); assert.equal(n('tomb'), 13); assert.equal(n('shrine'), 6); assert.equal(n('cage'), 6); assert.equal(n('bowl'), 3);
  for (const f of FX) assert.ok(RES.fixtures.levels[f[3]], 'numbers for ' + f[3]);
  assert.deepEqual(RES.fixtures.levels.gm1, { gold: [25, 70], wake: 'alligator' }); assert.deepEqual(RES.fixtures.levels.wh4.alarm, ['tithe_priest', 2]);
  const keys = new Set(DATA.spawners.map(s => s.key));
  for (const f of FX) for (const [type] of fixtureWakes(RES.fixtures, { i: 0, kind: f[0], x: f[1], y: f[2], zone: f[3], used: false, back: 0 }, 9, () => 0))
    { assert.ok(keys.has(fxSpawner({ x: f[1], y: f[2] }, type)), `a spawner for ${type} at ${f[0]} ${f[1]},${f[2]}`); assert.ok(DATA.species[type], type); }
  assert.ok(DATA.spawners.filter(s => s.key.startsWith('fx:')).every(s => s.max === 0), 'a fixture’s spawner never fills by itself');
  for (const f of FX) near(f);
});

test('the rules: what each fixture pays and calls, and when greed and shame turn', () => {
  const F = RES.fixtures, st = (kind: any, zone: string) => ({ i: 0, kind, x: 0, y: 0, zone, used: false, back: 0 });
  assert.deepEqual(fixtureReward(F, st('hoard', 'gm1'), () => 0), { gold: 25, goods: [] });
  assert.equal(fixtureReward(F, st('bowl', 'wh3'), () => 0).gold, 120 + 80);
  const tomb = fixtureReward(F, st('tomb', 'sr2'), () => 0); assert.equal(tomb.gold, 60); assert.deepEqual(tomb.goods.map(g => g[0]), [F.goods[0][0], F.rare[0][0]]);
  assert.equal(fixtureReward(F, st('cage', 'wh1'), () => .99).goods.length, 1); assert.equal(fixtureReward(F, st('shrine', 'sr1'), () => 0).gold, 0);
  assert.deepEqual(fixtureWakes(F, st('hoard', 'gm1'), 1, () => .4), [], 'gm1 wakes 35 %'); assert.equal(fixtureWakes(F, st('hoard', 'gm2'), 1, () => .4).length, 1);
  assert.deepEqual(fixtureWakes(F, st('tomb', 'sr3'), 3, () => .9).map(m => m[0]), ['pale_wraith']);
  assert.deepEqual(fixtureWakes(F, st('cage', 'wh2'), 0, () => .9).map(m => m[0]), ['tithe_flayer', 'tithe_flayer']);
  assert.deepEqual(fixtureWakes(F, st('bowl', 'wh2'), 0, () => .9)[0], ['bound_daemon', 1.5, 1.5, FIX.fade]);
  assert.deepEqual(fixtureOmen(st('hoard', 'gm1'), 3), { warn: true }); assert.deepEqual(fixtureOmen(st('hoard', 'gm1'), 4), { curse: 2 }); assert.deepEqual(fixtureOmen(st('hoard', 'gm3'), 4), { curse: 3 });
  assert.deepEqual(fixtureOmen(st('tomb', 'sr1'), 2), { warn: true }); assert.deepEqual(fixtureOmen(st('tomb', 'sr1'), 3), { mourn: true });
});

test('protocol: fixture names an index; fixture is a server message', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  assert.ok(ok('fixture', { i: 0 })); for (const p of [{}, { i: -1 }, { i: 'a' }, { i: 1, x: 2 }]) assert.equal(ok('fixture', p), false, JSON.stringify(p));
  assert.ok(P.SERVER.includes('fixture'));
});

test('a hoard pile: gold into the pack, journaled as loot and saved; used for the realm until it comes back out of sight', () => {
  const { w, out, led, saved } = world(); const i = idx('hoard', 'gm2'), f = FX[i], at = near(f); const a = join(w, 'Nim', at.x, at.y), b = join(w, 'Bo', at.x, at.y);
  fixRng(w, .99); const g0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.fixture('Nim', i), null);
  const took = msgs(out, a, 'fixture').find(m => m.k === 'took'); assert.ok(took.gold >= 50 && took.gold <= 120); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + took.gold);
  assert.ok(saved.includes('Nim')); const e = led.takeCharacter('Nim').filter(x => x.op === 'fixture.hoard'); assert.equal(e.length, 1); assert.equal(e[0].category, 'loot'); assert.equal(e[0].gold, took.gold); assert.deepEqual(e[0].moves, { Nim: took.gold });
  assert.deepEqual(used(out, b).at(-1), { k: 'state', i, used: true }, 'everyone in the realm sees the pile taken'); assert.deepEqual(w.fixturesUsed('realm'), [i]);
  assert.equal(w.fixture('Bo', i), null); assert.equal(msgs(out, b, 'fixture').at(-1).k, 'empty'); assert.equal(SF.count(b.ch.pack, 'gold'), g0);
  assert.match(w.fixture('Nim', idx('hoard', 'gm1'))!, /Walk up/);
  // it comes back only once its time is up and nobody is within 10 m
  ticks(w, FIX.back.hoard + 1); assert.ok(fx(w)[i].used, 'still used while they stand beside it');
  a.s.x += 30; b.s.x += 30; ticks(w, 1.1); assert.equal(fx(w)[i].used, false); assert.deepEqual(used(out, a).at(-1), { k: 'state', i, used: false });
});

test('greed: the Maw warns at the third pile on a level and curses the fourth; the curse is each character’s own', () => {
  const { w, out } = world(); const i = idx('hoard', 'gm3'), at = near(FX[i]); const a = join(w, 'Nim', at.x, at.y); fixRng(w, .99);
  (w as any).fxCount.set('Nim', { gm3: 3 });
  assert.equal(w.fixture('Nim', i), null); assert.equal(msgs(out, a, 'fixture').at(-1).curse, 3);
  assert.ok(msgs(out, a, 'combat').some(m => m.k === 'use' && m.ph === 'poisoned' && m.tier === 3), 'poisoned');
  const j = FX.findIndex((f, k) => k !== i && f[0] === 'hoard' && f[3] === 'gm3'); const at2 = near(FX[j]); const b = join(w, 'Bo', at2.x, at2.y);
  (w as any).fxCount.set('Bo', { gm3: 2 }); assert.equal(w.fixture('Bo', j), null); const m = msgs(out, b, 'fixture').at(-1); assert.equal(m.warn, true); assert.equal(m.curse, undefined);
});

test('a hoard can wake what sleeps under it, on the taker', () => {
  const { w, out } = world(); const i = idx('hoard', 'gm2'), at = near(FX[i]); const a = join(w, 'Nim', at.x, at.y); fixRng(w, .1);
  assert.equal(w.fixture('Nim', i), null);
  const ev = out.find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'fixture')![2]; assert.equal(ev.woke.length, 1); assert.equal(ev.woke[0][1], 'giant_serpent');
  const c = w.populations.get('realm')!.byNid.get(ev.woke[0][0])!; assert.ok(c); assert.equal(c.target, a.nid); assert.ok(Math.hypot(c.s.x - FX[i][1], c.s.y - FX[i][2]) < 2);
});

test('a tomb pays grave goods; past two on a level a pale wraith comes; a shrine heals, cures and forgives the shame', () => {
  const { w, out } = world(); const i = idx('tomb', 'sr2'), at = near(FX[i]); const a = join(w, 'Nim', at.x, at.y); fixRng(w, .99);
  (w as any).fxCount.set('Nim', { sr2: 2 }); const n0 = a.ch.pack.items.length;
  assert.equal(w.fixture('Nim', i), null);
  const took = msgs(out, a, 'fixture').find(m => m.k === 'took'); assert.ok(took.goods.length >= 1 && took.mourn); assert.ok(a.ch.pack.items.length > n0);
  const ev = out.find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'fixture')![2]; assert.deepEqual(ev.woke.map((x: any) => x[1]), ['pale_wraith']);
  const s = idx('shrine', 'sr2'), at2 = near(FX[s]); a.s.x = at2.x; a.s.y = at2.y;
  a.hp = 5; a.mana = 0; (w as any).poisonOn(a, 2); assert.ok((w as any).uses.get('Nim').poison);
  assert.equal(w.fixture('Nim', s), null);
  assert.equal(a.hp, SF.maxHp(a.ch)); assert.equal(a.mana, SF.maxMana(a.ch)); assert.equal((w as any).uses.get('Nim').poison, null);
  assert.deepEqual(msgs(out, a, 'fixture').filter(m => m.k === 'prayed').at(-1), { k: 'prayed', i: s, was: 3 }); assert.equal((w as any).fxCount.get('Nim').sr2, 0);
  assert.equal(w.fixture('Nim', s), null); assert.equal(msgs(out, a, 'fixture').at(-1).k, 'empty', 'burnt down until relit');
});

test('a cage frees its captive and the Tithe answers; a bowl’s bound daemon is pulled back after 45 s', () => {
  const { w, out } = world(); const i = idx('cage', 'wh2'), at = near(FX[i]); const a = join(w, 'Nim', at.x, at.y); fixRng(w, .5);
  assert.equal(w.fixture('Nim', i), null);
  const ev = out.find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'fixture')![2]; assert.deepEqual(ev.woke.map((x: any) => x[1]), ['tithe_flayer', 'tithe_flayer']);
  assert.equal(msgs(out, a, 'fixture').find(m => m.k === 'took').goods.length, 1);
  const bI = idx('bowl', 'wh3'), at2 = near(FX[bI]); a.s.x = at2.x; a.s.y = at2.y; const g0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.fixture('Nim', bI), null); assert.equal(SF.count(a.ch.pack, 'gold') - g0, msgs(out, a, 'fixture').at(-1).gold);
  const ev2 = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'fixture').at(-1)![2]; assert.equal(ev2.woke[0][1], 'bound_daemon');
  const p = w.populations.get('realm')!, d = p.byNid.get(ev2.woke[0][0])!; assert.ok(p.creatures.has(d));
  ticks(w, FIX.fade - 2); assert.ok(p.creatures.has(d), 'still here before its time'); ticks(w, 3);
  assert.ok(!p.creatures.has(d), 'pulled back'); assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'banished' && m[2].t === d.nid));
});

test('a full pack: the goods it cannot hold lie in a pile at the fixture (a ground source); a ghost and a stranger are refused', () => {
  const { w, out, led } = world(); const i = idx('cage', 'wh1'), at = near(FX[i]); const a = join(w, 'Nim', at.x, at.y); fixRng(w, .5);
  const cap = SF.EQ.capFor; SF.EQ.capFor = () => ({ slots: 0, kg: 0 });
  try { assert.equal(w.fixture('Nim', i), null); } finally { SF.EQ.capFor = cap; }
  assert.equal(msgs(out, a, 'fixture').find(m => m.k === 'took').left, true);
  const pile = [...w.remains.values()].find(r => r.pile && Math.hypot(r.s.x - FX[i][1], r.s.y - FX[i][2]) < .1); assert.ok(pile && pile.cont.items.length === 1);
  assert.ok(led.takeGround('realm').some(e => e.op === 'loot' && e.detail.fixture === i));
  a.ghost = true; assert.equal(w.fixture('Nim', idx('cage', 'wh2')), 'You cannot do that as a ghost.');
  a.ghost = false; assert.equal(w.fixture('Nim', 9999), 'There is nothing there.');
});
