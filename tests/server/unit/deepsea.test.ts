/* UOR-9a weather and UOR-6d deep-sea fishing on the server (shared/weather.js, shared/deepsea.js, server/src/world/gather.ts
   deepCatch, world.ts seaOf / deepAfter; docs/design/WEATHER_AND_DEEP_SEA.md). The shared rules are pure and seeded; deep water is
   the third fishing grade; a deep cast lands deep-sea fish, letters and serpents; a letter near its wreck hauls a treasure chest
   ashore and is spent (one journal row says so); the welcome carries the server's wall clock for the pages' weather. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import WX = require('../../../shared/weather');
import DS = require('../../../shared/deepsea');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources, spotAt } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { tmapSpawner } from '../../../server/src/world/treasure';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'realm';
const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
let n = 0;
function angler() {
  const v = R.validateCreation({ name: 'Finn', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['fishing', 50], ['tactics', 25], ['healing', 25]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
const opts = () => ({ creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
/* the sky over the deep casts is the wall clock's (world.ts seaOf): a storm there makes serpents likelier, and one can kill the test's
   angler and take the catch to the body. So these worlds fish under a fixed, calm sky (CALM, found below once SHORE is known). */
let CALM = 0;
function world() {
  const w = new World(T, opts()); const out: [Actor, string, any][] = [];
  if (CALM) w.wallNow = () => CALM;
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = () => {};
  w.ledger = new Ledger(); w.openRealm(REALM, false);
  return { w, out };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = angler(); const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; a.ch.skills.fishing = Object.assign(a.ch.skills.fishing || { lock: 'up' }, { v: 1000 }); return a;
}
const give = (a: Actor, id: string, qty = 1, props?: any) => { const it = SF.newItem(id, qty, props); it.sid = '10000000-0000-4000-8000-' + String(++n).padStart(12, '0'); a.ch.pack.items.push(it); return it; };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
/* a wreck in this world (deep water with standable, unprotected ground in reach) and where an angler stands for it */
const PROBE = new World(T, opts()); const POP = PROBE.openRealm(REALM, false)!;
const stand = (x: number, y: number) => tileAt(x, y) !== RES.water && COL.canStand(T.world, x + .5, y + .5) && !POP.prot(x + .5, y + .5);
let WRECK: { x: number; y: number } | null = null, SHORE: { x: number; y: number } | null = null;
for (let seed = 1; seed < 200 && !SHORE; seed++) {
  WRECK = DS.wreckSpot(seed, { W: T.world.W, H: T.world.H, tileAt, water: RES.water, stand, bad: (x, y) => DS.nearPocket(RES.pockets, x, y) }); if (!WRECK) continue;
  for (let r = 5; r <= 7 && !SHORE; r++) for (let dy = -r; dy <= r && !SHORE; dy++) for (let dx = -r; dx <= r; dx++) { const x = WRECK.x + dx, y = WRECK.y + dy; if (Math.hypot(dx, dy) <= 7.4 && stand(x, y)) { SHORE = { x: x + .5, y: y + .5 }; break; } }
}

{ let t = Date.UTC(2026, 0, 1); while (SHORE && WX.stormy(WX.at(t, SHORE.x, SHORE.y))) t += 600e3; CALM = t; }   // a calm moment over the test's shore, the same every run

test('weather: the same time and place give the same sky; snow only in the north; lightning only in a storm', () => {
  const ms = 1765000000000; assert.deepEqual(WX.at(ms, 1500, 700), WX.at(ms, 1500, 700));
  assert.ok(WX.census('north', 3000).snow > 0); assert.equal(WX.census('south', 3000).snow, 0); assert.equal(WX.census('temperate', 3000).snow, 0);
  let strikes = 0, outside = 0;
  for (let t = 0; t < 24 * 3600e3; t += 2000) { const w = WX.at(ms + t, 900, 700), l = WX.lightning(ms + t, 900, 700); if (l >= 0) { strikes++; if (w.kind !== 'storm') outside++; } }
  assert.ok(strikes > 0, 'storms throw lightning'); assert.equal(outside, 0, 'never outside a storm');
  const w = WX.at(ms, 900, 700); assert.ok(w.i >= 0 && w.i <= 1 && WX.KINDS.includes(w.kind));
});

test('deep sea rules: deep water, the catch by skill, letter levels, a letter’s wreck decided by its seed', () => {
  assert.ok(WRECK && SHORE, 'a wreck with ground in reach'); const wk = WRECK!;
  assert.ok(DS.deep(tileAt, RES.water, wk.x, wk.y)); assert.equal(spotAt(RES, tileAt, wk.x, wk.y, true)!.tier, DS.TIER, 'deep water is the third fishing grade');
  const near = spotAt(RES, tileAt, Math.floor(SHORE!.x) + (wk.x > SHORE!.x ? 1 : -1), Math.floor(SHORE!.y), true); if (near) assert.notEqual(near.tier, DS.TIER, 'water beside the shore is not deep');
  const rng = DS.mulberry(3), seen: Record<string, number> = {};
  for (let i = 0; i < 4000; i++) { const c = DS.roll(rng, { skill: 100, storm: false }); const k = c.k === 'fish' ? c.id : c.k; seen[k] = (seen[k] || 0) + 1; }
  assert.ok(seen.seacod && seen.silverjack && seen.blackeel && seen.bottle && seen.serpent && seen.rare, JSON.stringify(seen));
  const low: Record<string, number> = {}; for (let i = 0; i < 2000; i++) { const c = DS.roll(rng, { skill: 30, storm: true }); low[c.k] = (low[c.k] || 0) + 1; }
  assert.deepEqual(Object.keys(low), ['fish'], 'below Fishing 40 only fish');
  const town: Record<string, number> = {}; for (let i = 0; i < 4000; i++) { const c = DS.roll(rng, { skill: 100, town: true }); town[c.k] = (town[c.k] || 0) + 1; }
  assert.equal(town.serpent, undefined, 'no serpent on town ground');
  assert.equal(DS.letterLevel(40, rng), 1); assert.equal(DS.letterLevel(80, rng), 3);
  const w = { W: T.world.W, H: T.world.H, tileAt, water: RES.water, stand, bad: (x: number, y: number) => DS.nearPocket(RES.pockets, x, y) };
  assert.deepEqual(DS.wreckSpot(77, w), DS.wreckSpot(77, w), 'the same seed, the same wreck');
});

test('a deep cast online: Deep-sea fishing, deep-sea fish (never perch), journaled', () => {
  const { w, out } = world(); const wk = WRECK!; const a = join(w, 'Finn', SHORE!.x, SHORE!.y); give(a, 'rod');
  assert.equal(w.gather('Finn', { op: 'start', x: wk.x, y: wk.y }), null);
  assert.equal(msgs(out, a, 'gather')[0].tier, DS.TIER);
  ticks(w, 30);
  const casts = msgs(out, a, 'gather').filter(m => m.k === 'stroke' && m.hit && m.deep);
  assert.ok(casts.length >= 4, casts.length + ' good deep casts');
  assert.equal(SF.count(a.ch.pack, 'fish'), 0, 'no brine perch from deep water');
  const deep = DS.FISH.map(f => f[0]).concat(['crownscale', 'sosnote']).reduce((s, id) => s + SF.count(a.ch.pack, id), 0);
  assert.ok(deep >= 1, 'deep-sea catch in the pack');
  const rows = w.ledger!.takeCharacter('Finn').filter(e => e.op === 'gather.fishing' && e.detail.deep);
  assert.ok(rows.length >= 1, 'deep casts are journaled with what they brought');
});

test('a bottled letter near its wreck: the chest comes ashore, the letter is spent (journaled), a level-3 wreck brings its serpent', () => {
  const { w, out } = world(); const wk = WRECK!; const a = join(w, 'Finn', SHORE!.x, SHORE!.y); give(a, 'rod');
  const letter = give(a, 'sosnote', 1, { level: 3, seed: 4242, tx: wk.x, ty: wk.y });
  (w as any).crng = () => .01;   // every cast bites and finds the wreck
  assert.equal(w.gather('Finn', { op: 'start', x: wk.x, y: wk.y }), null); ticks(w, SF.GATHER_TIME.fishing + .3);
  const st = msgs(out, a, 'gather').find(m => m.k === 'stroke')!;
  assert.equal(st.deep.k, 'wreck', JSON.stringify(st.deep)); assert.equal(st.deep.level, 3);
  assert.ok(!a.ch.pack.items.includes(letter), 'the letter is spent');
  const c = w.chestsOf(REALM).get(st.deep.x + ',' + st.deep.y)!; assert.ok(c, 'a chest stands ashore'); assert.equal(c.treasure, 3); assert.equal(c.tier, 2); assert.ok(c.trap > 0);
  assert.ok(Math.hypot(c.x + .5 - a.s.x, c.y + .5 - a.s.y) <= 3.5, 'beside the angler');
  assert.ok(w.tilesOf(REALM).some(t => t[0] === c.x && t[1] === c.y && t[2] === RES.devices.CH), 'the chest tile reaches the realm');
  const ev = out.find(m => m[1] === 'combat' && m[2].k === 'treasure')![2]; assert.equal(ev.woke.length, 1, 'its serpent rises');
  const g = w.populations.get(REALM)!.byNid.get(ev.woke[0][0])!; assert.equal(g.type, 'giant_serpent'); assert.equal(g.sp.key, tmapSpawner('giant_serpent')); assert.equal(g.target, a.nid);
  const row = w.ledger!.takeCharacter('Finn').find(e => e.op === 'gather.fishing' && e.detail.deep === 'wreck')!;
  assert.ok(row.items.some((i: any) => i.def === 'sosnote' && i.from === 'Finn' && i.sid === letter.sid), 'the spent letter is in the journal');
  assert.equal(w.treasureRows(REALM).length, 1, 'kept through a restart as a dug treasure chest');
});

test('the serpent takes the line: it comes ashore after the angler; a new letter names a reachable wreck', () => {
  const { w, out } = world(); const wk = WRECK!; const a = join(w, 'Finn', SHORE!.x, SHORE!.y); give(a, 'rod');
  const seq = [.01, .01, .01, .01, .01]; let k = 0; (w as any).crng = () => (k < seq.length ? seq[k++] : .01);
  assert.equal(w.gather('Finn', { op: 'start', x: wk.x, y: wk.y }), null); ticks(w, SF.GATHER_TIME.fishing + .3);
  const st = msgs(out, a, 'gather').find(m => m.k === 'stroke')!;
  assert.equal(st.deep.k, 'serpent');
  const serp = [...w.populations.get(REALM)!.byNid.values()].find(c => c.type === 'giant_serpent' && c.target === a.nid);
  assert.ok(serp, 'a serpent goes for the angler'); assert.notEqual(tileAt(Math.floor(serp!.s.x), Math.floor(serp!.s.y)), RES.water, 'ashore');
  const sea = (w as any).seaOf(a), f = sea.letter(2)!;
  assert.ok(f && Number.isInteger(f.tx) && DS.deep(tileAt, RES.water, f.tx, f.ty) && !DS.nearPocket(RES.pockets, f.tx, f.ty), 'a new letter points at deep water outside the pockets');
});

test('a deep cast in a storm: the sky over the angler comes from the world\'s wall clock, and a storm can raise a serpent', () => {
  const { w, out } = world(); let t = CALM; while (!WX.stormy(WX.at(t, SHORE!.x, SHORE!.y))) t += 600e3; w.wallNow = () => t;
  const a = join(w, 'Finn', SHORE!.x, SHORE!.y); give(a, 'rod'); a.hp = 1e6;   // the test is about the line, not the fight
  (w as any).crng = () => .03;   // between the calm chance (2 %) and the storm's (4 %): only the storm can raise it (free dice made this a coin toss over 20 casts)
  assert.equal(w.gather('Finn', { op: 'start', x: WRECK!.x, y: WRECK!.y }), null);
  let serpent = false; for (let i = 0; i < 20 && !serpent; i++) { ticks(w, 3); serpent = msgs(out, a, 'gather').some(m => m.k === 'stroke' && m.deep && m.deep.k === 'serpent'); if (!serpent && !msgs(out, a, 'gather').slice(-1)[0]?.k?.startsWith('start')) w.gather('Finn', { op: 'start', x: WRECK!.x, y: WRECK!.y }); }
  assert.ok(serpent, 'a serpent takes the line in the storm');
});
