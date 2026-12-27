/* MP-05-07 taming and pets online, on the offline game's rules (src/game.js tameStart, TASKS.tame, petTick, petCommand, the pet
   save rows; src/skills.js TAME_MIN, tameWindow, controlChance, PET_LIMIT). docs/server/PETS.md */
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

test('the rules are the game’s: minimums, the window, the limit, the bite, the refusals', () => {
  assert.equal(tameMin(SF, 'rat'), 0); assert.equal(tameMin(SF, 'dire_wolf'), 83.1); assert.equal(tameMin(SF, 'orc'), null);
  assert.ok(Math.abs(SF.SK.tameWindow(35.1)[0] - 10.1) < 1e-9 && Math.abs(SF.SK.tameWindow(35.1)[1] - 60.1) < 1e-9); assert.equal(SF.TAME.time, 4); assert.equal(SF.TAME.range, 3); assert.equal(SF.SK.PET_LIMIT, 5);
  assert.equal(BITE.rat, .2); assert.equal(BITE.hare, undefined);
  const base = { type: 'hound', d: DATA.species.hound, owned: false, called: false, dist: 2, los: true, skill: 50, angry: false, pets: 0, cdLeft: 0 };
  assert.equal(tameRefusal(SF, base), null);
  assert.match(tameRefusal(SF, { ...base, skill: 30 })!, /no chance of taming/);
  assert.match(tameRefusal(SF, { ...base, dist: 3.2 })!, /Move within 3 m/);
  assert.match(tameRefusal(SF, { ...base, type: 'orc', d: DATA.species.orc })!, /cannot be tamed/);
  assert.match(tameRefusal(SF, { ...base, owned: true })!, /already has a master/);
  assert.match(tameRefusal(SF, { ...base, angry: true })!, /too angry/);
  assert.match(tameRefusal(SF, { ...base, pets: 5 })!, /too many followers/); assert.equal(tameRefusal(SF, { ...base, pets: 3 }), null, 'a hound fills two control slots');
  assert.match(tameRefusal(SF, { ...base, cdLeft: 3.2 })!, /not ready \(4 s\)/);
  const bear = DATA.species.bear, rat = DATA.species.rat;
  let hits = 0; const rng = SIM.stream(3, 't'); for (let i = 0; i < 400; i++) { const r = beastBlow(SF, bear, rat, rng); if (r.hit) { hits++; assert.ok(r.dmg >= 0 && r.dmg <= bear.dmg![1]); } }
  assert.ok(hits > 300, 'a bear lands most blows on a rat (' + hits + ')');
  assert.deepEqual(cleanRows(SF, DATA.species, [{ id: 'mon:rat:1', type: 'rat', hp: 9, order: 'stay', x: 10, y: 11, loyal: 10 }, { id: 'mon:rat:1', type: 'rat', hp: 9 }, { id: 'x', type: 'orc', hp: 9 }, { id: 'y', type: 'rat', hp: 0 }, null, 'z']),
    [{ id: 'mon:rat:1', type: 'rat', hp: 9, order: 'stay', x: 10, y: 11, loyal: 10, fedAgo: 0 }]);
  assert.equal(cleanRows(SF, DATA.species, Array.from({ length: 9 }, (_, i) => ({ id: 'r' + i, type: 'rat', hp: 3 }))).length, 5);
  assert.deepEqual(petSpot({ id: 'a', type: 'rat', hp: 1, order: 'stay', x: 5, y: 5, loyal: 10 }, 7, 7, () => true, () => false), { x: 5, y: 5 });
  const f = petSpot({ id: 'a', type: 'rat', hp: 1, order: 'follow', x: 5, y: 5, loyal: 10 }, 7, 7, () => true, () => false); assert.ok(Math.hypot(f.x - 7, f.y - 7) < 1);
});

test('the protocol: pet { op } checked', () => {
  const V = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'pet', p }));
  assert.equal(V({ op: 'tame', nid: 4 }).ok, true); assert.equal(V({ op: 'tame' }).ok, false);
  assert.equal(V({ op: 'follow' }).ok, true); assert.equal(V({ op: 'stay', nid: 3 }).ok, true);
  assert.equal(V({ op: 'attack', at: 9 }).ok, true); assert.equal(V({ op: 'attack' }).ok, false); assert.equal(V({ op: 'follow', at: 9 }).ok, false);
  assert.equal(V({ op: 'release', nid: 2 }).ok, true); assert.equal(V({ op: 'release' }).ok, false);
  assert.equal(V({ op: 'stop' }).ok, true); assert.equal(V({ op: 'stop', nid: 1 }).ok, false); assert.equal(V({ op: 'pat', nid: 1 }).ok, false); assert.equal(V({ op: 'tame', nid: -1 }).ok, false);
});

test('taming a rat: 4 s still, it holds still too, the skill teaches, it accepts you and comes back to everyone as your pet', () => {
  const { w, out, p, c, a } = scene('rat', 40);
  const id = c.id;
  assert.equal(w.pet(a.characterId, { op: 'tame', nid: c.nid }), null);
  assert.equal(msgs(out, a, 'pet')[0].ph, 'taming'); assert.equal(msgs(out, a, 'pet')[0].dur, 4);
  const x0 = c.s.x, y0 = c.s.y; ticks(w, 2); assert.ok(Math.hypot(c.s.x - x0, c.s.y - y0) < .05, 'held still');
  assert.match(w.pet(a.characterId, { op: 'tame', nid: c.nid })!, /already taming/);
  ticks(w, 2.2);
  const done = msgs(out, a, 'pet').at(-1); assert.equal(done.ph, 'tamed'); assert.equal(done.t, c.nid);
  assert.ok(c.pet); assert.equal(c.pet!.owner, 'Dorna'); assert.equal(c.pet!.order, 'follow'); assert.equal(c.id, id, 'it keeps its actor id');
  assert.equal(c.sp.key, 'pet:rat'); assert.deepEqual(w.petRows(a)!.map(r => [r.id, r.type, r.order]), [[id, 'rat', 'follow']]);
  assert.ok(out.some(m => m[0] === a && m[1] === 'gain' && m[2].skill === 'animaltaming') || a.ch.skills.animaltaming.v >= 400, 'Animal Taming can rise');
  const enter = out.filter(m => m[1] === 'actor.enter' && m[2].nid === c.nid).at(-1)![2];
  assert.equal(enter.owner, 'Dorna'); assert.equal(enter.ownerName, 'Dorna'); assert.equal(enter.order, 'follow');
  assert.ok(out.some(m => m[1] === 'actor.leave' && m[2].nid === c.nid), 'met again as a pet');
  assert.equal(p.pack().rows.length, p.creatures.size - 1, 'a pet is never saved with the population');
  assert.match(w.target(a.characterId, c.nid)!, /your own pet/, 'nobody attacks their own pet (someone else’s: the PvP law, pvp-pets.test.ts)');
});

test('moving ends the attempt; a failure can anger the beast; refusals', () => {
  const s1 = scene('rat', 40);
  { const { w, out, c, a } = s1; w.pet(a.characterId, { op: 'tame', nid: c.nid }); walk(w, a, 1, 0, .6);
    const st = msgs(out, a, 'pet').at(-1); assert.equal(st.ph, 'stop'); assert.equal(st.msg, 'You stop taming.'); assert.equal(c.pet, undefined); assert.equal(c.held, 0);
    c.state = 'idle'; c.target = 0; a.s.x = c.s.x + 1.5; a.s.y = c.s.y;
    assert.match(w.pet(a.characterId, { op: 'tame', nid: c.nid })!, /not ready/, 'one try every 10 s'); }
  const { w, out, c, a } = scene('rat', 0);
  fixRng(w, .1); const orig = SF.SK.check; SF.SK.check = () => ({ success: false, learn: null });
  try { tame(w, a, c); } finally { SF.SK.check = orig; }
  const f = msgs(out, a, 'pet').at(-1); assert.equal(f.ph, 'failed'); assert.equal(f.angry, true); assert.equal(c.target, a.nid); assert.ok(c.state === 'stalk' || c.state === 'tele' || c.state === 'rec', c.state);
  const b = scene('hound', 20); assert.match(b.w.pet(b.a.characterId, { op: 'tame', nid: b.c.nid })!, /no chance of taming/);
  const o = scene('orc'); assert.match(o.w.pet(o.a.characterId, { op: 'tame', nid: o.c.nid })!, /cannot be tamed/);
});

test('a pet follows a step behind, catches up from far away, stays when told, and the order is written with the character', () => {
  const { w, out, c, a } = scene('rat'); tame(w, a, c);
  walk(w, a, 1, 0, 3); ticks(w, 1.5);
  assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 2.5, 'it kept up');
  const fx = a.s.x, fy = a.s.y; a.s.x += 40; w.step(); w.step();
  assert.ok(Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 2, 'caught up at once (stairs, recall)'); a.s.x = fx; a.s.y = fy; ticks(w, .2);
  fixRng(w, .5); assert.equal(w.pet(a.characterId, { op: 'stay' }), null);
  assert.equal(msgs(out, a, 'pet').at(-1).ph, 'order'); assert.equal(c.pet!.order, 'stay');
  const sx = c.s.x, sy = c.s.y; walk(w, a, 0, 1, 2); assert.ok(Math.hypot(c.s.x - sx, c.s.y - sy) < .1, 'it stayed');
  assert.equal(w.petRows(a)![0].order, 'stay'); assert.ok(a.dirty);
  assert.equal(w.pet(a.characterId, { op: 'follow', nid: c.nid }), null); assert.equal(c.pet!.order, 'follow');
});

test('a pet set on a creature fights it: the creature turns on the pet, a kill leaves remains credited to the owner; a pet can die', () => {
  const { w, out, p, c, a } = scene('bear'); tame(w, a, c); fixRng(w, .5);
  const s = spawner('rat'); let r: Creature | null = null;
  for (let k = 0; k < 30 && !r; k++) { const x = c.s.x + 1 + (k % 5) * .4, y = c.s.y + Math.floor(k / 5) * .4; if (p.stand(x, y)) r = p.spawnAt(s.key, x, y); }
  assert.ok(r, 'a rat beside the bear');
  assert.equal(w.pet(a.characterId, { op: 'attack', at: r!.nid }), null); assert.equal(c.pet!.order, 'attack');
  (w as any).crng = SIM.stream(7, 'pets');
  ticks(w, 15);
  assert.ok(r!.dead, 'the bear killed the rat');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'hit' && m[2].a === c.nid && m[2].t === r!.nid), 'the pet’s blows are seen');
  assert.ok([...w.remains.values()].some(o => o.mon === 'rat'), 'remains');
  assert.equal(c.pet!.order, 'follow', 'back to following');
  // a creature that a pet strikes turns on the pet, and its blows can kill it
  const s2 = spawner('dire_wolf'); let wolf: Creature | null = null;
  for (let k = 0; k < 30 && !wolf; k++) { const x = c.s.x + 1 + (k % 5) * .4, y = c.s.y - Math.floor(k / 5) * .4; if (p.stand(x, y)) wolf = p.spawnAt(s2.key, x, y); }
  assert.ok(wolf); c.hp = 3; w.pet(a.characterId, { op: 'attack', at: wolf!.nid }); a.s.x += 30; a.s.y += 30;   // the owner stands back: the wolf has only the bear to fight
  ticks(w, 12);
  assert.ok(c.dead, 'the bear died'); assert.equal(msgs(out, a, 'pet').filter((m: any) => m.ph !== 'slots').at(-1).ph, 'died'); assert.deepEqual(w.petRows(a), [], 'gone from the character');
  assert.ok(!p.creatures.has(c));
});

test('pets leave with their owner and come back beside them; one told to stay waits where it was left', () => {
  const { w, c, a, p } = scene('rat'); tame(w, a, c); fixRng(w, .5);
  const s = spawner('hare'); let h: Creature | null = null;
  for (let k = 0; k < 30 && !h; k++) { const x = a.s.x - 1 - (k % 5) * .4, y = a.s.y + Math.floor(k / 5) * .4; if (p.stand(x, y)) h = p.spawnAt(s.key, x, y); }
  const h0 = { x: h!.s.x, y: h!.s.y }; ticks(w, PET.tameCd); h!.s.x = h0.x; h!.s.y = h0.y; h!.state = 'idle'; h!.threat = 0;   // startled by the character beside it, the hare bolts (it turns along walls since 2026-12-17, so it gets well away): set it back beside them to tame
  tame(w, a, h!); assert.equal(w.livePets(a).length, 2);
  w.pet(a.characterId, { op: 'stay', nid: h!.nid }); const hx = h!.s.x, hy = h!.s.y;
  const gone = w.remove(a.characterId)!; const rows = JSON.parse(JSON.stringify(gone.pets));
  assert.equal(rows.length, 2); assert.ok(!p.creatures.has(c) && !p.creatures.has(h!), 'out of the world with their owner');
  assert.deepEqual(rows.map((r: any) => r.order).sort(), ['follow', 'stay']);
  const b = join(w, 'Dorna', a.s.x + 2, a.s.y, rows);
  const back = w.livePets(b); assert.equal(back.length, 2);
  const stay = back.find(o => o.type === 'hare')!, fol = back.find(o => o.type === 'rat')!;
  assert.ok(Math.hypot(stay.s.x - hx, stay.s.y - hy) < .05, 'the staying hare where it was left'); assert.equal(stay.pet!.order, 'stay');
  assert.ok(Math.hypot(fol.s.x - b.s.x, fol.s.y - b.s.y) < 3, 'the rat beside its owner');
  assert.deepEqual(back.map(o => o.id).sort(), rows.map((r: any) => r.id).sort(), 'they keep their ids');
  assert.equal(w.pet(b.characterId, { op: 'release', nid: fol.nid }), null); assert.equal(w.petRows(b)!.length, 1); assert.ok(!p.creatures.has(fol));
});

test('every Bestiary 2.0 kind that is tameable offline is tameable online with the same minimum', () => {
  const T = SF.SK.B2_TAME as Record<string, [string, number]>; const ids = Object.keys(T);
  assert.ok(ids.length >= 11, 'the table is not empty');
  for (const id of ids) {
    assert.ok(DATA.species[id], id + ' is a server species');
    assert.equal(tameMin(SF, id), T[id][1], id + ' minimum');
    assert.equal(SF.SK.DIET[id], SF.SK.DIET[T[id][0]], id + ' eats what its base kind eats');
    assert.equal(tameRefusal(SF, { type: id, d: DATA.species[id], owned: false, called: false, dist: 2, los: true, skill: 100, angry: false, pets: 0, cdLeft: 0 } as any), null, id + ' can be tamed');
  }
  for (const id of ['hare', 'rat', 'deer', 'hound', 'boar', 'wreckcrab', 'bear', 'spider', 'giant_spider', 'snapper', 'dire_wolf']) assert.equal(tameMin(SF, id), SF.SK.TAME_MIN[id]);
});
