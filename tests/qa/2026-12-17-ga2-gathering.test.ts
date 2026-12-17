/* Gameplay audit II, item 6: gathering at 200 actors. 70 miners at 35 grade 1 rock faces and 70 lumberjacks at 35 grade 1
   trees (two to a node, so they share its stock), and 60 anglers at 30 stretches of water near the shore, all working at once
   through the gateway's command (w.gather start; the stroke goes on by itself every tick). Then the nodes are left alone until
   their refill time has passed and the same gatherers start again. Checked: every node yields exactly its stock and empties,
   one journal row per yield and the units the rows say are the units in the packs, the tools wear one use per stroke, every
   node comes back as a new generation after its refill, every gold piece and item against the journal, unique ids, no World
   error, the tick time of 200 gatherers.
   Test setup, said here: Mining, Lumberjacking and Fishing are set to 60; each gatherer gets its tool and is set down within
   reach of its node (the walk is the movement suites'); the world's creatures are left as they are (a gatherer that a creature
   kills is counted). */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, T, RES, COL, MV, world, join, character, setSkill, give, timing, census, journal, conservation, ops, secs, steps, canWalk, type Actor } from './2026-12-17-ga2-lib';
import { spotAt } from '../../server/src/world/gather';

const tileAt = (x: number, y: number) => COL.tileAt(T.world, x, y);
const inPocket = (x: number, y: number) => RES.pockets.some((L: any) => x >= L[0] - 3 && x < L[0] + L[2] + 3 && y >= L[1] - 3 && y < L[1] + L[2] + 3);
function besideTile(x: number, y: number, k: number) {
  const ring = [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]; let n = 0;
  for (const [dx, dy] of ring) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py) && !COL.stairAt(T.world, px, py)) { if (n === k) return { x: px, y: py }; n++; } }
  return null;
}
/* nodes of a skill and grade, each with two standing places in reach, spread out (one per 12×12 block) */
function nodes(skill: string, n: number, pop: any) {
  const out: { x: number; y: number; at: { x: number; y: number }[] }[] = []; const used = new Set<string>();
  for (let y = 20; y < T.world.H - 20 && out.length < n; y++) for (let x = 20; x < T.world.W - 20 && out.length < n; x++) {
    const b = RES.layer[y * RES.W + x]; if (!(b & 3)) continue; const s = spotAt(RES, tileAt, x, y, false); if (!s || s.skill !== skill || s.tier !== 0 || inPocket(x, y)) continue;
    const blk = Math.floor(x / 12) + ':' + Math.floor(y / 12); if (used.has(blk)) continue;
    const a = besideTile(x, y, 0), c = besideTile(x, y, 1); if (!a || !c) continue;
    used.add(blk); out.push({ x, y, at: [a, c] });
  }
  return out;
}
function waters(n: number, pop: any) {
  const out: { x: number; y: number; at: { x: number; y: number }[] }[] = []; const used = new Set<string>();
  for (let y = 300; y < T.world.H - 20 && out.length < n; y += 2) for (let x = 300; x < T.world.W - 20 && out.length < n; x += 2) {
    if (tileAt(x, y) !== RES.water || inPocket(x, y)) continue; const s = spotAt(RES, tileAt, x, y, true); if (!s || s.skill !== 'fishing' || s.tier > 1) continue;   // grade 1 or 2 water (Fishing 60 is past both gates)
    const blk = Math.floor(x / 14) + ':' + Math.floor(y / 14); if (used.has(blk)) continue;
    const at: { x: number; y: number }[] = [];
    for (let r = 2; r <= 3 && at.length < 2; r++) for (let k = 0; k < 8 && at.length < 2; k++) { const px = x + .5 + Math.cos(k / 4 * Math.PI) * r, py = y + .5 + Math.sin(k / 4 * Math.PI) * r; if (COL.canStand(T.world, px, py) && !pop.prot(px, py) && !at.some(p => Math.hypot(p.x - px, p.y - py) < .6)) at.push({ x: px, y: py }); }
    if (at.length < 2) continue; used.add(blk); out.push({ x, y, at });
  }
  return out;
}
const TOOL: Record<string, string> = { mining: 'pickaxe', lumberjacking: 'hatchet', fishing: 'rod' };
const YIELD: Record<string, string[]> = { mining: ['ore'], lumberjacking: ['log', 'logs', 'wood'], fishing: ['fish'] };

test('gathering: 200 miners, lumberjacks and anglers share nodes, empty them, wait out the refill and gather again; all journaled', () => {
  const { w, L, out } = world(); const pop = w.population('realm') as any;
  const rocks = nodes('mining', 35, pop), trees = nodes('lumberjacking', 35, pop), seas = waters(30, pop);
  assert.equal(rocks.length, 35, 'rock faces'); assert.equal(trees.length, 35, 'trees'); assert.equal(seas.length, 30, 'water');
  const crew: { a: Actor; skill: string; node: { x: number; y: number; at: { x: number; y: number }[] }; slot: number }[] = [];
  for (const [skill, list] of [['mining', rocks], ['lumberjacking', trees], ['fishing', seas]] as [string, typeof rocks][]) list.forEach((nd, i) => { for (const slot of [0, 1]) {
    const name = `${skill.slice(0, 4)}${i}-${slot}`, ch = character(name, [[skill, 50], ['tactics', 25], ['healing', 25]]); setSkill(ch, skill, 60);
    for (const t of Object.values(TOOL)) ch.pack.items = ch.pack.items.filter((it: any) => it.id !== t); if (ch.equip.weapon && Object.values(TOOL).includes(ch.equip.weapon.id)) ch.equip.weapon = null;
    give(ch, TOOL[skill]); crew.push({ a: join(w, name, nd.at[slot].x, nd.at[slot].y, ch, { greenhand: GH.veteran() }), skill, node: nd, slot }); } });
  const all = crew.map(c => c.a), ids = all.map(a => a.characterId); assert.equal(all.length, 200);
  steps(w, 2); out.length = 0;
  const c0 = census(w); const tm = timing(w);
  const startAll = () => { const why: Record<string, number> = {}; let ok = 0; for (const c of crew) { if (c.a.ghost) continue; const r = w.gather(c.a.characterId, { op: 'start', x: c.node.x, y: c.node.y }); if (r) why[r] = (why[r] || 0) + 1; else ok++; } return { ok, why }; };
  const strokes = () => { const m = new Map<Actor, { strokes: number; hits: number; broke: number }>(); for (const [a, t, p] of out) if (t === 'gather' && p.k === 'stroke') { const e = m.get(a) || { strokes: 0, hits: 0, broke: 0 }; e.strokes++; if (p.hit) e.hits++; if (p.broke) e.broke++; m.set(a, e); } return m; };
  /* round 1: everyone at once until every node is empty (rock faces and trees hold SF.REGIONS[0].stock strokes) */
  const r1 = startAll(); secs(w, 60);   // under the 120 s refill: an emptied node is still empty when looked at
  const s1 = strokes(); const gen1 = new Map<string, number>(); let emptied = 0, sharedOk = 0, nodeIssues: string[] = [];
  for (const nd of [...rocks, ...trees]) { const st = w.nodesOf('realm')!.peek(nd.x, nd.y); if (!st) { nodeIssues.push('no stock ' + nd.x + ',' + nd.y); continue; } gen1.set(nd.x + ',' + nd.y, st.gen); if (st.n === 0) emptied++;
    const hits = crew.filter(c => c.node === nd).reduce((s, c) => s + (s1.get(c.a)?.hits || 0), 0); if (hits === st.max - st.n) sharedOk++; else nodeIssues.push(`${nd.x},${nd.y} hits ${hits} vs ${st.max - st.n}`); }
  const fishHits1 = crew.filter(c => c.skill === 'fishing').reduce((s, c) => s + (s1.get(c.a)?.hits || 0), 0);
  for (const c of crew) w.gather(c.a.characterId, { op: 'stop' });
  /* the refill: SF.REGIONS[0].refill seconds with nobody gathering, then everyone starts again */
  out.length = 0; secs(w, SF.REGIONS[0].refill + 8);
  let regrown = 0; for (const nd of [...rocks, ...trees]) { const st = w.nodesOf('realm')!.peek(nd.x, nd.y); if (!st || st.gen > (gen1.get(nd.x + ',' + nd.y) || 0) && st.n === st.max) regrown++; }
  const r2 = startAll(); secs(w, 40); const s2 = strokes(); for (const c of crew) w.gather(c.a.characterId, { op: 'stop' }); steps(w, 2);
  let genUp = 0; for (const nd of [...rocks, ...trees]) { const st = w.nodesOf('realm')!.peek(nd.x, nd.y); if (st && st.gen > (gen1.get(nd.x + ',' + nd.y) || 0)) genUp++; }
  tm.pause(); const work = tm.summary();
  /* the journal: one row per yield, its units the units in the packs */
  const es = journal(L), rows = es.filter(e => e.op.startsWith('gather.'));
  const hitsAll = [...s1.values(), ...s2.values()].reduce((s, e) => s + e.hits, 0), strokesAll = [...s1.values(), ...s2.values()].reduce((s, e) => s + e.strokes, 0), broke = [...s1.values(), ...s2.values()].reduce((s, e) => s + e.broke, 0);
  let yieldUnitsRows = 0; for (const e of rows) for (const m of e.items) if (m.to && !m.from) yieldUnitsRows += m.qty;
  const bodyOf = (a: Actor) => [...w.remains.values()].filter(r => r.owner === a.characterId);   // a gatherer a creature killed left its pack in its body
  const held = (a: Actor, id: string) => SF.count(a.ch.pack, id) + bodyOf(a).reduce((s, r) => s + SF.count(r.cont, id), 0);
  let yieldUnitsPacks = 0; for (const c of crew) for (const id of YIELD[c.skill]) yieldUnitsPacks += held(c.a, id);
  const otherYield: Record<string, number> = {}; for (const e of rows) for (const m of e.items) if (m.to && !m.from && !Object.values(YIELD).flat().includes(m.def)) otherYield[m.def] = (otherYield[m.def] || 0) + m.qty;
  let otherUnitsPacks = 0; for (const c of crew) for (const id of Object.keys(otherYield)) otherUnitsPacks += held(c.a, id);
  let wearOk = 0, wearChecked = 0; for (const c of crew) { if (c.a.ghost) continue; wearChecked++; const t = c.a.ch.pack.items.find((i: any) => i.id === TOOL[c.skill]) || (c.a.ch.equip.weapon && c.a.ch.equip.weapon.id === TOOL[c.skill] ? c.a.ch.equip.weapon : null); const st = (s1.get(c.a)?.strokes || 0) + (s2.get(c.a)?.strokes || 0); if (t ? SF.toolUses(t) === SF.TOOL_USES - st : st >= SF.TOOL_USES) wearOk++; }
  const deaths = all.filter(a => a.ghost).length; secs(w, 15); let restored = 0; for (const a of all) if (a.ghost && w.resurrect(a.characterId, 'bound') === null) restored++; steps(w, 4);
  const walkers = all.filter(a => !a.ghost).slice(0, 20).filter(a => canWalk(w, a)).length;
  const c1 = census(w), es2 = journal(L), cons = conservation(c0, c1, es2, ids.concat(['ground'])); const deathRows = es2.filter(e => e.op === 'death').length;
  const report = { actors: 200, rockFaces: rocks.length, trees: trees.length, waters: seas.length, started1: r1.ok, refused1: r1.why, emptied, sharedStockExact: sharedOk, nodeIssues: nodeIssues.slice(0, 5), fishHits1,
    regrownAfterRefill: regrown, started2: r2.ok, refused2: r2.why, newGenerations: genUp, nodesWorked2: [...rocks, ...trees].filter(nd => crew.some(c => c.node === nd && (s2.get(c.a)?.strokes || 0) > 0)).length, strokes: strokesAll, yields: hitsAll, toolsBroke: broke, gatherRows: rows.length, yieldUnitsRows, yieldUnitsPacks, otherYield, otherUnitsPacks, toolWearExact: wearOk, toolWearChecked: wearChecked,
    deaths, restored, walkersOf20: walkers, journalOps: ops(es2), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length, worldErrors: w.stats.errors, undoFailed: w.stats.undoFailed, tick: work };
  console.log('GA2_GATHERING ' + JSON.stringify(report));
  assert.equal(w.stats.errors, 0, 'no World error'); assert.equal(c1.dupes.length, 0); assert.equal(c1.bad.length, 0);
  assert.equal(emptied, 70, 'every rock face and tree emptied'); assert.equal(sharedOk, 70, 'two gatherers at one node took exactly its stock between them');
  assert.equal(rows.length, hitsAll, 'one journal row per yield'); assert.equal(yieldUnitsRows, yieldUnitsPacks + otherUnitsPacks, 'the rows\' units are the units in the packs');
  assert.equal(regrown, 70, 'every node is full again after its refill'); const worked2 = [...rocks, ...trees].filter(nd => crew.some(c => c.node === nd && (s2.get(c.a)?.strokes || 0) > 0)).length; assert.equal(genUp, worked2, 'every node worked again is a new generation');
  assert.equal(wearOk, wearChecked, 'one tool use per stroke (every living gatherer)');
  assert.deepEqual(cons.goldMismatch, {}); assert.equal(cons.supplyDelta, cons.journalNet);
  assert.deepEqual(cons.itemMismatch, deathRows ? { garment: [deathRows, 0] } : {}, 'items changed by the journal');
  assert.equal(walkers, Math.min(20, all.filter(a => !a.ghost).length), 'nobody stuck');
});
