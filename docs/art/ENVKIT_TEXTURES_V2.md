# Ground, floor, wall and roof textures v2

Owner's pick, 2026-12-23 ("Use your mix"). Six textures replace the Ludo ones behind the overworld ground, stone floors, granite walls and
slate roofs. Nothing else changes: same sprite ids, sizes, pivots and colliders. No Ludo credits.

| texture | used for | source | licence |
|---|---|---|---|
| `tile_meadow` | grass (`ground_wmeadow_*`) | Poly Haven `leafy_grass` | CC0 1.0 |
| `tile_dirt` | dirt roads (`ground_wdirt_*`) | Poly Haven `brown_mud_rocks_01` | CC0 1.0 |
| `tile_road` | cobbles, plazas (`ground_wroad_*`) | Poly Haven `cobblestone_01` | CC0 1.0 |
| `tile_flag` | stone floors (`ground_wflag_*`) | own graph `inputs/flagstone.ptex`, exported with Material Maker 1.8 (MIT) | ours |
| `tex_granite` | granite walls, chimneys; Abeerdoom's town stone (`abgrey`) | ambientCG `Bricks109A` | CC0 1.0 |
| `tex_slate` | slate roofs | Poly Haven `grey_roof_tiles_02` | CC0 1.0 |

CC0 allows commercial use and redistribution and asks for no credit (read on polyhaven.com/license and docs.ambientcg.com/license, 2026-12-23).
Poly Haven does not allow bulk scraping: fetch only the files in the table.

`src/envkit.js` `kitFloorId` turns the repeated `floor_flagstone` tile into a 4×4-tile pattern, so slabs run on from tile to tile. `B.floor`
stays `floor_flagstone` (footstep sounds read it), and the old tile is the fallback.

Not touched: teal Saltmarsh roofs, saltstone, timber, limewash, the castle and the Royal Mausoleum, dungeons (`DUNGEON_TEXTURES_V1.md`), the other ground materials.

## Rebuild

```
python3 tools/envkit/textures_v2.py --src work/textures-v2 --fetch          # sources -> assets/art/envkit/textures-v2/
python3 tools/envkit/world_ground.py --out work/envkit/world-v2/raw --only meadow,dirt,road,flag
python3 tools/envkit/kit_pack.py --kit world-v1 --raw work/envkit/world-v2/raw --merge
work/bpyenv/bin/python tools/envkit/kit_blender.py --kit mining-v1 --out work/envkit/mining-v2/raw --samples 32 --only <granite, roof_slate and chimney_cottage ids>
python3 tools/envkit/kit_pack.py --kit mining-v1 --raw work/envkit/mining-v2/raw --merge
python3 tools/abeerdoom/buildings_v1.py
```

`--merge` keeps every other shipped sprite pixel for pixel. Blender is `pip install bpy==5.3.0`; the 30 pieces take about 30 s on 4 cores.
To change the flagstone, open `inputs/flagstone.ptex` in Material Maker and export albedo and height at 512 px over the two PNGs.
The comparison with today's look and the other candidates is in the project files under `textures/`.
