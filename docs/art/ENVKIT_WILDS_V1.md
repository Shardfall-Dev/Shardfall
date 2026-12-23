# The wilds v1: ground, plants and shores

Made 2026-12-23 after the owner asked to keep on with new graphics. Drawing only: no tile, collider, path, spawn, rule or save changes.
No Ludo credits.

## What changes

- **Ground textures** (`tools/envkit/textures_v2.py`, 4 m squares, cut by `world_ground.py`): forest floor, marsh mud, sand, rock scree, mine floor,
  farm furrows and a new dry grass. Grass, dirt roads and cobbles are the ones from textures v2.
- **Which ground where** (`wgCompute`, `src/envkit-world.js`): open grass tiles are drawn as forest floor near trees, mud in the fens and marshes,
  scree by rocks and cliffs, and dry grass in patches of open country. The window is pushed about by noise so patches are ragged.
  The tile underneath is still grass.
- **Ground cover** (kit `wild-v1`, `tools/envkit/wild_decor.py`, `worldDecor`): grass tufts, weeds, flowers in drifts, ferns, nettles, sticks,
  stones, shells, puddles and flax plants. Fixed per tile by a hash. Drawn into the ground cache, under everything that moves or lies there,
  so nothing is ever hidden behind it. Towns get half as much. `?wilds=old` turns the cover off.
- **Water's edge:** grass, forest, marsh and fields meet water in a dark earth bank with stones and reeds; the moving surf (`WATER_V1.md`) plays over it.
- **Flax** is drawn as plants in furrows instead of yellow marks. A picked row looks the same as a full one, as before.
- **Snow** (the Hearthwake event) is unchanged and lies over the cover.

## Sources

All from [Poly Haven](https://polyhaven.com/license), CC0 1.0 (commercial use and redistribution allowed, no credit needed). Fetch only these.

- Textures: `forest_leaves_02`, `brown_mud_leaves_01`, `coast_sand_01`, `rock_ground`, `farm_soil`, `leafy_grass`.
- Models: `grass_medium_02`, `celandine_01`, `flower_ursinia`, `flower_empodium`, `dandelion_01`, `fern_02`, `nettle_plant`,
  `namaqualand_stones_01`, `lambis_shell`, `dry_branches_medium_01`.
- Flax and puddles are built from code (ours).

## Rebuild

```
python3 tools/envkit/textures_v2.py --src work/textures-v2 --fetch
python3 tools/envkit/world_ground.py --out work/envkit/world-v2/raw --only forest,marsh,sand,rock,cave,field,heath
python3 tools/envkit/kit_pack.py --kit world-v1 --raw work/envkit/world-v2/raw --merge
work/bpyenv/bin/python tools/envkit/wild_decor.py --models work/wild-v1/models --out work/envkit/wild-v1/raw --fetch
python3 tools/envkit/kit_pack.py --kit wild-v1 --raw work/envkit/wild-v1/raw
```

Blender is `pip install bpy==5.3.0`. The whole cover kit renders in about 10 s.

## Cost (cloud Chromium, 844x390 at 2x, 4x slowdown, no graphics card, still shore)

- A walking frame: median about the same or lower (fen 12 to 20 ms before, 12 to 17 after; meadow 16 to 21 before, 10 to 13 after; woods 27 to 33, 27 to 32).
- Redrawing the whole ground (arriving somewhere, or a tile changing): about 65 to 90 ms before, 90 to 165 ms after.
- Download: about 0.13 MB more (0.1 MB compressed). Not measured on a real phone.
