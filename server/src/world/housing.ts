/* Player housing on the server (docs/design/HOUSING.md). MP-08h-01: only the world's housing mask, where a house may stand by the
   fixed rules (section 4.1): server/data/housing.bin.gz, one reason byte per tile (shared/housing.js H.R; 0: open), exported by
   tools/export-world.py from the game's own world (src/online.js onHousingSource) with its hash in resources.json `housing`.
   The server checks a placement with H.canPlace against this mask, the realm's houses and whoever stands there (MP-08h-02). */
import fs = require('node:fs');
import path = require('node:path');
import zlib = require('node:zlib');
import crypto = require('node:crypto');
import H = require('../../../shared/housing');

export interface HousingMask { W: number; H: number; mask: Uint8Array; count: Record<string, number>; spots: number }

export function loadHousingMask(repoRoot: string, worldHash?: string): HousingMask {
  const dir = path.join(repoRoot, 'server', 'data');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'resources.json'), 'utf8'));
  if (worldHash && m.world !== worldHash) throw new Error(`resources.json was exported for world ${m.world}, the terrain is ${worldHash} — run python3 tools/export-world.py`);
  const h = m.housing; if (!h) throw new Error('resources.json has no housing mask — run python3 tools/export-world.py');
  const mask = new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'housing.bin.gz'))));
  if (crypto.createHash('sha256').update(mask).digest('hex') !== h.sha256 || mask.length !== h.W * h.H) throw new Error('server/data/housing.bin.gz does not match resources.json housing — run python3 tools/export-world.py');
  return { W: h.W, H: h.H, mask, count: h.count || {}, spots: h.spots || 0 };
}

/* why a house may not stand with this tile in its footprint or margin by the fixed rules ('ok' when it may) */
export function housingReasonAt(M: HousingMask, x: number, y: number): string {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 || x >= M.W || y >= M.H) return 'edge';
  return H.reasonName(M.mask[y * M.W + x]);
}
