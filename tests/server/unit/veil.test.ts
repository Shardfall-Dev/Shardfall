/* MP-05-06b, Veil of Invisibility and Unveil online (server/src/world/veil.ts, World.veilOn / endVeil / unveilCast), as src/magic.js
   effectOn 'concealment' and 'detection', unveil and magicTick: the veil hides a character as Hiding does and ends when it moves,
   arms, is hurt, casts or runs out; Unveil strips veils and finds the skill-hidden on a roll. */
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
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { HIDE, REVEAL } from '../../../server/src/world/stealth';
import { castVeil, veilBroken, veilLeft, unveilChance, VEIL_LINES } from '../../../server/src/world/veil';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['hiding', 50], ['lockpicking', 30], ['stealing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
/* open, unprotected ground: r tiles every way around (x, y), and a clear run of 2r tiles east */
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const hides = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'hide');
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
let seq = 0;
const walk = (w: World, a: Actor, tiles: number, run = false) => { const x0 = a.s.x; for (let i = 0; i < 400 && a.s.x - x0 < tiles; i++) { w.input(a.characterId, [{ s: seq++, x: 1, y: 0, w: 1, r: run }]); w.step(); } };
const sees = (out: [Actor, string, any][], v: Actor, t: Actor) => { let s = false; for (const [who, type, p] of out) if (who === v) { if (type === 'actor.enter' && p.nid === t.nid) s = true; if (type === 'actor.leave' && p.nid === t.nid) s = false; } return s; };
/* a rogue who hides at once (Hiding 100: the check cannot fail), and a watcher 5 m away */
function scene() {
  const { w, out } = world(); const o = openPatch(6); pop(w).clear();
  const a = join(w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'hiding', 100);
  const b = join(w, 'Bo', o.x + .5, o.y + 5.5); w.step();
  return { w, out, a, b, o };
}
function hideNow(w: World, a: Actor) { assert.equal(w.hide(a.characterId, 'hide'), null); ticks(w, HIDE.wind + .1); assert.equal(a.hidden, true); }

const MG = SF.MAGERY, VEIL_ID = 'magery.44', UNVEIL_ID = 'magery.48';
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0; };
const spells = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'spell');
function veil(w: World, a: Actor, t: Actor = a) { hold(w, a, VEIL_ID); setSkill(a, 'magery', 100); assert.equal(w.cast(a.characterId, { op: 'release', nid: t.nid }), null); assert.ok(t.veil && t.hidden); }

test('both spells prepare online', () => {
  for (const e of ['concealment', 'detection']) assert.ok(ONLINE_EFFECTS.has(e), e);
  const ch = rogue(); setSkill({ ch } as any, 'magery', 100); ch.pack.items.push(SF.newItem('spellbook', 1));
  const c = newCasting(), book = ch.pack.items.find((i: any) => i.id === 'spellbook'); book.spells = [VEIL_ID, UNVEIL_ID];
  for (const r of ['blood_moss', 'nightshade', 'sulfurous_ash']) ch.pack.items.push(SF.newItem(r, 5));
  for (const id of [VEIL_ID, UNVEIL_ID]) { const why = refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false); assert.ok(!why || !/not online yet/.test(why), String(why)); }
});

test('veil.ts: floor(1.2 M) seconds; a renewed veil keeps whether the spell hid the character; what breaks it', () => {
  const v = castVeil(SF, 100, 10, 5, 5, false, null); assert.equal(v.until, 10 + 120); assert.equal(v.own, true);
  const v2 = castVeil(SF, 50, 20, 5, 5, true, v); assert.equal(v2.until, 20 + 60); assert.equal(v2.own, true, 'renewed: still the spell\'s');
  assert.equal(castVeil(SF, 50, 20, 5, 5, true, null).own, false, 'already hidden by the skill');
  assert.equal(veilBroken(v, 50, 5, 5, false), null); assert.equal(veilBroken(v, 130, 5, 5, false), 'time');
  assert.equal(veilBroken(v, 50, 5.1, 5, false), 'moved'); assert.equal(veilBroken(v, 50, 5, 5, true), 'armed');
  assert.equal(veilLeft(v, 70), 60); assert.equal(veilLeft(null, 70), 0);
  const ch = rogue(); setSkill({ ch } as any, 'hiding', 0); setSkill({ ch } as any, 'stealth', 0);
  assert.equal(unveilChance(SF, 100, 100, ch), .95); const lo = unveilChance(SF, 0, 0, ch); setSkill({ ch } as any, 'hiding', 100); assert.ok(unveilChance(SF, 0, 0, ch) < lo, 'better Hiding, harder to find');
});

test('the veil on yourself hides you without a reveal; the watcher loses you; moving ends it and reveals', () => {
  const { w, out, a, b } = scene();
  veil(w, a);
  assert.equal(a.hidden, true); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'hidden', msg: VEIL_LINES.cast, veil: 120 });
  assert.ok(of(out, b, 'combat').some(p => p.k === 'spell' && p.veil === 120 && p.t === a.nid), 'Bo sees the shimmer');
  w.step(); assert.ok(!sees(out, b, a), 'Bo no longer sees Nim'); const y = of(out, a, 'state').at(-1).you; assert.equal(y.hid, true); assert.ok(y.iv > 119 && y.iv <= 120, String(y.iv));
  assert.ok(w.stats.veils >= 1);
  walk(w, a, .3);
  assert.equal(a.hidden, false); assert.equal(a.veil, null); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'revealed', msg: VEIL_LINES.ends });
  w.step(); assert.ok(sees(out, b, a));
});

test('the veil runs out; a wound, arming and casting end it', () => {
  const { w, out, a, o } = scene(); w.remove('Bo'); setSkill(a, 'magery', 10);   // 12 s
  hold(w, a, VEIL_ID); assert.equal(w.cast('Nim', { op: 'release', nid: a.nid }), null); assert.equal(a.veil!.until - w.now, 12);
  ticks(w, 12.2); assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, VEIL_LINES.ends);
  veil(w, a); (w as any).damagePlayer(a, 1, 'test'); assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, VEIL_LINES.blow);
  veil(w, a); const hare = pop(w).spawnAt(keyOf('hare'), o.x + 1.3, o.y + .5)!; hare.hp = hare.max = 500;
  assert.equal(w.target('Nim', hare.nid), null); w.step(); assert.equal(a.hidden, false); assert.equal(a.veil, null);
  w.target('Nim', null); w.setWar('Nim', false); pop(w).clear();
  veil(w, a); hold(w, a, 'magery.06'); assert.equal(w.cast('Nim', { op: 'release', nid: a.nid }), null);
  assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, VEIL_LINES.casting);
  veil(w, a); (w as any).die(a, 'test'); assert.equal(a.veil, null); assert.equal(a.hidden, false);
});

test('a veil over Hiding ends without revealing; the character keeps its hiding and walks on its quiet steps', () => {
  const { w, out, a } = scene(); hideNow(w, a); a.quiet = { left: 5, acc: 0, used: true };
  veil(w, a); assert.equal(a.veil!.own, false);
  walk(w, a, .3);
  assert.equal(a.veil, null); assert.equal(a.hidden, true); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'veil', msg: VEIL_LINES.ends });
});

test('the veil on another person; never on a creature; a creature on the veiled loses it', () => {
  const { w, out, a, b, o } = scene();
  veil(w, b, a);
  assert.equal(a.hidden, true); assert.equal(hides(out, a).at(-1).msg, VEIL_LINES.given('Bo')); assert.ok(!b.hidden, 'the caster is seen');
  walk(w, a, .3); assert.equal(a.hidden, false);
  const hound = pop(w).spawnAt(keyOf('hound'), o.x + 6.5, o.y + .5)!; hound.state = 'stalk'; hound.target = a.nid;
  veil(w, b, a); assert.notEqual(hound.target, a.nid);
  hold(w, b, VEIL_ID); assert.equal(w.cast('Bo', { op: 'release', nid: hound.nid }), VEIL_LINES.creature); assert.ok(b.mg.held, 'still held');
});

test('Unveil: strips a veil at once, finds the skill-hidden on a roll, never its caster; at a point or centred on someone', () => {
  const { w, out, a, b } = scene();
  veil(w, a); setSkill(b, 'magery', 100);
  hold(w, b, UNVEIL_ID); assert.equal(w.cast('Bo', { op: 'release', x: a.s.x + 1, y: a.s.y }), null);
  assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, VEIL_LINES.unveiled);
  const ev = of(out, b, 'combat').filter(p => p.k === 'spell' && p.unveil !== undefined).at(-1); assert.equal(ev.unveil, 1); assert.equal(ev.r, 3);
  // Hiding: a low roll finds, a high one does not
  ticks(w, HIDE.cd); setSkill(a, 'hiding', 100); hideNow(w, a);
  fixRng(w, .99); hold(w, b, UNVEIL_ID); assert.equal(w.cast('Bo', { op: 'release', x: a.s.x, y: a.s.y }), null);
  assert.equal(a.hidden, true); assert.equal(of(out, b, 'combat').filter(p => p.unveil !== undefined).at(-1).unveil, 0);
  fixRng(w, .01); hold(w, b, UNVEIL_ID); assert.equal(w.cast('Bo', { op: 'release', x: a.s.x, y: a.s.y }), null);
  assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, REVEAL.found);
  // too far from the point, or out of range: nothing / refused and held
  ticks(w, HIDE.cd); hideNow(w, a); fixRng(w, .01);
  hold(w, b, UNVEIL_ID); assert.equal(w.cast('Bo', { op: 'release', nid: b.nid }), null); assert.equal(a.hidden, true, '5 m away: outside the sweep');
  hold(w, b, UNVEIL_ID); assert.match(w.cast('Bo', { op: 'release', x: b.s.x + 20, y: b.s.y })!, /Out of range/); assert.ok(b.mg.held);
  assert.match(w.cast('Bo', { op: 'release' })!, /needs a point on the ground/);
  // the caster's own hiding is not swept (its release reveals it as any spell does)
  b.mg.held = null; ticks(w, HIDE.cd); setSkill(b, 'hiding', 100); hideNow(w, b);
  hold(w, b, UNVEIL_ID); assert.equal(w.cast('Bo', { op: 'release', nid: b.nid }), null);
  assert.equal(hides(out, b).at(-1).msg, REVEAL.spell); assert.ok(w.stats.unveiled >= 2);
});

/* Gameplay audit III, A3-01 (BW-06): a standard bearer is never veiled, and the refusal is a preflight like any other: the held
   spell stays held, the hands do not start to recover and no 'released' is told (the page keeps its held spell on that), so the
   same Veil goes to a valid target next. Book, scroll and a worn charm's charge; on another bearer and on yourself. */
test('a standard bearer cannot be veiled; the refusal keeps the spell held and spends nothing (audit III A3-01)', () => {
  const { w, out, a, b } = scene(); const c = join(w, 'Cy', a.s.x + 2, a.s.y); w.step();
  const BB = w.bannerOf('realm'), bearer = (x: Actor) => { BB.swear({ id: x.characterId, acc: x.accountId, name: x.info.name }, 'oath', null); assert.ok(BB.take(BB.standard('mynoc')!, x.characterId, 'oath')); assert.equal(w.standardBound(x.characterId), true); };
  const sp = MG.SPELL[VEIL_ID], released = (x: Actor) => spells(out, x).filter(p => p.ph === 'released' && p.id === VEIL_ID).length;
  const units = (x: Actor) => JSON.stringify(x.ch.pack.items.map((i: any) => [i.id, i.qty]).sort());
  const refused = (caster: Actor, target: Actor) => {
    const held = JSON.stringify(caster.mg.held), ready = caster.mg.readyAt, mana = caster.mana, pack = units(caster), n = released(caster);
    assert.equal(w.cast(caster.characterId, { op: 'release', nid: target.nid }), 'A standard bearer cannot be hidden. The spell is still held.');
    assert.equal(JSON.stringify(caster.mg.held), held, 'still held'); assert.equal(caster.mg.readyAt, ready, 'no recovery started');
    assert.equal(released(caster), n, 'no released event'); assert.equal(caster.mana, mana); assert.equal(units(caster), pack, 'nothing taken');
    assert.ok(!target.veil && !target.hidden, 'the bearer stays seen');
  };
  const lands = (caster: Actor, target: Actor) => {
    const n = released(caster); assert.equal(w.cast(caster.characterId, { op: 'release', nid: target.nid }), null);
    assert.equal(caster.mg.held, null); assert.equal(caster.mg.readyAt, w.now + MG.RECOVERY); assert.equal(released(caster), n + 1, 'released once');
    assert.ok(target.veil && target.hidden, 'the valid target is veiled');
  };
  bearer(a); setSkill(b, 'magery', 100); setSkill(a, 'magery', 100);
  /* 1. a real book cast on another bearer: reagents and mana are spent once, at the preparation; the refusal takes nothing more */
  const book = SF.newItem('spellbook', 1); book.spells = [VEIL_ID]; b.ch.pack.items.push(book);
  for (const r of sp.regs) b.ch.pack.items.push(SF.newItem(r, 2));
  b.ch.int = 100; b.mana = SF.maxMana(b.ch); b.mg.readyAt = 0; fixRng(w, .01);
  assert.equal(w.cast('Bo', { op: 'prep', spell: VEIL_ID }), null); ticks(w, sp.prep + .2); assert.equal(b.mg.held!.id, VEIL_ID);
  refused(b, a); lands(b, c);
  /* 2. a scroll's veil, the same */
  c.hidden = false; c.veil = null; hold(w, b, VEIL_ID); b.mg.held!.scroll = true; refused(b, a); lands(b, c);
  /* 3. the bearer on itself, then the same spell on a friend */
  c.hidden = false; c.veil = null; hold(w, a, VEIL_ID); a.mg.readyAt = -1e9; refused(a, a); lands(a, c);
  /* 4. out of range and no target keep it held too (as before) */
  c.hidden = false; c.veil = null; hold(w, b, VEIL_ID); const r0 = b.mg.readyAt;
  assert.match(w.cast('Bo', { op: 'release', nid: 999999 })!, /still held/); assert.ok(b.mg.held); assert.equal(b.mg.readyAt, r0);
  /* 5. a worn veil charm goes off on its wearer as it is held; on a bearer that is refused, so the charge (spent once, at the end of
     the preparation) stays held for a friend instead of being lost */
  b.mg.held = null; const ring = Object.assign(SF.EQ.make('ring', { origin: 'loot' }), { sid: '00000000-0000-4000-8000-0000000000aa' }); ring.charm = { s: VEIL_ID, c: 3, p: 88, l: 4 };
  a.ch.equip.ring = ring; a.mg.held = null; a.mg.readyAt = 0; const n0 = released(a);
  assert.equal(w.cast('Nim', { op: 'prep', spell: VEIL_ID, wand: ring.sid }), null); ticks(w, sp.prep + .2);
  assert.equal(ring.charm.c, 2, 'one charge'); assert.ok(a.mg.held && (a.mg.held as any).pow === 88, 'the refused self-release leaves it held'); assert.equal(released(a), n0); assert.ok(!a.hidden);
  c.hidden = false; c.veil = null; lands(a, c); assert.equal(ring.charm.c, 2, 'no second charge');
});
