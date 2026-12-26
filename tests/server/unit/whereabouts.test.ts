/* Places in words for the owner's live page (server/src/ops/whereabouts.ts), on the world the server really runs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import fs = require('node:fs');
import { findRepoRoot } from '../../../server/src/config';
import { placeName, type PlaceData } from '../../../server/src/ops/whereabouts';

const read = (f: string) => JSON.parse(fs.readFileSync(path.join(findRepoRoot(), 'server/data', f), 'utf8')), res = read('resources.json');
const G: PlaceData = { watch: res.watch, pockets: res.pockets, posts: read('economy.json').posts, shrines: read('world.json').shrines, storeys: read('townsfolk.json').storeys };

test('towns, keepers, dungeons, upper floors and the wild', () => {
  assert.equal(placeName(G, 1406, 398), 'Mynoc, by Ansel, armourer');
  assert.match(placeName(G, 414, 1050), /^Abeerdoom/); assert.match(placeName(G, 92, 300), /^The Quay/); assert.match(placeName(G, 829, 870), /^Brackenwold/);
  assert.match(placeName(G, 2110, 20), /^Abeerdoom.*, upstairs$/);
  assert.equal(placeName(G, 50, 1450), 'Hollowdeep, level 1'); assert.equal(placeName(G, 20, 520), 'The Sunken Bell, level 3'); assert.equal(placeName(G, 2440, 1140), 'Wyrmhold, level 4');
  const bare = { ...G, posts: [] }; assert.equal(placeName(bare, 1390, 193), '200 m north of Mynoc'); assert.equal(placeName(bare, 1490, 493), '140 m south-east of Mynoc'); assert.equal(placeName(bare, 1190, 393), '200 m west of Mynoc');
  for (const p of res.pockets) assert.notEqual(placeName(G, p[0] + 1, p[1] + 1), 'A dungeon', p[3]);
});
