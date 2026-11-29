# Cemetery kit v1 (environment art, v0.84)

An original graveyard prop kit for the town cemeteries (`src/cemeteries.js`) and Abeerdoom's cemetery. Every piece is
built from code in Blender and rendered with the game camera, so the kit rebuilds exactly; no Ludo credits were spent.
The owner's reference (a classic fenced graveyard: iron fence, grey headstones on dirt plots, bones) set the look only;
nothing was copied.

```sh
python3 -m venv work/bpyenv && work/bpyenv/bin/pip install bpy==5.3.0 numpy        # once
work/bpyenv/bin/python tools/envkit/kit_blender.py --kit cemetery-v1 --out work/envkit/cemetery-v1/raw --samples 32
python3 tools/envkit/kit_pack.py --kit cemetery-v1 --raw work/envkit/cemetery-v1/raw  # → assets/art/envkit/cemetery-v1/, src/envkit-art-cemetery.js
./build.sh <version>
```

About 15 s on 4 CPU cores (cloud is fine; no GPU needed). Atlas `assets/art/envkit/cemetery-v1/atlas_cemetery.png`,
review sheet `contact_sheet.png`.

## Pieces

| id | what | anchor |
|---|---|---|
| `fence_iron_x`, `fence_iron_z` | 1 m wrought-iron run (two rails, spear-tipped bars, scrolls) along game x / y | start of the run |
| `fence_iron_post` | stone-footed iron post with a ball finial (corners, ends, every few tiles) | foot |
| `gate_iron_x`, `gate_iron_z` | 2 m gate: iron posts on stone feet, arched top with a cross, both leaves open inward | first post |
| `grave_stone_1` … `_8` | round, cross, slab, celtic cross, broken, obelisk, round, slab (weathered grey, some moss) | foot |
| `grave_mound_x`, `grave_mound_z` | 0.9 × 1.8 m plot of turned earth | centre |
| `grave_bones_z`, `grave_open_z` | a plot with bones showing; a dug pit with its spoil heap and a spade | centre |
| `bones_1`, `bones_2`, `bones_skulls`, `bones_skeleton` | scattered bones, a skull pile, an old skeleton in the grass | centre |
| `crypt_stone` | small mausoleum, 2.7 × 2.1 m, iron door facing south-west (collider) | centre |
| `tree_dead_oak` | bare gnarled graveyard oak (collider at the trunk) | trunk |

## Use in the game

Cemetery tiles are marked (`CEMK`), and `cemTall` draws `T.FN` with the iron fence (each tile draws its links east and
south, posts at corners, ends and every few tiles) and `T.GV` with one of the eight headstones by tile hash. Mounds,
bones, gate, crypt and tree are placed pieces (`place` / `kitProp`). Any other place can use the pieces by id.
