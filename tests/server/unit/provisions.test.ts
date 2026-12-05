/* MP-05-06b magic online: Conjure Rations, Night Sight and Restore Life (server/src/world/provisions.ts, World.conjureRations /
   nightSight / restoreLife): src/magic.js effectOn 'provision', 'vision' and 'resurrection' on the server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { RATIONS, conjureRation, restoreRefusal, castNightSight, sightExpires, sightStatus } from '../../../server/src/world/provisions';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.02', 'magery.06', 'magery.59'];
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
const statusTo = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'status').map(m => m[2]);
const food = (a: Actor) => a.ch.pack.items.filter((i: any) => (RATIONS as readonly string[]).includes(i.id)).reduce((n: number, i: any) => n + (i.qty || 1), 0);
const ghostOf = (a: Actor) => { a.hp = 0; a.ghost = true; a.ghostAt = 0; a.ctx = Object.assign({}, a.ctx, { ghost: true }); };

test('Conjure Rations, Night Sight and Restore Life are online; their effects prepare (nothing else is refused for them)', () => {
  for (const e of ['provision', 'vision', 'resurrection']) assert.ok(ONLINE_EFFECTS.has(e), e);
  const ch = mage(), c = newCasting();
  for (const id of BOOK) assert.equal(refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false), null, id);
  assert.match(refusePrep(SF, ch, MG.SPELL['magery.44'], false, 100, c, 0, false)!, /not online yet/, 'Veil of Invisibility is not');
});

test('the rations: one of three foods with equal odds, within the carrying capacity', () => {
  const seen = new Set<string>();
  for (const r of [0, .34, .67, .999]) { const ch = mage(); const o = conjureRation(SF, ch, () => r); assert.ok(o.ok); seen.add((o as any).def); }
  assert.deepEqual([...seen].sort(), [...RATIONS].sort());
  const heavy = mage(); for (let i = 0; i < 400; i++) heavy.pack.items.push(SF.newItem('ironbar', 50));
  const o = conjureRation(SF, heavy, () => 0); assert.equal(o.ok, false); assert.match((o as any).why, /pack is full/);
});

test('Conjure Rations online: prepared and released on yourself, a ration lands in the pack, journaled and seen', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const f0 = food(a), mp0 = a.mana;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.02' }), null); steps(w, Math.ceil(MG.SPELL['magery.02'].prep / MV.STEP) + 2);
  assert.ok(a.mg.held, 'held'); assert.ok(a.mana < mp0);
  w.ledger!.takeCharacter('Ilse');   // the reagents' row
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  assert.equal(a.mg.held, null); assert.equal(food(a), f0 + 1);
  const ev = spellEv(out, 'magery.02')[0]; assert.ok(RATIONS.includes(ev.food)); assert.equal(ev.t, a.nid);
  const rows = w.ledger!.takeCharacter('Ilse').filter(e => e.op === 'spell.provision'); assert.equal(rows.length, 1);
  assert.equal(rows[0].items[0].def, ev.food); assert.equal(rows[0].items[0].to, 'Ilse');
  assert.ok(out.some(m => m[0] === a && m[1] === 'inv'), 'the new inventory is sent');
});

test('Conjure Rations on a full pack stays held (offline: "waits for room"), nothing is made', () => {
  const { w } = world(); const o = openPatch(6); const ch = mage(); for (let i = 0; i < 400; i++) ch.pack.items.push(SF.newItem('ironbar', 50));
  const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear(); const f0 = food(a);
  holdNow(w, a, 'magery.02'); assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /pack is full.*still held/);
  assert.ok(a.mg.held); assert.equal(food(a), f0);
  assert.equal(w.ledger!.takeCharacter('Ilse').filter(e => e.op === 'spell.provision').length, 0);
});

test('Night Sight on yourself and on another character: 120 + 3M seconds in the status, then it runs out; a creature is untouched', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 2, o.y); pop(w).clear();
  const dur = MG.nightSight(100); assert.equal(dur, 420);
  holdNow(w, a, 'magery.06'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  assert.equal(spellEv(out, 'magery.06')[0].night, dur);
  assert.ok(Math.abs(statusTo(out, a).pop()!.night - dur) < .2, 'the caster is told its night sight');
  holdNow(w, a, 'magery.06'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  assert.ok(Math.abs(statusTo(out, b).pop()!.night - dur) < .2, 'the other character is told its own');
  const g: any = {}; castNightSight(SF, g, 0, 10); assert.equal(g.night, 130); assert.equal(sightStatus(g, 20).night, 110);
  assert.equal(sightExpires(g, 129), false); assert.equal(sightExpires(g, 130), true); assert.equal(sightStatus(g, 131).night, undefined);
  /* it runs out on the world clock */
  (b.mg as any).night = w.now + .1; out.length = 0; steps(w, 4);
  assert.equal((b.mg as any).night, undefined); assert.equal(statusTo(out, b).pop()!.night, undefined, 'the end is told');
});

test('death ends Night Sight', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  holdNow(w, a, 'magery.06'); w.cast('Ilse', { op: 'release', nid: a.nid }); assert.ok((a.mg as any).night);
  ghostOf(a); out.length = 0; steps(w, 2);
  assert.equal((a.mg as any).night, undefined); assert.equal(statusTo(out, a).pop()!.night, undefined);
});

test('Restore Life brings a character\'s ghost back within 2 m and in sight; anything else keeps the spell held', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 1.5, o.y); pop(w).clear();
  holdNow(w, a, 'magery.59');
  assert.match(w.cast('Ilse', { op: 'release', nid: b.nid })!, /needs a ghost/, 'a living character'); assert.ok(a.mg.held);
  assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /needs a ghost/, 'yourself');
  ghostOf(b); b.s.x = o.x + 4; assert.match(w.cast('Ilse', { op: 'release', nid: b.nid })!, /Out of range \(2 m\)/); assert.ok(a.mg.held);
  b.s.x = o.x + 1.5;
  assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  assert.equal(a.mg.held, null); assert.equal(b.ghost, false); assert.equal(b.hp, Math.ceil(SF.maxHp(b.ch) * .25));
  assert.equal(spellEv(out, 'magery.59')[0].res, 1);
  const res = out.find(m => m[1] === 'combat' && m[2].k === 'res' && m[2].t === b.nid)![2]; assert.equal(res.by, 'Ilse');
  assert.equal(restoreRefusal({ ghost: true, character: true }, 1, 2, false), 'No line of sight. The spell is still held.');
  assert.equal(restoreRefusal(null, 0, 2, true), 'Restore Life needs a ghost within 2 m. The spell is still held.');
});
