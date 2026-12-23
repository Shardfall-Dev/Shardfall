# Environment kits (tools/envkit)

Reproducible environment art for the isometric world: buildings, props, trees and ground, made from code in Blender
and packed into the game's existing environment-kit tables (`ENV_ATLAS`, `ENV_SPR`, `ENV_COL`).

| File | What it does |
|---|---|
| `kit_blender.py` | builds every 3D piece (walls, corners, gables, slate roofs, chimneys, posts, forge hearth, anvil, tub, rack, trees…) with `bpy` and renders it with the game camera |
| `kit_ground.py` | ground tiles (periodic textures, so they tile without seams) and road verges (edge, rounding and corner-fill overlays) |
| `kit_pack.py` | 2x renders → pixel-art sprites (alpha-weighted reduction, adaptive palette, grading, outline and one-level shadow for props) → atlas, manifest, contact sheet and `src/envkit-art.js` |

## Export command (mining-v1)

```sh
python3 -m venv work/bpyenv && work/bpyenv/bin/pip install bpy==5.3.0 numpy   # once; or use Blender 5.x: blender -b -P tools/envkit/kit_blender.py -- …
python3 tools/envkit/kit_ground.py --kit mining-v1 --out work/envkit/mining-v1/raw
work/bpyenv/bin/python tools/envkit/kit_blender.py --kit mining-v1 --out work/envkit/mining-v1/raw --samples 32
python3 tools/envkit/kit_pack.py --kit mining-v1 --raw work/envkit/mining-v1/raw
./build.sh <version>
```

About 20 s on 4 CPU cores. `--only id,id` re-renders single pieces. Outputs:

- `assets/art/envkit/mining-v1/atlas_mining.png` — the atlas (the build embeds it through `src/envkit-art.js`)
- `assets/art/envkit/mining-v1/manifest.json` — every sprite `[atlas, sx, sy, w, h, pivotX, pivotY]`, colliders, kinds
- `assets/art/envkit/mining-v1/contact_sheet.png` — review sheet
- `src/envkit-art.js` — generated; never edit by hand

`work/` (raw renders, optional `.blend` files from `--save-blend`) is git-ignored and never shipped.

## Bell kit (bell-v1)

Same commands with `--kit bell-v1` (about 15 s); the Sunken Bell's nets, kelp, barnacle columns, anchor and bell, pieces and use: `docs/art/ENVKIT_BELL_V1.md`. The embed is `src/envkit-art-bell.js`.

## Hollowdeep kit (hollowdeep-v1)

Same commands with `--kit hollowdeep-v1` (about 20 s); pieces, ore recolour masks and use: `docs/art/ENVKIT_HOLLOWDEEP_V1.md`.
The embed is `src/envkit-art-hollowdeep.js`; masks go to `assets/art/envkit/hollowdeep-v1/masks/`.

## Cemetery kit (cemetery-v1, v0.92)

Same commands with `--kit cemetery-v1` (about 15 s); pieces and use: `docs/art/ENVKIT_CEMETERY_V1.md`. The embed is `src/envkit-art-cemetery.js`.

## Crypt kit (crypt-v1)

Same commands with `--kit crypt-v1` (about 20 s); Sorrowstone's props, pieces and use: `docs/art/ENVKIT_CRYPT_V1.md`. The embed is `src/envkit-art-crypt.js`.

## Tithe kit (tithe-v1)

Same commands with `--kit tithe-v1` (about 30 s); Wyrmhold's props, their reduced-gore twins and use: `docs/art/ENVKIT_TITHE_V1.md`. The embed is `src/envkit-art-tithe.js`.

## Inn kit (inn-v1)

Same commands with `--kit inn-v1` (a few seconds); the hanging chandeliers and lantern of the inns, pieces and use: `docs/art/ENVKIT_INN_V1.md`.
The embed is `src/envkit-art-inn.js`. Pieces of kind `hang` are outlined like props but cast no ground shadow (they hang from the ceiling;
the anchor is the floor point under them).

## Storey kit (storey-v1)

Same commands with `--kit storey-v1` (a few seconds): the Blender stair and the floor joist band of the two-storey buildings, pieces and use: `docs/art/ENVKIT_STOREY_V1.md`. The embed is `src/envkit-art-storey.js`.

## Furniture kit (furniture-v1)

`--kit furniture-v1` (about 1 min at 32 samples): 13 wooden housing-goods paintings in all seven woods, ids `fw_<painting>_<wood>` (CRAFT-07, `docs/design/FURNITURE.md`).
The embed is `src/envkit-art-furniture.js`; `SF.FURN.woodArt` picks the painting for a piece's wood.

## Tree kit (trees-v1)

18 trees with shapes from ez-tree (MIT, `eztree/`), rendered by `trees_blender.py`; commands at the top of that file, pieces and use: `docs/art/ENVKIT_TREES_V1.md`.
The embed is `src/envkit-art-trees.js`.

## Camera and scale contract

Yaw 45°, elevation 30°, orthographic. One tile = 1 m. Screen X = (x − y)·32, screen Y = (x + y)·16 − z·39.19, so 1 m across
the view is 45.25 px. Game axes map to Blender as (x, y, z) → (x, −y, z). The sun comes from the screen's left and a little
in front (lit +y faces, shaded +x faces), matching the Saltmarsh kit. Pieces render at 2x and are reduced.

Building modules follow the Saltmarsh contract so `kitBuilding` takes them by material name: walls run along a grid edge
(x walls from (0,0) to (1,0), z walls from (0,0) to (0,1)), 2.35 m high and 0.15 m thick; door openings span 0.16–0.84
(the Saltmarsh door leaves fit); roofs come in far/near pairs over two tiles with the ridge at 3.25 m; gables sit on the
end walls. Props are anchored at their foot, trees at the trunk.

## Camp kit (camp-v1)

Props for the random camps in the wilds, built by `camp_kit.py` (no textures, no Ludo). `_x` pieces open or run toward +x (south-east on screen), `_y` toward +y. The `cr_*` pieces are for the cart robbery scene; kind `decal` (ruts, boot prints) is see-through ground paint with no outline or shadow, so draw it under whoever stands on it.

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit camp-v1 --out <absolute path>/work/envkit/camp-v1/raw --samples 32
python3 tools/envkit/kit_pack.py --kit camp-v1 --raw work/envkit/camp-v1/raw
```
