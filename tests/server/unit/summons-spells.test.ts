/* MP-05-06b, the summons online (server/src/world/conjure.ts, World.conjureCast and the population's summonAct): Spirit Blades and
   Aether Vortex (wild), Call Creature and the Call … elementals and daemon (controlled), Banish Summon and Mass Banishment, as
   src/magic.js summonAt / summonTarget / summonTick / summonMelee / summonRanged / banish. Until the PvP contract (MP-07-00) a wild
   summon picks creatures and its own caster only, and the banishings reach only your own summons. Summons are never saved. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { CONJURE, pickVictim, slotsUsed, summonRefusal, speciesOf, stateOf } from '../../../server/src/world/conjure';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BLADES = 'magery.33', CREATURE = 'magery.40', BANISH = 'magery.41', MASS = 'magery.54', VORTEX = 'magery.58', AIR = 'magery.60', FIRE = 'magery.63', EARTH = 'magery.62';
const SUMMONS = [BLADES, CREATURE, VORTEX, AIR, 'magery.61', EARTH, FIRE, 'magery.64'];
function mage(tactics = 0) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.skills.tactics = Object.assign({}, ch.skills.tactics || {}, { v: tactics * 10 });
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells: [...SUMMONS, BANISH, MASS] }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: 100, bound: 'quay', pets: [] }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const combat = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const secs = (w: World, s: number) => steps(w, Math.ceil(s / MV.STEP));
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
function beast(w: World, type: string, x: number, y: number, hp?: number) { const c = pop(w).spawnAt(keyOf(type), x, y)!; assert.ok(c, type); if (hp) c.hp = c.max = hp; c.ward = 0; return c; }
const mineOf = (w: World, a: Actor) => w.livePets(a).filter(c => c.summon);
function scene(tactics = 0) { const { w, out } = world(); const o = openPatch(5); const a = join(w, 'Ilse', o.x, o.y, mage(tactics)); pop(w).clear(); return { w, out, a, o }; }
function call(w: World, a: Actor, id: string, dx = 1.5, dy = 0) { holdNow(w, a, id); return w.cast(a.characterId, { op: 'release', x: a.s.x + dx, y: a.s.y + dy }); }

test('the summons and the banishings are online and prepare like any other spell', () => {
  const ch = mage(), c = newCasting();
  for (const id of [...SUMMONS, BANISH, MASS]) { assert.ok(ONLINE_EFFECTS.has(MG.SPELL[id].effect), id); assert.equal(refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false), null, id); }
});

test('conjure.ts: the spell numbers, the slots, the victim order', () => {
  const sp = MG.SPELL[FIRE], d = speciesOf(sp, 'conj:' + FIRE), st = stateOf(SF, sp, 80, 100);
  assert.equal(d.n, 'fire elemental'); assert.equal(d.hp, sp.summon.hp); assert.deepEqual(d.dmg, [sp.summon.meleeMin, sp.summon.meleeMax]); assert.equal(d.atk, CONJURE.ACC);
  assert.equal(st.wild, false); assert.equal(st.until, 100 + 4 * 80, 'a controlled summon lasts 4 × Magery seconds'); assert.deepEqual(st.ranged, [10, 16, 3.2, 7]);
  const bl = stateOf(SF, MG.SPELL[BLADES], 80, 0); assert.equal(bl.wild, true); assert.equal(bl.until, 90, 'a wild one 90 s'); assert.equal(bl.ranged, null);
  assert.deepEqual(speciesOf(MG.SPELL[VORTEX], 'conj:' + VORTEX).poison, [2, .25], 'the vortex poisons one blow in four');
  assert.equal(speciesOf(MG.SPELL[CREATURE], 'boar', DATA.species.boar).n, 'conjured ' + DATA.species.boar.n);
  assert.equal(slotsUsed([{}, { summon: bl }]), 3);
  assert.match(summonRefusal(SF, sp, 1, true)!, /needs 2 free control slots/); assert.equal(summonRefusal(SF, MG.SPELL[CREATURE], 1, true), null);
  assert.match(summonRefusal(SF, sp, 0, false)!, /free ground/);
  assert.equal(pickVictim([{ nid: 3, score: 50, dist: 4 }, { nid: 2, score: 60, dist: 5 }, { nid: 1, score: 60, dist: 2 }]), 1, 'highest score, then nearest');
  assert.equal(pickVictim([]), 0);
});

test('a controlled summon answers on free ground beside you, takes its slots, follows and is seen as a summon', () => {
  const { w, out, a, o } = scene(); const b = join(w, 'Bran', o.x + 3, o.y + 3);
  holdNow(w, a, FIRE);
  assert.equal(w.cast('Ilse', { op: 'release', x: a.s.x + 4, y: a.s.y }), 'Out of range (2 m). The spell is still held.');
  assert.match(w.cast('Ilse', { op: 'release', x: a.s.x, y: a.s.y })!, /free ground to summon on/, 'not on yourself');
  assert.equal(w.cast('Ilse', { op: 'release', x: a.s.x + 1.5, y: a.s.y }), null); assert.equal(a.mg.held, null);
  const [c] = mineOf(w, a); assert.ok(c); assert.equal(c.d.n, 'fire elemental'); assert.equal(c.summon!.wild, false); assert.equal(c.hp, MG.SPELL[FIRE].summon.hp);
  const ev = combat(out, b).find(e => e.k === 'conjure'); assert.ok(ev, 'everyone in view sees it called'); assert.equal(ev.t, c.nid); assert.equal(ev.id, FIRE);
  const enter = w.creaturePayload(c) as any; assert.equal(enter.summon, FIRE); assert.equal(enter.owner, 'Ilse'); assert.ok(enter.ttl > 0);
  assert.match(call(w, a, CREATURE, 0, 1.5)!, /needs 1 free control slot/, 'the elemental took both slots');
  assert.equal(w.petRows(a)!.length, 0, 'a summon is never saved');
  for (let i = 0; i < 15; i++) { a.s.x += .4; secs(w, .1); }
  assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 2.5, 'it follows its caster');
  assert.equal(w.target('Ilse', c.nid) !== null, true, 'no character can attack a summon');
});

test('a controlled summon attacks the creature you name: blows in reach, bolts from range, credited to you', () => {
  const { w, out, a, o } = scene();
  assert.equal(call(w, a, FIRE), null); const [c] = mineOf(w, a);
  const bear = beast(w, 'grizzly_bear', o.x + 5, o.y, 2000); bear.held = pop(w).now + 1e6;   // it holds still: the elemental shoots from where it stands
  assert.equal(w.pet('Ilse', { op: 'attack', at: bear.nid }), null);
  fixRng(w, 0);   // every roll hits (and every bolt is resisted: half)
  secs(w, 8);
  const seen = combat(out, a);
  assert.ok(seen.some(e => e.k === 'bolt' && e.a === c.nid), 'the fire elemental throws its bolt');
  assert.ok(seen.some(e => (e.k === 'hit' || e.k === 'miss') && e.a === c.nid && e.t === bear.nid && e.spell === MG.SPELL[FIRE].circle) || seen.some(e => e.k === 'miss' && e.a === c.nid), 'a bolt lands as spell damage (or misses)');
  assert.ok(bear.hp < 2000, 'the bear is hurt');
  bear.held = 0; bear.hp = 1; secs(w, 10);
  assert.ok(bear.dead, 'the summon kills it');
  assert.ok([...out].some(m => m[1] === 'combat' && m[2].k === 'death' && m[2].by === c.nid));
});

test('wild Spirit Blades hunt the highest-Tactics creature near them, ignore orders, and turn on their own caster when nothing else is near', () => {
  const { w, out, a, o } = scene(0);
  const rat = beast(w, 'rat', o.x + 6, o.y + 1, 500), bear = beast(w, 'grizzly_bear', o.x + 6, o.y - 1, 500);
  rat.held = bear.held = pop(w).now + 1e6;
  holdNow(w, a, BLADES); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 5, y: o.y }), null);
  const [c] = mineOf(w, a); assert.ok(c.summon!.wild);
  assert.match(w.pet('Ilse', { op: 'stay' })!, /no pets here/, 'a wild summon hears nobody');
  secs(w, 4);
  assert.ok(combat(out, a).some(e => (e.k === 'hit' || e.k === 'miss') && e.a === c.nid && e.t === bear.nid), 'the bear (attack ' + bear.d.atk + ') before the rat');
  assert.equal(combat(out, a).some(e => e.a === c.nid && e.t === rat.nid), false);
  pop(w).banish(rat); pop(w).banish(bear); c.s.x = a.s.x + 1; c.s.y = a.s.y; const hp0 = a.hp; a.ch.skills.tactics.v = 800;
  secs(w, 6);
  assert.ok(combat(out, a).some(e => (e.k === 'hit' || e.k === 'miss' || e.k === 'parry') && e.a === c.nid && e.t === a.nid), 'then its own caster (Tactics 80)');
  assert.ok(a.hp <= hp0);
});

test('another character is a wild summon’s victim too (the PvP law, part 3c), and may banish your summon', () => {
  const { w, out, a, o } = scene(0); const b = join(w, 'Bran', o.x + 4, o.y, mage(100)); b.s.x = o.x + 4; b.s.y = o.y; b.ch.skills.tactics.v = 1000;
  holdNow(w, a, BLADES); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 3, y: o.y }), null); const [c] = mineOf(w, a);
  secs(w, 5);
  assert.ok(combat(out, b).some(e => e.a === c.nid && e.t === b.nid), 'Bran (Tactics 100) is its victim: Ilse attacked him');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal');
  holdNow(w, b, BANISH);
  assert.equal(w.cast('Bran', { op: 'release', nid: c.nid }), null, 'he may banish it: fighting back is lawful');
  assert.equal(w.lawOf('realm').notoriety('Bran', w.now), 'innocent');
});

test('Banish Summon and Mass Banishment send your summons away by MG.banishChance; a failure holds on', () => {
  const { w, out, a } = scene();
  assert.equal(call(w, a, CREATURE, 1.5, 0), null); assert.equal(call(w, a, CREATURE, 0, 1.5), null);
  const [c1, c2] = mineOf(w, a); assert.ok(['boar', 'hound'].includes(c1.type), 'Call Creature: a conjured boar or hound'); assert.match(c1.d.n, /^conjured /);
  fixRng(w, .99); holdNow(w, a, BANISH); assert.equal(w.cast('Ilse', { op: 'release', nid: c1.nid }), null);
  const s1 = combat(out, a).find(e => e.k === 'spell' && e.id === BANISH && Array.isArray(e.banished)); assert.deepEqual(s1.held, [c1.nid]); assert.ok(!c1.dead, 'it holds on');
  fixRng(w, 0); holdNow(w, a, BANISH); assert.equal(w.cast('Ilse', { op: 'release', nid: c1.nid }), null);
  assert.ok(c1.dead); assert.ok(combat(out, a).some(e => e.k === 'banished' && e.t === c1.nid && e.why === 'banished'));
  holdNow(w, a, BANISH); assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /summoned creature/);
  holdNow(w, a, MASS); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null, 'Mass Banishment anchored on yourself');
  assert.ok(c2.dead); assert.equal(mineOf(w, a).length, 0); assert.equal(pop(w).byNid.has(c2.nid), false);
  assert.equal(w.stats.banished, 2);
});

test('a summon fades when its time is up, dies like a pet, and leaves the world with its caster', () => {
  const { w, out, a, o } = scene();
  assert.equal(call(w, a, BLADES, 3, 0), null); const [c] = mineOf(w, a);
  c.summon!.until = w.now + 1; secs(w, 2);
  assert.ok(c.dead); assert.ok(combat(out, a).some(e => e.k === 'banished' && e.t === c.nid && e.why === 'faded'));
  assert.equal(call(w, a, EARTH), null); const [e] = mineOf(w, a);
  const orc = beast(w, 'grizzly_bear', o.x + 1.5, o.y + 1.5, 9999);
  assert.equal(w.pet('Ilse', { op: 'attack', at: orc.nid }), null); fixRng(w, 0);   // struck, the bear turns on the elemental
  e.hp = 1; secs(w, 8);
  assert.ok(e.dead, 'a creature can kill a summon'); assert.ok(combat(out, a).some(x => x.k === 'pet' && x.ph === 'died' && x.t === e.nid));
  pop(w).banish(orc);
  assert.equal(call(w, a, AIR), null); const [air] = mineOf(w, a);
  w.remove('Ilse'); assert.ok(air.dead || !pop(w).byNid.has(air.nid), 'gone with its caster');
});

test('a dismissed summon is told as a summon (it fades away), never as a pet let go into the wild', () => {
  const { w, a, out } = scene(); assert.equal(call(w, a, FIRE), null); const c = mineOf(w, a)[0]; assert.ok(c);
  assert.equal(w.pet('Ilse', { op: 'release', nid: c.nid }), null);
  const ev = combat(out, a).find(m => m.k === 'pet' && m.ph === 'released'); assert.equal(ev.summon, 1); assert.equal(ev.type, 'conj:' + FIRE); assert.equal(mineOf(w, a).length, 0);
});
