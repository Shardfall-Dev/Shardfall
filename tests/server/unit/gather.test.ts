/* MP-04-05 resource nodes and MP-05-04 gathering online: mining, lumberjacking, foraging and fishing on the server, by the
   offline game's rules (game.js startGather / finishStroke / finishGather / startSurvey) with the server's random stream.
   Node grades and places come from the game build (server/data/resources.*), stock is shared by the realm (contention), tools
   wear and break, the carrying capacity holds, the skill rises, every yield is one journal row, and the nodes survive a restart. */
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
import { loadResources, spotAt, Nodes, resourcesSystem, NODES } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
let n = 0;
function miner(skills: [string, number][] = [['mining', 50], ['lumberjacking', 30], ['fishing', 20]]) {
  const v = R.validateCreation({ name: 'Greta', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills, town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world(ledger = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const led = ledger ? new Ledger() : null; if (led) w.ledger = led;
  return { w, out, saved, led };
}
function join(w: World, name: string, x: number, y: number, ch = miner()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const give = (a: Actor, id: string, qty = 1) => { a.ch.pack.items.push(SF.newItem(id, qty)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
/* a spot to stand within reach of a tile */
function beside(x: number, y: number, r = 1.6) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py) && Math.hypot(dx, dy) <= r) return { x: px, y: py }; }
  return null;
}
const QUAY_ROCK = [74, 281], QUAY_TREE = [106, 281];
function waterSpot() {
  for (let y = 262; y < 345; y++) for (let x = 50; x < 140; x++) { if (tileAt(x, y) !== RES.water) continue; for (let r = 2; r <= 5; r++) for (let a = 0; a < 8; a++) { const px = x + .5 + Math.cos(a / 4 * Math.PI) * r, py = y + .5 + Math.sin(a / 4 * Math.PI) * r; if (COL.canStand(T.world, px, py)) return { x, y, px, py }; } }
  throw new Error('no fishing water near the Quay');
}

test('the resource layer is the game build’s: the Quay training faces and trees, dungeon levels with their own ore, water to fish', () => {
  assert.equal(RES.world, T.hash); assert.ok(RES.nodes > 10000, 'trees and rock faces all over Anniabreen');
  const rock = spotAt(RES, tileAt, QUAY_ROCK[0], QUAY_ROCK[1], false)!; assert.equal(rock.skill, 'mining'); assert.equal(rock.tier, 0, 'a Quay training face is grade 1');
  const tree = spotAt(RES, tileAt, QUAY_TREE[0], QUAY_TREE[1], false)!; assert.equal(tree.skill, 'lumberjacking'); assert.equal(tree.tier, 0);
  assert.ok(RES.levels.some(l => l[3] === 'hd3') && RES.levels.every(l => SF.DUNGEON_ORE[l[3]]), 'dungeon ore tables by level (SF.DUNGEON_ORE)');
  const ws = waterSpot(); assert.equal(spotAt(RES, tileAt, ws.x, ws.y, true)!.skill, 'fishing');
  assert.equal(spotAt(RES, tileAt, ws.x, ws.y, false), null, 'water is no node');
  let tiers = new Set<number>(); for (let i = 0; i < RES.layer.length; i++) if (RES.layer[i] & 3) tiers.add((RES.layer[i] >> 2) & 3); assert.deepEqual([...tiers].sort(), [0, 1, 2, 3]);
});

test('protocol: gather names a tile and an op, nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'gather', p })).ok;
  assert.ok(ok({ op: 'start', x: 74, y: 281 })); assert.ok(ok({ op: 'survey', x: 74, y: 281 })); assert.ok(ok({ op: 'stop' }));
  for (const p of [{ op: 'start' }, { op: 'start', x: 74.5, y: 281 }, { op: 'start', x: -1, y: 2 }, { op: 'start', x: 74, y: 281, qty: 3 }, { op: 'start', x: 74, y: 281, item: 'ore' },
    { op: 'dig', x: 1, y: 1 }, { op: 'stop', x: 1, y: 1 }, { op: 'start', x: '74', y: 281 }]) assert.equal(ok(p), false, JSON.stringify(p));
  assert.ok(P.SERVER.includes('gather') && P.CLIENT.includes('gather'));
});

test('mining at a Quay face: the pickaxe is needed, strokes yield iron ore, wear the pick, teach Mining and empty the face', () => {
  const { w, out, saved, led } = world(true); const at = beside(QUAY_ROCK[0], QUAY_ROCK[1])!; assert.ok(at);
  const a = join(w, 'Greta', at.x, at.y); a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'pickaxe'); if (a.ch.equip.weapon && a.ch.equip.weapon.id === 'pickaxe') a.ch.equip.weapon = null;
  assert.equal(w.gather('Greta', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), 'You need a pickaxe.');
  give(a, 'pickaxe'); w.inventoryChanged(a, false);
  const v0 = a.ch.skills.mining.v;
  assert.equal(w.gather('Greta', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null);
  assert.equal(msgs(out, a, 'gather').at(-1).k, 'start'); assert.equal(msgs(out, a, 'gather').at(-1).dur, SF.GATHER_TIME.mining);
  ticks(w, 1.5); assert.equal(msgs(out, a, 'gather').filter(m => m.k === 'stroke').length, 0, 'a stroke takes its time');
  ticks(w, 120);
  const strokes = msgs(out, a, 'gather').filter(m => m.k === 'stroke'), hits = strokes.filter(m => m.hit);
  assert.ok(strokes.length >= 8, 'it goes on by itself: ' + strokes.length + ' strokes');
  const node = w.nodesOf('realm')!.peek(QUAY_ROCK[0], QUAY_ROCK[1])!; assert.equal(node.max, SF.REGIONS[0].stock); assert.equal(node.n, 0, 'the face is exhausted');
  assert.equal(hits.length, SF.REGIONS[0].stock, 'one stroke of stock per yield'); assert.ok(strokes.at(-1).exhausted);
  assert.equal(msgs(out, a, 'gather').at(-1).k, 'stop', 'an exhausted face ends the task');
  assert.equal(SF.count(a.ch.pack, 'ore'), SF.REGIONS[0].stock * SF.STROKE_YIELD.mining, 'iron ore only at a grade 1 face');
  const pick = a.ch.pack.items.find((i: any) => i.id === 'pickaxe'); assert.equal(SF.toolUses(pick), SF.TOOL_USES - strokes.length, 'one use per stroke');
  assert.ok(a.ch.skills.mining.v >= v0); assert.ok(saved.filter(s => s === 'Greta').length >= hits.length, 'every yield is saved at once');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'node' && m[2].empty === true), 'everyone in view sees the face emptied');
  const rows = led!.takeCharacter('Greta').filter(e => e.op === 'gather.mining'); assert.equal(rows.length, hits.length, 'one journal row per yield');
  assert.equal(rows.reduce((s, e) => s + e.items.filter(i => i.def === 'ore').reduce((t, i) => t + i.qty, 0), 0), SF.count(a.ch.pack, 'ore'));
  assert.equal(w.gather('Greta', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), 'This is exhausted for now.');
  /* the refill: SF.REGIONS[0].refill seconds later the face comes back, as a new generation */
  const gen = node.gen; ticks(w, SF.REGIONS[0].refill + 6);
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'node' && m[2].empty === false), 'and back again');
  assert.equal(w.gather('Greta', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null); assert.ok(w.nodesOf('realm')!.peek(QUAY_ROCK[0], QUAY_ROCK[1])!.gen > gen);
});

test('moving ends the task; reach, ghosts and the carrying capacity are checked', () => {
  const { w, out } = world(); const at = beside(QUAY_TREE[0], QUAY_TREE[1])!; const a = join(w, 'Oren', at.x, at.y); give(a, 'hatchet');
  assert.equal(w.gather('Oren', { op: 'start', x: QUAY_TREE[0], y: QUAY_TREE[1] }), null);
  ticks(w, .5); a.s.x += .3; ticks(w, .1); assert.ok(a.task, 'a nudge is not walking away'); a.s.x += .4; ticks(w, .1); assert.equal(a.task, null); assert.equal(msgs(out, a, 'gather').at(-1).k, 'stop');
  ticks(w, 3); assert.equal(msgs(out, a, 'gather').filter(m => m.k === 'stroke').length, 0, 'nothing was cut');
  a.s.x = at.x + 4; assert.match(w.gather('Oren', { op: 'start', x: QUAY_TREE[0], y: QUAY_TREE[1] })!, /Move within 2/);
  a.s.x = at.x; assert.equal(w.gather('Oren', { op: 'start', x: 10, y: 10 }), 'There is nothing to gather there.');
  a.ghost = true; assert.equal(w.gather('Oren', { op: 'start', x: QUAY_TREE[0], y: QUAY_TREE[1] }), 'Ghosts cannot gather.'); a.ghost = false;
  a.ch.pack.items.push(SF.newItem('ironbar', 400)); assert.equal(w.gather('Oren', { op: 'start', x: QUAY_TREE[0], y: QUAY_TREE[1] }), 'You are carrying too much.');
});

test('a stroke with no room yields nothing and takes nothing from the node', () => {
  const { w, out } = world(); const at = beside(QUAY_ROCK[0], QUAY_ROCK[1])!; const a = join(w, 'Full', at.x, at.y, miner([['mining', 50], ['tactics', 25], ['healing', 25]])); give(a, 'pickaxe');
  const cap = SF.EQ.capFor(a.ch).kg;
  /* fill the pack to just under its limit with something that does not stack with ore */
  let room = cap - a.ch.pack.items.reduce((s: number, i: any) => s + (SF.ITEMS[i.id].kg || 0) * i.qty, 0);
  const bars = Math.floor((room - 1) / SF.ITEMS.ironbar.kg); if (bars > 0) a.ch.pack.items.push(SF.newItem('ironbar', bars));
  assert.equal(w.gather('Full', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null);
  ticks(w, 30);
  const node = w.nodesOf('realm')!.peek(QUAY_ROCK[0], QUAY_ROCK[1])!; assert.equal(node.n, node.max, 'the face kept its stock');
  assert.equal(SF.count(a.ch.pack, 'ore'), 0); assert.match(msgs(out, a, 'gather').at(-1).reason || '', /No room for 3 iron ore/);
});

test('contention: two miners share one face; the one who finds it empty is told', () => {
  const { w, out } = world(); const p1 = beside(QUAY_ROCK[0], QUAY_ROCK[1])!; const a = join(w, 'Ann', p1.x, p1.y); give(a, 'pickaxe');
  const b = join(w, 'Bo', p1.x, p1.y); give(b, 'pickaxe');
  assert.equal(w.gather('Ann', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null); assert.equal(w.gather('Bo', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null);
  ticks(w, 90);
  const ha = msgs(out, a, 'gather').filter(m => m.k === 'stroke' && m.hit).length, hb = msgs(out, b, 'gather').filter(m => m.k === 'stroke' && m.hit).length;
  assert.equal(ha + hb, SF.REGIONS[0].stock, 'the stock is shared'); assert.ok(ha > 0 && hb > 0, 'both got some');
  assert.equal(SF.count(a.ch.pack, 'ore') + SF.count(b.ch.pack, 'ore'), SF.REGIONS[0].stock * 3);
  assert.equal(a.task ?? null, null); assert.equal(b.task ?? null, null);
});

test('grades: a deeper face needs its Mining minimum; survey tells the seam once the skill reaches its gate', () => {
  /* a grade 3 rock face: needs Mining 55 */
  let g: { x: number; y: number; at: { x: number; y: number } } | null = null;
  for (let i = 0; i < RES.layer.length && !g; i++) { const b = RES.layer[i]; if ((b & 3) === 1 && ((b >> 2) & 3) === 2) { const x = i % RES.W, y = Math.floor(i / RES.W), at = beside(x, y); if (at && !RES.levels.some(l => x >= l[0] && x < l[0] + l[2] && y >= l[1] && y < l[1] + l[2])) g = { x, y, at }; } }
  assert.ok(g, 'a grade 3 face to stand at');
  const { w, out } = world(); const a = join(w, 'Low', g!.at.x, g!.at.y, miner([['mining', 30], ['tactics', 35], ['healing', 35]])); give(a, 'pickaxe');
  assert.equal(w.gather('Low', { op: 'start', x: g!.x, y: g!.y }), `This is grade 3; it needs Mining ${SF.NODE_TIER_MIN[2]}.`);
  assert.match(w.gather('Low', { op: 'survey', x: g!.x, y: g!.y })!, /needs Mining 55/);
  a.ch.skills.mining.v = 1000;
  assert.equal(w.gather('Low', { op: 'survey', x: g!.x, y: g!.y }), null); ticks(w, 2.2);
  const sv = msgs(out, a, 'gather').find(m => m.k === 'survey'); assert.ok(sv, 'the survey answers');
  const st = w.nodesOf('realm')!.peek(g!.x, g!.y)!; assert.equal(sv.id, st.spec); assert.equal(sv.gen, st.gen); assert.equal(sv.n, st.max);
  assert.ok(Object.keys(SF.REGIONS[2].ore).includes(st.spec!), 'the seam comes from its grade’s table');
  const tree = spotAt(RES, tileAt, QUAY_TREE[0], QUAY_TREE[1], false)!; void tree;
});

test('a dungeon level’s rock faces roll from its own ore table (SF.DUNGEON_ORE)', () => {
  const L = RES.levels.find(l => l[3] === 'hd3')!; const nodes = new Nodes(RES, SF); let k = 0; const seen = new Set<string>();
  for (let y = L[1]; y < L[1] + L[2]; y++) for (let x = L[0]; x < L[0] + L[2]; x++) { const s = spotAt(RES, tileAt, x, y, false); if (s && s.skill === 'mining') { const st = nodes.stock(s, 0, Math.random); assert.equal(st.max, SF.DUNGEON_ORE.hd3.stock); seen.add(st.spec!); k++; } }
  assert.ok(k > 10, 'Hollowdeep 3 has rock faces'); for (const m of seen) assert.ok(m in SF.DUNGEON_ORE.hd3.ore, m);
});

test('fishing: the rod wears with every cast, a bite is a brine perch, and the cast goes on by itself', () => {
  const { w, out } = world(); const ws = waterSpot(); const a = join(w, 'Finn', ws.px, ws.py, miner([['fishing', 50], ['tactics', 25], ['healing', 25]]));
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'rod');
  assert.equal(w.gather('Finn', { op: 'start', x: ws.x, y: ws.y }), 'You need a fishing rod.'); give(a, 'rod');
  assert.equal(w.gather('Finn', { op: 'start', x: ws.x, y: ws.y }), null); ticks(w, 40);
  const casts = msgs(out, a, 'gather').filter(m => m.k === 'stroke'); assert.ok(casts.length >= 10, casts.length + ' casts');
  assert.equal(SF.count(a.ch.pack, 'fish'), casts.filter(c => c.hit).length);
  assert.equal(SF.toolUses(a.ch.pack.items.find((i: any) => i.id === 'rod')), SF.TOOL_USES - casts.length);
});

test('a pick held in the hand wears there and leaves the hand when it breaks; the look changes', () => {
  const { w, out } = world(); const at = beside(QUAY_ROCK[0], QUAY_ROCK[1])!; const a = join(w, 'Hand', at.x, at.y);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'pickaxe'); const pick = SF.newItem('pickaxe'); pick.uses = 2; a.ch.equip.weapon = pick; w.inventoryChanged(a, false, true);
  assert.equal(w.gather('Hand', { op: 'start', x: QUAY_ROCK[0], y: QUAY_ROCK[1] }), null); ticks(w, 6);
  const st = msgs(out, a, 'gather').filter(m => m.k === 'stroke'); assert.equal(st.length, 2); assert.equal(st[1].broke, 'pickaxe');
  assert.equal(a.ch.equip.weapon, null); assert.equal(msgs(out, a, 'gather').at(-1).reason, 'You need a pickaxe.');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'look' && m[2].t === a.nid), 'others see the hand empty');
});

test('the realm’s nodes survive a restart; the time away counts toward a refill', () => {
  const nodes = new Nodes(RES, SF); const rock = spotAt(RES, tileAt, QUAY_ROCK[0], QUAY_ROCK[1], false)!, tree = spotAt(RES, tileAt, QUAY_TREE[0], QUAY_TREE[1], false)!;
  const a = nodes.stock(rock, 100, () => .3); a.n = 0; a.t = 100 + 60; const b = nodes.stock(tree, 100, () => .3); b.n = 3;
  const sys = resourcesSystem(() => nodes, () => 100), saved = JSON.parse(JSON.stringify(sys.snapshot()));
  const again = new Nodes(RES, SF); resourcesSystem(() => again, () => 0).restore({ version: 1, data: saved }, 20);
  assert.equal(again.peek(QUAY_TREE[0], QUAY_TREE[1])!.n, 3); assert.equal(again.peek(QUAY_TREE[0], QUAY_TREE[1])!.gen, b.gen);
  const r = again.peek(QUAY_ROCK[0], QUAY_ROCK[1])!; assert.equal(r.n, 0); assert.equal(r.t, 40, '60 s left at the save, 20 s away: 40 s left');
  const later = new Nodes(RES, SF); later.unpack(saved, 0, 61); assert.equal(later.peek(QUAY_ROCK[0], QUAY_ROCK[1]), null, 'refilled while the server was down');
  assert.equal(again.genSeq, nodes.genSeq, 'generations never repeat');
  assert.throws(() => again.unpack({ gen: 'x', nodes: [] }, 0, 0)); const bad = again.unpack({ gen: 5, nodes: [[0, 1, 0, 1, 1, 0], [rock.y * RES.W + rock.x, 9, 0, 1, 1, 0]] }, 0, 0); assert.equal(bad.bad, 2);
  /* a bound: the least recently used nodes are forgotten past NODES.keep */
  const many = new Nodes(RES, SF); let k = 0; for (let i = 0; i < RES.layer.length && k < NODES.keep + 50; i++) if (RES.layer[i] & 3) { many.stock({ skill: 'forage', tier: 0, x: i % RES.W, y: Math.floor(i / RES.W), tile: 0 }, 0, Math.random); k++; }
  assert.ok(many.map.size <= NODES.keep);
});

test('nobody fishes from a bedroom: an upper floor lies in a pocket in the open sea, and there is no water up there', () => {
  const { w } = world(); let wet = 0;
  for (const [x, y] of [[2103.5, 17.8], [2127.5, 17.5]]) {
    const p = COL.nearestStand(T.world, x, y, 4)!; const a = join(w, 'Up' + x, p.x, p.y, miner()); give(a, 'rod');
    for (let ty = Math.floor(p.y) - 7; ty <= p.y + 7; ty++) for (let tx = Math.floor(p.x) - 7; tx <= p.x + 7; tx++) {
      const s = spotAt(RES, tileAt, tx, ty, true); if (!s || s.skill !== 'fishing' || Math.hypot(tx + .5 - p.x, ty + .5 - p.y) > 7) continue;
      wet++; assert.equal(w.gather('Up' + x, { op: 'start', x: tx, y: ty }), 'There is no water up here.');
    }
  }
  assert.ok(wet > 20, 'the sea does lie within a cast of the floor');
});
