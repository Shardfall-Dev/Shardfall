# Tree kit v1 (trees-v1)

18 more trees, mixed with the ones the game had (owner, 2026-12-23: "Everything yes yes yes full power on new and old"). 0 Ludo credits.

| Ids | What | Where |
|---|---|---|
| `tree_nspruce_a`–`e` | spruces: tall, slim, young and broad | pine woods, the ridge, the mine, Mynoc, Moonglen, mixed forests |
| `tree_noak_a`–`c`, `tree_nash_a`–`b` | oaks and ashes with thick trunks | woods, reach, farmland, towns |
| `tree_naspen_a`–`c` | pale aspens, gold and green | Moonglen, Brackenwold, mixed forests |
| `tree_nbog_a`–`b`, `tree_nwillow_a` | dark, drooping swamp trees | Ashfen, the silt, Mirefen |
| `tree_ndead_a`–`b` | bare trees | swamps, the outlaws' camp, the ridge, cemeteries |

## How they are made

Shapes come from ez-tree 1.1.0 (https://github.com/dgreenheck/ez-tree, MIT; licence notice in `tools/envkit/eztree/LICENSE-ez-tree.txt`),
run at build time only: no code of it ships in the game. Species, seeds and trunk sizes are in `tools/envkit/eztree/species.mjs`. The tool's bark and
leaf images are not used: bark is a procedural material and the leaf cards are drawn by `tools/envkit/trees_blender.py`. The commands are at the top of
that file (about 4 minutes on 4 CPU cores). The embed is `src/envkit-art-trees.js`.

## In the game

- `WT_POOL` in `src/envkit-world.js` lists each region's trees, old and new. A tile keeps its tree; the hash decides which.
- Only the picture differs. Chopping, stock, blocking and sight go by the tile (`T.TR`), so nothing changes in saves, on the server or in the exported world.
- A few trees are props with their own collider (the Brackenwold orchard, cemetery trees). Those new trees have the collider of the tree they stand in for (`TR_COL` in `kit_pack.py`).
- Cost: about 0.46 MB more download (gzip) on a 32 MB page and two atlases. Checked by `tests/world-smoke/trees.py`.
