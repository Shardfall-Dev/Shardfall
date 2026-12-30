/* MP-05-03: bandages, potions and food online (server/src/world/use.ts, World.useItem / useStep / finishBandage). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, COMMAND_UNDONE, type Actor } from '../../../server/src/world/world';
import { USE } from '../../../server/src/world/use';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function healer(skills: [string, number][] = [['healing', 50], ['anatomy', 30], ['swordsmanship', 20]]) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills, town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
/* no creatures: nothing interrupts a 15 s bandage unless the test does it */
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; const saved: string[] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  return { w, out, saved };
}
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y)) return { x, y }; throw new Error('no spot'); }
function join(w: World, name: string, x: number, y: number, ch = healer()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const give = (w: World, a: Actor, id: string, q: number, extra: any = null) => { const it = SF.newItem(id, q, extra); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const stack = (a: Actor, id: string) => a.ch.pack.items.find((i: any) => i.id === id);
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const uses = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'use').map(m => m[2]);
const steps = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };

test('protocol: use is an item op with the item and, for a bandage, another character; a use message stays reserved', () => {
  const ok = (p: any, type = 'item') => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p }));
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok({ op: 'use', item: id }).ok); assert.ok(ok({ op: 'use', item: id, on: 7 }).ok);
  for (const p of [{ op: 'use' }, { op: 'use', item: 'bandage' }, { op: 'use', item: id, on: 0 }, { op: 'use', item: id, on: 1.5 }, { op: 'equip', item: id, on: 3 }, { op: 'use', item: id, heal: 99 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
  const r = ok({ item: id }, 'use') as any; assert.equal(r.ok, false); assert.equal(r.code, 'not_authoritative');
});

test('a bandage on yourself: spent at the start, heals after 15 s, teaches Healing or Anatomy; refused when unhurt or busy', () => {
  const { w, out, saved } = world(); const o = spot(); const a = join(w, 'Hale', o.x, o.y);
  const band = stack(a, 'bandage'); assert.ok(band, 'a starter has bandages'); const n0 = count(a, 'bandage');
  assert.equal(w.item('Hale', { op: 'use', item: band.sid }), 'You are not hurt.');
  assert.equal(count(a, 'bandage'), n0);
  a.hp = 10; saved.length = 0;
  assert.equal(w.item('Hale', { op: 'use', item: band.sid }), null);
  assert.equal(count(a, 'bandage'), n0 - 1); assert.deepEqual(saved, ['Hale']);
  const begin = uses(out, a).find(u => u.ph === 'begin'); assert.equal(begin.dur, SF.FIRST_AID.time.heal[0]); assert.equal(begin.kind, 'heal');
  assert.equal(w.item('Hale', { op: 'use', item: band.sid }), 'You are already applying a bandage.');
  steps(w, 14.5); assert.ok(a.hp < 12, 'not before 15 s');
  const sk0 = a.ch.skills.healing.v + a.ch.skills.anatomy.v;
  steps(w, 1);
  const done = uses(out, a).find(u => u.ph === 'done'); assert.ok(done, 'finished');
  if (done.amt) { assert.ok(a.hp >= 10 + done.amt - 1); assert.ok(out.some(m => m[2].k === 'heal' && m[2].t === a.nid)); }
  assert.ok(a.ch.skills.healing.v + a.ch.skills.anatomy.v >= sk0);
  /* healing at 50 never fails 40 % of the time on its own: over many tries some heal */
  let healed = 0; for (let i = 0; i < 12; i++) { a.hp = 10; const b = stack(a, 'bandage') || give(w, a, 'bandage', 5); out.length = 0; assert.equal(w.item('Hale', { op: 'use', item: b.sid }), null); steps(w, 15.1); if (uses(out, a).find(u => u.ph === 'done')!.amt) healed++; }
  assert.ok(healed >= 4, 'healed ' + healed);
});

test('a bandage that fails says what it failed at: wounds, or poison; it never speaks of bleeding (QA-07, 2026-12-29)', () => {
  const { w, out } = world(), at = spot(w), a = join(w, 'Hale', at.x, at.y, healer()); (w as any).crng = () => .9999;
  const treat = () => { const b = stack(a, 'bandage') || give(w, a, 'bandage', 5); out.length = 0; assert.equal(w.item('Hale', { op: 'use', item: b.sid }), null); steps(w, 21); return uses(out, a).find(u => u.ph === 'done').msg; };
  a.ch.skills.healing.v = 0; a.ch.skills.anatomy.v = 0; a.hp = 10; assert.match(treat(), /^You fail to heal yourself/);
  a.ch.skills.healing.v = 600; a.ch.skills.anatomy.v = 600; (w as any).useOf('Hale').poison = { tier: 1, ticks: 50, next: 1e9 }; assert.match(treat(), /^You fail to cure the poison/);
});

test('a blow while bandaging is a slip; a healer who dies loses the bandage', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Slip', o.x, o.y);
  a.hp = 20; assert.equal(w.item('Slip', { op: 'use', item: stack(a, 'bandage').sid }), null);
  steps(w, 2); (w as any).damagePlayer(a, 3, 'test'); w.step();
  assert.ok(uses(out, a).some(u => u.ph === 'slip' && u.slips === 1));
  (w as any).damagePlayer(a, 99, 'test'); assert.ok(a.ghost); out.length = 0; steps(w, 15);
  assert.equal(uses(out, a).filter(u => u.ph === 'done').length, 0);
});

test('a bandage on another character: 5 s, within 2 m; a ghost is brought back only from 80 Healing / 80 Anatomy', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Medic', o.x, o.y); const b = join(w, 'Hurt', o.x + 1, o.y);
  b.hp = 15;
  assert.equal(w.item('Medic', { op: 'use', item: stack(a, 'bandage').sid, on: 999999 }), 'Bandages treat you or another character. Choose one first.');
  assert.equal(w.item('Medic', { op: 'use', item: stack(a, 'bandage').sid, on: b.nid }), null);
  assert.equal(uses(out, a).find(u => u.ph === 'begin').dur, SF.FIRST_AID.time.heal[1]);
  assert.ok(uses(out, b).some(u => u.ph === 'tended'));
  steps(w, 5.1);
  const done = uses(out, a).find(u => u.ph === 'done'); assert.ok(done);
  if (done.amt) assert.ok(Math.ceil(b.hp) >= 15 + done.amt && Math.ceil(b.hp) <= 16 + done.amt, String(b.hp));
  /* out of reach */
  b.s.x = o.x + 6; (w as any).place(b);
  assert.match(w.item('Medic', { op: 'use', item: stack(a, 'bandage').sid, on: b.nid })!, /Stand within/);
  /* a ghost: 50 / 50 cannot; the bandage is spent and nothing happens */
  b.s.x = o.x + 1; (w as any).place(b); (w as any).damagePlayer(b, 999, 'test'); assert.ok(b.ghost); out.length = 0;
  assert.equal(w.item('Medic', { op: 'use', item: stack(a, 'bandage').sid, on: b.nid }), null);
  assert.equal(uses(out, a).find(u => u.ph === 'begin').kind, 'res');
  steps(w, 10.1); assert.match(uses(out, a).find(u => u.ph === 'done').msg, /needs 80 Healing/); assert.ok(b.ghost);
  /* 100 / 100: 65 % a try; within a few tries the ghost stands again where it lies */
  a.ch.skills.healing.v = 1000; a.ch.skills.anatomy.v = 1000;
  for (let i = 0; i < 10 && b.ghost; i++) { assert.equal(w.item('Medic', { op: 'use', item: (stack(a, 'bandage') || give(w, a, 'bandage', 5)).sid, on: b.nid }), null); steps(w, 10.1); }
  assert.equal(b.ghost, false); assert.ok(Math.abs(Math.ceil(b.hp) - Math.ceil(SF.maxHp(b.ch) * .25)) <= 1, String(b.hp)); assert.equal(b.ctx.ghost, false);
  assert.ok(out.some(m => m[2].k === 'res' && m[2].t === b.nid && m[2].by === 'Medic'));
  /* yourself as a ghost: no */
  const last = stack(a, 'bandage') || give(w, a, 'bandage', 1); (w as any).damagePlayer(a, 999, 'test'); assert.equal(w.item('Medic', { op: 'use', item: last.sid }), 'Ghosts cannot handle items.');
});

test('potions: a draught heals, tonics restore stamina and mana, each family has its cooldown and there is a gap between any two', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Brew', o.x, o.y);
  const d = give(w, a, 'draught', 3), s = give(w, a, 'stamtonic', 1), m = give(w, a, 'manatonic', 1), c = give(w, a, 'cinder', 1);
  a.hp = 10; a.s.stam = 1; a.mana = 0;
  assert.equal(w.item('Brew', { op: 'use', item: d.sid }), null);
  assert.equal(Math.ceil(a.hp), 10 + SF.CONSUMABLES.draught.heal); assert.equal(count(a, 'draught'), 2);
  assert.ok(out.some(x => x[2].k === 'heal' && x[2].amt === SF.CONSUMABLES.draught.heal));
  assert.equal(w.item('Brew', { op: 'use', item: s.sid }), 'Too soon after your last consumable.');
  steps(w, SF.CONSUME_GAP + .1);
  assert.match(w.item('Brew', { op: 'use', item: d.sid })!, /on cooldown/);
  assert.equal(w.item('Brew', { op: 'use', item: s.sid }), null); assert.equal(a.s.stam, Math.min(a.ctx.stamMax, 1 + SF.CONSUMABLES.stamtonic.stam));
  steps(w, SF.CONSUME_GAP + .1);
  assert.equal(w.item('Brew', { op: 'use', item: m.sid }), null); assert.equal(a.mana, Math.min(SF.maxMana(a.ch), SF.CONSUMABLES.manatonic.mana));
  assert.match(w.item('Brew', { op: 'use', item: c.sid })!, /Choose the ground/);   // MP-05-03b: a flask needs a point
  steps(w, SF.CONSUMABLES.draught.cd); assert.equal(w.item('Brew', { op: 'use', item: d.sid }), null);
  /* a reconnect (a new actor for the same character) keeps the cooldown */
  w.remove('Brew'); const a2 = join(w, 'Brew', o.x, o.y, a.ch);
  steps(w, SF.CONSUME_GAP + .1); assert.match(w.item('Brew', { op: 'use', item: stack(a2, 'draught').sid })!, /on cooldown/);
});

test('food: one bite of the chosen stack, fed for 5 minutes (1 HP/s out of combat); poisoned food poisons, an antidote cures', () => {
  const { w, out } = world(); const o = spot(); const a = join(w, 'Cook', o.x, o.y);
  const meat = stack(a, 'cookedmeat'); const q0 = meat.qty;
  a.hp = 10; assert.equal(w.item('Cook', { op: 'use', item: meat.sid }), null);
  assert.equal(count(a, 'cookedmeat'), q0 - 1);
  assert.match(uses(out, a).find(u => u.ph === 'done').msg, /You eat/);
  steps(w, 10); assert.ok(a.hp >= 19, 'fed regeneration: ' + a.hp);
  const bad = give(w, a, 'cookedfish', 1, null); bad.poison = 2;
  a.hp = 40; out.length = 0; assert.equal(w.item('Cook', { op: 'use', item: bad.sid }), null);
  assert.ok(uses(out, a).some(u => u.ph === 'poisoned' && u.tier === 2));
  const hp0 = a.hp; steps(w, SF.POISON_GAP + .1); assert.ok(a.hp < hp0, 'a poison tick'); assert.ok(out.some(m => m[2].k === 'poison' && m[2].t === a.nid));
  const anti = give(w, a, 'antidote', 1); assert.equal(w.item('Cook', { op: 'use', item: anti.sid }), null);
  assert.ok(out.some(m => m[2].k === 'cured' && m[2].t === a.nid));
  const hp1 = a.hp; steps(w, SF.POISON_GAP * 2); assert.ok(a.hp >= hp1, 'no more poison');
  assert.equal(w.item('Cook', { op: 'use', item: stack(a, 'gold').sid }), 'You cannot use that.');
});

test('a use is journaled (the item leaves the economy, no gold) and a throw puts everything back', () => {
  const { w } = world(); const L = new Ledger(); w.ledger = L; const o = spot(); const a = join(w, 'Book', o.x, o.y);
  const d = give(w, a, 'draught', 2); a.hp = 10;
  assert.equal(w.command('Book', () => w.item('Book', { op: 'use', item: d.sid })), null);
  const rows = L.takeCharacter('Book'); const row = rows.find(r => r.op === 'item.use')!; assert.ok(row);
  assert.equal(row.gold, 0); assert.deepEqual(row.items, [{ sid: d.sid, def: 'draught', qty: 1, from: 'Book' }]);
  /* MP-01-04: a fault half-way leaves nothing changed, health included */
  steps(w, SF.CONSUMABLES.draught.cd + 1); a.hp = 10; const inv = (w as any).inventoryChanged; (w as any).inventoryChanged = () => { throw new Error('boom'); };
  assert.equal(w.command('Book', () => w.item('Book', { op: 'use', item: d.sid })), COMMAND_UNDONE);
  (w as any).inventoryChanged = inv;
  assert.equal(a.hp, 10); assert.equal(count(a, 'draught'), 1);
  assert.equal(w.item('Book', { op: 'use', item: stack(a, 'draught').sid }), null);   // no cooldown was left behind by the undone use
  assert.ok(USE.fedFor === 300);
});
