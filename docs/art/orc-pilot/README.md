# Orc pilot: a Ludo creature through Blender into the bestiary

The first creature to replace its bestiary v1 art (owner decision, 2026-11-28). Ludo supplies the model and the
animation clips; Blender cleans them up and renders all 8 directions; `bestiary_pack.py` packs the sheet the game embeds.

## Credits (Ludo)

7.5 new credits were allowed for this pilot; 2.5 were spent. The orc model itself was already paid for.

| Clip | Ludo preset | Job id | Credits | Used for |
|---|---|---|---|---|
| idle | idle_loop_quaternius | 4d47af98-4b28-4d4a-b7d9-c04a35bafbbf | 0.5 | idle |
| walk | walk_forward (in place) | 0a5a4df3-e735-4342-9307-4294fe17698a | 0.5 | not used: the loop never closes and the feet slide (walk_ludo.json) |
| attack | 1h_slash_diagonal (in place) | 4eeee3e6-82e2-4894-992d-99f564bd1e3b | 0.5 | attack, frames 0.4 s to 1.9 s, contact at 1.32 s |
| hit | hit_chest_quaternius | d892c3f4-f38e-4c6b-87a8-09a888780042 | 0.5 | hit |
| death | death01_quaternius | f79a7497-b87c-4224-8484-bfcbac887033 | 0.5 | death; the last frame is the corpse |

The walk is the GLB's own walk_loop_quaternius, which came free with the model. It is a clean loop (walk0.json).

## Rebuild

    blender -b -P tools/art-pipeline/blender/import_ludo_base.py -- --glb assets/art/ludo/orc/v1.0.0/model/orc_rigged.glb \
      --layers tools/art-pipeline/configs/orc.json --height 1.8 --anim Walk0=walk_loop_quaternius \
      --anim-glb Idle=assets/art/ludo/orc-clips/v1.0.0/clips/idle_idle_loop_quaternius.glb \
      --anim-glb Attack=assets/art/ludo/orc-clips/v1.0.0/clips/attack_1h_slash_diagonal.glb \
      --anim-glb Hit=assets/art/ludo/orc-clips/v1.0.0/clips/hit_hit_chest_quaternius.glb \
      --anim-glb "Death=assets/art/ludo/orc-clips/v1.0.0/clips/death_death01_quaternius.glb#pin_root" \
      --out work/orc.blend --master-info work/master_info.json
    blender -b work/orc.blend -P tools/art-pipeline/blender/creature_masks.py -- --config tools/art-pipeline/configs/orc.json --out work/orc_masked.blend
    blender -b work/orc_masked.blend -P tools/sprites3d/sf_render.py -- --config <orc.json with "out" in work/>
    python3 tools/art-pipeline/bestiary_pack.py work/render_out/orc --out assets/bestiary/v1.2.0 --config tools/art-pipeline/configs/orc.json
    python3 tools/embed_bestiary.py

## Files here

- `orc_preview.gif`: every animation in every direction at native scale.
- `orc_ingame_v045.gif`, `orc_ingame_v045.png`, `orc_ingame_v045_corpse.png`: the game build.
- `rows_check.png`: idle, walk, contact and corpse for all 8 rows, with the pivot cross.
- `bestiary_pack_fails.txt`: the pack's checks ("all checks pass").
- `master_info.json`, `masks.json`, `walk0.json`, `walk_ludo.json`, `attack_bboxes.json`: the measurements behind the choices above.
