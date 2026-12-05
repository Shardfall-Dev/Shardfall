/* MP-05-06b magic online: Drain Mana, Mana Siphon and Paralyzing Bind (server/src/world/magic.ts manaCast / bindCast, World.manaSpell /
   bindSpell): src/magic.js manaSpell and bindActor on the server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { manaCast, bindCast } from '../../../server/src/world/magic';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.31', 'magery.38', 'magery.53'];
function mage(spells: string[] = BOOK, magery = 1000) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = magery; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const spellEv = (out: [Actor, string, any][], id: string) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === id && !m[2].ph).map(m => m[2]);
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
function bear(w: World, x: number, y: number) { const c = pop(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(c); c.hp = c.max = 400; return c; }
const S = (id: string) => MG.SPELL[id];

test('the mana spells and Paralyzing Bind are online; their effects prepare', () => {
  for (const e of ['mana_attack', 'mana_transfer', 'control']) assert.ok(ONLINE_EFFECTS.has(e), e);
  const ch = mage(), c = newCasting();
  for (const id of BOOK) assert.equal(refusePrep(SF, ch, S(id), false, 100, c, 0, false), null, id);
  assert.match(refusePrep(SF, ch, S('magery.44'), false, 100, c, 0, false)!, /not online yet/, 'Veil of Invisibility is not');
});

test('manaCast: a resist negates; Drain Mana takes up to M/2, Mana Siphon up to M within the caster’s room; no mana is none', () => {
  const hi = () => .999, lo = () => 0;
  assert.deepEqual(manaCast(SF, S('magery.31'), 100, 0, hi, 30, 0), { n: 30 });
  assert.deepEqual(manaCast(SF, S('magery.31'), 100, 0, hi, 200, 0), { n: MG.drainAmount(100) });
  assert.deepEqual(manaCast(SF, S('magery.53'), 100, 0, hi, 200, 40), { n: 40 });
  assert.deepEqual(manaCast(SF, S('magery.53'), 60, 0, hi, 200, 999), { n: MG.vampAmount(60) });
  assert.deepEqual(manaCast(SF, S('magery.53'), 100, 0, hi, 5, 999), { n: 5 });
  assert.deepEqual(manaCast(SF, S('magery.31'), 100, 0, hi, undefined, 0), { n: 0, none: true });
  assert.ok(MG.resistChance(S('magery.31').circle, 30, 100) > 0);
  assert.deepEqual(manaCast(SF, S('magery.31'), 30, 100, lo, 50, 0), { n: 0, resisted: true });
});

test('bindCast: the durations, bosses immune, and the control immunity after a bind ends', () => {
  const st: { bindEnd?: number } = {};
  const r = bindCast(SF, 100, 0, false, false, st, 10); assert.equal(r.dur, MG.ceilTick(MG.bindDuration(false, 100, 0))); assert.ok(r.dur > 11);
  assert.equal(st.bindEnd, 10 + r.dur);
  assert.ok(bindCast(SF, 100, 0, false, false, st, 11).dur > 0, 'still bound: a fresh bind refreshes it');
  const end = st.bindEnd!;
  assert.deepEqual(bindCast(SF, 100, 0, false, false, st, end + 1), { dur: 0, immune: true }, 'freshly freed: immune');
  assert.ok(bindCast(SF, 100, 0, false, false, st, end + MG.CONTROL_IMMUNE + .1).dur > 0, 'immunity over');
  assert.deepEqual(bindCast(SF, 100, 0, false, true, {}, 0), { dur: 0, immune: true }, 'bosses');
  assert.equal(bindCast(SF, 100, 0, true, false, {}, 0).dur, MG.ceilTick(2), 'a character: 2 s');
  assert.ok(bindCast(SF, 100, 100, true, false, {}, 0).dur < 2, 'resist shortens it');
});

test('Paralyzing Bind holds a creature where it stands and turns it on the caster; a boss is immune', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const c = bear(w, o.x + 4, o.y);
  holdNow(w, a, 'magery.38'); assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null);
  const ev = spellEv(out, 'magery.38')[0]; assert.ok(ev && ev.bound > 0 && !ev.immune, JSON.stringify(ev));
  assert.ok(c.rootUntil! > pop(w).now); const x0 = c.s.x, y0 = c.s.y;
  steps(w, 40); assert.equal(c.s.x, x0); assert.equal(c.s.y, y0);
  const b = bear(w, o.x - 4, o.y); b.d = Object.assign({}, b.d, { boss: true });
  holdNow(w, a, 'magery.38'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  const ev2 = spellEv(out, 'magery.38')[1]; assert.equal(ev2.bound, 0); assert.equal(ev2.immune, true); assert.ok(!(b.rootUntil! > pop(w).now));
});

test('Drain Mana on yourself spends your own mana; Mana Siphon on a creature finds none; other people wait for the law', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  a.mana = 80; holdNow(w, a, 'magery.31'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  const ev = spellEv(out, 'magery.31')[0]; assert.equal(ev.mana, MG.drainAmount(100)); assert.equal(a.mana, 80 - MG.drainAmount(100));
  const c = bear(w, o.x + 4, o.y); const m = a.mana;
  holdNow(w, a, 'magery.53'); assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null);
  const ev2 = spellEv(out, 'magery.53')[0]; assert.equal(ev2.mana, 0); assert.ok(ev2.none || ev2.resisted); assert.equal(a.mana, m);
  const b = join(w, 'Bo', o.x + 2, o.y);
  for (const id of BOOK) { holdNow(w, a, id); assert.match(w.cast('Ilse', { op: 'release', nid: b.nid })!, /other people are not online yet/); assert.ok(a.mg.held, 'still held'); }
});

test('Paralyzing Bind on yourself holds you for about 2 s', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  holdNow(w, a, 'magery.38'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  const ev = spellEv(out, 'magery.38')[0]; assert.ok(ev.bound > 0 && ev.bound <= 2); assert.ok(a.rootUntil! > w.now);
});
