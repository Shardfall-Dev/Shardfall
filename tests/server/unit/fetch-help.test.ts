/* 2026-12-24 ("make enemies fight smarter"): a coward fetches help. A badly hurt bandit runs to another bandit that stands idle, who
   comes with one more to where the blow fell (shared/movement.js FETCH; creatures.ts runForHelp, runStep, rally). Beatable: killed on
   the way it fetches nobody; walk off and they go home; those fetched never fetch others; never against a Greenhand, never near
   Abeerdoom's gates; and nobody new comes into the world. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
const join = (w: World, name: string, x: number, y: number, greenhand?: unknown) => { const ch = person(); return w.add({ characterId: name, accountId: 'acc-' + name, greenhand, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor; };
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
const key = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
/* open ground, 60 m by 24 m with nothing in it, on one level; near: within the starter grounds' soft distance of a gate, or not */
function open(near: boolean): [number, number] {
  const G = MV.FETCH.gates, gd = (x: number, y: number) => Math.min(...G.map(g => Math.hypot(x - g[0], y - g[1])));
  for (let y = 60; y < T.world.H - 60; y += 5) for (let x = 60; x < T.world.W - 60; x += 5) { const d = gd(x, y); if (near ? d > 300 : d < 420) continue;
    let ok = true; for (let a = -30; a <= 30 && ok; a += 2) for (let b = -12; b <= 12 && ok; b += 2) ok = stand(x + a, y + b); if (ok) return [x, y]; }
  throw new Error('no open ground');
}
const [OX, OY] = open(false), [NX, NY] = open(true);

/* a bandit beside the character and two at rest 24 m east of it; the character stands on its west side (so the way to them is free) */
function scene(o: { x?: number; y?: number; type?: string; gh?: unknown; behind?: boolean } = {}) {
  const x = o.x ?? OX, y = o.y ?? OY, events: any[] = [];
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 1999 } }); w.setSink((_a: any, t: string, m: any) => { if (t === 'combat') events.push(m); });
  const a = join(w, 'Walker', x - 12, y, o.gh), p = w.populations.get('realm')!; p.clear();
  const k = key(o.type || 'bandit'), c = p.spawnAt(k, x - 10.5, y)!, side = o.behind ? -1 : 1;
  const h = [p.spawnAt(k, x - 10.5 + 24 * side, y)!, p.spawnAt(k, x - 10.5 + 24 * side, y + 2)!]; assert.ok(c && h[0] && h[1], 'they stand there');
  for (const m of [c, ...h]) { m.hidden = false; (m as any).wt = 1e9; }   // nobody lies hidden or strolls off before the blow falls
  const hurt = () => { c.state = 'stalk'; c.target = a.nid; p.hurt(c, Math.ceil(c.max * .75), a as any); };
  const run = (secs: number, each?: () => boolean | void) => { for (let i = 0; i < secs / MV.STEP; i++) { a.hp = 9999; w.step(); if (each && each()) return true; } return false; };
  return { w, a, p, c, h, events, hurt, run };
}
const dist = (a: { s: { x: number; y: number } }, c: { s: { x: number; y: number } }) => Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y);

test('the pure rule: which kinds, how far, never near the gates, never through the foe', () => {
  assert.equal(MV.fetchRange('bandit', OX, OY), MV.FETCH.kinds.bandit);
  for (const t of ['footpad', 'rat', 'deer', 'skeleton', 'constructor']) assert.equal(MV.fetchRange(t, OX, OY), 0, t + ' fetches nobody');
  for (const g of MV.FETCH.gates) assert.equal(MV.fetchRange('bandit', g[0] + 340, g[1]), 0, 'the starter grounds stay as they were');
  assert.ok(MV.fetchOpen(0, 0, 10, 0, -2, 0) && MV.fetchOpen(0, 0, 10, 0, 0, 2)); assert.ok(!MV.fetchOpen(0, 0, 10, 0, 2, 0), 'the foe is in the way');
  for (const t of Object.keys(MV.FETCH.kinds)) assert.ok(DATA.species[t].flee && MV.FETCH.cry[t], t + ' already broke off when badly hurt, and has its cry');
});

test('a badly hurt bandit cries out, runs to the others, and two come to where it was struck and fight', () => {
  const S = scene(), n0 = S.p.creatures.size; S.hurt();
  assert.equal(S.c.state, 'flee'); assert.equal(S.p.stats.fetching, 1); assert.ok(S.h.every(m => m.state === 'idle'), 'the others know nothing yet');
  assert.ok(S.run(14, () => S.p.stats.fetched > 0), 'it reached them'); assert.equal(S.p.stats.rallied, 2);
  assert.ok(S.events.some(e => e.k === 'cry' && e.a === S.c.nid && e.say === MV.FETCH.cry.bandit), 'the character heard it');
  assert.ok(S.run(20, () => S.h.every(m => m.state === 'stalk' || m.state === 'tele')), 'both come for the character');
  assert.ok(S.run(10, () => S.h.some(m => dist(S.a, m) <= m.d.reach! + .5)), 'and reach it');
  assert.equal(S.p.creatures.size, n0, 'nobody new came into the world'); assert.equal(S.w.stats.errors, 0);
});

test('beatable: a blow does not turn it, its death on the way ends it; walk off and they find nobody and go home', () => {
  const S = scene(); S.hurt(); S.run(1); S.p.hurt(S.c, 1, S.a as any); assert.equal(S.c.state, 'flee', 'it keeps running');
  assert.ok(S.p.hurt(S.c, 9999, S.a as any), 'cut down'); S.run(16);
  assert.equal(S.p.stats.fetched, 0); assert.ok(S.h.every(m => m.state === 'idle' && dist(m, { s: m.home }) < 20), 'the others never stirred');

  const Q = scene(); Q.hurt(); assert.ok(Q.run(14, () => Q.p.stats.fetched > 0));
  Q.a.hidden = true;   // out of sight
  assert.ok(Q.run(20, () => Q.h.some(m => m.act === 'looking round')), 'they look round where it was struck');
  assert.ok(Q.run(40, () => Q.h.every(m => m.state === 'idle' && dist(m, { s: m.home }) < 2)), 'and go home: ' + Q.h.map(m => m.state + ' ' + dist(m, { s: m.home }).toFixed(1)));
  assert.equal((Q.p as any).rallies.size + (Q.p as any).runners.size, 0, 'nothing is kept'); assert.equal(Q.w.stats.errors, 0);
});

test('those fetched fetch nobody, stay on the leash of the place they came to, and go home when it is over', () => {
  const S = scene(); S.hurt(); assert.ok(S.run(34, () => S.h[0].state === 'stalk'));
  const more = S.p.spawnAt(S.c.sp.key, S.h[0].s.x + 12, S.h[0].s.y + 6)!; more.hidden = false; (more as any).wt = 1e9;
  S.p.hurt(S.h[0], Math.ceil(S.h[0].max * .75), S.a as any); assert.equal(S.h[0].state, 'flee'); assert.equal(S.p.stats.fetching, 1, 'it only runs');
  assert.ok(S.h[0].anchor, 'its pursuit is counted from where it took up the fight'); S.a.ghost = true;
  assert.ok(S.run(60, () => S.h.every(m => m.state === 'idle' && dist(m, { s: m.home }) < 2)), 'home again: ' + S.h.map(m => m.state + ' ' + dist(m, { s: m.home }).toFixed(1)));
  assert.equal((S.p as any).rallies.size, 0);
});

test('never: against a Greenhand, near the gates, through the foe, for another kind, or for a creature\'s or guard\'s blow', () => {
  const none = (S: ReturnType<typeof scene>, why: string) => { S.hurt(); assert.equal(S.c.state, 'flee', why + ': it still runs'); assert.equal(S.p.stats.fetching, 0, why); };
  none(scene({ gh: GH.fresh() }), 'a Greenhand'); none(scene({ x: NX, y: NY }), 'the starter grounds'); none(scene({ behind: true }), 'the foe stands between');
  { const F = scene({ type: 'footpad' }); F.hurt(); assert.equal(F.c.state, 'stalk', 'a footpad fights on (2026-12-25)'); assert.equal(F.p.stats.fetching, 0, 'a footpad'); }
  const S = scene(); S.c.state = 'stalk'; S.p.hurt(S.c, Math.ceil(S.c.max * .75), S.h[0] as any); assert.equal(S.p.stats.fetching, 0, 'another creature');
  const G = scene(); G.c.state = 'stalk'; G.p.hurt(G.c, Math.ceil(G.c.max * .75), G.a as any, false); assert.equal(G.p.stats.fetching, 0, 'a guard');
});

/* The online chase (2026-12-25, an hour played as a new swordsman): a badly wounded wolf kept 1.1 to 1.4 m ahead for 20 to 35 s. The
   server let it run at .85 of its speed, 4.08 m/s against a walk of 4.1; the game limps at .7 (game.js aiMon 'flee', fleeDone). */
test('a badly wounded fighter limps, as in the game: a walking character catches it', () => {
  for (const type of ['timber_wolf', 'grey_wolf', 'bandit', 'cougar']) {
    const S = scene({ type, gh: GH.fresh() }); S.c.state = 'stalk'; S.p.hurt(S.c, Math.ceil(S.c.max * .85), S.a as any); assert.equal(S.c.state, 'flee', type); S.c.s.x = S.a.s.x + 4; S.c.s.y = S.a.s.y;
    const x0 = S.c.s.x, y0 = S.c.s.y; let caught = 0, t = 0;
    S.run(12, () => { t += MV.STEP; const dx = S.c.s.x - S.a.s.x, dy = S.c.s.y - S.a.s.y, d = Math.hypot(dx, dy); if (d <= 1.3) { caught = t; return true; } S.a.s.x += dx / d * SF.WALK * MV.STEP; S.a.s.y += dy / d * SF.WALK * MV.STEP; });
    if (process.env.SHOW) console.log(type, 'caught', caught.toFixed(1), 'ran', Math.hypot(S.c.s.x - x0, S.c.s.y - y0).toFixed(1));
    assert.ok(caught > 0 && S.c.d.speed * .7 < SF.WALK, type + ' caught at a walk');
  }
});
