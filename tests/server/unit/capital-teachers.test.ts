/* Every skill can be learned from somebody in Abeerdoom online too (2026-12-25), and the teachers added for it keep no shop, so no
   shop purse was added (docs/server/SHOP_PURSES.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadEconomy } from '../../../server/src/world/economy';

const ROOT = path.join(__dirname, '..', '..', '..');
const ECO = loadEconomy(ROOT, loadTerrain(ROOT).hash); const SF = adapter.load().SF;

test('every skill has a teacher at a post in Abeerdoom', () => {
  const taught = new Set(ECO.posts.filter(p => p.town === 'abeerdoom').flatMap(p => ECO.trainers[p.role] || []));
  assert.deepEqual(Object.keys(SF.SKILL).filter(k => !taught.has(k)), []);
});

test('the beggar, the watch tracker and the dock fixer teach and sell nothing', () => {
  for (const [role, skills] of [['beggar', ['begging']], ['tracker', ['tracking', 'detectinghidden']], ['rogue', ['snooping', 'stealth', 'removetrap', 'poisoning']]] as [string, string[]][]) {
    const posts = ECO.posts.filter(p => p.role === role); assert.equal(posts.length, 1, role);
    assert.equal(posts[0].kind, 'trainer'); assert.equal(posts[0].town, 'abeerdoom'); assert.ok(!ECO.shops[role], role + ' keeps no shop');
    for (const k of skills) assert.ok(ECO.trainers[role].includes(k), role + ' teaches ' + k);
  }
});
