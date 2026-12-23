/* Offline, game.js attackTick holds the weapon while a spell is being prepared (a held spell does not stop a swing). The server's
   fightStep must do the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch() {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let dx = -3; dx <= 3 && ok; dx++) for (let dy = -3; dy <= 3; dy++) ok = ok && stand(x + dx, y + dy); if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function fighter() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}

test('an armed character does not swing while preparing a spell, and does while holding one', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 } });
  const out: any[] = []; w.setSink((_a, t, p) => { if (t === 'combat') out.push(p); }); w.ledger = new Ledger();
  const at = openPatch(), ch = fighter();
  const a: Actor = w.add({ characterId: 'ilse', accountId: 'acc', realmId: 'realm', info: { characterId: 'ilse', name: 'Ilse', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: at, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  const c = w.populations.get('realm')!.spawnAt(DATA.spawners.find(o => o.type === 'grizzly_bear')!.key, at.x + .8, at.y)!; assert.ok(c); c.hp = c.max = 100000;
  const swings = () => out.filter(p => p.a === a.nid && (p.k === 'hit' || p.k === 'miss')).length;
  const run = (n: number) => { for (let i = 0; i < n; i++) { a.war = true; a.armed = c.nid; a.hp = SF.maxHp(ch); c.s.x = a.s.x + .8; c.s.y = a.s.y; w.step(); } };

  const prep = () => { a.mg.prep = { id: 'magery.43', scroll: false, t0: w.now, t1: w.now + 1e6, x0: a.s.x, y0: a.s.y, mp: 0 }; };
  for (let i = 0; i < 200; i++) { prep(); run(1); }   // the bear's blows break a preparation, so it is set again every tick
  assert.equal(swings(), 0, 'no swing during a preparation');
  a.mg.prep = null; a.mg.held = { id: 'magery.43', scroll: false, until: w.now + 1e6 };
  run(200);
  assert.ok(swings() > 0, 'a held spell does not stop the swing');
});

/* game.js applyBlow: a creature with bleed: [total, chance, seconds] (Wyrmhold's Tithe flayers) opens a bleeding wound. */
test('a Tithe flayer\'s blow can open a bleeding wound online, as offline', () => {
  assert.deepEqual(DATA.species.tithe_flayer.bleed, [24, .4, 6]);
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 } });
  const out: any[] = []; w.setSink((_a, t, p) => { if (t === 'combat') out.push(p); }); w.ledger = new Ledger();
  const at = openPatch(), ch = fighter();
  const a: Actor = w.add({ characterId: 'ilse', accountId: 'acc', realmId: 'realm', info: { characterId: 'ilse', name: 'Ilse', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: at, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  const c = w.populations.get('realm')!.spawnAt(DATA.spawners.find(o => o.type === 'tithe_flayer')!.key, at.x + .8, at.y)!; assert.ok(c);
  const bled = () => out.filter(p => p.k === 'wound' && p.t === a.nid && p.why === 'bleed').length;
  c.hp = c.max = 100000;   // it is struck first, so it fights back
  for (let i = 0; i < 3000 && !bled(); i++) { a.war = true; a.armed = c.nid; a.hp = SF.maxHp(ch); c.s.x = a.s.x + .8; c.s.y = a.s.y; w.step(); }
  assert.ok(bled() > 0, 'a bleed tick reached the character');
});
