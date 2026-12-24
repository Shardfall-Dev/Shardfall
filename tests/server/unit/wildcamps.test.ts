/* Random camps in the wilds (server/src/world/wildcamps.ts, docs/design/RANDOM_CAMPS.md): on by default; switched off nothing changes;
   checked sites; camps made of creatures the wilds already hold (no creature more, none refilled); cleared, broken up and left as a
   trace; a restart neither re-rolls nor doubles one; switched off, everyone goes home. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import AL = require('../../../shared/altars');
import WP = require('../../../shared/wildplaces');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { loadHousingMask, housingReasonAt } from '../../../server/src/world/housing';
import { CFG, KINDS, TRAVELLERS, WildCamps, campSites, layout, trace, wildCampsSystem, type WildCamp, type WildCampSave } from '../../../server/src/world/wildcamps';
import { populationSystem } from '../../../server/src/world/living';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash); const MASK = loadHousingMask(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const RD = FD.roadlife!;
const SITES = campSites(T.world, MASK, RD, DATA);

function world(on: boolean, fill = true) {
  const c = { t: CLOCK_EPOCH_MS };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.wildCampsOn = on; w.housingMask = MASK; const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const P = w.openRealm('realm', fill)!, rl = w.folk.get('realm')!.roadlife!; for (let i = 0; i < 20000 && !rl.landOf(500, 1100); i++) (rl as any).lands()?.step(200000);   // the lands, found at once instead of a slice a tick
  return { w, out, P, W: w.wildCampsOf('realm') };
}
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
  a.viewing = true; return a;
}
/* the camps' own second, without stepping the rest of the world */
const pass = (w: World, W: WildCamps, s: number) => { for (let i = 0; i < s; i++) { (w as any).tick += 20; W.step(); } };
const hostile = (W: WildCamps) => W.camps.find(k => k.phase === 'stands' && k.kind !== TRAVELLERS)!;
const untilHostile = (w: World, W: WildCamps): WildCamp => { for (let i = 0; i < 20 && !hostile(W); i++) pass(w, W, 300); const k = hostile(W); assert.ok(k, 'a hostile camp was founded: ' + JSON.stringify(W.stats)); return k; };

test('the sites: free, standable ground in the mid and far wilds, off the starter grounds, away from towns, named camps and altars', () => {
  assert.ok(SITES.length > 100, SITES.length + ' sites');
  for (const s of SITES) {
    const [cx, cy] = RL.cellOf(s.x, s.y), c = RL.decode(RL.codeAt(RD.grid, cx, cy))!; assert.ok(c.band >= 2 && !c.starter);
    let taken = 0;
    for (let y = s.y - CFG.half; y <= s.y + CFG.half; y++) for (let x = s.x - CFG.half; x <= s.x + CFG.half; x++) {
      const r = housingReasonAt(MASK, Math.floor(x), Math.floor(y)); if ((r === 'ok' || r === 'spawn') && COL.canStand(T.world, x, y)) continue; taken++;
      assert.ok(['ok', 'spawn', 'ground', 'water'].includes(r) && Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) > CFG.core, `${s.x},${s.y}: ${x},${y} is ${r}`);
    }
    assert.ok(taken <= CFG.rough * (2 * CFG.half + 1) ** 2);
    for (const t of RD.wild) assert.ok(Math.hypot(t[1] - s.x, t[2] - s.y) >= CFG.town, `${s.x},${s.y} is too near ${t[0]}`);
    for (const k of [...DATA.camps, ...AL.SITES]) assert.ok(Math.hypot(k.x - s.x, k.y - s.y) >= CFG.named);
    assert.ok(!WP.near(s.x, s.y, CFG.place - .01), 'not on a wild place');
  }
  for (const land of ['plains', 'forest', 'mountain', 'swamp']) assert.ok(SITES.some(s => s.land === land) && Object.values(KINDS).some(k => k.lands.includes(land)), land);
});

test('the layouts: every piece inside the checked footprint, no two on one spot, in all four variants; a cleared camp leaves more', () => {
  for (const kind of [...Object.keys(KINDS), TRAVELLERS]) for (let v = 0; v < 4; v++) {
    const L = layout(kind, v, 0, 0); assert.ok(L.length >= 6 && L.some(p => p[0] === 'cp_fire'), kind);
    for (const [id, x, y] of L) assert.ok(/^(cp|td|bones)_/.test(id) && Math.abs(x) <= CFG.half && Math.abs(y) <= CFG.half, `${kind} ${v} ${id} ${x},${y}`);
    for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(L[i][1] - L[j][1], L[i][2] - L[j][2]) > .9, `${kind} ${v}: ${L[i][0]} on ${L[j][0]}`);
    assert.ok(trace(kind, v, 0, 0, true).length > trace(kind, v, 0, 0, false).length && trace(kind, v, 0, 0, false)[0][0] === 'cp_fire_cold');
    /* cleared: it stays as it fell, only the fire out, a tent down and a crate broken; nothing vanishes in front of whoever cleared it */
    const left = trace(kind, v, 0, 0, true), tents = L.filter(p => p[0].startsWith('cp_tent')).length; for (const p of L) assert.ok(left.some(q => q[1] === p[1] && q[2] === p[2]), `${kind} ${v} ${p[0]} is still there`);
    assert.ok(!left.some(p => p[0] === 'cp_fire') && left.some(p => p[0] === 'cp_crate_broken')); assert.equal(left.filter(p => p[0] === 'cp_tent_fallen').length, tents ? 1 : 0);
    /* nobody's post, nor the round it walks, reaches into a tent; the lookout stands behind the fire on the screen */
    for (const [id, x, y] of L) if (kind !== TRAVELLERS && /tent|hut/.test(id)) assert.ok(Math.hypot(x, y) > 3.4 + CFG.roam / 2, `${kind} ${v} ${id}`); else if (id === 'cp_lookout') assert.ok(x + y < 0);
  }
  for (const k of Object.values(KINDS)) for (const t of k.types) assert.ok(DATA.species[t], t);
});

test('on by default, and only WILD_CAMPS=off turns it off', () => {
  const had = process.env.WILD_CAMPS, on = (v?: string) => { if (v === undefined) delete process.env.WILD_CAMPS; else process.env.WILD_CAMPS = v; return new World(T).wildCampsOn; };
  try { assert.equal(on(), true); assert.equal(on('on'), true); assert.equal(on('off'), false); } finally { on(had); }
});

test('off: no camp, nobody is told, an empty row, and the creatures are to the last roll what they were', () => {
  const { w, W, P } = world(false);
  const before = JSON.stringify(P.pack()); pass(w, W, 3000); assert.equal(W.camps.length, 0); assert.equal(JSON.stringify(P.pack()), before);
  assert.deepEqual(wildCampsSystem(() => W).snapshot(), { v: 1, n: 0, next: 0, rng: 0, rests: [], camps: [] });
});

test('founding: at most CFG.max, apart, of idle creatures of one kind from the same land; no creature more, no spawner owed one, no older stream moved', () => {
  const { w, W, P } = world(true), n = P.creatures.size, ids = [...P.creatures].map(c => c.id).sort().join(), per = P.spawners.map(s => s.n).join(), dice = P.pack().rng;
  untilHostile(w, W); pass(w, W, 2400);
  const up = W.camps.filter(k => k.phase === 'stands'); assert.ok(up.length >= 3 && up.length <= CFG.max, up.length + ' camps');
  for (const k of up) for (const [id, x, y] of W.props(k)) assert.ok(COL.canStand(T.world, x, y), `${id} stands on free ground`);
  for (const k of up) for (const [id, x, y] of W.props(k)) if (/tent|leanto|hut|lookout/.test(id)) for (let ty = Math.floor(y - CFG.tent); ty <= y + CFG.tent; ty++) for (let tx = Math.floor(x - CFG.tent); tx <= x + CFG.tent; tx++) if (Math.hypot(tx + .5 - x, ty + .5 - y) <= CFG.tent) assert.ok(COL.canStand(T.world, tx + .5, ty + .5), `${k.kind}: nothing grows through the ${id} (${tx},${ty})`);
  for (const k of W.camps) for (const o of W.camps) if (o !== k) assert.ok(Math.hypot(o.x - k.x, o.y - k.y) >= CFG.apart);
  for (const k of up) if (k.kind === TRAVELLERS) assert.ok(k.folk.length >= 2 && !k.members.length); else {
    const K = KINDS[k.kind]; assert.ok(k.members.length >= K.size[0] && k.members.length <= K.size[1]);
    for (const m of k.members) { assert.ok(K.types.includes(m.c.type) && !m.c.sp.camp && m.c.sp.r >= 14 && m.c.state === 'return' && m.c.home.x === m.post[0] && Math.hypot(m.back[0] - k.x, m.back[1] - k.y) <= CFG.lend); }
  }
  assert.equal(P.creatures.size, n); assert.equal([...P.creatures].map(c => c.id).sort().join(), ids); assert.equal(P.spawners.map(s => s.n).join(), per); assert.equal(P.pack().rng, dice);
  /* nobody near: they are at their fire once settled, and it keeps them by it */
  for (let i = 0; i < 32; i++) P.settle(1); const k = hostile(W); for (const m of k.members) assert.ok(Math.hypot(m.c.s.x - m.post[0], m.c.s.y - m.post[1]) < .01 && m.c.state === 'idle');
});

test('a brand-new realm founds its first camp by the world\'s own steps, with nothing saved or restored before', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD }); w.wildCampsOn = true; w.housingMask = MASK; w.openRealm('realm');
  const rl = w.folk.get('realm')!.roadlife! as any; for (let i = 0; i < 20000 && !rl.landOf(500, 1100); i++) rl.lands()?.step(200000);
  for (let i = 0; i < 20 * (CFG.first[1] + 60); i++) w.step();   // no call to wildCampsOf until the end: that would make the camps itself
  assert.equal(w.stats.errors, 0); assert.ok(w.wildCampsOf('realm').stats.founded >= 1, JSON.stringify(w.wildCampsOf('realm').stats));
});

test('no camp is founded near a character; what stands near is told once, again on a new connection, and forgotten', () => {
  const { w, W, out } = world(true), k = untilHostile(w, W), a = join(w, k.x + 20, k.y), s0 = SITES[60], told = () => out.filter(([v, t, p]) => v === a && t === 'combat' && p.k === 'wildcamp').map(o => o[2]);
  const b = join(w, s0.x + CFG.clear - 5, s0.y, 'Bram'), far = { ...s0 }; W.camps.length = 0; assert.ok(!(W as any).free(far)); b.s.x += 10; assert.ok((W as any).free(far)); W.camps.push(k);
  pass(w, W, 5); assert.equal(told().length, 1); assert.equal(told()[0].ph, 'stands'); assert.deepEqual(told()[0].p, layout(k.kind, k.variant, k.x, k.y)); assert.ok(!('members' in told()[0]));
  a.known = new (a.known.constructor as any)(); pass(w, W, 2); assert.equal(told().length, 2, 'told again after a reconnect');
  a.s.x = k.x + 300; pass(w, W, 2); assert.deepEqual(told()[2], { k: 'wildcamp', id: k.id, ph: 'gone' });
});

test('cleared when the last falls: those near hear it, the criers have it, the trace lies a while, the ground rests', () => {
  const { w, W, P, out } = world(true), k = untilHostile(w, W), a = join(w, k.x + 10, k.y); const list = k.members.map(m => m.c);
  for (const c of list.slice(1)) P.kill(c, null); pass(w, W, 1); assert.equal(k.phase, 'stands'); assert.equal(k.fell, list.length - 1);
  P.kill(list[0], null); pass(w, W, 1); assert.equal(k.phase, 'cold'); assert.ok(k.fallen);
  assert.ok(out.some(([v, , p]) => v === a && p.k === 'camp' && p.ph === 'cleared' && p.name === KINDS[k.kind].n)); assert.ok(out.some(([v, , p]) => v === a && p.k === 'wildcamp' && p.ph === 'cold' && p.p[0][0] === 'cp_fire_cold'));
  assert.ok(w.folk.get('realm')!.roadlife!.news.some(n => n.k === 'camp' && n.camp === KINDS[k.kind].n));
  pass(w, W, CFG.trace + 5); assert.ok(W.camps.includes(k), 'a trace does not go while somebody looks'); a.s.x += 400; pass(w, W, 2); assert.ok(!W.camps.includes(k));
  assert.ok(W.rests.some(r => r.x === k.x && r.y === k.y)); assert.ok(!(W as any).free({ x: k.x, y: k.y }));
});

test('its time over: it waits for watchers to go, then the living get their old homes back; a house on its ground breaks it up at once', () => {
  const { w, W, P } = world(true), k = untilHostile(w, W), ms = k.members.slice(), a = join(w, k.x + 10, k.y); for (let i = 0; i < 40; i++) P.settle(1);
  k.until = w.now; pass(w, W, 30); assert.equal(k.phase, 'stands'); a.s.x += 400; pass(w, W, 1); assert.equal(k.phase, 'cold'); assert.ok(!k.fallen);
  for (const m of ms) assert.deepEqual([m.c.home.x, m.c.home.y, m.c.near], [m.back[0], m.back[1], undefined]);
  for (let i = 0; i < 32; i++) P.settle(1); for (const m of ms) assert.ok(Math.hypot(m.c.s.x - m.back[0], m.c.s.y - m.back[1]) < .01);
  const j = untilHostile(w, W), host = (W as any).host, was = host.houseAt; host.houseAt = (x: number, y: number) => Math.hypot(x - j.x, y - j.y) < 9; pass(w, W, 1); assert.equal(j.phase, 'cold'); host.houseAt = was;
});

test('the travellers: a few people by the fire who speak to whoever sits near, and tell of a hostile camp by its direction alone', () => {
  const { w, W, out } = world(true), s = SITES[40], k = (W as any).make(TRAVELLERS, 1, s, []) as WildCamp, a = join(w, s.x + 3, s.y); w.step(); w.step();
  assert.ok(out.some(([v, t, p]) => v === a && t === 'actor.enter' && String(p.id || (p.actor && p.actor.id)).startsWith('wcf:')) || k.folk.every(f => a.known.has(f)), 'they are seen');
  pass(w, W, CFG.talk * 3); const said = out.filter(([v, t, p]) => v === a && t === 'folk' && p.say); assert.ok(said.length >= 2);
  assert.equal(W.rumour(k), null); W.camps.push({ ...k, id: 'x', kind: 'orcs', x: k.x + 300, y: k.y, folk: [] }); assert.match(W.rumour(k)!, /smoke to the east\. Orcs/);
});

test('a restart: the same camps with the same members, nothing re-rolled or doubled, the time away counted; off: everyone goes home', () => {
  const A = world(true); untilHostile(A.w, A.W); pass(A.w, A.W, 1500); for (let i = 0; i < 32; i++) A.P.settle(1);
  const row = JSON.parse(JSON.stringify(wildCampsSystem(() => A.W).snapshot())) as WildCampSave, pop = JSON.parse(JSON.stringify(A.P.pack())); assert.ok(JSON.stringify(row).length < 6000);
  const B = world(true, false); populationSystem(B.w, 'realm').restore({ version: 1, data: pop }, 100); const held = B.P.creatures.size; wildCampsSystem(() => B.W).restore({ version: 1, data: row }, 100);
  const face = (W: WildCamps) => W.camps.map(k => [k.id, k.kind, k.variant, k.x, k.y, k.phase, k.members.map(m => m.id), k.folk.map(f => f.d.name)]);
  assert.deepEqual(face(B.W), face(A.W)); assert.equal(B.P.creatures.size, held); assert.equal(new Set([...B.P.creatures].map(c => c.id)).size, B.P.creatures.size);
  for (const k of B.W.camps) { const o = A.W.camps.find(q => q.id === k.id)!; assert.ok(Math.abs((o.until - A.w.now) - (k.until - B.w.now) - 100) <= 1.01); for (const m of k.members) assert.ok(m.c.home.x === Math.round(m.post[0] * 10) / 10 || Math.abs(m.c.home.x - m.post[0]) < .1); }
  assert.equal((B.W as any).rng.state(), (A.W as any).rng.state()); pass(B.w, B.W, 2); assert.ok(B.W.camps.length <= A.W.camps.length + 1);
  const C = world(false, false); populationSystem(C.w, 'realm').restore({ version: 1, data: pop }, 0); wildCampsSystem(() => C.W).restore({ version: 1, data: row }, 0);
  assert.equal(C.W.camps.length, 0); const byId = new Map([...C.P.creatures].map(c => [c.id, c])); for (const k of row.camps) for (const m of k.members) assert.deepEqual([byId.get(m[0])!.home.x, byId.get(m[0])!.home.y], [m[4], m[5]]);
  for (const bad of [{}, { ...row, v: 2 }, { ...row, camps: [{ ...row.camps[0], kind: 'constructor' }] }, { ...row, camps: [row.camps[0], row.camps[0]] }]) assert.throws(() => world(true).W.restore(bad as WildCampSave, 0));
});
