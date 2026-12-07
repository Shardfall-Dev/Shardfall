/* MP-05-06b, the containers group online: Rune Trap, Unravel Trap, Arcane Lock, Open Seal and Far Hand on the world's chests
   (server/src/world/containers.ts; src/magic.js chestSpell / springRuneTrap, game.js liftLid / interactExtra). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import GH = require('../../../shared/greenhand');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { CONTAINERS } from '../../../server/src/world/containers';
import { refusePrep, newCasting } from '../../../server/src/world/magic';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.13', 'magery.14', 'magery.19', 'magery.21', 'magery.23'];
let n = 0;
function mage() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook' && it.id !== 'lockpick');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells: BOOK }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.openRealm('realm', false);
  return { w, out };
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}
const standable = (c: number[]) => { try { beside(c[0], c[1]); return true; } catch { return false; } };
const PLAIN = RES.chests.find(c => c[2] === 0 && !c[4] && standable(c))!;   // a first-tier chest (never trapped)
const DEEP = RES.chests.find(c => c[2] === 2 && !c[4] && standable(c))!;    // a third-tier chest
const key = (c: number[]) => c[0] + ',' + c[1];
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const at = (c: number[]) => ({ x: c[0] + .5, y: c[1] + .5 });
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const mageAt = (w: World, name: string, c: number[]) => { const p = beside(c[0], c[1]); return join(w, name, p.x, p.y); };

test('the chest spells prepare online; the others in their circles are still refused', () => {
  const ch = mage(), c = newCasting();
  for (const id of BOOK) assert.equal(refusePrep(SF, ch, MG.SPELL[id], false, 100, c, 0, false), null, id);
});

test('Rune Trap sets one spark; Unravel Trap pulls it; refusals leave the spell held', () => {
  const { w, out } = world(); const a = mageAt(w, 'Ilse', PLAIN); const c = w.chestsOf('realm').get(key(PLAIN))!;
  holdNow(w, a, 'magery.13');
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), 'Rune Trap needs a chest. The spell is still held.');
  assert.equal(w.cast('Ilse', { op: 'release', x: a.s.x + 12, y: a.s.y }), 'Out of range (9 m). The spell is still held.');
  assert.ok(a.mg.held);
  assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  assert.equal(a.mg.held, null); assert.deepEqual(c.rtrap, { M: 100, E: SF.SK.value(a.ch, 'evaluatingintelligence'), by: 'Ilse' });
  const ev = msgs(out, a, 'combat').find(p => p.k === 'spell' && p.chest); assert.deepEqual([ev.res, ev.chest], ['set', [PLAIN[0], PLAIN[1]]]);
  holdNow(w, a, 'magery.13'); assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'already');
  holdNow(w, a, 'magery.14'); assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  assert.equal(c.rtrap, null); assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'pulled');
  holdNow(w, a, 'magery.14'); assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'none');
});

test('Arcane Lock: no world chest is yours (still held)', () => {
  const { w } = world(); const a = mageAt(w, 'Ilse', PLAIN); holdNow(w, a, 'magery.19');
  assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), 'Arcane Lock seals only a container you own. This chest is not yours. The spell is still held.');
  assert.ok(a.mg.held);
});

test('Open Seal undoes the lock: the lid lifts with no lockpick, an armed trap still fires; too weak a Magery spends it', () => {
  const { w, out } = world(); const a = mageAt(w, 'Ilse', DEEP); const c = w.chestsOf('realm').get(key(DEEP))!; c.trap = 0;
  assert.match(w.chest('Ilse', { op: 'open', x: DEEP[0], y: DEEP[1] })!, /You need lockpicks/);
  a.ch.skills.magery.v = 600; holdNow(w, a, 'magery.23'); assert.equal(w.cast('Ilse', { op: 'release', ...at(DEEP) }), null);
  const strong = msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1); assert.deepEqual([strong.res, strong.need], ['strong', 70]);
  assert.equal(a.mg.held, null, 'spent'); assert.ok(!c.unsealed);
  a.ch.skills.magery.v = 1000; holdNow(w, a, 'magery.23'); assert.equal(w.cast('Ilse', { op: 'release', ...at(DEEP) }), null);
  assert.equal(c.unsealed, w.now + CONTAINERS.UNSEALED);
  holdNow(w, a, 'magery.23'); assert.equal(w.cast('Ilse', { op: 'release', ...at(DEEP) }), null);
  assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'undone');
  c.trap = 40;
  assert.equal(w.chest('Ilse', { op: 'open', x: DEEP[0], y: DEEP[1] }), null);
  assert.ok(c.open > 0, 'the lid lifted'); assert.equal(c.unsealed, 0); assert.equal(c.trap, 0, 'the trap fired');
  assert.ok(msgs(out, a, 'combat').some(p => p.k === 'trap' && p.how !== 'rune' && p.t === a.nid), 'the ordinary trap fired on the opener');
  assert.ok(msgs(out, a, 'remains').some(p => p.open && p.chest) || a.ghost, 'the loot is shown');
  holdNow(w, a, 'magery.23'); assert.equal(w.cast('Ilse', { op: 'release', ...at(DEEP) }), null);
  assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'open');
});

test('a rune trap fires on its setter at the lid, once; on anyone else it is the setter\'s attack (the PvP law), a Greenhand spared', () => {
  const { w, out } = world(); const a = mageAt(w, 'Ilse', PLAIN); const c = w.chestsOf('realm').get(key(PLAIN))!;
  (w as any).crng = () => .5;
  holdNow(w, a, 'magery.13'); w.cast('Ilse', { op: 'release', ...at(PLAIN) });
  holdNow(w, a, 'magery.23'); w.cast('Ilse', { op: 'release', ...at(PLAIN) });
  const hp = a.hp; assert.equal(w.chest('Ilse', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null);
  const tr = msgs(out, a, 'combat').find(p => p.k === 'trap' && p.how === 'rune'); assert.ok(tr && tr.t === a.nid && tr.dmg > 0, JSON.stringify(tr));
  assert.equal(a.hp, hp - tr.dmg); assert.equal(c.rtrap, null);
  // someone else opens a chest Ilse trapped
  const { w: w2, out: out2 } = world(); const b = mageAt(w2, 'Bo', PLAIN); const c2 = w2.chestsOf('realm').get(key(PLAIN))!;
  c2.rtrap = { M: 100, E: 100, by: 'Ilse' }; c2.unsealed = w2.now + 60; const bhp = b.hp;
  assert.equal(w2.chest('Bo', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null);
  const t2 = msgs(out2, b, 'combat').find(p => p.k === 'trap' && p.how === 'rune'); assert.ok(t2 && t2.t === b.nid && t2.dmg > 0, 'it harms the opener');
  assert.equal(b.hp, bhp - t2.dmg); assert.equal(c2.rtrap, null);
  // a Greenhand opener is spared: the spark bursts harming no one
  const { w: w3, out: out3 } = world(); const g = mageAt(w3, 'Gil', PLAIN); g.gh = GH.fresh(); const c3 = w3.chestsOf('realm').get(key(PLAIN))!;
  c3.rtrap = { M: 100, E: 100, by: 'Ilse' }; c3.unsealed = w3.now + 60; const ghp = g.hp;
  assert.equal(w3.chest('Gil', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null);
  const t3 = msgs(out3, g, 'combat').find(p => p.k === 'trap' && p.how === 'rune'); assert.ok(t3 && t3.t === undefined); assert.equal(g.hp, ghp);
});

test('Far Hand springs a rune trap at the latch from afar; otherwise nothing happens', () => {
  const { w, out } = world(); const a = mageAt(w, 'Ilse', PLAIN); const c = w.chestsOf('realm').get(key(PLAIN))!;
  holdNow(w, a, 'magery.21'); assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  assert.equal(msgs(out, a, 'combat').filter(p => p.k === 'spell' && p.chest).at(-1).res, 'touch');
  assert.ok(!msgs(out, a, 'combat').some(p => p.k === 'trap'));
  c.rtrap = { M: 100, E: 100, by: 'Ilse' }; const hp = a.hp;
  holdNow(w, a, 'magery.21'); assert.equal(w.cast('Ilse', { op: 'release', ...at(PLAIN) }), null);
  const tr = msgs(out, a, 'combat').find(p => p.k === 'trap' && p.how === 'rune'); assert.ok(tr, 'the spark fired');
  assert.equal(c.rtrap, null); assert.equal(c.open, 0, 'the lid stays shut');
  if (Math.hypot(a.s.x - PLAIN[0] - .5, a.s.y - PLAIN[1] - .5) > CONTAINERS.REMOTE) assert.equal(a.hp, hp, 'the caster stands too far for the burst');
});
