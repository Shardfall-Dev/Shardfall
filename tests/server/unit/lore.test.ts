/* MP-05-08d, the knowledge skills and Begging online (server/src/world/lore.ts, World.lore / itemLore / appraiseStart /
   appraiseStep / forensicUse / spiritUse / begUse), as src/game.js anatomyCheck, evalUse, ITEM_SKILL.armslore / taste,
   TASKS.appraise, forensicUse, spiritUse and begUse. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { stamp, allItems } from '../../../server/src/world/items';
import { LORE, anatomyLine, evalLine, armsLoreLine, tasteLine, appraiseLine, forensicBodyLine, forensicLockLine, killerOf, remainsWho, purseRoll, purseNow, magicName } from '../../../server/src/world/lore';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function scholar() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 35, dex: 30, int: 15, skills: [['anatomy', 40], ['healing', 30], ['begging', 30]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(folk = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 }, ...(folk ? { townsfolk: FD } : {}) });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = scholar()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const lores = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'lore').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
function give(a: Actor, id: string, extra: object = {}) { const it = Object.assign(SF.newItem(id, 1), extra); SF.addItem(a.ch.pack, it); stamp(SF, allItems(a.ch)); return it; }
function scene(folk = false) {
  const { w, out } = world(folk); const o = openPatch(5); pop(w).clear();
  const a = join(w, 'Ilse', o.x + .5, o.y + .5); w.step();
  return { w, out, a, o };
}

test('protocol: lore { op, nid? } and the three item ops', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  for (const op of ['anatomy', 'evalint', 'forensic', 'spirit', 'beg']) assert.ok(ok('lore', { op, nid: 3 }), op);
  assert.ok(ok('lore', { op: 'spirit' }));
  for (const p of [{}, { op: 'tame' }, { op: 'beg', nid: 0 }, { op: 'beg', nid: 'x' }, { op: 'spirit', item: 'x' }]) assert.equal(ok('lore', p), false, JSON.stringify(p));
  for (const op of ['armslore', 'taste', 'appraise']) assert.ok(ok('item', { op, item: '00000000-0000-4000-8000-000000000001' }), op);
});

test('the lines are the game\'s own', () => {
  assert.match(anatomyLine(SF, 100, true, 'Ilse', { str: 35, dex: 30, stam: 20, maxStam: 30 }), /^You look .* \(STR 35–40\) and .* \(DEX 30–35\), stamina 20\/30\.$/);
  const r = SF.anatomyRead(40, { str: 50, dex: 50, stam: 50, maxStam: 50 });
  assert.equal(anatomyLine(SF, 40, false, 'orc', { str: 50, dex: 50, stam: 50, maxStam: 50 }), `Orc looks ${r.strWord} (STR ${r.str[0]}–${r.str[1]}) and ${r.dexWord} (DEX ${r.dex[0]}–${r.dex[1]}).`);
  assert.match(anatomyLine(SF, 80, false, 'orc', { str: 50, dex: 50, stam: 40, maxStam: 50 }), /, stamina 40\/50\.$/);
  assert.equal(evalLine(SF, 50, 'mara', true, 40), 'Mara look ' + SF.SK.intWord(40) + '.');
  assert.equal(evalLine(SF, 80, 'orc', false, 32), 'Orc looks ' + SF.SK.intWord(32) + ' (INT 32, mana about 32).');
  assert.equal(tasteLine(SF, SF.newItem('travelloaf', 1)).msg, 'You detect nothing unusual.');
  assert.equal(tasteLine(SF, Object.assign(SF.newItem('travelloaf', 1), { poison: 3 })).msg, 'It is tainted with greater poison.');
  assert.equal(magicName(SF, { magic: { k: 'dmg', l: 2 } }), 'keen');   // UOR-7: Shardfall's own tier names
  assert.equal(forensicBodyLine(60, { mine: false, who: 'Orc', ago: 125, killer: 'Ilse', you: 'Ilse' }), 'These are the remains of Orc, dead about 2 minutes ago. You killed it.');
  assert.equal(forensicBodyLine(30, { mine: true, who: 'Ilse', ago: null, killer: 'Bo', you: 'Ilse' }), 'These are the remains of you, dead for some time. You cannot tell who did it.');
  assert.equal(forensicLockLine(45, 60, 'Bo', 'Ilse'), 'The lock was forced 1 minute ago by Bo.');
  assert.equal(forensicLockLine(20, 600, 'Bo', 'Ilse'), 'The lock was forced 10 minutes ago.');
  assert.equal(killerOf('the wild'), null); assert.equal(killerOf('poison'), null); assert.equal(killerOf('Bo'), 'Bo');
  assert.equal(remainsWho("Bo's body"), 'Bo'); assert.equal(remainsWho('Orc remains'), 'Orc');
  for (let d = 0; d < 50; d++) { const g = purseRoll('mara', d); assert.ok(g >= LORE.purse[0] && g <= LORE.purse[1]); }
  assert.equal(purseRoll('mara', 3), purseRoll('mara', 3));
  const p = { gold: 0, day: 1, at: 99 }; assert.equal(purseNow(p, 'mara', 1), p); const q = purseNow(p, 'mara', 2); assert.equal(q.gold, purseRoll('mara', 2)); assert.equal(q.at, 99);
});

test('Anatomy: a creature in reach is read on the skill, once a second; out of reach and a ghost are refused', () => {
  const { w, out, a, o } = scene(); setSkill(a, 'anatomy', 100);
  const c = pop(w).spawnAt(keyOf('orc'), o.x + 3.5, o.y + .5)!; assert.ok(c);
  assert.equal(w.lore('Ilse', { op: 'anatomy', nid: c.nid }), null);
  const l = lores(out, a).at(-1); assert.equal(l.op, 'anatomy'); assert.equal(l.ok, true); assert.match(l.msg, /^Orc looks .* \(STR \d+–\d+\) and .* \(DEX \d+–\d+\), stamina \d+\/\d+\.$/);
  assert.match(w.lore('Ilse', { op: 'anatomy', nid: c.nid })!, /^Anatomy is not ready/);
  ticks(w, 1.1);
  assert.equal(w.lore('Ilse', { op: 'anatomy', nid: a.nid }), null); assert.match(lores(out, a).at(-1).msg, /^You look /);
  c.s.x = o.x + 20; ticks(w, 1.1);
  assert.equal(w.lore('Ilse', { op: 'anatomy', nid: c.nid }), 'Move closer to study them.');
  assert.equal(w.lore('Ilse', { op: 'anatomy', nid: 999999 }), 'Select a living creature or person for Anatomy.');
  a.ghost = true; assert.equal(w.lore('Ilse', { op: 'anatomy', nid: a.nid }), 'Ghosts cannot do that.');
});

test('Evaluating Intelligence: a failed check says so; a success at 80 gives the figures; a character "looks"', () => {
  const { w, out, a, o } = scene(); const b = join(w, 'Bo', o.x + 2.5, o.y + .5); w.step();
  setSkill(a, 'evaluatingintelligence', 0); (w as any).rng = () => .99;
  assert.equal(w.lore('Ilse', { op: 'evalint', nid: b.nid }), null);
  assert.deepEqual(lores(out, a).at(-1), { k: 'lore', op: 'evalint', ok: false, msg: 'You cannot judge their mental abilities.', t: b.nid });
  ticks(w, 1.1); setSkill(a, 'evaluatingintelligence', 100); (w as any).rng = Math.random;
  assert.equal(w.lore('Ilse', { op: 'evalint', nid: b.nid }), null);
  assert.equal(lores(out, a).at(-1).msg, `Bo look ${SF.SK.intWord(b.ch.int)} (INT ${b.ch.int}, mana about ${b.ch.int}).`);
});

test('Arms Lore on the weapon in hand, Taste Identification marks food tasted; both reveal a hidden user', () => {
  const { w, out, a } = scene(); setSkill(a, 'armslore', 100); setSkill(a, 'tasteidentification', 100);
  const wp = give(a, 'kryss'); assert.equal(w.item('Ilse', { op: 'equip', item: wp.sid }), null);
  a.hidden = true;
  assert.equal(w.item('Ilse', { op: 'armslore', item: wp.sid }), null);
  assert.equal(a.hidden, false, 'Arms Lore reveals');
  const l = lores(out, a).at(-1); assert.equal(l.ok, true); assert.equal(l.msg, armsLoreLine(SF, 100, wp)); assert.match(l.msg, /\(\d+–\d+\)\.$/);
  const food = give(a, 'travelloaf', { poison: 2 });
  assert.equal(w.item('Ilse', { op: 'armslore', item: food.sid }), 'That is neither a weapon nor armor.');
  assert.equal(w.item('Ilse', { op: 'taste', item: give(a, 'lockpick').sid }), 'You cannot taste that.');
  assert.equal(w.item('Ilse', { op: 'taste', item: food.sid }), null);
  assert.equal(lores(out, a).at(-1).msg, 'It is tainted with regular poison.'); assert.equal(food.tasted, true);
  assert.match(w.item('Ilse', { op: 'taste', item: food.sid })!, /^Taste Identification is not ready/);
});

test('Item Identification: a still wait, then the magic property named and the unid mark gone; moving interrupts', () => {
  const { w, out, a } = scene(); setSkill(a, 'itemidentification', 100);
  const it = give(a, 'kryss', { magic: { k: 'dmg', l: 3 }, unid: true });
  assert.equal(w.item('Ilse', { op: 'appraise', item: it.sid }), null);
  assert.deepEqual(lores(out, a).at(-1), { k: 'lore', op: 'appraise', ph: 'begin', item: it.sid, dur: SF.APPRAISE_TIME });
  assert.equal(w.item('Ilse', { op: 'appraise', item: it.sid }), 'You are already appraising something.');
  ticks(w, SF.APPRAISE_TIME + .1);
  const l = lores(out, a).at(-1); assert.equal(l.ok, true); assert.equal(l.magic, 'rending');   // UOR-7: Shardfall's own names assert.equal(it.unid, undefined);
  assert.equal(l.msg, appraiseLine(SF, 100, it)); assert.match(l.msg, / — rending: worth about \d+–\d+ gold/);
  assert.equal(w.item('Ilse', { op: 'appraise', item: it.sid }), null); a.s.x += 1.5; ticks(w, .2);
  assert.equal(lores(out, a).at(-1).msg, 'Appraising interrupted by movement.');
});

test('Forensic Evaluation: who lies here, how long ago, and (from 50) who killed it', () => {
  const { w, out, a, o } = scene(); setSkill(a, 'forensicevaluation', 100);
  assert.equal(w.lore('Ilse', { op: 'forensic' }), 'Examine a body, or a chest whose lock was forced.');
  const r = (w as any).addRemains('realm', { name: 'Orc remains', items: [], x: o.x + 1.5, y: o.y + .5, sect: 0, life: 240, mon: 'orc', killer: 'Ilse' });
  ticks(w, 130);
  assert.equal(w.lore('Ilse', { op: 'forensic' }), null);
  assert.equal(lores(out, a).at(-1).msg, 'These are the remains of Orc, dead about 2 minutes ago. You killed it.');
  r.killer = 'the wild'; ticks(w, 1.1); assert.equal(w.lore('Ilse', { op: 'forensic', nid: r.nid }), null);
  assert.match(lores(out, a).at(-1).msg, /You find no sign of who killed it\.$/);
});

test('Spirit Speak: 10 s apart; a success opens the netherworld for SK.spiritFor(skill) seconds', () => {
  const { w, out, a } = scene(); setSkill(a, 'spiritspeak', 100);
  assert.equal(w.lore('Ilse', { op: 'spirit' }), null);
  const l = lores(out, a).at(-1); assert.equal(l.ok, true); assert.equal(l.dur, SF.SK.spiritFor(100)); assert.ok(a.spiritUntil! > w.now);
  assert.match(w.lore('Ilse', { op: 'spirit' })!, /^Spirit Speak is not ready \(\d+ s\)\.$/);
});

test('Begging: a townsperson in reach gives from their purse once in 10 minutes; a guard and someone far away are refused', () => {
  const { w, out, a } = scene(true); setSkill(a, 'begging', 100);
  const f = w.folk.get('realm')!.list[0]; a.s.x = f.s.x; a.s.y = f.s.y;
  const g0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.lore('Ilse', { op: 'beg', nid: f.nid }), null);
  const l = lores(out, a).at(-1); assert.equal(l.ok, true); assert.ok(l.gold >= 1 && l.gold <= purseRoll(f.d.id, 0)); assert.ok(l.ask && l.reply);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + l.gold);
  assert.equal(l.msg, `${f.d.name.split(',')[0]} gives you ${l.gold} gold.`);
  assert.match(w.lore('Ilse', { op: 'beg', nid: f.nid })!, /^Begging is not ready/);
  ticks(w, SF.SK.BEG.delay + .1); a.s.x = f.s.x; a.s.y = f.s.y;
  assert.equal(w.lore('Ilse', { op: 'beg', nid: f.nid }), null);
  const again = lores(out, a).at(-1); assert.equal(again.ok, false); assert.ok(['I have already given thee something.', 'Away with thee!', 'Not again.'].includes(again.reply));
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + l.gold, 'nothing more within 10 minutes');
  a.s.x = f.s.x + 10; ticks(w, SF.SK.BEG.delay + .1);
  assert.equal(w.lore('Ilse', { op: 'beg', nid: f.nid }), 'Move within 2.5 m.');
  assert.equal(w.lore('Ilse', { op: 'beg', nid: a.nid }), 'Tap the person to beg from.');
});
