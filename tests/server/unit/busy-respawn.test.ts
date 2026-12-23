/* PL-07-01: creatures come back sooner where many hunt (server/src/world/respawn.ts): off by default, and never past its bounds. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { BUSY, HuntingGrounds, type HuntSpawner } from '../../../server/src/world/respawn';
import { loadConfig } from '../../../server/src/config';

const ROOT = path.join(__dirname, '..', '..', '..'), T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF;
const sp = (o: Partial<HuntSpawner> = {}): HuntSpawner => Object.assign({ x: 100, y: 100, type: 'wolf', max: 2 }, o);
const resp = (t: string) => t === 'drake' ? 900 : t === 'tut' ? 0 : 120;

test('the speed-up: one hunter never hastens; more do by what they kill against what the ground gives; never past the maximum', () => {
  const list = [sp(), sp({ x: 130 })], g = new HuntingGrounds(list, resp), supply = 2 / 120;
  assert.ok(Math.abs(g.supplyNear(sp()) - supply) < 1e-12);
  g.killed('a', list[0], 10); for (let i = 0; i < 9; i++) g.killed('a', list[0], 11 + i); assert.equal(g.speedAt(sp(), 20), 1, 'one hunter, however many it kills');
  g.killed('b', list[1], 20); assert.ok(Math.abs(g.speedAt(sp(), 21) - Math.max(1, 2 * BUSY.draw * BUSY.headroom / supply)) < 1e-9);
  for (let i = 0; i < 30; i++) g.killed('c' + i, list[0], 21); assert.equal(g.speedAt(sp(), 22), BUSY.max);
  assert.equal(g.speedAt(sp({ x: 100 + BUSY.cell * 3 }), 22), 1, 'the next ground but one is not hastened');
  assert.equal(g.speedAt(sp(), 22 + BUSY.headS), 1, 'quiet again once nobody has killed there for a while'); assert.deepEqual(g.info(22 + BUSY.headS), { hunters: 0, grounds: 0 });
  g.killed('x', list[0], 1000); g.killed('y', list[0], 1000); g.killed('y', sp({ x: 2000 }), 1001); assert.equal(g.headsNear(sp(), 1002), 1, 'a hunter counts in one place at a time');
});

test('what is slow on purpose stays slow: bosses, camps, set delays, rare species, and spawners that never fill', () => {
  const slow = [sp({ boss: true }), sp({ camp: 'barrows' }), sp({ delay: 1500 }), sp({ type: 'drake' }), sp({ max: 0 }), sp({ type: 'tut' })];
  const g = new HuntingGrounds([sp(), ...slow], resp); for (let i = 0; i < 40; i++) g.killed('h' + i, sp(), 5);
  assert.equal(g.speedAt(sp(), 6), BUSY.max); for (const s of slow) assert.equal(g.speedAt(s, 6), 1, JSON.stringify(s));
});

/* one ordinary spawner of the real world, its creatures killed again and again by `n` characters who stand well away */
function hunted(n: number, busyRespawn?: boolean) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5, busyRespawn }, combat: { SF, seed: 9 } }); w.setSink(() => {}); w.openRealm('r'); const pop = w.populations.get('r')!;
  const s = pop.spawners.find(o => o.region?.startsWith('wild') && !o.boss && !o.camp && !o.delay && o.max >= 2 && !o.pack && DATA.species[o.type].resp === 120)!;
  let kills = 0, most = 0; const log: number[] = [];
  for (let t = 0; t < 20 * 900; t++) {
    w.step(); most = Math.max(most, s.n);
    if (t % 20 === 0) for (const c of [...pop.creatures]) if (c.sp === s) { pop.hurt(c, 1e6, { nid: 900000 + kills % n, characterId: 'h' + kills % n, s: { x: 0, y: 0 }, speed: 0, ghost: false } as any); kills++; log.push(Math.round(pop.now)); }
  }
  return { kills, log, most, max: s.max, hastened: pop.stats.hastened, hunting: pop.hunting };
}
test('off is the world as it was: nothing is kept, and the same creatures come at the same moments; on, a lone hunter sees no difference', () => {
  const plain = hunted(5), off = hunted(5, false); assert.equal(off.hunting, null); assert.equal(off.hastened, 0); assert.deepEqual(off.log, plain.log);
  const alone = hunted(1, true); assert.deepEqual(alone.log, hunted(1, false).log, 'the same dice, the same moments'); assert.equal(alone.hastened, 0);
  const crowd = hunted(12, true); assert.ok(crowd.hastened > 0); assert.ok(crowd.kills > off.kills * 1.5, `${crowd.kills} against ${off.kills}`); assert.ok(crowd.kills <= off.kills * (BUSY.max + 1), `${crowd.kills} against ${off.kills}`);
  assert.ok(crowd.most <= crowd.max, 'never more than the spawner holds');
});

test('the switch is off unless the server is told otherwise', () => {
  const e = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://localhost/x', SUPABASE_AUTH_URL: 'http://localhost:1', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64') } as any;
  assert.equal(loadConfig(e).busyRespawn, false); assert.equal(loadConfig(Object.assign({ BUSY_RESPAWN: 'true' }, e)).busyRespawn, true);
});
