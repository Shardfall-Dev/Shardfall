# Art production, stage 1: recovery and pipeline (2026-11-28)

What the first art-production pass found and built. No Ludo credits were spent, and no gameplay code or existing production asset was touched.

## Results

| Task | Result |
|---|---|
| Ludo access and CLI | Reached through the Ludo MCP server from a cloud session (Pro plan, API access). The Ludo CLI and the installed Ludo skill live on the owner's Windows machine, which was not attached to this session, so they were not run. Ludo's own docs (`searchDocs`) were used instead of the skill. |
| Credit balance | **1001.51 available** (1000 plan + 1.51 extra, 0 used this cycle; refills 2026-12-28 08:08 UTC). The Hero work was made 2026-11-28 07:54-08:02 UTC, just before this cycle began. |
| Repository review | 3D → sprite pipeline already in `tools/sprites3d/` (Blender, layers, masks, packer with checks). Equipment slots in `src/equipment.js`, appearance in `src/gear.js`, 29 rig animations in `GEAR.RIG_ANIMS`, missing art in `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md`. |
| Male Hero recovered | Rigged GLB, 3 textures, concept and redraw images, 4 snapshots, 8 walk sheets + videos, prompt and metadata: `assets/art/ludo/hero-male/v1.0.0/`, checksummed. |
| Skeleton and animations | The skeleton is in the GLB (52 joints, SMPL naming, finger bones). One clip: `walk_loop_quaternius`. No other animations exist on the account. |
| Independently rendered equipment in Ludo | **Not supported.** See below. |
| Blender | Not installed in the cloud session; downloading it there was refused by the session's permission policy. Not checked on the Windows machine (not attached). |
| Pipeline | `tools/art-pipeline/` (README there), tested by `tools/art-pipeline/test_art_pipeline.py`. |

## Ludo and modular equipment

Ludo's accessories (Directional Sprites step 2) are rigid 3D items, at most 8, each held by one bone, and they are drawn **into the same image as the character**. There is no per-item pass, no holdout of the body, no material mask and no skinned clothing, so Ludo cannot deliver interchangeable equipment layers or paper-doll-matched overlays. What it can deliver for the layered humans: the rigged bases, animation clips as GLBs for our own rig, rigid item models, and free automatic fitting of those items (placement, grip and clipping checks). The layers themselves are rendered in Blender by `tools/sprites3d/sf_render.py`, which already does per-layer holdouts and R/G/B material masks.

Monsters have no modular equipment, so `createDirectionalSprites` can make them complete (1 credit per direction per animation).

## Free preview

`previewDirectionalSprites` (free) rendered the recovered model in Ludo's `painted` style at a 30° camera in all 8 directions. It reads as a hand-painted isometric figure and the directions agree with each other: `assets/art/ludo/hero-male/v1.0.0/previews/painted_p30_walk/contact_sheet.png`. The embedded `walk_loop_quaternius` clip is a stiff, slightly hunched walk; `walk_forward` is the suggested replacement (to preview before buying).

## Open points

- Confirm the 8 walk directions (read from silhouettes) in the Ludo web studio.
- Which contract the layered humans ship in: 128×128/(64,106) (`tools/sprites3d`) or 112×100/(56,86) (the world rig). A decision for game integration.
- `blender/import_ludo_base.py` has not been run yet. Its first local run is its test.
- The 30 finger bones are unnamed (`bone_10`…`bone_43`); which is which has to be checked in Blender before posing grips by hand.

## Stage 2 proposal

Priced by `tools/art-pipeline/ludo_cost.py tools/art-pipeline/plans/stage2_proposal.json`: **73 credits** if all of it is approved (balance would be 928.51). Groups: male clips 4, female base 17.5, female clips 4.5, rigid item pilot (6 items) 27, monster pilot 20.
