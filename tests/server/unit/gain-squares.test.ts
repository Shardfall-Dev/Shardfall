/* 8x8 gain squares and the keen hour (owner, 2026-12-18; docs/design/GAIN_SQUARES.md). The shared rule (src/skills.js SK.MACRO,
   SK.POWER) as the game and the server both load it, then the server's hooks: where a player's gains count (SK.locate, which a
   sailing ship's deck carries along), the word the player gets the first time a square holds a gain back, and the keen hour's
   play clock (World.keenStep), kept in memory per character and day. */
import test from 'node:test';
import assert from 'node:assert/strict';
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, KEEN_TICKS, type Actor } from '../../../server/src/world/world';
import path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..');
const R = adapter.load(); const SF = R.SF; const SK = SF.SK; const CR = SF.CREATION;
let n = 0;
function person(skills: [string, number][] = [['magery', 50], ['hiding', 40], ['swordsmanship', 50]]) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['mining', 50], ['lumberjacking', 30], ['fishing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  for (const [k, val] of skills) ch.skills[k].v = val * 10;   // the skills under test, set straight
  return ch;
}
const always = () => 0;   // every roll passes: every use would teach
const use = (ch: any, key: string, at: any, now: number, extra: any = {}) => SK.use(ch, key, .5, true, Object.assign({ rng: always, now, at }, extra));

test('one square teaches a skill three times in five minutes, then nothing until you move on or wait', () => {
  const ch = person(); const at = { x: 100.5, y: 200.5, sect: 0 };
  const got = [0, 1, 2, 3, 4].map(i => use(ch, 'hiding', at, i * 10).gained);
  assert.deepEqual(got, [true, true, true, false, false], 'three gains, then the square is spent');
  const held = use(ch, 'hiding', at, 60); assert.equal(held.reason, SK.MACRO_REASON); assert.ok(held.square);
  assert.equal(use(ch, 'hiding', { x: 100.9, y: 207.9, sect: 0 }, 61).gained, false, 'the same 8 m square (100–107, 200–207) is still spent');
  assert.equal(use(ch, 'hiding', { x: 108.1, y: 200.5, sect: 0 }, 62).gained, true, 'one step into the next square teaches again');
  assert.equal(use(ch, 'hiding', at, 300).gained, true, 'five minutes after the first gain, the old square teaches again');
  assert.equal(use(ch, 'magery', at, 63).gained, true, 'each skill keeps its own count');
});

test('the limit is gentle: early skills, weapon skills, Tactics, Parrying and the crafts are never held, nor anyone the host cannot place', () => {
  const ch = person([['magery', 50], ['hiding', 5], ['swordsmanship', 50]]); const at = { x: 10, y: 10, sect: 0 };
  for (let i = 0; i < 6; i++) assert.equal(use(ch, 'hiding', at, i).gained, true, 'under 10.0 every gain is kept (hiding 5.0)');
  const sw = person();
  for (let i = 0; i < 6; i++) assert.equal(use(sw, 'swordsmanship', at, i).gained, true, 'a weapon skill trains where it fights');
  for (const k of ['tactics', 'parrying', 'blacksmithy', 'tailoring', 'alchemy']) assert.ok(SK.MACRO.free.has(k), k + ' is free');
  const anywhere = person(); for (let i = 0; i < 6; i++) assert.equal(SK.use(anywhere, 'hiding', .5, true, { rng: always, now: i }).gained, true, 'no position, no square (creatures, adventurers)');
  assert.equal(SK.MACRO.size, 8); assert.equal(SK.MACRO.allowance, 3); assert.equal(SK.MACRO.window, 300);
});

test('the first refusal in a while is worth a word; the next are quiet', () => {
  const ch = person(); const at = { x: 0, y: 0, sect: 0 }; const told: string[] = [];
  const was = SK.onSquare; SK.onSquare = (_c: any, k: string) => told.push(k);
  try { for (let i = 0; i < 8; i++) use(ch, 'hiding', at, i); } finally { SK.onSquare = was; }
  assert.deepEqual(told, ['hiding'], 'one word for five refusals');
});

test('the keen hour: three times the chance of a gain (never its size), for the first hour of play each day', () => {
  const ch = person([['hiding', 80]]); const v0 = ch.skills.hiding.v;
  const base = SK.gainChance(v0, .5, true); const r = SK.use(ch, 'hiding', .5, true, { rng: () => .99, now: 0, power: true });
  assert.ok(Math.abs(r.gc - Math.min(1, base * 3)) < 1e-9, 'gain chance ×3'); assert.equal(r.power, true);
  assert.equal(SK.use(person([['hiding', 80]]), 'hiding', .5, true, { rng: () => .99, now: 0, power: false }).gc, base, 'off: the usual chance');
  const hi = person([['hiding', 80]]); const g = SK.use(hi, 'hiding', .5, true, { rng: () => 0, now: 0, power: true }); assert.equal(g.amount, 1, 'a gain over 10.0 is still 0.1');
  let c = SK.powerClock(null, 'd1', 0); assert.ok(c.began && c.on, 'a new day begins it');
  c = SK.powerClock(c.st, 'd1', 3599); assert.ok(c.on && !c.ended);
  c = SK.powerClock(c.st, 'd1', 1); assert.ok(!c.on && c.ended, 'an hour of play ends it, and says so once');
  c = SK.powerClock(c.st, 'd1', 500); assert.ok(!c.on && !c.ended && !c.began);
  c = SK.powerClock(c.st, 'd2', 1); assert.ok(c.on && c.began, 'the next day it comes back');
});

/* the server */
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } }); const out: [Actor, string, any][] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
function join(w: World, name: string, x: number, y: number, ch = person()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}

test('online the server places its players: the square follows the character, and a sailing deck carries it into new squares', () => {
  const { w, out } = world(); const a = join(w, 'ilse', 120.5, 280.5);
  const g = (now: number) => SK.use(a.ch, 'hiding', .5, true, { rng: always, now }).gained;
  assert.deepEqual([g(0), g(1), g(2), g(3)], [true, true, true, false], 'SK.locate puts the gains in the character’s square');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'square' && m[2].skill === 'hiding'), 'the player is told once');
  a.s.x += 9; assert.equal(g(4), true, 'the ship sailed on 9 m with her on deck (world.ts moves people aboard): a new square');
  const stranger = person(); assert.equal(SK.use(stranger, 'hiding', .5, true, { rng: always, now: 0 }).gained, true);
});

test('online the keen hour runs on each character’s own play clock and is told at its start and end', () => {
  const { w, out } = world(); let day = '2026-12-18'; w.today = () => day;
  const a = join(w, 'ilse', 120.5, 280.5); const b = join(w, 'bram', 130.5, 280.5);
  w.keenStep(1); assert.ok(a.keen && b.keen, 'joining today starts it');
  const said = (who: Actor, on: boolean) => out.filter(m => m[0] === who && m[2] && m[2].k === 'keen' && m[2].on === on).length;
  assert.equal(said(a, true), 1);
  assert.equal(SK.use(a.ch, 'magery', .5, true, { rng: () => .99, now: 0 }).power, true, 'SK.powerOf reads the actor');
  b.viewing = false;
  w.keenStep(3600); assert.ok(!a.keen, 'an hour of play later it is over'); assert.equal(said(a, false), 1);
  assert.equal(w.keen.get('bram')!.used, 1, 'a character not in view does not spend it'); assert.ok(b.keen);
  w.keenStep(10); assert.equal(said(a, true), 1, 'not begun twice in a day');
  day = '2026-12-19'; w.keenStep(1); assert.ok(a.keen); assert.equal(said(a, true), 2, 'tomorrow it begins again');
  assert.ok(KEEN_TICKS > 0 && KEEN_TICKS * 50 === 1000, 'the clock steps once a second');
});
