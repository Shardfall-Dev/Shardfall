/* Ground banks (owner, 2026-12-18, "we should make 8x8", docs/design/GROUND_BANKS.md): the land is cut into 8 m squares and each
   square holds one shared bank per kind (ore, wood, fish) on top of every node's own stock. A gatherer standing in one place (or a
   macro) drains its square and has to move on; one who walks from stand to stand barely notices; a dry square comes back full a
   while after its first take of the cycle; the server keeps its banks through a restart. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources, spotAt, Nodes, resourcesSystem, isBankDry, type Spot } from '../../../server/src/world/gather';
import { World, type Actor } from '../../../server/src/world/world';
import { play, GROUNDS } from '../../../tools/economy/gather_crowd';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
const lcg = (s: number) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
let n = 0;
function miner(skills: [string, number][] = [['mining', 50], ['lumberjacking', 30], ['fishing', 20]]) {
  const v = R.validateCreation({ name: 'Greta', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills, town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = () => {};
  return { w, out };
}
function join(w: World, name: string, x: number, y: number, ch = miner()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; return a;
}
const give = (a: Actor, id: string, qty = 1) => { a.ch.pack.items.push(SF.newItem(id, qty)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  return null;
}
const inLevel = (x: number, y: number) => RES.levels.some(l => x >= l[0] && x < l[0] + l[2] && y >= l[1] && y < l[1] + l[2]);
/* grade-1 rock faces near the Quay, grouped by their 8 m square, each with a place to stand */
function quaySquares() {
  const sq = new Map<number, { x: number; y: number; at: { x: number; y: number } }[]>();
  for (let y = 200; y < 400; y++) for (let x = 0; x < 230; x++) {
    const b = RES.layer[y * RES.W + x]; if ((b & 3) !== 1 || ((b >> 2) & 3) !== 0 || inLevel(x, y)) continue;
    const at = beside(x, y); if (!at) continue; const k = SF.bankKey('mining', x, y); if (!sq.has(k)) sq.set(k, []); sq.get(k)!.push({ x, y, at });
  }
  return sq;
}

test('rules: one bank per 8 m square and kind; its size, its one timer from the first take, back full with a fresh roll', () => {
  assert.equal(SF.BANK.size, 8);
  assert.equal(SF.bankKey('mining', 16, 24), SF.bankKey('mining', 23, 31), 'one square');
  assert.notEqual(SF.bankKey('mining', 23, 31), SF.bankKey('mining', 24, 31), 'the next square east');
  assert.notEqual(SF.bankKey('mining', 16, 24), SF.bankKey('lumberjacking', 16, 24), 'ore and wood are separate banks');
  assert.notEqual(SF.bankKey('fishing', 16, 24), SF.bankKey('mining', 16, 24));
  assert.equal(SF.bankKey('forage', 16, 24), -1, 'forage draws on no bank');
  const rng = lcg(7);
  for (let i = 0; i < 500; i++) {
    const m = SF.bankNew('mining', 8, rng); assert.ok(m.n >= 20 && m.n <= 34 && m.n === m.max && m.t === 0, 'starter ore: 2.5-4.25 times a face ' + m.n);
    const f = SF.bankNew('fishing', 0, rng); assert.ok(f.n >= 8 && f.n <= 16);
    const r = SF.bankRefill('mining', rng, 120); assert.ok(r >= 240 && r <= 480, 'starter ground: 4-8 min ' + r);
    const fr = SF.bankRefill('fishing', rng, 0); assert.ok(fr >= 600 && fr <= 1200);
  }
  const b = { n: 3, max: 3, t: 0 };
  assert.ok(SF.bankTake(b, 100, 300)); assert.equal(b.t, 400, 'the first take starts the timer'); assert.equal(b.n, 2);
  assert.ok(SF.bankTake(b, 200, 999)); assert.equal(b.t, 400, 'later takes do not move it');
  assert.ok(SF.bankTake(b, 250, 999)); assert.equal(b.n, 0); assert.equal(SF.bankTake(b, 260, 999), false, 'a dry bank gives nothing');
  assert.equal(SF.bankLive(b, 399), b, 'dry until its time'); assert.equal(SF.bankLive(b, 400), null, 'then back full (a fresh roll)');
  assert.match(SF.bankDry('mining', 5), /worked out for now: try 8 or more paces off, or come back in about 5 min/);
  assert.ok(isBankDry(SF.bankDry('lumberjacking', 3)) && isBankDry(SF.bankDry('fishing', 0)) && !isBankDry('This is exhausted for now.'));
});

test('online: faces in one square share its bank; a dry square refuses, the next square works, the square comes back full', () => {
  const sq = quaySquares(); const dense = [...sq.values()].find(l => l.length >= 2)!; assert.ok(dense, 'a square with two Quay faces');
  const other = [...sq.entries()].find(([k]) => k !== SF.bankKey('mining', dense[0].x, dense[0].y))![1][0];
  const { w, out } = world(); const A = dense[0], B = dense[1];
  const a = join(w, 'Greta', A.at.x, A.at.y); give(a, 'pickaxe'); a.ch.skills.mining.v = 900;   // every stroke lands
  const nodes = w.nodesOf('realm')!, sA = spotAt(RES, tileAt, A.x, A.y, false)!, bank = nodes.bank(sA, w.now, () => .5)!;
  assert.ok(bank.n >= 20 && bank.n <= 34); assert.equal(nodes.bank(spotAt(RES, tileAt, B.x, B.y, false)!, w.now, () => .5), bank, 'one bank for both faces');
  bank.n = bank.max = 3;   // a small square, to keep the test short
  assert.equal(w.gather('Greta', { op: 'start', x: A.x, y: A.y }), null);
  ticks(w, 20);
  const hits = msgs(out, a, 'gather').filter(m => m.k === 'stroke' && m.hit);
  assert.equal(hits.length, 3, 'three strokes, then the square is dry although the face still has stock');
  assert.equal(nodes.peek(A.x, A.y)!.n, nodes.peek(A.x, A.y)!.max - 3, 'the face kept the rest of its own stock');
  assert.ok(isBankDry(msgs(out, a, 'gather').at(-1).reason), 'the strokes stop with the reason: ' + msgs(out, a, 'gather').at(-1).reason);
  assert.equal(a.task ?? null, null);
  assert.ok(bank.t > w.now && bank.t - w.now <= 480 + 1, 'a lone miner on starter ground: back within 4-8 min');
  a.s.x = B.at.x; a.s.y = B.at.y;
  const why = w.gather('Greta', { op: 'start', x: B.x, y: B.y })!; assert.ok(isBankDry(why), 'the other face of the same square is dry too: ' + why);
  assert.match(why, /come back in about \d+ min/);
  a.s.x = other.at.x; a.s.y = other.at.y;
  assert.equal(w.gather('Greta', { op: 'start', x: other.x, y: other.y }), null, 'a face in another square works'); w.gather('Greta', { op: 'stop' });
  ticks(w, bank.t - w.now + 6);
  a.s.x = A.at.x; a.s.y = A.at.y;
  assert.equal(w.gather('Greta', { op: 'start', x: A.x, y: A.y }), null, 'the square is back full');
  assert.ok(nodes.peekBank(sA, w.now)!.n >= 20, 'with a fresh roll'); w.gather('Greta', { op: 'stop' });
  /* survey says what the ground around still holds */
  ticks(w, 1); assert.equal(w.gather('Greta', { op: 'survey', x: A.x, y: A.y }), null); ticks(w, 3);
  const sv = msgs(out, a, 'gather').filter(m => m.k === 'survey').at(-1); assert.ok(sv && typeof sv.ground === 'number' && sv.ground > 0);
});

test('online fishing: a stretch of water has a bank; bites take from it, then the fish have moved off', () => {
  let ws: { x: number; y: number; px: number; py: number } | null = null;
  for (let y = 262; y < 345 && !ws; y++) for (let x = 50; x < 140 && !ws; x++) { if (tileAt(x, y) !== RES.water) continue; for (let r = 2; r <= 5 && !ws; r++) for (let a = 0; a < 8; a++) { const px = x + .5 + Math.cos(a / 4 * Math.PI) * r, py = y + .5 + Math.sin(a / 4 * Math.PI) * r; if (COL.canStand(T.world, px, py)) { ws = { x, y, px, py }; break; } } }
  assert.ok(ws);
  const { w, out } = world(); const a = join(w, 'Fin', ws!.px, ws!.py, miner([['fishing', 50], ['tactics', 25], ['healing', 25]])); give(a, 'rod'); a.ch.skills.fishing.v = 1000;
  const s = spotAt(RES, tileAt, ws!.x, ws!.y, true)!; const bank = w.nodesOf('realm')!.bank(s, w.now, () => .5)!; bank.n = bank.max = 2;
  assert.equal(w.gather('Fin', { op: 'start', x: ws!.x, y: ws!.y }), null);
  ticks(w, 30);
  assert.equal(SF.count(a.ch.pack, 'fish'), 2, 'two bites'); assert.equal(bank.n, 0);
  assert.match(msgs(out, a, 'gather').at(-1).reason, /The fish have moved off from these waters for now/);
  assert.match(w.gather('Fin', { op: 'start', x: ws!.x, y: ws!.y })!, /moved off/);
  assert.ok(bank.t - w.now > 500, 'fish come back in 10-20 min');
});

test('the realm keeps its banks through a restart; a row from before banks loads with every square full', () => {
  const nodes = new Nodes(RES, SF), sq = quaySquares(), face = [...sq.values()][0][0], s = spotAt(RES, tileAt, face.x, face.y, false)!;
  const b = nodes.bank(s, 1000, lcg(3))!; SF.bankTake(b, 1000, 300); SF.bankTake(b, 1001, 300);
  nodes.bank({ skill: 'fishing', tier: 0, x: 90, y: 300, tile: RES.water }, 1000, lcg(4));   // untouched: not written
  const sys = resourcesSystem(() => nodes, () => 1010), row = JSON.parse(JSON.stringify(sys.snapshot()));
  assert.equal(row.banks.length, 1); assert.deepEqual(row.banks[0].slice(0, 3), [SF.bankKey('mining', face.x, face.y), b.max - 2, b.max]);
  const n2 = new Nodes(RES, SF); resourcesSystem(() => n2, () => 5000).restore({ version: 1, data: row }, 100);
  const b2 = n2.peekBank(s, 5000)!; assert.equal(b2.n, b.max - 2); assert.ok(Math.abs(b2.t - (5000 + 290 - 100)) < 1, 'the time down counts toward the refill');
  const n3 = new Nodes(RES, SF); resourcesSystem(() => n3, () => 5000).restore({ version: 1, data: row }, 400); assert.equal(n3.peekBank(s, 5000), null, 'came back full while the server was down');
  const n4 = new Nodes(RES, SF); resourcesSystem(() => n4, () => 5000).restore({ version: 1, data: { gen: row.gen, nodes: row.nodes } }, 0); assert.equal(n4.banks.size, 0, 'an old row: every square full');
  const n5 = new Nodes(RES, SF); const r5 = n5.unpack({ gen: 0, nodes: [], banks: [[5, 9, 3, 10], [-1, 1, 1, 1], 'x', [9, 1, 2, 10]] }, 0, 0); assert.equal(r5.bad, 3); assert.equal(n5.banks.size, 1, 'malformed bank rows are dropped');
});

test('standing still drains the square; walking from stand to stand barely notices (an hour, the server\'s own nodes)', () => {
  /* the densest grade 1-2 rock spot near the King's Mine: the most faces within reach of one place to stand */
  let best: { at: { x: number; y: number }; faces: Spot[] } | null = null;
  for (let y = 770; y < 860; y++) for (let x = 555; x < 645; x++) {
    if (!COL.canStand(T.world, x + .5, y + .5)) continue; const faces: Spot[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const fx = x + dx, fy = y + dy, b = RES.layer[fy * RES.W + fx]; if ((b & 3) === 1 && ((b >> 2) & 3) <= 1 && Math.hypot(fx + .5 - x - .5, fy + .5 - y - .5) <= 2) faces.push({ skill: 'mining', tier: (b >> 2) & 3, x: fx, y: fy, tile: 0 }); }
    if (!best || faces.length > best.faces.length) best = { at: { x, y }, faces };
  }
  assert.ok(best && best.faces.length >= 4, 'a spot with several faces in reach');
  const stand = (banks: boolean) => {
    const nodes = new Nodes(RES, SF), rng = lcg(11); let yields = 0;
    for (let now = 0; now < 3600; now += SF.GATHER_TIME.mining + .15) {
      nodes.refilled(now);
      const s = best!.faces.find(f => { const o = nodes.peek(f.x, f.y); if (o && o.n <= 0 && now <= o.t) return false; const b = banks ? nodes.peekBank(f, now) : null; return !b || b.n > 0; }); if (!s) continue;
      const st = nodes.stock(s, now, rng), bank = banks ? nodes.bank(s, now, rng) : null; if (st.n <= 0 || (bank && bank.n <= 0)) continue;
      if (rng() < .7) { st.n--; yields++; if (st.n <= 0) st.t = now + nodes.refillNow(s, now); if (bank) SF.bankTake(bank, now, bank.t ? 0 : nodes.bankRefillNow(s, now, rng)); }
    }
    return yields;
  };
  const before = stand(false), after = stand(true);
  assert.ok(after <= before * .5, `one spot, an hour: ${before} yields without banks, ${after} with (at most half)`);
  const gi = GROUNDS.findIndex(g => g.name === "King's Mine"), split = GROUNDS.map((_, i) => i === gi ? 1 : 0);
  const walk0 = play({ heads: 1, minutes: 30, seed: 2, split, noBanks: true }).perHead[gi], walk1 = play({ heads: 1, minutes: 30, seed: 2, split }).perHead[gi];
  const sum = (q: number[]) => q.reduce((x, y) => x + y, 0);
  assert.ok(sum(walk1) >= sum(walk0) * .9, `a miner who walks to the next face: ${sum(walk0).toFixed(1)} → ${sum(walk1).toFixed(1)} a minute by quarter (at least 90 %)`);
});
