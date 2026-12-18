/* controls C14: pet orders Guard and Stop online (server/src/world/creatures.ts petAct / guardLook, world.ts petCommand / petGuardFoes) */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { PET, BITE, tameMin, tameRefusal, beastBlow, cleanRows, petSpot } from '../../../server/src/world/pets';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function tamer() {
  const v = R.validateCreation({ name: 'Dorna', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  return { w, out, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown) {
  const ch = tamer();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const msgs = (out: [Actor, string, any][], a: Actor, k: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === k).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
/* a creature of the kind at its post, held calm, and a tamer standing 1.5 m away */
function scene(type: string, skill = 100) {
  const { w, out, p } = world(); const s = spawner(type); assert.ok(s, 'a ' + type + ' spawner');
  let c: Creature | null = null, a: Actor | null = null;
  for (let k = 0; k < 40 && !a; k++) {
    const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !p.los(x, y, x + 1.5, y)) continue;
    c = p.spawnAt(s.key, x, y); a = join(w, 'Dorna', x + 1.5, y);
  }
  assert.ok(c && a, 'room for the scene');
  setSkill(a!, 'animaltaming', skill); setSkill(a!, 'animallore', skill);
  return { w, out, p, c: c!, a: a! };
}
const walk = (w: World, a: Actor, dx: number, dy: number, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: dx, y: dy, w: 1 }]); w.step(); } };
function tame(w: World, a: Actor, c: Creature) { assert.equal(w.pet(a.characterId, { op: 'tame', nid: c.nid }), null); ticks(w, SF.TAME.time + .2); }


/* controls C14 (Asmax 2026-12-18; docs/controls/PETS_WINDOW.md): the Pets window's new orders, Guard and Stop (op 'halt'), on the
   same shared meaning as the game (shared/petorders.js): guard follows the owner and goes for whoever attacks the owner, then keeps
   guarding; halt drops the target and stands passive until the next order. Both go through the control roll and survive a save. */
import PO = require('../../../shared/petorders');

test('C14 the shared meaning and the protocol: guard / halt for all or one pet, never with at', () => {
  assert.deepEqual(PO.ORDERS, ['follow', 'stay', 'attack', 'guard', 'halt']);
  assert.equal(PO.saved('attack'), 'follow'); assert.equal(PO.saved('guard'), 'guard'); assert.equal(PO.saved('halt'), 'halt'); assert.equal(PO.saved('bogus'), 'follow');
  assert.ok(PO.holds('halt') && PO.holds('stay') && !PO.holds('guard')); assert.ok(PO.fights('guard') && PO.fights('attack') && !PO.fights('halt'));
  const me = { x: 0, y: 0 }; assert.equal(PO.guardPick(me, [{ id: 2, x: 5, y: 0 }, { id: 1, x: 3, y: 0 }, { id: 3, x: 30, y: 0 }])!.id, 1); assert.equal(PO.guardPick(me, [{ id: 3, x: 30, y: 0 }]), null);
  assert.ok(PO.guardKeeps(me, { x: PO.GUARD.leash - .1, y: 0 }) && !PO.guardKeeps(me, { x: PO.GUARD.leash + .1, y: 0 }));
  const V = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'pet', p }));
  for (const op of ['guard', 'halt']) { assert.equal(V({ op }).ok, true, op); assert.equal(V({ op, nid: 3 }).ok, true, op + ' one'); assert.equal(V({ op, at: 9 }).ok, false, op + ' never takes at'); }
  assert.equal(V({ op: 'stop', nid: 3 }).ok, false, 'stop (end taming) still takes nothing');
  assert.equal(cleanRows(SF, DATA.species, [{ id: 'mon:rat:1', type: 'rat', hp: 9, order: 'guard' }, { id: 'mon:rat:2', type: 'rat', hp: 9, order: 'halt', x: 4, y: 5 }, { id: 'mon:rat:3', type: 'rat', hp: 9, order: 'attack' }]).map(r => r.order).join(), 'guard,halt,follow');
  assert.deepEqual(petSpot({ id: 'a', type: 'rat', hp: 1, order: 'halt', x: 5, y: 5, loyal: 10 }, 7, 7, () => true, () => false), { x: 5, y: 5 }, 'a stopped pet waits where it stood');
});

/* a rat beside the owner, hunting the owner */
function hunter(w: World, p: any, a: Actor, type = 'rat'): Creature {
  const s = spawner(type); let r: Creature | null = null;
  for (let k = 0; k < 40 && !r; k++) { const x = a.s.x + 2 + (k % 5) * .4, y = a.s.y - 1 + Math.floor(k / 5) * .4; if (p.stand(x, y) && p.los(a.s.x, a.s.y, x, y)) r = p.spawnAt(s.key, x, y); }
  assert.ok(r, 'a ' + type + ' beside the owner'); return r!;
}

test('C14 guard: the pet goes for a creature hunting its owner, kills it and keeps guarding; nothing hunting, it follows', () => {
  const { w, out, p, c, a } = scene('bear'); tame(w, a, c); fixRng(w, .5);
  assert.equal(w.pet(a.characterId, { op: 'guard' }), null); assert.equal(c.pet!.order, 'guard'); assert.equal(c.pet!.tgt, 0);
  assert.equal(msgs(out, a, 'pet').at(-1).order, 'guard');
  ticks(w, 1); assert.equal(c.pet!.tgt, 0, 'nothing attacks the owner: no target');
  const r = hunter(w, p, a); (w as any).crng = SIM.stream(7, 'guard');
  let seen = false; for (let i = 0; i < Math.round(2 / MV.STEP) && !seen; i++) { if (!r.dead) { r.target = a.nid; r.state = 'stalk'; } w.step(); seen = c.pet!.tgt === r.nid; }
  assert.ok(seen, 'it picked the rat hunting its owner');
  for (let i = 0; i < Math.round(15 / MV.STEP) && !r.dead; i++) { if (!r.dead && r.target !== a.nid && r.target !== c.nid) { r.target = a.nid; r.state = 'stalk'; } w.step(); }
  assert.ok(r.dead, 'the guard killed it'); w.step(); w.step();
  assert.equal(c.pet!.order, 'guard', 'still guarding'); assert.equal(c.pet!.tgt, 0);
  assert.equal(w.petRows(a)![0].order, 'guard', 'guard is written with the character');
});

test('C14 guard: a character who harmed the owner is fought back; an old harm or one far away is not', () => {
  const { w, c, a } = scene('bear'); tame(w, a, c); fixRng(w, .5);
  const b = join(w, 'Brigand', a.s.x + 3, a.s.y);
  assert.equal(w.pet(a.characterId, { op: 'guard' }), null);
  a.harm = new Map([['Brigand', (w as any).now - PO.GUARD.memory - 1]]); ticks(w, 1.2); assert.equal(c.pet!.tgt, 0, 'an old harm does not count');
  a.harm = new Map([['Brigand', (w as any).now]]); ticks(w, 1.2); assert.equal(c.pet!.tgt, b.nid, 'it goes for the one who just harmed its owner');
  b.s.x = a.s.x + PO.GUARD.leash + 4; w.step(); w.step(); assert.equal(c.pet!.tgt, 0, 'drawn too far from the owner: back to guarding'); assert.equal(c.pet!.order, 'guard');
});

test('C14 halt (Stop): drops the target at once, stands passive while the owner walks off and is hunted, until a new order', () => {
  const { w, out, p, c, a } = scene('bear'); tame(w, a, c); fixRng(w, .5);
  const r = hunter(w, p, a); r.hp = r.max = 9999;
  assert.equal(w.pet(a.characterId, { op: 'attack', at: r.nid }), null); ticks(w, .5); assert.equal(c.pet!.order, 'attack');
  assert.equal(w.pet(a.characterId, { op: 'halt', nid: c.nid }), null);
  assert.equal(c.pet!.order, 'halt'); assert.equal(c.pet!.tgt, 0); assert.equal(msgs(out, a, 'pet').at(-1).order, 'halt');
  const sx = c.s.x, sy = c.s.y; r.target = a.nid; r.state = 'stalk'; walk(w, a, 0, 1, 2);
  assert.ok(Math.hypot(c.s.x - sx, c.s.y - sy) < .1, 'it stood'); assert.equal(c.pet!.tgt, 0, 'and fought nothing'); assert.equal(c.act, 'staying');
  assert.equal(w.petRows(a)![0].order, 'halt', 'Stop is written with the character');
  assert.equal(w.pet(a.characterId, { op: 'follow' }), null); assert.equal(c.pet!.order, 'follow');
});

test('C14 every order keeps the control roll: a failed roll leaves the old order', () => {
  const { w, out, c, a } = scene('giant_spider'); tame(w, a, c); assert.ok(c.pet, 'tamed'); assert.ok((tameMin(SF, 'giant_spider') ?? 0) > 45, 'a giant spider needs the roll');
  setSkill(a, 'animaltaming', 0); setSkill(a, 'animallore', 0); fixRng(w, .999);
  for (const op of ['guard', 'halt']) { assert.equal(w.pet(a.characterId, { op }), null); assert.equal(c.pet!.order, 'follow', op + ' balked'); assert.equal(msgs(out, a, 'pet').at(-1).ph, 'balked'); }
});
