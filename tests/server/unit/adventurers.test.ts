/* MP-04-04d, Living World step 6 part 4: the wandering adventurers online (server/src/world/adventurers.ts; docs/server/ADVENTURERS.md).
   Six named adventurers live in Vespar, Mynoc and Moonglen, go out along exported ways to their hunting grounds, fight with the
   build's blows and spells, heal themselves, go home by the game's own decisions (SIM.advChoose), die with a body and come back.
   Near a character every blow is stepped; with nobody near a fight is settled at once. They answer Tobin's cry for help. */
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
import { checkAdventurers, adventurersSystem, ADVENT, type Adv } from '../../../server/src/world/adventurers';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const AD = FD.adventurers!.filter(a => !a.crim), RD = FD.trader!.raid!;   // the lawful six (the Ashfen outlaws: adventurer-outlaws.test.ts)
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number, seed = 5) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  w.openRealm('realm');
  return { w, out, c, A: w.advsOf('realm')!, m: w.folk.get('realm')!.merchant! };
}
const steps = (w: World, n: number, c?: { t: number }) => { for (let i = 0; i < n; i++) { w.step(); if (c) c.t += 50; } };
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
const remainsOf = (w: World) => [...(w as any).remains.values()] as any[];
const named = (A: { list: Adv[] }, n: string) => A.list.find(a => a.d.name.startsWith(n))!;
/* put an adventurer at its ground, hunting there */
function atGround(w: World, a: Adv, g: number) {
  const G = a.d.grounds[g]; a.g = g; a.wi = G.path.length; a.f.s.x = G.x; a.f.s.y = G.y; (w as any).place(a.f); a.mode = 'hunt'; a.gameAt = w.now; a.thinkAt = 0;
}

test('the export: six lawful adventurers, homes and every way to a hunting ground walkable with every door shut; the road watch hears the ambush point', () => {
  assert.equal(AD.length, SIM.ADV_ROSTER.length); assert.deepEqual(AD.map(a => a.name), JSON.parse(JSON.stringify(SIM.ADV_ROSTER.map((r: any[]) => r[0]))));
  const w = COL.view(T.world); w.doors.forEach((_d, i) => COL.setDoor(w, i, false));
  for (const a of AD) {
    assert.ok(SIM.ADV_STYLES[a.style], a.style); assert.ok(COL.canStand(w, a.home[0], a.home[1]), a.id + ' home');
    assert.ok(a.grounds.filter(g => !g.road).length >= 2, a.id + ' has grounds');
    for (const g of a.grounds) {
      const P = g.path; assert.deepEqual(P[0], a.home);
      for (let i = 1; i < P.length; i++) { const n = Math.ceil(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 6); for (let k = 0; k <= n; k++) assert.ok(COL.canStand(w, P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / n, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / n), a.id + ' ' + g.key + ' leg ' + i); }
      if (!g.road) { const sp = DATA.spawners.find(s => s.key === g.key)!; assert.ok(sp, g.key); assert.ok(Math.hypot(sp.x - g.x, sp.y - g.y) < 6, 'the ground is at its spawner'); }
    }
    const road = a.grounds.find(g => g.road);
    if (FD.trader!.route.includes(a.town)) { assert.ok(road, a.id + ' watches the road'); assert.ok(Math.hypot(road!.x - RD.spot[0], road!.y - RD.spot[1]) < SIM.AMB_CFG.help - 5); }
    else assert.ok(!road, a.id + ' lives off the road');
  }
  const bad = JSON.parse(JSON.stringify(AD)); bad[0].grounds[0].path[0] = [1, 2]; assert.throws(() => checkAdventurers(bad), /bad ground/);
  const bad2 = JSON.parse(JSON.stringify(AD)); bad2[1].style = 'necromancer'; assert.throws(() => checkAdventurers(bad2, SIM.ADV_STYLES), /unknown style/);
});

test('they fight as the offline adventurers: health from SIM.ADV_STYLES\' outfit, the kit topped up to ADV_CFG.stock', () => {
  const { A } = world(10);
  assert.equal(A.list.length, 8); assert.equal(A.list.filter(a => a.d.crim).length, 2);
  for (const a of A.list) {
    const D = SIM.ADV_STYLES[a.d.style]; assert.equal(a.fr.max, Math.round(SF.maxHp({ str: D.str })), a.d.id); assert.equal(a.fr.hp, a.fr.max);
    assert.equal(a.mode, 'town'); assert.deepEqual([a.f.s.x, a.f.s.y], a.d.home);
  }
  assert.equal(named(A, 'Dara').sup.arrow, SIM.ADV_CFG.stock.arrow); assert.equal(named(A, 'Elsbeth').sup.bandage, 0); assert.ok(named(A, 'Elsbeth').sup.reagent >= SIM.ADV_CFG.stock.reagent);
});

test('nobody online: they go out, hunt, settle their fights, come home and rest; the creatures they kill leave remains in their name', () => {
  const { w, A, c } = world(10);
  const names = new Set(AD.map(a => a.name.split(',')[0]));
  steps(w, 20 * 60 * 15, c);
  assert.ok(A.stats.outings >= 6, 'outings: ' + A.stats.outings); assert.ok(A.stats.returns >= 3, 'returns: ' + A.stats.returns);
  assert.ok(A.stats.settled > 0 && A.stats.kills > 0, JSON.stringify(A.stats));
  assert.ok(remainsOf(w).some(r => names.has(r.killer)), 'remains credited to an adventurer');
  assert.ok(A.stats.casts > 0, 'the mage and the healer cast'); assert.equal(A.stats.swings, 0, 'nothing stepped with nobody near');
  for (const a of A.list) if (a.fr.dead === null && !['town', 'travel', 'reclaim'].includes(a.mode)) { const G = a.G[a.g]; assert.ok(G, a.d.id + ' has a ground while out (' + a.mode + ')'); }   // MP-04-04e part 2: moving on, or back for its body, it has none
});

test('someone near: the hunt is stepped blow by blow at its ground, nothing settled', () => {
  const { w, A, out } = world(10);
  const a = named(A, 'Brenna'); const g = a.d.grounds.findIndex(x => !x.road); atGround(w, a, g);
  for (const o of A.list) if (o.d.crim) o.thinkAt = 1e12;   // the outlaws' own fights far away are settled; this is Brenna's
  const v = join(w, a.f.s.x + 4, a.f.s.y + 3); v.hp = 1e6;
  const pop = w.populations.get('realm')!, G = a.d.grounds[g];
  const prey = [...pop.creatures].find(c => !c.dead && !c.pet && !c.hidden && !c.sp.camp && c.d.temper !== 'passive' && c.d.temper !== 'timid' && !c.d.boss && (c.d.diff ?? 30) < 50 && (c.d.diff ?? 30) >= 25 && !c.d.flee);   // a fight that stays put: no pest that bolts and leads her out of sight
  assert.ok(prey, 'game for the ground'); prey!.s.x = a.f.s.x + 3; prey!.s.y = a.f.s.y; (w as any).place(prey);
  for (let k = 0; k < 20 * 60 && !A.stats.swings; k++) w.step();
  for (let k = 0; k < 20 * 30; k++) w.step();
  assert.ok(A.stats.swings > 0, 'swings: ' + JSON.stringify(A.stats));
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.a === a.f.nid && (p.k === 'hit' || p.k === 'miss')), 'the character sees its blows');
  assert.equal(A.stats.settled, 0);
});

test('Tobin cries for help: an adventurer within AMB_CFG.help comes to him and takes on what is on him', () => {
  const { w, A, m } = world(10);
  steps(w, FOLK.thinkTicks + 1); assert.equal(m.st.phase, 'travel'); m.st.d = 150; steps(w, 2);
  const a = named(A, 'Aldric'), far = named(A, 'Dara'), road = a.d.grounds.findIndex(g => g.road);
  atGround(w, a, road); a.f.s.x = m.tobin.s.x + 20; a.f.s.y = m.tobin.s.y + 10; (w as any).place(a.f);
  atGround(w, far, 0);
  const tf = m.fighterOf(m.tobin)!; m.hurt(tf, 3, { nid: 1, name: 'grey wolf', creature: true, raider: false, raiders: 0 });
  assert.equal(a.mode, 'help'); assert.ok(a.help); assert.equal(A.stats.helps, 1); assert.notEqual(far.mode, 'help', 'too far to hear');
  const d0 = Math.hypot(a.f.s.x - a.help!.x, a.f.s.y - a.help!.y); steps(w, 20 * 4);
  assert.ok(Math.hypot(a.f.s.x - a.help!.x, a.f.s.y - a.help!.y) < d0 - 3, 'it hurries to him');
  /* a creature on Tobin is a foe it takes on */
  const pop = w.populations.get('realm')!, wolf = [...pop.creatures].find(c => !c.dead && !c.pet && c.d.temper !== 'passive' && !c.sp.camp)!;
  wolf.s.x = m.tobin.s.x + 1; wolf.s.y = m.tobin.s.y; (w as any).place(wolf); wolf.state = 'stalk'; wolf.target = m.tobin.nid;
  a.f.s.x = m.tobin.s.x + 4; a.f.s.y = m.tobin.s.y + 2; (w as any).place(a.f); a.thinkAt = 0; m.st.d = m.st.d; m.tobin.speed = 0;
  const v = join(w, a.f.s.x + 28, a.f.s.y + 3); v.hp = 1e6;
  steps(w, FOLK.thinkTicks + 1);
  assert.equal(a.fr.foe, wolf.nid, 'it goes for what is on him'); assert.equal(a.mode, 'fight');
});

test('a character strikes an adventurer: a crime, it fights back; the kill is a murder with a body holding its kit; its ghost walks to a healer', () => {
  const { w, A, out } = world(10);
  const a = named(A, 'Corvin'); const v = join(w, a.f.s.x + .8, a.f.s.y + .3); v.hp = 1e6;
  assert.equal(w.target('Wren', a.f.nid), null, 'it may be chosen');
  for (let k = 0; k < 20 * 90 && a.fr.dead === null; k++) { w.step(); if (a.fr.hp > 1) a.fr.hp = 1; a.tend = null; a.potAt = 1e12; if (Math.hypot(v.s.x - a.f.s.x, v.s.y - a.f.s.y) > .9) { v.s.x = a.f.s.x + .8; v.s.y = a.f.s.y + .3; (w as any).place(v); } }
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.k === 'law' && p.ph === 'crime'), 'a crime');
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.a === a.f.nid && p.t === v.nid), 'it struck back in self-defence');
  assert.notEqual(a.fr.dead, null, 'it fell');
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.k === 'law' && p.ph === 'reported'), 'a murder count');
  const body = remainsOf(w).find(r => r.owner === a.d.id)!; assert.ok(body, 'its body');
  for (const id of ['kryss', 'studded_tunic', 'gold']) assert.ok(body.cont.items.some((it: any) => it.id === id), 'on the body: ' + id);
  assert.equal(A.stats.deaths, 1);
  assert.equal(a.mode, 'ghost'); assert.equal(a.f.act, 'ghost'); assert.equal(a.body, body.id); assert.equal(A.combatant(a.f.nid), null, 'a ghost cannot be struck');   // MP-04-04e part 2 (adventurer-life.test.ts)
});

test('a creature\'s blow lands on an adventurer through creatureBlow, and it turns on the creature; a creature can chase it', () => {
  const { w, A, out } = world(10);
  const a = named(A, 'Aldric'); atGround(w, a, a.d.grounds.findIndex(g => !g.road)); const v = join(w, a.f.s.x + 28, a.f.s.y + 5); v.hp = 1e6;
  const pop = w.populations.get('realm')!, c = [...pop.creatures].find(x => !x.dead && !x.pet && x.d.temper !== 'passive' && x.d.temper !== 'timid' && !x.sp.camp && (x.d.diff ?? 30) >= 40)!;
  c.s.x = a.f.s.x + 1; c.s.y = a.f.s.y; (w as any).place(c);
  for (let k = 0; k < 40 && a.fr.lastHit < -1e8; k++) (w as any).creatureHitsFolk(c, a.f.nid);
  assert.ok(a.fr.lastHit > -1e8, 'struck');
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.a === c.nid && p.t === a.f.nid), 'the blow is shown');
  assert.equal(a.fr.foe, c.nid, 'it fights back'); assert.equal(a.mode, 'fight');
  assert.ok((w as any).host.folkView('realm', a.f.nid), 'a creature can have it as its quarry');
});

test('the living system: where each is, what it does, its health and supplies, a death on the world clock', () => {
  const { w, A, c } = world(10);
  steps(w, 20 * 60 * 3, c);
  const a = named(A, 'Fenwick'), b = named(A, 'Dara'); atGround(w, b, 0); b.fr.hp = 30; b.sup.arrow = 17;
  a.fr.dead = w.now - 100; a.fr.hp = 0;
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const o = world(10), A2 = o.A;
  adventurersSystem(() => A2).restore({ version: ADVENT.version, data: snap }, 50);
  const b2 = named(A2, 'Dara'), a2 = named(A2, 'Fenwick');
  assert.equal(b2.mode, 'hunt'); assert.equal(b2.g, 0); assert.equal(b2.fr.hp, 30); assert.equal(b2.sup.arrow, 17);
  assert.ok(Math.hypot(b2.f.s.x - b.f.s.x, b2.f.s.y - b.f.s.y) < .5);
  assert.notEqual(a2.fr.dead, null); assert.ok(Math.abs(o.w.now - a2.fr.dead! - 150) < 1, 'dead 100 s + 50 s away');
  assert.throws(() => adventurersSystem(() => A2).restore({ version: 9, data: snap }, 0), /unknown version/);
  /* a row from nowhere is dropped, not trusted */
  const r = A2.unpack({ v: ADVENT.version, list: [{ id: 'npc:nobody', mode: 'hunt', x: 1, y: 1, hp: 1, g: 0, wi: 0 }, { id: b.d.id, mode: 'hunt', x: 1, y: 1, hp: 1, g: 99, wi: 0 }] }, 0);
  assert.equal(r.dropped, 2);
});
