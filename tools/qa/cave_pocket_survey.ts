/* Read-only check of the candidate positions described in docs/design/DUNGEONS.md. */
import path = require('node:path');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadResources } from '../../server/src/world/gather';
import type { Pocket } from '../../server/src/world/travel';

type Rect = { x: number; y: number; width: number; height: number };
const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width
  && a.y < b.y + b.height && b.y < a.y + a.height;

// These are audit inputs from the dungeon notes and src/storeys.js, without any runtime reservation.
const candidates = [[610, 1420], [2520, 1125], [2330, 1030], [2425, 1030], [2520, 1030]];
const storeys = { x: 2100, y: 12, width: 500, height: 108 };

export function inspectPocketSite(world: COL.World, box: Rect, pockets: Pocket[], reserves: Rect[]) {
  const { x, y, width, height } = box;
  if (![x, y, width, height].every(Number.isSafeInteger) || width < 1 || height < 1
    || x < 0 || y < 0 || x + width > world.W || y + height > world.H) throw new RangeError('Pocket survey bounds');
  let nonWater = 0, standable = 0;
  for (let ty = y; ty < y + height; ty++) {
    for (let tx = x; tx < x + width; tx++) {
      if (COL.tileAt(world, tx, ty) !== COL.WATER) nonWater++;
      if (COL.canStand(world, tx + .5, ty + .5)) standable++;
    }
  }
  const adjoiningPockets = pockets.filter(([x, y, size]) => overlap(box, { x, y, width: size, height: size })).map(p => p[3]);
  const stairs = world.stairs.filter(([x, y, toX, toY]) => inside(box, x, y) || inside(box, toX, toY));
  const reserved = reserves.some(reserve => overlap(box, reserve));
  const clear = nonWater === 0 && standable === 0 && adjoiningPockets.length === 0 && stairs.length === 0 && !reserved;
  return { box, nonWater, standable, adjoiningPockets, stairs, reserved, clear };
}

export function surveyCavePockets(root: string) {
  const terrain = loadTerrain(root);
  const resources = loadResources(root, terrain.hash);
  const sites = candidates.map(([x, y]) => ({
    interior: { x, y, width: 90, height: 90 },
    screen: inspectPocketSite(terrain.world, { x: x - 4, y: y - 4, width: 98, height: 98 }, resources.pockets, [storeys])
  }));
  const sharedMargins: [number, number][] = [];
  for (let a = 0; a < sites.length; a++) {
    for (let b = a + 1; b < sites.length; b++) {
      if (overlap(sites[a].screen.box, sites[b].screen.box)) sharedMargins.push([a, b]);
    }
  }
  return { build: terrain.build, world: terrain.hash, authored: resources.pockets, sites, sharedMargins };
}

if (require.main === module) {
  process.stdout.write(JSON.stringify(surveyCavePockets(path.join(__dirname, '../..')), null, 2) + '\n');
}
