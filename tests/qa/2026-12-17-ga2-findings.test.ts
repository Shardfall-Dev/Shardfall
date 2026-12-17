/* Gameplay audit II, item 6: defects the 200-actor campaigns found, each as a small failing probe (red on purpose until fixed;
   tests/qa is not part of CI). Run: node --import tsx --test tests/qa/2026-12-17-ga2-findings.test.ts

   GA2-W1 (magic PvP campaign): the realm's PvP law keeps at most LAW.DEFAULTS.maxRecords = 96 aggression records for the whole
   realm (shared/law.js newLaw; server/src/world/law.ts newRealmLaw takes the default). Every fight writes two (the attack and the
   answer), so with more than ~48 fights inside the 120 s aggression window the oldest records are dropped before they expire. A
   defender's answer is then recorded without `selfDefence` (its aggressor's record is gone), which gives the aggressor a right
   over the defender: the defender's death is no longer a murder and cannot be reported. In the campaign 8 of 21 defenders killed
   by their aggressors could not report. The probe: 100 duels start (100 aggressions inside the 120 s window, as 200 players
   fighting at once make), the first defender answers, then its aggressor kills it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import { SF, world, join, character, setSkill, give, openSpots, steps } from './2026-12-17-ga2-lib';

function mage(name: string) {
  const ch = character(name, [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], { str: 25, dex: 15, int: 40 });
  setSkill(ch, 'magery', 100); setSkill(ch, 'evaluatingintelligence', 100); ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  for (const r of ['nightshade', 'spider_silk']) give(ch, r, 20);
  return ch;
}

test('GA2-W1: a murder stays reportable when 100 fights are under way in the realm', () => {
  const { w } = world({ spawners: false }); const pop = w.population('realm', false) as any;
  const spots = openSpots(w, 100, { r: 2, step: 24, pred: (x, y) => pop.los(x - 1.5, y, x + 1.5, y) }); assert.equal(spots.length, 100);
  const pairs = spots.map((s, i) => ({ a: join(w, 'A' + i, s.x - 1.5, s.y, mage('A' + i), { greenhand: GH.veteran() }), b: join(w, 'B' + i, s.x + 1.5, s.y, mage('B' + i), { greenhand: GH.veteran() }) }));
  w.step();
  /* Inflict Harm, held (test setup: the hold is set directly, as tests/server/unit/pvp-spells.test.ts does) and released */
  const strike = (x: any, y: any) => { x.mg.held = { id: 'magery.12', scroll: false, until: w.now + 30 }; x.mg.readyAt = 0; assert.equal(w.cast(x.characterId, { op: 'release', nid: y.nid }), null); };
  for (const { a, b } of pairs) strike(a, b);     // 100 aggressions
  strike(pairs[0].b, pairs[0].a);                 // the first defender answers in self-defence (its aggressor's record is already gone)
  steps(w, 2);
  const L = w.lawOf('realm'), { a, b } = pairs[0];
  assert.equal(L.notoriety(b.characterId, w.now), 'innocent', 'the defender is still innocent');
  assert.ok(L.isMurder(a.characterId, b.characterId, w.now), 'killing the defender would be a murder (fails: the aggressor gained a right over it)');
  for (let i = 0; i < 40 && !b.ghost; i++) { b.hp = Math.min(b.hp, 4); strike(a, b); w.step(); }
  assert.ok(b.ghost, 'the defender dies');
  assert.equal(w.report(b.characterId, a.characterId), null, 'the ghost reports its murderer');
});
