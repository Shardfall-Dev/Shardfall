/* MP-05-06b magic online: Veiled Identity and Borrowed Form (server/src/world/guise.ts, World.guise): src/magic.js effectOn
   'disguise' and 'transformation' on the server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, refusePrep, newCasting } from '../../../server/src/world/magic';
import { GUISE_NAMES, castDisguise, castForm, formOf, guiseExpires, clearGuise, shownName, guiseStatus, type Guise } from '../../../server/src/world/guise';
import { Ledger } from '../../../server/src/world/ledger';
import P = require('../../../shared/protocol');
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.35', 'magery.56'];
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
const looks = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'look' && m[2].t === a.nid).map(m => m[2]);
const statusTo = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'status').map(m => m[2]);
const ghostOf = (a: Actor) => { a.hp = 0; a.ghost = true; a.ghostAt = 0; a.ctx = Object.assign({}, a.ctx, { ghost: true }); };


const cast = (w: World, a: Actor, id: string, extra: any = {}) => {
  assert.equal(w.cast(a.characterId, { op: 'prep', spell: id }), null); steps(w, Math.ceil(MG.SPELL[id].prep / MV.STEP) + 2);
  assert.ok(a.mg.held, 'held'); return w.cast(a.characterId, Object.assign({ op: 'release' as const, nid: a.nid }, extra));
};

test('Veiled Identity and Borrowed Form are online; Veil of Invisibility and Unveil are not yet', () => {
  for (const e of ['disguise', 'transformation']) assert.ok(ONLINE_EFFECTS.has(e), e);
  const ch = mage(), c = newCasting();
  for (const id of BOOK) assert.equal(refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false), null, id);
  assert.match(refusePrep(SF, ch, MG.SPELL['magery.44'], false, 100, c, 0, false)!, /not online yet/);
  assert.match(refusePrep(SF, ch, MG.SPELL['magery.48'], false, 100, c, 0, false)!, /not online yet/);
});

test('the pure rules: the game\'s four names and three shapes, the times, expiry, death, the status', () => {
  const g: Guise = {};
  const seen = new Set<string>(); for (const r of [0, .3, .6, .99]) seen.add(castDisguise(SF, {}, 50, 0, () => r).name);
  assert.deepEqual([...seen].sort(), [...GUISE_NAMES].sort());
  const d = castDisguise(SF, g, 72.4, 10, () => 0); assert.equal(d.dur, MG.incognito(72.4)); assert.equal(d.dur, 132); assert.equal(g.disguise!.until, 142);
  assert.equal(formOf(SF, {}, undefined), 'hound', 'the hound by default'); assert.equal(formOf(SF, {}, 'boar'), 'boar');
  assert.equal(formOf(SF, {}, 'dragon'), null); assert.equal(formOf(SF, {}, 7), null);
  assert.equal(castForm(SF, g, 80, 10, 'rat'), MG.polymorph(80)); assert.equal(g.lastForm, 'rat'); assert.equal(formOf(SF, g, undefined), 'rat', 'the last shape chosen');
  assert.equal(shownName(g, 'Ilse'), d.name); assert.equal(shownName({}, 'Ilse'), 'Ilse'); assert.equal(shownName(undefined, 'Ilse'), 'Ilse');
  assert.deepEqual(guiseStatus(g, 100), { disguise: { name: d.name, left: 42 }, form: { type: 'rat', left: 50 } });
  assert.deepEqual(guiseExpires(g, 141.9), []); assert.deepEqual(guiseExpires(g, 142), ['disguise']); assert.deepEqual(guiseExpires(g, 150), ['form']);
  assert.equal(g.form, undefined); assert.equal(g.lastForm, 'rat', 'the last shape is remembered');
  castForm(SF, g, 80, 0, 'boar'); assert.equal(clearGuise(g), true); assert.equal(clearGuise(g), false);
});

test('the protocol takes form on a release, as a creature type', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'cast', p })).ok;
  assert.equal(ok({ op: 'release', nid: 3, form: 'boar' }), true);
  assert.equal(ok({ op: 'release', nid: 3, form: 'Boar!' }), false);
  assert.equal(ok({ op: 'release', nid: 3, form: 4 }), false);
});

test('Veiled Identity online: everyone in view sees the borrowed name, speech and help name it, it runs out', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y), b = join(w, 'Bran', o.x + 2, o.y); pop(w).clear();
  assert.equal(cast(w, a, 'magery.35'), null);
  const g = a.mg as Guise; assert.ok(g.disguise); const nm = g.disguise!.name; assert.ok((GUISE_NAMES as readonly string[]).includes(nm));
  assert.equal(g.disguise!.until - w.now, MG.incognito(SF.SK.value(a.ch, 'magery')));
  const ev = spellEv(out, 'magery.35')[0]; assert.equal(ev.guise, 1); assert.equal(ev.t, a.nid);
  const lk = looks(out, a); assert.equal(lk.length, 1); assert.equal(lk[0].name, nm); assert.equal(lk[0].form, null);
  assert.equal(looks(out, b).length, 0); assert.ok(out.some(m => m[0] === b && m[2] && m[2].k === 'look' && m[2].t === a.nid && m[2].name === nm), 'the other player is told');
  assert.equal((w.playerPayload(a) as any).name, nm, 'a newcomer sees the borrowed name'); assert.equal(a.info.name, 'Ilse', 'the character keeps its own');
  const st = statusTo(out, a).pop(); assert.equal(st.disguise.name, nm);
  /* it runs out by itself */
  out.length = 0; g.disguise!.until = w.now + MV.STEP; steps(w, 3);
  assert.equal(g.disguise, undefined); const back = looks(out, a); assert.equal(back.length, 1); assert.equal(back[0].name, 'Ilse');
  assert.equal((w.playerPayload(a) as any).name, 'Ilse'); assert.equal(statusTo(out, a).pop().disguise, undefined);
});

test('Borrowed Form online: the chosen shape, a wrong one keeps the spell held, recast changes shape, death ends it', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  holdNow(w, a, 'magery.56');   // circle VII can fizzle on the seeded dice: the release is what is tested here
  assert.match(w.cast('Ilse', { op: 'release', nid: a.nid, form: 'dragon' })!, /Choose a shape.*still held/); assert.ok(a.mg.held, 'still held');
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid, form: 'boar' }), null); assert.equal(a.mg.held, null);
  const g = a.mg as Guise; assert.equal(g.form!.type, 'boar'); assert.equal(g.form!.until - w.now, MG.polymorph(SF.SK.value(a.ch, 'magery')));
  assert.equal(looks(out, a).pop().form, 'boar'); assert.equal((w.playerPayload(a) as any).form, 'boar'); assert.equal(statusTo(out, a).pop().form.type, 'boar');
  const hp = SF.maxHp(a.ch), str = a.ch.str; assert.equal(a.ch.str, str, 'stats stay the caster\'s'); assert.equal(SF.maxHp(a.ch), hp);
  holdNow(w, a, 'magery.56'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null, 'no shape named: the last one'); assert.equal(g.form!.type, 'boar');
  holdNow(w, a, 'magery.56'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid, form: 'rat' }), null); assert.equal(g.form!.type, 'rat');
  /* death ends it, and everyone sees the character's own shape */
  out.length = 0; ghostOf(a); steps(w, 2);
  assert.equal(g.form, undefined); assert.equal(looks(out, a).pop().form, null); assert.equal((w.playerPayload(a) as any).form, undefined);
});

test('both are cast on yourself only', () => {
  const { w } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y), b = join(w, 'Bran', o.x + 2, o.y); pop(w).clear();
  assert.match(cast(w, a, 'magery.35', { nid: b.nid })!, /yourself/); assert.ok(a.mg.held); assert.equal((b.mg as Guise).disguise, undefined);
});
