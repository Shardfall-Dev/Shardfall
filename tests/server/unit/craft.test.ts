/* MP-05-05 crafting online: smelting, the recipe registry, quality, the maker's mark, what a failure costs and repairs on the
   server, by the offline game's rules (game.js craftStation / startCraft / finishCraft / the repair task, src/rules.js
   SF.craftPlan / SF.craftAttempt / SF.repair) with the server's random stream. Stations come from the game build
   (server/data/resources.json); every attempt is one command, journaled and saved at once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { stationFor, planFor, refuseCraft, attempt } from '../../../server/src/world/craft';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function smith() {
  const v = R.validateCreation({ name: 'Mara', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const led = new Ledger(); w.ledger = led;
  return { w, out, saved, led };
}
function join(w: World, name: string, x: number, y: number, ch = smith()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const give = (a: Actor, id: string, qty = 1, extra?: any) => { a.ch.pack.items.push(SF.newItem(id, qty, extra)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
/* the Quay smithy: a forge and an anvil two tiles apart */
const st = (k: string, near: [number, number]) => RES.stations.filter(s => s[0] === k).sort((p, q) => Math.hypot(p[1] - near[0], p[2] - near[1]) - Math.hypot(q[1] - near[0], q[2] - near[1]))[0];
const FORGE = st('forge', [80, 272]), ANVIL = st('anvil', [80, 272]), BENCH = st('bench', [64, 326]);
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}

test('the stations are the game build’s: the Quay smithy (forge beside anvil), workbenches, stills and cooking fires', () => {
  assert.ok(RES.stations.length >= 10);
  for (const k of ['forge', 'anvil', 'bench', 'still', 'fire']) assert.ok(RES.stations.some(s => s[0] === k), k);
  assert.ok(Math.hypot(FORGE[1] - ANVIL[1], FORGE[2] - ANVIL[2]) <= 2.01, 'the Quay anvil has its forge');
  const at = beside(ANVIL[1], ANVIL[2]);
  assert.equal(stationFor(RES.stations, SF.RECIPE.dagger, at.x, at.y).st![0], 'anvil');
  assert.match(stationFor(RES.stations, SF.RECIPE.dagger, 300, 300).why!, /anvil/);
  assert.match(stationFor(RES.stations, SF.RECIPE.arrows, 300, 300).why!, /workbench/);
  assert.equal(stationFor(RES.stations, SF.RECIPE.map_local, 300.4, 300.6).st![0], 'any', 'maps are drawn where you stand');
});

test('protocol: craft names a recipe, its materials, how many and the mark; or an item to mend; nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'craft', p })).ok;
  assert.ok(ok({ op: 'make', rid: 'dagger' })); assert.ok(ok({ op: 'make', rid: 'dagger', n: 20, mat: 'copper', mark: true })); assert.ok(ok({ op: 'make', rid: 'studded_gloves', mat: 'regular', sec: 'iron' }));
  assert.ok(ok({ op: 'repair', item: '00000000-0000-4000-8000-000000000001' })); assert.ok(ok({ op: 'stop' }));
  for (const p of [{ op: 'make' }, { op: 'make', rid: 'dagger', n: 21 }, { op: 'make', rid: 'dagger', n: 0 }, { op: 'make', rid: 'dagger', qty: 3 }, { op: 'make', rid: 'Dagger!' },
    { op: 'make', rid: 'dagger', item: '00000000-0000-4000-8000-000000000001' }, { op: 'make', rid: 'dagger', mark: 'yes' }, { op: 'repair', item: 'x' }, { op: 'repair', rid: 'dagger', item: '00000000-0000-4000-8000-000000000001' },
    { op: 'stop', rid: 'dagger' }, { op: 'forge', rid: 'dagger' }, { op: 'make', rid: 'dagger', success: true }]) assert.equal(ok(p), false, JSON.stringify(p));
  assert.ok(P.CLIENT.includes('craft') && P.SERVER.includes('craft') && !P.RESERVED.includes('craft'));
});

test('smelting at the Quay forge: ore becomes bars, one attempt at a time, each saved at once with one journal row', () => {
  const { w, out, saved, led } = world(); const at = beside(FORGE[1], FORGE[2]); const a = join(w, 'Mara', at.x, at.y);
  give(a, 'ore', 6); w.inventoryChanged(a, false); fixRng(w, .01);
  const far = join(w, 'Far', 300, 300); give(far, 'ore', 3);
  assert.equal(w.craft('Far', { op: 'make', rid: 'ironbar' }), 'Move next to the forge.');
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', n: 2 }), null);
  const s0 = msgs(out, a, 'craft').at(-1); assert.equal(s0.k, 'start'); assert.equal(s0.left, 2); assert.equal(s0.dur, SF.craftTime(SF.RECIPE.ironbar));
  ticks(w, SF.craftTime(SF.RECIPE.ironbar) + .1);
  const m1 = msgs(out, a, 'craft').find(m => m.k === 'made'); assert.ok(m1 && m1.success); assert.equal(m1.item.itemDef, 'ironbar'); assert.equal(m1.left, 1);
  assert.equal(count(a, 'ore'), 3); assert.equal(count(a, 'ironbar'), 1); assert.ok(saved.includes('Mara'), 'saved at once');
  ticks(w, SF.craftTime(SF.RECIPE.ironbar) + CRAFT_AGAIN + .2);
  assert.equal(count(a, 'ore'), 0); assert.equal(count(a, 'ironbar'), 2); assert.equal(msgs(out, a, 'craft').at(-1).k, 'stop');
  const rows = led.takeCharacter('Mara').filter(e => e.op === 'craft.blacksmithy'); assert.equal(rows.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(rows[0].items.map(i => [i.def, i.qty, i.from ? 'from' : 'to']))), [['ore', 3, 'from'], ['ironbar', 1, 'to']]);
});
const CRAFT_AGAIN = .25;

test('at the anvil: tongs and skill needed; a success makes a crafted piece of the chosen metal; exceptional work carries the mark at 100', () => {
  const { w, out } = world(); const at = beside(ANVIL[1], ANVIL[2]); const a = join(w, 'Mara', at.x, at.y);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'tongs'); if (a.ch.equip.weapon && a.ch.equip.weapon.id === 'tongs') a.ch.equip.weapon = null;
  give(a, 'ingot_copper', 4); give(a, 'ironbar', 4); give(a, 'strap', 4);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'dagger' }), 'Needs smith tongs.');
  give(a, 'tongs');
  assert.match(w.craft('Mara', { op: 'make', rid: 'dagger', mat: 'mithril' })!, /Mithril needs Blacksmithy 98/);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'dagger', mat: 'unobtainium' }), 'That material cannot be used for this.');
  assert.equal(w.craft('Mara', { op: 'make', rid: 'nosuch' }), 'There is no such recipe.');
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', mat: 'copper' }), 'That recipe takes no choice of material.');
  setSkill(a, 'blacksmithy', 100); fixRng(w, 0);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'dagger', mat: 'copper', mark: true }), null);
  ticks(w, SF.craftTime(SF.RECIPE.dagger) + .1);
  const m = msgs(out, a, 'craft').find(x => x.k === 'made'); assert.ok(m.success && m.exceptional);
  const d = a.ch.pack.items.find((i: any) => i.id === 'dagger'); assert.ok(d && d.sid, 'the piece has its persistent id');
  assert.equal(d.material, 'copper'); assert.equal(d.quality, 'exceptional'); assert.equal(d.maker, 'Mara'); assert.equal(d.creatorName, 'Mara'); assert.equal(d.origin, 'crafted');
  assert.equal(count(a, 'ingot_copper'), 3); assert.equal(count(a, 'strap'), 3);
  assert.equal(SF.findTool(a.ch.pack, 'tongs').uses, SF.TOOL_USES - 1, 'one use of the tongs per attempt');
  // without the mark asked for, no mark
  assert.equal(w.craft('Mara', { op: 'make', rid: 'dagger', mat: 'copper' }), null); ticks(w, SF.craftTime(SF.RECIPE.dagger) + .1);
  assert.equal(a.ch.pack.items.filter((i: any) => i.id === 'dagger' && i.maker).length, 1);
});

test('a failed roll loses a quarter of each input (rounded up) and still wears the tool; skill below the minimum is refused', () => {
  const { w, out, led } = world(); const at = beside(ANVIL[1], ANVIL[2]); const a = join(w, 'Mara', at.x, at.y);
  give(a, 'tongs'); give(a, 'ironbar', 4); give(a, 'strap', 4); setSkill(a, 'blacksmithy', 40); fixRng(w, .999);
  const tongs = SF.findTool(a.ch.pack, 'tongs'), u0 = SF.toolUses(tongs);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'dagger' }), null); ticks(w, SF.craftTime(SF.RECIPE.dagger) + .1);
  const m = msgs(out, a, 'craft').find(x => x.k === 'made'); assert.equal(m.success, false); assert.deepEqual(JSON.parse(JSON.stringify(m.lost.map((l: any) => [l.itemDef, l.qty]))), [['ironbar', 1], ['strap', 1]]);
  assert.equal(count(a, 'ironbar'), 3); assert.equal(count(a, 'strap'), 3); assert.equal(SF.toolUses(tongs), u0 - 1);
  assert.equal(led.takeCharacter('Mara').filter(e => e.op === 'craft.blacksmithy')[0].detail.success, false);
  setSkill(a, 'blacksmithy', 5); assert.match(w.craft('Mara', { op: 'make', rid: 'dagger' })!, /needs Blacksmithy 10/i);
});

test('the work stops when the character moves, is hit, dies, or runs short; ghosts and fighters cannot start', () => {
  const { w, out } = world(); const at = beside(FORGE[1], FORGE[2]); const a = join(w, 'Mara', at.x, at.y); fixRng(w, .01);
  give(a, 'ore', 30);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', n: 5 }), null); ticks(w, .5);
  a.s.x += .8; ticks(w, .1);
  assert.equal(msgs(out, a, 'craft').at(-1).k, 'stop'); assert.match(msgs(out, a, 'craft').at(-1).reason, /moved/); assert.equal(count(a, 'ironbar'), 0, 'an unfinished attempt costs nothing');
  a.s.x -= .8;
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', n: 5 }), null); ticks(w, .3);
  a.lastCombat = (w as any).now; ticks(w, .1);
  assert.match(msgs(out, a, 'craft').at(-1).reason, /attack/);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar' }), 'Not while you are in combat.');
  a.lastCombat = -99; a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'ore'); give(a, 'ore', 4);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', n: 5 }), null); ticks(w, SF.craftTime(SF.RECIPE.ironbar) + .1);
  assert.equal(count(a, 'ironbar'), 1); assert.match(msgs(out, a, 'craft').at(-1).reason, /Batch stopped: missing 2 iron ore/i);
  a.ghost = true; assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar' }), 'Ghosts cannot craft.');
  a.ghost = false; assert.equal(w.craft('Mara', { op: 'stop' }), null);
});

test('a tinker’s lockbox is as hard as its maker; Inscription needs the spell in the book and spends its mana', () => {
  const { w, out } = world(); const at = beside(BENCH[1], BENCH[2]); const a = join(w, 'Mara', at.x, at.y); fixRng(w, .01);
  give(a, 'tongs'); give(a, 'ironbar', 2); give(a, 'pine', 2); setSkill(a, 'tinkering', 55);
  assert.equal(w.craft('Mara', { op: 'make', rid: 'lockbox' }), null); ticks(w, SF.craftTime(SF.RECIPE.lockbox) + .1);
  const box = a.ch.pack.items.find((i: any) => i.id === 'lockbox'); assert.ok(box); assert.equal(box.lockLvl, 55); assert.equal(box.locked, true);
  const ins = SF.RECIPES.find((r: any) => r.insc); assert.ok(ins, 'the Inscription recipes are in the server’s registry');
  const sp = SF.MAGERY.SPELL[ins.insc]; give(a, 'scribepen'); give(a, 'blankscroll', 2); for (const [id, q] of Object.entries(ins.inputs)) if (id !== 'blankscroll') give(a, id, (q as number) * 2);
  setSkill(a, 'inscription', 100); setSkill(a, 'magery', 100);
  assert.equal(w.craft('Mara', { op: 'make', rid: ins.id }), 'That spell is not in your spellbook.');
  give(a, 'spellbook', 1, { spells: [ins.insc] });
  a.mana = 0; assert.match(w.craft('Mara', { op: 'make', rid: ins.id })!, /mana/);
  a.mana = sp.mp + 1; assert.equal(w.craft('Mara', { op: 'make', rid: ins.id }), null); ticks(w, SF.craftTime(ins) + .1);
  assert.ok(a.mana >= 1 && a.mana < 2, 'the spell’s mana is spent (it regenerates online since MP-05-06): ' + a.mana); assert.ok(count(a, ins.out) >= 1); assert.ok(msgs(out, a, 'craft').filter(m => m.k === 'made').at(-1).mana <= 2);
});

test('repairs: a worn piece is mended at its station with a kit, the kit is used up either way, one journal row', () => {
  const { w, out, led } = world(); const at = beside(ANVIL[1], ANVIL[2]); const a = join(w, 'Mara', at.x, at.y);
  const blade = SF.newItem('dagger', 1, { cond: 40, maxc: 100, omax: 100 }); a.ch.pack.items.push(blade); w.inventoryChanged(a, false);
  assert.equal(w.craft('Mara', { op: 'repair', item: blade.sid }), 'You need a repair kit.');
  give(a, 'repairkit', 2); setSkill(a, 'blacksmithy', 100); fixRng(w, .01);
  const far = join(w, 'Far', 300, 300); const b2 = SF.newItem('dagger', 1, { cond: 40, maxc: 100 }); far.ch.pack.items.push(b2); give(far, 'repairkit'); w.inventoryChanged(far, false);
  assert.equal(w.craft('Far', { op: 'repair', item: b2.sid }), 'Repair metal at an anvil or a forge.');
  assert.equal(w.craft('Mara', { op: 'repair', item: '00000000-0000-4000-8000-00000000dead' }), 'That item is gone; nothing is repaired.');
  assert.equal(w.craft('Mara', { op: 'repair', item: blade.sid }), null); ticks(w, SF.CRAFT_TIME + .1);
  const m = msgs(out, a, 'craft').find(x => x.k === 'repaired'); assert.ok(m && m.success); assert.equal(blade.cond, blade.maxc); assert.ok(blade.maxc >= 97);
  assert.equal(count(a, 'repairkit'), 1);
  const rows = led.takeCharacter('Mara').filter(e => e.op === 'craft.repair'); assert.equal(rows.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(rows[0].items.map(i => [i.def, i.qty]))), [['repairkit', 1]]);
  assert.match(w.craft('Mara', { op: 'repair', item: blade.sid })!, /full condition/);
});

test('starting to gather ends a batch, and a batch ends a stroke (one task at a time)', () => {
  const { w, out } = world(); const at = beside(FORGE[1], FORGE[2]); const a = join(w, 'Mara', at.x, at.y);
  give(a, 'ore', 9); assert.equal(w.craft('Mara', { op: 'make', rid: 'ironbar', n: 3 }), null);
  w.gather('Mara', { op: 'start', x: 0, y: 0 });   // nothing there: refused, the batch goes on
  assert.ok(a.craft); w.gather('Mara', { op: 'stop' }); assert.ok(a.craft, 'stopping gathering leaves the batch');
  assert.equal(w.craft('Mara', { op: 'stop' }), null); assert.equal(a.craft, null); assert.equal(msgs(out, a, 'craft').at(-1).k, 'stop');
});

test('every recipe of the registry can be made online: with its inputs, tool, station and skill, each attempt succeeds', () => {
  let made = 0;
  for (const r of SF.RECIPES) {
    const ch = smith(); ch.pack.items = []; ch.str = 100;
    for (const k of Object.keys(SF.SKILL)) ch.skills[k] = { v: 1000, lock: 'up' };
    const p0 = planFor(SF, ch, { op: 'make', rid: r.id }); assert.ok(typeof p0 !== 'string', r.id);
    for (const l of (p0 as any).plan.lines) ch.pack.items.push(SF.newItem(l.id, l.qty, l.mat ? { material: l.mat } : null));
    if (r.tool) ch.pack.items.push(SF.newItem(r.tool, 1));
    if (r.insc) ch.pack.items.push(SF.newItem('spellbook', 1, { spells: [r.insc] }));
    const p = planFor(SF, ch, { op: 'make', rid: r.id }) as any;
    assert.equal(refuseCraft(SF, ch, p, { st: [r.station, 0, 0] }, 999), null, r.id);
    const o = attempt(SF, ch, p, () => 0, 0, true); assert.ok(o.ok && o.success, r.id + ': ' + o.why);
    assert.equal(o.items![0].id, r.out, r.id); made++;
  }
  assert.ok(made >= 140, made + ' recipes');
});

test('CR-QA-001: the lockbox and its key pass one capacity check; a pack with room for the box but not the key refuses and keeps everything', () => {
  const make = (spare: number) => {
    const skills = SF.newSkills(); skills.tinkering.v = 1000;
    const ch: any = { name: 'Tink', id: 'tink', str: 40, dex: 40, int: 40, skills, statLocks: {}, equip: {}, pack: SF.newContainer('pack', 'p1') };
    for (const s of SF.EQ.SLOT_IDS) ch.equip[s] = null;
    ch.pack.items.push(SF.newItem('tongs', 1, null), SF.newItem('ironbar', 2, null), SF.newItem('pine', 2, null));
    const cap = SF.EQ.capFor(ch).kg, inKg = 2 * SF.ITEMS.ironbar.kg + 2 * SF.ITEMS.pine.kg;
    const fill = cap - SF.containerKg(ch.pack) + inKg - SF.ITEMS.lockbox.kg - spare;   // the pack is exactly full with the box, plus `spare`
    ch.pack.items.push(Object.assign(SF.newItem('ore', 1, null), { kgMul: fill / SF.ITEMS.ore.kg }));
    return { ch, cap };
  };
  const full = make(0), p1 = planFor(SF, full.ch, { op: 'make', rid: 'lockbox' }) as any, before = JSON.stringify(full.ch.pack.items);
  const a1 = attempt(SF, full.ch, p1, () => 0, 0, false);
  assert.equal(a1.ok, false); assert.match(String(a1.why), /heavy/i);
  assert.equal(JSON.stringify(full.ch.pack.items), before, 'a refused attempt costs nothing');
  const room = make(SF.ITEMS.key.kg), p2 = planFor(SF, room.ch, { op: 'make', rid: 'lockbox' }) as any;
  const a2 = attempt(SF, room.ch, p2, () => 0, 0, false);
  assert.equal(a2.ok, true); assert.equal((a2.items || []).map((i: any) => i.id).join(','), 'lockbox,key');
  assert.ok(SF.containerKg(room.ch.pack) <= room.cap + 1e-9, 'never over capacity');
});
