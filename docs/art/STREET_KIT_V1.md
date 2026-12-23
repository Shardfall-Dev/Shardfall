# Street kit (street-v1): town streets and markets

The layout is `src/streetlife.js` (`streetLife`, near the end of the world's building, after `homeFurnish`), the pictures are the kit `street-v1` (40 pieces: market goods, carts, nets, fish racks, washing lines, lamps, flower boxes, gardens, banners).

- **Pictures only.** Nothing placed here has a collider and no tile changes, so paths, saves, the server's map and houses stay as they were. Pieces go only on the towns' own ground (no house plot can lie there), off doorways, named walks, shrines, gates, stations and seats; on paving only where it is a square, never in a narrow street.
- **Each town differs.** `STREET_PITCH` is the hand-laid market per town, `STREET_TOWN` its flower boxes, banners and back yards; `STREET_STALL` says what stands beside each of today's stalls. Abeerdoom: banners, cloth, rugs of fine wares. Mynoc: ore, coal, tools, anvil, wagon. Vespar and the docks: fish, nets, ropes. Brackenwold: hides, targets, wood. Moonglen: herbs, rugs, gardens.
- **Lamps** (`STREET.lamps`, x and y of the lantern): Abeerdoom East Market (570.4, 1063.6) and (586.4, 1063.6); Vespar (1875.4, 789) and (1866.4, 783); Moonglen (2344.4, 811), (2352.4, 811), (2344.4, 816), (2352.4, 816). Each has a `LIGHTS` entry of radius 4.5.
- **Switch:** `?streets=old`. **Test:** `tests/world-smoke/streets.py` compares the two worlds.

## Pictures

```
python tools/envkit/street_blender.py --out work/envkit/street-v1/raw --samples 48
python3 tools/envkit/kit_pack.py --kit street-v1 --raw work/envkit/street-v1/raw
```

About 4 minutes on four cores (a Python with `bpy`). A piece's id ending in `_x` or `_y` lies along that axis.

## Sources and licences

Fantasy Props MegaKit and Medieval Village MegaKit (standard, free) by Quaternius, https://quaternius.com, both CC0 1.0, downloaded from opengameart.org. Fantasy Props models are in `assets/art/envkit/home-v1/models` (shared with the home kit); the wagon and fence are in `assets/art/envkit/street-v1/models` with textures at 512 px. Food, cloth, nets, flowers, posts and lamps are built in the script. No Ludo credits.
