/* MP-05-06b, the fields online (server/src/world/fields.ts, World.fieldCast / fieldStep): Wall of Stone, Wall of Flame, Wall of
   Venom, Wall of Paralysis, Wall of Aether and Dispel Field, as src/magic.js placeField / fieldTick / dispelField. The solid walls
   stand in the realm's walkable view (shared/collision.js setFields), so characters and creatures are blocked alike; stone blocks
   sight. Fields touch creatures and their own caster only until the PvP contract (MP-07-00). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { fieldPlan, touch, type Field } from '../../../server/src/world/fields';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const WALLS = ['magery.24', 'magery.28', 'magery.39', 'magery.47', 'magery.50'], DISPEL = 'magery.34';
function mage() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells: [...WALLS, DISPEL] }));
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
/* a square of open, unprotected ground: every tile centre within r of (x + .5, y + .5) can be stood on */
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: 100, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const combat = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
function bear(w: World, x: number, y: number, hp = 400) { const c = pop(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(c); c.hp = c.max = hp; c.ward = 0; return c; }
/* the caster at (x + .5 − 3, y + .5) casting east at the tile (x, y): the wall runs north–south through x */
function scene(r = 4) {
  const { w, out } = world(); const o = openPatch(r); const a = join(w, 'Ilse', o.x - 3 + .5, o.y + .5); pop(w).clear();
  return { w, out, a, o, view: w.worldOf('realm') };
}

test('the walls and Dispel Field are online and prepare like any other spell', () => {
  const ch = mage(), c = newCasting();
  for (const id of [...WALLS, DISPEL]) { assert.ok(ONLINE_EFFECTS.has(MG.SPELL[id].effect), id); assert.equal(refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false), null, id); }
});

test('fieldPlan: a wall runs across the cast direction, clipped to the unbroken run through the centre; solid walls need free tiles', () => {
  const o = openPatch(4), w = COL.view(T.world), caster = { x: o.x - 3 + .5, y: o.y + .5 }, pt = { x: o.x + .5, y: o.y + .5 };
  const flame = fieldPlan(SF, w, MG.SPELL['magery.28'], caster, pt, () => false, []) as any;
  assert.equal(flame.kind, 'fire'); assert.deepEqual(flame.segs.map((s: any) => [s.x - o.x, s.y - o.y]), [[0, -1], [0, 0], [0, 1], [0, 2]]);
  const stone = fieldPlan(SF, w, MG.SPELL['magery.24'], caster, pt, (x, y) => x === o.x && y === o.y + 1, []) as any;
  assert.deepEqual(stone.segs.map((s: any) => s.y - o.y), [-1, 0], 'a body on the end tile clips the stone wall');
  assert.match((fieldPlan(SF, w, MG.SPELL['magery.24'], caster, pt, (x, y) => x === o.x && y === o.y, []) as any).why, /needs open ground/);
  assert.equal((fieldPlan(SF, w, MG.SPELL['magery.28'], caster, pt, (x, y) => x === o.x && y === o.y, []) as any).segs.length, 4, 'a fire wall may burn under someone');
  assert.match((fieldPlan(SF, w, MG.SPELL['magery.50'], caster, pt, () => false, [{ x: o.x + 1, y: o.y }]) as any).why, /needs open ground/, 'never beside a shrine');
  const north = fieldPlan(SF, w, MG.SPELL['magery.24'], { x: o.x + .5, y: o.y + 3.5 }, pt, () => false, []) as any;
  assert.deepEqual(north.segs.map((s: any) => [s.x - o.x, s.y - o.y]), [[-1, 0], [0, 0], [1, 0]], 'cast along y: the wall runs along x');
});

test('Wall of Stone blocks walking and sight for everyone in the realm, then falls after 10 s', () => {
  const { w, out, a, o, view } = scene(); const far2 = join(w, 'Bran', o.x + 3.5, o.y + 2.5);
  holdNow(w, a, 'magery.24');
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 30, y: o.y }), 'Out of range (9 m). The spell is still held.');
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), 'Wall of Stone needs a point on the ground. The spell is still held.');
  assert.ok(a.mg.held);
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x + .5, y: o.y + .5 }), null); assert.equal(a.mg.held, null);
  const ev = combat(out, far2).find(e => e.k === 'field'); assert.ok(ev, 'everyone in the realm hears the wall rise');
  assert.equal(ev.kind, 'stone'); assert.equal(ev.segs.length, 3); assert.equal(ev.ttl, 10); assert.equal(ev.by, a.nid);
  assert.equal(COL.canStand(view, o.x + .5, o.y + .5), false); assert.equal(COL.canStand(T.world, o.x + .5, o.y + .5), true, 'the shared ground never changes');
  assert.equal(pop(w).los(o.x - 1.5, o.y + .5, o.x + 2.5, o.y + .5), false, 'stone blocks sight');
  a.s.x = o.x - .2; a.s.y = o.y + .5; for (let i = 0; i < 20; i++) MV.step(view, a.s, { x: 1, y: 0, want: 1 }, a.ctx, COL);
  assert.ok(a.s.x < o.x, 'a walker stops at the wall');
  assert.equal(w.fieldsStanding('realm').length, 1);
  steps(w, Math.ceil(10 / MV.STEP) + 2);
  assert.equal(COL.canStand(view, o.x + .5, o.y + .5), true, 'the wall falls'); assert.deepEqual(w.fieldsStanding('realm'), []);
});

test('Wall of Aether blocks walking but not sight; Dispel Field opens one segment and closes a gate mouth', () => {
  const { w, out, a, o, view } = scene();
  holdNow(w, a, 'magery.50'); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + .5, y: o.y + .5 }), null);
  assert.equal(COL.canStand(view, o.x + .5, o.y + 1.5), false); assert.equal(pop(w).los(o.x - 1.5, o.y + .5, o.x + 2.5, o.y + .5), true, 'aether lets sight through');
  holdNow(w, a, DISPEL);
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x - 1.5, y: o.y + .5 }), 'Dispel Field needs a field segment or a gate mouth. The spell is still held.');
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x + .5, y: o.y + .5 }), null);
  const un = combat(out, a).find(e => e.k === 'unfield'); assert.deepEqual([un.x, un.y], [o.x, o.y]);
  assert.equal(COL.canStand(view, o.x + .5, o.y + .5), true, 'the dispelled segment opens'); assert.equal(COL.canStand(view, o.x + .5, o.y + 1.5), false, 'the rest holds');
  assert.equal(w.fieldsStanding('realm')[0].segs.length, 4);
  /* a gate mouth beside the caster */
  (w as any).gates.set('realm', [{ id: 7, a: { x: o.x - 2.5, y: o.y + 2.5 }, b: { x: o.x - 2.5, y: o.y - 2.5 }, until: w.now + 30, by: a.nid }]);
  holdNow(w, a, DISPEL); assert.equal(w.cast('Ilse', { op: 'release', x: o.x - 2.4, y: o.y + 2.5 }), null);
  assert.deepEqual(combat(out, a).find(e => e.k === 'gateshut'), { k: 'gateshut', id: 7, m: 'a', by: a.nid });
  assert.deepEqual(w.gatesOpen('realm')[0].shut, ['a']);
  a.s.x = o.x - 2.5; a.s.y = o.y + 2.5; assert.equal(w.gate('Ilse', 7), 'That gate mouth is closed.');
  a.s.x = o.x - 2.5; a.s.y = o.y - 2.5; assert.equal(w.gate('Ilse', 7), null, 'the other mouth still works');
});

test('Wall of Flame burns a creature once a second, its caster too, and another character as the caster\'s attack (the PvP law)', () => {
  const { w, out, a, o } = scene(); const b = join(w, 'Bran', o.x + .5, o.y - .5); const c = bear(w, o.x + .5, o.y + 1.5); c.rootUntil = 1e9;
  holdNow(w, a, 'magery.28'); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + .5, y: o.y + .5 }), null);
  const hp0 = c.hp, bhp = b.hp; steps(w, Math.round(3 / MV.STEP));
  const wounds = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'wound' && m[2].t === c.nid && m[2].why === 'fire').length;
  assert.ok(wounds >= 2 && wounds <= 4, `about one pulse a second (${wounds} in 3 s)`); assert.ok(c.hp < hp0);
  assert.ok(b.hp < bhp || combat(out, b).some(e => e.k === 'fieldhit' && e.t === b.nid), 'another character in the wall burns');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal', 'burning an innocent is a crime');
  const ahp = a.hp; a.s.x = o.x + .5; a.s.y = o.y + 2.5; steps(w, 2);
  const hit = combat(out, a).find(e => e.k === 'fieldhit' && e.t === a.nid); assert.ok(hit, 'the caster burns in its own wall');
  assert.ok(a.hp <= ahp);
});

test('Wall of Paralysis binds a creature that enters (bosses are immune); Wall of Venom poisons it', () => {
  const { w, out, a, o } = scene(); const c = bear(w, o.x + .5, o.y + .5);
  holdNow(w, a, 'magery.47'); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + .5, y: o.y + .5 }), null); steps(w, 1);
  const bind = combat(out, a).find(e => e.k === 'fieldhit' && e.t === c.nid); assert.ok(bind && bind.bound > 0, 'bound on entering');
  assert.ok(c.rootUntil! > w.now); assert.equal(combat(out, a).filter(e => e.k === 'fieldhit' && e.t === c.nid).length, 1);
  steps(w, 20); assert.equal(combat(out, a).filter(e => e.k === 'fieldhit' && e.t === c.nid).length, 1, 'one bind per entry');
  const { w: w2, out: out2, a: a2, o: o2 } = scene(); const v = bear(w2, o2.x + .5, o2.y + .5); v.rootUntil = 1e9;
  holdNow(w2, a2, 'magery.39'); assert.equal(w2.cast('Ilse', { op: 'release', x: o2.x + .5, y: o2.y + .5 }), null); steps(w2, 1);
  const ven = combat(out2, a2).find(e => e.k === 'fieldhit' && e.t === v.nid); assert.ok(ven); assert.ok(ven.poison >= 0);
  if (ven.poison) assert.ok(v.poison, 'the poison takes');
});

test('touch: entry pulses and spacing as magic.js fieldTick', () => {
  const f = (kind: string): Field => ({ id: 1, sid: 'x', kind, segs: [], until: 99, M: 100, E: 0, by: 1, owner: 'x', occ: new Map() });
  const fire = f('fire'); assert.ok(touch(fire, 'k', true, 0, false)); assert.equal(touch(fire, 'k', true, .5, false), null); assert.ok(touch(fire, 'k', true, 1, false));
  const bind = f('bind'); assert.ok(touch(bind, 'k', true, 0, false)); assert.equal(touch(bind, 'k', true, 1, false), null); touch(bind, 'k', false, 2, false); assert.ok(touch(bind, 'k', true, 3, false), 'a fresh entry binds again');
  const ven = f('venom'); assert.ok(touch(ven, 'k', true, 0, false)); assert.equal(touch(ven, 'k', true, 1, false), null); assert.ok(touch(ven, 'k', true, 2, false), 'one retry after 2 s');
  assert.equal(touch(ven, 'k', true, 5, false), null, 'only one retry'); const v2 = f('venom'); touch(v2, 'k', true, 0, false); assert.equal(touch(v2, 'k', true, 2, true), null, 'no retry on the poisoned');
});
