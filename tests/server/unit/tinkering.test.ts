import { test } from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');

// CRAFT-08: the top of Tinkering runs on ordinary iron, with no loot-only input.
test('no tinkering recipe needs loot-only bell shards; components exist', () => {
  const SF = adapter.load().SF;
  const tink = SF.RECIPES.filter((r: any) => r.skill === 'tinkering');
  for (const r of tink) assert.ok(!SF.recipeLines(r).some((l: any) => l.item === 'bellshard'), r.id);
  for (const id of ['tink_gear', 'tink_spring', 'tink_hinges', 'spyglass', 'clockwork']) assert.ok(SF.RECIPE[id], id);
  const top = Math.max(...tink.map((r: any) => r.diff || 0));
  assert.ok(top >= 90, 'a high-difficulty tinker product exists');
});
