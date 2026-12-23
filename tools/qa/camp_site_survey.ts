/* Read-only static screen for a prospective camp footprint. See docs/server/CAMP_SITE_SURVEY.md. */
import path = require('node:path');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation } from '../../server/src/world/creatures';
import { housingReasonAt, loadHousingMask, type HousingMask } from '../../server/src/world/housing';

type Footprint = { x: number; y: number; width: number; height: number };

export function campSiteFault(world: COL.World, mask: HousingMask, site: Footprint): string | null {
  const { x, y, width, height } = site;
  if (world.W !== mask.W || world.H !== mask.H) throw new Error('Terrain and mask dimensions differ');
  if (![x, y, width, height].every(Number.isSafeInteger) || width < 1 || height < 1) return 'invalid';
  if (x < 0 || y < 0 || x + width > mask.W || y + height > mask.H) return 'bounds';
  for (let ty = y; ty < y + height; ty++) {
    for (let tx = x; tx < x + width; tx++) {
      const reason = housingReasonAt(mask, tx, ty);
      if (reason !== 'ok') return reason;
      if (!COL.canStand(world, tx + .5, ty + .5)) return 'collision';
    }
  }
  return null;
}

export function surveyCampSites(repoRoot: string) {
  const terrain = loadTerrain(repoRoot);
  const population = loadPopulation(repoRoot, terrain);
  const mask = loadHousingMask(repoRoot, terrain.hash);
  // Fixed sample geometry for comparison between builds. These values do not set camp size or density.
  const width = 5, height = 5, radius = 16;
  const camps = population.camps.map(camp => {
    const counts: Record<string, number> = {};
    let nearest: Footprint | null = null, nearestDistance = Infinity;
    const cx = Math.floor(camp.x), cy = Math.floor(camp.y);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const site = { x: cx + dx - Math.floor(width / 2), y: cy + dy - Math.floor(height / 2), width, height };
        const key = campSiteFault(terrain.world, mask, site) ?? 'clear';
        counts[key] = (counts[key] ?? 0) + 1;
        const distance = dx * dx + dy * dy;
        if (key === 'clear' && distance < nearestDistance) {
          nearest = site;
          nearestDistance = distance;
        }
      }
    }
    return { id: camp.id, name: camp.name, counts, nearest };
  });
  return { build: terrain.build, world: terrain.hash, width, height, radius, camps };
}

if (require.main === module) {
  const root = path.join(__dirname, '../..');
  process.stdout.write(JSON.stringify(surveyCampSites(root), null, 2) + '\n');
}
