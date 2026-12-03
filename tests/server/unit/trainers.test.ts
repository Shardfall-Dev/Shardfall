/* Server Trainers v1: the townsfolk who teach keep their posts online, and every lesson (counter op train) is game.js ACT.train
   on the shared rules (SK.trainQuote): the role's skills only, up to 33.0, one gold per tenth, to the value the player chose
   (upTo, all or nothing) or, without one, a lighter purse buys a shorter lesson, never past the 700 cap, never a skill on Hold or Lower, saved, and the protocol v7 message. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy, lessonsFor } from '../../../server/src/world/economy';
import { allItems, rowsOf } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function trader(stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; const saved: string[] = []; const trades: any[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.onTrade = t => trades.push(t);
  return { w, out, saved, trades };
}
function join(w: World, name: string, x: number, y: number, ch = trader()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
/* a character standing beside a keeper (within the counter's reach) */
function beside(w: World, name: string, who: string, ch = trader()) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  const a = join(w, name, p.x, p.y, ch); a.s.x = p.x; a.s.y = p.y; assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) <= ECO.reach, who + ' within reach');
  return { a, k };
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const gold = (c: any) => SF.count(c, 'gold');
const skillOf = (ch: any, k: string) => ch.skills[k].v;

test('protocol v7: train names a skill; a price, a number of points or an amount of gold is never accepted', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p }));
  assert.ok(P.PROTOCOL_VERSION >= 7); assert.ok(P.COUNTER_OPS.includes('train'));
  assert.ok(ok({ op: 'train', at: 3, skill: 'parrying' }).ok);
  assert.ok(ok({ op: 'train', at: 3, skill: 'parrying', upTo: 200 }).ok, 'train may name the value to reach (tenths)');
  for (const p of [{ op: 'train', at: 3, skill: 'parrying', upTo: 0 }, { op: 'train', at: 3, skill: 'parrying', upTo: 20.5 }, { op: 'train', at: 3, skill: 'parrying', upTo: '200' },
    { op: 'train', at: 3, skill: 'parrying', upTo: 1001 }, { op: 'buy', at: 3, itemDef: 'bandage', upTo: 5 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
  for (const p of [{ op: 'train', at: 3 }, { op: 'train', at: 3, skill: 'Parrying!' }, { op: 'train', at: 3, skill: 'parrying', price: 1 }, { op: 'train', at: 3, skill: 'parrying', tenths: 300 },
    { op: 'train', at: 3, skill: 'parrying', gold: 0 }, { op: 'train', skill: 'parrying' }, { op: 'train', at: 3, skill: 7 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('the exported teachers are the build’s: Master Vey, the healers, the scholars and the stablehand at their posts; no guards', () => {
  const tr = ECO.posts.filter(p => p.kind === 'trainer'); assert.ok(tr.length >= 8);
  for (const name of ['Master Vey, trainer', 'Sister Maud, healer', 'Archivist Venn', 'Dorn, stablehand']) assert.ok(tr.some(p => p.name === name), name);
  assert.ok(!ECO.posts.some(p => p.role === 'guard'), 'guards patrol; they keep no post');
  const hale = ECO.posts.find(p => p.name === 'Ranger-captain Hale'); assert.equal(hale && hale.kind, 'shop', 'a teacher who also keeps a shop is a shop with lessons');
  for (const p of tr) { assert.ok(SF.SK.TRAINERS[p.role], p.name + ' teaches'); assert.ok(!ECO.shops[p.role], p.name + ' is not a shopkeeper'); assert.ok(COL.nearestStand(T.world, p.x, p.y, 3), p.name + ' stands in the world'); }
  for (const r of Object.keys(ECO.trainers)) {
    if (SF.SK.TRAINERS[r]) assert.equal(JSON.stringify(ECO.trainers[r]), JSON.stringify(SF.SK.TRAINERS[r]), 'what ' + r + ' teaches is the rules’ table');
    else assert.ok(ECO.trainers[r].length > 0 && ECO.trainers[r].every((k: string) => SF.SKILL[k]), r + ' is a Mynoc shopkeeper (src/mynoc-people.js adds its lessons to the table at load): its lessons are real skills');
  }
  assert.equal(ECO.posts.filter(p => p.kind === 'bank').length, 10, 'the banks are unchanged (six, plus Abeerdoom’s four from v0.77)');
});

test('a teacher: open shows the lessons by the rules; a lesson costs one gold per tenth, is saved and told as a gain', () => {
  const { w, out, saved, trades } = world(); const { a, k } = beside(w, 'Pupil', 'Master Vey, trainer');
  assert.equal(w.counter('Pupil', { op: 'open', at: k.nid }), null);
  const v = last(out, a, 'counter'); assert.equal(v.kind, 'trainer'); assert.equal(v.gold, 100); assert.equal(v.stock, undefined);
  assert.deepEqual(v.lessons, lessonsFor(SF, k.post, a.ch)); assert.equal(JSON.stringify(v.lessons.map((l: any) => l.skill)), JSON.stringify(SF.SK.TRAINERS.trainer));
  const sw = v.lessons.find((l: any) => l.skill === 'swordsmanship'); assert.ok(!sw.price && /all I can teach/.test(sw.reason), 'swordsmanship 50.0 is past what he teaches');
  const par = v.lessons.find((l: any) => l.skill === 'parrying'); assert.equal(par.price, 100); assert.equal(par.to, skillOf(a.ch, 'parrying') + 100, '100 gold buys 10.0 points');
  const p0 = skillOf(a.ch, 'parrying');
  assert.equal(w.counter('Pupil', { op: 'train', at: k.nid, skill: 'parrying' }), null);
  assert.equal(skillOf(a.ch, 'parrying'), p0 + 100); assert.equal(gold(a.ch.pack), 0);
  const g = last(out, a, 'gain'); assert.deepEqual(g, { skill: 'parrying', value: p0 + 100, lesson: { from: p0, price: 100, full: false, keeper: 'Master Vey, trainer' } });
  assert.ok(a.dirty, 'the new skill is saved with the character'); assert.deepEqual(saved, ['Pupil'], 'the gold is saved at once');
  assert.deepEqual(trades.map(t => [t.op, t.itemDef, t.qty, t.gold]), [['train', 'parrying', 100, -100]]);
  assert.match(w.counter('Pupil', { op: 'train', at: k.nid, skill: 'wrestling' })!, /cannot afford/);
  assert.equal(skillOf(a.ch, 'wrestling'), 0); assert.deepEqual(saved, ['Pupil'], 'a refused lesson changes and saves nothing');
});

test('a full purse buys the lesson up to 33.0 and no further; a light purse buys a shorter one', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Rich', 'Master Vey, trainer'); SF.addItem(a.ch.pack, SF.newItem('gold', 900)); w.inventoryChanged(a, false);
  assert.equal(w.counter('Rich', { op: 'train', at: k.nid, skill: 'wrestling' }), null);
  assert.equal(skillOf(a.ch, 'wrestling'), SF.SK.TRAIN_CAP); assert.equal(gold(a.ch.pack), 1000 - SF.SK.TRAIN_CAP * SF.SK.TRAIN_PRICE);
  assert.equal(last(out, a, 'gain').lesson.full, true);
  assert.match(w.counter('Rich', { op: 'train', at: k.nid, skill: 'wrestling' })!, /all I can teach/);
  const b = beside(w, 'Light', 'Master Vey, trainer'); SF.removeQty(b.a.ch.pack, 'gold', 63); w.inventoryChanged(b.a, false);
  const t0 = skillOf(b.a.ch, 'archery'); assert.equal(w.counter('Light', { op: 'train', at: b.k.nid, skill: 'archery' }), null);
  assert.equal(skillOf(b.a.ch, 'archery'), t0 + 37, '37 gold buys 3.7 points'); assert.equal(gold(b.a.ch.pack), 0);
});

test('owner 2026-12-03: the player chooses how far (upTo); the server prices it, gives it whole or refuses, never past 33.0', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Chooser', 'Master Vey, trainer'); const g0 = gold(a.ch.pack); assert.equal(g0, 100);
  assert.equal(w.counter('Chooser', { op: 'train', at: k.nid, skill: 'wrestling', upTo: 20 }), null);
  assert.equal(skillOf(a.ch, 'wrestling'), 20, 'train to 2.0'); assert.equal(gold(a.ch.pack), 80, 'for 20 gold');
  assert.match(w.counter('Chooser', { op: 'train', at: k.nid, skill: 'wrestling', upTo: 330 })!, /costs 310 gold/, 'a lesson the purse cannot pay is refused with its price');
  assert.equal(skillOf(a.ch, 'wrestling'), 20); assert.equal(gold(a.ch.pack), 80, 'and takes nothing');
  SF.addItem(a.ch.pack, SF.newItem('gold', 900)); w.inventoryChanged(a, false);
  assert.equal(w.counter('Chooser', { op: 'train', at: k.nid, skill: 'wrestling', upTo: 1000 }), null);
  assert.equal(skillOf(a.ch, 'wrestling'), SF.SK.TRAIN_CAP, 'a target past 33.0 stops there'); assert.equal(SF.SK.TRAIN_CAP, 330);
  assert.equal(gold(a.ch.pack), 980 - 310); assert.equal(last(out, a, 'gain').lesson.full, true);
});

test('lessons are refused for a skill this keeper does not teach, on Hold or Lower, past the 700 cap, or at a bank', () => {
  const { w } = world(); const { a, k } = beside(w, 'Picky', 'Master Vey, trainer');
  assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'magery' })!, /teacher of that skill/);
  assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'nosuchskill' })!, /teacher of that skill/);
  a.ch.skills.parrying.lock = 'hold'; assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'parrying' })!, /raise first/); a.ch.skills.parrying.lock = 'raise';
  const total = SF.totalSkill(a.ch); a.ch.skills.anatomy.v += SF.SKILL_CAP - total;   // exactly at the cap
  assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'parrying' })!, /700 cap/);
  const bank = beside(w, 'AtBank', 'Odile, banker'); assert.match(w.counter('AtBank', { op: 'train', at: bank.k.nid, skill: 'parrying' })!, /teacher of that skill/);
  a.ghost = true; assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'wrestling' })!, /cannot see you/); a.ghost = false;
  a.s.x += 8; assert.match(w.counter('Picky', { op: 'train', at: k.nid, skill: 'wrestling' })!, /no longer at the counter/);
});

test('a shopkeeper who teaches offers lessons beside the stock (the smith: Blacksmithy, Arms Lore, Mining)', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Apprentice', 'Harl, smith');
  assert.equal(w.counter('Apprentice', { op: 'open', at: k.nid }), null);
  const v = last(out, a, 'counter'); assert.equal(v.kind, 'shop'); assert.ok(v.stock.length);
  assert.equal(JSON.stringify(v.lessons.map((l: any) => l.skill)), JSON.stringify(['blacksmithy', 'armslore', 'mining']));
  const m0 = skillOf(a.ch, 'mining'); assert.equal(w.counter('Apprentice', { op: 'train', at: k.nid, skill: 'mining' }), null);
  assert.equal(skillOf(a.ch, 'mining'), m0 + 100); assert.equal(last(out, a, 'counter').lessons.find((l: any) => l.skill === 'mining').value, m0 + 100, 'the counter is redrawn');
  const g = beside(w, 'Grocer', 'Gus, provisioner'); assert.match(w.counter('Grocer', { op: 'train', at: g.k.nid, skill: 'mining' })!, /teacher of that skill/);
});
