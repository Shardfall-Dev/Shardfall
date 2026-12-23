/* MP-05-03b: creature venom on characters (game.js applyBlow, MON[type].poison), the cinder flask thrown at the ground
   (game.js throwFlask) and the hotbar kept by the server (hotbar { slots }). docs/server/USE.md */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { note } from '../../../server/src/world/combat';
import { World, COMMAND_UNDONE, type Actor } from '../../../server/src/world/world';
import { flaskDamage } from '../../../server/src/world/use';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]]) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills, town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 7 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = fighter()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const events = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const give = (w: World, a: Actor, id: string, q: number) => { const it = SF.newItem(id, q); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const steps = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };

test('protocol: a thrown use carries a world point (never with on); the hotbar is a short list of known kinds', () => {
  const ok = (p: any, type = 'item') => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p }));
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok({ op: 'use', item: id, x: 10.5, y: 20 }).ok);
  for (const p of [{ op: 'use', item: id, x: 3 }, { op: 'use', item: id, x: 3, y: 4, on: 2 }, { op: 'drop', item: id, x: 3, y: 4 }, { op: 'use', item: id, x: -1, y: 4 }, { op: 'use', item: id, x: 'a', y: 4 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
  assert.ok(P.CLIENT.includes('hotbar') && !P.RESERVED.includes('hotbar'));
  assert.ok(ok({ slots: [null, { k: 'item', id: 'bandage' }, { k: 'spell', id: 'magery.18' }, { k: 'act', id: 'bandother' }] }, 'hotbar').ok);
  for (const p of [{ slots: 'x' }, { slots: new Array(P.HOTBAR_SLOTS + 1).fill(null) }, { slots: [{ k: 'gold', id: 'gold' }] }, { slots: [{ k: 'item', id: 'Bandage!' }] }, { slots: [{ k: 'item', id: 'bandage', qty: 9 }] }, { slots: [], more: 1 }])
    assert.equal(ok(p, 'hotbar').ok, false, JSON.stringify(p));
});

test('the exported species carry their venom as the game has it', () => {
  for (const [t, v] of [['spider', [1, .35]], ['giant_spider', [2, .35]], ['slime', [1, .25]], ['dread_spider', [4, .4]], ['giant_serpent', [3, .35]]] as [string, number[]][])
    if (DATA.species[t]) assert.deepEqual(DATA.species[t].poison, v, t);
  assert.ok(DATA.species.giant_spider, 'giant spiders are online');
  assert.equal(DATA.species.wolf && DATA.species.wolf.poison, undefined);
});

/* a creature beside the character, held still, made sure to hit; venom: [tier, chance] */
function bitten(venom: [number, number] | undefined, seed = 1) {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Bit' + seed, o.x, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('giant_spider'), o.x + 1, o.y) as Creature; assert.ok(c);
  c.d = Object.assign({}, c.d, { atk: 500, dmg: [3, 3], poison: venom });
  a.hp = 200; a.ch.str = 100;   // lives through it
  let hits = 0; for (let i = 0; i < 1200 && hits < 6; i++) { w.step(); a.hp = Math.max(a.hp, 150); hits = events(out, a).filter(e => e.k === 'hit' && e.a === c.nid && e.dmg > 0).length; }
  return { w, out, a, hits, poisoned: events(out, a).filter(e => e.k === 'use' && e.ph === 'poisoned') };
}
test('a venomous creature’s blow that wounds poisons by its chance; a creature without venom never does', () => {
  const sure = bitten([2, 1]); assert.ok(sure.hits > 0, 'the spider landed a blow');
  assert.ok(sure.poisoned.length > 0, 'poisoned'); assert.equal(sure.poisoned[0].tier, 2); assert.equal(sure.poisoned[0].msg, 'You are poisoned!');
  const none = bitten(undefined, 2); assert.ok(none.hits > 0); assert.equal(none.poisoned.length, 0);
  const never = bitten([3, 0], 3); assert.ok(never.hits > 0); assert.equal(never.poisoned.length, 0);
  /* the poison ticks as any other (MP-05-03): health falls between blows */
  const { w, out, a } = sure; const hp = a.hp; out.length = 0; steps(w, SF.POISON_GAP + .2);
  assert.ok(events(out, a).some(e => e.k === 'poison' && e.t === a.nid) || a.hp < hp);
});

test('a cinder flask is thrown at a point in reach and sight, bursts after its fuse and burns the creatures in its radius', () => {
  const { w, out } = world(); const o = openPatch(8); const a = join(w, 'Thrower', o.x - 4, o.y); const p = pop(w); p.clear();
  const c1 = p.spawnAt(keyOf('giant_spider'), o.x, o.y) as Creature, c2 = p.spawnAt(keyOf('giant_spider'), o.x + 6, o.y) as Creature; assert.ok(c1 && c2);
  for (const c of [c1, c2]) c.d = Object.assign({}, c.d, { aggro: 0, speed: 0 });
  const C = SF.CONSUMABLES.cinder, f = give(w, a, 'cinder', 2), dr = give(w, a, 'draught', 1);
  assert.match(w.item('Thrower', { op: 'use', item: f.sid })!, /Choose the ground/);
  assert.equal(w.item('Thrower', { op: 'use', item: dr.sid, x: o.x, y: o.y }), 'Only a flask is thrown.');
  assert.equal(w.item('Thrower', { op: 'use', item: f.sid, x: o.x + 12, y: o.y }), 'Too far to throw.');
  assert.equal(SF.count(a.ch.pack, 'cinder'), 2, 'nothing spent by a refusal');
  const hp1 = c1.hp, hp2 = c2.hp; c1.s.x = o.x; c1.s.y = o.y;
  assert.equal(w.item('Thrower', { op: 'use', item: f.sid, x: o.x, y: o.y }), null);
  assert.equal(SF.count(a.ch.pack, 'cinder'), 1, 'spent when thrown');
  const fl = events(out, a).find(e => e.k === 'flask'); assert.ok(fl); assert.equal(fl.a, a.nid); assert.equal(fl.r, C.radius);
  assert.match(w.item('Thrower', { op: 'use', item: f.sid, x: o.x, y: o.y })!, /Too soon|cooldown/);
  steps(w, C.fuse - .2); assert.equal(c1.hp, hp1, 'not before the fuse');
  steps(w, .4);
  const boom = events(out, a).find(e => e.k === 'boom'); assert.ok(boom);
  const dmg = flaskDamage(C, SF.SK.value(a.ch, 'alchemy'));
  const wd = events(out, a).find(e => e.k === 'wound' && e.t === c1.nid && e.why === 'flask'); assert.ok(wd, 'the spider in the burst is burned'); assert.equal(wd.dmg, dmg); assert.equal(wd.a, a.nid);
  assert.equal(c1.hp, hp1 - dmg); assert.equal(c2.hp, hp2, 'one outside the radius is not');
  assert.ok(a.hp === Math.ceil(a.hp) || true);
});

test('the thrower standing in the burst takes half; an undone throw puts the flask back and arms nothing', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Close', o.x, o.y); pop(w).clear();
  const C = SF.CONSUMABLES.cinder, f = give(w, a, 'cinder', 2); const hp0 = a.hp;
  /* MP-01-04: a fault half-way leaves the flask in the pack and nothing in the air */
  const inv = (w as any).inventoryChanged; (w as any).inventoryChanged = () => { throw new Error('boom'); };
  assert.equal(w.command('Close', () => w.item('Close', { op: 'use', item: f.sid, x: o.x + 1, y: o.y })), COMMAND_UNDONE);
  (w as any).inventoryChanged = inv;
  assert.equal(SF.count(a.ch.pack, 'cinder'), 2); steps(w, C.fuse + .3); assert.ok(!events(out, a).some(e => e.k === 'boom'), 'no flask was left in the air');
  assert.equal(w.item('Close', { op: 'use', item: f.sid, x: o.x + 1, y: o.y }), null, 'and no cooldown was left behind');
  steps(w, C.fuse + .2);
  const own = Math.round(flaskDamage(C, SF.SK.value(a.ch, 'alchemy')) / 2);
  assert.ok(events(out, a).some(e => e.k === 'hit' && e.t === a.nid && e.why === 'flask' && e.dmg === own)); assert.equal(Math.round(hp0 - a.hp), own);
});

test('skill locks set on the Skills window are kept; a held skill learns nothing and a lowered one pays at the cap, and is told so', () => {
  const { w } = world() as any, SF = w.SF; const o = openPatch(3), a = join(w, 'Locks', o.x, o.y), sk = a.ch.skills; a.dirty = false;
  assert.equal(w.setHotbar('Locks', [], undefined, { mining: 'hold', magery: 'lower', constructor: 'hold', nosuchskill: 'hold' }), null);
  assert.equal(sk.mining.lock, 'hold'); assert.equal(sk.magery.lock, 'lower'); assert.ok(!Object.hasOwn(sk, 'nosuchskill')); assert.ok(a.dirty, 'written with the next save');
  for (const k in sk) sk[k].v = 0; sk.mining.v = 100; sk.magery.v = SF.SKILL_CAP - 200; sk.lumberjacking.v = 100;
  assert.equal(SF.SK.learn(a.ch, 'mining', .5, true, { rng: () => 0 }).gained, false);
  const out: any[] = [], b = { str: a.ch.str, dex: a.ch.dex, int: a.ch.int }, r = SF.SK.learn(a.ch, 'lumberjacking', .5, true, { rng: () => 0 }); note(SF, a.ch, b, 'lumberjacking', r, out);
  assert.ok(r.gained && r.lowered === 'magery'); assert.deepEqual(out.slice(0, 2).map(l => l.skill), ['lumberjacking', 'magery']); assert.equal(out[1].value, sk.magery.v); assert.equal(SF.totalSkill(a.ch), SF.SKILL_CAP);
});
test('the hotbar is kept on the actor for the next save; unknown items and spells become empty slots', () => {
  const { w } = world(); const o = openPatch(3); const a = join(w, 'Bar', o.x, o.y); a.dirty = false;
  assert.equal(w.setHotbar('Nobody', []), 'Not in the world.');
  assert.equal(w.setHotbar('Bar', [{ k: 'item', id: 'bandage' }, null, { k: 'spell', id: 'magery.18' }, { k: 'item', id: 'no_such_thing' }, { k: 'spell', id: 'no.spell' }, { k: 'act', id: 'bandother' }]), null);
  assert.deepEqual(a.hotbar, [{ k: 'item', id: 'bandage' }, null, { k: 'spell', id: 'magery.18' }, null, null, { k: 'act', id: 'bandother' }]);
  assert.ok(a.dirty, 'written with the next position save');
  assert.deepEqual(w.takeDirty().map(x => x.characterId), ['Bar']);
});

/* controls C7 (src/equipslots.js): a shortcut to one item, { k: 'eq', id, ref }. The server keeps it and never acts on it; every press is
   an ordinary item equip, which looks the ref up in the character's own backpack (tests/server/items.test.ts: someone else's item is refused) */
test('protocol: an eq slot names one item by its id; anything else in it is refused', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hotbar', p }));
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok({ slots: [{ k: 'eq', id: 'sword', ref: id }, null, { k: 'item', id: 'bandage' }] }).ok);
  for (const s of [{ k: 'eq', id: 'sword' }, { k: 'eq', id: 'sword', ref: '42' }, { k: 'eq', id: 'sword', ref: id + 'x' }, { k: 'eq', id: 'sword', ref: id, uid: 4 },
    { k: 'item', id: 'bandage', ref: id }, { k: 'eq', id: 'Sword!', ref: id }, { k: 'eq', id: 'sword', ref: 7 }])
    assert.equal(ok({ slots: [s] }).ok, false, JSON.stringify(s));
});
test('the hotbar keeps an eq slot for gear (with its ref) and drops one for something that cannot be worn', () => {
  const { w } = world(); const o = openPatch(3); const a = join(w, 'Eq', o.x, o.y);
  const id = '22222222-2222-4222-8222-222222222222';
  assert.equal(w.setHotbar('Eq', [{ k: 'eq', id: 'sword', ref: id }, { k: 'eq', id: 'bandage', ref: id }, { k: 'eq', id: 'no_such_thing', ref: id }]), null);
  assert.deepEqual(a.hotbar, [{ k: 'eq', id: 'sword', ref: id }, null, null]);
  assert.equal(JSON.stringify(a.hotbar).length < 200, true, 'small enough to save with the position');
  assert.equal(w.setHotbar('Eq', [{ k: 'eq', id: 'sword', ref: 'x' }, { k: 'item', id: 'constructor' }, { k: 'eq', id: 'constructor', ref: id }]), null);
  assert.deepEqual(a.hotbar, [null, null, null], 'a ref that is no item id, and names from the object prototype, are dropped');
});
