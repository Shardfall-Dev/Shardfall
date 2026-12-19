/* Ground items and rare spawns (owner 2026-12-19, docs/design/GROUND_ITEMS.md): the rules (src/rules.js SF.GROUND, src/furniture.js
   SF.RARES.FINDS / SPOTS / SPAWN), every spot on open ground in the server's world, and the server's spots (rarespots.ts) through a
   spawn, a pick-up, the wait after it, and a restart. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import fs = require('node:fs');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const RA = SF.RARES; const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const noSpawn = Object.assign({}, DATA, { spawners: [] });
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
const ctx = MV.ctxFor(SF, ch());
const join = (w: World, name: string, x: number, y: number): any => { w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: ctx.stamMax, ctx, ch: ch() } as any); return w.actors.get(name)!; };
async function server(store: MemoryWorldStore, clock: { ms: number }) {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const living = new Living(w, store, { now: () => clock.ms, log: () => {} });
  await living.boot([REALM]);
  return { w, living };
}
const rares = (w: World) => [...w.remains.values()].filter(r => r.pile && r.pk === 'rare');

test('ground rules: a drop spiral that stays within reach, one thing or a heap, its name', () => {
  assert.equal(SF.GROUND.life, 3600, 'an hour, as the old game');
  const spots = Array.from({ length: 30 }, (_, n) => SF.GROUND.spot(n));
  assert.equal(JSON.stringify(spots[0]), '[0,0]'); for (const [dx, dy] of spots) assert.ok(Math.hypot(dx, dy) <= SF.GROUND.ring + 1e-3);
  assert.equal(new Set(spots.slice(0, 12).map(s => s.join())).size, 12, 'the first dozen drops lie apart');
  assert.equal(JSON.stringify(SF.GROUND.place(10, 10, 3, () => false)), '[10,10]', 'no open ground beside: at the feet');
  const a = SF.newItem('arrow', 12), b = SF.newItem('bandage', 1);
  assert.equal(SF.GROUND.one([a]), a); assert.equal(SF.GROUND.one([a, b]), null); assert.equal(SF.GROUND.one([]), null);
  assert.equal(SF.GROUND.name(a), '12 ' + SF.ITEMS.arrow.n); assert.equal(SF.GROUND.name(b), SF.ITEMS.bandage.n);
});

test('rare finds: rare, traded, never sold to a keeper, priced 0, with a backpack picture; every pool resolves', () => {
  const icons = fs.readFileSync(path.join(ROOT, 'src', 'backpack-icons.js'), 'utf8'), rect = JSON.parse(/"rect":(\{.*?\})/.exec(icons)![1]);
  for (const [id] of RA.FINDS) {
    const d = SF.ITEMS[id]; assert.ok(d && d.rare && d.trade && d.nosell && d.find && !d.furn, id); assert.equal(SF.PRICES[id], 0, id);
    assert.ok(rect[id], id + ' has a backpack icon'); assert.ok(RA.isFind(id));
  }
  const rng = () => .5;
  for (const s of RA.SPOTS) { const it = RA.spotItem(s, rng); assert.ok(it && SF.ITEMS[it.id] && SF.ITEMS[it.id].rare, s[0]); if (!s[3].startsWith('dg:')) assert.equal(it.id, s[3]); else assert.ok(RA.POOL[s[3].slice(3)].includes(it.id), s[0]); }
  assert.equal(new Set(RA.SPOTS.map((s: any) => s[0])).size, RA.SPOTS.length, 'spot ids are unique');
  assert.ok(RA.SPAWN.first[0] > 0 && RA.SPAWN.again[0] >= 86400 && RA.SPAWN.life >= 3600);
});

test('every rare spot stands on open ground in the server\'s world', () => {
  for (const [id, x, y] of RA.SPOTS) for (const [a, b] of [[0, 0], [-.3, -.3], [.3, .3], [-.3, .3], [.3, -.3]]) assert.ok(COL.canStand(T.world, x + a, y + b), id + ' at ' + x + ',' + y + ' is open ground');
});

test('a spot puts its find down when its wait is over, the find is a ground item anyone can pick up, then the spot waits days', () => {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF }, economy: ECO }); w.openRealm(REALM, false);
  w.ledger = new Ledger();
  assert.equal(rares(w).length, 0);
  w.rareSpots.step(); assert.equal(rares(w).length, 0, 'nothing at once: each spot first waits');
  const s = RA.SPOTS[0]; const st = w.rareSpots.spot(REALM, s[0])!; assert.ok(st.at - w.now >= RA.SPAWN.first[0] && st.at - w.now <= RA.SPAWN.first[1]);
  w.rareSpots.hurry(REALM); w.rareSpots.step();
  assert.equal(rares(w).length, RA.SPOTS.length, 'every spot now has its find');
  const r = rares(w).find(g => g.s.x === s[1] && g.s.y === s[2])!; assert.ok(r); assert.equal(r.cont.items.length, 1); assert.equal(r.cont.items[0].id, s[3]);
  assert.equal(Math.round(r.expires - w.now), RA.SPAWN.life);
  assert.deepEqual(w.remainsPayload(r).one, [s[3], 1], 'everyone in view sees what it is');
  w.rareSpots.step(); assert.equal(rares(w).length, RA.SPOTS.length, 'one at a time per spot');
  const a = join(w, 'Finder', s[1] + .5, s[2]);
  assert.equal(w.item('Finder', { op: 'takeall', from: r.nid }), null);
  assert.ok(a.ch.pack.items.some((i: any) => i.id === s[3]), 'in the finder\'s pack'); assert.equal(w.remains.has(r.nid), false, 'the ground item is gone');
  w.rareSpots.step(); const st2 = w.rareSpots.spot(REALM, s[0])!;
  assert.equal(st2.nid, null); assert.ok(st2.at - w.now >= RA.SPAWN.again[0] && st2.at - w.now <= RA.SPAWN.again[1], 'the spot waits a day or more');
  w.rareSpots.step(); assert.equal(rares(w).length, RA.SPOTS.length - 1, 'and stays empty meanwhile');
});

test('a find still lying through a restart keeps its spot; the waits are rolled afresh', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  A.w.rareSpots.hurry(REALM); A.w.rareSpots.step(); const n = rares(A.w).length; assert.equal(n, RA.SPOTS.length);
  const ids = rares(A.w).map(r => r.id).sort();
  await A.living.save(); clock.ms += 60_000;
  const B = await server(store, clock);
  assert.deepEqual(rares(B.w).map(r => r.id).sort(), ids, 'every find is back, still a rare pile');
  for (const r of rares(B.w)) assert.ok(r.expires - B.w.now > RA.SPAWN.life - 120, 'keeping its day');
  B.w.rareSpots.hurry(REALM); B.w.rareSpots.step(); assert.equal(rares(B.w).length, n, 'no spot puts down a second find');
});
