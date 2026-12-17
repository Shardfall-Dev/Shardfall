/* GA2-01 (gameplay audit II, PR #637): Snooping and Stealing weigh the ACTUAL item. A crafted piece carries its material's mass
   (kgMul: a golden ringmail tunic is 13 stones, a mithril plate chest 6.3) and a potion keg its potions; the 10-stone cap
   (SK.STEAL.maxStones), the difficulty window (SK.stealWindow) and the snoop panel's weight all use SF.unitWt(item), never the base
   row's weight. Covers every recipe output x every legal material x secondary x quality, the 10-stone boundary, stacks, kegs, and
   the World path: snoop display, a refusal that changes nothing, a permitted steal that conserves and is journaled once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { HIDE } from '../../../server/src/world/stealth';
import { THEFT, THEFT_LINES, stealPick, packView } from '../../../server/src/world/theft';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['hiding', 50], ['snooping', 30], ['stealing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string, string][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  w.onInventory = a => saved.push(a.characterId); w.onPair = (a, b, what) => pairs.push([a.characterId, b.characterId, what]);
  w.openRealm('realm', false); return { w, out, pairs, saved };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown = { s: 0, end: 'veteran' }, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const thefts = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'theft');
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
/* a thief who never fails (Snooping and Stealing 100), hidden so the creature beside it does not see it */
function scene(type = 'orc') {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100); setSkill(a, 'hiding', 100);
  const c = pop(env.w).spawnAt(keyOf(type), o.x + 1.5, o.y + .5)!; assert.ok(c, 'a ' + type + ' stands there'); c.rootUntil = 1e9;   // held in place: no wandering off mid-test
  env.w.step();
  return Object.assign(env, { a, c, o });
}
function hideNow(w: World, a: Actor) { for (const c of pop(w).creatures) { c.target = 0; c.state = 'idle'; } assert.equal(w.hide(a.characterId, 'hide'), null); ticks(w, HIDE.wind + .1); assert.equal(a.hidden, true); }
/* a thief beside another character with a dagger and some gold */
function pair(victimGh: unknown = { s: 0, end: 'veteran' }) {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100);
  const v = join(env.w, 'Bo', o.x + 1.5, o.y + .5, victimGh); v.ch.pack.items.push(SF.newItem('dagger', 1)); env.w.inventoryChanged(v, false);
  env.w.step();
  return Object.assign(env, { a, v, o });
}


const WU = SF.WU, CAP = SF.SK.STEAL.maxStones, EPS = 1e-9;
const matsFor = (prim: string | undefined) => prim === 'metal' ? Object.keys(SF.METAL) : prim === 'wood' ? Object.keys(SF.WOOD) : prim === 'hide' ? Object.keys(SF.EQ.HIDES) : [];
/* the weight of one, from first principles: the definition's kg x the item's material multiplier (+ a keg's potions) */
const trueUnit = (it: any) => (SF.ITEMS[it.id].kg * (it.kgMul || 1) + (it.id === 'potion_keg' && it.pot ? SF.ITEMS[it.pot].kg * it.n : 0)) * WU;
const crafter = (skill: string) => { const skills = SF.newSkills(); for (const k in skills) skills[k].v = 1000; return { name: 'Smith', id: 'smith', str: 100, dex: 100, int: 100, skills, statLocks: {} }; };
/* every legal crafted output: each recipe whose product can change hands, with each material its primary and secondary may be made
   of (the crafting registry's own enumeration, tools/crafting/registry.js) and each quality it can come out at */
function craftedMatrix() {
  const out: { r: string; mat?: string; sec?: string; q: string; it: any }[] = [];
  for (const r of SF.RECIPES) {
    const d = SF.ITEMS[r.out]; if (!d || !d.trade) continue;
    const mats: (string | undefined)[] = r.prim ? matsFor(r.prim) : [undefined], secs: (string | undefined)[] = r.sec ? matsFor(r.sec) : [undefined];
    for (const mat of mats) for (const sec of secs) {
      const ch = crafter(r.skill), p = SF.craftPlan(ch, { items: [], ver: 0 }, r, mat, sec);
      if (!p || p.error || p.why) continue;
      for (const exc of p.quality ? [false, true] : [false]) {
        const it = SF.craftOutputs(ch, p, exc, {}, false)[0]; if (!it) continue;
        it.sid = 's-' + out.length; out.push({ r: r.id, mat, sec, q: exc ? 'exceptional' : 'normal', it });
      }
    }
  }
  return out;
}

test('GA2-01 matrix: every recipe x legal material x secondary x quality is judged by its own weight (cap, window, snoop panel)', () => {
  const rows = craftedMatrix(); let eligible = 0, refused = 0, materialFlips = 0, kgMulled = 0;
  assert.ok(rows.length > 500, 'the matrix covers the crafting book (' + rows.length + ' outputs)');
  for (const { r, mat, sec, q, it } of rows) {
    const tag = `${r} ${mat || '-'}/${sec || '-'} ${q}`, unit = trueUnit(it);
    assert.ok(Math.abs(SF.unitWt(it) - unit) < 1e-6, tag + ': SF.unitWt is the item\'s own weight of one (' + SF.unitWt(it) + ' vs ' + unit + ')');
    if (it.kgMul && it.kgMul !== 1) kgMulled++;
    const base = SF.ITEMS[it.id].kg * WU;
    if ((base <= CAP + EPS) !== (unit <= CAP + EPS)) materialFlips++;
    const pick = stealPick(SF, [it], it.sid, 100, () => 0);
    if (unit > CAP + EPS) { refused++; assert.ok('why' in pick && pick.why === THEFT_LINES.heavy, tag + ': ' + unit + ' stones is over the cap'); continue; }
    eligible++;
    assert.ok(!('why' in pick), tag + ': ' + unit + ' stones may be stolen'); if ('why' in pick) continue;
    assert.equal(pick.it, it); assert.equal(pick.qty, 1, tag + ': rng 0 takes one');
    assert.ok(Math.abs(pick.stones - unit) < 1e-6, tag + ': the difficulty uses the actual weight');
    assert.deepEqual(SF.SK.stealWindow(pick.stones), SF.SK.stealWindow(unit));
    const [view] = packView(SF, [it], (x: any) => ({ id: x.sid }));
    assert.equal(view.wt, Math.round(unit * 10) / 10, tag + ': the snoop panel shows the actual weight');
  }
  console.log('GA2-01 matrix', JSON.stringify({ outputs: rows.length, eligible, refused, kgMulled, materialFlips }));
  assert.ok(kgMulled > 100, 'material mass is exercised');
  assert.ok(materialFlips > 0, 'some legal materials cross the 10-stone cap their base row does not (the defect\'s shape)');
});

test('GA2-01 wearable gear outside recipes (SF.EQ.make) in every material and quality, as loot and shops make it', () => {
  let n = 0;
  for (const id of Object.keys(SF.ITEMS)) {
    const d = SF.ITEMS[id]; if (!d.trade || d.stack || !(d.fam || SF.WEARABLE(id))) continue;
    const mats: (string | undefined)[] = d.fixedMat ? [undefined] : d.prim ? matsFor(d.prim) : [undefined];
    for (const material of mats) for (const quality of ['low', 'normal', 'exceptional']) {
      const it = SF.EQ.make(id, { material, quality, origin: 'crafted' }); it.sid = 'g' + n++;
      const unit = trueUnit(it), pick = stealPick(SF, [it], it.sid, 100, () => 0), tag = `${id} ${material || '-'} ${quality}`;
      assert.ok(Math.abs(SF.unitWt(it) - unit) < 1e-6, tag);
      if (unit > CAP + EPS) assert.ok('why' in pick && pick.why === THEFT_LINES.heavy, tag + ' over the cap');
      else { assert.ok(!('why' in pick), tag + ' under the cap'); if (!('why' in pick)) assert.ok(Math.abs(pick.stones - unit) < 1e-6, tag); }
    }
  }
  assert.ok(n > 300, 'covered ' + n + ' pieces');
});

test('GA2-01 the 10-stone boundary: exactly 10 may be stolen, 13 may not, a light material under 10 may', () => {
  const iron = SF.EQ.make('ringmail_tunic', { material: 'iron', origin: 'crafted' }), gold = SF.EQ.make('ringmail_tunic', { material: 'golden', origin: 'crafted' });
  const plate = SF.EQ.make('plate_chest', { origin: 'crafted' }), mith = SF.EQ.make('plate_chest', { material: 'mithril', origin: 'crafted' });
  for (const [it, s] of [[iron, 'a'], [gold, 'b'], [plate, 'c'], [mith, 'd']] as [any, string][]) it.sid = s;
  assert.equal(SF.unitWt(iron), 10); assert.ok(!('why' in stealPick(SF, [iron], 'a', 100, () => 0)), 'exactly 10 stones is within the cap');
  assert.equal(Math.round(SF.unitWt(gold) * 10) / 10, 13); assert.equal((stealPick(SF, [gold], 'b', 100, () => 0) as any).why, THEFT_LINES.heavy);
  assert.equal(SF.unitWt(plate), 14); assert.equal((stealPick(SF, [plate], 'c', 100, () => 0) as any).why, THEFT_LINES.heavy);
  assert.equal(Math.round(SF.unitWt(mith) * 10) / 10, 6.3); const p = stealPick(SF, [mith], 'd', 100, () => 0) as any;
  assert.ok(!p.why); assert.deepEqual(SF.SK.stealWindow(p.stones), SF.SK.stealWindow(6.3));
});

test('GA2-01 stacks: gold, bandages and ore take by skill and the unit weight, never past the cap', () => {
  for (const [id, q] of [['gold', 5000], ['bandage', 200], ['ore', 60], ['ironbar', 60]] as [string, number][]) {
    const it = SF.newItem(id, q); it.sid = 'st'; const unit = SF.unitWt(it);
    assert.ok(Math.abs(unit - SF.ITEMS[id].kg * WU) < 1e-9, id + ': a stack\'s unit is one of it');
    for (const skill of [0, 20, 50, 100]) for (const rv of [0, .5, .999]) {
      const p = stealPick(SF, [it], 'st', skill, () => rv) as any; if (p.why) { assert.ok(unit > CAP, id); continue; }
      const mx = Math.max(1, Math.min(q, Math.floor((skill / 10) / Math.max(unit, 1e-6))));
      assert.ok(p.qty >= 1 && p.qty <= mx, `${id} @${skill}: ${p.qty} of at most ${mx}`);
      assert.ok(Math.abs(p.stones - unit * p.qty) < 1e-9 && p.stones <= CAP + EPS, id);
    }
  }
});

test('GA2-01 a potion keg weighs its potions: empty it may be stolen, full it is over the cap', () => {
  const A = SF.ALCH, pot = Object.keys(SF.ITEMS).find(k => SF.ITEMS[k].cat === 'potion' && A.kegShape({ pot: k, n: 1 }) === null)!;
  assert.ok(pot, 'a potion a keg holds');
  const empty = SF.newItem('potion_keg', 1); empty.sid = 'e';
  const full = SF.newItem('potion_keg', 1, { pot, n: A.KEG_CAP }); full.sid = 'f';
  assert.equal(R.checkStoredItem({ item_def: 'potion_keg', qty: 1, container: 'pack', slot: null, props: { pot, n: A.KEG_CAP } }), null, 'a legal stored keg');
  assert.ok(SF.unitWt(full) > SF.unitWt(empty));
  assert.equal(!('why' in stealPick(SF, [empty], 'e', 100, () => 0)), SF.unitWt(empty) <= CAP + EPS);
  assert.equal(!('why' in stealPick(SF, [full], 'f', 100, () => 0)), SF.unitWt(full) <= CAP + EPS);
  assert.ok(SF.unitWt(full) > CAP, 'a full keg is heavier than a thief can lift');
});

/* the World path, as the audit's probe ran it, kept green */
for (const [id, material, allowed] of [['ringmail_tunic', 'golden', false], ['plate_chest', 'mithril', true], ['ringmail_tunic', 'iron', true], ['plate_chest', 'iron', false]] as [string, string, boolean][]) {
  test(`GA2-01 World: snooping shows and stealing judges a ${material} ${id} by its actual weight (${allowed ? 'stolen' : 'refused'})`, () => {
    const { w, out, a, v, pairs } = pair(); fixRng(w, .01);   // a sure success, unnoticed
    const piece = SF.EQ.make(id, { material, origin: 'crafted', creatorName: 'Smith' });
    assert.equal(R.checkStoredItem({ item_def: id, qty: 1, container: 'pack', slot: null, props: piece }), null);
    v.ch.pack.items.push(piece); w.inventoryChanged(v, false); w.step();
    const unit = SF.unitWt(piece), ga = gold(a), gv = gold(v);
    assert.equal(w.thief('Nim', { op: 'snoop', nid: v.nid }), null);
    const view = thefts(out, a).find(p => p.ph === 'pack').items.find((i: any) => i.id === piece.sid);
    assert.equal(view.wt, Math.round(unit * 10) / 10, 'the snoop panel shows the actual weight');
    const before = JSON.stringify([a.ch.pack, v.ch.pack]), rows0 = w.ledger!.pending().characters;
    assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid, item: piece.sid }), null); ticks(w, THEFT.wind + .1);
    const holders = [a, v].filter(x => x.ch.pack.items.some((i: any) => i.sid === piece.sid));
    assert.equal(holders.length, 1, 'the piece exists exactly once'); assert.equal(gold(a) + gold(v), ga + gv, 'gold conserved');
    if (!allowed) {
      assert.deepEqual(thefts(out, a).at(-1), { k: 'theft', ph: 'stop', msg: THEFT_LINES.heavy });
      assert.equal(JSON.stringify([a.ch.pack, v.ch.pack]), before, 'a refusal changes no inventory');
      assert.deepEqual(pairs, []); assert.equal(w.ledger!.pending().characters, rows0, 'nothing journaled');
    } else {
      assert.equal(holders[0], a, 'the thief holds it');
      const moved = a.ch.pack.items.find((i: any) => i.sid === piece.sid);
      assert.equal(moved.material, piece.material); assert.equal(moved.kgMul, piece.kgMul, 'the material travels with it');
      assert.deepEqual(pairs, [['Nim', 'Bo', 'steal']]);
      const rows = w.ledger!.takeCharacter('Nim').filter(r => r.op === 'steal'); assert.equal(rows.length, 1);
      assert.deepEqual(rows[0].items, [{ sid: piece.sid, def: id, qty: 1, to: 'Nim', from: 'Bo' }]);
    }
  });
}
