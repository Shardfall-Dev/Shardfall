/* 2026-12-27, the watch and the upper floors of the towns' houses (server/src/world/watch.ts Floor): an upper floor is a sealed pocket of the
   map; it belongs to the town it stands in, and the watch comes up the stair and goes down again. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { World, type Actor } from '../../../server/src/world/world';
import { WATCH } from '../../../server/src/world/watch';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }), SIM = adapter.loadSim(), FD = loadTownsfolk(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash), ECO = loadEconomy(ROOT, T.hash), R = adapter.load(), SF = R.SF;
let n = 0, uid = 0;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, townsfolk: FD, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = (where, e) => { throw new Error(where + ': ' + e.message); };
  return { w, out };
}
function join(w: World, name: string, x: number, y: number) {
  const v = R.validateCreation({ name, look: SF.CREATION.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  const id = '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
}
const inBox = (s: { x: number; y: number }, b: number[]) => s.x >= b[0] && s.x < b[2] && s.y >= b[1] && s.y < b[3];
const cries = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === 'cry').map(m => m[2].msg);

test('every upper floor belongs to the town it stands in', () => {
  const { w } = world(); join(w, 'Ann', 414, 1050); const W = w.watches.get('realm')!;
  assert.ok(FD.storeys.length >= 6);
  for (const f of FD.storeys) assert.equal(W.townOf(f.landing[0], f.landing[1]), W.townOf(f.foot[0], f.foot[1]), f.id);
  for (const f of FD.storeys) assert.equal(W.townOf(f.landing[0], f.landing[1]), 'abeerdoom', f.id);
  assert.equal(W.townOf(2100, 119), null, 'the sea between the floors belongs to nobody');
});

test('"Guards!" from an upper floor: the watch comes up the stair, strikes the criminal, and goes down to its posts again', () => {
  for (const f of FD.storeys) {
    const { w, out } = world(); const p = COL.nearestStand(T.world, f.landing[0] + 3, f.landing[1] + 3, 4)!, q = COL.nearestStand(T.world, f.landing[0], f.landing[1], 2)!;
    const a = join(w, 'Ann', q.x, q.y), b = join(w, 'Bad', p.x, p.y); const W = w.watches.get('realm')!;
    for (let i = 0; i < 20; i++) w.step();
    w.lawOf('realm').crime(b.characterId, w.now, 'test'); w.cry(a.characterId);
    assert.doesNotMatch(cries(out, a)[0], /no guards/i, f.id);
    let up = 0, most = 0, together = 0; const hp0 = b.hp;
    for (let i = 0; i < 20 * 60 && !b.ghost; i++) { w.step(); if (i % 20 === 0) w.lawOf('realm').crime(b.characterId, w.now, 'test'); const G = W.list.filter(g => inBox(g.s, f.box) && g.foe), k = G.length; together = k > 1 && Math.hypot(G[0].s.x - G[1].s.x, G[0].s.y - G[1].s.y) < .5 ? together + 1 : 0; assert.ok(together < 40, f.id + ': two guards do not stand inside each other'); most = Math.max(most, k); if (k) up++; }
    assert.ok(up > 0, `${f.id}: a guard came up`); assert.ok(b.hp < hp0 || b.ghost, f.id + ': and struck'); assert.ok(most <= WATCH.upstairs, f.id + ': no crowd');
    for (let i = 0; i < 20 * 90 && W.list.some(g => inBox(g.s, f.box)); i++) w.step();
    assert.ok(!W.list.some(g => inBox(g.s, f.box)), f.id + ': down again'); assert.equal(a.ghost, false);
  }
});

test('a criminal who runs up the stair with a guard behind him is followed; an innocent upstairs is left alone', () => {
  const f = FD.storeys[0], { w } = world(), b = join(w, 'Bad', f.foot[0], f.foot[1]); for (let i = 0; i < 20; i++) w.step();
  const W = w.watches.get('realm')!, g = W.list.find(q => q.town === 'abeerdoom' && !q.sh)!;
  b.s.x = f.landing[0]; b.s.y = f.landing[1]; (w as any).place(b); for (let i = 0; i < 100; i++) w.step(); assert.ok(W.list.every(q => q.foe === null), 'an innocent upstairs is nobody to chase');
  const s = COL.nearestStand(T.world, f.foot[0] + 2, f.foot[1] + 2, 3)!; g.s.x = s.x; g.s.y = s.y; (w as any).place(g);
  w.lawOf('realm').crime(b.characterId, w.now, 'test'); W.engage(g, { id: b.characterId, nid: b.nid, x: b.s.x, y: b.s.y, noto: 'criminal' });
  let came = false; for (let i = 0; i < 400 && !came; i++) { w.step(); came = inBox(g.s, f.box); } assert.ok(came);
});
