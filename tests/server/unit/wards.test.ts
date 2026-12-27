/* MP-05-06b magic online, the wards (server/src/world/wards.ts, World.ward / rebound, creatureBlow's ward hook): src/magic.js
   melee_ward / spell_ward / meleeWard / reflectFor on the server. Rebounding Armor soaks a creature's landed melee blow before the
   armour and the parry and sends a fifth back; arrows, bolts and creatures' spells pass it. Mirror Ward holds one charge. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS } from '../../../server/src/world/magic';
import { reboundHit, reflectFor, castWard } from '../../../server/src/world/wards';
import { creatureBlow } from '../../../server/src/world/combat';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.07', 'magery.36', 'magery.05'];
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
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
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
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const spellEv = (out: [Actor, string, any][], id: string) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === id && !m[2].ph).map(m => m[2]);
const statusTo = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'status').map(m => m[2]);
const evs = (out: [Actor, string, any][], k: string) => out.filter(m => m[1] === 'combat' && m[2].k === k).map(m => m[2]);
const g = (a: Actor) => a.mg as any;

test('Rebounding Armor and Mirror Ward are online, on yourself only; prepared, they go off by themselves (magic.js prepTick)', () => {
  assert.ok(ONLINE_EFFECTS.has('melee_ward') && ONLINE_EFFECTS.has('spell_ward'));
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 2, o.y); pop(w).clear();
  const mp0 = a.mana;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.07' }), null); steps(w, Math.ceil(MG.SPELL['magery.07'].prep / MV.STEP) + 2);
  assert.equal(a.mg.held, null, 'released as it was held');
  assert.ok(out.some(m => m[0] === a && m[2].k === 'spell' && m[2].ph === 'released' && m[2].id === 'magery.07'));
  const pool = MG.reactivePool(100); assert.equal(pool, 25);
  assert.deepEqual(g(a).reactive, { pool, until: g(a).reactive.until }); assert.ok(Math.abs(g(a).reactive.until - w.now - MG.REACTIVE_LIFE) < 1);
  const ev = spellEv(out, 'magery.07')[0]; assert.equal(ev.rebound, pool); assert.equal(ev.dur, MG.REACTIVE_LIFE); assert.equal(ev.t, a.nid);
  assert.equal(statusTo(out, a).pop()!.rebound.pool, pool, 'the status carries the pool (the rebound chip)');
  assert.ok(a.mana < mp0, 'mana spent');
  holdNow(w, a, 'magery.36'); assert.match(w.cast('Ilse', { op: 'release', nid: b.nid })!, /on yourself/, 'a ward never goes on another character');
  assert.ok(a.mg.held, 'the refusal keeps it held'); assert.equal(g(b).reactive, undefined);
});

test('the two wards are exclusive: Mirror Ward ends Rebounding Armor and the other way round; the status says which', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  holdNow(w, a, 'magery.07'); w.cast('Ilse', { op: 'release', nid: a.nid }); assert.ok(g(a).reactive);
  holdNow(w, a, 'magery.36'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  assert.equal(g(a).mirror, true); assert.equal(g(a).reactive, null); assert.equal(spellEv(out, 'magery.36')[0].mirror, true);
  let st = statusTo(out, a).pop()!; assert.equal(st.mirror, true); assert.equal(st.rebound, undefined);
  holdNow(w, a, 'magery.07'); w.cast('Ilse', { op: 'release', nid: a.nid });
  assert.equal(g(a).mirror, false); st = statusTo(out, a).pop()!; assert.equal(st.mirror, undefined); assert.equal(st.rebound.pool, 25);
});

test('a melee blow meets the pool before the armour and the parry: soaked whole it stops there, a fifth goes back to the striker', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('grizzly_bear'), o.x + 1, o.y)!; assert.ok(c && !c.d.ranged);
  holdNow(w, a, 'magery.07'); w.cast('Ilse', { op: 'release', nid: a.nid });
  (w as any).crng = () => .01;   // every blow lands
  const hp0 = a.hp, chp = c.hp; out.length = 0;
  (w as any).creatureHits(c, a.nid);
  const hit = out.find(m => m[2].k === 'hit' && m[2].t === a.nid)![2];
  assert.ok(hit.absorbed > 0 && hit.absorbed <= 25, 'absorbed ' + hit.absorbed); assert.equal(hit.dmg, 0); assert.equal(a.hp, hp0, 'nothing got through');
  assert.equal(g(a).reactive.pool, 25 - hit.absorbed);
  const back = Math.floor(hit.absorbed / 5);
  if (back > 0) { const wd = out.find(m => m[2].k === 'wound' && m[2].t === c.nid)![2]; assert.equal(wd.why, 'rebound'); assert.equal(wd.dmg, back); assert.equal(c.hp, chp - back); }
  assert.equal(statusTo(out, a).pop()!.rebound.pool, 25 - hit.absorbed, 'the chip follows the pool');
  /* a small pool: it soaks what it has, the rest goes on, and the armour is spent */
  g(a).reactive.pool = 2; out.length = 0; (w as any).creatureHits(c, a.nid);
  const h2 = out.find(m => m[2].k === 'hit' || m[2].k === 'parry')![2]; assert.equal(h2.absorbed, 2); assert.equal(g(a).reactive, null, 'spent');
  assert.equal(statusTo(out, a).pop()!.rebound, undefined);
});

test('bolts and shots pass the shell; a ghost loses both wards; the armour runs out after 120 s', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('grizzly_bear'), o.x + 1, o.y)!;
  holdNow(w, a, 'magery.07'); w.cast('Ilse', { op: 'release', nid: a.nid }); (w as any).crng = () => .01;
  (w as any).creatureHits(c, a.nid, [6, 6]);   // a boss's bolt: its own damage range
  (w as any).creatureHits(c, a.nid, [6, 6], 4);  // a creature's spell
  assert.equal(g(a).reactive.pool, 25, 'untouched'); assert.ok(!out.some(m => m[2].k === 'hit' && m[2].absorbed));
  g(a).reactive.until = w.now + .01; out.length = 0; steps(w, 2);
  assert.equal(g(a).reactive, null); assert.equal(statusTo(out, a).pop()!.rebound, undefined, 'told it ran out');
  holdNow(w, a, 'magery.36'); w.cast('Ilse', { op: 'release', nid: a.nid }); assert.equal(g(a).mirror, true);
  (w as any).damagePlayer(a, 9999, 'test'); assert.ok(a.ghost); out.length = 0; steps(w, 1);
  assert.equal(g(a).mirror, false, 'death ends the mirror'); assert.equal(statusTo(out, a).pop()!.mirror, undefined);
});

test('the pure rules: MG.reactiveHit through the pool; the mirror turns one reflectable spell and is spent; creatureBlow with a ward', () => {
  const st: any = {}; castWard(SF, st, MG.SPELL['magery.07'], 50, 0); assert.equal(st.reactive.pool, 15);
  assert.deepEqual(reboundHit(SF, st, 9, 1), { absorbed: 9, through: 0, recoil: 1, spent: false });
  assert.deepEqual(reboundHit(SF, st, 9, 1), { absorbed: 6, through: 3, recoil: 1, spent: true }); assert.equal(st.reactive, null);
  assert.equal(reboundHit(SF, st, 9, 1), null);
  castWard(SF, st, MG.SPELL['magery.07'], 50, 0); assert.equal(reboundHit(SF, st, 9, MG.REACTIVE_LIFE + 1), null, 'run out');
  castWard(SF, st, MG.SPELL['magery.36'], 50, 0); assert.equal(st.reactive, null);
  assert.equal(reflectFor(MG.SPELL['magery.29'], st), false, 'a mend is not reflectable'); assert.equal(st.mirror, true);
  assert.equal(reflectFor(MG.SPELL['magery.05'], st), true, 'even an Arcane Arrow spends it'); assert.equal(st.mirror, false);
  assert.equal(reflectFor(MG.SPELL['magery.05'], st), false);
  const d = { n: 'bear', atk: 200, dmg: [10, 10] } as any, ch = mage();
  const r = creatureBlow(SF, d, ch, () => .01, 0, 'x', undefined, undefined, { ward: v => ({ absorbed: Math.round(v), through: 0, recoil: 2, spent: false }) });
  assert.equal(r.hit, true); assert.equal(r.dmg, 0); assert.ok(r.rebound && r.rebound.absorbed > 0); assert.equal(r.parried, false, 'no parry roll after a soaked blow');
});
test('back on a new page the character hears again what still works on it: boons, wards, poison and the spell it holds', () => {
  const { w, out } = world(), s = openPatch(8), a = join(w, 'Back', s.x, s.y); steps(w, 2);
  const g = a.mg as any; g.mods = { str: { pos: { v: 10, until: w.now + 100 } } }; g.night = w.now + 60; g.reactive = { pool: 20, until: w.now + 50 }; holdNow(w, a, 'magery.05'); (w as any).poisonOn(a, 2); steps(w, 20);
  w.detach('Back'); assert.equal(join(w, 'Back', s.x, s.y), a); out.length = 0; w.welcomeBack('Back');
  const st = statusTo(out, a).at(-1); assert.equal(st.mods[0].v, 10); assert.ok(st.night > 50 && st.night < 60); assert.equal(st.rebound.pool, 20);
  const said = out.filter(m => m[0] === a).map(m => m[2]), held = said.find(p => p.k === 'spell'), sick = said.find(p => p.k === 'use');
  assert.equal(held.ph, 'held'); assert.ok(held.hold < 30 && held.hold > 25, 'the seconds it has left: ' + held.hold); assert.deepEqual([sick.ph, sick.tier], ['poisoned', 2]);
  g.held = null; g.prep = { id: 'magery.05', scroll: false, t0: w.now, t1: w.now + 1.5, x0: a.s.x, y0: a.s.y, mp: 4 }; out.length = 0; w.welcomeBack('Back');
  assert.deepEqual(out.map(m => m[2]).filter(p => p.k === 'spell').map(p => [p.ph, p.dur]), [['prep', 1.5]]);
  a.ghost = true; (a as any).report = { key: 'k', at: w.now, list: [{ id: 'x', name: 'Rook' }] }; out.length = 0; w.welcomeBack('Back');
  assert.deepEqual(out.map(m => m[2]).filter(p => p.k !== 'status').map(p => [p.k, p.ph, p.list[0].name]), [['law', 'report', 'Rook']], 'a ghost may still report its murderer; no spell and no poison on it');
});
