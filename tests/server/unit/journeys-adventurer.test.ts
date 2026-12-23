/* QA-W2 (Grand QA, issue #434): a gameplay journey of one new adventurer, driven through the same World commands the gateway calls
   (counter, quest, item, target, setWar, resurrect, input, step), chained as one player would: the start kit, a purchase, a lesson,
   a starter quest, a fight with war mode, the loot, a death and a resurrection, the bank, and work afterwards. After every step the
   character's gold (pack + bank) and items are reconciled, the journal agrees with the purse, and the character can still walk. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { questBook, currentStep } from '../../../server/src/world/quests';
import { World, COMBAT, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
/* the character as the gateway builds it: validateCreation, buildCharacter, rows */
function newcomer(name: string, town = 'abeerdoom') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town }); assert.ok(v.ok, JSON.stringify(v));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  return { ch, b };
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false); w.placeKeepers('realm');
  const ledger = new Ledger(); w.ledger = ledger;
  return { w, out, saved, ledger, pop: w.population('realm', false)! };
}
function join(w: World, name: string, ch: any, b: any, at?: { x: number; y: number }) {
  const pos = at || b.position;
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: b.startingTown, equip: {} }, position: pos, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: b.boundShrine }).actor;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function standBeside(w: World, a: Actor, who: string) {
  const k = keeper(w, who); assert.ok(k, who + ' keeps a post'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p);
  a.s.x = p.x; a.s.y = p.y; (w as any).place(a); return k;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (ch: any) => SF.count(ch.pack, 'gold') + SF.count(ch.bank, 'gold');
const items = (ch: any) => ch.pack.items.concat(ch.bank.items, Object.values(ch.equip).filter(Boolean));
let seq = 0;
/* the softlock check: some direction really moves the character, as the client's input would */
function canWalk(w: World, a: Actor, what: string) {
  const x0 = a.s.x, y0 = a.s.y; let best = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    a.s.x = x0; a.s.y = y0; (w as any).place(a);
    for (let i = 0; i < 6; i++) { w.input(a.characterId, [{ s: ++seq, x: dx, y: dy, w: 1 } as any]); w.step(); }
    best = Math.max(best, Math.hypot(a.s.x - x0, a.s.y - y0));
  }
  a.s.x = x0; a.s.y = y0; (w as any).place(a); w.step();
  assert.ok(best > .2, what + ': the character can still move (moved ' + best.toFixed(2) + ')');
}
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
/* no two items share a sid, and the count of every id is what the sum of its stacks says */
function uniqueSids(ch: any, what: string) {
  const seen = new Set<string>(); for (const it of items(ch)) { if (!it.sid) continue; assert.ok(!seen.has(it.sid), what + ': duplicate sid ' + it.sid + ' (' + it.id + ')'); seen.add(it.sid); }
}

test('journey 1: a new adventurer in Abeerdoom, from the start kit to a death and back, with the books balanced at every step', () => {
  const { w, out, saved, ledger, pop } = world();
  const { ch, b } = newcomer('Wren');
  const everything: any[] = []; const drain = () => { const r = ledger.takeCharacter('Wren'); everything.push(...r); return r; };
  /* ---- 1. the start kit ---- */
  assert.equal(b.startingTown, 'abeerdoom'); assert.equal(b.boundShrine, 'abeerdoom');
  const a = join(w, 'Wren', ch, b); w.step();
  assert.equal(a.war, false, 'war mode is off by default'); assert.equal(a.armed, 0); assert.equal(a.ghost, false);
  assert.equal(SF.count(ch.pack, 'gold'), 100, 'a hundred gold in the pack'); assert.equal(SF.count(ch.bank, 'gold'), 0);
  assert.ok(ch.equip.weapon, 'a weapon in hand'); assert.ok(SF.ITEMS[ch.equip.weapon.id].wpn);
  assert.ok(SF.count(ch.pack, 'bandage') >= 1, 'bandages'); assert.ok(a.hp > 0 && a.hp === SF.maxHp(ch));
  assert.equal(SF.totalSkill(ch), 1000, 'the 100.0 points (tenths) picked at creation');
  uniqueSids(ch, 'kit'); for (const it of items(ch)) assert.ok(it.sid, 'every item has its persistent id: ' + it.id);
  assert.ok(Math.hypot(a.s.x - 480, a.s.y - 1000) < 400, 'starts in Abeerdoom: ' + a.s.x + ',' + a.s.y);
  canWalk(w, a, 'at the start');
  const g0 = gold(ch);

  /* ---- 2. buy at a shop counter ---- */
  const prov = standBeside(w, a, 'Hal Brightwater, provisioner');
  assert.equal(w.counter('Wren', { op: 'open', at: prov.nid }), null);
  const view = last(out, a, 'counter'); assert.equal(view.kind, 'shop'); assert.ok(view.stock.length > 0);
  const stock = view.stock.find((s: any) => s.itemDef === 'bandage'); assert.ok(stock, 'the provisioner sells bandages');
  const bands0 = SF.count(ch.pack, 'bandage'), purse0 = w.pursesOf('realm')!.gold(prov.post.key);
  assert.equal(w.counter('Wren', { op: 'buy', at: prov.nid, itemDef: 'bandage', qty: 5 }), null);
  const paid = g0 - gold(ch); assert.ok(paid > 0 && paid <= 5 * stock.price * 2, 'paid ' + paid);
  assert.equal(SF.count(ch.pack, 'bandage'), bands0 + 5);
  assert.equal(w.pursesOf('realm')!.gold(prov.post.key), Math.min(3000, purse0 + paid), 'the price goes into the shop purse');
  assert.match(w.counter('Wren', { op: 'buy', at: prov.nid, itemDef: 'nosuchthing', qty: 1 })!, /not for sale/);
  assert.match(w.counter('Wren', { op: 'buy', at: prov.nid, itemDef: 'bandage', qty: 100000 })!, /not for sale|Not enough/);
  assert.equal(gold(ch), g0 - paid, 'refused purchases cost nothing'); assert.ok(saved.includes('Wren'), 'saved at once');
  let rows = drain(); assert.equal(rows.filter(e => e.op === 'counter.buy').length, 1);
  assert.equal(rows.reduce((s, e) => s + (e.category ? e.gold : 0), 0), -paid, 'the journal agrees with the purse');
  uniqueSids(ch, 'after buying'); canWalk(w, a, 'after buying');

  /* ---- 3. train a skill: paid in full or refused ---- */
  const vey = standBeside(w, a, 'Sergeant-at-arms Roderic Hale');
  assert.equal(w.counter('Wren', { op: 'open', at: vey.nid }), null);
  const t0 = last(out, a, 'counter'); assert.equal(t0.kind, 'trainer'); assert.ok(t0.lessons.length > 0);
  const lesson = t0.lessons.find((l: any) => l.price); assert.ok(lesson, 'a lesson on offer'); const sk = lesson.skill;
  const before = ch.skills[sk].v, gBefore = gold(ch), pack0 = SF.count(ch.pack, 'gold');
  assert.match(w.counter('Wren', { op: 'train', at: vey.nid, skill: sk, upTo: SF.SK.TRAIN_CAP })!, /costs \d+ gold|afford|all I can teach/i, 'a lesson the purse cannot pay is refused');
  assert.equal(ch.skills[sk].v, before, 'refused: skill unchanged'); assert.equal(gold(ch), gBefore, 'refused: gold unchanged');
  const want = Math.min(before + 50, SF.SK.TRAIN_CAP); assert.ok(want > before);
  assert.equal(w.counter('Wren', { op: 'train', at: vey.nid, skill: sk, upTo: want }), null);
  assert.equal(ch.skills[sk].v, want); assert.equal(pack0 - SF.count(ch.pack, 'gold'), (want - before) * SF.SK.TRAIN_PRICE, 'one gold per tenth, paid in full');
  assert.deepEqual(last(out, a, 'gain').lesson.keeper, vey.post.name);
  rows = drain(); const tr = rows.filter(e => e.op === 'counter.train'); assert.equal(tr.length, 1); assert.equal(tr[0].gold, -(want - before) * SF.SK.TRAIN_PRICE);
  assert.ok(SF.totalSkill(ch) <= SF.SKILL_CAP); uniqueSids(ch, 'after the lesson'); canWalk(w, a, 'after the lesson');

  /* ---- 4. the starter quest "A Blade for the Watch" (BW1, Sergeant-at-arms Roderic Hale): accept, take the practice sword in hand,
         raise war mode, beat two yard rats on town ground, claim the purse ---- */
  const B = questBook(RES.quests)!; const hale = standBeside(w, a, 'Sergeant-at-arms Roderic Hale');
  ch.quests = ch.quests || {};
  assert.match(w.counter('Wren', { op: 'quest', at: hale.nid, quest: 'BW1', act: 'claim' })!, /not taken/);
  const gq0 = gold(ch);
  assert.equal(w.counter('Wren', { op: 'quest', at: hale.nid, quest: 'BW1', act: 'accept' }), null);
  assert.equal(ch.quests.BW1.s, 'active'); assert.match(w.counter('Wren', { op: 'quest', at: hale.nid, quest: 'BW1', act: 'accept' })!, /already taken/);
  assert.ok(!ch.pack.items.some((i: any) => i.id === 'sword' && i.starter), 'a recruit who already carries a blade is not lent one');
  assert.ok(ch.equip.weapon && SF.ITEMS[ch.equip.weapon.id].wpn); assert.equal(currentStep(SF, B, ch, 'BW1'), 1, 'sword already in hand: next, the rats');
  uniqueSids(ch, 'after accepting'); canWalk(w, a, 'with the practice sword');
  const yard = B.D.practice.find((x: any) => x.key === 'yard')!; const spot = COL.nearestStand(T.world, yard.x + 3, yard.y, 4)!;
  const home = { x: a.s.x, y: a.s.y }; a.s.x = spot.x; a.s.y = spot.y; (w as any).place(a);
  assert.equal(a.war, false, 'peace until the player asks for war'); assert.equal(w.setWar('Wren', true), null); assert.equal(a.war, true);
  ticks(w, 1.4); const rats = [...pop.creatures].filter((c: any) => c.practice); assert.equal(rats.length, 2, 'the drill rises for its owner');
  const realRng = (w as any).crng; (w as any).crng = () => .01;
  const strike = (c: any) => { for (let i = 0; i < 600 && !c.dead; i++) { a.armed = c.nid; a.sw.ready = true; a.sw.t = -1e9; c.s.x = a.s.x + .6; c.s.y = a.s.y; w.step(); } assert.ok(c.dead, 'the rat went down'); };
  const sw0 = ch.skills.swordsmanship.v + ch.skills.tactics.v;
  strike(rats[0]); strike(rats[1]); (w as any).crng = realRng;
  assert.equal(ch.quests.BW1.p[1], 2, 'both counted');
  assert.ok(a.hp > 0 && !a.ghost, 'the drill is soft'); assert.ok(ch.skills.swordsmanship.v + ch.skills.tactics.v >= sw0, 'skills never fall');
  a.s.x = home.x; a.s.y = home.y; (w as any).place(a); ticks(w, 1.4);
  assert.equal(w.counter('Wren', { op: 'quest', at: hale.nid, quest: 'BW1', act: 'claim' }), null);
  assert.equal(ch.quests.BW1.s, 'done'); assert.equal(gold(ch), gq0 + 15, 'the purse is fifteen gold'); assert.match(w.counter('Wren', { op: 'quest', at: hale.nid, quest: 'BW1', act: 'claim' })!, /done and paid/, 'one reward only');
  rows = drain(); const qr = rows.filter(e => e.op === 'counter.quest' && e.gold); assert.equal(qr.length, 1); assert.equal(qr[0].gold, 15);
  assert.equal(w.setWar('Wren', false), null); assert.equal(a.war, false); assert.equal(a.armed, 0);
  uniqueSids(ch, 'after the quest'); canWalk(w, a, 'after the quest');

  /* ---- 5. bank the gold: pack plus bank never changes by the move ---- */
  const bank = standBeside(w, a, 'Aldous Penwright, West Bank banker'); const tot = gold(ch), inPack = SF.count(ch.pack, 'gold');
  assert.ok(inPack > 0); assert.equal(w.counter('Wren', { op: 'depositgold', at: bank.nid }), null);
  assert.equal(SF.count(ch.pack, 'gold'), 0); assert.equal(SF.count(ch.bank, 'gold'), inPack); assert.equal(gold(ch), tot);
  assert.match(w.counter('Wren', { op: 'depositgold', at: bank.nid })!, /no gold/i);
  const bg = ch.bank.items.find((i: any) => i.id === 'gold'); assert.ok(bg && bg.sid);
  assert.equal(w.counter('Wren', { op: 'withdraw', at: bank.nid, item: bg.sid }), null); assert.equal(SF.count(ch.pack, 'gold'), inPack); assert.equal(gold(ch), tot);
  assert.equal(w.counter('Wren', { op: 'depositgold', at: bank.nid }), null);
  rows = drain(); assert.equal(rows.filter(e => e.op.startsWith('counter.') && e.category).length, 0, 'the bank moves gold within the character: no faucet, no sink');
  const keepBank = SF.count(ch.bank, 'gold'); uniqueSids(ch, 'after banking'); canWalk(w, a, 'after banking');
  /* a little pocket money for later, from the bank */
  const pocket = SF.newItem('gold', 20); SF.addItem(ch.pack, pocket); w.inventoryChanged(a, true); ch.bank.items.find((i: any) => i.id === 'gold').qty -= 20; ch.bank.ver++;
  assert.equal(gold(ch), tot);

  /* ---- 6. into the wild: a real fight with war mode on, the remains, the loot ---- */
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
  const patch = (() => { for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const t = k / 24 * 6.283; for (const d of [4, 8, 12]) ok = ok && stand(x + Math.cos(t) * d, y + Math.sin(t) * d); } if (ok) return { x, y }; } throw new Error('no open patch'); })();
  a.s.x = patch.x; a.s.y = patch.y; (w as any).place(a); pop.clear(); canWalk(w, a, 'in the wild');
  const rkey = DATA.spawners.find((o: any) => o.type === 'rat' && !String(o.key).startsWith('tut:'))!.key;
  const rat = pop.spawnAt(rkey, a.s.x + 1.0, a.s.y)!; assert.ok(rat, 'a rat of the wilds');
  a.hp = SF.maxHp(ch); a.lastCombat = -99; const g1 = gold(ch), skillsBefore = JSON.stringify(Object.entries(ch.skills).map(([k, v]: any) => [k, v.v]));
  assert.equal(w.setWar('Wren', true), null); assert.equal(w.target('Wren', rat.nid), null); assert.equal(a.armed, rat.nid);
  for (let i = 0; i < 4000 && !rat.dead && !a.ghost; i++) { rat.s.x = Math.min(rat.s.x, a.s.x + 1.0); w.step(); }
  assert.ok(rat.dead, 'the rat died'); assert.ok(!a.ghost, 'the adventurer lived'); assert.equal(a.armed, 0, 'stood down after the kill');
  const body = [...w.remains.values()].find((r: any) => r.mon === 'rat' && Math.hypot(r.s.x - rat.s.x, r.s.y - rat.s.y) < 3)!; assert.ok(body, 'remains');
  const bodyGold = body.cont.items.filter((i: any) => i.id === 'gold').reduce((s: number, i: any) => s + i.qty, 0); const bodySids = body.cont.items.filter((i: any) => i.id !== 'gold').map((i: any) => i.sid);
  assert.ok(bodyGold >= 2, 'the rat\'s loot table gives at least 2 gold: ' + bodyGold);
  a.s.x = body.s.x + .8; a.s.y = body.s.y; (w as any).place(a);
  assert.equal(w.openRemains('Wren', body.nid), null); assert.equal(w.item('Wren', { op: 'takeall', from: body.nid }), null);
  assert.equal(gold(ch), g1 + bodyGold, 'every coin of the body is in the pack, none made, none lost'); assert.equal(body.cont.items.length, 0);
  for (const sid of bodySids) if (sid) assert.ok(items(ch).some((i: any) => i.sid === sid), 'looted item kept its id'); uniqueSids(ch, 'after looting');
  assert.ok(ch.skills.swordsmanship.v >= JSON.parse(skillsBefore).find((r: any) => r[0] === 'swordsmanship')[1], 'swordsmanship only rises');
  assert.equal(w.item('Wren', { op: 'takeall', from: body.nid }) !== null, true, 'nothing left to take twice');
  assert.equal(gold(ch), g1 + bodyGold, 'taking twice duplicates nothing');
  rows = drain(); canWalk(w, a, 'after the fight');

  /* ---- 7. more fighting: the skills rise with practice, and only rise ---- */
  const sk0 = Object.fromEntries(Object.entries(ch.skills).map(([k, v]: any) => [k, v.v])); let kills = 0, rose = false;
  for (let r = 0; r < 12 && !rose; r++) {
    const c = pop.spawnAt(rkey, a.s.x + 1.0, a.s.y); if (!c) continue; a.hp = SF.maxHp(ch); a.lastCombat = -99; a.s.stam = a.ctx.stamMax;
    assert.equal(w.target('Wren', c.nid), null);
    for (let i = 0; i < 4000 && !c.dead && !a.ghost; i++) { c.s.x = Math.min(c.s.x, a.s.x + 1.0); w.step(); }
    assert.ok(c.dead && !a.ghost, 'rat ' + r + ' fell'); kills++;
    rose = Object.entries(ch.skills).some(([k, v]: any) => v.v > sk0[k]);
  }
  assert.ok(rose, 'fighting taught a skill within ' + kills + ' kills');
  for (const [k, v] of Object.entries<any>(ch.skills)) assert.ok(v.v >= sk0[k], k + ' never falls from fighting');
  assert.ok(SF.totalSkill(ch) <= SF.SKILL_CAP); assert.ok(a.dirty, 'saved with the character');
  { const loot = [...w.remains.values()].filter((r: any) => r.mon === 'rat' && Math.hypot(r.s.x - a.s.x, r.s.y - a.s.y) < 4);   // pick up what the practice left
    for (const r of loot) { a.s.x = r.s.x + .8; a.s.y = r.s.y; (w as any).place(a); if (w.openRemains('Wren', r.nid) === null) w.item('Wren', { op: 'takeall', from: r.nid }); } }
  uniqueSids(ch, 'after the practice'); canWalk(w, a, 'after practice');

  /* ---- 8. bank again, then die in the wild ---- */
  const bankAgain = () => { const bk = standBeside(w, a, 'Aldous Penwright, West Bank banker'); return bk; };
  const wild = { x: a.s.x, y: a.s.y }; const total = gold(ch); const bk = bankAgain();
  assert.equal(w.counter('Wren', { op: 'depositgold', at: bk.nid }), null); assert.equal(gold(ch), total);
  const bankGold = SF.count(ch.bank, 'gold'); assert.equal(bankGold, total);
  const pocket2 = SF.newItem('gold', 12); SF.addItem(ch.pack, pocket2); ch.bank.items.find((i: any) => i.id === 'gold').qty -= 12; ch.bank.ver++; w.inventoryChanged(a, true);
  assert.equal(gold(ch), total);
  const dropGold = SF.count(ch.pack, 'gold'), bankKept = SF.count(ch.bank, 'gold');
  const kitBefore = items(ch).filter((i: any) => i.id !== 'gold').map((i: any) => i.sid).sort(); const packBefore = ch.pack.items.concat(Object.values(ch.equip).filter(Boolean)).filter((i: any) => i.id !== 'gold').map((i: any) => i.sid).sort();
  const hadWeapon = ch.equip.weapon.sid;
  a.s.x = wild.x; a.s.y = wild.y; (w as any).place(a); pop.clear(); a.hp = 1; a.lastCombat = -99;
  const boar = pop.spawnAt(DATA.spawners.find((o: any) => o.type === 'boar' && !String(o.key).startsWith('tut:'))!.key, a.s.x + 1.2, a.s.y)!; assert.ok(boar);
  boar.state = 'stalk'; boar.target = a.nid;
  for (let i = 0; i < 6000 && !a.ghost; i++) { w.step(); if (boar.dead) break; if (!boar.target) boar.target = a.nid; }
  assert.ok(a.ghost, 'the boar killed it'); assert.equal(a.hp, 0); assert.equal(a.war, false, 'a ghost is at peace'); assert.equal(a.armed, 0);
  const corpse = [...w.remains.values()].find((r: any) => r.owner === 'Wren')!; assert.ok(corpse, 'a body lies where it fell');
  assert.equal(SF.count(ch.pack, 'gold'), 0, 'the carried gold is on the body'); assert.equal(SF.count(ch.bank, 'gold'), bankKept, 'the bank is not on the body');
  assert.equal(corpse.cont.items.filter((i: any) => i.id === 'gold').reduce((s: number, i: any) => s + i.qty, 0), dropGold);
  assert.equal(gold(ch) + dropGold, total, 'nothing made or lost by dying: ' + gold(ch) + ' + ' + dropGold);
  const onBody = corpse.cont.items.filter((i: any) => i.id !== 'gold').map((i: any) => i.sid).sort(); const left = items(ch).filter((i: any) => i.id !== 'gold' && i.id !== 'garment' && !ch.bank.items.includes(i)).map((i: any) => i.sid);
  assert.deepEqual(onBody.concat(left).sort(), packBefore, 'every belonging is either on the body or still carried: none vanished, none doubled');
  let drow = drain().filter(e => e.op === 'death'); assert.equal(drow.length, 1); assert.match(String(drow[0].detail.by), /boar/);
  /* the ghost: no shops, no taking, no fighting, but it can walk */
  assert.match(w.counter('Wren', { op: 'open', at: bk.nid })!, /cannot see you/); assert.match(w.item('Wren', { op: 'takeall', from: corpse.nid })!, /Ghost|ghost|gone|closer/);
  assert.equal(w.setWar('Wren', true), 'You cannot fight now.'); assert.equal(a.war, false); canWalk(w, a, 'as a ghost');

  /* ---- 9. resurrection: not far from a shrine; at the shrine; at the bound shrine after the wait ---- */
  assert.match(w.resurrect('Wren', 'shrine')!, /shrine/); assert.match(w.resurrect('Wren', 'bound')!, /Wait/);
  const sh = T.shrines.find(s => s.id === 'abeerdoom')!; const near = COL.nearestStand(T.world, sh.x + .5 + 1, sh.y + .5 + 1, 6)!;
  a.s.x = near.x; a.s.y = near.y; (w as any).place(a);
  assert.equal(w.resurrect('Wren', 'shrine'), null); assert.equal(a.ghost, false); assert.equal(a.hp, Math.ceil(SF.maxHp(ch) * .25)); assert.equal(w.resurrect('Wren', 'shrine'), 'You are alive.');
  assert.equal(a.ctx.ghost, false); canWalk(w, a, 'resurrected'); assert.equal(a.war, false, 'peace after waking');
  /* the way back to the body: take everything, find the weapon back in hand, count it all */
  a.s.x = corpse.s.x + .8; a.s.y = corpse.s.y; (w as any).place(a); ticks(w, 1); assert.ok(w.remains.has(corpse.nid), 'the body is still there');
  assert.equal(w.openRemains('Wren', corpse.nid), null); assert.equal(w.item('Wren', { op: 'takeall', from: corpse.nid }), null);
  assert.equal(corpse.cont.items.length, 0, 'the body is empty'); assert.equal(gold(ch), total, 'every coin is back: pack + bank = ' + total);
  assert.equal(SF.count(ch.pack, 'gold'), dropGold); assert.equal(SF.count(ch.bank, 'gold'), bankKept);
  const after = items(ch).filter((i: any) => i.id !== 'gold' && i.id !== 'garment' && !ch.bank.items.includes(i)).map((i: any) => i.sid).sort(); assert.deepEqual(after, packBefore, 'the same belongings, each once');
  uniqueSids(ch, 'after the recovery');
  /* gear back on (5717122a): take-all put the weapon back in hand, so it is already worn and not in the pack to equip again */
  assert.equal(ch.equip.weapon.sid, hadWeapon, 'the weapon went back on with take-all');
  assert.ok(a.dirty); assert.ok(saved.length > 0); assert.ok(items(ch).some((i: any) => i.id === 'garment'), 'the respawn garment is the only new item (every belonging above is the original, same sid)');

  /* ---- 10. keep working: shop, lesson, bank, walk, fight again ---- */
  const shop2 = standBeside(w, a, 'Hal Brightwater, provisioner'); const gg = gold(ch), b1 = SF.count(ch.pack, 'bandage');
  assert.equal(w.counter('Wren', { op: 'buy', at: shop2.nid, itemDef: 'bandage', qty: 2 }), null); assert.equal(SF.count(ch.pack, 'bandage'), b1 + 2); assert.ok(gold(ch) < gg);
  const gx = gold(ch); const teacher = standBeside(w, a, 'Sergeant-at-arms Roderic Hale'); const sv = ch.skills[sk].v;
  const r2 = w.counter('Wren', { op: 'train', at: teacher.nid, skill: sk, upTo: Math.min(sv + 10, SF.SK.TRAIN_CAP) });
  if (r2 === null) assert.ok(ch.skills[sk].v > sv && gold(ch) < gx); else { assert.equal(ch.skills[sk].v, sv); assert.equal(gold(ch), gx); }
  const bk2 = standBeside(w, a, 'Aldous Penwright, West Bank banker'); const gy = gold(ch); assert.equal(w.counter('Wren', { op: 'depositgold', at: bk2.nid }) === null || SF.count(ch.pack, 'gold') === 0, true); assert.equal(gold(ch), gy);
  uniqueSids(ch, 'at the end'); canWalk(w, a, 'at the end');
  a.s.x = wild.x; a.s.y = wild.y; (w as any).place(a); pop.clear(); a.hp = SF.maxHp(ch); a.lastCombat = -99;
  const rat3 = pop.spawnAt(rkey, a.s.x + 1.0, a.s.y)!; assert.equal(w.setWar('Wren', true), null); assert.equal(w.target('Wren', rat3.nid), null);
  for (let i = 0; i < 4000 && !rat3.dead && !a.ghost; i++) { rat3.s.x = Math.min(rat3.s.x, a.s.x + 1.0); w.step(); }
  assert.ok(rat3.dead && !a.ghost, 'after the whole ordeal the adventurer still fights and wins');
  for (const it of items(ch)) assert.ok(it.qty >= 1 && Number.isInteger(it.qty), 'sane quantity: ' + it.id);
  /* the whole journey in the journal: every coin the character gained or lost is on a row (shop, lesson, quest, loot, death, recovery) */
  drain(); const moved = everything.reduce((sum, e) => sum + (e.moves && typeof e.moves['Wren'] === 'number' ? e.moves['Wren'] : 0), 0);
  assert.equal(100 + moved, gold(ch), 'start gold + the journal\'s moves = pack + bank now (' + moved + ')');
  void out;
});
