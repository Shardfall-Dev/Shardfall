/* MP-04-01c, Living World step 7: raids on the travelling merchant online (server/src/world/raids.ts, merchant.ts; docs/server/MERCHANT.md).
   Brigand's Rest sends a party down to the ambush point when Tobin sets out with a full cart; they lie in wait, rise when he comes,
   and go for the cargo; Hale fights them. With nobody near the fight is settled at once; near a character it is stepped blow by
   blow. Tobin and Hale can be struck by characters too (a crime: both are innocent), die with a body and come back. What the raiders
   carry is saved with the raid and falls where one is killed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk, FOLK } from '../../../server/src/world/townsfolk';
import { checkTrader, NPC_FIGHT, merchantSystem, TRADER } from '../../../server/src/world/merchant';
import { raidsSystem, RAIDS } from '../../../server/src/world/raids';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const TD = FD.trader!, RD = TD.raid!;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number, seed = 5) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  w.openRealm('realm');
  return { w, out, c, m: w.folk.get('realm')!.merchant!, raids: w.raidsOf('realm')! };
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
/* how far along his road to Vespar the ambush point lies */
const road = TD.roads['mynoc>vespar'];
function along(x: number, y: number) {
  let best = 0, bd = Infinity, acc = 0;
  for (let i = 1; i < road.length; i++) { const [ax, ay] = road[i - 1], [bx, by] = road[i], L = Math.hypot(bx - ax, by - ay), k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (L * L || 1)));
    const d = Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y); if (d < bd) { bd = d; best = acc + L * k; } acc += L; }
  return { d: best, off: bd };
}
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
const brigands = (w: World) => [...w.populations.get('realm')!.creatures].filter(c => c.sp.camp === RD.camp);
const remainsOf = (w: World) => [...(w as any).remains.values()] as any[];

test('the export: Brigand\'s Rest, an ambush point on his road outside both towns, and a walkable way down to it', () => {
  assert.equal(RD.camp, 'brigands');
  const camp = DATA.camps.find(c => c.id === 'brigands')!; assert.ok(camp.raids, 'a raiding camp');
  assert.ok(Math.hypot(RD.path[0][0] - camp.x, RD.path[0][1] - camp.y) < 4, 'the way starts at the camp');
  const last = RD.path[RD.path.length - 1]; assert.ok(Math.hypot(last[0] - RD.spot[0], last[1] - RD.spot[1]) < 2.5, 'and ends at the ambush point');
  assert.ok(along(RD.spot[0], RD.spot[1]).off < 10, 'the point is beside his road (the offline spot on the cart road of the map)');
  for (const t of TD.route) { const m = TD.markets[t]; assert.ok(Math.hypot(m[0] - RD.spot[0], m[1] - RD.spot[1]) > SIM.AMB_CFG.clear, 'out of ' + t); }
  const w = COL.view(T.world); w.doors.forEach((_d, i) => COL.setDoor(w, i, false));
  for (let i = 1; i < RD.path.length; i++) { const [ax, ay] = RD.path[i - 1], [bx, by] = RD.path[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 6);
    for (let j = 0; j <= n; j++) assert.ok(COL.canStand(w, ax + (bx - ax) * j / n, ay + (by - ay) * j / n), 'leg ' + i); }
  const bad = JSON.parse(JSON.stringify(TD)); bad.raid.path = [[1, 2]]; assert.throws(() => checkTrader(bad), /bad trader raid/);
});

test('Tobin and Hale fight as the offline NPC combatants: their health from NPC_FIGHT', () => {
  const { m } = world(10);
  const t = m.fighterOf(m.tobin)!, h = m.fighterOf(m.hale)!;
  assert.equal(t.max, Math.round(SF.maxHp({ str: NPC_FIGHT.trader.str }) * NPC_FIGHT.trader.hp));
  assert.equal(h.max, Math.round(SF.maxHp({ str: NPC_FIGHT.guard.str }) * NPC_FIGHT.guard.hp));
  assert.ok(h.max > t.max); assert.equal(t.hp, t.max); assert.ok(m.tobinUp && m.haleUp);
});

test('nobody online: the camp sends a party when he sets out, it lies in wait, strikes, and the fight is settled; the haul is carried home', () => {
  const outcomes: string[] = [];
  for (const seed of [5, 11, 23]) {
    const { w, m, raids } = world(10, seed); assert.ok(raids, 'the realm has raids');
    raids.at = 0;   // no waiting for the first raid of the day
    const before = brigands(w).length; assert.ok(before >= SIM.AMB_CFG.minSize, 'bandits at the camp: ' + before);
    steps(w, FOLK.thinkTicks + 1);
    assert.equal(m.st.phase, 'travel'); assert.ok(raids.raid, 'a raid: ' + raids.lastWhy); assert.equal(raids.raid!.phase, 'out');
    assert.ok(raids.raid!.members.length >= 2 && raids.raid!.members.length <= SIM.AMB_CFG.size);
    const party = raids.raid!.members.map(x => x.c);
    m.st.d = 0; steps(w, 20 * 40);   // he dawdles at the start (held back); they get down to the road
    assert.equal(raids.raid!.phase, 'wait', 'in position');
    assert.ok(party.every(c => c.hidden), 'lying hidden');
    const sd = along(RD.spot[0], RD.spot[1]).d; m.st.d = sd - 25;
    for (let k = 0; k < 20 * 60 && raids.stats.strikes === 0; k++) w.step();
    assert.equal(raids.stats.strikes, 1, 'they rose');
    for (let k = 0; k < 20 * 120 && raids.raid; k++) w.step();
    assert.ok(raids.stats.settled >= 1, 'settled with nobody near');
    const carried = [...raids.carry.values()].reduce((a, l) => a + l.length, 0);
    assert.equal(carried + raids.stats.carriedFell, raids.stats.robbed, 'everything taken is carried or fell with its carrier');
    if (!m.tobinUp) assert.ok(raids.stats.kills === 1 || remainsOf(w).some(r => r.owner === TD.id), 'his body');
    outcomes.push(!m.tobinUp ? 'killed' : m.stats.drops ? 'dropped' : 'escaped');
    if (raids.raid) assert.equal(raids.raid.phase, 'home');
  }
  assert.ok(outcomes.length === 3, outcomes.join());
});

test('someone near: the raid is stepped blow by blow, raiders on Tobin and Hale on them', () => {
  const { w, m, raids, out } = world(10, 11); raids.at = 0;
  steps(w, FOLK.thinkTicks + 1); assert.ok(raids.raid); m.st.d = 0; steps(w, 20 * 40); assert.equal(raids.raid!.phase, 'wait');
  const a = join(w, RD.spot[0] + 20, RD.spot[1] - 16); a.hp = 1e6;   // a bystander who will not fall, come up once they lie hidden
  const sd = along(RD.spot[0], RD.spot[1]).d; m.st.d = sd - 20;
  for (let k = 0; k < 20 * 90 && (raids.raid && (raids.raid.phase as string) !== 'home'); k++) w.step();
  const party = new Set(brigands(w).map(c => c.nid).concat((raids.raid ? raids.raid.members : []).map(x => x.c.nid)));
  const hits = out.filter(([v, t, p]) => v === a && t === 'combat' && (p.k === 'hit' || p.k === 'miss' || p.k === 'parry'));
  assert.ok(hits.some(([, , p]) => p.t === m.tobin.nid), 'blows at Tobin');
  assert.ok(hits.some(([, , p]) => p.a === m.hale!.nid), 'Hale swings');
  assert.equal(raids.stats.settled, 0, 'nothing settled at a distance');
  assert.ok(out.some(([v, t, p]) => v === a && t === 'combat' && p.k === 'raid' && p.ph === 'strike'), 'told they rose');
  void party;
});

test('a character strikes Tobin: a crime, Hale fights back, the kill is a murder with a body; he is back at Mynoc ten minutes later', () => {
  const { w, m, out } = world(10);
  steps(w, FOLK.thinkTicks + 1); m.st.d = 200; steps(w, 2);
  const a = join(w, m.tobin.s.x + .8, m.tobin.s.y + .3); a.hp = 1e6;
  assert.equal(w.target('Wren', m.tobin.nid), null, 'he may be chosen');
  const cargo = m.st.cargo.map(c => c.id);
  for (let k = 0; k < 20 * 20 && m.tobinUp; k++) { m.tobin.speed = 0; w.step(); if (m.fighterOf(m.tobin)!.hp > 5) m.fighterOf(m.tobin)!.hp = 5; if (a.s.x !== m.tobin.s.x) { a.s.x = m.tobin.s.x + .8; a.s.y = m.tobin.s.y + .3; (w as any).place(a); } }
  assert.ok(out.some(([v, t, p]) => v === a && t === 'combat' && p.k === 'law' && p.ph === 'crime'), 'a crime');
  assert.notEqual((w as any).notoOf(a), 'innocent');
  assert.ok(!m.tobinUp, 'he fell');
  assert.ok(out.some(([v, t, p]) => v === a && t === 'combat' && p.k === 'law' && p.ph === 'reported'), 'a murder count');
  const body = remainsOf(w).find(r => r.owner === TD.id)!; assert.ok(body, 'his body');
  for (const id of cargo) assert.ok(body.cont.items.some((it: any) => it.id === id), 'the cargo on him: ' + id);
  assert.ok(body.cont.items.some((it: any) => it.id === 'gold'), 'his purse'); assert.ok(body.cont.items.some((it: any) => it.id === 'dagger'), 'his dagger');
  assert.ok(out.some(([v, t, p]) => v === a && t === 'combat' && p.a === m.hale!.nid && p.t === a.nid), 'Hale goes for the criminal');
  assert.deepEqual(m.st.cargo, []);
  /* ten minutes later, at Mynoc's market with an empty cart */
  m.fighterOf(m.tobin)!.dead = w.now - 800; a.s.x = 10; a.s.y = 10; (w as any).place(a); steps(w, FOLK.thinkTicks + 1);
  assert.ok(m.tobinUp); assert.equal(m.st.town, 'mynoc'); assert.equal(m.fighterOf(m.tobin)!.hp, m.fighterOf(m.tobin)!.max);
});

test('spells and pets are not for Tobin or Hale (as offline: magic.js isLiving and petCommand take creatures and people, never townsfolk)', () => {
  const { w, m } = world(10);
  steps(w, FOLK.thinkTicks + 1);
  const a = join(w, m.tobin.s.x + .8, m.tobin.s.y + .3); steps(w, 2);
  for (const nid of [m.tobin.nid, m.hale!.nid]) {
    a.mg.held = { id: 'magery.12', scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0;
    assert.match(String(w.cast('Wren', { op: 'release', nid })), /needs a living target/, 'a harmful spell is refused');
    assert.ok(a.mg.held, 'and stays held');
    (w as any).livePets = () => [{ nid: 99999, s: a.s, pet: {} }];   // a pet of hers (only its presence matters here)
    assert.match(String((w as any).petCommand(a, 'attack', undefined, nid)), /Select a creature or someone/, 'pets are not sent at him');
  }
  assert.equal((w as any).notoOf(a), 'innocent', 'nothing was done: no crime');
});

test('a raider struck badly hurt makes him drop the cart; he walks back for what is left once they are gone', () => {
  const { w, m } = world(10);
  steps(w, FOLK.thinkTicks + 1); m.st.d = 150; steps(w, 2);
  const tf = m.fighterOf(m.tobin)!, items = m.st.cargo.length; assert.ok(items > 0);
  m.hurt(tf, tf.max * .7, { nid: 1, name: 'road bandit', creature: true, raider: true, raiders: 2 });
  assert.equal(m.st.cargo.length, 0, 'the cart is dropped'); assert.ok(m.st.lost);
  const pile = remainsOf(w).find(r => r.id === m.st.lost!.id)!; assert.equal(pile.cont.items.length, items); assert.equal(pile.name, "Tobin's cargo");
  const pop = w.populations.get('realm')!; for (const c of [...pop.creatures]) if (!c.pet && Math.hypot(c.s.x - m.tobin.s.x, c.s.y - m.tobin.s.y) < 80) pop.banish(c);   // whatever roams that stretch of road (no fright to keep him hurrying)
  steps(w, FOLK.thinkTicks * 8);   // he hurried on; the fight is over: back for his goods
  for (let k = 0; k < 20 * 60 && m.st.lost; k++) w.step();
  assert.equal(m.st.lost, null); assert.equal(m.st.cargo.length, items, 'back on the cart'); assert.ok(m.stats.recovered > 0);
  assert.ok(!remainsOf(w).includes(pile), 'the pile is gone');
});

test('the living system: what raiders carry is saved; a carrier gone leaves it at the camp; one killed drops it where it falls', () => {
  const { w, raids } = world(10);
  const [c1, c2] = brigands(w); const loot = [SF.newItem('ironbar', 3), SF.newItem('gold', 40)]; (adapter as any); for (const it of loot) it.sid = 's' + Math.random().toString(36).slice(2);
  raids.carry.set(c1.id, loot);
  const snap = JSON.parse(JSON.stringify(raidsSystem(() => raids).snapshot()));
  assert.equal(snap.carry.length, 1); assert.equal(snap.carry[0].items.length, 2);
  const b = world(10), r2 = b.raids;
  const id = brigands(b.w)[0].id; snap.carry[0].id = id;
  raidsSystem(() => r2).restore({ version: RAIDS.version, data: snap }, 0);
  assert.equal(r2.carry.get(id)!.length, 2);
  /* killed: the haul on the ground where it fell */
  const c = brigands(b.w).find(x => x.id === id)!, n0 = remainsOf(b.w).length;
  b.w.populations.get('realm')!.kill(c, null);
  assert.ok(remainsOf(b.w).some(r => r.name === 'stolen goods' && r.cont.items.some((it: any) => it.id === 'ironbar')), 'stolen goods'); assert.ok(remainsOf(b.w).length > n0);
  /* a carrier no longer in the world: at the camp */
  const d = world(10); snap.carry[0].id = 'mon:bandit:nobody';
  const res = d.raids.unpack(snap); assert.equal(res.atCamp, 2);
  assert.ok(remainsOf(d.w).some(r => r.name === 'stolen goods'));
  assert.throws(() => raidsSystem(() => d.raids).restore({ version: 9, data: snap }, 0), /unknown version/);
  void c2;
});

test('restart during a hidden ambush sends the same raiders home without an attack or cargo loss', () => {
  const started = world(10);
  started.raids.at = 0;
  steps(started.w, FOLK.thinkTicks + 1);
  assert.equal(started.raids.raid?.phase, 'out');
  steps(started.w, 20 * 40);
  assert.equal(started.raids.raid?.phase, 'wait');
  const members = started.raids.raid!.members.map(m => m.c.id).sort();
  assert.ok(members.length >= SIM.AMB_CFG.minSize);
  assert.ok(started.raids.raid!.members.every(m => m.c.hidden));

  // Save with Tobin close enough that resuming the old ambush could trigger a strike.
  started.m.st.d = along(RD.spot[0], RD.spot[1]).d - 4;
  const json = <T>(data: T): T => JSON.parse(JSON.stringify(data));
  const population = json(started.w.populations.get('realm')!.pack());
  const raid = json(started.raids.pack());
  const merchant = json(started.m.pack());
  assert.equal(raid.stats.strikes, 0);
  assert.ok(merchant.cargo.length > 0);

  const resumed = world(10);
  const pop = resumed.w.populations.get('realm')!;
  pop.clear();
  pop.unpack(population, 0);
  merchantSystem(() => resumed.m).restore({ version: TRADER.version, data: merchant }, 0);
  raidsSystem(() => resumed.raids).restore({ version: RAIDS.version, data: raid }, 0);
  assert.equal(resumed.raids.raid?.phase, 'home');
  assert.deepEqual(resumed.raids.raid!.members.map(m => m.c.id).sort(), members);
  const restored = resumed.raids.raid!.members.map(m => m.c);
  const populationSize = brigands(resumed.w).length;
  steps(resumed.w, 40);
  assert.ok(restored.every(c => !c.hidden), 'the retreat is no longer hidden');
  assert.equal(resumed.raids.stats.strikes, 0);
  assert.deepEqual(resumed.m.st.cargo, merchant.cargo);
  assert.equal(resumed.m.stats.drops, 0);
  assert.deepEqual([...resumed.raids.carry], []);

  for (let k = 0; k < 20 * 120 && resumed.raids.raid; k++) resumed.w.step();
  assert.equal(resumed.raids.raid, null);
  assert.ok(restored.every(c => !c.raid), 'returning members are released');
  assert.equal(brigands(resumed.w).length, populationSize);
  assert.equal(resumed.raids.stats.strikes, 0);
  assert.equal(resumed.raids.stats.robbed, 0);
});
