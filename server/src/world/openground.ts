/* Open ground (tick cost at 200 players, 2026-12-23). COL.canStand is the server's most called function: every creature, walker and
   path search step asks it, mostly about open grass. primeGround marks the open ground once at start-up, one byte a tile: 1 where
   neither the tile nor any of the eight around it blocks or has a soft edge, and no wall or door is bucketed on it. A body on such a
   tile (COL.BODY is under half a tile) meets nothing, so canStand is true from that one byte, once no house wall, field or changed
   tile (setTile's, and those around them) is there; anything else is answered by the shared function as before. The same answers
   either way (tests/server/unit/tick-shapes.test.ts).
   It lives here and not in shared/collision.js because the game has no use for it: the shared rules, their hash and the game's build
   stay as they are. canStand and setTile are replaced on the shared module, so its own moveBy and nearestStand use it too; a world
   that was never primed goes straight to the shared function. */
import COL = require('../../../shared/collision');

interface Primed extends COL.World { open?: Uint8Array; near?: Set<number> }   // near: the tiles in reach of one setTile changed (never taken out: only a longer way round)
const M = COL as { canStand: typeof COL.canStand; setTile: typeof COL.setTile }, plainStand = COL.canStand, plainTile = COL.setTile;
export { plainStand };

M.canStand = function (w0, x, y) {
  const w = w0 as Primed, open = w.open;
  if (open !== undefined && w.deck === undefined) {
    const fx = Math.floor(x), k = Math.floor(y) * w.W + fx;
    if (fx >= 0 && fx < w.W && open[k] === 1 && !(w.hcol !== undefined && w.hcol.size > 0 && w.hcol.has(k)) && !(w.fld !== undefined && w.fld.size > 0 && w.fld.has(k)) && !(w.near !== undefined && w.near.has(k))) return true;
  }
  return plainStand(w0, x, y);
};
M.setTile = function (w0, x, y, t) {
  const w = w0 as Primed;
  if (w.open !== undefined) { const n = w.near || (w.near = new Set()); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n.add((y + dy) * w.W + x + dx); }
  return plainTile(w0, x, y, t);
};

/* the ground, before the realm views are made (COL.view: they share the marks) */
export function primeGround(w: COL.World) {
  const { W, H, tiles } = w, open = new Uint8Array(W * H), ok = new Uint8Array(256);
  for (let i = 0; i < 64; i++) ok[i] = !w.blk[i] && !w.soft[i] ? 1 : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x;
    open[k] = ok[tiles[k]] & ok[tiles[k - 1]] & ok[tiles[k + 1]] & ok[tiles[k - W]] & ok[tiles[k - W - 1]] & ok[tiles[k - W + 1]] & ok[tiles[k + W]] & ok[tiles[k + W - 1]] & ok[tiles[k + W + 1]];
  }
  for (const m of [w.ecol, w.doorK]) for (const k of m.keys()) if (k >= 0 && k < open.length) open[k] = 0;
  (w as Primed).open = open;
}
