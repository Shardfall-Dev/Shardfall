/* MP-05-06b magic online, the travel spells (server/src/world/travel.ts, World.travel): Blink Step, Mark Rune and Rune Recall as
   src/magic.js effectOn 'movement', runeSpell and travelCheck. A release names a point (x, y) or a rune (its item id); a refusal
   leaves the spell held. Rune Gate (MP-05-06b gates) opens a realm-shared pair of mouths; gate { id } steps through. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { rowsOf } from '../../../server/src/world/items';
import { ONLINE_EFFECTS, onlineSpell } from '../../../server/src/world/magic';
import { TRAVEL, GATE, markName, inPocket } from '../../../server/src/world/travel';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.22', 'magery.32', 'magery.45', 'magery.52'];
function mage() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells: BOOK }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  ch.pack.items.push(SF.newItem('rune', 1), SF.newItem('rune', 1));
  return ch;
}
function world(res = true) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, resources: res ? RES : null });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok && stand(x, y)) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const runes = (a: Actor) => a.ch.pack.items.filter((it: any) => it.id === 'rune');
const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
const spellEv = (out: [Actor, string, any][], id: string) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === id && !m[2].ph).map(m => m[2]);

test('Blink Step, Mark Rune, Rune Recall and Rune Gate are online', () => {
  for (const id of ['magery.22', 'magery.32', 'magery.45', 'magery.52']) assert.ok(onlineSpell(MG.SPELL[id]), id);
  assert.ok(ONLINE_EFFECTS.has('travel'));
  const { w } = world(); const o = openPatch(3); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.52' }), null, 'GM Magery prepares Rune Gate'); w.cast('Ilse', { op: 'cancel' }); a.mg.readyAt = 0;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.45' }), null); steps(w, Math.ceil(MG.SPELL['magery.45'].prep / MV.STEP) + 1);
  assert.ok(a.mg.held && a.mg.held.id === 'magery.45', 'GM Magery holds Mark Rune');
});

test('the realtime protocol carries a rune or a point on a release, and refuses a release that names nothing', () => {
  const env = (p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'cast', p });
  const sid = '0b6f5c3e-8a1d-4c7e-9f2a-1d2e3f4a5b6c';
  assert.equal(P.parseClient(env({ op: 'release', rune: sid, name: 'Saltmarsh Quay · protected' })).ok, true);
  assert.equal(P.parseClient(env({ op: 'release', x: 12.5, y: 300.25 })).ok, true);
  assert.equal(P.parseClient(env({ op: 'release', nid: 4 })).ok, true);
  assert.equal(P.parseClient(env({ op: 'release' })).ok, false);
  assert.equal(P.parseClient(env({ op: 'release', rune: 'not-an-id' })).ok, false);
  assert.equal(P.parseClient(env({ op: 'release', x: 3 })).ok, false, 'x without y');
  assert.equal(P.parseClient(env({ op: 'release', x: 'a', y: 2 })).ok, false);
  assert.equal(P.parseClient(env({ op: 'release', rune: sid, name: 'x'.repeat(65) })).ok, false);
});

test('Mark Rune: the rune holds the caster’s place and the page’s label, is saved with it, and a dungeon level or a stair refuses', () => {
  const { w, out } = world(); const o = openPatch(3); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const [r1] = runes(a); assert.ok(r1.sid, 'the rune has a server id');
  holdNow(w, a, 'magery.45'); out.length = 0;
  assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid, name: 'Brine Roads · wilderness' }), null);
  assert.deepEqual(r1.mark, { x: a.s.x, y: a.s.y, name: 'Brine Roads · wilderness' });
  assert.equal(a.mg.held, null, 'released');
  assert.equal(spellEv(out, 'magery.45')[0].mark, 'Brine Roads · wilderness');
  assert.ok(out.some(m => m[0] === a && m[1] === 'inv'), 'the caster gets the new inventory');
  const row = rowsOf(a.ch).find(r => r.id === r1.sid)!; assert.deepEqual(row.props.mark, r1.mark, 'the mark is saved with the rune (game.items.props)');
  assert.equal(SF.itemName(r1), 'Recall rune · Brine Roads · wilderness');
  /* a label that is not plain text is replaced; the page's label is only a name */
  holdNow(w, a, 'magery.45'); assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid, name: '<script>' }), null); assert.equal(r1.mark.name, TRAVEL.PLAIN_NAME);
  assert.equal(markName('x'.repeat(TRAVEL.NAME_MAX + 1)), TRAVEL.PLAIN_NAME); assert.equal(markName(undefined), TRAVEL.PLAIN_NAME);
  /* inside a dungeon level (every LEVELS pocket, exported as resources.json pockets) */
  assert.ok(RES.pockets.length >= RES.levels.length && RES.pockets.some(L => L[3] === 'bell1'), 'every dungeon level is exported, the Sunken Bell too');
  const L = RES.pockets.find(p => p[3] === 'hd1')!; const inside = COL.nearestStand(T.world, L[0] + 45, L[1] + 45, 40)!; assert.ok(inside && inPocket(RES.pockets, Math.floor(inside.x), Math.floor(inside.y)));
  const before = { ...r1.mark }; moveTo(w, a, inside.x, inside.y); holdNow(w, a, 'magery.45');
  assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid, name: 'x' }), 'This place will not hold a mark. The spell is still held.');
  assert.ok(a.mg.held, 'still held'); assert.deepEqual(r1.mark, before);
  /* on a stair tile */
  const st = T.world.stairs.find(s => s[4] && COL.canStand(T.world, s[0] + .5, s[1] + .5))!; moveTo(w, a, st[0] + .5, st[1] + .5);
  assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), 'This place will not hold a mark. The spell is still held.');
  /* a rune that is not in the pack, or not a rune */
  moveTo(w, a, o.x, o.y);
  assert.equal(w.cast('Ilse', { op: 'release', rune: '0b6f5c3e-8a1d-4c7e-9f2a-1d2e3f4a5b6c' }), 'Choose one of your runes. The spell is still held.');
  const book = a.ch.pack.items.find((it: any) => it.id === 'spellbook'); assert.equal(w.cast('Ilse', { op: 'release', rune: book.sid }), 'Choose one of your runes. The spell is still held.');
  /* without resources data (no pockets) nothing is marked */
  const z = world(false); const b = join(z.w, 'Brann', o.x, o.y); pop(z.w).clear(); holdNow(z.w, b, 'magery.45');
  assert.match(z.w.cast('Brann', { op: 'release', rune: runes(b)[0].sid })!, /cannot be marked/);
});

test('Rune Recall: the caster lands on the mark and keeps the rune; a blank rune, overweight, a hold or a blocked mark refuse', () => {
  const { w, out } = world(); const o = openPatch(3); const far = openPatch(3, { x: o.x + 200 < 2200 ? o.x + 200 : 700, y: o.y + 100 < 1300 ? o.y + 100 : 400 });
  const a = join(w, 'Ilse', far.x, far.y); pop(w).clear();
  const [r1, r2] = runes(a);
  holdNow(w, a, 'magery.45'); assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid, name: 'Home' }), null);
  moveTo(w, a, o.x, o.y); a.armed = 3; a.inputs.push({ s: 1 } as any);
  holdNow(w, a, 'magery.32'); assert.equal(w.cast('Ilse', { op: 'release', rune: r2.sid }), 'That rune is blank. Mark it first. The spell is still held.');
  out.length = 0; assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), null);
  assert.equal(a.s.x, far.x); assert.equal(a.s.y, far.y); assert.equal(a.armed, 0, 'the weapon is lowered'); assert.equal(a.inputs.length, 0, 'queued steps dropped');
  assert.ok(runes(a).includes(r1), 'the rune stays in the pack');
  const ev = spellEv(out, 'magery.32'); assert.deepEqual(ev.map(e => e.end).sort(), [0, 1], 'seen at both ends');
  assert.deepEqual(ev[0].to, [Math.round(far.x * 100) / 100, Math.round(far.y * 100) / 100]);
  assert.equal(w.stats.travels, 1);
  /* overweight */
  moveTo(w, a, o.x, o.y); holdNow(w, a, 'magery.32');
  const ingot = SF.newItem('ironbar', 2000); a.ch.pack.items.push(ingot); assert.ok(SF.EQ.encumbrance(a.ch).ratio > 1);
  assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), 'You are carrying too much to travel. The spell is still held.');
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(ingot), 1);
  /* held by a Paralyzing Blow */
  a.rootUntil = w.now + 5; assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), 'You are rooted in place. The spell is still held.'); a.rootUntil = 0;
  /* a mark that is no longer ground to stand on (here a stored point off the map) */
  r1.mark = { x: -5, y: -5, name: 'nowhere' }; assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), 'The destination is blocked. The spell is still held.');
  assert.ok(a.mg.held && a.s.x === o.x, 'still held, still here');
});

test('Blink Step: up to 9 m to open ground in sight; out of range, blocked, occupied or out of sight refuse and keep the spell', () => {
  const { w, out } = world(); const o = openPatch(9); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  holdNow(w, a, 'magery.22');
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), 'Blink Step needs a point on the ground. The spell is still held.');
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 12, y: o.y }), 'Out of range (9 m). The spell is still held.');
  const b = join(w, 'Brann', o.x + 4, o.y);
  assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 4.2, y: o.y }), 'Blink Step needs open, legal ground. The spell is still held.', 'someone stands there');
  w.remove('Brann');
  out.length = 0; assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 6, y: o.y + 2 }), null);
  assert.equal(a.s.x, o.x + 6); assert.equal(a.s.y, o.y + 2); assert.equal(a.mg.held, null);
  assert.equal(spellEv(out, 'magery.22').length, 2);
  /* blocked ground and a point out of sight: searched around the town of Abeerdoom's buildings, where both are near */
  const p0 = pop(w); let blocked: { a: any; b: any } | null = null, unseen: { a: any; b: any } | null = null;
  const occupiedNear = (x: number, y: number) => { let n = false; (w as any).near('realm', x, y, TRAVEL.OCCUPIED, () => { n = true; }); return n; };
  for (let y = 1000; y < 1300 && !(blocked && unseen); y += 5) for (let x = 200; x < 700 && !(blocked && unseen); x += 5) {
    if (!stand(x, y) || occupiedNear(x, y)) continue;
    for (let k = 0; k < 16; k++) {
      const bx = x + Math.cos(k / 16 * 6.283) * 4, by = y + Math.sin(k / 16 * 6.283) * 4;
      if (!blocked && !COL.canStand(T.world, bx, by) && p0.los(x, y, bx, by)) blocked = { a: { x, y }, b: { x: bx, y: by } };
      if (!unseen && stand(bx, by) && !p0.los(x, y, bx, by) && !occupiedNear(bx, by)) unseen = { a: { x, y }, b: { x: bx, y: by } };
    }
  }
  assert.ok(blocked && unseen, 'a blocked point and an unseen point near the buildings');
  moveTo(w, a, blocked!.a.x, blocked!.a.y); holdNow(w, a, 'magery.22');
  assert.equal(w.cast('Ilse', { op: 'release', x: blocked!.b.x, y: blocked!.b.y }), 'Blink Step needs open, legal ground. The spell is still held.');
  moveTo(w, a, unseen!.a.x, unseen!.a.y);
  assert.equal(w.cast('Ilse', { op: 'release', x: unseen!.b.x, y: unseen!.b.y }), 'No line of sight. The spell is still held.');
  assert.ok(a.mg.held, 'still held after the refusals');
});

test('the realtime protocol carries gate { id } and refuses anything else', () => {
  const env = (p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'gate', p });
  assert.equal(P.parseClient(env({ id: 3 })).ok, true);
  for (const p of [{}, { id: 0 }, { id: -1 }, { id: 'a' }, { id: 1.5 }, { id: 2, x: 1 }]) assert.equal(P.parseClient(env(p)).ok, false, JSON.stringify(p));
});

test('Rune Gate: a pair of mouths for the realm; anyone in a mouth steps through to beside the far one, both ways, until it closes', () => {
  const { w, out } = world(); const o = openPatch(3); const far = openPatch(3, { x: o.x + 200 < 2200 ? o.x + 200 : 700, y: o.y + 100 < 1300 ? o.y + 100 : 400 });
  const a = join(w, 'Ilse', far.x, far.y); pop(w).clear();
  const [r1, r2] = runes(a);
  holdNow(w, a, 'magery.45'); assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid, name: 'Home' }), null);
  moveTo(w, a, o.x, o.y);
  holdNow(w, a, 'magery.52'); assert.equal(w.cast('Ilse', { op: 'release', rune: r2.sid }), 'That rune is blank. Mark it first. The spell is still held.');
  const b = join(w, 'Brann', o.x + 20, o.y);   // another character in the realm, out of view
  out.length = 0; assert.equal(w.cast('Ilse', { op: 'release', rune: r1.sid }), null);
  assert.equal(a.mg.held, null, 'released'); assert.equal(a.s.x, o.x, 'the caster stays');
  const opened = out.filter(m => m[1] === 'combat' && m[2].k === 'gate');
  assert.deepEqual(opened.map(m => m[0].characterId).sort(), ['Brann', 'Ilse'], 'everyone in the realm hears the gate open');
  const ev = opened[0][2]; assert.equal(ev.by, a.nid); assert.equal(ev.ttl, MG.GATE_LIFE);
  assert.deepEqual(ev.b, [Math.round(far.x * 100) / 100, Math.round(far.y * 100) / 100]);
  assert.deepEqual(w.gatesOpen('realm'), [{ id: ev.id, a: ev.a, b: ev.b, ttl: ev.ttl }], 'the welcome and a resync carry it');
  assert.equal(w.stats.gatesOpened, 1);
  /* not standing in a mouth, or no such gate */
  assert.equal(w.gate('Brann', ev.id), 'The gate is no longer there.');
  assert.equal(w.gate('Ilse', ev.id + 7), 'The gate is no longer there.');
  /* Brann walks into the near mouth and steps through; he lands beside the far mouth, on free legal ground */
  moveTo(w, b, o.x + .3, o.y); out.length = 0; b.armed = 2;
  assert.equal(w.gate('Brann', ev.id), null);
  const dB = Math.hypot(b.s.x - far.x, b.s.y - far.y); assert.ok(dB >= .6 && dB <= GATE.LAND_RINGS[GATE.LAND_RINGS.length - 1] + .01, 'beside the far mouth: ' + dB);
  assert.ok(COL.canStand(T.world, b.s.x, b.s.y)); assert.equal(b.armed, 0);
  const steps2 = spellEv(out.filter(m => m[0] === b), 'magery.52'); assert.deepEqual(steps2.map(e => e.end).sort(), [0, 1], 'the traveller sees both ends'); assert.ok(spellEv(out.filter(m => m[0] === a), 'magery.52').some(e => e.end === 0), 'the caster at the near mouth sees him go'); assert.equal(steps2[0].gate, ev.id);
  /* the caster follows and does not land on Brann */
  assert.equal(w.gate('Ilse', ev.id), null); assert.ok(Math.hypot(a.s.x - b.s.x, a.s.y - b.s.y) >= TRAVEL.OCCUPIED, 'not on top of Brann');
  /* back the other way, from the far mouth */
  moveTo(w, a, far.x + .2, far.y); assert.equal(w.gate('Ilse', ev.id), null); assert.ok(Math.hypot(a.s.x - o.x, a.s.y - o.y) <= 2.3, 'back at the near mouth');
  /* a ghost or an overweight traveller is refused and stays */
  moveTo(w, b, far.x, far.y); b.ghost = true; assert.equal(w.gate('Brann', ev.id), 'Ghosts cannot travel this way.'); b.ghost = false;
  const ingot = SF.newItem('ironbar', 2000); b.ch.pack.items.push(ingot); assert.equal(w.gate('Brann', ev.id), 'You are carrying too much to travel.'); b.ch.pack.items.splice(b.ch.pack.items.indexOf(ingot), 1);
  assert.equal(b.s.x, far.x);
  /* it closes after GATE_LIFE */
  steps(w, Math.ceil(MG.GATE_LIFE / MV.STEP) + 1);
  assert.equal(w.gate('Brann', ev.id), 'The gate is no longer there.'); assert.deepEqual(w.gatesOpen('realm'), []);
  assert.equal(w.stats.gateSteps, 3);
});
