/* Server Stability v1 (v0.75): the server keeps the combat stance (war mode) and the world tick survives a failing system. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { playerSwing, creatureBlow, weaponOf, monT2A, swingDelay } from '../../../server/src/world/combat';
import { World, COMBAT, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
const lcg = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = fighter(), extra: any = {}) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', ...extra }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const events = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);

test('protocol v8: war { on } from clients, nothing else in it', () => {
  assert.ok(P.PROTOCOL_VERSION >= 8); assert.ok(P.CLIENT.includes('war'));
  const msg = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'war', p }));
  assert.equal(msg({ on: true }).ok, true); assert.equal(msg({ on: false }).ok, true);
  for (const bad of [{}, { on: 1 }, { on: 'yes' }, { on: true, armed: 5 }]) assert.equal(msg(bad).ok, false, JSON.stringify(bad));
});

test('war mode: peace by default, arming takes the stance, peace stands the attack down, and nothing swings from peace', () => {
  const { w, out } = world(12); const o = openPatch(12); const a = join(w, 'Stance', o.x, o.y); pop(w).clear();
  assert.equal(a.war, false, 'peace on entering the world'); assert.equal((w.selfPayload(a) as any).war, false);
  const boar = pop(w).spawnAt(keyOf('boar'), o.x + 1, o.y)!; assert.ok(boar); boar.ward = 0;
  assert.equal(w.target('Stance', boar.nid), null); assert.equal(a.war, true, 'arming takes the stance'); assert.equal((w.selfPayload(a) as any).war, true);
  assert.equal(w.setWar('Stance', false), null); assert.equal(a.armed, 0, 'back to peace stands down'); assert.equal(a.war, false);
  // a forged state (armed while at peace) never swings
  a.armed = boar.nid; a.war = false; out.length = 0; for (let i = 0; i < 80; i++) w.step();
  assert.equal(events(out, a).filter(e => e.a === a.nid && (e.k === 'hit' || e.k === 'miss')).length, 0, 'no swing from peace'); assert.equal(a.armed, 0);
  assert.equal(w.setWar('Stance', true), null); assert.equal(a.war, true); assert.equal(a.armed, 0, 'war mode alone arms on nothing');
});

test('war mode: a ghost is at peace and cannot take the stance', () => {
  const { w } = world(12); const o = openPatch(12); const a = join(w, 'Shade', o.x, o.y, fighter(), { ghost: true }); pop(w).clear();
  assert.equal(a.war, false); assert.equal(w.setWar('Shade', true), 'You cannot fight now.'); assert.equal(a.war, false);
  assert.equal(w.setWar('Shade', false), null); assert.equal(w.setWar('Nobody', true), 'Combat is not available.');
});

test('a system that throws does not stop the world: the tick goes on, the error is counted and the rest still runs', () => {
  const { w } = world(12); const o = openPatch(12); const a = join(w, 'Steady', o.x, o.y); const seen: string[] = []; w.onError = where => seen.push(where);
  const p = pop(w), step0 = p.step.bind(p); let calls = 0; p.step = () => { calls++; throw new Error('boom'); };
  const t0 = w.tick; let s = 0; for (let i = 0; i < 10; i++) { w.input('Steady', [{ s: s++, x: 1, y: 0, w: 1 }]); assert.doesNotThrow(() => w.step()); }
  assert.equal(w.tick - t0, 10); assert.equal(calls, 10); assert.equal(w.stats.errors, 10); assert.ok(seen.every(x => x === 'creatures'));
  assert.ok(a.s.x > o.x, 'movement still ran in the ticks where creatures failed'); assert.ok(w.stats.lastTickAt > 0);
  p.step = step0; const e0 = w.stats.errors; w.step(); assert.equal(w.stats.errors, e0, 'healthy again once the system recovers');
});

test('the running loop survives a whole step that throws (it used to stop for good)', async () => {
  const { w } = world(12); w.onError = () => {}; const real = w.step.bind(w); let n = 0;
  w.step = () => { n++; if (n % 2) throw new Error('boom'); real(); };
  w.start(); await new Promise(r => setTimeout(r, 400)); w.stop();
  assert.ok(n >= 5, `the loop kept calling step (${n} calls)`); assert.ok(w.stats.errors >= 2);
});

test('an error log flood is capped: the first 20, then one in a hundred', () => {
  const { w } = world(12); const o = openPatch(12); join(w, 'Flood', o.x, o.y); let logged = 0; w.onError = () => { logged++; };
  const p = pop(w); p.step = () => { throw new Error('boom'); }; for (let i = 0; i < 250; i++) w.step();
  assert.equal(w.stats.errors, 250); assert.equal(logged, 20 + 2);
});
