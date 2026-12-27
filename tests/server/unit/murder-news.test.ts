/* The criers' murder news says where it was (2026-12-27): upper floors and dungeon levels are pockets far off in the map's sea, and a
   murder there was cried as near whatever town that sea lies closest to. */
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

test('a murder in a dungeon or upstairs is cried by the town above it, not by the town its pocket lies nearest to', () => {
  const { w } = world(), a = join(w, 'Ann', 414, 1050), k = join(w, 'Bad', 420, 1050); for (let i = 0; i < 20; i++) w.step();
  const rl = w.folk.get('realm')!.roadlife!, floor = FD.storeys[0].landing;   // the King's Rest's upper floor
  for (const [x, y] of [[414, 1050], [floor[0], floor[1]]]) {
    a.s.x = x; a.s.y = y; a.report = { key: 'k' + x, at: w.now, list: [{ id: k.characterId, name: 'Bad' }] }; assert.equal(w.report(a.characterId, k.characterId), null);
    const m = rl.news.pop() as any; assert.equal(m.k, 'murder'); assert.equal(m.near, 'abeerdoom', x + ',' + y);
  }
  const deep = T.world.stairs.find(s => s[0] === 1699 && s[1] === 260)!; a.s.x = deep[2]; a.s.y = deep[3];   // Hollowdeep, in the ridge by Mynoc
  a.report = { key: 'deep', at: w.now, list: [{ id: k.characterId, name: 'Bad' }] }; assert.equal(w.report(a.characterId, k.characterId), null);
  assert.equal((rl.news.pop() as any).near, 'mynoc');
});
