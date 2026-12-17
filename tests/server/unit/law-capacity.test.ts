/* GA2-W1 (gameplay audit II, PR #641): the realm law kept only the offline core's 96 aggression records. With more than ~96 fights
   under way the oldest LIVE records were dropped, so a defender's lawful answer gave its aggressor a right over it and killing the
   defender stopped being a murder (8 of 21 defenders in the 200-mage campaign could not report). Now the realm law holds
   REALM_LAW.maxRecords, and any law over its cap drops expired records before a live one. */
import test from 'node:test';
import assert from 'node:assert/strict';
import LAWC = require('../../../shared/law');
import { newRealmLaw, REALM_LAW } from '../../../server/src/world/law';

/* n fights at once: every a_i strikes innocent d_i (a crime) and then every d_i answers, in self-defence only while a_i's record
   is still held; every killing of d_i by a_i must be a murder */
function fights(L: any, n: number, t0: number) {
  for (let i = 0; i < n; i++) L.aggress('a' + i, 'd' + i, t0 + i * .001, { human: true });
  for (let i = 0; i < n; i++) L.aggress('d' + i, 'a' + i, t0 + 1 + i * .001, { human: true });
}
test('a realm with 1,000 fights under way: every aggressor still has no right over its defender', () => {
  const L = newRealmLaw(); const t = 1000 + 3; fights(L, 1000, 1000);
  let ok = 0; for (let i = 0; i < 1000; i++) if (L.isMurder('a' + i, 'd' + i, t)) ok++;
  assert.equal(ok, 1000, 'killing each defender is a murder');
  for (let i = 0; i < 1000; i++) assert.equal(L.lawfulAttack('d' + i, 'a' + i, t), true, 'each defender may answer');
  assert.ok(REALM_LAW.maxRecords >= 10_000 && REALM_LAW.maxDeaths >= 4096);
});
test('the old cap, measured: the offline-sized core loses live records past 96 fights (why the realm has its own)', () => {
  const L = LAWC.newLaw(null); fights(L, 200, 1000);
  let lost = 0; for (let i = 0; i < 200; i++) if (!L.isMurder('a' + i, 'd' + i, 1003)) lost++;
  assert.ok(lost > 0, 'at 96 records a live aggression is evicted (' + lost + ' of 200)');
});
test('over its cap, a law drops expired records first and keeps the live ones', () => {
  const L = LAWC.newLaw(null, { maxRecords: 10 });
  for (let i = 0; i < 8; i++) L.aggress('old' + i, 'v' + i, 0, { human: true });            // expire at 120
  fights(L, 4, 200);                                                                      // 8 live records, past the cap of 10
  for (let i = 0; i < 4; i++) assert.equal(L.isMurder('a' + i, 'd' + i, 201), true, 'live fight ' + i + ' kept');
  assert.equal(L.records().length, 8, 'the expired went first');
});
test('death keys: a realm remembers thousands of deaths, so a report inside its window is never counted twice', () => {
  const L = newRealmLaw();
  for (let i = 0; i < 3000; i++) L.murder('k' + i, 'v' + i, 10, 'death:' + i);
  const again = L.count('k0', 11, 'death:0'); assert.equal(again.counted, false, 'the first death is still known');
});
