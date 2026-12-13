/* A town cemetery's first loot online mirrors the game's (src/cemeteries.js CEM_LOOT) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import path = require('node:path');
import adapter = require('../../../shared/game-rules-adapter');
import { CEM_LOOT, cemeteryLoot } from '../../../server/src/world/cemetery';

const SF = adapter.load().SF;
test('the server table is the game table', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'cemeteries.js'), 'utf8');
  const m = /const CEM_LOOT = (\{[\s\S]*?\});/.exec(src); assert.ok(m);
  assert.deepEqual(JSON.parse(JSON.stringify(eval('(' + m![1] + ')'))), JSON.parse(JSON.stringify(CEM_LOOT)));
});
test('every item exists; a lich always leaves one enchanted weapon; other types add only their chances', () => {
  for (const L of Object.values(CEM_LOOT)) for (const [id] of L) assert.ok(SF.ITEMS[id], id);
  let n = 0; const rng = () => (n++ % 7) / 7;
  const lich = cemeteryLoot(SF, 'lich', rng);
  assert.ok(lich.some(i => (i.id === 'broadsword' || i.id === 'mace')));
  assert.deepEqual(cemeteryLoot(SF, 'wolf', () => 0), []);
  assert.ok(cemeteryLoot(SF, 'zombie', () => 0).length >= 3);
  assert.deepEqual(cemeteryLoot(SF, 'zombie', () => .999), []);
});
