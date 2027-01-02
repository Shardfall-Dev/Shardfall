/* MP-05-10 — the optional quests online (server/src/world/quests.ts, docs/server/QUESTS.md), on the offline game's rules
   (src/game.js GQD, gqAccept, gqClaim, gqMore, questEvent, tutTick / tutSpawn, killMon): Abeerdoom's skill tutorials, and
   (MP-05-10b) the Quay's guild quests with Dena's pick and Mara's tongs (gatherTool, pickLoan, tongsLoan), and (MP-05-10c)
   Quaywarden Brann's A Light for the Quay (qaccept, qwick, questCrabKilled, useBeacon, qturn). */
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
import { packGround } from '../../../server/src/world/ground';
import { Ledger } from '../../../server/src/world/ledger';
import { questBook, unknownSteps, cleanQuests, inMine, isAnvil, isQuayFace, pickLoan, tongsLoan, questEvent, currentStep, questsAt, accept, claim, questHold } from '../../../server/src/world/quests';
import { World, type Actor } from '../../../server/src/world/world';
import HW = require('../../../shared/hearthwake');
import GH = require('../../../shared/greenhand');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const B = questBook(RES.quests)!;
let n = 0;
function recruit(skills: [string, number][] = [['swordsmanship', 50], ['mining', 30], ['blacksmithy', 20]], town = 'abeerdoom') {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills, town }); assert.ok(v.ok, JSON.stringify(v));
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
/* a recruit whose main skill is `main` at 50 (the creation spends exactly 100 points), starting in `town` */
const rec = (main: string, town = 'abeerdoom') => { const rest = ['swordsmanship', 'healing', 'tactics'].filter(x => x !== main); return recruit([[main, 50], [rest[0], 30], [rest[1], 20]], town); };
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false); w.placeKeepers('realm');
  const ledger = new Ledger(); w.ledger = ledger;
  return { w, out, saved, ledger, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, ch = recruit()) {
  ch.quests = {};
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'abeerdoom', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'abeerdoom' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const keeper = (w: World, prefix: string) => [...w.keepers.values()].find(k => k.post.name.startsWith(prefix))!;
function beside(w: World, name: string, who: string, ch = recruit()) {
  const k = keeper(w, who); assert.ok(k, who + ' keeps a post'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  return { a: join(w, name, p.x, p.y, ch), k };
}
const quests = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'quest').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const q = (a: Actor, id: string) => a.ch.quests[id];
const ask = (w: World, a: Actor, k: any, quest: string, act: string) => w.counter(a.characterId, { op: 'quest', at: k.nid, quest, act });

test('the build’s quests are all known here: every step has its rule, every giver keeps a post, the places are in the world', () => {
  assert.deepEqual(B.D.quests.map(d => d.id), ['BD1', 'BK1', 'BN1', 'BN2', 'BN3', 'BN4', 'BR1', 'BW1', 'CF1', 'CG1', 'CK1', 'CR1', 'DB1', 'DG1', 'DH1', 'DL1', 'DS1', 'DW1', 'ED1', 'ES1', 'FI1', 'FP1', 'FS1', 'FT1', 'GD1', 'HD1', 'HL1', 'HS1', 'HW1', 'HW2', 'HW3', 'LS1', 'LT1', 'LW1', 'M1', 'MG1', 'ML1', 'MO1', 'MO2', 'MO3', 'MY1', 'MY2', 'MY3', 'NB1', 'NT1', 'PT1', 'RD1', 'RM1', 'RM2', 'RP1', 'S1', 'ST1', 'TJ1', 'TM1', 'TM2', 'VD1', 'VS1', 'VS2', 'VS3', 'VS4', 'VY1', 'WL1', 'WL2', 'WL3', 'WL4', 'WL5', 'WL6C', 'WL6K', 'WL6T', 'WM1', 'LQ1']);
  assert.deepEqual(unknownSteps(B), [], 'a step the server does not know');
  for (const d of B.D.quests) if (!d.auto) assert.ok(ECO.posts.some(p => p.role === d.npc && p.town === d.town && (!d.giver || p.name.startsWith(d.giver))), d.id + ': its giver keeps a post online');
  assert.deepEqual(questsAt(B, ECO.posts.find(p => p.name.startsWith('Sergeant-at-arms Roderic Hale'))!), ['BW1', 'CG1', 'FT1', 'LT1', 'LW1', 'PT1', 'WM1']);
  assert.deepEqual(questsAt(B, ECO.posts.find(p => p.name.startsWith('Ranger-captain Hale'))!), ['BN2'], 'the ranger-captain is another Hale, with his own work');
  assert.ok(inMine(B, 591, 845) || inMine(B, 592, 816), 'the King\'s Mine'); assert.equal(inMine(B, 100, 100), false);
  assert.ok(isAnvil(B, 567, 853)); assert.equal(isAnvil(B, 28, 1430), false, 'a Quay anvil is not Abeerdoom\'s');
  for (const pr of B.D.practice) assert.ok(DATA.spawners.some(s => s.key === 'tut:' + pr.key && s.max === 0 && s.type === pr.type), pr.key + ': its spawner never fills by itself');
  assert.deepEqual(B.D.melee, ['swordsmanship', 'macefighting', 'fencing']);
});

test('protocol: counter quest names a quest and an act, nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p })).ok;
  assert.equal(ok({ op: 'quest', at: 3, quest: 'BW1', act: 'accept' }), true);
  for (const p of [{ op: 'quest', at: 3, quest: 'BW1' }, { op: 'quest', at: 3, act: 'claim' }, { op: 'quest', at: 3, quest: 'bw1', act: 'claim' }, { op: 'quest', at: 3, quest: 'BW1', act: 'pay' },
    { op: 'quest', at: 3, quest: 'BW1', act: 'claim', gold: 15 }, { op: 'buy', at: 3, itemDef: 'bandage', quest: 'BW1' }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('saved state is read back to the known shape only', () => {
  assert.deepEqual(cleanQuests(B, { FI1: { s: 'active', p: [9, 1, 'x'], at: 5, own: ['a', 3] }, ZZ9: { s: 'done', p: [] }, BW1: { s: 'won' }, CG1: { s: 'done', p: [1] }, ED1: { s: 'active', p: [], more: 1 } }),
    { FI1: { s: 'active', p: [3, 1, 0], at: 5, own: ['a'] }, CG1: { s: 'done', p: [1] }, ED1: { s: 'active', p: [0, 0], more: 1 } });
  assert.deepEqual(cleanQuests(B, null), {}); assert.deepEqual(cleanQuests(B, [1]), {});
});

test('First Iron: accept at Greta Delve, ore from the King’s Mine face only, a bar, show it, claim once; the purse is journaled', () => {
  const { w, out, ledger } = world(); const { a, k } = beside(w, 'Wren', 'Greta Delve');
  const g0 = SF.count(a.ch.pack, 'gold');
  assert.match(ask(w, a, k, 'BW1', 'accept')!, /no such work/, 'Hale\'s work is not Greta\'s to give');
  assert.match(ask(w, a, k, 'FI1', 'claim')!, /not taken/);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'pickaxe');
  assert.equal(ask(w, a, k, 'FI1', 'accept'), null); assert.equal(q(a, 'FI1').s, 'active'); assert.equal(SF.count(a.ch.pack, 'pickaxe'), 1, 'a pickaxe is lent to who has none');
  assert.match(ask(w, a, k, 'FI1', 'accept')!, /already taken/);
  assert.equal(quests(out, a).at(-1).ph, 'accepted'); assert.ok(quests(out, a).at(-1).quests.FI1);
  const view = [...out].reverse().find(m => m[0] === a && m[1] === 'counter')![2]; assert.equal(view.quests.FI1.s, 'active', 'the giver\'s counter carries the quests');
  /* ore elsewhere teaches nothing; three from the mine face do */
  assert.deepEqual(questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: 60, y: 280 }), []);
  const m = questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: 592, y: 816 }); assert.deepEqual(m.map(x => [x.id, x.i, x.n]), [['FI1', 0, 2]]);
  questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: 592, y: 816 }); assert.equal(q(a, 'FI1').p[0], 3, 'capped at the need');
  assert.match(ask(w, a, k, 'FI1', 'claim')!, /not finished/);
  questEvent(SF, B, a.ch, { type: 'smelt', out: 'ironbar', mat: 'iron', qty: 1, anvil: false });
  assert.equal(currentStep(SF, B, a.ch, 'FI1'), 2, 'the bar must be shown');
  SF.addItem(a.ch.pack, SF.newItem('ironbar', 1)); assert.equal(currentStep(SF, B, a.ch, 'FI1'), 3);
  ledger.takeCharacter('Wren');
  assert.equal(ask(w, a, k, 'FI1', 'claim'), null);
  assert.equal(q(a, 'FI1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 20); assert.equal(SF.count(a.ch.pack, 'ironbar'), 1, 'you keep the bar');
  assert.ok(a.ch.pack.items.some((i: any) => i.id === 'pickaxe' && i.starter && i.sid), 'a fresh pick, stamped');
  assert.match(ask(w, a, k, 'FI1', 'claim')!, /done and paid/, 'one reward only');
  const [e, ...rest] = ledger.takeCharacter('Wren'); assert.equal(rest.length, 0);
  assert.equal(e.op, 'counter.quest'); assert.equal(e.category, 'quest'); assert.equal(e.gold, 20); assert.deepEqual(e.items, [{ def: 'pickaxe', qty: 1, to: 'Wren' }]); assert.deepEqual(e.detail.quest, 'FI1');
});

test('a full pack: practice materials and rewards go in whole or not at all, and the quest waits', () => {
  const { w } = world(); const { a, k } = beside(w, 'Wren', 'Tobias Ironhand', recruit([['blacksmithy', 50], ['mining', 30], ['swordsmanship', 20]]));
  const heavy = SF.newItem('ironbar', 1); heavy.qty = Math.floor((SF.EQ.capFor(a.ch).kg - SF.containerKg(a.ch.pack)) / SF.ITEMS.ironbar.kg); SF.addItem(a.ch.pack, heavy);
  const before = JSON.stringify(a.ch.pack.items.map((i: any) => [i.id, i.qty]));
  assert.match(ask(w, a, k, 'ED1', 'accept')!, /too full/); assert.equal(a.ch.quests.ED1, undefined);
  assert.equal(JSON.stringify(a.ch.pack.items.map((i: any) => [i.id, i.qty])), before, 'the pack exactly as it was');
});

test('An Edge for Hammer & Mail: Blacksmithy 10, practice iron, only the dagger forged at an Abeerdoom anvil for the quest is taken', () => {
  const { w } = world();
  const low = beside(w, 'Low', 'Tobias Ironhand', recruit([['swordsmanship', 50], ['tactics', 30], ['healing', 20]]));
  if (SF.SK.value(low.a.ch, 'blacksmithy') < 10) assert.match(ask(w, low.a, low.k, 'ED1', 'accept')!, /Needs Blacksmithy 10/);
  const { a, k } = beside(w, 'Wren', 'Tobias Ironhand', recruit([['blacksmithy', 50], ['mining', 30], ['swordsmanship', 20]]));
  const bars = SF.count(a.ch.pack, 'ironbar');
  assert.equal(ask(w, a, k, 'ED1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'ironbar'), bars + 3); assert.equal(SF.count(a.ch.pack, 'strap'), 3);
  assert.match(ask(w, a, k, 'ED1', 'more')!, /nothing more/, 'the top-up only when the iron is spent');
  SF.removeQty(a.ch.pack, 'ironbar', SF.count(a.ch.pack, 'ironbar'));
  assert.equal(ask(w, a, k, 'ED1', 'more'), null); assert.equal(SF.count(a.ch.pack, 'ironbar'), 2);
  SF.removeQty(a.ch.pack, 'ironbar', 2); assert.match(ask(w, a, k, 'ED1', 'more')!, /nothing more/, 'once');
  /* a dagger bought or made elsewhere does not count; the one made at Abeerdoom's anvil does, and only it is taken */
  const other = SF.newItem('dagger', 1, { cond: 100 }); other.mat = 'iron'; SF.addItem(a.ch.pack, other);
  questEvent(SF, B, a.ch, { type: 'make', out: 'dagger', mat: 'iron', qty: 1, anvil: false, sid: 'elsewhere' }); assert.equal(q(a, 'ED1').p[0] || 0, 0);
  const made = SF.newItem('dagger', 1, { cond: 100 }); made.mat = 'iron'; SF.addItem(a.ch.pack, made); w.inventoryChanged(a, false);
  questEvent(SF, B, a.ch, { type: 'make', out: 'dagger', mat: 'iron', qty: 1, anvil: true, sid: made.sid }); assert.equal(q(a, 'ED1').p[0], 1); assert.deepEqual(q(a, 'ED1').own, [made.sid]);
  assert.equal(ask(w, a, k, 'ED1', 'claim'), null);
  assert.ok(!a.ch.pack.items.includes(made), 'the forged dagger was handed over'); assert.ok(a.ch.pack.items.some((i: any) => i.sid === other.sid), 'the other one is still yours');
  assert.equal(q(a, 'ED1').s, 'done'); assert.equal(q(a, 'ED1').own, undefined);
});

test('A Blade for the Watch: Hale lends a sword; the yard rats rise for you on town ground, hit softly, leave empty bodies; your own blade counts', () => {
  const { w, out, p } = world(); const ch = recruit([['wrestling', 50], ['tactics', 30], ['healing', 20]]); ch.equip.weapon = null; ch.pack.items = ch.pack.items.filter((i: any) => !SF.ITEMS[i.id].wpn);
  const { a, k } = beside(w, 'Wren', 'Sergeant-at-arms Roderic Hale', ch);
  assert.match(ask(w, a, k, 'CG1', 'accept')!, /Finish A Blade for the Watch first/);
  assert.equal(ask(w, a, k, 'BW1', 'accept'), null);
  const sword = a.ch.pack.items.find((i: any) => i.id === 'sword'); assert.ok(sword && sword.starter, 'a practice sword');
  assert.equal(currentStep(SF, B, a.ch, 'BW1'), 0, 'take it in hand first');
  assert.equal(w.item('Wren', { op: 'equip', item: sword.sid }), null); assert.equal(currentStep(SF, B, a.ch, 'BW1'), 1);
  const yard = B.D.practice.find(x => x.key === 'yard')!;
  /* far away: nothing rises */
  const far = COL.nearestStand(T.world, yard.x + 45, yard.y, 8)!; a.s.x = far.x; a.s.y = far.y;
  ticks(w, 1.2); assert.equal([...p.creatures].filter(c => c.practice).length, 0);
  const spot = COL.nearestStand(T.world, yard.x + 3, yard.y, 4)!; a.s.x = spot.x; a.s.y = spot.y;
  ticks(w, 1.2);
  const rats = [...p.creatures].filter(c => c.practice); assert.equal(rats.length, 2, 'the whole drill at once');
  for (const c of rats) { assert.equal(c.practice!.owner, 'Wren'); assert.ok(c.max > yard.hp * .4 && c.max <= yard.hp, 'softer for a recruit with nothing in hand yet'); assert.ok(p.prot(c.s.x, c.s.y) || true); assert.equal(w.enterPayload(c).name, 'barracks rat'); }
  assert.ok(rats.some(c => p.prot(c.s.x, c.s.y)), 'on the yard\'s town ground');
  /* their blows are the drill's soft ones */
  for (let i = 0; i < 30; i++) (w as any).creatureHits(rats[0], a.nid);
  const hits = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'hit' && m[2].a === rats[0].nid).map(m => m[2].dmg);
  assert.ok(hits.length && hits.every(d => d <= yard.soft[1]), 'soft blows: ' + hits.join(','));
  /* someone else's kill of your rat teaches you nothing; your blade does */
  const other = join(w, 'Other', spot.x, spot.y + .5); other.ch.quests = {};
  (w as any).crng = () => .01; a.war = true; other.war = true;
  const strike = (who: Actor, c: Creature) => { for (let i = 0; i < 400 && !c.dead; i++) { who.armed = c.nid; who.sw.ready = true; who.sw.t = -1e9; c.s.x = who.s.x + .6; c.s.y = who.s.y; w.step(); } assert.ok(c.dead, 'it went down'); };
  strike(other, rats[0]); assert.equal(q(a, 'BW1').p[1] || 0, 0, 'not by another hand');
  const body = [...w.remains.values()].find(r => r.mon === 'rat'); assert.ok(body && body.cont.items.length === 0, 'an empty body');
  strike(a, rats[1]); assert.equal(q(a, 'BW1').p[1], 1);
  assert.ok(quests(out, a).some(m => m.ph === 'step' && m.id === 'BW1' && m.n === 1));
  /* a lost one comes back after the drill's wait */
  ticks(w, yard.every + 1.2); const more = [...p.creatures].filter(c => c.practice && !c.dead); assert.ok(more.length >= 1, 'the drill again');
  strike(a, more[0]); assert.equal(q(a, 'BW1').p[1], 2);
  ticks(w, 1.2); assert.equal([...p.creatures].filter(c => c.practice && c.target !== a.nid).length, 0, 'the drill is over: its creatures go');
  const g0 = SF.count(a.ch.pack, 'gold'); a.s.x = k.s.x; a.s.y = k.s.y + 1.2;
  assert.equal(ask(w, a, k, 'BW1', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 15); assert.equal(SF.count(a.ch.pack, 'bandage') >= 5, true);
  assert.equal(ask(w, a, k, 'CG1', 'accept'), null, 'the follow-up opens');
  /* practice creatures are never saved */
  assert.equal(p.pack().rows.length, [...p.creatures].filter(c => !c.pet && !c.practice).length);
});

/* the first minute (2026-12-24): RM1 is asked for by the page of a new character, has no giver, its rats come by themselves and cannot kill */
test('Rats at the Market: a newcomer takes it from nobody, the rats come at them on town ground, never kill, any kill counts, and it is paid once', () => {
  const { w, out, p, ledger } = world(), spot = B.D.practice.find(x => x.key === 'market')!, ask1 = (id: string, act: string) => w.counter(id, { op: 'quest', at: 1, quest: 'RM1', act });
  const vet = join(w, 'Vet', spot.x + 9, spot.y + 5); assert.match(ask1('Vet', 'accept')!, /newcomers/, 'not a veteran');
  const a = join(w, 'Wren', spot.x + 7, spot.y + 6); a.gh = GH.fresh(); assert.match(ask1('Wren', 'claim')!, /not taken/);
  assert.match(w.counter('Wren', { op: 'quest', at: 1, quest: 'BW1', act: 'accept' })!, /counter/, 'only the first errand needs no giver');
  assert.equal(ask1('Wren', 'accept'), null); assert.match(ask1('Wren', 'accept')!, /newcomers|already/); assert.match(ask1('Wren', 'claim')!, /not finished/);
  ticks(w, 1.2); const rats = () => [...p.creatures].filter(c => c.practice && !c.dead); assert.equal(rats().length, 3); assert.ok(p.prot(a.s.x, a.s.y), 'she stands on town ground');
  /* standing still: they come within a quarter of a minute, bite, and stop short of killing */
  ticks(w, 25); assert.ok(rats().every(c => c.target === a.nid && Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 2.5), 'they came'); assert.ok(rats().every(c => c.target !== vet.nid));
  for (let i = 0; i < 200; i++) (w as any).creatureHits(rats()[i % 3], a.nid);
  assert.ok(!a.ghost && a.hp >= 12 && a.hp < 20, 'bitten, not killed: ' + a.hp); assert.ok(out.some(m => m[0] === a && m[2].k === 'hit' && m[2].dmg > 0));
  (w as any).crng = () => .01; a.war = true; const strike = (c: Creature) => { for (let i = 0; i < 400 && !c.dead; i++) { a.armed = c.nid; a.sw.ready = true; a.sw.t = -1e9; c.s.x = a.s.x + .6; c.s.y = a.s.y; w.step(); } assert.ok(c.dead); };
  const g0 = SF.count(a.ch.pack, 'gold'); strike(rats()[0]); strike(rats()[0]); (w as any).questHappened(a, { type: 'kill', mon: 'rat', practice: 'market', wskill: '', ranged: true });   // the last by a spell
  assert.ok(quests(out, a).some(m => m.ph === 'step' && m.id === 'RM1' && m.ready)); ticks(w, 1.2); assert.equal(rats().length, 0, 'the rest are gone, though they were after her');
  assert.equal(ask1('Wren', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 15); const cap = a.ch.pack.items.find((i: any) => i.id === 'leather_cap'); assert.ok(cap && cap.starter, 'a starter piece: no shop buys it');
  assert.match(ask1('Wren', 'claim')!, /done and paid/); assert.match(ask1('Wren', 'accept')!, /newcomers|already/); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 15);
  /* the second errand: the big one in the lane, only after the first and before the king (2026-12-27) */
  const ask2 = (id: string, act: string) => w.counter(id, { op: 'quest', at: 1, quest: 'RM2', act }), lane = B.D.practice.find(x => x.key === 'lane')!;
  const fresh = join(w, 'Fay', spot.x + 9, spot.y + 7); fresh.gh = GH.fresh(); assert.match(ask2('Fay', 'accept')!, /Finish Rats at the Market/); assert.match(ask2('Vet', 'accept')!, /newcomers/);
  const court = join(w, 'Cole', spot.x + 9, spot.y + 7); court.gh = GH.fresh(); Object.assign(court.ch.quests, { RM1: { s: 'done', p: [3] }, COURT: { s: 'done', p: [1] } }); assert.match(ask2('Cole', 'accept')!, /newcomers/, 'not once the king has sent them on');
  assert.equal(ask2('Wren', 'accept'), null); a.s.x = lane.x + 5; a.s.y = lane.y; ticks(w, 1.2); assert.deepEqual(rats().map(c => c.practice!.name), ['big grey rat']); const g1 = SF.count(a.ch.pack, 'gold');
  strike(rats()[0]); assert.equal(ask2('Wren', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g1 + 25); assert.ok(a.ch.pack.items.find((i: any) => i.id === 'leather_gloves')?.starter); assert.match(ask2('Wren', 'claim')!, /done and paid/);
  const paid = ledger.takeCharacter('Wren').filter((e: any) => e.op === 'counter.quest' && e.detail.act === 'claim'); assert.equal(paid.length, 2); assert.equal(paid[0].category, 'quest'); assert.deepEqual(paid.map((e: any) => e.gold), [15, 25]);
});

/* new-player QA 2026-12-27 (NPE-06, 10, 15) */
test('the opening drills: only as many as the errand still asks for, as tough as the hand is skilled, and a full pack keeps the reward until there is room', () => {
  const { w, out, p } = world(), yard = B.D.practice.find(x => x.key === 'yard')!, market = B.D.practice.find(x => x.key === 'market')!, live = (o: Actor) => [...p.creatures].filter(c => c.practice?.owner === o.characterId && !c.dead);
  assert.deepEqual(B.D.practice.filter(x => x.ease).map(x => x.key).sort(), ['lane', 'letter', 'market', 'yard']); assert.deepEqual([0, 15, 30, 100].map(v => SF.practiceHp(14, v)), [6, 10, 14, 14]);
  const a = join(w, 'Wren', yard.x + 4, yard.y); a.ch.quests = { BW1: { s: 'active', p: [1, 0], at: 1 } }; a.ch.equip.weapon = a.ch.equip.weapon || SF.newItem('sword', 1);
  ticks(w, 1.2); assert.equal(live(a).length, 2); const one = live(a)[0]; (w as any).questHappened(a, { type: 'kill', mon: 'rat', practice: 'yard', wskill: 'swordsmanship', ranged: false }); p.banish(one);
  ticks(w, yard.every + 1.2); assert.equal(live(a).length, 1, 'one of two down: one is left, no third'); live(a)[0].target = a.nid;
  (w as any).questHappened(a, { type: 'kill', mon: 'rat', practice: 'yard', wskill: 'swordsmanship', ranged: false }); ticks(w, yard.every + 1.2); assert.equal(live(a).length, 0, 'two of two: the drill is over, even one that was after her');
  /* a smith with a dagger and no fighting skill, and a neighbour whose drill is untouched by hers */
  const smith = join(w, 'Bly', market.x + 7, market.y + 6, recruit([['blacksmithy', 50], ['mining', 50]])); smith.gh = GH.fresh(); const sword = join(w, 'Cole', market.x + 7, market.y + 5); sword.gh = GH.fresh();
  for (const o of [smith, sword]) assert.equal(w.counter(o.characterId, { op: 'quest', at: 1, quest: 'RM1', act: 'accept' }), null);
  ticks(w, 1.2); assert.ok(live(smith).every(c => c.max >= 6 && c.max <= 8), 'about half as tough'); assert.deepEqual([...new Set(live(sword).map(c => c.max))], [14]); assert.equal(live(smith).length, 3); assert.equal(live(sword).length, 3);
  /* a full pack: refused, nothing lost, nothing paid; with room it is paid once */
  for (let i = 0; i < 3; i++) (w as any).questHappened(smith, { type: 'kill', mon: 'rat', practice: 'market', wskill: '', ranged: true });
  const claim1 = () => w.counter('Bly', { op: 'quest', at: 1, quest: 'RM1', act: 'claim' }), pack = smith.ch.pack, g0 = SF.count(pack, 'gold'), fill: any[] = []; while (true) { const it = SF.newItem('knife', 1); if (!SF.addItem(pack, it, SF.EQ.capFor(smith.ch)).ok) break; fill.push(it); }
  const ids = () => pack.items.map((i: any) => i.id + i.qty).sort().join(); const full = ids(); assert.match(claim1()!, /too full/); assert.match(claim1()!, /too full/); assert.equal(ids(), full); assert.equal(q(smith, 'RM1').s, 'active', 'still owed');
  pack.items.splice(pack.items.indexOf(fill[0]), 1); pack.items.splice(pack.items.indexOf(fill[1]), 1); pack.ver++;
  assert.equal(claim1(), null); assert.equal(SF.count(pack, 'gold'), g0 + 15); assert.equal(pack.items.filter((i: any) => i.id === 'leather_cap').length, 1); assert.match(claim1()!, /done and paid/); assert.equal(SF.count(pack, 'gold'), g0 + 15); void out;
});

/* Codex QA 2026-12-23: the drill comes back for as long as it is unfinished, so its bodies must give nothing at all: no hide by
   carving, to the recruit or to anyone else, however the creature died, and not after a restart either */
test('practice creatures give no materials: no carving by anyone, their own name on the body, wave after wave and through a restart', () => {
  const { w, out, p, ledger } = world(); const ch = recruit(); const { a, k } = beside(w, 'Wren', 'Sergeant-at-arms Roderic Hale', ch); void k;
  accept(SF, B, a.ch, 'BW1', 0); w.inventoryChanged(a, false);
  const sw = a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].wpn && i.id !== 'bow'); if (sw && !a.ch.equip.weapon) w.item('Wren', { op: 'equip', item: sw.sid });
  const yard = B.D.practice.find(x => x.key === 'yard')!, spot = COL.nearestStand(T.world, yard.x + 3, yard.y, 4)!; a.s.x = spot.x; a.s.y = spot.y;
  const other = join(w, 'Other', spot.x, spot.y + .5); other.ch.quests = {};
  for (const who of [a, other]) { SF.addItem(who.ch.pack, SF.newItem('knife', 1)); w.inventoryChanged(who, false); who.war = true; }
  (w as any).crng = () => .01; ledger.takeCharacter('Wren'); ledger.takeCharacter('Other');
  const goods = (who: Actor) => ['hide', 'meat', 'bone', 'gold'].map(id => SF.count(who.ch.pack, id)), g0 = [goods(a), goods(other)];
  const at = (who: Actor, r: any) => { who.s.x = r.s.x + .5; who.s.y = r.s.y; };
  let bodies = 0;
  for (let wave = 0; wave < 3; wave++) {
    ticks(w, yard.every + 1.2); const rats = [...p.creatures].filter(c => c.practice && !c.dead); assert.equal(rats.length, 2, 'wave ' + wave);
    /* one by another character's blade, one by a wound that bleeds out (no killer's hand at all) */
    for (let i = 0; i < 400 && !rats[0].dead; i++) { other.armed = rats[0].nid; other.sw.ready = true; other.sw.t = -1e9; rats[0].s.x = other.s.x + .6; rats[0].s.y = other.s.y; w.step(); }
    (w as any).creatureRemains(a.realmId, rats[1].type, rats[1].d, rats[1].s.x, rats[1].s.y, 0, 'bleeding', rats[1].practice); p.banish(rats[1]);
    const lie = [...w.remains.values()].filter(r => r.mon === 'rat' && r.name === 'barracks rat remains'); assert.ok(lie.length > bodies, 'under the drill’s own name'); bodies = lie.length;
    for (const r of lie) for (const who of [a, other]) {
      assert.equal(r.cont.items.length, 0); at(who, r); w.step(); w.step();
      assert.equal(w.item(who.characterId, { op: 'carve', from: r.nid }), 'Already carved.', who.characterId); assert.ok(!who.task);
      assert.equal(!!w.remainsPayload(r).carved, true, 'the page offers no Carve button');
    }
  }
  assert.equal(q(a, 'BW1').p[1] || 0, 0, 'no credit for another’s kills'); assert.deepEqual([goods(a), goods(other)], g0, 'nothing gained by either');
  assert.ok(![...ledger.takeCharacter('Wren'), ...ledger.takeCharacter('Other')].some((e: any) => e.op === 'carve'), 'nothing journaled');
  /* saved carved, so a restart opens nothing */
  const rows = packGround(w, a.realmId, 1000).rows.filter((r: any) => r.n === 'barracks rat remains'); assert.ok(rows.length && rows.every((r: any) => r.sk === 1 && !r.it.length));
  /* a practice rat is no pet for the taking either */
  ticks(w, yard.every + 1.2); const live = [...p.creatures].find(c => c.practice && !c.dead)!; a.ch.skills.animaltaming = { v: 1000, lock: 'raise' }; at(a, live); live.target = 0; live.state = 'idle';
  assert.match((w as any).tameStart(a, live.nid), /cannot be tamed/);
  /* an ordinary rat is as before: its name, its loot rolled, and one hide for the first to carve it */
  const d = DATA.species.rat, r = (w as any).creatureRemains(a.realmId, 'rat', d, spot.x, spot.y, 0, 'Wren', undefined, a); assert.equal(r.name, d.n + ' remains'); assert.ok(!r.carved);
  at(a, r); a.war = false; w.step(); w.step(); const h0 = SF.count(a.ch.pack, 'hide'); assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), null);
  ticks(w, SF.GATHER_TIME.carve + .5); assert.equal(SF.count(a.ch.pack, 'hide'), h0 + 1, 'a real hide'); assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), 'Already carved.'); void out;
});

/* closed beta 12-23: up to thirty people start on the same evening and every fighter is sent to Hale's yard first. With six or
   more recruits standing on the drill's fourteen places nobody else's rats ever rose, and a blow that put down a neighbour's
   rat (they all carry one name) taught nothing */
test('a busy yard: twelve recruits on the spot each get the whole drill, and a recruit’s blade counts on any rat of the drill', () => {
  const { w, p } = world(); const yard = B.D.practice.find(x => x.key === 'yard')!; const all: Actor[] = [];
  const k = keeper(w, 'Sergeant-at-arms Roderic Hale'), hp = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  for (let i = 0; i < 12; i++) {
    const a = join(w, 'R' + i, hp.x, hp.y, recruit()); assert.equal(ask(w, a, k, 'BW1', 'accept'), null); assert.equal(currentStep(SF, B, a.ch, 'BW1'), 1, 'sword in hand');
    const ang = i * 2.4, r = i ? 1 + (i % 3) : 0, s = COL.nearestStand(T.world, yard.x + Math.cos(ang) * r, yard.y + Math.sin(ang) * r, 1)!; a.s.x = s.x; a.s.y = s.y; all.push(a);   // on the drill's own places
  }
  ticks(w, 1.2);
  const mine = (a: Actor) => [...p.creatures].filter(c => c.practice && !c.dead && c.practice.owner === a.characterId);
  for (const a of all) assert.equal(mine(a).length, yard.n, a.characterId + ': the whole drill, however full the yard');
  for (const c of p.creatures) if (c.practice) assert.ok((p as any).petStand(c.s.x, c.s.y), 'on ground it can stand on');
  /* R0's blade on R1's rat: R0 is on the drill, so it counts for R0; R1 is taught nothing and gets its rat back */
  const a = all[0], b = all[1], rat = mine(b)[0]; (w as any).crng = () => .01; a.war = true;
  for (let i = 0; i < 400 && !rat.dead; i++) { a.armed = rat.nid; a.sw.ready = true; a.sw.t = -1e9; rat.s.x = a.s.x + .6; rat.s.y = a.s.y; w.step(); } assert.ok(rat.dead);
  assert.equal(q(a, 'BW1').p[1], 1, 'the one who struck'); assert.equal(q(b, 'BW1').p[1] || 0, 0, 'not the one it was raised for');
  ticks(w, yard.every + 1.2); assert.equal(mine(b).length, yard.n, 'the neighbour’s rat is back');
});
test('a drill’s creatures go when their character leaves the world', () => {
  const { w, p } = world(); const ch = recruit(); const { a, k } = beside(w, 'Wren', 'Sergeant-at-arms Roderic Hale', ch);
  accept(SF, B, a.ch, 'BW1', 0); w.inventoryChanged(a, false);
  const sw = a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].wpn && i.id !== 'bow'); if (sw && !a.ch.equip.weapon) w.item('Wren', { op: 'equip', item: sw.sid });
  const yard = B.D.practice.find(x => x.key === 'yard')!; const spot = COL.nearestStand(T.world, yard.x + 3, yard.y, 4)!; a.s.x = spot.x; a.s.y = spot.y;
  ticks(w, 1.2); assert.ok([...p.creatures].some(c => c.practice));
  w.remove('Wren'); ticks(w, 1.2); assert.equal([...p.creatures].filter(c => c.practice).length, 0);
  void k; void claim;
});

/* ---------- MP-05-10b: the Quay's guild quests ---------- */
const Q = B.D.quay!;
const noTool = (a: Actor, id: string) => { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); if (a.ch.equip.weapon && a.ch.equip.weapon.id === id) a.ch.equip.weapon = null; };
function near(w: World, name: string, x: number, y: number, ch = recruit()) { const p = COL.nearestStand(T.world, x + .5, y + 1.5, 3)!; assert.ok(p, 'room beside ' + x + ',' + y); return join(w, name, p.x, p.y, ch); }

test('the Quay’s givers keep quest posts; their counter is the guild panel and carries the quests', () => {
  const dena = ECO.posts.find(p => p.name.startsWith('Dena'))!, mara = ECO.posts.find(p => p.name.startsWith('Mara'))!;
  assert.equal(dena.kind, 'quest'); assert.equal(mara.kind, 'quest'); assert.equal(dena.town, null);
  assert.deepEqual(questsAt(B, dena), ['M1']); assert.deepEqual(questsAt(B, mara), ['S1']);
  assert.deepEqual(Q.faces.length, 4); assert.ok(isQuayFace(B, Q.faces[0][0], Q.faces[0][1])); assert.equal(isQuayFace(B, 592, 816), false);
  for (const [x, y] of Q.faces) assert.ok(RES.layer[y * RES.W + x] & 3, 'a marked face is a mining node');
  assert.ok(RES.stations.some(s => s[0] === 'anvil' && s[1] === Q.anvil![0] && s[2] === Q.anvil![1]), 'Mara\'s anvil is a station');
  const { w, out } = world(); const { a, k } = beside(w, 'Wren', 'Dena');
  assert.equal(w.counter('Wren', { op: 'open', at: k.nid }), null);
  const view = [...out].reverse().find(m => m[0] === a && m[1] === 'counter')![2]; assert.equal(view.kind, 'quest'); assert.deepEqual(view.quests, {}); assert.equal(view.stock, undefined);
  assert.match(w.counter('Wren', { op: 'buy', at: k.nid, itemDef: 'pickaxe' })!, /does not trade/);
  assert.match(ask(w, a, k, 'FI1', 'accept')!, /no such work/, 'Greta\'s work is not Dena\'s to give');
});

test('A Vein by the Water: Dena lends a pick at the marked faces only; their iron counts, a bar, show it, 12 gold once', () => {
  const { w, ledger } = world(); const { a, k } = beside(w, 'Wren', 'Dena'); noTool(a, 'pickaxe');
  const [fx, fy] = Q.faces[0], face = { skill: 'mining' as const, tier: 0, x: fx, y: fy, tile: 0 };
  assert.equal(pickLoan(B, a.ch, fx, fy), false, 'no loan before the work is taken');
  assert.equal(ask(w, a, k, 'M1', 'accept'), null); assert.equal(q(a, 'M1').s, 'active');
  assert.equal(pickLoan(B, a.ch, fx, fy), true); assert.equal(pickLoan(B, a.ch, 592, 816), false, 'only at the marked faces');
  /* through the world: a stroke at the face with Dena's pick, nothing of yours worn; elsewhere you need your own */
  const m = near(w, 'Miner', fx, fy, recruit([['mining', 50], ['blacksmithy', 30], ['swordsmanship', 20]])); noTool(m, 'pickaxe'); m.ch.quests = {};
  assert.match(w.gather('Miner', { op: 'start', x: fx, y: fy })!, /need a pickaxe/, 'no loan without the work');
  m.ch.quests = { M1: { s: 'active', p: [] } };
  (w as any).crng = () => .01;
  assert.equal(w.gather('Miner', { op: 'start', x: fx, y: fy }), null);
  ticks(w, SF.GATHER_TIME.mining + .2);
  assert.ok(SF.countMat(m.ch.pack, 'ore', 'iron') >= 1, 'ore from the face'); assert.ok((q(m, 'M1').p[0] || 0) >= 1, 'counted for the quest');
  assert.ok(!m.ch.pack.items.some((i: any) => i.id === 'pickaxe'), 'the pick stays Dena\'s');
  w.gather('Miner', { op: 'stop' });
  /* the steps: iron from the King's Mine is not the Quay's; a bar smelted; the bar shown and kept */
  assert.deepEqual(questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: 592, y: 816 }), []);
  questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: fx, y: fy }); questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 2, x: Q.faces[1][0], y: Q.faces[1][1] });
  assert.equal(q(a, 'M1').p[0], 3);
  questEvent(SF, B, a.ch, { type: 'smelt', out: 'ironbar', mat: 'iron', qty: 1, anvil: false });
  SF.removeQty(a.ch.pack, 'ironbar', SF.count(a.ch.pack, 'ironbar')); assert.equal(currentStep(SF, B, a.ch, 'M1'), 2, 'show Dena a bar');
  assert.match(ask(w, a, k, 'M1', 'claim')!, /not finished/);
  SF.addItem(a.ch.pack, SF.newItem('ironbar', 1)); const g0 = SF.count(a.ch.pack, 'gold'); ledger.takeCharacter('Wren');
  assert.equal(ask(w, a, k, 'M1', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 12); assert.equal(SF.count(a.ch.pack, 'ironbar'), 1, 'you keep it');
  assert.equal(pickLoan(B, a.ch, fx, fy), false, 'the loan ends with the work');
  assert.match(ask(w, a, k, 'M1', 'claim')!, /done and paid/);
  const [e] = ledger.takeCharacter('Wren'); assert.equal(e.category, 'quest'); assert.equal(e.gold, 12); assert.equal(e.detail.quest, 'M1');
  void face;
});

test('Holdfast: Mara lends tongs at her anvil only; a bar, 8 iron rivets, 4 handed over, 15 gold; the ledger is the page’s', () => {
  const { w } = world(); const { a, k } = beside(w, 'Wren', 'Mara', recruit([['blacksmithy', 50], ['mining', 30], ['swordsmanship', 20]])); noTool(a, 'tongs');
  const anvil: [string, number, number] = ['anvil', Q.anvil![0], Q.anvil![1]];
  assert.equal(tongsLoan(B, a.ch, anvil), false);
  assert.equal(ask(w, a, k, 'S1', 'accept'), null);
  assert.equal(tongsLoan(B, a.ch, anvil), true); assert.equal(tongsLoan(B, a.ch, ['anvil', 567, 853]), false, 'not at another anvil'); assert.equal(tongsLoan(B, a.ch, ['forge', Q.anvil![0] - 2, Q.anvil![1]]), false);
  SF.removeQty(a.ch.pack, 'ironbar', SF.count(a.ch.pack, 'ironbar')); assert.equal(currentStep(SF, B, a.ch, 'S1'), 0, 'get a bar first');
  /* through the world: rivets at Mara's anvil with her tongs; at Abeerdoom's you need your own */
  const at = COL.nearestStand(T.world, Q.anvil![0] + .5, Q.anvil![1] + 1.5, 3)!; a.s.x = at.x; a.s.y = at.y;
  SF.addItem(a.ch.pack, SF.newItem('ironbar', 2)); w.inventoryChanged(a, false); (w as any).crng = () => .01;
  assert.equal(currentStep(SF, B, a.ch, 'S1'), 1);
  assert.equal(w.craft('Wren', { op: 'make', rid: 'rivets' }), null, 'Mara\'s tongs');
  ticks(w, SF.craftTime(SF.RECIPE.rivets) + .2);
  const made = SF.countMat(a.ch.pack, 'rivet', 'iron'); assert.ok(made >= 1, 'rivets made'); assert.equal(q(a, 'S1').p[1], Math.min(8, made));
  assert.ok(!a.ch.pack.items.some((i: any) => i.id === 'tongs'));
  const other = join(w, 'Far', a.s.x, a.s.y, recruit([['blacksmithy', 50], ['mining', 30], ['swordsmanship', 20]])); noTool(other, 'tongs'); other.ch.quests = {};
  SF.addItem(other.ch.pack, SF.newItem('ironbar', 2)); assert.equal(w.craft('Far', { op: 'make', rid: 'rivets' }), 'Needs smith tongs.', 'no loan without the work');
  /* the rest of the count, then the hand-over: only 4 iron rivets leave the pack */
  questEvent(SF, B, a.ch, { type: 'make', out: 'rivet', mat: 'copper', qty: 8, anvil: false }); assert.equal(q(a, 'S1').p[1], Math.min(8, made), 'iron only');
  questEvent(SF, B, a.ch, { type: 'make', out: 'rivet', mat: 'iron', qty: 8, anvil: false }); assert.equal(q(a, 'S1').p[1], 8);
  const top = 8 - SF.countMat(a.ch.pack, 'rivet', 'iron'); if (top > 0) { const r = SF.newItem('rivet', top); r.mat = 'iron'; SF.addItem(a.ch.pack, r); }
  assert.equal(currentStep(SF, B, a.ch, 'S1'), 3);
  const g0 = SF.count(a.ch.pack, 'gold'), r0 = SF.countMat(a.ch.pack, 'rivet', 'iron');
  assert.equal(ask(w, a, k, 'S1', 'claim'), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 15); assert.equal(SF.countMat(a.ch.pack, 'rivet', 'iron'), r0 - 4, 'keep the other four');
  assert.equal(q(a, 'S1').s, 'done'); assert.equal(tongsLoan(B, a.ch, anvil), false);
});

test('the starter lessons: the bank, the counter, the bandage and a paid lesson count what the server did, and pay once', () => {
  const { w, out } = world();
  /* A Safe Place for Gold: deposit, then withdraw, at Aldous Penwright's bank */
  { const { a, k } = beside(w, 'Wren', 'Aldous Penwright'); const g0 = SF.count(a.ch.pack, 'gold');
    assert.equal(ask(w, a, k, 'BK1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 20, 'twenty gold to start with');
    assert.match(ask(w, a, k, 'BK1', 'claim')!, /not finished/);
    /* Codex QA 2026-12-23: only coins going into the box count: not goods, not a worn piece, not a bank note, not a refused deposit */
    SF.addItem(a.ch.pack, SF.newItem('tongs', 1)); SF.addItem(a.ch.pack, SF.newItem('bank_note', 1, { value: 5 })); SF.addItem(a.ch.bank, SF.newItem('gold', 500)); w.inventoryChanged(a, false);
    const own = (id: string) => a.ch.pack.items.find((i: any) => i.id === id), dep = () => q(a, 'BK1').p[0] || 0;
    for (const id of ['tongs', 'bank_note']) { assert.equal(w.counter('Wren', { op: 'deposit', at: k.nid, item: own(id).sid }), null, id); assert.equal(dep(), 0, id + ' is not gold'); }
    const worn = SF.EQ.SLOT_IDS.find((s2: string) => a.ch.equip[s2]); assert.ok(worn); assert.equal(w.counter('Wren', { op: 'depositworn', at: k.nid, slot: worn }), null); assert.equal(dep(), 0, 'a worn piece is not gold');
    const tongs = a.ch.bank.items.find((i: any) => i.id === 'tongs'); assert.equal(w.counter('Wren', { op: 'withdraw', at: k.nid, item: tongs.sid }), null); assert.match(ask(w, a, k, 'BK1', 'claim')!, /not finished/, 'the reported run: tongs in, tongs out, no gold ever deposited');
    const coins = own('gold'); a.ch.pack.items.splice(a.ch.pack.items.indexOf(coins), 1); assert.match(w.counter('Wren', { op: 'depositgold', at: k.nid })!, /no gold/); assert.match(w.counter('Wren', { op: 'deposit', at: k.nid, item: coins.sid })!, /not in your backpack/); assert.equal(dep(), 0, 'a refused deposit'); a.ch.pack.items.push(coins); w.inventoryChanged(a, false);
    a.ch.bank.items.splice(a.ch.bank.items.findIndex((i: any) => i.id === 'gold'), 1);
    assert.equal(w.counter('Wren', { op: 'deposit', at: k.nid, item: own('gold').sid }), null); assert.equal(dep(), 1, 'one stack of gold counts');
    q(a, 'BK1').p = [0, 0]; const inBank = a.ch.bank.items.find((i: any) => i.id === 'gold'); assert.equal(w.counter('Wren', { op: 'withdraw', at: k.nid, item: inBank.sid, qty: 5 }), null); assert.equal(q(a, 'BK1').p[1], 1, 'part of a stack is a withdrawal'); q(a, 'BK1').p = [0, 0];
    assert.equal(w.counter('Wren', { op: 'depositgold', at: k.nid }), null); assert.equal(q(a, 'BK1').p[0], 1);
    const sid = a.ch.bank.items.find((i: any) => i.id === 'gold').sid; assert.equal(w.counter('Wren', { op: 'withdraw', at: k.nid, item: sid }), null); assert.equal(q(a, 'BK1').p[1], 1);
    assert.equal(ask(w, a, k, 'BK1', 'claim'), null); assert.equal(q(a, 'BK1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold'), g0 + 30); }
  /* A Fair Price: a purchase and a sale at Hal's counter */
  { const { a, k } = beside(w, 'Wren2', 'Hal Brightwater'); const g0 = SF.count(a.ch.pack, 'gold');
    assert.equal(ask(w, a, k, 'FP1', 'accept'), null);
    assert.equal(w.counter('Wren2', { op: 'buy', at: k.nid, itemDef: 'bandage', qty: 2 }), null); assert.equal(q(a, 'FP1').p[0], 1);
    assert.equal(currentStep(SF, B, a.ch, 'FP1'), 1);
    const it = a.ch.pack.items.find((i: any) => i.id === 'bandage' && !i.starter); assert.ok(it, 'a bought bandage');
    assert.equal(w.counter('Wren2', { op: 'sell', at: k.nid, item: it.sid, qty: 1 }), SF.lotLine(it), 'GP-01: one bandage is under a coin'); assert.equal(w.counter('Wren2', { op: 'sell', at: k.nid, item: it.sid, qty: it.qty }), null); assert.equal(q(a, 'FP1').p[1], 1);
    assert.equal(ask(w, a, k, 'FP1', 'claim'), null); assert.equal(q(a, 'FP1').s, 'done'); assert.ok(SF.count(a.ch.pack, 'gold') >= g0 + 20 + 10 - 5); }
  /* Binding Wounds: only a finished 'heal' treatment counts, twice */
  { const { a, k } = beside(w, 'Wren3', 'Brother Cael');
    assert.equal(ask(w, a, k, 'BD1', 'accept'), null);
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'bandage', kind: 'cure' }), [], 'a cure is not a bound wound');
    questEvent(SF, B, a.ch, { type: 'bandage', kind: 'heal' }); assert.match(ask(w, a, k, 'BD1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'bandage', kind: 'heal' }); assert.equal(ask(w, a, k, 'BD1', 'claim'), null); assert.equal(q(a, 'BD1').s, 'done');
    assert.match(ask(w, a, k, 'BD1', 'claim')!, /done and paid/); }
  /* A Lesson Paid For: Sister Ilse's work counts a lesson bought (here the event itself: the lesson path is the trainers' own test) */
  { const { a, k } = beside(w, 'Wren4', 'Sister Ilse');
    assert.match(ask(w, a, k, 'BD1', 'accept')!, /no such work/, 'Brother Cael\'s work is not Sister Ilse\'s');
    assert.equal(ask(w, a, k, 'LS1', 'accept'), null);
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'trade', op: 'buy' }), [], 'a purchase is not a lesson');
    questEvent(SF, B, a.ch, { type: 'trade', op: 'train', skill: 'healing' }); assert.equal(ask(w, a, k, 'LS1', 'claim'), null); assert.equal(q(a, 'LS1').s, 'done'); }
  assert.ok(out.length > 0);
});

test('starter lessons, batch 2: a spell cast, a hare tamed, war then peace, and a word with Brother Cael', () => {
  const { w } = world();
  { const { a, k } = beside(w, 'Wren5', 'Magister Vell Arrant'); a.ch.skills.magery = { v: 120 }; a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'MG1', 'accept'), null); assert.ok(SF.count(a.ch.pack, 'garlic') >= 1, 'reagents for the first book');
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'tame', mon: 'hare' }), [], 'a tamed hare is not a spell');
    questEvent(SF, B, a.ch, { type: 'cast', spell: 'magery.04' }); const n0 = ['black_pearl', 'nightshade'].map(i => SF.count(a.ch.pack, i)); assert.equal(ask(w, a, k, 'MG1', 'claim'), null); assert.equal(q(a, 'MG1').s, 'done');
    assert.deepEqual(['black_pearl', 'nightshade'].map((i, j) => SF.count(a.ch.pack, i) - n0[j]), [10, 10], 'ten more Arcane Arrows: a new mage ran out of money for them within 35 minutes (2026-12-31)'); }
  { const { a, k } = beside(w, 'Wren6', 'Rolf Tanager');
    assert.equal(ask(w, a, k, 'TM1', 'accept'), null);
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'tame', mon: 'bear' }), [], 'only a hare or a rat');
    questEvent(SF, B, a.ch, { type: 'tame', mon: 'hare' }); assert.equal(ask(w, a, k, 'TM1', 'claim'), null); assert.equal(q(a, 'TM1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren7', 'Sergeant-at-arms Roderic Hale');
    assert.equal(ask(w, a, k, 'WM1', 'accept'), null); assert.equal(ask(w, a, k, 'LW1', 'accept'), null);
    assert.equal(w.setWar('Wren7', true), null); assert.equal(q(a, 'WM1').p[0], 1); assert.match(ask(w, a, k, 'WM1', 'claim')!, /not finished/);
    assert.equal(w.setWar('Wren7', false), null); assert.equal(ask(w, a, k, 'WM1', 'claim'), null); assert.equal(q(a, 'WM1').s, 'done');
    assert.match(ask(w, a, k, 'LW1', 'claim')!, /not finished/);
    const ck = keeper(w, 'Brother Cael')!; a.s.x = ck.s.x; a.s.y = ck.s.y + 1.2; assert.equal(w.counter('Wren7', { op: 'open', at: ck.nid }), null);
    a.s.x = k.s.x; a.s.y = k.s.y + 1.2;
    assert.equal(ask(w, a, k, 'LW1', 'claim'), null); assert.equal(q(a, 'LW1').s, 'done'); }
});

test('starter lessons, batch 3: logs felled, fish landed, a fire lit and a camp made, a hiding that worked', () => {
  const { w } = world();
  { const { a, k } = beside(w, 'Wren8', 'Edwin Hartwood'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'TJ1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'hatchet'), 1, 'a hatchet to chop with');
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 3, x: 0, y: 0 }), [], 'ore is not timber');
    questEvent(SF, B, a.ch, { type: 'harvest', skill: 'lumberjacking', mat: null, qty: 2, x: 1, y: 1 }); assert.match(ask(w, a, k, 'TJ1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'harvest', skill: 'lumberjacking', mat: null, qty: 1, x: 1, y: 1 }); assert.equal(ask(w, a, k, 'TJ1', 'claim'), null); assert.equal(q(a, 'TJ1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren9', 'Dunstan Reel'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'FS1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'rod'), 1);
    questEvent(SF, B, a.ch, { type: 'harvest', skill: 'fishing', mat: null, qty: 1, x: 1, y: 1 }); assert.match(ask(w, a, k, 'FS1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'harvest', skill: 'fishing', mat: null, qty: 1, x: 1, y: 1 }); assert.equal(ask(w, a, k, 'FS1', 'claim'), null); assert.equal(q(a, 'FS1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren10', 'Wendel Crane'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'CF1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'kindling'), 4); assert.equal(SF.count(a.ch.pack, 'bedroll'), 1);
    questEvent(SF, B, a.ch, { type: 'camp', op: 'lit' }); assert.match(ask(w, a, k, 'CF1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'camp', op: 'made' }); assert.equal(ask(w, a, k, 'CF1', 'claim'), null); assert.equal(q(a, 'CF1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren11', 'Nell Cutter');
    assert.equal(ask(w, a, k, 'HD1', 'accept'), null); assert.match(ask(w, a, k, 'HD1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'hide' }); assert.equal(ask(w, a, k, 'HD1', 'claim'), null); assert.equal(q(a, 'HD1').s, 'done'); }
  /* Stage 7 starter lessons, batch 4: a crook at the bench, a fish on the fire, a bank note, the stable, a mended piece */
  { const { a, k } = beside(w, 'Wren12', 'Edwin Hartwood'); a.ch.pack.items.length = 0;
    assert.match(ask(w, a, k, 'CR1', 'accept')!, /Finish/, 'after Timber for the Hearth'); (a.ch as any).quests.TJ1 = { s: 'done', p: [0] };
    assert.equal(ask(w, a, k, 'CR1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'pine'), 6, 'logs to work, enough for a failed try or two'); assert.ok(SF.count(a.ch.pack, 'knife') >= 1 || a.ch.equip?.weapon?.id === 'knife');
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'make', out: 'buckler', mat: null, qty: 1, anvil: false }), [], 'another piece is not a crook');
    questEvent(SF, B, a.ch, { type: 'make', out: 'crook', mat: null, qty: 1, anvil: false }); assert.equal(ask(w, a, k, 'CR1', 'claim'), null); assert.equal(q(a, 'CR1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren13', 'Dunstan Reel'); a.ch.pack.items.length = 0; (a.ch as any).quests.FS1 = { s: 'done', p: [2] };
    assert.equal(ask(w, a, k, 'CK1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'fish'), 2); assert.equal(SF.count(a.ch.pack, 'kindling'), 2);
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'make', out: 'cookedmeat', mat: null, qty: 1, anvil: false }), [], 'meat is not fish');
    questEvent(SF, B, a.ch, { type: 'make', out: 'cookedfish', mat: null, qty: 1, anvil: false }); assert.equal(ask(w, a, k, 'CK1', 'claim'), null); assert.equal(q(a, 'CK1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren14', 'Aldous Penwright'); a.ch.pack.items.length = 0; (a.ch as any).quests.BK1 = { s: 'done', p: [1, 1] };
    assert.equal(ask(w, a, k, 'NT1', 'accept'), null);
    questEvent(SF, B, a.ch, { type: 'trade', op: 'cash' }); assert.match(ask(w, a, k, 'NT1', 'claim')!, /not finished/, 'both steps are needed');
    questEvent(SF, B, a.ch, { type: 'trade', op: 'note' }); assert.equal(ask(w, a, k, 'NT1', 'claim'), null); assert.equal(q(a, 'NT1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren15', 'Rolf Tanager'); a.ch.pack.items.length = 0; (a.ch as any).quests.TM1 = { s: 'done', p: [1] };
    assert.equal(ask(w, a, k, 'ST1', 'accept'), null); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'tame', mon: 'hare' }), [], 'taming is not stabling');
    questEvent(SF, B, a.ch, { type: 'stable', op: 'in' }); assert.match(ask(w, a, k, 'ST1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'stable', op: 'out' }); assert.equal(ask(w, a, k, 'ST1', 'claim'), null); assert.equal(q(a, 'ST1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren16', 'Tobias Ironhand'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'RP1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'repairkit'), 3, 'kits to mend with'); { const d = a.ch.pack.items.find((x: any) => x.id === 'dagger'); assert.ok(d && d.starter && d.cond < d.maxc, 'a worn, unsellable practice dagger'); } assert.match(ask(w, a, k, 'RP1', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'repair' }); assert.equal(ask(w, a, k, 'RP1', 'claim'), null); assert.equal(q(a, 'RP1').s, 'done'); }
  /* Stage 8 starter lessons, batch 5: gates and boats, the notice board and escorts, parties, guilds, house land, hired vendors, Help */
  { const { a, k } = beside(w, 'Wren17', 'Magister Vell Arrant'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'VY1', 'accept'), null); questEvent(SF, B, a.ch, { type: 'voyage', kind: 'gate' }); assert.match(ask(w, a, k, 'VY1', 'claim')!, /not finished/, 'there and back');
    questEvent(SF, B, a.ch, { type: 'voyage', kind: 'ferry' }); assert.equal(ask(w, a, k, 'VY1', 'claim'), null); assert.equal(q(a, 'VY1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren18', 'Aldous Penwright'); a.ch.pack.items.length = 0;
    assert.match(ask(w, a, k, 'NB1', 'accept')!, /Finish/, 'after A Safe Place for Gold'); (a.ch as any).quests.BK1 = { s: 'done', p: [1, 1] };
    assert.equal(ask(w, a, k, 'NB1', 'accept'), null); questEvent(SF, B, a.ch, { type: 'board', op: 'pin' }); assert.equal(ask(w, a, k, 'NB1', 'claim'), null);
    assert.equal(ask(w, a, k, 'ES1', 'accept'), null); questEvent(SF, B, a.ch, { type: 'escort', op: 'done' }); assert.match(ask(w, a, k, 'ES1', 'claim')!, /not finished/, 'taken on and brought home');
    questEvent(SF, B, a.ch, { type: 'escort', op: 'take' }); assert.equal(ask(w, a, k, 'ES1', 'claim'), null); assert.equal(q(a, 'ES1').s, 'done');
    assert.equal(ask(w, a, k, 'GD1', 'accept'), null); assert.equal(w.guild(a.characterId, { op: 'dir' } as any), null, 'anyone may read the roll'); assert.equal(ask(w, a, k, 'GD1', 'claim'), null, 'the roll read counts'); assert.equal(q(a, 'GD1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren19', 'Sergeant-at-arms Roderic Hale'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'PT1', 'accept'), null); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'guild', op: 'join' }), [], 'a guild is not a party');
    questEvent(SF, B, a.ch, { type: 'party', op: 'join' }); assert.equal(ask(w, a, k, 'PT1', 'claim'), null); assert.equal(q(a, 'PT1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren20', 'Edwin Hartwood'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'HS1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'survey_rod'), 1, 'a rod to survey with');
    questEvent(SF, B, a.ch, { type: 'house', op: 'survey', ok: false }); assert.match(ask(w, a, k, 'HS1', 'claim')!, /not finished/, 'refused land is a lesson, not the end');
    questEvent(SF, B, a.ch, { type: 'house', op: 'survey', ok: true }); assert.equal(ask(w, a, k, 'HS1', 'claim'), null); assert.equal(q(a, 'HS1').s, 'done'); }
  /* Stage 9 road quests, batch 6: mid-level work in Mynoc, Vespar, Brackenwold, Moonglen and the outer fields */
  { const { a, k } = beside(w, 'Wren30', 'Brega, forgemistress', rec('mining', 'mynoc')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'MY1', 'accept'), null); assert.ok(SF.count(a.ch.pack, 'pickaxe') >= 1 || a.ch.equip?.weapon?.id === 'pickaxe', 'a pick to dig with');
    assert.deepEqual(questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'copper', qty: 6, x: 1, y: 1 }), [], 'only iron counts');
    questEvent(SF, B, a.ch, { type: 'harvest', skill: 'mining', mat: 'iron', qty: 6, x: 1, y: 1 }); questEvent(SF, B, a.ch, { type: 'smelt', out: 'ironbar', mat: 'iron', qty: 3, anvil: false });
    assert.match(ask(w, a, k, 'MY1', 'claim')!, /not finished/, 'the bars are still to be handed over');
    a.ch.pack.items.push(SF.newItem('ironbar', 3)); assert.equal(ask(w, a, k, 'MY1', 'claim'), null); assert.equal(q(a, 'MY1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'ironbar'), 0, 'the bars leave the pack'); }
  { const { a, k } = beside(w, 'Wren31', 'Tollin, mine stores', rec('tactics', 'mynoc')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'MY2', 'accept'), null); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'kill', mon: 'rat', practice: null, wskill: 'swordsmanship', ranged: false }), [], 'a rat is not a ratman');
    for (let i = 0; i < 2; i++) questEvent(SF, B, a.ch, { type: 'kill', mon: 'ratman', practice: null, wskill: 'swordsmanship', ranged: false }); assert.match(ask(w, a, k, 'MY2', 'claim')!, /not finished/);
    questEvent(SF, B, a.ch, { type: 'kill', mon: 'ratman', practice: null, wskill: 'swordsmanship', ranged: false }); assert.equal(ask(w, a, k, 'MY2', 'claim'), null); assert.equal(q(a, 'MY2').s, 'done'); assert.equal(SF.count(a.ch.pack, 'bandage'), 5, 'the reward'); }
  { const { a, k } = beside(w, 'Wren32', 'Bess Kettleby', rec('cooking', 'mynoc')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'MY3', 'accept'), null); questEvent(SF, B, a.ch, { type: 'make', out: 'cookedfish', mat: null, qty: 4, anvil: false }); assert.equal(q(a, 'MY3').p[0] || 0, 0, 'fish is not meat');
    questEvent(SF, B, a.ch, { type: 'make', out: 'cookedmeat', mat: null, qty: 4, anvil: false }); assert.match(ask(w, a, k, 'MY3', 'claim')!, /not finished/, 'the plates are still to be handed over');
    a.ch.pack.items.push(SF.newItem('cookedmeat', 4)); assert.equal(ask(w, a, k, 'MY3', 'claim'), null); assert.equal(q(a, 'MY3').s, 'done'); }
  { const { a, k } = beside(w, 'Wren33', 'Wat, stablehand', rec('animaltaming', 'mynoc')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'TM2', 'accept'), null); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'tame', mon: 'hare' }), [], 'a hare is not a horse');
    questEvent(SF, B, a.ch, { type: 'tame', mon: 'horse' }); assert.equal(ask(w, a, k, 'TM2', 'claim'), null); assert.equal(q(a, 'TM2').s, 'done');
    const v = beside(w, 'Wren34', 'Bree Holloway', rec('animaltaming', 'vespar')); v.a.ch.pack.items.length = 0;
    assert.match(ask(w, v.a, v.k, 'RD1', 'accept')!, /Finish/, 'after A Horse of Your Own'); (v.a.ch as any).quests.TM2 = { s: 'done', p: [1] };
    assert.equal(ask(w, v.a, v.k, 'RD1', 'accept'), null); questEvent(SF, B, v.a.ch, { type: 'stable', op: 'in' }); assert.match(ask(w, v.a, v.k, 'RD1', 'claim')!, /not finished/, 'mounted and boarded');
    questEvent(SF, B, v.a.ch, { type: 'ride', op: 'up' }); assert.equal(ask(w, v.a, v.k, 'RD1', 'claim'), null); assert.equal(q(v.a, 'RD1').s, 'done');
    delete (v.a.ch as any).quests.RD1; v.a.pets = [{ id: 'h', type: 'horse', rd: 1 }] as any; assert.equal(ask(w, v.a, v.k, 'RD1', 'accept'), null); assert.equal(q(v.a, 'RD1').p[0], 1, 'the horse you came on counts');
    delete (v.a.ch as any).quests.RD1; v.a.pets = []; assert.equal(ask(w, v.a, v.k, 'RD1', 'accept'), null); assert.ok(!q(v.a, 'RD1').p[0], 'on foot it is still to be ridden'); }
  { const { a, k } = beside(w, 'Wren35', 'Adda, supplies', rec('swordsmanship', 'vespar')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'VS1', 'accept'), null); questEvent(SF, B, a.ch, { type: 'voyage', kind: 'boat', to: 'the Royal Docks' }); assert.equal(q(a, 'VS1').p[0] || 0, 0, 'the wrong boat is not the way to Moonglen');
    questEvent(SF, B, a.ch, { type: 'voyage', kind: 'boat', to: 'Moonglen' }); assert.equal(q(a, 'VS1').p[0], 1); assert.match(ask(w, a, k, 'VS1', 'claim')!, /not finished/, 'and a word with Sela');
    questEvent(SF, B, a.ch, { type: 'talk', npc: 'Sela, college bank' }); assert.equal(ask(w, a, k, 'VS1', 'claim'), null); assert.equal(q(a, 'VS1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren36', 'Merrin, tailor', rec('tailoring', 'vespar')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'VS2', 'accept'), null); assert.ok(SF.count(a.ch.pack, 'sewkit') >= 1, 'a sewing kit to cut with');
    questEvent(SF, B, a.ch, { type: 'make', out: 'bandage', mat: null, qty: 10, anvil: false }); a.ch.pack.items.push(SF.newItem('bandage', 10));
    assert.equal(ask(w, a, k, 'VS2', 'claim'), null); assert.equal(q(a, 'VS2').s, 'done'); assert.equal(SF.count(a.ch.pack, 'bandage'), 5, 'five handed over, five kept'); }
  { const { a, k } = beside(w, 'Wren37', 'Brother Lune', rec('tactics', 'vespar')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'VS3', 'accept'), null); for (let i = 0; i < 3; i++) questEvent(SF, B, a.ch, { type: 'kill', mon: 'skeleton', practice: null, wskill: 'macefighting', ranged: false });
    assert.match(ask(w, a, k, 'VS3', 'claim')!, /not finished/); questEvent(SF, B, a.ch, { type: 'kill', mon: 'skeleton', practice: null, wskill: 'macefighting', ranged: false });
    assert.equal(ask(w, a, k, 'VS3', 'claim'), null); assert.equal(q(a, 'VS3').s, 'done'); }
  { const { a, k } = beside(w, 'Wren38', 'Ash, fletcher', rec('bowcraft', 'skara')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'BR1', 'accept'), null); questEvent(SF, B, a.ch, { type: 'make', out: 'arrow', mat: null, qty: 20, anvil: false }); a.ch.pack.items.push(SF.newItem('arrow', 20));
    assert.equal(ask(w, a, k, 'BR1', 'claim'), null); assert.equal(q(a, 'BR1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'arrow'), 5, 'fifteen handed over, five kept'); }
  { const { a, k } = beside(w, 'Wren39', 'Magister Orrin', rec('magery', 'moonglen')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'ML1', 'accept'), null); for (let i = 0; i < 3; i++) questEvent(SF, B, a.ch, { type: 'cast', spell: 'magery.1' });
    assert.match(ask(w, a, k, 'ML1', 'claim')!, /not finished/, 'the lamp-keeper is still to be heard'); questEvent(SF, B, a.ch, { type: 'talk', npc: 'Astronomer Iska' });
    const n0 = SF.count(a.ch.pack, 'black_pearl'); assert.equal(ask(w, a, k, 'ML1', 'claim'), null); assert.equal(q(a, 'ML1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'black_pearl') - n0, 20, 'its own ten, and the ten every quest pays a mage'); }
  for (const [name, magery, want] of [['Wren43', 300, 10], ['Wren44', 200, 0]] as const) {   // reagents from every quest with Magery 30 (owner, 2026-12-31): a fighter's errand too, once, and none below 30
    const { a, k } = beside(w, name, 'Sergeant-at-arms Roderic Hale', rec('tactics')); a.ch.pack.items.length = 0; a.ch.skills.magery.v = magery;
    assert.equal(ask(w, a, k, 'FT1', 'accept'), null); for (let i = 0; i < 3; i++) questEvent(SF, B, a.ch, { type: 'kill', mon: 'footpad', practice: null, wskill: 'swordsmanship', ranged: false });
    assert.equal(ask(w, a, k, 'FT1', 'claim'), null); assert.deepEqual(['black_pearl', 'nightshade', 'bandage'].map(i => SF.count(a.ch.pack, i)), [want, want, 5]);
    assert.ok(ask(w, a, k, 'FT1', 'claim')); assert.ok(ask(w, a, k, 'FT1', 'accept')); assert.equal(SF.count(a.ch.pack, 'black_pearl'), want, 'paid once'); }
  /* a mage's first eight errands pay 100 gold more (2027-01-02); the market rats nobody gives neither pay it nor count, and below Magery 30 nobody gets it */
  for (const [magery, before, want] of [[300, 0, 100], [300, 7, 100], [300, 8, 0], [299, 0, 0]] as const) {
    const ids = [...B.byId.values()].filter(d => !d.auto && d.id !== 'FT1').slice(0, before).map(d => d.id), ch: any = { skills: { magery: { v: magery } }, quests: { RM1: { s: 'done', p: [] }, RM2: { s: 'done', p: [] }, FT1: { s: 'active', p: [] } } };
    for (const id of ids) ch.quests[id] = { s: 'done', p: [] };
    const auto = (id: string) => !!B.byId.get(id)?.auto; assert.equal(SF.questGold(ch, 30, ch.quests, 'FT1', auto), 30 + want, `Magery ${magery / 10}, ${before} done`); assert.equal(SF.questGold(ch, 15, ch.quests, 'RM1', auto), 15); }
  for (const [name, magery, more] of [['Wren45', 300, 100], ['Wren46', 200, 0]] as const) {   // and through the giver: the gold in the purse, and the words
    const { a, k } = beside(w, name, 'Sergeant-at-arms Roderic Hale', rec('tactics')); a.ch.pack.items.length = 0; a.ch.skills.magery.v = magery; const d = B.byId.get('FT1')!;
    assert.equal(ask(w, a, k, 'FT1', 'accept'), null); for (let i = 0; i < 3; i++) questEvent(SF, B, a.ch, { type: 'kill', mon: 'footpad', practice: null, wskill: 'swordsmanship', ranged: false });
    assert.equal(ask(w, a, k, 'FT1', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), d.reward.gold + more); }
  { const { a, k } = beside(w, 'Wren40', 'Sergeant-at-arms Roderic Hale', rec('tactics')); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'FT1', 'accept'), null, 'open without the sword drills, so an archer may take it'); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'kill', mon: 'bandit', practice: null, wskill: 'swordsmanship', ranged: false }), [], 'a bandit is not a footpad');
    for (let i = 0; i < 3; i++) questEvent(SF, B, a.ch, { type: 'kill', mon: 'footpad', practice: null, wskill: 'swordsmanship', ranged: i === 2 });
    assert.equal(ask(w, a, k, 'FT1', 'claim'), null); assert.equal(q(a, 'FT1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'bandage'), 5); }
  { const { a, k } = beside(w, 'Wren41', 'Magister Orrin', rec('swordsmanship', 'moonglen')); assert.match(ask(w, a, k, 'ML1', 'accept')!, /Needs Magery 20/, 'mid-level work asks for a skill first'); }
  { const { a, k } = beside(w, 'Wren21', 'Hal Brightwater'); a.ch.pack.items.length = 0; (a.ch as any).quests.FP1 = { s: 'done', p: [1, 1] };
    assert.equal(ask(w, a, k, 'VD1', 'accept'), null); assert.deepEqual(questEvent(SF, B, a.ch, { type: 'trade', op: 'buy' }), [], 'a shop is not a hired vendor');
    questEvent(SF, B, a.ch, { type: 'vendor', op: 'buy' }); assert.equal(ask(w, a, k, 'VD1', 'claim'), null); assert.equal(q(a, 'VD1').s, 'done'); }
  { const { a, k } = beside(w, 'Wren22', 'Wendel Crane'); a.ch.pack.items.length = 0;
    assert.equal(ask(w, a, k, 'HL1', 'accept'), null); w.helpOpened(a.characterId); assert.equal(ask(w, a, k, 'HL1', 'claim'), null, 'the Help page opened counts'); assert.equal(q(a, 'HL1').s, 'done'); }
});

test('Hearthwake: the calendar window crosses the new year, and a Game Master forces it on or off', () => {
  const d = (s: string) => new Date(s + 'T12:00:00Z');
  assert.equal(HW.inWindow(d('2026-12-17')), false); assert.equal(HW.inWindow(d('2026-12-18')), true); assert.equal(HW.inWindow(d('2026-12-25')), true);
  assert.equal(HW.inWindow(d('2027-01-01')), true); assert.equal(HW.inWindow(d('2027-01-06')), true); assert.equal(HW.inWindow(d('2027-01-07')), false); assert.equal(HW.inWindow(d('2027-07-01')), false);
  assert.equal(HW.on(d('2026-12-11'), 'on'), true); assert.equal(HW.on(d('2026-12-25'), 'off'), false); assert.equal(HW.on(d('2026-12-25'), 'nonsense'), true, 'an unknown mode is auto');
  assert.equal(HW.cleanMode('ON'), 'auto', 'modes are exact'); assert.equal(HW.inWindow(NaN), false);
});

test('Hearthwake: Maud Ashgrove’s errands online only while the feast runs; logs leave the pack, three greetings, two restless dead, the star once', () => {
  const { w, ledger } = world();
  const { a, k } = beside(w, 'Holly', 'Maud Ashgrove'); a.ch.pack.items.length = 0;
  assert.deepEqual(questsAt(B, k.post), ['HW1', 'HW2', 'HW3']);
  assert.ok(B.D.quests.filter(d => d.id.startsWith('HW')).every(d => d.season === HW.ID), 'the build marks them seasonal');
  w.setHearthwake('off'); assert.match(ask(w, a, k, 'HW1', 'accept')!, /Hearthwake is over/); assert.equal(a.ch.quests.HW1, undefined);
  assert.equal(w.setHearthwake('bogus'), 'auto'); w.setHearthwake('on'); assert.equal(w.hearthwakeOn(), true);
  assert.match(ask(w, a, k, 'HW2', 'accept')!, /Finish Logs for the Long Night first/);
  assert.equal(ask(w, a, k, 'HW1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'hatchet'), 1, 'a hatchet comes with it');
  assert.match(ask(w, a, k, 'HW1', 'claim')!, /not finished/);
  SF.addItem(a.ch.pack, SF.newItem('pine', 5)); const g0 = SF.count(a.ch.pack, 'gold'); ledger.takeCharacter('Holly');
  assert.equal(ask(w, a, k, 'HW1', 'claim'), null); assert.equal(q(a, 'HW1').s, 'done'); assert.equal(SF.count(a.ch.pack, 'pine'), 1, 'four logs handed over');
  assert.equal(SF.count(a.ch.pack, 'gold') - g0, 15);
  const [e] = ledger.takeCharacter('Holly'); assert.equal(e.category, 'quest'); assert.equal(e.gold, 15); assert.equal(e.detail.quest, 'HW1');
  assert.ok(e.items.some((m: any) => m.def === 'pine' && m.qty === 4 && m.from === 'Holly'), 'the logs leave the pack in the journal');
  assert.equal(ask(w, a, k, 'HW2', 'accept'), null);
  w.setHearthwake('off');   // the feast ends: work already taken still counts and pays
  for (const who of ['Brother Cael', 'Hal Brightwater', 'Aldous Penwright']) { const ck = keeper(w, who)!; a.s.x = ck.s.x; a.s.y = ck.s.y + 1.2; assert.equal(w.counter('Holly', { op: 'open', at: ck.nid }), null); }
  assert.deepEqual(q(a, 'HW2').p, [1, 1, 1]); a.s.x = k.s.x; a.s.y = k.s.y + 1.2;
  const m0 = SF.count(a.ch.pack, 'cookedmeat'); assert.equal(ask(w, a, k, 'HW2', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'cookedmeat') - m0, 2);
  assert.match(ask(w, a, k, 'HW3', 'accept')!, /Hearthwake is over/, 'nothing new is taken once it ends');
  w.setHearthwake('on'); assert.equal(ask(w, a, k, 'HW3', 'accept'), null);
  assert.deepEqual(questEvent(SF, B, a.ch, { type: 'kill', mon: 'hare', practice: null, wskill: 'swordsmanship', ranged: false }), [], 'a hare is not the restless dead');
  questEvent(SF, B, a.ch, { type: 'kill', mon: 'skeleton', practice: null, wskill: 'swordsmanship', ranged: false }); assert.match(ask(w, a, k, 'HW3', 'claim')!, /not finished/);
  questEvent(SF, B, a.ch, { type: 'kill', mon: 'ghoul', practice: null, wskill: 'archery', ranged: true });
  assert.equal(ask(w, a, k, 'HW3', 'claim'), null); assert.equal(q(a, 'HW3').s, 'done'); assert.equal(SF.count(a.ch.pack, HW.KEEPSAKE), 1, 'the Hearthwake star');
  assert.match(ask(w, a, k, 'HW3', 'claim')!, /done and paid/); assert.equal(SF.count(a.ch.pack, HW.KEEPSAKE), 1, 'once');
  assert.equal(SF.PRICES[HW.KEEPSAKE], undefined, 'no counter buys the keepsake: it is never a gold source');
});

/* ---------- MP-05-10c: A Light for the Quay ---------- */
test('A Light for the Quay: Brann gives a wick (and spares), your own crab at the beacon, the wick lights it, 40 gold and 5 bandages once', () => {
  const brann = ECO.posts.find(p => p.role === 'quaywarden')!; assert.equal(brann.kind, 'quest'); assert.deepEqual(questsAt(B, brann), ['LQ1']);
  const bc = B.D.beacon!, crab = B.D.practice.find(x => x.key === 'crab')!; assert.ok(bc && crab);
  assert.equal(crab.q, 'LQ1'); assert.equal(crab.type, 'wreckcrab'); assert.equal(SF.ITEMS.wick.n, 'Dry wick', 'the server knows the wick');
  const { w, out, p, ledger } = world(); const { a, k } = beside(w, 'Wren', 'Quaywarden Brann');
  assert.match(ask(w, a, k, 'LQ1', 'claim')!, /not taken that work/);
  assert.match(ask(w, a, k, 'LQ1', 'more')!, /nothing more/);
  assert.equal(ask(w, a, k, 'LQ1', 'accept'), null); assert.equal(SF.count(a.ch.pack, 'wick'), 1, 'a dry wick');
  assert.ok(quests(out, a).some(m => m.ph === 'accepted' && m.id === 'LQ1'));
  assert.match(ask(w, a, k, 'LQ1', 'more')!, /nothing more/, 'no spare while you hold one');
  const wick = () => a.ch.pack.items.find((i: any) => i.id === 'wick');
  /* a lost wick is replaced, as often as needed */
  for (let i = 0; i < 2; i++) { a.ch.pack.items.splice(a.ch.pack.items.indexOf(wick()), 1); assert.equal(ask(w, a, k, 'LQ1', 'more'), null); assert.equal(SF.count(a.ch.pack, 'wick'), 1); }
  /* away from the beacon the wick does nothing */
  assert.match(w.item('Wren', { op: 'use', item: wick().sid })!, /Take it there/);
  /* near the crab's spot it rises for you, on the headland's protected ground; at the beacon the crab must go first */
  const at = COL.nearestStand(T.world, bc.x + 1.2, bc.y, 3)!; a.s.x = at.x; a.s.y = at.y;
  assert.match(w.item('Wren', { op: 'use', item: wick().sid })!, /Defeat it first/);
  ticks(w, 1.2); const crabs = [...p.creatures].filter(c => c.practice && c.practice.key === 'crab'); assert.equal(crabs.length, 1, 'your wreck crab');
  assert.equal(crabs[0].practice!.owner, 'Wren'); assert.equal(crabs[0].max, crab.hp); assert.equal(w.enterPayload(crabs[0]).name, 'wreck crab');
  (w as any).crng = () => .01; a.war = true;
  const c = crabs[0]; for (let i = 0; i < 600 && !c.dead; i++) { a.armed = c.nid; a.sw.ready = true; a.sw.t = -1e9; c.s.x = a.s.x + .6; c.s.y = a.s.y; w.step(); }
  assert.ok(c.dead, 'the crab is down'); assert.equal(q(a, 'LQ1').p[0], 1);
  assert.ok(quests(out, a).some(m => m.ph === 'step' && m.id === 'LQ1' && m.i === 0 && m.done));
  ticks(w, crab.every + 1.2); assert.equal([...p.creatures].filter(c2 => c2.practice && !c2.dead).length, 0, 'no second crab');
  /* the wick lights the beacon, used up, in one journaled write */
  a.s.x = at.x; a.s.y = at.y; const sid = wick().sid;
  assert.equal(w.item('Wren', { op: 'use', item: sid }), null); assert.equal(SF.count(a.ch.pack, 'wick'), 0); assert.equal(q(a, 'LQ1').p[1], 1);
  assert.ok(quests(out, a).some(m => m.ph === 'step' && m.id === 'LQ1' && m.i === 1 && m.ready));
  assert.ok(ledger.takeCharacter('Wren').some((r: any) => r.op === 'item.use' && r.items.some((m: any) => m.def === 'wick' && m.sid === sid)), 'the wick is journaled');
  /* the reward, once */
  a.s.x = k.s.x; a.s.y = k.s.y + 1.2; assert.match(ask(w, a, k, 'LQ1', 'more')!, /nothing more/, 'no wick once it burns');
  const g0 = SF.count(a.ch.pack, 'gold'), b0 = SF.count(a.ch.pack, 'bandage');
  assert.equal(ask(w, a, k, 'LQ1', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 40); assert.equal(SF.count(a.ch.pack, 'bandage'), b0 + 5);
  assert.equal(q(a, 'LQ1').s, 'done'); assert.match(quests(out, a).find(m => m.ph === 'done')!.msg, /40 gold and 5 bandages/);
  assert.match(ask(w, a, k, 'LQ1', 'claim')!, /done and paid/);
  a.ch.pack.items.push(Object.assign(SF.newItem('wick', 1), { sid: '00000000-0000-4000-8000-00000000beac' })); a.s.x = at.x; a.s.y = at.y;
  assert.match(w.item('Wren', { op: 'use', item: '00000000-0000-4000-8000-00000000beac' })!, /burns bright/);
});

test('A Light for the Quay: a spell on your own crab counts; another character’s crab is not yours', () => {
  const { w, p } = world(); const { a, k } = beside(w, 'Wren', 'Quaywarden Brann'); const o = beside(w, 'Other', 'Quaywarden Brann').a;
  assert.equal(ask(w, a, k, 'LQ1', 'accept'), null);
  const bc = B.D.beacon!, at = COL.nearestStand(T.world, bc.x + 1.2, bc.y, 3)!; a.s.x = at.x; a.s.y = at.y; o.s.x = at.x; o.s.y = at.y + .4;
  ticks(w, 1.2); assert.equal([...p.creatures].filter(c => c.practice).length, 1, 'only the one on the errand gets a crab');
  const c = [...p.creatures].find(c2 => c2.practice)!;
  (w as any).spellOnCreature(o, SF.MAGERY.SPELL['magery.05'], p, c, 999, 100, 0); assert.ok(c.dead);
  assert.equal(q(a, 'LQ1').p[0] || 0, 0, 'not by another hand');
  ticks(w, 12); const c2 = [...p.creatures].find(x => x.practice && !x.dead)!; assert.ok(c2, 'it comes back');
  (w as any).spellOnCreature(a, SF.MAGERY.SPELL['magery.05'], p, c2, 999, 100, 0); assert.ok(c2.dead);
  assert.equal(q(a, 'LQ1').p[0], 1, 'your spell counts');
});

/* ---------- PL-09-01: the court of Abeerdoom online, and where the givers stand ---------- */
test('Lord Scottish holds court online: the audience is counted and kept, the court rises at six, and he keeps no shop', () => {
  for (const [who, role] of [['Lord Scottish', 'king'], ['Chamberlain Aldric Vane', 'chamberlain'], ['Osric Ashby', 'clerk'], ['Mother Hildreth', 'priest'], ['Customs-reeve Helga Marr', 'customs'], ['Harbourmaster Teague Dunmore', 'harbour'], ['Herald Wyn Colbert', 'herald']]) {
    const p = ECO.posts.find(x => x.name.startsWith(who))!; assert.ok(p, who + ' keeps a post'); assert.equal(p.kind, 'talk'); assert.equal(p.role, role); assert.equal(p.town, 'abeerdoom');
  }
  const { w, out } = world(); const { a, k } = beside(w, 'Wren', 'Lord Scottish'); let hour = 12; (w as any).clockInfo = () => ({ hour, dayMinutes: 48, period: 'day' });
  const open = () => { assert.equal(w.counter('Wren', { op: 'open', at: k.nid }), null); return [...out].reverse().find(m => m[0] === a && m[1] === 'counter')![2]; };
  hour = 20; a.dirty = false; const v = open(); assert.equal(v.kind, 'talk'); assert.equal(v.aud, 1); assert.equal(v.stock, undefined); assert.equal(a.dirty, true, 'the audience is saved');   // a newcomer is heard at any hour
  assert.equal(open().aud, 0, 'the court has risen for anyone already received'); assert.equal((a.ch.quests as any).COURT.p[0], 1); hour = 9;
  assert.equal(open().aud, 2); assert.equal(open().aud, 3); a.dirty = false; assert.equal(open().aud, 3); assert.equal(a.dirty, false, 'nothing more to save');
  assert.deepEqual(cleanQuests(B, JSON.parse(JSON.stringify(a.ch.quests))), { COURT: { s: 'done', p: [3] } }, 'kept over a login');
  assert.deepEqual(cleanQuests(B, { COURT: { s: 'done', p: [1e9] } }), { COURT: { s: 'done', p: [3] } }); assert.deepEqual(cleanQuests(B, { COURT: { s: 'done', p: ['x'] } }), {}); assert.deepEqual(cleanQuests(B, { COURT: null }), {});
  for (const op of ['buy', 'sell', 'deposit', 'withdraw', 'train', 'repair'] as const) assert.ok(w.counter('Wren', { op, at: k.nid, itemDef: 'dagger', skill: 'magery', qty: 1 } as any), op + ' is refused');
  const c = beside(w, 'Ash', 'Chamberlain Aldric Vane'); assert.equal(w.counter('Ash', { op: 'open', at: c.k.nid }), null); assert.equal([...out].reverse().find(m => m[0] === c.a && m[1] === 'counter')![2].aud, undefined);
  assert.deepEqual(c.a.ch.quests, {}, 'only the king grants audiences');
  a.ghost = true; assert.match(w.counter('Wren', { op: 'open', at: k.nid })!, /cannot see you/);
});

test('the welcome’s givers name a post for every quest, so the guide arrow never goes blank out of view', () => {
  const { w } = world(); const G = w.givers();
  for (const d of B.D.quests) if (!d.auto) assert.ok(G.some(g => g.role === d.npc && g.town === d.town && (!d.giver || g.name.startsWith(d.giver)) && g.x > 0 && g.y > 0), d.id);
  for (const n of ['Sela', 'Old Cray', 'Chamberlain']) assert.ok(G.some(g => g.name.startsWith(n) && g.x > 0), n + ' gives no work, but a step sends you there');
  assert.ok(G.length < 80, 'a short list');
});

test('the welcome’s teachers name someone for every skill a townsperson teaches, and never an outlaw or the watch', () => {
  const { w } = world(); const T = w.teachers(); assert.ok(T.length > 20 && T.length < 150, 'a short list: ' + T.length);
  assert.ok(T.every(t => ECO.trainers[t.role] && t.role !== 'outlaw' && t.role !== 'guard' && t.x > 0 && t.y > 0));
  for (const k of ['tinkering', 'blacksmithy', 'magery', 'animaltaming', 'healing', 'swordsmanship']) assert.ok(T.some(t => t.town === 'abeerdoom' && ECO.trainers[t.role].includes(k)), k);
});

test('a new character can fell the trees round Abeerdoom: common pine inside the starter grounds, the same as before past them', () => {
  const at = (x: number, y: number) => { const v = RES.layer[y * RES.W + x]; return (v & 3) === 2 ? v >> 2 : -1; }, gates = [[631.5, 990.5], [302.5, 1112.5], [362.5, 869.5]];
  const near: number[] = [0, 0, 0, 0], far: number[] = [0, 0, 0, 0];
  for (let y = 560; y < 1400; y++) for (let x = 20; x < 900; x++) { const t = at(x, y); if (t < 0) continue; const d = Math.min(...gates.map(g => Math.hypot(x - g[0], y - g[1]))); if (d < 229) near[t]++; else if (d > 231) far[t]++; }
  assert.ok(near[0] > 300, 'trees for a beginner: ' + near); assert.equal(near[1] + near[2], 0, 'none that needs Lumberjacking 30: ' + near); assert.equal(far[0], 0, 'past the starter grounds nothing changed: ' + far);
});

test('a healer at their post restores a ghost who walks up, but not a murderer', () => {
  const { w } = world(); const { a, k } = beside(w, 'Wisp', 'Sister Ilse'); assert.equal(k.post.role, 'healer');
  (w as any).die(a, 'a hound'); assert.equal(a.ghost, true);
  a.s.x = k.s.x + 6; assert.match(w.resurrect('Wisp', 'shrine')!, /shrine or a healer/);
  a.s.x = k.s.x; a.s.y = k.s.y + 1.2; const noto = (w as any).notoOf; (w as any).notoOf = () => 'murderer'; assert.match(w.resurrect('Wisp', 'shrine')!, /murderer/); assert.equal(a.ghost, true);
  (w as any).notoOf = noto; assert.equal(w.resurrect('Wisp', 'shrine'), null); assert.equal(a.ghost, false);
});

/* The Winter Ledger (game.js GQD WL1..WL6C): chapters in order, and the last is one of three for good (QuestDef.not, game.js gqShut) */
test('The Winter Ledger: each chapter waits for the one before, and the ending taken shuts the other two for good', () => {
  const ch: any = rec('swordsmanship'); ch.quests = {};
  const kill = (mon: string) => questEvent(SF, B, ch, { type: 'kill', mon, practice: null, wskill: 'swordsmanship', ranged: false });
  const talk = (npc: string) => questEvent(SF, B, ch, { type: 'talk', npc });
  const done = (id: string) => { const r = claim(SF, B, ch, id); assert.ok(r.ok, id + ': ' + JSON.stringify(r)); assert.equal(ch.quests[id].s, 'done'); return r; };
  const no = (id: string, why: RegExp) => { const r = accept(SF, B, ch, id, 1); assert.ok(!r.ok && why.test(r.reason), id + ': ' + JSON.stringify(r)); assert.equal(ch.quests[id], undefined); };
  no('WL2', /Finish The Winter Ledger: A Clerk’s Last Breath first/); no('WL6K', /Finish/);
  assert.ok(accept(SF, B, ch, 'WL1', 1).ok); talk('Aldous Penwright, West Bank banker'); kill('sentinel'); assert.equal(currentStep(SF, B, ch, 'WL1'), 1); kill('captain'); done('WL1');
  assert.ok(accept(SF, B, ch, 'WL2', 1).ok); kill('false_king'); talk('Astronomer Iska'); done('WL2');
  assert.ok(accept(SF, B, ch, 'WL3', 1).ok); kill('earth_elemental'); kill('earth_elemental'); kill('ogre'); assert.equal(ch.quests.WL3.p[0], 2, 'only the hill’s own count'); kill('earth_elemental'); talk('Bess Kettleby, publican'); done('WL3');
  const cures = SF.count(ch.pack, 'antidote'); assert.ok(accept(SF, B, ch, 'WL4', 1).ok); assert.equal(SF.count(ch.pack, 'antidote'), cures + 5, 'Quill gives antidotes (2026-12-27)'); kill('giant_serpent'); kill('giant_serpent'); assert.equal(currentStep(SF, B, ch, 'WL4'), 1, 'two serpents are enough'); talk('Old Cray, fishmonger'); done('WL4');
  assert.ok(accept(SF, B, ch, 'WL5', 1).ok); kill('pale_wraith'); assert.equal(ch.quests.WL5.p[0], 1); kill('pale_wraith'); assert.equal(ch.quests.WL5.p[0], 2, 'two wraiths are enough (four until 2026-12-26)'); talk('Maeve, innkeeper'); done('WL5');
  /* all three stand open until one is taken */
  for (const id of ['WL6K', 'WL6T', 'WL6C']) assert.deepEqual(B.byId.get(id)!.not!.slice().sort(), ['WL6K', 'WL6T', 'WL6C'].filter(x => x !== id).sort());
  assert.ok(accept(SF, B, ch, 'WL6T', 1).ok, 'the charter towns');
  no('WL6K', /gave your word elsewhere \(The Winter Ledger: Read at the Charter Hall\)/); no('WL6C', /gave your word elsewhere/);
  talk('Quill, Vespar banker'); talk('Maeve, innkeeper'); kill('tithe_acolyte'); kill('tithe_flayer'); for (let i = 0; i < 3; i++) questEvent(SF, B, ch, { type: 'bandage', kind: 'heal' });
  const r = done('WL6T'); assert.equal(r.ok && r.gold, 45);
  no('WL6K', /gave your word elsewhere/); no('WL6C', /gave your word elsewhere/);   // still shut once it is finished
  /* the other two endings, each on a character of its own */
  const k: any = rec('swordsmanship'); k.quests = { WL5: { s: 'done', p: [4, 1] } };
  assert.ok(accept(SF, B, k, 'WL6K', 1).ok); questEvent(SF, B, k, { type: 'talk', npc: 'Chamberlain Aldric Vane' }); for (const m of ['tithe_priest', 'tithe_acolyte', 'tithe_priest']) questEvent(SF, B, k, { type: 'kill', mon: m, practice: null, wskill: 'swordsmanship', ranged: false });
  const rk = claim(SF, B, k, 'WL6K'); assert.ok(rk.ok && rk.gold === 60, JSON.stringify(rk)); assert.ok(!accept(SF, B, k, 'WL6C', 1).ok);
  const c: any = rec('healing'); c.quests = { WL5: { s: 'done', p: [4, 1] } };
  assert.ok(accept(SF, B, c, 'WL6C', 1).ok); for (let i = 0; i < 3; i++) questEvent(SF, B, c, { type: 'hide' }); for (let i = 0; i < 4; i++) questEvent(SF, B, c, { type: 'bandage', kind: 'heal' });
  const rc = claim(SF, B, c, 'WL6C'); assert.ok(rc.ok && rc.gold === 20, JSON.stringify(rc)); assert.ok(!accept(SF, B, c, 'WL6T', 1).ok);
  /* the whole story pays a character at most 280 gold, once */
  const paid = (ids: string[]) => ids.reduce((a2, id) => a2 + B.byId.get(id)!.reward.gold, 0);
  assert.equal(paid(['WL1', 'WL2', 'WL3', 'WL4', 'WL5', 'WL6K']), 280); assert.ok(paid(['WL6T']) <= 60 && paid(['WL6C']) <= 60);
});
test('The Winter Ledger at the counters: the crown’s ending is taken at the West Bank, the Chamberlain hears it, and Tollin and Sister Ilse refuse the other two', () => {
  const { w } = world();
  const { a, k } = beside(w, 'Ledger', 'Aldous Penwright'); a.ch.quests = { WL5: { s: 'done', p: [4, 1] } };
  const at = (who: string) => { const o = keeper(w, who)!; assert.ok(o, who); a.s.x = o.s.x; a.s.y = o.s.y + 1.2; return o; };
  assert.equal(ask(w, a, k, 'WL6K', 'accept'), null); assert.equal(q(a, 'WL6K').s, 'active');
  assert.match(ask(w, a, at('Tollin'), 'WL6T', 'accept')!, /gave your word elsewhere \(The Winter Ledger: The Crown’s Leaf\)/);
  assert.match(ask(w, a, at('Sister Ilse'), 'WL6C', 'accept')!, /gave your word elsewhere/);
  assert.equal(a.ch.quests.WL6T, undefined); assert.equal(a.ch.quests.WL6C, undefined);
  const ck = at('Chamberlain Aldric Vane'); assert.equal(w.counter('Ledger', { op: 'open', at: ck.nid }), null); assert.equal(q(a, 'WL6K').p[0], 1, 'the Chamberlain has the leaf');
  for (const mon of ['tithe_high_priest', 'tithe_flayer']) questEvent(SF, B, a.ch, { type: 'kill', mon, practice: null, wskill: 'swordsmanship', ranged: false });
  at('Aldous Penwright'); const gold0 = SF.count(a.ch.pack, 'gold'); assert.equal(ask(w, a, k, 'WL6K', 'claim'), null);
  assert.equal(q(a, 'WL6K').s, 'done'); assert.equal(SF.count(a.ch.pack, 'gold') - gold0, 60);
  assert.match(ask(w, a, at('Tollin'), 'WL6T', 'accept')!, /gave your word elsewhere/);
});
test('A party member’s kill beside you counts for the Winter Ledger’s dungeon steps, and for nothing else', () => {
  const { w, p } = world(); const den = DATA.spawners.find((o: any) => o.type === 'sentinel')!, o = COL.nearestStand(T.world, den.x, den.y, 6)!;
  const [a, b, far, ghost, alone] = ['Ann', 'Bea', 'Far', 'Gus', 'Zed'].map(n => join(w, n, o.x, o.y));
  for (const m of [a, b, far, ghost, alone]) { m.ch.quests = { WL1: { s: 'active', p: [1, 0] }, DB1: { s: 'active', p: [0] } }; }
  for (const m of [b, far, ghost]) { (w as any).partyCds.clear(); assert.equal((a.known.add(m), w.party('Ann', { op: 'invite', nid: m.nid })), null); assert.equal(w.party(m.characterId, { op: 'accept' }), null); }
  far.s.x += 40; ghost.ghost = true;
  const blow = () => { const c = p.spawnAt(den.key, o.x, o.y) as any; assert.ok(c); c.ward = 0; c.hp = 1; (w as any).woundCreature(a, p, c, 5, 'proc'); assert.ok(c.dead); };
  blow(); const at = (m: any) => [q(m, 'WL1').p[1], q(m, 'DB1').p[0]];
  assert.deepEqual(at(a), [1, 1], 'the one who struck'); assert.deepEqual(at(b), [1, 0], 'beside the killer: the story moves, own-weapon work does not');
  assert.deepEqual([at(far), at(ghost), at(alone)], [[0, 0], [0, 0], [0, 0]], 'far off, a ghost, or no party: nothing');
  assert.equal(w.party('Bea', { op: 'leave' }), null); blow(); assert.deepEqual([at(a), at(b)], [[2, 2], [1, 0]], 'out of the party: no more');
});
test('Your pet’s kill beside you counts for the Winter Ledger’s dungeon steps, and where a quest asks for your own weapon it does not', () => {
  const { w, p } = world(); const den = DATA.spawners.find((o: any) => o.type === 'sentinel')!, o = COL.nearestStand(T.world, den.x, den.y, 6)!;
  const a = join(w, 'Tamer', o.x, o.y), b = join(w, 'Friend', o.x, o.y); for (const m of [a, b]) m.ch.quests = { WL1: { s: 'active', p: [1, 0] }, DB1: { s: 'active', p: [0] } };
  a.known.add(b); assert.equal(w.party('Tamer', { op: 'invite', nid: b.nid }), null); assert.equal(w.party('Friend', { op: 'accept' }), null);
  const bite = () => { const c = p.spawnAt(den.key, o.x, o.y) as any, wolf = p.spawnAt(den.key, o.x, o.y) as any; assert.ok(c && wolf); wolf.pet = { owner: 'Tamer', ownerName: 'Tamer' }; c.ward = 0; c.hp = 1; (w as any).petHits(wolf, c, { hit: true, dmg: 9 }); assert.ok(c.dead); wolf.pet = undefined; };
  const at = (m: any) => [q(m, 'WL1').p[1], q(m, 'DB1').p[0]];
  bite(); assert.deepEqual([at(a), at(b)], [[1, 0], [1, 0]], 'the owner, and the owner’s party');
  a.s.x += 40; bite(); assert.deepEqual([at(a), at(b)], [[1, 0], [1, 0]], 'a pet sent off alone earns nothing');
  a.s.x -= 40; a.ghost = true; bite(); assert.deepEqual(at(a), [1, 0], 'nor does a ghost’s');
});
test('The last blow by a spell counts for the Winter Ledger and not where a quest asks for your own weapon; a blade’s bleed and second hit count for both', () => {
  const { w, p } = world(); const den = DATA.spawners.find((o: any) => o.type === 'sentinel')!, o = COL.nearestStand(T.world, den.x, den.y, 6)!, a = join(w, 'Mage', o.x, o.y); a.ch.quests = { WL1: { s: 'active', p: [1, 0] }, DB1: { s: 'active', p: [0] } };
  const falls = (how: (c: any) => void) => { const c = p.spawnAt(den.key, o.x, o.y) as any; assert.ok(c); c.ward = 0; c.hp = 1; how(c); assert.ok(c.dead); };
  falls(c => (w as any).spellOnCreature(a, SF.MAGERY.SPELL['magery.05'], p, c, 999, 100, 0));
  assert.deepEqual([q(a, 'WL1').p[1], q(a, 'DB1').p[0]], [1, 0], 'a spell: the story moves, Salt Hanna’s own-weapon work does not');
  for (const [n, why] of [[1, 'bleed'], [2, 'proc']] as const) { falls(c => (w as any).woundCreature(a, p, c, 5, why)); assert.deepEqual([q(a, 'WL1').p[1], q(a, 'DB1').p[0]], [1 + n, n], why); }
});

/* The Cemetery Gate pays where the work is (2026-12-30). Only the blow that teaches the step finds the purse: a spell, an arrow or a pet
   leaves an empty body, and the skeleton rises again, so a purse there could be had every twenty seconds */
test('The Cemetery Gate: the purse is on the body for your own blade, once; a spell, a bleed or a bow finds none', () => {
  const { w, p } = world(), at = B.D.practice.find(x => x.key === 'grave')!; assert.deepEqual(at.loot, [{ id: 'gold', qty: 15 }]);
  const s = COL.nearestStand(T.world, at.x + 3, at.y, 5)!, a = join(w, 'Wren', s.x, s.y); a.war = true; (w as any).crng = () => .01; a.gh = GH.fresh();
  a.ch.quests = { BW1: { s: 'done', p: [0, 2] }, CG1: { s: 'active', p: [0] } }; const told: string[] = []; w.onErrand = (_i, id, what) => told.push(id + ':' + what);
  const sk = () => [...p.creatures].find(c => c.practice?.key === 'grave' && !c.dead), body = () => [...w.remains.values()].filter(r => r.name === 'restless skeleton remains').pop()!, wait = () => { a.hp = 60; ticks(w, at.every + 1.5); a.hp = 60; };
  ticks(w, 1.2); for (const why of ['spell', 'bleed']) { const c = sk()!; assert.ok(c, why); (w as any).woundCreature(a, p, c, 999, why); assert.ok(c.dead); assert.equal(body().cont.items.length, 0, why); assert.equal(q(a, 'CG1').p[0], 0); wait(); }
  const shot = sk()!; (w as any).resolveSwing(a, p, shot, { hit: true, dmg: 999, w: { skill: 'archery', ammo: 'arrow' }, learned: [], worn: [], broke: [] }, 'Bow'); assert.ok(shot.dead); assert.equal(body().cont.items.length, 0, 'bow'); wait();
  const c = sk()!; for (let i = 0; i < 600 && !c.dead; i++) { a.armed = c.nid; a.sw.ready = true; a.sw.t = -1e9; a.hp = 60; c.s.x = a.s.x + .6; c.s.y = a.s.y; w.step(); } assert.ok(c.dead);
  assert.equal(q(a, 'CG1').p[0], 1); const g0 = SF.count(a.ch.pack, 'gold'), r = body(); a.s.x = r.s.x; a.s.y = r.s.y + .5; ticks(w, .5); assert.equal(w.item('Wren', { op: 'takeall', from: r.nid }), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 15);
  wait(); assert.equal(sk(), undefined, 'it does not rise again');
  const k = keeper(w, 'Sergeant-at-arms Roderic Hale'); a.s.x = k.s.x; a.s.y = k.s.y + 1.2; assert.equal(ask(w, a, k, 'CG1', 'claim'), null); assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 30); assert.ok(ask(w, a, k, 'CG1', 'claim'));
  assert.equal(ask(w, a, k, 'LW1', 'accept'), null); assert.deepEqual(told, ['CG1:done', 'LW1:take'], 'counted for the newcomer steps, once each');
});

/* The Stolen Letter (LT1, docs/design/STOLEN_LETTER.md): one thief with something on him, three endings, each paid once */
const letterRun = (name: string, ch = recruit()) => {
  const { w, out, p } = world(); const { a, k } = beside(w, name, 'Sergeant-at-arms Roderic Hale', ch); (w as any).crng = () => .01; a.war = true;
  assert.equal(ask(w, a, k, 'LT1', 'accept'), null); const at = B.D.practice.find(x => x.key === 'letter')!;
  const goto = (x: number, y: number) => { const s = COL.nearestStand(T.world, x, y, 6)!; a.s.x = s.x; a.s.y = s.y; };
  const thief = () => [...p.creatures].find(c => c.practice && c.practice.key === 'letter' && !c.dead);
  const strike = (who: Actor, c: Creature) => { for (let i = 0; i < 600 && !c.dead; i++) { who.armed = c.nid; who.sw.ready = true; who.sw.t = -1e9; who.hp = 60; c.s.x = who.s.x + .6; c.s.y = who.s.y; w.step(); } assert.ok(c.dead, 'he went down'); };
  const body = () => [...w.remains.values()].filter(r => r.name === 'letter thief remains').pop()!;
  const fell = () => { goto(at.x + 3, at.y + 3); ticks(w, 1.2); const c = thief()!; assert.ok(c, 'the thief is there'); strike(a, c); return body(); };
  const n = (id: string, who = a) => SF.count(who.ch.pack, id), loot = (r: any, who = a) => { who.s.x = r.s.x; who.s.y = r.s.y + .5; ticks(w, .5); return w.item(who.characterId, { op: 'takeall', from: r.nid }); };
  return { w, out, p, a, k, at, goto, thief, strike, body, fell, n, loot, nell: keeper(w, 'Nell Cutter'), toHale: () => goto(k.s.x, k.s.y + 1.2) };
};
test('The Stolen Letter: the thief falls once for each character, with the letter and his own small loot on him; returned to Hale it pays once', () => {
  const R = letterRun('Lena'), { w, a, k, n } = R; const g0 = n('gold'), b0 = n('bandage'); assert.ok(!R.p.prot(R.at.x, R.at.y), 'he stands off guarded ground');
  /* someone who is not on the errand puts him down first: nothing on the body, and he comes back */
  const other = join(w, 'Otto', R.at.x, R.at.y); other.ch.quests = {}; other.war = true; R.goto(R.at.x + 6, R.at.y + 3); ticks(w, 1.2); R.strike(other, R.thief()!);
  assert.equal(R.body().cont.items.length, 0, 'an empty body for one without the errand'); assert.equal(q(a, 'LT1').p[0] || 0, 0); ticks(w, R.at.every + 1.2);
  const r = R.fell(); assert.deepEqual(r.cont.items.map((i: any) => i.id).sort(), ['bandage', 'gold', 'leather_leggings', 'royal_letter']); assert.equal(q(a, 'LT1').p[0], 1);
  assert.match(ask(w, a, k, 'LT1', 'keep') || '', /not finished/, 'not before the letter is in hand');
  other.gh = null as any; r.kg = false; const L = r.cont.items.find((i: any) => i.id === 'royal_letter'); other.s.x = r.s.x; other.s.y = r.s.y; ticks(w, .3);
  assert.match(w.item('Otto', { op: 'take', from: r.nid, item: L.sid }) || '', /no use to you/, 'the letter is for someone on the errand');
  assert.equal(R.loot(r), null); assert.equal(n('royal_letter'), 1); assert.equal(n('gold'), g0 + 18); assert.equal(n('bandage'), b0 + 4);
  assert.ok(w.item('Lena', { op: 'drop', item: a.ch.pack.items.find((i: any) => i.id === 'royal_letter').sid }), 'it cannot be thrown away');
  ticks(w, R.at.every + 1.5); assert.equal(R.thief(), undefined, 'he does not come back');
  R.toHale(); assert.match(ask(w, a, k, 'LT1', 'sell')!, /no such work/, 'Hale does not buy it'); assert.equal(ask(w, a, k, 'LT1', 'claim'), null);
  assert.equal(n('gold'), g0 + 18 + 35); assert.equal(n('bandage'), b0 + 9); assert.equal(n('royal_letter'), 0); assert.equal(q(a, 'LT1').s, 'done'); assert.equal(q(a, 'LT1').end, undefined);
  for (const act of ['claim', 'keep', 'accept', 'more']) assert.ok(ask(w, a, k, 'LT1', act), act + ' again is refused'); assert.equal(n('gold'), g0 + 53);
});
test('The Stolen Letter: sold to Nell Cutter, or kept with the seal broken; the ending is remembered and shuts the other two', () => {
  { const { w, a, k, n, loot, fell, goto, nell, toHale } = letterRun('Sela'); assert.equal(loot(fell()), null); const g0 = n('gold'); assert.match(ask(w, a, nell, 'LT1', 'sell')!, /no longer at the counter/, 'not from afar');
    goto(nell.s.x, nell.s.y + 1.2); assert.match(ask(w, a, nell, 'LT1', 'claim')!, /no such work/); assert.equal(ask(w, a, nell, 'LT1', 'sell'), null); assert.equal(n('gold'), g0 + 50); assert.equal(n('royal_letter'), 0); assert.equal(q(a, 'LT1').end, 'sell');
    assert.match(ask(w, a, nell, 'LT1', 'sell')!, /done and paid/); toHale(); assert.match(ask(w, a, k, 'LT1', 'claim')!, /done and paid/); assert.equal(n('gold'), g0 + 50);
    assert.equal(cleanQuests(B, JSON.parse(JSON.stringify(a.ch.quests))).LT1.end, 'sell', 'saved and read back'); assert.equal(cleanQuests(B, { LT1: { s: 'done', p: [1], end: 'constructor' } }).LT1.end, undefined); }
  { const { w, a, k, n, loot, fell } = letterRun('Kit'); assert.equal(loot(fell()), null); const g0 = n('gold'); assert.equal(w.counter('Kit', { op: 'quest', at: a.nid, quest: 'LT1', act: 'keep' }), null, 'no one needs to be there');
    assert.equal(n('royal_letter'), 0); assert.equal(n('royal_letter_open'), 1); assert.equal(n('gold'), g0); assert.equal(q(a, 'LT1').end, 'keep'); assert.ok(ask(w, a, k, 'LT1', 'keep')); assert.equal(n('royal_letter_open'), 1);
    assert.ok(w.counter('Kit', { op: 'quest', at: a.nid, quest: 'BW1', act: 'keep' }), 'only work with such an ending'); }
});
test('The Stolen Letter: a letter lost with the body comes back from Hale, never a second one; the pay can not be had twice', () => {
  const { w, a, k, n, fell, loot, toHale } = letterRun('Lost'); assert.ok(ask(w, a, k, 'LT1', 'more'), 'nothing is lost yet'); const r = fell();
  toHale(); assert.equal(ask(w, a, k, 'LT1', 'more'), null); assert.equal(n('royal_letter'), 1); assert.match(ask(w, a, k, 'LT1', 'more')!, /nothing more/);
  loot(r); assert.equal(n('royal_letter'), 1, 'the one on the body stays there'); toHale(); assert.equal(ask(w, a, k, 'LT1', 'claim'), null); assert.equal(n('royal_letter'), 0);
  loot(r); assert.equal(n('royal_letter'), 0, 'and is no use to anyone after');
});
/* QA v0.356 (docs/audits/2026-12-27-v0356-gameplay-edge-cases.md, QA356-05, -06, -08) */
const letterOf = (a: Actor) => a.ch.pack.items.find((i: any) => i.id === 'royal_letter');
const atBank = (R: ReturnType<typeof letterRun>) => { const k = keeper(R.w, 'Aldous Penwright'); R.goto(k.s.x, k.s.y + 1.2); return k; };
test('QA356-05: the royal letter goes into no bank, so there is never a second one; one banked in v0.356 is found, not replaced', () => {
  const R = letterRun('Banker'), { w, a, k, n, fell, loot, toHale } = R; assert.equal(loot(fell()), null); const bank = atBank(R), L = letterOf(a);
  assert.match(w.counter('Banker', { op: 'deposit', at: bank.nid, item: L.sid })!, /stays with you/); assert.equal(n('royal_letter'), 1); assert.equal(SF.count(a.ch.bank, 'royal_letter'), 0);
  const cap0 = a.ch.pack.items.find((i: any) => i.id === 'bandage'); assert.equal(w.counter('Banker', { op: 'deposit', at: bank.nid, item: cap0.sid }), null, 'ordinary goods still go in');
  for (const id of ['journal']) { const j = a.ch.pack.items.find((i: any) => i.id === id); if (j) assert.match(w.counter('Banker', { op: 'deposit', at: bank.nid, item: j.sid })!, /stays with you/); }
  /* a character who banked it before the rule: Hale has nothing more to give, another letter is no use to them, and the bank gives theirs back */
  assert.ok(SF.transfer(a.ch.pack, a.ch.bank, L.uid).ok); toHale(); assert.match(ask(w, a, k, 'LT1', 'more')!, /nothing more/); assert.match(ask(w, a, k, 'LT1', 'claim')!, /not finished/);
  assert.equal(questHold(SF, a.ch, { id: 'royal_letter' }), true); atBank(R); assert.equal(w.counter('Banker', { op: 'withdraw', at: bank.nid, item: L.sid }), null);
  toHale(); assert.equal(ask(w, a, k, 'LT1', 'claim'), null); assert.equal(n('royal_letter') + SF.count(a.ch.bank, 'royal_letter'), 0); assert.match(ask(w, a, k, 'LT1', 'more')!, /nothing more/);
});
test('QA356-05: which stored letters are spare: all but one while the errand is in hand (the pack’s stays), all of them after; an opened one never', () => {
  const rows = [{ id: 'royal_letter', bank: true, k: 1 }, { id: 'royal_letter', bank: false, k: 2 }, { id: 'royal_letter', bank: false, k: 3 }, { id: 'royal_letter_open', bank: true, k: 4 }, { id: 'gold', bank: false, k: 5 }], spare = (on: boolean, r = rows) => SF.questSpare(r, (q: string) => q === 'LT1' && on).map((x: any) => x.k).sort();
  assert.deepEqual(spare(true), [1, 3]); assert.deepEqual(spare(false), [1, 2, 3]); assert.deepEqual(spare(true, [rows[0]]), [], 'the only one, in the bank, stays');
});
test('QA356-06: each of the three endings is a newcomer’s first errand, once; a refused or repeated command and the next errand count nothing more', () => {
  for (const act of ['claim', 'sell', 'keep']) {
    const R = letterRun('Count' + act), { w, a, k, fell, loot, toHale, goto, nell } = R, marks: string[] = []; a.gh = { s: 0, end: null } as any; w.onNewcomer = (_id, s) => marks.push(s); assert.ok(GH.active(a.gh), 'a Greenhand');
    const end = () => act === 'claim' ? (toHale(), ask(w, a, k, 'LT1', act)) : act === 'sell' ? (goto(nell.s.x, nell.s.y + 1.2), ask(w, a, nell, 'LT1', act)) : w.counter(a.characterId, { op: 'quest', at: a.nid, quest: 'LT1', act });
    assert.ok(end(), 'nothing to hand over yet'); assert.deepEqual(marks, []); a.hp = 60; assert.equal(loot(fell()), null); assert.equal(end(), null, act); assert.deepEqual(marks, ['errand'], act); assert.ok(end()); assert.deepEqual(marks, ['errand'], act + ' again');
    a.ch.quests.BW1 = { s: 'done', p: [1, 2] }; toHale(); assert.equal(ask(w, a, k, 'WM1', 'accept'), null); a.ch.quests.WM1.p = [1, 1]; assert.equal(ask(w, a, k, 'WM1', 'claim'), null); assert.deepEqual(marks, ['errand'], 'a later errand is not the first');
    a.gh = null as any;
  }
  const V = letterRun('Veteran'), marks: string[] = []; V.w.onNewcomer = (_id, s) => marks.push(s); V.a.gh = null as any; assert.equal(V.loot(V.fell()), null); assert.equal(V.w.counter('Veteran', { op: 'quest', at: V.a.nid, quest: 'LT1', act: 'keep' }), null); assert.deepEqual(marks, [], 'not a newcomer');
});
test('QA356-08: only the one whose thief it was hears that the letter is on that body, only while it is; nobody learns it of another’s', () => {
  const R = letterRun('Ann'), { w, out, a, at, thief, strike, body } = R, b = join(w, 'Bea', at.x + 5, at.y + 3), c = join(w, 'Cid', at.x + 5, at.y + 4);
  for (const m of [b, c]) { m.war = true; m.ch.quests = {}; } b.ch.quests = { LT1: { s: 'active', p: [0] } };
  const told = (who: Actor, r: any) => out.filter(m => m[0] === who && m[2].nid === r.nid && (m[1] === 'actor.enter' || m[1] === 'remains')).map(m => m[2]), last = (who: Actor, r: any) => told(who, r).filter(p => p.letter !== undefined).pop()?.letter;
  R.goto(at.x + 3, at.y + 3); ticks(w, 1.2); strike(a, thief()!); const ra = body(); ticks(w, .5);
  ticks(w, at.every + 1.5); b.s.x = at.x + 3; b.s.y = at.y + 3; ticks(w, 1.2); strike(b, thief()!); const rb = body(); ticks(w, .5); assert.notEqual(ra, rb);
  assert.equal(last(a, ra), true); assert.equal(last(b, rb), true); assert.equal(last(a, rb), undefined, 'not of Bea’s'); assert.equal(last(b, ra), undefined, 'nor of Ann’s');
  for (const r of [ra, rb]) assert.ok(told(c, r).length > 0 && told(c, r).every(p => p.letter === undefined && !p.items), 'a bystander sees a body and no more');
  /* Bea takes the letter off Ann's body (as a thief may once the rules let her): the coins stay, and Ann hears that the letter is gone */
  a.gh = b.gh = null as any; ra.kg = false; rb.kg = false; const L = ra.cont.items.find((i: any) => i.id === 'royal_letter'); b.s.x = ra.s.x; b.s.y = ra.s.y; ticks(w, .3);
  assert.equal(w.item('Bea', { op: 'take', from: ra.nid, item: L.sid }), null); assert.ok(ra.cont.items.length > 0); assert.equal(last(a, ra), false); assert.equal(last(b, ra), undefined);
  assert.equal(R.loot(rb), null); assert.equal(R.n('royal_letter'), 1, 'Ann is on the errand without one, so Bea’s body serves her: both can finish'); assert.equal(R.n('royal_letter', b), 1);
});
test('The Stolen Letter with a full pack, through death: Hale waits for room, the letter stays with the dead, and the errand ends once', () => {
  const R = letterRun('Dora'), { w, a, k, n, fell, loot, toHale } = R; const r = fell(); toHale();
  for (let i = 0; i < 2000; i++) if (!SF.addItem(a.ch.pack, SF.newItem(i < 1000 ? 'plate_chest' : 'royal_letter_open', 1), SF.EQ.capFor(a.ch)).ok && i >= 1000) break; w.inventoryChanged(a, true);
  assert.match(ask(w, a, k, 'LT1', 'more')!, /Make room/); assert.equal(n('royal_letter'), 0); assert.match(loot(r)!, /slot|heavy|room/i); assert.equal(n('royal_letter'), 0); assert.ok(r.cont.items.some((i: any) => i.id === 'royal_letter'), 'it stays on the body');
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'plate_chest' && i.id !== 'royal_letter_open'); assert.match(loot(r) || '', /^$|left/); assert.equal(n('royal_letter'), 1);
  a.gh = null as any; (w as any).die(a, 'a wolf'); assert.ok(a.ghost); assert.equal(n('royal_letter'), 1, 'the dead keep it'); assert.ok(w.counter('Dora', { op: 'quest', at: a.nid, quest: 'LT1', act: 'keep' }), 'a ghost breaks no seal'); assert.equal(q(a, 'LT1').s, 'active');
  const bodies = [...w.remains.values()].filter(x => x.owner === 'Dora'); assert.ok(bodies.length && bodies.every(x => !x.cont.items.some((i: any) => i.id === 'royal_letter')), 'nobody loots it from them');
  a.ghost = false; a.hp = 40; toHale(); assert.equal(ask(w, a, k, 'LT1', 'claim'), null); assert.equal(n('royal_letter'), 0); assert.ok(ask(w, a, k, 'LT1', 'claim'));
});
test('QA v0.356, several on the errand at once: a thief does not vanish under the blows of one still on it because another has finished', () => {
  const R = letterRun('Ora'), { w, a, at, thief } = R, b = join(w, 'Pip', at.x + 9, at.y); b.war = true; b.ch.quests = {};
  R.goto(at.x + 3, at.y + 3); ticks(w, 1.2); const c = thief()!; assert.equal(c.practice!.owner, 'Ora'); b.ch.quests = { LT1: { s: 'active', p: [0] } };
  R.p.provoked(c, b.nid, 'a blow'); q(a, 'LT1').p = [1]; b.s.x = c.s.x + .8; b.s.y = c.s.y; ticks(w, 1.2); assert.ok(R.p.byNid.has(c.nid), 'he stays for Pip'); assert.equal(c.practice!.owner, 'Pip');
  R.strike(b, c); assert.equal(q(b, 'LT1').p[0], 1); assert.equal(R.body().kc, 'Pip');
  /* nobody on the errand in the fight: he goes, as before */
  q(a, 'LT1').p = [0]; b.ch.quests = {}; ticks(w, at.every + 1.5); const d = thief()!; assert.ok(d); R.p.provoked(d, b.nid, 'a blow'); q(a, 'LT1').p = [1]; ticks(w, 1.2); assert.ok(!R.p.byNid.has(d.nid));
});
