/* D-05 — leaving the world as in the old days (owner 2026-12-06, docs/server/LOGOUT.md, server/src/world/logout.ts,
   World.restOf): five minutes in the world, attackable, unless the character rests safely (an inn out of combat for two minutes,
   or its own secure camp with a bedroll). The gateway's side (sign-out, lost connection, another character) is
   tests/server/logout.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { World, type Actor } from '../../../server/src/world/world';
import { LOGOUT, inInn, safeRest, lingerLine, type Inn } from '../../../server/src/world/logout';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function body(bedroll: boolean) {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 10, dex: 10, int: 60, skills: [['camping', 50], ['magery', 30], ['meditation', 20]], town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  for (const s of Object.keys(ch.equip)) ch.equip[s] = null;
  ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'bedroll'); if (bedroll) ch.pack.items.push(SF.newItem('bedroll', 1));
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 11 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
function join(w: World, name: string, x: number, y: number, bedroll = false) {
  const ch = body(bedroll);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function inside(r: Inn) {
  for (let y = r[1] + .5; y < r[3]; y += .5) for (let x = r[0] + .5; x < r[2]; x += .5) if (COL.canStand(T.world, x, y)) return { x, y };
  throw new Error('nowhere to stand inside ' + r[4]);
}
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = !inInn(RES.inns, x, y); for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;

test('the old rule: five minutes in the world, two minutes out of combat for an inn', () => {
  assert.equal(LOGOUT.lingerSeconds, 300); assert.equal(LOGOUT.combatSeconds, 120);
  const inns: Inn[] = [[10, 10, 20, 16, 'kettle']];
  assert.ok(inInn(inns, 10, 10) && inInn(inns, 19.9, 15.9)); assert.ok(!inInn(inns, 20, 12) && !inInn(inns, 9.9, 12) && !inInn(inns, 12, 16));
  const at = (x: number, y: number, now: number, lastCombat: number, camp = false) => safeRest({ inns, x, y, now, lastCombat, camp });
  assert.equal(at(12, 12, 500, -99), 'inn');
  assert.equal(at(12, 12, 500, 400), null, 'a fight within two minutes: an inn does not take you out at once');
  assert.equal(at(12, 12, 520, 400), 'inn', 'two minutes after the last blow it does');
  assert.equal(at(30, 30, 500, -99), null, 'anywhere else: you stay');
  assert.equal(at(30, 30, 500, 499, true), 'camp', 'a secure camp works even after a fight');
  assert.match(lingerLine('Wren', 299.2), /Wren is still in the world for 300 more seconds/);
});

test('the inns come from the build: every town inn, the L-shaped wings and the King’s Rest upstairs', () => {
  const names = new Set(RES.inns.map(r => r[4]));
  for (const k of ['ab_lute', 'ab_drawbridge', 'ab_kingsrest', 'ab_gull', 'ab_lantern', 'mynoc', 'skara', 'moon']) assert.ok(names.has(k), 'inn ' + k);
  assert.ok(RES.inns.filter(r => r[4] === 'ab_kingsrest').length >= 3, 'the King’s Rest, its wing and its floor upstairs');
  for (const r of RES.inns) assert.ok(r[2] > r[0] && r[3] > r[1], 'a room with an inside: ' + r);
});

test('World.restOf: inside an inn out of combat, by your own secure camp with a bedroll, else nowhere', () => {
  const { w } = world();
  const kr = RES.inns.find(r => r[4] === 'ab_kingsrest')!, p = inside(kr);
  const guest = join(w, 'Guest', p.x, p.y);
  assert.equal(w.restOf('Guest'), 'inn');
  guest.lastCombat = w.now; assert.equal(w.restOf('Guest'), null, 'fresh from a fight');
  guest.lastCombat = w.now - LOGOUT.combatSeconds; assert.equal(w.restOf('Guest'), 'inn');
  const o = openPatch(6);
  const out = join(w, 'Out', o.x, o.y); assert.equal(w.restOf('Out'), null, 'open ground');
  const camper = join(w, 'Camper', o.x + 3, o.y, true);
  const fires = (w as any).firesOf('realm');
  fires.push({ x: Math.floor(o.x + 3) + 1, y: Math.floor(o.y), by: 'Camper', until: w.now + 999, secureAt: w.now + 30, said: false });
  assert.equal(w.restOf('Camper'), null, 'the camp is not secure yet');
  fires[0].secureAt = w.now; assert.equal(w.restOf('Camper'), 'camp');
  camper.lastCombat = w.now; assert.equal(w.restOf('Camper'), 'camp', 'a secure camp counts after a fight');
  out.s.x = camper.s.x; out.s.y = camper.s.y + .5; assert.equal(w.restOf('Out'), null, 'someone else’s fire is only a cooking fire to you');
  camper.ch.pack.items = camper.ch.pack.items.filter((i: any) => i.id !== 'bedroll'); assert.equal(w.restOf('Camper'), null, 'no bedroll');
  assert.equal(w.restOf('Nobody'), null);
});

test('a lingering character (its player gone) stays in the world and creatures still attack it', () => {
  const { w, out } = world(); const o = openPatch(12);
  const a = join(w, 'Gone', o.x, o.y); w.detach('Gone'); w.populations.get('realm')!.clear(); const hp0 = a.hp;
  const wolf = w.populations.get('realm')!.spawnAt(keyOf('dire_wolf'), o.x + 3, o.y)!;
  let i = 0; for (; i < 4000 && a.hp >= hp0 && !a.ghost; i++) w.step();   // nothing is sent to a player who is gone: the body's health tells
  assert.ok(a.hp < hp0 || a.ghost, 'the wolf hurts the body left in the world'); assert.equal(wolf.target, a.nid);
  assert.ok(a.lastCombat > 0, 'a lingering body in a fight is in combat');
});
