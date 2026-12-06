/* The PvP law online, part 3: harmful single-target spells at other characters (docs/design/PVP_LAW.md; World.release, src/magic.js
   effectOn): an attack under the law, a Greenhand refused, a Mirror Ward turning the spell back, a murder by spell reportable. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
function mage() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.skills.evaluatingintelligence.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; return { w, out };
}
function open(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 3, y) && !pop.prot(x, y) && !pop.prot(x + 3, y) && pop.los(x, y, x + 3, y)) return { x, y };
  throw new Error('no spot');
}
function join(w: World, name: string, x: number, y: number, greenhand?: any) {
  const ch = mage();
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay', greenhand } as any).actor;
}
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const law = (out: [Actor, string, any][], a: Actor, ph: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === ph);
function setup(gh?: any) { const env = world(), o = open(env.w), a = join(env.w, 'Ilse', o.x, o.y), b = join(env.w, 'Brann', o.x + 3, o.y, gh); env.w.step(); return Object.assign(env, { a, b }); }

test('Inflict Harm at an innocent is an attack: the caster turns grey, the victim is told and may answer lawfully', () => {
  const { w, out, a, b } = setup(); const L = w.lawOf('realm');
  hold(w, a, 'magery.12'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  assert.equal(L.notoriety('Ilse', w.now), 'criminal');
  assert.equal(law(out, b, 'attacked').length, 1);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === 'magery.12' && m[2].t === b.nid && !m[2].ph));
  assert.ok(L.rights('Brann', 'Ilse', w.now), 'Brann may fight back');
  hold(w, b, 'magery.12'); assert.equal(w.cast('Brann', { op: 'release', nid: a.nid }), null);
  assert.equal(L.notoriety('Brann', w.now), 'innocent', 'answering an aggressor is no crime');
});

test('a murder by spell can be reported from the ghost', () => {
  const { w, out, a, b } = setup();
  for (let i = 0; i < 40 && !b.ghost; i++) { b.hp = Math.min(b.hp, 6); hold(w, a, 'magery.12'); w.cast('Ilse', { op: 'release', nid: b.nid }); w.step(); }
  assert.ok(b.ghost, 'Brann dies to the spell');
  const rep = law(out, b, 'report'); assert.equal(rep.length, 1); assert.deepEqual(rep[0][2].list.map((o: any) => o.id), ['Ilse']);
});

test('a Greenhand may not be harmed by a spell; the spell stays held', () => {
  const { w, a, b } = setup(GH.fresh());
  hold(w, a, 'magery.12'); assert.match(w.cast('Ilse', { op: 'release', nid: b.nid })!, /Greenhand/); assert.ok(a.mg.held);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'innocent');
});

test('a Mirror Ward turns a reflectable spell back on its caster: no attack, the charge spent', () => {
  const { w, out, a, b } = setup(); (b.mg as any).mirror = true; const hp0 = a.hp;
  hold(w, a, 'magery.12'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].mirrored && m[2].t === b.nid));
  assert.equal((b.mg as any).mirror, false);
  assert.ok(a.hp < hp0 || out.some(m => m[2].k === 'spell' && m[2].id === 'magery.12' && m[2].t === a.nid && m[2].resisted), 'the caster takes it');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'innocent');
});

test('spells at a criminal are lawful; poison, hexes, mana and the bind reach another character', () => {
  const { w, out, a, b } = setup(); const L = w.lawOf('realm'); L.crime('Brann', w.now, 'test');
  for (const id of ['magery.20', 'magery.01', 'magery.31', 'magery.38']) { hold(w, a, id); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null, id); }
  assert.equal(L.notoriety('Ilse', w.now), 'innocent');
  for (const id of ['magery.20', 'magery.01', 'magery.31', 'magery.38']) assert.ok(out.some(m => m[2].k === 'spell' && m[2].id === id && m[2].t === b.nid && !m[2].ph), id);
});
