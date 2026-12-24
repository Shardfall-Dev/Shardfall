/* ================= DUNGEON STONE (kit dungeon-v1, docs/art/DUNGEON_TEXTURES_V1.md) =================
   Each dungeon's own floor, walls and stairs, and Hollowdeep's water. Drawing only: tiles, blocking, sight and saves are untouched.
   Art: src/envkit-art-dungeon.js (tools/envkit/dungeon_kit.py). A missing sprite falls back to the older tile. */
const DUN_KEY = { bell: 'bell', liarskeep: 'keep', hollowdeep: 'hollow', giltmaw: 'gilt', sorrowstone: 'sorrow', wyrmhold: 'wyrm' };
const DUN_FLOOR = new Set([T.CF, T.RK, T.LP, T.FG, T.AN, T.CH, T.SU, T.WL]);   // what stands on floor stone (stairs up and walls are drawn standing, dunStone)
const dunKeyAt = (x, y) => { const L = levelOf(x, y); return L ? DUN_KEY[L.dg] : null; };
const dunQ = (x, y) => '' + (x & 3) + (y & 3);
/* stairs: 'y' when only the tile behind them on the y side is rock (a flight climbs toward rock and goes down away from it), else 'x' */
const dunStairAxis = (x, y) => tAt(x, y - 1) === T.WL && tAt(x - 1, y) !== T.WL ? 'y' : 'x';
function dunGroundId(t, x, y) {
  const k = dunKeyAt(x, y); if (!k) return null;
  const id = t === T.SH ? 'dun_water_' + dunQ(x, y) : t === T.SD || DUN_FLOOR.has(t) ? 'dun_' + k + '_f' + dunQ(x, y) : null;
  return id && ENV_SPR[id] ? id : null;
}
const DUN_SIDES = [['N', 0, -1], ['W', -1, 0], ['E', 1, 0], ['S', 0, 1]];
/* over the floor: the shadow at the foot of a wall, a flight of stairs going down, the water's edge */
function dunGroundOver(g, t, x, y) {
  if (t === T.WL || !ENV_SPR.dun_shade_x) return;
  if (t === T.SH) { for (const [s, dx, dy] of DUN_SIDES) if (tAt(x + dx, y + dy) !== T.SH) envDraw(g, 'dun_bank_' + s + ((s === 'N' || s === 'S' ? x : y) & 1), x, y); }
  if (t === T.SD) { const k = dunKeyAt(x, y); if (k) envDraw(g, 'dun_' + k + '_dn_' + dunStairAxis(x, y), x, y); }
  if (tAt(x - 1, y) === T.WL) envDraw(g, 'dun_shade_x', x, y);
  if (tAt(x, y - 1) === T.WL) envDraw(g, 'dun_shade_y', x, y);
}
/* a wall block shows only its open sides, so a run of blocks reads as one wall; a wall between you and the camera is see-through as before */
function dunStone(g, t, x, y) {
  if (t !== T.WL && t !== T.SU) return false; const k = dunKeyAt(x, y); if (!k) return false;
  const id = t === T.SU ? 'dun_' + k + '_up_' + dunStairAxis(x, y)
    : 'dun_' + k + '_w' + (x & 1) + (y & 1) + '_' + ((tAt(x + 1, y) !== T.WL || VOID[y * W + x + 1] ? 1 : 0) | (tAt(x, y + 1) !== T.WL || VOID[(y + 1) * W + x] ? 2 : 0));
  if (!ENV_SPR[id]) return false;
  if (t === T.WL && inFront(x, y)) g.globalAlpha = .4; envDraw(g, id, x, y); g.globalAlpha = 1; return true;
}
