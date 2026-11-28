# Art production, stage 2: Ludo results (2026-11-28)

Stage 2 of the plan in `ART_PRODUCTION_STAGE1.md`, approved by the owner on 2026-11-28 with a budget of 73 credits. **73.00 credits spent** (getAccount: 1001.51 → 928.51). Every file is downloaded into the repo with a sha256 manifest, because Ludo API links expire after 7 days. No gameplay code changed.

## What was made

| Group | Folder | Credits | Result |
|---|---|---|---|
| A male clips | `assets/art/ludo/hero-male-clips/v1.0.0/` | 4 | 8 animation-only GLBs for the male base, each with an mp4 preview: idle, walk, run, ready, slash1h, cast1h, hit, death |
| B female base | `assets/art/ludo/hero-female/v1.0.0/` | 17.5 | 3 concept tries (1.5) and the rigged Hero model from try 1 (16 = 15 Hero + 1 rig) |
| C female clips | `assets/art/ludo/hero-female-clips/v1.0.0/` | 4 | The same 8 clips for the female base |
| D rigid items | `assets/art/ludo/items-pilot/v1.0.0/` | 27 | Longsword, buckler, plate helm, battleaxe, dagger, heater shield: concept image (0.5) and unrigged prop GLB at about 10k triangles (4) each |
| E monster pilot | `assets/art/ludo/orc/v1.0.0/` | 20.5 | Orc redrawn from the bestiary v1 frame (0.5), prop model rigged (5), painted sheets for idle, walk and attack in S SW W NW N (15) |

Each folder has a `manifest.json` (Ludo ids, prompts, sha256 of every file). Check them with `python3 tools/art-pipeline/ludo_recover.py --verify <folder>/manifest.json`.

## Changes from the proposal

- **Female clips: 8, not 9.** The female model came back with `walk_loop_quaternius` already embedded, like the male. So that clip was dropped. Its 0.5 credit paid for the orc concept image (group E), which the proposal had left out. The total stayed at 73.
- **Rig in the same call.** The female and orc models used `create3DModel` with `rig: true`, not a separate `rigModel` call. The price is the same.
- **Female concept from a redraw.** Try 1 redraws the male concept image (`create3DModelImage` with that image), so camera, pose, lighting and skin match. Tries 2 and 3 are kept in `concept/` for comparison.

## Findings

- **Same skeleton for both bases.** The female GLB has the male's 52 joints with identical SMPL names, about 1.0 units tall, and the same embedded walk. `glb_inspect.py --require-base` passes for both. `bone_map.json` and `blender/import_ludo_base.py` therefore apply to the female unchanged. See `hero-female/v1.0.0/compare_with_male.png`.
- **The female's hair bun is part of the body mesh.** If hair must be a fully separate layer, the bun has to be masked or sculpted off in Blender.
- **Clips are animation-only GLBs** (no mesh), each about 140 to 250 KB, one clip per file. For example, walk_forward is 4.0 s with 104 channels. They target the base they were made for. Both bases share one skeleton, so clips should also cross over. That still needs a check in Blender.
- **Items** are clean, solid props (`items-pilot/v1.0.0/contact_sheet.png`). The helm's breathing holes are only partly modelled. The items are not fitted to a hand yet. `fitDirectionalAccessory` (free) can place them before they are used as `sf_bone` pieces in Blender.
- **Orc pilot.** A prop model with the general rig retargets humanoid presets well. Previews (free) picked `walk_forward` over `walk_loop_quaternius`, which held the cleaver straight out in the W view, and `1h_slash_diagonal` over `sword_attack_quaternius`, which twisted the body. The packed sheets in the bestiary contract (160×160, feet at 80,137, E side mirrored) pass every `ludo_sheets_pack.py` check: `orc/v1.0.0/packed/orc_{idle,walk,attack}.png`.
  - Scale: each Ludo job frames its own animation, so a single `--figure-px` gives each animation a different body size. Idle and walk use 80 px, the bestiary orc's height. Attack uses 114 px, so its rest pose matches the others: the tallest attack frame has the cleaver raised. That is set by hand for now. A `--scale-from` option in the packer would make it automatic.
  - Look: next to the bestiary v1 orc (`packed/compare_bestiary_v1_SW.png`), the Ludo orc reads as the same creature at the same size. Its pauldron is grey, not purple, and its outlines are cleaner. Whether Ludo monsters replace or extend bestiary v1 is an art-direction decision.
  - The packed sheets have 8 idle and 16 walk and attack frames. The bestiary uses 1 idle, 3 walk and 2 attack poses. Choose the frames to use in integration, or resample.

## Not done (needs Blender or game integration)

- Importing the clips into the .blend and rendering layered humans. That work belongs to the Blender pipeline branch (`art/blender-pipeline-v1` and its follow-up), not to this one.
- Adding the orc sheets to `assets/bestiary/` and the game build.
- Any further Ludo spending. A new plan and budget are needed first.
