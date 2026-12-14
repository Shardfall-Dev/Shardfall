import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const W = T.world; const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function person(strong: boolean) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); assert.ok(v.ok);
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling', 'parrying']) if (ch.skills[k]) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 }); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; return { w, out };
}
let uid = 0;
function join(w: World, name: string, x: number, y: number, ch: any, greenhand: unknown = null) {
  const id = '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
  const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', greenhand, info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
const pocketOf = (x: number, y: number) => RES.pockets.find(L => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]);
const where = (a: Actor) => { const L = pocketOf(a.s.x, a.s.y); return L ? L[3] : 'surface'; };
const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
let seq = 0;
/* a standable spot just off a stair tile and the direction that walks onto it (travel.test.ts) */
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];
function approach(st: COL.Stair) {
  const ctx = MV.ctxFor(SF, person(false));
  for (const k of [1.1, 1.6, 2.2]) for (const [dx, dy] of DIRS) {
    const x = st[0] + .5 + dx * k, y = st[1] + .5 + dy * k; if (!COL.canStand(W, x, y) || COL.stairAt(W, x, y)) continue;
    const s = { x, y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 } as MV.MoveState; let r = null; for (let i = 0; i < 40 && !r; i++) r = MV.step(W, s, { x: -dx, y: -dy, want: 1 }, ctx, COL).stair;
    if (r && r[2] === st[2] && r[3] === st[3]) return { x, y, d: { x: -dx, y: -dy } };
  }
  throw new Error('no approach to stair ' + st);
}
/* the dungeon stair that leaves `from` (a pocket name or 'surface') for `to` */
const stairFrom = (from: string, to: string) => W.stairs.find(s => !s[4] && (pocketOf(s[0] + .5, s[1] + .5)?.[3] ?? 'surface') === from && (pocketOf(s[2], s[3])?.[3] ?? 'surface') === to)!;

/* A ghost takes a dungeon stair (QA #506 section H, campaign 5). shared/movement.js has no ghost check, so a fallen character walks out of
   a dungeon on the server; the offline game used to skip stairs for ghosts (tests/death-smoke/run.py holds the offline half). Pinned here
   so the two stay the same: a ghost walks up two stairs of Liar's Keep and out, is still a ghost, and its body stays where it fell. */
test('a ghost can walk up the stairs of a dungeon (parity with the offline game)', () => {
  const { w } = world(); assert.ok(w.population('realm'));
  const ap = approach(stairFrom('lk3', 'lk2'));
  const a = join(w, 'Ann', ap.x, ap.y, person(false)); w.step(); w.step();
  assert.equal(where(a), 'lk3', 'Ann starts on the third level');
  (w as any).damagePlayer(a, 99999, 'a test'); assert.ok(a.ghost, 'Ann has fallen'); const body = [...w.remains.values()].find(r => r.owner === a.characterId); assert.ok(body, 'her body is on the third level');
  for (const [from, to] of [['lk3', 'lk2'], ['lk2', 'lk1'], ['lk1', 'surface']] as const) {
    const st = stairFrom(from, to); assert.ok(st, `a stair ${from} → ${to}`); const p = approach(st); moveTo(w, a, p.x, p.y);
    for (let k = 0; k < 60 && where(a) !== to; k++) { w.input(a.characterId, [{ s: seq++, x: p.d.x, y: p.d.y, w: 1, r: false }]); w.step(); }
    assert.equal(where(a), to, `a ghost climbs ${from} → ${to}`); assert.ok(a.ghost, 'still a ghost'); ticks(w, 1.6);
  }
  assert.ok([...w.remains.values()].some(r => r.owner === a.characterId), 'her body stays where it fell');
});
