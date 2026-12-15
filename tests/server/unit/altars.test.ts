/* SBX-10 blood altars (shared/altars.js, server/src/world/altars.ts, src/altars.js; docs/design/BLOOD_ALTARS.md): the four altars stand on
   open wild ground beyond the starter grounds with room for their creatures; the rite wakes, grows stage by stage, raises its boss,
   cools when the boss falls and fails when nobody holds it; online in a real World with the exported population, the creatures and
   the boss are ordinary creatures (any hand's kill counts, remains with loot, never saved). */
import test from 'node:test';
import assert from 'node:assert/strict';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import AL = require('../../../shared/altars');
import adapter = require('../../../shared/game-rules-adapter');
import path = require('node:path');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { Altars, type AltarHost } from '../../../server/src/world/altars';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;

test('the sites: open wild ground beyond the starter grounds, room on the ring, every creature and boss exported', () => {
  const grid = FD.roadlife!.grid, towns = FD.roadlife!.wild;
  assert.equal(AL.SITES.length, 4); assert.deepEqual(new Set(AL.SITES.map(s => s.kind)), new Set(['forest', 'mountain', 'swamp', 'plains']));
  for (const s of AL.SITES) {
    const [cx, cy] = RL.cellOf(s.x, s.y), c = RL.decode(RL.codeAt(grid, cx, cy));
    assert.ok(c, s.id + ' on wild ground (an encounter cell)'); assert.ok(!c!.starter, s.id + ' outside the starter grounds'); assert.ok(c!.band >= 2, s.id + ' mid or far from the towns');
    const dt = Math.min(...towns.map(t => Math.hypot(t[1] - s.x, t[2] - s.y))); assert.ok(dt > 200, `${s.id} ${dt.toFixed(0)} m from the nearest town`);
    assert.ok(COL.canStand(T.world, s.x, s.y), s.id + ' centre standable');
    let ok = 0, n = 0; for (let i = 0; i < 40; i++) for (const [x, y] of AL.spots(s, i, 3)) { n++; if (COL.canStand(T.world, x, y)) ok++; }
    assert.ok(ok / n > .85, `${s.id}: ${ok}/${n} ring spots standable`);
    assert.ok(AL.bossSpots(s).some(([x, y]) => COL.canStand(T.world, x, y)), s.id + ' a spot for the boss');
    for (const o of AL.SITES) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > 400, `${s.id} and ${o.id} far apart`);
    for (const [t, k, a] of s.stages) assert.ok(DATA.species[t] && k > 0 && a > 0 && a <= k, `${s.id} stage ${t}`);
    const sizes = s.stages.map(g => DATA.species[g[0]].hp); assert.ok(sizes[3] > sizes[0], s.id + ': the waves grow');
  }
  for (const t of AL.types()) assert.ok(DATA.species[t] && DATA.spawners.some(o => o.key === 'alt:' + t && o.max === 0), 'spawner alt:' + t);
  for (const id in AL.BOSSES) {
    const b = DATA.species[id], base = DATA.species[AL.BOSSES[id].base];
    assert.ok(b.boss, id + ' has the boss flag'); assert.ok(b.hp > 2 * base.hp && b.size > base.size, id + ' is its base, scaled up');
    assert.ok(b.hp < 700, id + ' stays under the dungeon bosses'); assert.ok(b.loot && b.loot.gold, id + ' has its own loot');
  }
});

test('the rite: wakes on the stones, four stages that grow, the boss, cooling, failing with nobody near', () => {
  const s = AL.SITES[0], st = AL.fresh(); let now = 100, alive = 0, boss = false; const seen: string[] = [];
  const run = (sense: Partial<AL.Sense>) => { const acts = AL.think(s, st, now, Object.assign({ wake: false, near: true, alive, boss }, sense)); for (const a of acts) { seen.push(a.do); if (a.do === 'spawn') alive++; if (a.do === 'boss') boss = true; } return acts; };
  assert.deepEqual(run({ wake: false, near: false }), []); assert.equal(st.ph, 'idle');
  assert.deepEqual(run({ wake: true }).map(a => a.do), ['wake']); assert.equal(st.ph, 'rite');
  let caps: number[] = [];
  for (let stage = 0; stage < 4; stage++) {
    let most = 0;
    for (let i = 0; i < 400 && st.ph === 'rite' && st.stage === stage; i++) { now++; run({}); most = Math.max(most, alive); if (alive && i % 2) { alive--; AL.killed(s, st, now, false); } }
    caps.push(most); assert.ok(most <= s.stages[stage][2], `stage ${stage}: at most ${s.stages[stage][2]} alive`);
  }
  assert.ok(caps[1] >= caps[0], 'waves grow');
  assert.equal(st.ph, 'boss'); assert.ok(!boss);
  for (let i = 0; i < AL.CFG.bossAfter + 1; i++) { now++; run({}); }
  assert.ok(boss && st.up, 'the boss rises after the last stage');
  assert.deepEqual(AL.killed(s, st, now, true).map(a => a.do), ['won']); assert.equal(st.ph, 'cool');
  now += 10; assert.deepEqual(run({ wake: true }), []); assert.equal(st.ph, 'cool', 'a cold altar does not wake');
  now += AL.CFG.cool; assert.deepEqual(run({}).map(a => a.do), ['cooled']); assert.equal(st.ph, 'idle');
  /* nobody near: the rite fails after CFG.leave seconds */
  run({ wake: true }); assert.equal(st.ph, 'rite'); const t0 = now;
  for (; now < t0 + AL.CFG.leave - 1; now++) assert.ok(!run({ near: false }).some(a => a.do === 'fail'));
  now = t0 + AL.CFG.leave; assert.deepEqual(run({ near: false }).map(a => a.do), ['fail']); assert.equal(st.ph, 'idle');
  /* a creature that could not be placed is asked for again */
  run({ wake: true }); now += 2; alive = 0; const a = run({}); assert.ok(a.some(x => x.do === 'spawn')); const made = st.made; AL.unspawn(st, false); assert.equal(st.made, made - 1); now++; assert.ok(run({}).some(x => x.do === 'spawn'));
  assert.ok(seen.includes('stage') && AL.viewOk(AL.view(s, st, now)) && !AL.viewOk({ id: 'nope', ph: 'rite', stage: 0 }));
});

test('Altars (fake host): any hand\'s kill counts, a tamed creature leaves without counting, a failed rite banishes the rest', () => {
  let now = 0, nid = 1; const banished: number[] = [], told: any[] = [];
  const live = new Set<Creature>(); const chars = [{ x: AL.SITES[1].x, y: AL.SITES[1].y, ghost: false }];
  const host: AltarHost = { now: () => now, realms: () => ['r'], chars: () => chars,
    spawn: (_r, type) => { const c = { nid: nid++, type, dead: false, s: { x: 0, y: 0, sect: 0 }, home: { x: 0, y: 0 } } as unknown as Creature; live.add(c); return c; },
    banish: (_r, c) => { live.delete(c); banished.push(c.nid); }, alive: (_r, c) => live.has(c) && !c.dead,
    tell: (_r, _x, _y, _rad, p) => told.push(p), bossName: t => t.toUpperCase() };
  const A = new Altars(host), s = AL.SITES[1];
  for (let i = 0; i < 6; i++) { now++; A.step(); }
  const R0 = A.rite('r', s.id)!; assert.equal(R0.st.ph, 'rite'); assert.ok(R0.list.length >= 2 && R0.list.every(c => c.passing && c.home.x === s.x), 'its creatures are never saved and keep to the altar');
  assert.ok(told.some(p => p.k === 'altar' && /drink the blood/.test(p.msg)), 'those near are told it woke');
  const [c1, c2] = R0.list; c1.dead = true; live.delete(c1); (c2 as any).pet = { owner: 'x' }; now++; A.step();
  assert.equal(R0.st.kills, 1, 'a kill counts, a tamed creature does not'); assert.ok(!R0.list.includes(c2));
  chars.length = 0; const left = R0.list.slice(); for (let i = 0; i <= AL.CFG.leave; i++) { now++; A.step(); }
  assert.equal(R0.st.ph, 'idle'); assert.ok(left.every(c => banished.includes(c.nid)), 'the rest are banished'); assert.ok(!banished.includes(c2.nid), 'the tamed one stays');
  assert.ok(told.some(p => p.ph === 'idle' && /melt back/.test(p.msg)));
  assert.equal(A.rite('r', AL.SITES[0].id)!.st.ph, 'idle', 'the other altars sleep');
});

/* ---------- a real World ---------- */
function world() {
  const c = { t: CLOCK_EPOCH_MS };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  return { w, out };
}
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor as Actor;
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };

test('online: a whole rite in a World — stages, the boss with remains and loot, the crier\'s news, nothing saved', () => {
  const { w, out } = world(); w.openRealm('realm'); const s = AL.SITES[3]; const a = join(w, s.x, s.y); a.viewing = true;
  const P = w.populations.get('realm')!, rite = () => w.altars.rite('realm', s.id)!;
  steps(w, 20 * 8);
  assert.equal(rite().st.ph, 'rite'); assert.ok(rite().list.length >= 2, 'its first creatures are out: ' + rite().list.length);
  assert.ok(rite().list.every(c => c.type === s.stages[0][0] && P.creatures.has(c) && Math.hypot(c.s.x - s.x, c.s.y - s.y) <= AL.CFG.ring[1] + 1));
  assert.ok(out.some(([v, t, p]) => v === a && t === 'combat' && p.k === 'altar' && p.ph === 'rite' && p.msg), 'the character is told');
  const saved = JSON.stringify(P.pack()); assert.ok(saved.length > 1000); for (const c of rite().list) assert.ok(!saved.includes(c.id), 'an altar creature is never saved');
  (a as any).ch.hp = 1e6;
  for (let i = 0; i < 400 && rite().st.ph === 'rite'; i++) { for (const c of rite().list.slice()) P.kill(c, null); steps(w, 20); (a as any).hp = Math.max((a as any).hp || 0, 100); }
  assert.equal(rite().st.ph, 'boss');
  steps(w, 20 * (AL.CFG.bossAfter + 2)); const boss = rite().boss!; assert.ok(boss && boss.type === s.boss && boss.d.boss, 'the boss rises');
  assert.ok(out.some(([, , p]) => p.k === 'altar' && p.msg && p.msg.includes(DATA.species[s.boss].n)));
  const before = w.remains.size; P.kill(boss, null); steps(w, 21);
  assert.equal(rite().st.ph, 'cool', 'the altar cools'); assert.ok(w.altars.stats.won === 1);
  const body = [...w.remains.values()].find(r => Math.hypot(r.s.x - boss.s.x, r.s.y - boss.s.y) < .5);
  assert.ok(w.remains.size > before && body, 'the boss leaves remains'); assert.ok(JSON.stringify(body).includes('gold'), 'with its gold');
  const rl = w.folk.get('realm')!.roadlife!; assert.ok(rl.news.some(n => n.k === 'boss' && n.boss === DATA.species[s.boss].n), 'the criers call it');
});
