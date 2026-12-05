/* MP-05-02c — venom on blades online (server/src/world/venom.ts, World.beginCoat / coatStep / venomHit): Poisoning applies a
   poison potion to the weapon in hand or to food in 2 s, and a loaded blade poisons the creature it wounds, as game.js
   poisonApply / TASKS.poison / applyBlow do offline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { COAT, bladeVenom } from '../../../server/src/world/venom';
import { Ledger } from '../../../server/src/world/ledger';
import { publicItem } from '../../../server/src/world/items';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function poisoner(poisoning = 1000, weapon = 'dagger') {
  const v = R.validateCreation({ name: 'Vesk', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['fencing', 50], ['tactics', 30], ['poisoning', 20]], town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.equip.weapon = SF.newItem(weapon, 1, { cond: 100, maxc: 100 }); ch.skills.poisoning.v = poisoning; ch.skills[SF.WEAPONS[weapon].skill].v = 1000; ch.skills.tactics.v = 1000;
  return ch;
}
function world(ledger = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const L = ledger ? new Ledger() : null; if (L) w.ledger = L;
  const out: [Actor, string, any][] = []; const saved: string[] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  return { w, out, saved, L };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (stand(x, y) && stand(x + 1, y) && stand(x - 1, y)) return { x, y }; throw new Error('no spot'); }
function join(w: World, name: string, x: number, y: number, ch = poisoner()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  w.inventoryChanged(a, false); return a;
}
const give = (w: World, a: Actor, id: string, q: number, extra: any = null) => { const it = SF.newItem(id, q, extra); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const coats = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'coat').map(m => m[2]);
const steps = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const landed = (w: any, dmg: number) => ({ hit: true, chance: 1, dmg, ward: 0, learned: [], worn: false, broke: [], proc: null, pv: dmg, w });

test('protocol: poison is an item op with the potion and, for food, into; nothing else rides on it', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'item', p }));
  const id = '11111111-1111-4111-8111-111111111111', id2 = '22222222-2222-4222-8222-222222222222';
  assert.ok(ok({ op: 'poison', item: id }).ok); assert.ok(ok({ op: 'poison', item: id, into: id2 }).ok);
  for (const p of [{ op: 'poison' }, { op: 'poison', item: 'venom' }, { op: 'poison', item: id, into: 'weapon' }, { op: 'poison', item: id, qty: 2 }, { op: 'poison', item: id, on: 3 }, { op: 'poison', item: id, charges: 99 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('coating the weapon in hand: 2 s standing still, the potion spent and a vial back, charges by tier (+2 on a dagger), journaled', () => {
  const { w, out, saved, L } = world(true); const o = spot(); const a = join(w, 'Vesk', o.x, o.y);
  const pot = give(w, a, 'venom', 2); const vials = SF.count(a.ch.pack, 'vial'), pots = SF.count(a.ch.pack, 'venom');
  assert.equal(w.item('Vesk', { op: 'poison', item: pot.sid }), null);
  assert.equal(coats(out, a)[0].ph, 'begin'); assert.equal(coats(out, a)[0].dur, COAT.time);
  assert.equal(SF.count(a.ch.pack, 'venom'), pots, 'nothing is spent at the start');
  saved.length = 0; steps(w, COAT.time - .2); assert.ok(!coats(out, a).some(c => c.ph === 'done'), 'not before 2 s');
  steps(w, .3);
  const done = coats(out, a).find(c => c.ph === 'done')!; assert.ok(done, 'finished');
  assert.equal(done.success, true); assert.equal(done.target, 'weapon');
  const charges = SF.SK.poisonCharges(2) + 2; assert.equal(done.charges, charges, '16 for a regular poison, two more on a dagger');
  assert.deepEqual(a.ch.equip.weapon.venom, { tier: 2, charges });
  assert.equal(SF.count(a.ch.pack, 'venom'), pots - 1); assert.equal(SF.count(a.ch.pack, 'vial'), vials + 1);
  assert.deepEqual(saved, ['Vesk'], 'saved at once');
  const row = L!.takeCharacter('Vesk').find((r: any) => r.op === 'poisoning')!; assert.ok(row, 'journaled');
  assert.deepEqual(row.items.map((i: any) => [i.def, i.qty, i.from ? 'from' : 'to']), [['venom', 1, 'from'], ['vial', 1, 'to']]);
  assert.equal(a.coat, null);
});

test('refusals: no blade in hand, not a poison, food already poisoned; moving or a blow ends the work and nothing is spent', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Mott', o.x, o.y, poisoner(1000, 'mace'));
  const pot = give(w, a, 'poison_lesser', 3), meat = give(w, a, 'cookedmeat', 1, { poison: 1 }), band = a.ch.pack.items.find((i: any) => i.id === 'bandage');
  assert.equal(w.item('Mott', { op: 'poison', item: pot.sid }), 'Only a bladed or piercing weapon in hand can carry poison.');
  assert.equal(w.item('Mott', { op: 'poison', item: band.sid }), 'That is not a poison.');
  assert.equal(w.item('Mott', { op: 'poison', item: pot.sid, into: meat.sid }), 'That food is already poisoned.');
  assert.equal(w.item('Mott', { op: 'poison', item: pot.sid, into: band.sid }), 'Poison goes on a blade, a point or food.');
  a.ch.equip.weapon = SF.newItem('dagger', 1, { cond: 100, maxc: 100 });
  assert.equal(w.item('Mott', { op: 'poison', item: pot.sid }), null);
  a.s.x += 1; w.step();
  assert.equal(coats(out, a).at(-1).msg, 'Applying poison interrupted by movement.'); assert.equal(SF.count(a.ch.pack, 'poison_lesser'), 3);
  assert.equal(w.item('Mott', { op: 'poison', item: pot.sid }), null); w.step();
  (w as any).damagePlayer(a, 2, 'test'); assert.equal(coats(out, a).at(-1).msg, 'Applying poison interrupted.');
  steps(w, 3); assert.ok(!coats(out, a).some(c => c.ph === 'done')); assert.equal(SF.count(a.ch.pack, 'poison_lesser'), 3); assert.equal(a.ch.equip.weapon.venom, undefined);
});

test('a failed dose still uses the potion and teaches; a weapon put away before the end wastes the dose', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Low', o.x, o.y, poisoner(0));
  const pot = give(w, a, 'poison_deadly', 2);   // deadly: 80-120, never at 0
  assert.equal(w.item('Low', { op: 'poison', item: pot.sid }), null); steps(w, COAT.time + .1);
  const d1 = coats(out, a).find(c => c.ph === 'done')!; assert.equal(d1.success, false); assert.equal(d1.msg, 'You fail to apply a sufficient dose of poison.');
  assert.equal(SF.count(a.ch.pack, 'poison_deadly'), 1); assert.equal(a.ch.equip.weapon.venom, undefined);
  const b = join(w, 'Swap', o.x, o.y + 1); const p2 = give(w, b, 'poison_lesser', 1);
  assert.equal(w.item('Swap', { op: 'poison', item: p2.sid }), null);
  b.ch.equip.weapon = SF.newItem('dagger', 1, { cond: 100, maxc: 100 });   // another dagger now
  steps(w, COAT.time + .1);
  const d2 = coats(out, b).find(c => c.ph === 'done')!; assert.equal(d2.success, false); assert.match(d2.msg, /no longer in hand; the dose is wasted/);
  assert.equal(SF.count(b.ch.pack, 'poison_lesser'), 0); assert.equal(b.ch.equip.weapon.venom, undefined);
});

test('poisoning food: one of a stack splits off poisoned and never stacks back; eaten, it poisons', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Cook', o.x, o.y);
  const pot = give(w, a, 'poison_greater', 1), meat = give(w, a, 'cookedmeat', 3);
  assert.equal(w.item('Cook', { op: 'poison', item: pot.sid, into: meat.sid }), null); steps(w, COAT.time + .1);
  const d = coats(out, a).find(c => c.ph === 'done')!; assert.equal(d.success, true); assert.equal(d.target, 'food');
  const bad = a.ch.pack.items.find((i: any) => i.id === 'cookedmeat' && i.poison); assert.ok(bad, 'a poisoned piece');
  assert.equal(meat.qty, 2); assert.equal(meat.poison, undefined); assert.equal(bad.qty, 1); assert.equal(bad.poison, 3); assert.ok(typeof bad.sid === 'string' && bad.sid !== meat.sid, 'a new item id');
  assert.equal(w.item('Cook', { op: 'mergeall' }) === null && bad.qty > 1, false, 'never stacks back');
  assert.equal(w.item('Cook', { op: 'use', item: bad.sid }), null);
  assert.ok(out.some(m => m[0] === a && m[2].k === 'use' && m[2].ph === 'poisoned' && m[2].tier === 3), 'eaten, it poisons');
});

test('a loaded blade: a wound spends one charge and poisons the creature (ticking on the population clock); a blow absorbed to 0 spends none; the last charge clears it', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Blade', o.x, o.y); pop(w).clear();
  const p = pop(w), c = p.spawnAt(keyOf('troll'), o.x + 1, o.y)!, wp = a.ch.equip.weapon, wd = SF.weaponOf(wp);
  wp.venom = { tier: 2, charges: 2 };
  (w as any).resolveSwing(a, p, c, landed(wd, 0), 'Dagger');
  assert.equal(wp.venom.charges, 2, 'nothing through the wound: no charge'); assert.equal(c.poison, undefined);
  (w as any).resolveSwing(a, p, c, landed(wd, 3), 'Dagger');
  assert.equal(wp.venom.charges, 1); assert.equal(c.poison!.tier, 2); assert.equal(c.poison!.src, a.nid);
  assert.ok(out.some(m => m[2].k === 'venom' && m[2].a === a.nid && m[2].t === c.nid && m[2].tier === 2), 'told to those in view');
  const hp = c.hp; out.length = 0; steps(w, SF.POISON_GAP + .1);
  assert.ok(out.some(m => m[2].k === 'wound' && m[2].why === 'poison' && m[2].t === c.nid && m[2].a === a.nid), 'a poison tick, credited');
  assert.ok(c.hp < hp);
  (w as any).resolveSwing(a, p, c, landed(wd, 3), 'Dagger');
  assert.equal(wp.venom, undefined, 'spent'); assert.ok(coats(out, a).some(e => e.ph === 'spent'));
  // a weaker poison never replaces a stronger one; a bow carries none
  assert.deepEqual(bladeVenom(SF, { venom: { tier: 1, charges: 3 } }, SF.WEAPONS.shortbow || SF.WEAPONS.bow, 5), { tier: 0, spent: false });
});

test('charges are the weapon’s: saved with it (its props) and a different weapon in hand does not spend them', () => {
  const { w } = world(); const o = spot(); const a = join(w, 'Keep', o.x, o.y); pop(w).clear();
  const p = pop(w), c = p.spawnAt(keyOf('troll'), o.x + 1, o.y)!, dagger = a.ch.equip.weapon; dagger.venom = { tier: 1, charges: 5 };
  const props = publicItem(dagger).props; assert.deepEqual(props.venom, { tier: 1, charges: 5 });
  a.ch.equip.weapon = SF.newItem('kryss', 1, { cond: 100, maxc: 100 }); a.ch.pack.items.push(dagger);
  (w as any).resolveSwing(a, p, c, landed(SF.weaponOf(a.ch.equip.weapon), 4), 'Kryss');
  assert.equal(dagger.venom.charges, 5); assert.equal(c.poison, undefined);
});
