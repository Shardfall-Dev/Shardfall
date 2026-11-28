# Armor stage 1 test outputs (v0.1.0)

Rendered on 2026-11-28 by `python tools/art-pipeline/armor_stage1.py` (Blender 5.3, EEVEE on the RTX 4090 Laptop GPU) from the committed Hero GLB, Ludo's walk_forward clip, the stage 2 Ludo items and `tools/art-pipeline/configs/armor_sets_v1.json`. Nothing here is hand-made: rerun the script to rebuild it. No Ludo credits were spent. Report: `docs/art/ARMOR_PRODUCTION_STAGE1.md`.

One folder per outfit (`poc_walk` is the walk test: body, leather chest, great helm, longsword, heater shield):

- `pack/<layer>/Walk.png` and `.mask.png`: 8 frames × 8 directions (rows S SW W NW N NE E SE), 128×128 cells, feet at (64, 106); masks R primary, G secondary, B fixed.
- `pack/manifest.json`: the sf_pack manifest plus `z_by_dir`, `z_by_frame`, `order_error_pct` and `pieces` (each piece's slot, game items and channel kinds).
- `<outfit>_walk_layered.gif`, `_exploded.png`, `_masks.png` (and `poc_walk_recolour.png`): previews.
- `<outfit>_layer_check.json` / `.png`: occlusion, anchor, sync and mask checks. `<outfit>.json`: the sf_render config. `<outfit>_pieces.json`: the build report.

Not production art yet: these are the first master versions, for review before mass production.
