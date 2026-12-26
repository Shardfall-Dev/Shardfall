/* MP-05-08a, Hiding and Stealth online (server/src/world/stealth.ts, World.hide / hideStep / stealthUse / reveal), as src/game.js
   hide / finishHide / reveal / stealthUse / onPlayerMoved and TASKS.search: a hidden character is shown to nobody else and hunted
   by no creature; walking spends Stealth's quiet steps; sprinting, attacking, casting, some skills and a search reveal it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { HIDE, REVEAL, walkQuiet, stealthRefusal } from '../../../server/src/world/stealth';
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

test('protocol: hide { op } is hide, stealth or stop, nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hide', p })).ok;
  for (const op of ['hide', 'stealth', 'stop']) assert.ok(ok({ op }), op);
  for (const p of [{}, { op: 'steal' }, { op: 'hide', x: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('hiding: 0.7 s standing still, then Hiding across 0-100; the character vanishes from everyone else and the state says so', () => {
  const { w, out, a, b } = scene();
  assert.ok(sees(out, b, a), 'Bo sees Nim at first');
  assert.equal(w.hide('Nim', 'hide'), null);
  assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'begin', dur: HIDE.wind });
  ticks(w, HIDE.wind + .1);
  assert.equal(a.hidden, true); assert.equal(hides(out, a).at(-1).ph, 'hidden');
  assert.ok(!sees(out, b, a), 'Bo was told Nim left'); assert.ok(sees(out, a, b), 'Nim still sees Bo');
  const st = of(out, a, 'state').at(-1); assert.equal(st.you.hid, true); assert.equal(st.you.qs, 0);
  assert.equal(w.hide('Nim', 'hide'), 'You are already hidden.');
  // nothing about Nim reaches Bo while hidden: no enter, no move rows
  const mark = out.length; ticks(w, 1);
  assert.ok(!out.slice(mark).some(([who, type, p]) => who === b && ((type === 'actor.enter' && p.nid === a.nid) || (type === 'state' && p.moves.some((m: number[]) => m[0] === a.nid)))));
  assert.ok(w.stats.hidden >= 1 && w.stats.hideTries >= 1);
});

test('Nell’s errand (HD1): the first try works at no skill, once; afterwards it can fail again', () => {
  const { w, out, a } = scene(); setSkill(a, 'hiding', 0); fixRng(w, .99); a.ch.quests = { HD1: { s: 'active', p: {} } };
  assert.equal(w.hide('Nim', 'hide'), null); ticks(w, HIDE.wind + .1); assert.ok(a.hidden, 'a beginner’s chance would be about 1 in 100');
  a.ch.quests = { HD1: { s: 'active', p: { 0: 1 } } }; walk(w, a, 2); assert.ok(!a.hidden); ticks(w, HIDE.cd);
  assert.equal(w.hide('Nim', 'hide'), null); ticks(w, HIDE.wind + .1); assert.ok(!a.hidden); assert.equal(hides(out, a).at(-1).ph, 'fail');
});

test('hiding: a failed check, the 10 s wait, movement ending the attempt, ghosts', () => {
  const { w, out, a } = scene(); setSkill(a, 'hiding', 30); fixRng(w, .99);
  assert.equal(w.hide('Nim', 'hide'), null); ticks(w, HIDE.wind + .1);
  assert.ok(!a.hidden); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'fail', msg: "You can't seem to hide here." });
  assert.match(w.hide('Nim', 'hide')!, /You must wait to perform another action \(\d+ s\)/);
  ticks(w, HIDE.cd); fixRng(w, .01);
  assert.equal(w.hide('Nim', 'hide'), null); ticks(w, .2); walk(w, a, 1);
  assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'stop', msg: 'Hiding interrupted by movement.' }); assert.ok(!a.hidden);
  a.ghost = true; assert.equal(w.hide('Nim', 'hide'), 'Ghosts cannot do that.');
});

test('walking while hidden reveals at once without Stealth; sprinting reveals; the watcher is shown the character again', () => {
  const { w, out, a, b } = scene(); hideNow(w, a);
  walk(w, a, 1);
  assert.equal(a.hidden, false); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'revealed', msg: REVEAL.moved });
  w.step(); assert.ok(sees(out, b, a), 'Bo sees Nim again'); assert.equal(of(out, a, 'state').at(-1).you.hid, undefined);
  // with quiet steps a sprint still reveals
  ticks(w, HIDE.cd); hideNow(w, a); a.quiet = { left: 20, acc: 0, used: true };
  walk(w, a, .5, true); assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, REVEAL.sprint);
});

test('Stealth: needs to be hidden, 80 real Hiding and light armour; a success gives a step per 10 points, spent one per 0.8 m', () => {
  const { w, out, a, b } = scene(); setSkill(a, 'stealth', 100);
  assert.equal(w.hide('Nim', 'stealth'), 'You must be hidden to use Stealth.');
  hideNow(w, a); setSkill(a, 'hiding', 70);
  assert.equal(w.hide('Nim', 'stealth'), 'Stealth needs 80 real Hiding.'); setSkill(a, 'hiding', 100);
  assert.equal(stealthRefusal(SF, a.ch, true), null);
  assert.equal(w.hide('Nim', 'stealth'), null);
  assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'quiet', steps: 10, msg: 'You begin to move quietly: 10 steps.' });
  assert.match(w.hide('Nim', 'stealth')!, /Stealth is not ready/);
  walk(w, a, 4);   // 4 m: five quiet steps
  assert.equal(a.hidden, true); assert.ok(a.quiet!.left >= 4 && a.quiet!.left <= 6, String(a.quiet!.left)); assert.ok(!sees(out, b, a));
  w.step(); assert.equal(of(out, a, 'state').at(-1).you.qs, a.quiet!.left);
  walk(w, a, 6);
  assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, REVEAL.steps);
});

test('Stealth: a failed check reveals; heavy armour refuses', () => {
  const { w, out, a } = scene(); setSkill(a, 'stealth', 0); hideNow(w, a); fixRng(w, .99);
  assert.equal(w.hide('Nim', 'stealth'), null); assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, REVEAL.stealth);
  const heavy = { SK: SF.SK, EQ: { effective: () => ({ ar: SF.SK.STEALTH.maxAR + 1 }) } };
  assert.equal(stealthRefusal(heavy, a.ch, true), 'You could not hope to move quietly wearing this much armor.');
});

test('walkQuiet: one step per stepLen; past the last step the reveal line names why', () => {
  const q = { left: 1, acc: 0, used: true }, len = SF.SK.STEALTH.stepLen;
  assert.equal(walkQuiet(SF, q, len * .9), null); assert.equal(walkQuiet(SF, q, len * .2), null); assert.equal(q.left, 0);
  assert.equal(walkQuiet(SF, q, len), REVEAL.steps);
  assert.equal(walkQuiet(SF, { left: 0, acc: 0, used: false }, len), REVEAL.moved);
});

test('creatures: a hound on the character loses it when it hides and does not take it up again; one within 2 m forbids hiding', () => {
  const { w, out, a, o } = scene(); w.remove('Bo'); pop(w).clear(); for (const s of pop(w).spawners) s.next = Infinity;   // the hound alone: no bandit spawned nearby for it to pick a fight with
  const hound = pop(w).spawnAt(keyOf('hound'), o.x + 6.5, o.y + .5)!; assert.ok(hound);
  hound.state = 'stalk'; hound.target = a.nid;
  hideNow(w, a);
  assert.notEqual(hound.target, a.nid); const hp = a.hp;
  ticks(w, 6);
  assert.notEqual(hound.target, a.nid, hound.state + ': ' + hound.why); assert.equal(a.hp, hp, 'never struck');
  assert.ok(!of(out, a, 'combat').some(p => p.k === 'hit' && p.t === a.nid));
  // revealed, it is hunted again; then, with the hound at its side, it cannot hide
  walk(w, a, 1); assert.equal(a.hidden, false);
  for (let i = 0; i < 200 && !(hound.target === a.nid && Math.hypot(hound.s.x - a.s.x, hound.s.y - a.s.y) <= HIDE.near); i++) w.step();
  assert.equal(hound.target, a.nid); ticks(w, HIDE.cd);
  assert.equal(w.hide('Nim', 'hide'), "You can't seem to hide right now.");
});

test('attacking and releasing a spell reveal; so does death', () => {
  const { w, out, a, o } = scene(); w.remove('Bo');
  hideNow(w, a);
  const hare = pop(w).spawnAt(keyOf('hare'), o.x + 1.3, o.y + .5)!; hare.hp = hare.max = 500;   // it never sensed the hidden rogue
  assert.equal(w.target('Nim', hare.nid), null); ticks(w, 4);
  assert.equal(a.hidden, false); assert.ok(hides(out, a).some(p => p.ph === 'revealed' && p.msg === REVEAL.swing));
  w.target('Nim', null); w.setWar('Nim', false); hare.hp = 0; pop(w).clear();
  // a held Night Sight released on yourself
  ticks(w, HIDE.cd); hideNow(w, a); a.mg.held = { id: 'magery.06', scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0;
  assert.equal(w.cast('Nim', { op: 'release', nid: a.nid }), null);
  assert.equal(a.hidden, false); assert.equal(hides(out, a).at(-1).msg, REVEAL.spell);
  // a refused release keeps the spell held and the character hidden
  ticks(w, HIDE.cd); hideNow(w, a); a.mg.held = { id: 'magery.06', scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0;
  assert.ok(w.cast('Nim', { op: 'release', nid: 999999 })); assert.equal(a.hidden, true);
  (w as any).die(a, 'test'); assert.equal(a.hidden, false); assert.equal(a.quiet, null);
});

test('Detecting Hidden reveals a hidden character within its radius whose Hiding it beats', () => {
  const { w, out, a, b } = scene(); hideNow(w, a);
  setSkill(b, 'detectinghidden', 100); setSkill(a, 'hiding', 0); fixRng(w, .3);
  assert.equal(w.chest('Bo', { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .1);
  const f = of(out, b, 'chest').at(-1); assert.equal(f.k, 'found'); assert.equal(f.people, 1);
  assert.equal(a.hidden, false); assert.deepEqual(hides(out, a).at(-1), { k: 'hide', ph: 'revealed', msg: REVEAL.found });
  w.step(); assert.ok(sees(out, b, a)); assert.ok(w.stats.peopleFound >= 1);
});

test('spells and bandages cannot name a hidden character', () => {
  const { w, a, b } = scene(); hideNow(w, a);
  b.mg.held = { id: 'magery.06', scroll: false, until: w.now + 30 } as any; b.mg.readyAt = 0;
  const why = w.cast('Bo', { op: 'release', nid: a.nid }); assert.ok(why && /target/.test(why), String(why));
  b.ch.pack.items.push(SF.newItem('bandage', 5)); const band = b.ch.pack.items.find((i: any) => i.id === 'bandage');
  assert.match(String(w.item('Bo', { op: 'use', item: band.sid, on: a.nid })), /Bandages treat you or another character/);
});
