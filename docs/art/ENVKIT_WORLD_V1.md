# World terrain kit v1 (world-v1)

New ground, transitions, cliffs and trees for the whole map outside the towns (v0.57). It reuses the Mynoc kit's pipeline
(`tools/envkit`, `docs/art/ENVKIT_MINING_V1.md`): same camera, light, scale and pixel treatment. Kit regions (the Mynoc town)
keep their own ground and trees and win over this kit.

## Export

```sh
python3 tools/envkit/world_ground.py --out work/envkit/world-v1/raw                                 # ground tiles + blend masks
work/bpyenv/bin/python tools/envkit/world_blender.py --out work/envkit/world-v1/raw --samples 32      # trees, stumps, cliffs
python3 tools/envkit/kit_pack.py --kit world-v1 --raw work/envkit/world-v1/raw                       # atlas + src/envkit-art-world.js
./build.sh <version>
```

About two minutes on 4 CPU cores (bpy 5.3 in a venv, see the mining kit). `kit_pack.py` writes one embed per kit:
`src/envkit-art.js` for mining-v1, `src/envkit-art-world.js` for world-v1.

## Ground materials

| material | tile types | Ludo source |
|---|---|---|
| meadow | G, TR/RK base, GV, BS, BC | `ludo/tile_meadow.webp` |
| forest | meadow tiles with 6+ trees in the 5×5 around them | `tile_forest.webp` |
| marsh | MR, RB, HB, and meadow with 5+ marsh tiles around | `tile_marsh.webp` |
| dirt | DI, BL, CH, FP, CP | `tile_dirt.webp` |
| road | RD, AK, LP, SBR | `tile_road.webp` |
| sand | SA, SB, SC | `tile_sand.webp` |
| shallow / deep | SH / WA, BR | `tile_shallow.webp` (deep = the same, darkened: Ludo's deep-water tiles kept coming back with holes) |
| rock | CL (under the cliff pieces) | `tile_rock.webp` |
| cave | CF | `tile_cave.webp` |

Each Ludo diamond (1472×736, createTile `diamond`) is spread over 4×4 game tiles: `ground_w<m>_q<i><j>` picked by `(x & 3, y & 3)`.
Without a Ludo file `world_ground.py` makes a procedural stand-in with the same mean colour.

## Transitions

Materials have a priority (deep < shallow < road < sand < dirt < marsh < meadow < forest < rock < cave). A tile next to a
higher material draws that material through shared alpha masks: `wm_fill_<side>_<v>` (N, E, S, W, two variants), outer corners
`wm_fill_<NE|SE|SW|NW>_1` and inner corners `..i_1` (both sides around the corner are the neighbour, so staircases read as
diagonals), with a lip band (`wm_lip_*`) tinted dark on land and as foam on water. `src/envkit-world.js` composes one canvas
per (material, 4×4 position, neighbour set) and caches it (cap 1000).

## Trees and cliffs

Trees (`tree_w*`, `stump_w`) are built in `world_blender.py`, scaled to about 2.5× a person's height, then painted over with
Ludo editImage (inputs in `ludo/inputs/`, crop boxes in `boxes.json`); `kit_pack.py` puts the painting back into the render's
box and keeps the render's soft shadow. Pools per zone are `WT_POOL` in `src/envkit-world.js`; a tile's species is chosen once
by hash. The Northern Ridge, the mine and Moonglen reuse the Mynoc kit's `tree_ridge_larch` and `tree_rowan`.

Cliffs (`cliff_w_<mask>_<v>`) are one tile of displaced rock per neighbour mask (1 N, 2 E, 4 S, 8 W set where the neighbour is
cliff too), so shared faces are left out; textured with `ludo/tex_cliff.webp`.

## Ludo spend

20.5 credits on 2026-11-28 (approved: up to 25). Every job is in `assets/art/envkit/world-v1/ludo/LEDGER.json`.

## Not done yet

Animated water, cliff height variety and cliff-to-ground ramps, more tree variants per species, beech and alder paint-overs
that kept some of the low-poly facets, ground clutter (flowers, pebbles, fallen logs).
