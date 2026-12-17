/* 2026-12-17 AI navigation audit (docs/qa/2026-12-17-ai-navigation-audit.md, PR #646), stage 3, AI-04: townsfolk searches share
   the tick's budget fairly (server/src/world/townsfolk.ts serve). A schedule change in sight of many characters sends Abeerdoom's
   people out together; every walker waiting on a search is given nodes within 2 s (before: the first in the list took the whole
   budget and later ones got none for 40 to 50 s), waiting walkers are counted apart from walking ones, and the budget is not raised. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk, FOLK } from '../../../server/src/world/townsfolk';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function hero() {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
}

test('AI-04: a schedule change sends many out at once; every waiting walker gets nodes within 2 s, on the same budget', () => {
  const clock = { t: clockAt(5) };
  const w = new World(T, { creatures: { data: { ...DATA, spawners: [], camps: [] }, sim: SIM, clock: worldClock(SIM, () => clock.t), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.setSink(() => {}); w.openRealm('realm', false);
  /* a character beside every Abeerdoom home and stop (the first 120 distinct): both ends of most walks are in sight */
  const seen = new Set<string>(); let n = 0;
  for (const d of FD.people) { if (d.town !== 'abeerdoom') continue; for (const p of [d.home, ...d.blocks.flatMap(b => b[3])]) {
    const q = COL.nearestStand(T.world, p[0] + 3, p[1] + 2, 5); if (!q || n >= 120) continue; const k = Math.round(q.x / 8) + ',' + Math.round(q.y / 8); if (seen.has(k)) continue; seen.add(k);
    const ch = hero(), id = 'W' + n++; w.add({ characterId: id, accountId: 'a' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: q.x, y: q.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any); } }
  assert.ok(n >= 60, 'observers: ' + n);
  const f = w.folk.get('realm')!; assert.equal(FOLK.budget, 1500); assert.equal(FOLK.budgetMs, 1.5);
  let worst = 0, peakQueue = 0, wrong = 0;
  for (const hour of [9.5, 20.5]) {
    clock.t = clockAt(hour);
    for (let i = 0; i < 600; i++) {
      w.step(); const q = f.queueState(); worst = Math.max(worst, q.starve); peakQueue = Math.max(peakQueue, q.n);
      for (const p of f.list) if (p.goal && p.search && p.search.status === 'running' && p.nav !== 'queued') wrong++;   // waiting is not walking
    }
  }
  console.log('FOLK_QUEUE', JSON.stringify({ worstStarveS: +worst.toFixed(2), peakQueue, waitP95: f.stats.waitP95, waitMax: f.stats.waitMax }));
  assert.ok(peakQueue >= 10, 'many waited at once: ' + peakQueue);
  assert.ok(worst <= 2, 'no waiting walker went more than 2 s without nodes: ' + worst.toFixed(2) + ' s');
  assert.equal(wrong, 0);
  assert.ok(f.stats.searches > 0 && f.stats.nodes > 0 && f.stats.waitMax >= f.stats.waitP50, JSON.stringify(f.stats));
  assert.equal(w.stats.errors, 0);
});
