/* QA-W2 gameplay journey, a party in Liar's Keep online (Grand QA, issue #434). Three characters form a party (w.party), walk down
   the dungeon stairs with real movement input (shared/movement.js takes the stair), fight on each level with the war stance and
   a target (w.setWar / w.target and the tick), throw the lever on the second level (w.lever), find the trap on a chest, take it off
   and pick the lock (w.chest), kill the False King in the lowest hall (lowered to a short fight), open and loot his remains
   (w.openRemains / w.item take), see who may and may not take, put a Greenhand's own kill out of the others' reach, lose a member
   to a death and bring her back (w.resurrect), and walk up the stairs again. Between steps: items and gold are conserved
   (nothing duplicated, nothing gone), nobody is stuck. The walk between a level's stair and its goal is not simulated (the
   movement suites own pathing): the party is set down beside the next thing to do, said where. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { allItems } from '../../../server/src/world/items';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const W = T.world; const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function person(strong: boolean) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); assert.ok(v.ok);
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling', 'parrying']) if (ch.skills[k]) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 }); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; return { w, out };
}
let uid = 0;
function join(w: World, name: string, x: number, y: number, ch: any, greenhand: unknown = null) {
  const id = '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
  const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', greenhand, info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
const pocketOf = (x: number, y: number) => RES.pockets.find(L => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]);
const where = (a: Actor) => { const L = pocketOf(a.s.x, a.s.y); return L ? L[3] : 'surface'; };
const units = (as: Actor[]) => { const m: Record<string, number> = {}; for (const a of as) for (const it of allItems(a.ch)) m[it.id] = (m[it.id] || 0) + it.qty; return m; };
const unitsOn = (items: any[]) => { const m: Record<string, number> = {}; for (const it of items) m[it.id] = (m[it.id] || 0) + it.qty; return m; };
const sum = (...ms: Record<string, number>[]) => { const m: Record<string, number> = {}; for (const x of ms) for (const k in x) m[k] = (m[k] || 0) + x[k]; return m; };
const sorted = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== 0).sort());
const full = (a: Actor) => { a.hp = SF.maxHp(a.ch); a.s.stam = a.ctx.stamMax; };
const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
let seq = 0;
/* real input toward a point until the character stands somewhere else by `by` tiles, or a stair has taken it */
function canWalk(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dy, w: 1, r: false }]); w.step(); } if (Math.hypot(a.s.x - x0, a.s.y - y0) > .3) return true; }
  return false;
}
/* a standable spot just off a stair tile and the direction that walks onto it (travel.test.ts) */
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
function approach(st: COL.Stair) {
  const ctx = MV.ctxFor(SF, person(false));
  for (const k of [1.1, 1.6, 2.2]) for (const [dx, dy] of DIRS) {
    const x = st[0] + .5 + dx * k, y = st[1] + .5 + dy * k; if (!COL.canStand(W, x, y) || COL.stairAt(W, x, y)) continue;
    const s = { x, y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 } as MV.MoveState; let r = null; for (let i = 0; i < 40 && !r; i++) r = MV.step(W, s, { x: -dx, y: -dy, want: 1 }, ctx, COL).stair;
    if (r && r[2] === st[2] && r[3] === st[3]) return { x, y, d: { x: -dx, y: -dy } };
  }
  throw new Error('no approach to stair ' + st);
}
/* the dungeon stair that leaves `from` (a pocket name or 'surface') for `to` */
const stairFrom = (from: string, to: string) => W.stairs.find(s => !s[4] && (pocketOf(s[0] + .5, s[1] + .5)?.[3] ?? 'surface') === from && (pocketOf(s[2], s[3])?.[3] ?? 'surface') === to)!;
/* the whole party walks onto a stair with real input; it returns when each stands at the far end */
function takeStair(w: World, party: Actor[], from: string, to: string) {
  const st = stairFrom(from, to); assert.ok(st, `a stair ${from} → ${to}`); const ap = approach(st); const t0 = w.stats.stairs;
  party.forEach((a, i) => { moveTo(w, a, ap.x + (i ? (i % 2 ? .35 : -.35) * Math.abs(ap.d.y) : 0), ap.y + (i ? (i % 2 ? .35 : -.35) * Math.abs(ap.d.x) : 0)); if (!COL.canStand(W, a.s.x, a.s.y)) moveTo(w, a, ap.x, ap.y); });
  for (let k = 0; k < 60 && party.some(a => where(a) !== to); k++) { for (const a of party) if (where(a) !== to) w.input(a.characterId, [{ s: seq++, x: ap.d.x, y: ap.d.y, w: 1, r: false }]); w.step(); }
  for (const a of party) assert.equal(where(a), to, `${a.info.name} reached ${to}`);
  assert.equal(w.stats.stairs - t0, party.length, 'one stair taken by each'); ticks(w, 1.5);
  for (const a of party) assert.equal(a.armed, 0, 'nobody fights across a stair');
  return st;
}

test('journey: a party delves Liar’s Keep to the False King, loots him, climbs out', async (t) => {
  const { w, out } = world(); const p = w.population('realm')!; assert.ok(p, 'the realm is populated');
  const surface = approach(stairFrom('surface', 'lk1'));
  const ann = join(w, 'Ann', surface.x, surface.y, person(true)), bo = join(w, 'Bo', surface.x, surface.y + .4, person(true)), cy = join(w, 'Cy', surface.x + .4, surface.y, person(false), GH.fresh());
  const party = [ann, bo, cy]; for (const a of party) { SF.addItem(a.ch.pack, SF.newItem('gold', 100)); SF.addItem(a.ch.pack, SF.newItem('lockpick', 3)); w.inventoryChanged(a, false); }
  for (const k of ['detectinghidden', 'lockpicking', 'removetrap']) bo.ch.skills[k].v = 1000;
  w.step();
  const poolUnits = () => units(party);

  await t.test('the party forms by invitation and every member is told', () => {
    for (const o of [bo, cy]) { skip(w, 3); assert.equal(w.party(ann.characterId, { op: 'invite', nid: o.nid }), null); assert.equal(w.party(o.characterId, { op: 'accept' }), null); }
    const pt = w.partyOf(ann.characterId)!; assert.ok(pt); assert.equal(pt.members.length, 3); assert.equal(pt.leader, ann.characterId);
    for (const a of party) assert.equal(w.partyOf(a.characterId), pt);
    assert.match(w.party(ann.characterId, { op: 'invite', nid: cy.nid })!, /already in your party/);
    assert.ok(party.every(a => !a.ghost && where(a) === 'surface'));
  });

  await t.test('down the first stair: each walks onto it, arrives in the first hall, and the party holds', () => {
    takeStair(w, party, 'surface', 'lk1'); for (const a of party) full(a);
    assert.equal(w.partyOf(ann.characterId)!.members.length, 3); ticks(w, 2.2);
    const stat = out.filter(m => m[0] === ann && m[1] === 'combat' && m[2].k === 'pstat').at(-1); assert.ok(stat, 'party status still flows below ground');
    assert.ok(stat![2].m.some((r: number[]) => r[0] === bo.nid && pocketOf(r[2], r[3])?.[3] === 'lk1'), 'Ann sees Bo in the first hall');
    for (const a of party) assert.ok(COL.canStand(W, a.s.x, a.s.y), 'standing on the floor');
  });

  /* the levels are harder as they go down: the mean difficulty of the creatures standing in each hall (the boss left out) */
  const levelCreatures = (lv: string) => [...p.creatures].filter(c => !c.dead && !c.d.boss && pocketOf(c.s.x, c.s.y)?.[3] === lv);
  const meanDiff = (lv: string) => { const cs = levelCreatures(lv); assert.ok(cs.length >= 4, lv + ' has creatures: ' + cs.length); return cs.reduce((s, c) => s + (c.d.diff || 0), 0) / cs.length; };

  await t.test('deeper is harder: the three halls’ creatures rise in difficulty; the boss is in the lowest and alone of its kind', () => {
    const d1 = meanDiff('lk1'), d2 = meanDiff('lk2'), d3 = meanDiff('lk3'); assert.ok(d1 < d2 && d2 < d3, `mean difficulty ${d1.toFixed(1)} < ${d2.toFixed(1)} < ${d3.toFixed(1)}`);
    const bosses = [...p.creatures].filter(c => c.d.boss && pocketOf(c.s.x, c.s.y)?.[3]?.startsWith('lk')); assert.equal(bosses.length, 1); assert.equal(bosses[0].type, 'false_king'); assert.equal(pocketOf(bosses[0].s.x, bosses[0].s.y)![3], 'lk3');
  });

  /* a real fight on a level: the nearest living creature of the hall, the party set down beside it (the walk across the hall is not simulated) */
  function fightOne(lv: string, who: Actor[], mark: (c: Creature) => void = () => {}) {
    const cs = levelCreatures(lv).filter(c => c.type !== 'mimic'), a0 = who[0]; assert.ok(cs.length, 'something to fight in ' + lv);
    const c = cs[0]; mark(c); const hp0 = c.hp; const spot = COL.nearestStand(W, c.s.x + 1.1, c.s.y, 4)!; assert.ok(spot);
    who.forEach((a, i) => { const s = COL.nearestStand(W, spot.x + i * .4, spot.y, 3) || spot; moveTo(w, a, s.x, s.y); full(a); });
    for (const a of who) { assert.equal(w.setWar(a.characterId, true), null); assert.equal(w.target(a.characterId, c.nid), null); }
    const before = poolUnits(), had = new Set(w.remains.values()); let steps = 0; while (!c.dead && steps++ < 20 * 90) { w.step(); if (steps % 40 === 0) { for (const a of party) if (!a.ghost && a.hp < SF.maxHp(a.ch) * .5) full(a);
      /* the walk is not simulated: a creature that wandered off while idle gets the fighters set down beside it again */
      if (!c.dead && who.some(a => Math.hypot(a.s.x - c.s.x, a.s.y - c.s.y) > 2.5)) { const sp = COL.nearestStand(W, c.s.x + 1.1, c.s.y, 4); if (sp) who.forEach((a, i) => { const s = COL.nearestStand(W, sp.x + i * .4, sp.y, 3) || sp; moveTo(w, a, s.x, s.y); }); } } }
    for (const a of who) w.setWar(a.characterId, false);
    assert.ok(c.dead, `${c.type} falls (hp ${hp0} → ${c.hp}): ${party.map(a => a.hp).join(',')}`); assert.ok(party.every(a => !a.ghost), 'nobody fell');
    assert.deepEqual(sorted(poolUnits()), sorted(before), 'a kill takes nothing from the party');
    const r = [...w.remains.values()].find(x => !had.has(x) && x.mon === c.type); assert.ok(r, 'it left remains'); return { c, r: r!, a0 };
  }

  await t.test('first hall: Ann and Bo kill a creature; Ann takes its loot; the pack gains exactly what the body held', () => {
    const { r } = fightOne('lk1', [ann, bo]); assert.equal(r.kc === ann.characterId || r.kc === bo.characterId, true, 'a veteran of the party made the kill');
    const looter = party.find(a => a.characterId === r.kc)!; moveTo(w, looter, r.s.x, r.s.y + .5); const body = unitsOn(r.cont.items), mine0 = units([looter]);
    assert.equal(w.openRemains(looter.characterId, r.nid), null);
    if (r.cont.items.length) { assert.equal(w.item(looter.characterId, { op: 'takeall', from: r.nid }), null); assert.deepEqual(sorted(sum(mine0, body)), sorted(units([looter])), 'exactly the body’s goods arrived'); assert.equal(r.cont.items.length, 0); }
    assert.ok(canWalk(w, looter));
  });

  await t.test('a Greenhand’s own kill is hers alone: the others are refused, she may take, nothing moves on a refusal', () => {
    const { r } = fightOne('lk1', [cy], c => { c.hp = Math.min(c.hp, 6); });   // a weak last one: Cy’s dagger-hand is enough
    assert.equal(r.kc, cy.characterId); assert.equal(r.kg, true);
    for (const a of [ann, bo]) { moveTo(w, a, r.s.x + .5, r.s.y); const b = units([a]);
      assert.equal(w.openRemains(a.characterId, r.nid), 'A Greenhand made that kill; only they may loot it.');
      if (r.cont.items.length) assert.equal(w.item(a.characterId, { op: 'takeall', from: r.nid }), 'A Greenhand made that kill; only they may loot it.');
      assert.deepEqual(units([a]), b, 'a refusal moves nothing'); }
    const bs = COL.nearestStand(W, r.s.x, r.s.y + .5, 3) || { x: r.s.x, y: r.s.y + .5 }; moveTo(w, cy, bs.x, bs.y); assert.equal(w.openRemains(cy.characterId, r.nid), null); const before = units([cy]), body = unitsOn(r.cont.items);
    if (r.cont.items.length) { assert.equal(w.item(cy.characterId, { op: 'takeall', from: r.nid }), null); assert.deepEqual(sorted(units([cy])), sorted(sum(before, body))); }
    assert.ok(canWalk(w, cy));
  });

  await t.test('second stair: the party descends to the second hall', () => { takeStair(w, party, 'lk1', 'lk2'); for (const a of party) full(a); });

  await t.test('a lever on the second level opens a false wall for the whole realm, once', () => {
    const lv = RES.devices.levers.findIndex(l => l[2] === 'lk2'); assert.ok(lv >= 0); const l = RES.devices.levers[lv]; const wall = RES.devices.walls.find(x => x[0] === 'lk2')!;
    const view = w.worldOf('realm'); assert.equal(COL.canStand(view, wall[1] + .5, wall[2] + .5), false, 'the false wall stands');
    const far = COL.nearestStand(W, l[0] + 6, l[1] + 6, 6)!; moveTo(w, bo, far.x, far.y); out.length = 0;
    assert.equal(w.lever(bo.characterId, lv), 'Walk up to the lever.', 'out of reach');
    const near = COL.nearestStand(W, l[0], l[1] + 1, 3)!; moveTo(w, bo, near.x, near.y);
    assert.equal(w.lever(bo.characterId, lv), null);
    assert.equal(COL.canStand(view, wall[1] + .5, wall[2] + .5), true, 'the wall is open for everyone'); assert.ok(out.some(m => m[0] === ann && m[1] === 'tiles'), 'the other members are told');
    assert.equal(w.lever(bo.characterId, lv), 'The lever is thrown. The false wall stands open.'); assert.ok(canWalk(w, bo));
  });

  await t.test('a chest on the second level: Bo finds the trap, takes it off, picks the lock; the chest’s goods are conserved into his pack', () => {
    const ck = RES.chests.find(c => pocketOf(c[0], c[1])?.[3] === 'lk2' && !c[4] && c[2] === 1)!; assert.ok(ck);
    const spot = COL.nearestStand(W, ck[0] + .5, ck[1] + 1.2, 3)!; assert.ok(spot); moveTo(w, bo, spot.x, spot.y);
    (w as any).crng = () => .3; const c = w.chestsOf('realm').get(ck[0] + ',' + ck[1])!; c.trap = 70;
    assert.equal(w.chest(bo.characterId, { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .2);
    assert.ok(c.seen && c.seen.has(bo.characterId), 'the trap is found, by Bo');
    assert.equal(w.chest(bo.characterId, { op: 'untrap', x: ck[0], y: ck[1] }), null); ticks(w, 3); assert.equal(c.trap, 0, 'the trap is off');
    const pickBefore = SF.count(bo.ch.pack, 'lockpick'), all0 = units([bo]); out.length = 0;
    assert.equal(w.chest(bo.characterId, { op: 'open', x: ck[0], y: ck[1] }), null); ticks(w, SF.LOCK_TIME + .3);
    assert.ok(!out.some(m => m[1] === 'combat' && m[2].k === 'trap'), 'no trap fires after a disarm');
    const r = w.remains.get(c.open)!; assert.ok(r, 'the lid is up'); assert.ok(SF.count(bo.ch.pack, 'lockpick') <= pickBefore);
    const lp = SF.count(bo.ch.pack, 'lockpick') - pickBefore; const body = unitsOn(r.cont.items);
    if (r.cont.items.length) { assert.equal(w.item(bo.characterId, { op: 'takeall', from: r.nid }), null); assert.deepEqual(sorted(units([bo])), sorted(sum(all0, body, { lockpick: lp }))); }
    assert.equal(r.cont.items.length, 0); assert.ok(canWalk(w, bo));
  });

  await t.test('an untouched trap fires on whoever lifts the lid: damage, the chest still opens, the picker lives and can walk', () => {
    const ck = RES.chests.find(c => pocketOf(c[0], c[1])?.[3] === 'lk2' && !c[4] && c[2] === 1 && c[0] !== 469 || false) || RES.chests.find(c => pocketOf(c[0], c[1])?.[3] === 'lk2' && !c[4])!;
    const key = ck[0] + ',' + ck[1]; const c = w.chestsOf('realm').get(key)!; if (c.open) throw new Error('chest taken'); const spot = COL.nearestStand(W, ck[0] + .5, ck[1] + 1.2, 3)!; moveTo(w, ann, spot.x, spot.y); full(ann);
    ann.ch.skills.lockpicking.v = 1000; (w as any).crng = () => .3; c.trap = 40; const hp0 = ann.hp; out.length = 0;
    assert.equal(w.chest(ann.characterId, { op: 'open', x: ck[0], y: ck[1] }), null); ticks(w, SF.LOCK_TIME + .3);
    const ev = out.filter(m => m[0] === ann && m[1] === 'combat' && m[2].k === 'trap').map(m => m[2]); assert.equal(ev.length, 1, 'the trap fires once: ' + JSON.stringify(ev)); assert.equal(ev[0].t, ann.nid);
    assert.ok(!ann.ghost && ann.hp < hp0, `it hurt: ${hp0} → ${ann.hp}`); assert.ok(w.remains.get(c.open), 'the chest is open all the same'); assert.ok(canWalk(w, ann));
  });

  await t.test('third stair: the lowest hall; the creatures there are harder than the first hall’s kill', () => {
    takeStair(w, party, 'lk2', 'lk3'); for (const a of party) full(a);
    const { c } = fightOne('lk3', [ann, bo]); assert.ok((c.d.diff || 0) >= 48, c.type + ' diff ' + c.d.diff);
  });

  let boss!: Creature, bossRemains!: any, totalBefore: Record<string, number>, bodyUnits: Record<string, number>;
  await t.test('the False King: a short fight (his health lowered), killed by the party’s real blows', () => {
    boss = [...p.creatures].find(c => c.type === 'false_king')!; assert.ok(boss && !boss.dead && boss.d.boss === true); assert.equal(pocketOf(boss.s.x, boss.s.y)![3], 'lk3');
    boss.hp = boss.max = 140;   // QA: a full 560-hit-point boss would take minutes of ticks; the fight itself is real
    const spot = COL.nearestStand(W, boss.s.x + 1.2, boss.s.y, 4)!; party.forEach((a, i) => { const s = COL.nearestStand(W, spot.x + i * .5, spot.y, 3) || spot; moveTo(w, a, s.x, s.y); full(a); });
    totalBefore = sorted(poolUnits());
    for (const a of [ann, bo]) { assert.equal(w.setWar(a.characterId, true), null); assert.equal(w.target(a.characterId, boss.nid), null); }
    let st = 0; while (!boss.dead && st++ < 20 * 120) { w.step(); if (st % 20 === 0) for (const a of party) if (!a.ghost && a.hp < SF.maxHp(a.ch) * .6) full(a);
      if (st % 20 === 0) for (const a of [ann, bo]) if (!boss.dead && Math.hypot(a.s.x - boss.s.x, a.s.y - boss.s.y) > 1.4) { const s = COL.nearestStand(W, boss.s.x + 1, boss.s.y, 2)!; moveTo(w, a, s.x, s.y); } }   // he shifts his feet before the first blow: step in again, as a player does
    for (const a of [ann, bo]) w.setWar(a.characterId, false);
    assert.ok(boss.dead, 'the False King falls'); assert.ok(party.every(a => !a.ghost), 'no member fell');
    bossRemains = [...w.remains.values()].find(r => r.mon === 'false_king'); assert.ok(bossRemains, 'his remains'); assert.ok(bossRemains.cont.items.length > 0, 'a boss holds loot');
    assert.ok(bossRemains.cont.items.some((i: any) => i.id === 'gold'), 'gold among it'); assert.equal(bossRemains.expires - w.now > 500, true, 'a boss’s body lies for ten minutes');
    assert.equal(bossRemains.kc === ann.characterId || bossRemains.kc === bo.characterId, true, 'the kill is credited to a party member who struck it');
    bodyUnits = sorted(unitsOn(bossRemains.cont.items)); assert.deepEqual(sorted(poolUnits()), totalBefore, 'killing took nothing from the party');
  });

  await t.test('who may take: someone out of reach, a ghost and a Greenhand within two minutes are refused; nothing moves on a refusal', () => {
    const dan = join(w, 'Dan', bossRemains.s.x + 8, bossRemains.s.y, person(false)); const ph = COL.nearestStand(W, bossRemains.s.x + 7, bossRemains.s.y, 4); if (ph) moveTo(w, dan, ph.x, ph.y); w.step();
    const b0 = units([dan]), g0 = bossRemains.cont.items.length;
    const far = w.openRemains(dan.characterId, bossRemains.nid); assert.ok(far === 'Move closer to look inside.' || far === 'Those remains are gone.', 'out of reach: ' + far);
    assert.equal(w.item(dan.characterId, { op: 'takeall', from: bossRemains.nid }), 'Move within 2 m.'); assert.deepEqual(units([dan]), b0); assert.equal(bossRemains.cont.items.length, g0);
    /* Cy the Greenhand, right beside the body, inside the first two minutes of another's kill */
    moveTo(w, cy, bossRemains.s.x, bossRemains.s.y + .5); full(cy); const c0 = units([cy]); assert.ok(GH.active(cy.gh), 'still a Greenhand');
    assert.equal(w.openRemains(cy.characterId, bossRemains.nid), 'As a Greenhand you may loot another\'s kill only after two minutes.');
    assert.equal(w.item(cy.characterId, { op: 'takeall', from: bossRemains.nid }), 'As a Greenhand you may loot another\'s kill only after two minutes.'); assert.deepEqual(units([cy]), c0); assert.equal(bossRemains.cont.items.length, g0);
    /* a ghost: a member who fell cannot touch it; she is resurrected below */
    (w as any).damagePlayer(bo, 99999, 'a test'); assert.ok(bo.ghost, 'Bo has fallen'); moveTo(w, bo, bossRemains.s.x, bossRemains.s.y - .5);
    assert.equal(w.openRemains(bo.characterId, bossRemains.nid), 'Ghosts cannot handle items.'); assert.equal(w.item(bo.characterId, { op: 'takeall', from: bossRemains.nid }), 'Ghosts cannot handle items.');
    assert.equal(bossRemains.cont.items.length, g0); w.remove(dan.characterId);
  });

  await t.test('the party’s loot: Ann takes the gold item by item, the rest in one command; every unit lands once; nothing is left or duplicated', () => {
    const at = COL.nearestStand(W, bossRemains.s.x - .5, bossRemains.s.y, 3) || { x: bossRemains.s.x - .5, y: bossRemains.s.y }; moveTo(w, ann, at.x, at.y); const items0 = bossRemains.cont.items.slice(), poolWas = sorted(poolUnits()); assert.equal(w.openRemains(ann.characterId, bossRemains.nid), null);
    const first = items0[0]; assert.equal(w.item(ann.characterId, { op: 'take', from: bossRemains.nid, item: first.sid }), null);
    assert.equal(bossRemains.cont.items.some((i: any) => i.sid === first.sid), false, 'gone from the body');
    if (bossRemains.cont.items.length) assert.equal(w.item(ann.characterId, { op: 'takeall', from: bossRemains.nid }), null);
    assert.equal(bossRemains.cont.items.length, 0, 'the body is empty'); assert.deepEqual(sorted(poolUnits()), sorted(sum(poolWas, bodyUnits)), 'the party holds exactly what it had plus what the boss held');
    const g = (m: Record<string, number>) => m.gold || 0; assert.ok(g(sorted(poolUnits())) > g(totalBefore), 'gold from the boss');
    assert.equal(w.item(ann.characterId, { op: 'takeall', from: bossRemains.nid }), 'Nothing left to take.', 'a second takeall finds nothing and changes nothing'); assert.deepEqual(sorted(poolUnits()), sorted(sum(poolWas, bodyUnits)));
    assert.ok(canWalk(w, ann));
  });

  await t.test('two minutes on, Cy the Greenhand may take from another’s kill (a fresh body for her to take from: a creature Ann kills)', () => {
    const cs = levelCreatures('lk3').filter(c => c.type !== 'mimic'); assert.ok(cs.length, 'another creature in the lowest hall');
    const c = cs[0]; c.hp = Math.min(c.hp, 4); const spot = COL.nearestStand(W, c.s.x + 1.1, c.s.y, 4)!; moveTo(w, ann, spot.x, spot.y); full(ann);
    assert.equal(w.setWar(ann.characterId, true), null); assert.equal(w.target(ann.characterId, c.nid), null); let st = 0; while (!c.dead && st++ < 20 * 40) w.step(); w.setWar(ann.characterId, false); assert.ok(c.dead);
    const r = [...w.remains.values()].find(x => x.mon === c.type && Math.hypot(x.s.x - c.s.x, x.s.y - c.s.y) < 3)!; assert.equal(r.kc, ann.characterId);
    const cyAt = COL.nearestStand(W, r.s.x, r.s.y + .5, 4)!; cy.s.sect = r.s.sect; moveTo(w, cy, cyAt.x, cyAt.y);   // onto the body's level too: her last walk may have ended on a stair full(cy); assert.equal(w.openRemains(cy.characterId, r.nid), 'As a Greenhand you may loot another\'s kill only after two minutes.');
    ticks(w, 125); const before = units([cy]), body = unitsOn(r.cont.items); assert.equal(w.openRemains(cy.characterId, r.nid), null, 'after two minutes');
    if (r.cont.items.length) { assert.equal(w.item(cy.characterId, { op: 'takeall', from: r.nid }), null); assert.deepEqual(sorted(units([cy])), sorted(sum(before, body))); }
    assert.ok(canWalk(w, cy));
  });

  await t.test('a fallen member is brought back: Bo’s ghost cannot act, then returns at a shrine whole, with his belongings, and can walk', () => {
    assert.ok(bo.ghost); const kept = sorted(units([bo])); const body = [...w.remains.values()].find(r => r.owner === bo.characterId);
    /* full loot: his belongings lie on his body in the dungeon (or, as a Greenhand, stayed with him); either way nothing has been counted twice */
    const onBody = body ? sorted(unitsOn(body.cont.items)) : {};
    const total = sorted(sum(kept, onBody));
    assert.equal(w.resurrect(bo.characterId, 'shrine'), 'Walk to a shrine or a healer to be restored.', 'no shrine in the dungeon'); assert.ok(bo.ghost);
    assert.equal(w.resurrect(bo.characterId, 'bound'), null, 'the ghost returns to the shrine its soul is bound to'); assert.ok(!bo.ghost, 'alive again'); assert.ok(bo.hp > 0);
    assert.equal(where(bo), 'surface', 'a shrine stands above ground'); assert.ok(canWalk(w, bo));
    const nowOnBody = body && w.remains.get(body.nid) ? sorted(unitsOn(body.cont.items)) : {};
    assert.deepEqual(sorted(sum(units([bo]), nowOnBody)), total, 'his goods are on him or on his body, none lost, none doubled');
  });

  await t.test('the climb: Ann and Cy walk up the stairs to the surface; the party survives; nobody is stuck', () => {
    const pair = [ann, cy];
    takeStair(w, pair, 'lk3', 'lk2'); takeStair(w, pair, 'lk2', 'lk1'); takeStair(w, pair, 'lk1', 'surface');
    for (const a of pair) { assert.equal(where(a), 'surface'); assert.ok(!a.ghost); assert.ok(canWalk(w, a)); }
    assert.equal(w.partyOf(ann.characterId)!.members.length, 3, 'still one party');
    assert.ok(w.stats.stairs >= 3 * 3 + 2 * 3, 'every stair counted: ' + w.stats.stairs);
  });
});
