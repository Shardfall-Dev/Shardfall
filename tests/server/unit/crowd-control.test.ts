/* QA III (issue #506) QA-021, QA-022, QA-023: crowd control online, held to the Magery brief (docs/magery/Magery_Brief.txt, "Bind
   duration ..."): a bind breaks on any positive damage, shared control immunity (MG.CONTROL_IMMUNE) begins when a bind is removed, a
   Wall of Paralysis binds subject to that immunity, and a player can still act while rooted. No refresh while bound (2026-12-14,
   docs/STANDING_DECISIONS.md): a bind or wall on someone already bound does nothing. A Paralyzing Blow is a weapon hold
   (src/procs.js, shared diminishing returns) that a wound does not break, as offline (game.js damagePlayer / damageMon pinHold).
   Offline parity was measured in the browser build with tests/magery-smoke/control.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { bindCast, bindBreak, pinRoot } from '../../../server/src/world/magic';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BIND = 'magery.38', WALL = 'magery.47', BLINK = 'magery.22';
function mage() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells: [BIND, WALL, BLINK] }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 30));
  return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number) {
  const ch = mage();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const pop = (w: World) => w.populations.get('realm')!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; a.mana = SF.maxMana(a.ch); };
const fieldhits = (out: [Actor, string, any][], t: number) => out.filter(m => m[1] === 'combat' && m[2].k === 'fieldhit' && m[2].t === t).map(m => m[2]);
const binds = (out: [Actor, string, any][], t: number) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === BIND && m[2].t === t && !m[2].ph).map(m => m[2]);
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
function bear(w: World, x: number, y: number) { const c = pop(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(c); c.hp = c.max = 900; return c; }
const rooted = (w: World, a: Actor) => !!(a.rootUntil && a.rootUntil > w.now);
/* Ilse and Brann on open ground, Brann a criminal so harm on him is lawful (the law is not what these tests are about) */
function scene() {
  const env = world(), o = openPatch(5), a = join(env.w, 'Ilse', o.x - 3 + .5, o.y + .5), b = join(env.w, 'Brann', o.x + .5, o.y + .5);
  pop(env.w).clear(); env.w.step(); env.w.lawOf('realm').crime('Brann', env.w.now, 'test');
  return Object.assign(env, { a, b, o });
}
const bindOn = (w: World, a: Actor, t: number) => { hold(w, a, BIND); assert.equal(w.cast(a.info.name, { op: 'release', nid: t }), null); };
const wallAt = (w: World, a: Actor, x: number, y: number) => { hold(w, a, WALL); assert.equal(w.cast(a.info.name, { op: 'release', x, y }), null); };
const untilFree = (w: World, a: Actor) => { let n = 0; while (rooted(w, a) && n++ < 400) w.step(); };

test('helpers: a wound breaks a bind and starts the immunity; a Paralyzing Blow hold outlasts a wound; a hold extends the bind it overlaps', () => {
  const st: { bindEnd?: number } = {}, h: { rootUntil?: number; pinUntil?: number } = {};
  const r = bindCast(SF, 100, 0, true, false, st, 10); h.rootUntil = 10 + r.dur;
  assert.equal(bindBreak(st, h, 11), true, 'the wound breaks it'); assert.ok(!(h.rootUntil > 11)); assert.equal(st.bindEnd, 11);
  assert.deepEqual(bindCast(SF, 100, 0, true, false, st, 11.5), { dur: 0, immune: true }, 'immune from the break');
  assert.ok(bindCast(SF, 100, 0, true, false, st, 11 + MG.CONTROL_IMMUNE + .05).dur > 0, 'free again 6 s after the break');
  const st2: { bindEnd?: number } = {}, h2: { rootUntil?: number; pinUntil?: number } = {};
  pinRoot(st2, h2, 20, 1); assert.equal(h2.rootUntil, 21); assert.equal(bindBreak(st2, h2, 20.5), false, 'a blow hold is not broken by a wound'); assert.equal(h2.rootUntil, 21);
  assert.equal(st2.bindEnd, undefined, 'a blow alone gives no spell immunity (its own diminishing returns govern it)');
  const st3: { bindEnd?: number } = {}, h3: { rootUntil?: number; pinUntil?: number } = {};
  const r3 = bindCast(SF, 100, 0, true, false, st3, 30); h3.rootUntil = 30 + r3.dur; pinRoot(st3, h3, 31.5, 1);
  assert.equal(st3.bindEnd, 32.5, 'the immunity starts when the hold that outlasts the bind lets go (offline unbind: bound and no longer rooted)');
});

test('QA-023: a Wall of Paralysis does not bind a character inside the control immunity a spell bind left', () => {
  const { w, out, a, b } = scene();
  bindOn(w, a, b.nid); assert.ok(rooted(w, b)); untilFree(w, b); w.step();
  assert.deepEqual(bindCast(SF, 100, 0, true, false, { ...b.mg }, w.now), { dur: 0, immune: true }, 'Brann is control-immune now');
  wallAt(w, a, b.s.x, b.s.y); steps(w, 2);
  const hit = fieldhits(out, b.nid).pop(); assert.ok(hit, 'the wall touches Brann');
  assert.equal(rooted(w, b), false, 'immune: the wall does not hold him'); assert.equal(hit.bound, 0); assert.equal(hit.immune, true);
});

test('QA-023: a Wall of Paralysis bind starts the control immunity like a spell bind', () => {
  const { w, out, a, b } = scene();
  wallAt(w, a, b.s.x, b.s.y); steps(w, 2); assert.ok(fieldhits(out, b.nid).some(e => e.bound > 0)); assert.ok(rooted(w, b), 'the wall holds him');
  untilFree(w, b); w.step(); bindOn(w, a, b.nid);
  const ev = binds(out, b.nid).pop(); assert.equal(ev.immune, true, 'freshly freed from the wall: the spell bind finds him immune'); assert.equal(rooted(w, b), false);
});

test('QA-023: a Wall of Paralysis honours a creature\'s control immunity too', () => {
  const { w, out, a, o } = scene(); const c = bear(w, o.x + .5, o.y + 2.5); const p = pop(w);
  bindOn(w, a, c.nid); assert.ok(c.rootUntil! > p.now); let n = 0; while (c.rootUntil! > p.now && n++ < 600) w.step(); w.step();
  wallAt(w, a, c.s.x, c.s.y); steps(w, 2);
  const hit = fieldhits(out, c.nid).pop(); assert.ok(hit, 'the wall touches the bear'); assert.equal(hit.immune, true); assert.ok(!(c.rootUntil! > p.now));
});

test('QA-022: a wound breaks a spell bind on a character, and the 6 s immunity follows (the brief; offline damagePlayer)', () => {
  const { w, out, a, b } = scene();
  bindOn(w, a, b.nid); assert.ok(rooted(w, b)); (w as any).damagePlayer(b, 3, 'Ilse', a);
  assert.equal(rooted(w, b), false, 'the wound breaks the bind');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'unbind' && m[2].t === b.nid), 'everyone in view is told (the client lets the feet go)');
  bindOn(w, a, b.nid); assert.equal(binds(out, b.nid).pop().immune, true, 'immune after the break');
  steps(w, Math.ceil(MG.CONTROL_IMMUNE / MG.TICK) + 2); bindOn(w, a, b.nid); assert.ok(rooted(w, b), 'bindable again after 6 s');
  (w as any).damagePlayer(b, 2, 'poison'); assert.equal(rooted(w, b), false, 'a poison tick breaks it too');
});

test('QA-022: a wound breaks a bind on a creature (offline damageMon)', () => {
  const { w, out, a, o } = scene(); const c = bear(w, o.x + .5, o.y + 2.5); const p = pop(w);
  bindOn(w, a, c.nid); assert.ok(c.rootUntil! > p.now);
  (w as any).woundCreature(a, p, c, 5, 'test'); assert.ok(!(c.rootUntil! > p.now), 'the wound breaks it');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'unbind' && m[2].t === c.nid), 'told');
  bindOn(w, a, c.nid); assert.ok(!(c.rootUntil! > p.now), 'immune after the break');
});

test('QA-022: no refresh while bound: a second bind does nothing, so the immunity follows the first bind however many casters take part', () => {
  const { w, out, a, b } = scene(); const c = join(w, 'Cato', a.s.x, a.s.y - 2); w.lawOf('realm').crime('Brann', w.now, 'test');
  bindOn(w, a, b.nid); const end = b.rootUntil!; steps(w, 20);
  bindOn(w, c, b.nid); const ev = binds(out, b.nid).pop(); assert.equal(ev.held, true, 'already bound'); assert.equal(ev.bound, 0); assert.equal(b.rootUntil, end, 'not extended');
  wallAt(w, c, b.s.x, b.s.y); steps(w, 2); assert.equal(fieldhits(out, b.nid).pop().held, true, 'a wall does not extend it either');
  untilFree(w, b); w.step(); bindOn(w, a, b.nid); assert.equal(binds(out, b.nid).pop().immune, true, 'then the immunity');
  let held = 0; for (let k = 0; k < 40; k++) { if (rooted(w, b)) held++; w.step(); } assert.equal(held, 0, 'free for the immunity');
});

test('QA-021: Blink Step is a tactical action, not travel: allowed while rooted by any source and while overweight, refused to a ghost', () => {
  const { w, a, b } = scene();
  const blink = (who: Actor, dx: number) => { hold(w, who, BLINK); const x0 = who.s.x; const why = w.cast(who.info.name, { op: 'release', x: who.s.x + dx, y: who.s.y }); return { why, moved: who.s.x - x0 }; };
  bindOn(w, b, a.nid); assert.ok(rooted(w, a)); let r = blink(a, -2); assert.equal(r.why, null); assert.ok(Math.abs(r.moved + 2) < .01, 'bound by a spell: Blink lands');
  steps(w, 200);
  wallAt(w, b, a.s.x, a.s.y); steps(w, 2); assert.ok(rooted(w, a), 'held by a wall'); r = blink(a, -2); assert.equal(r.why, null, 'held by a wall: Blink lands');
  steps(w, 200);
  pinRoot(a.mg, a, w.now, 1); assert.ok(rooted(w, a)); r = blink(a, 2); assert.equal(r.why, null, 'held by a Paralyzing Blow: Blink lands');
  steps(w, 40);
  hold(w, a, BLINK); bindOn(w, b, a.nid); assert.ok(rooted(w, a)); hold(w, a, BLINK);
  const heavy = SF.newItem('ore', 400); a.ch.pack.items.push(heavy); assert.ok(SF.EQ.encumbrance(a.ch).ratio > 1, 'overweight');
  const x0 = a.s.x; assert.equal(w.cast('Ilse', { op: 'release', x: a.s.x - 2, y: a.s.y }), null); assert.ok(a.s.x < x0, 'rooted and overweight: Blink still lands');
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(heavy), 1);
  (w as any).damagePlayer(a, 9999, 'test'); assert.equal(a.ghost, true);
  assert.notEqual(w.cast('Ilse', { op: 'prep', spell: BLINK }), null, 'a ghost cannot cast it');
});
