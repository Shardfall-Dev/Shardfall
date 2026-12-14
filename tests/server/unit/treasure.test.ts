/* MP-05-09f treasure maps online (server/src/world/treasure.ts, docs/server/DUNGEON_DEVICES.md "Treasure maps"): maps from strong
   creatures, bosses and chests, decoded with Cartography, dug up with a pickaxe; the dug chest is guarded, picked and trapped like any
   chest, pays treasureLoot, is gone when its loot decays, and is kept through a restart by the 'treasure' world system. */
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
import { inPocket } from '../../../server/src/world/travel';
import { DIG, TRAP, mapSpot, creatureMap, treasureLoot, tmapSpawner } from '../../../server/src/world/treasure';
import { CHEST } from '../../../server/src/world/chests';
import { Ledger } from '../../../server/src/world/ledger';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'realm';
let n = 0;
function digger() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
const opts = (clock = () => CLOCK_EPOCH_MS) => ({ creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, clock), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
function world() {
  const w = new World(T, opts());
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  w.ledger = new Ledger(); w.openRealm(REALM, false);
  return { w, out, saved };
}
function join(w: World, name: string, x: number, y: number, ch = digger()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1, props?: any) => { const it = SF.newItem(id, qty, props); it.sid = '10000000-0000-4000-8000-' + String(++n).padStart(12, '0'); a.ch.pack.items.push(it); return it; };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixed = (v: number) => () => v;
/* the spot a map of seed 7 points at in this world, and where its digger stands */
const PROBE = new World(T, opts()); const POP = PROBE.openRealm(REALM, false)!;
const SPOT = mapSpot(7, T.world, RES.pockets, (x, y) => POP.prot(x, y))!;
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}
function atSpot(w: World, lvl = 3) {
  const at = beside(SPOT.x, SPOT.y), a = join(w, 'Nim', at.x, at.y);
  setSkill(a, 'mining', 110);   // #506: digging is a Mining check by level (SK.digWindow, at most 60-110), as offline
  const map = give(a, 'tmap', 1, { level: lvl, seed: 7, tx: SPOT.x, ty: SPOT.y, decoded: true }); give(a, 'pickaxe');
  return { a, map };
}
const key = SPOT.x + ',' + SPOT.y;

test('protocol: decode names a map, dig may name one, neither takes anything else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'item', p })).ok, sid = '00000000-0000-4000-8000-000000000001';
  assert.ok(ok({ op: 'decode', item: sid })); assert.ok(ok({ op: 'dig' })); assert.ok(ok({ op: 'dig', item: sid }));
  for (const p of [{ op: 'decode' }, { op: 'decode', item: 'x' }, { op: 'dig', x: 1, y: 1 }, { op: 'decode', item: sid, qty: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('a map points at open, walkable wilderness: decided by its seed, never protected ground, a stair or a dungeon level', () => {
  const prot = (x: number, y: number) => POP.prot(x, y);
  for (let seed = 1; seed < 60; seed++) {
    const s = mapSpot(seed, T.world, RES.pockets, prot)!;
    assert.deepEqual(mapSpot(seed, T.world, RES.pockets, prot), s, 'the same seed, the same spot');
    assert.ok(COL.canStand(T.world, s.x + .5, s.y + .5) && !COL.stairAt(T.world, s.x + .5, s.y + .5) && !prot(s.x + .5, s.y + .5) && !inPocket(RES.pockets, s.x, s.y), JSON.stringify(s));
  }
});

test('who leaves a map: a boss always (level 4 or 5), a creature of difficulty 75 up 15 times in 100 (1-3), weaker ones never', () => {
  assert.equal(creatureMap({ diff: 74 }, fixed(0)), 0);
  assert.equal(creatureMap({ diff: 75 }, fixed(.149)), 1); assert.equal(creatureMap({ diff: 90 }, fixed(.15)), 0);
  const seq = (l: number[]) => { let i = 0; return () => l[i++]; };
  assert.equal(creatureMap({ diff: 80 }, seq([.1, .99])), 3);
  assert.equal(creatureMap({ boss: true, diff: 10 }, seq([.99, .7])), 4); assert.equal(creatureMap({ boss: true }, seq([.99, .2])), 5);
  // a strong creature's remains on the server carry it
  const { w } = world(); const at = beside(SPOT.x, SPOT.y); const a = join(w, 'Nim', at.x, at.y);
  (w as any).crng = fixed(.05); (w as any).creatureRemains(REALM, 'troll', DATA.species.troll, at.x, at.y, 0, a.info.name);
  const r = [...w.remains.values()].at(-1)!; const m = r.cont.items.find((i: any) => i.id === 'tmap');
  assert.ok(m, 'a map lies in the troll\'s remains'); assert.ok(m.level >= 1 && m.level <= 3 && Number.isInteger(m.tx) && Number.isInteger(m.ty) && Number.isSafeInteger(m.seed));
  assert.equal(w.stats.mapsDropped, 1);
});

test('decoding needs a pen and Cartography at the level\'s floor; a success marks the map and teaches, a failure leaves it', () => {
  const { w, out, saved } = world(); const at = beside(SPOT.x, SPOT.y); const a = join(w, 'Nim', at.x, at.y);
  const map = give(a, 'tmap', 1, { level: 2, seed: 7, tx: SPOT.x, ty: SPOT.y });
  assert.equal(w.item('Nim', { op: 'decode', item: map.sid }), 'You need a mapmaker\'s pen to decode a map.');
  give(a, 'mappen'); setSkill(a, 'cartography', 30);
  assert.equal(w.item('Nim', { op: 'decode', item: map.sid }), 'You cannot make anything of this level 2 map yet.');
  setSkill(a, 'cartography', 60); (w as any).crng = fixed(.999);
  assert.equal(w.item('Nim', { op: 'decode', item: map.sid }), null);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'decoded', item: map.sid, fail: true, msg: 'You fail to make anything of the map.' }); assert.ok(!map.decoded);
  (w as any).crng = fixed(.01); const s0 = saved.length;
  assert.equal(w.item('Nim', { op: 'decode', item: map.sid }), null);
  assert.equal(msgs(out, a, 'chest').at(-1).k, 'decoded'); assert.equal(msgs(out, a, 'chest').at(-1).x, SPOT.x); assert.equal(map.decoded, true);
  assert.ok(saved.length > s0, 'saved at once'); assert.equal(w.stats.mapsDecoded, 1);
  assert.match(w.item('Nim', { op: 'decode', item: map.sid })!, /^The map shows a spot near/);
  assert.equal(w.item('Nim', { op: 'decode', item: give(a, 'pickaxe').sid }), 'Choose a treasure map in your backpack.');
});

test('digging: near the spot with a pickaxe, three seconds still; the chest stands guarded and the map is dug', () => {
  const { w, out, saved } = world(); const { a, map } = atSpot(w, 4);
  // far away or without a pickaxe: refused
  const far = join(w, 'Far', a.s.x + 30, a.s.y); give(far, 'tmap', 1, { level: 1, tx: SPOT.x, ty: SPOT.y, decoded: true }); give(far, 'pickaxe');
  assert.equal(w.item('Far', { op: 'dig' }), 'You are not near the spot on any decoded map.');
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'pickaxe');
  assert.equal(w.item('Nim', { op: 'dig' }), 'You need a pickaxe to dig.'); give(a, 'pickaxe');
  // moving ends it
  assert.equal(w.item('Nim', { op: 'dig' }), null); assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'pick', job: 'dig', x: SPOT.x, y: SPOT.y, dur: DIG.time });
  ticks(w, .5); a.s.x += .5; ticks(w, .1); assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'stop' }); a.s.x -= .5;
  assert.ok(!w.chestsOf(REALM).has(key));
  const s0 = saved.length; assert.equal(w.item('Nim', { op: 'dig', item: map.sid }), null);
  ticks(w, DIG.time - .2); assert.ok(!w.chestsOf(REALM).has(key)); ticks(w, .4);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'dug', item: map.sid, x: SPOT.x, y: SPOT.y, lvl: 4 });
  assert.equal(map.dug, true); assert.ok(saved.length > s0, 'the dug map is saved at once');
  const c = w.chestsOf(REALM).get(key)!; assert.equal(c.treasure, 4); assert.equal(c.tier, 2); assert.equal(c.trap, TRAP[4]);
  assert.ok(w.tilesOf(REALM).some(t => t[0] === SPOT.x && t[1] === SPOT.y && t[2] === RES.devices.CH), 'the chest tile reaches the realm');
  const ev = out.find(m => m[1] === 'combat' && m[2].k === 'treasure')![2]; assert.equal(ev.by, a.nid); assert.equal(ev.lvl, 4);
  assert.deepEqual(ev.woke.map((x: any[]) => x[1]).sort(), [...SF.SK.TMAP_GUARDS[4]].sort(), 'the level\'s guardians rise');
  const p = w.populations.get(REALM)!;
  for (const [nid] of ev.woke) { const g = p.byNid.get(nid)!; assert.equal(g.target, a.nid); assert.equal(g.sp.key, tmapSpawner(g.type)); }
  assert.equal(w.stats.treasuresDug, 1);
  // a dug map digs no more
  assert.equal(w.item('Nim', { op: 'dig' }), 'You are not near the spot on any decoded map.');
});

test('the dug chest is picked like any chest, pays treasure, then is gone when its loot decays', () => {
  const { w, out } = world(); const { a } = atSpot(w, 3);
  w.item('Nim', { op: 'dig' }); ticks(w, DIG.time + .1);
  const c = w.chestsOf(REALM).get(key)!; c.trap = 0;
  assert.equal(w.chest('Nim', { op: 'open', x: SPOT.x, y: SPOT.y }), `A locked chest (difficulty ${SF.CHEST_DIFF[2]}). You need lockpicks.`);
  give(a, 'lockpick', 3); setSkill(a, 'lockpicking', 100); (w as any).crng = fixed(.05);
  assert.equal(w.chest('Nim', { op: 'open', x: SPOT.x, y: SPOT.y }), null); ticks(w, SF.LOCK_TIME + .1);
  const r = w.remains.get(c.open)!; assert.ok(r, 'the lid is up'); assert.equal(r.name, 'treasure chest');
  const gold = r.cont.items.filter((i: any) => i.id === 'gold').reduce((s: number, i: any) => s + i.qty, 0);
  assert.ok(gold >= SF.SK.TMAP_GOLD[3][0], 'the level\'s gold (and the tier\'s)');
  assert.ok(msgs(out, a, 'remains').some(m => m.open && m.chest));
  r.expires = w.now; ticks(w, 1.1);
  assert.ok(!w.chestsOf(REALM).has(key), 'gone for good'); assert.ok(!w.tilesOf(REALM).some(t => t[0] === SPOT.x && t[1] === SPOT.y));
});

test('treasureLoot: the tier\'s chest loot, the level\'s gold, a piece per level, and a map one level up three times in ten', () => {
  let maps: number[] = []; const map = (l: number) => { maps.push(l); return SF.newItem('tmap', 1, { level: l }); };
  const items = treasureLoot(SF, 5, fixed(.1), map);
  assert.ok(items.some((i: any) => i.id === 'gold' && i.qty === SF.SK.TMAP_GOLD[5][0] + Math.floor(.1 * (SF.SK.TMAP_GOLD[5][1] - SF.SK.TMAP_GOLD[5][0] + 1))));
  assert.equal(items.filter((i: any) => i.magic).length >= 5, true, 'eight in ten carry magic (here all)');
  assert.ok(maps.includes(5), 'one level up, at most 5'); maps = [];
  treasureLoot(SF, 1, fixed(.99), map); assert.deepEqual(maps, []);
});

test('through a restart: a dug chest comes back shut; an opened one only with its loot', async () => {
  const store = new MemoryWorldStore(), clock = { ms: CLOCK_EPOCH_MS + 900_000 };
  const boot = async () => { const w = new World(T, opts(() => clock.ms)); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = () => {}; const living = new Living(w, store, { now: () => clock.ms }); await living.boot([REALM]); return { w, out, living }; };
  const A = await boot(); const { a } = atSpot(A.w, 2);
  A.w.item('Nim', { op: 'dig' }); ticks(A.w, DIG.time + .1); assert.ok(A.w.chestsOf(REALM).has(key));
  await A.living.save();
  const B = await boot(); const c = B.w.chestsOf(REALM).get(key)!;
  assert.ok(c && c.treasure === 2 && c.trap === TRAP[2] && !c.open, 'back, shut, with its trap');
  assert.ok(B.w.tilesOf(REALM).some(t => t[0] === SPOT.x && t[1] === SPOT.y && t[2] === RES.devices.CH));
  // open it, save: it comes back open with its loot
  const b = join(B.w, 'Nim', a.s.x, a.s.y); give(b, 'lockpick', 3); setSkill(b, 'lockpicking', 100); (B.w as any).crng = fixed(.05); c.trap = 0;
  B.w.chest('Nim', { op: 'open', x: SPOT.x, y: SPOT.y }); ticks(B.w, SF.LOCK_TIME + .1); assert.ok(c.open);
  await B.living.save();
  const C = await boot(); const c2 = C.w.chestsOf(REALM).get(key)!; assert.ok(c2 && c2.open, 'its loot found it again');
  ticks(C.w, 1.1); assert.ok(C.w.chestsOf(REALM).has(key), 'kept while its loot lies there');
  // an opened chest whose loot did not come back is not rolled again
  const rows = store.rows.get(REALM)!; const g: any = rows.get('ground')!.data; g.rows = g.rows.filter((r: any) => r.k !== 'h');
  const D = await boot(); ticks(D.w, 1.1); assert.ok(!D.w.chestsOf(REALM).has(key), 'gone: no second roll of the same treasure');
  assert.ok(!D.w.tilesOf(REALM).some(t => t[0] === SPOT.x && t[1] === SPOT.y));
  void CHEST;
});
