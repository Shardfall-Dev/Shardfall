# Male Hero base model, Ludo recovery v1.0.0

The male human base for every player and human NPC, recovered from the Ludo generation history on 2026-11-28. **Do not regenerate it.** It cost about 28 credits (the 3D model plus its 8 walk sheets); recovering it cost nothing.

| Folder | Contents |
|---|---|
| `model/hero_male_rigged.glb` | Ludo generation `b030ae44-e7cc-4e2b-a80f-47bf46ee2fe1` (web studio, Hero model type). Rigged, 33,842 vertices / 50,232 triangles, 52 joints (SMPL-style names: Pelvis, Spine1-3, Neck, Head, collars, shoulders, elbows, wrists, hips, knees, ankles, feet, plus 30 unnamed finger bones), one embedded clip `walk_loop_quaternius` (1.333 s, 41 keys), 3 embedded 2048² textures. 1 unit tall, centred on the origin. `hero_male_rigged.inspect.json` is the full `glb_inspect.py` report. |
| `textures/` | The embedded maps written out: base colour, normal, metallic-roughness (JPEG, 2048²). The GLB remains the source. |
| `concept/` | `hero_male_concept_source.webp`: the text-to-image starting image (generation `30242095`; its full prompt is in `source/` and `manifest.json`). `hero_male_rigged_source.webp`: the redraw the 3D model was built from. |
| `snapshots/` | Ludo's 4 turntable snapshots of the model. |
| `walk/` | The 8 walk sheets already paid for: `walk_<DIR>.webp` (3×3 grid, 9 frames of 84×134, 1.333 s) and the matching `_video.mp4`. Directions were read from the silhouettes (Ludo does not return them); see the note below. |
| `previews/painted_p30_walk/` | A **free** preview of the model in Ludo's `painted` style at a 30° camera, all 8 directions × 6 frames, with the exact request and returned style settings in `preview.json`. |
| `derived/walk_reference_128.png` | The 8 walk sheets packed into the 128×128 / feet (64,106) contract by `tools/art-pipeline/ludo_sheets_pack.py`. A **reference**, not production art: it is the plain 3D look with the braies baked into the body. |
| `source/ludo_generations_2026-11-28.json` | The generation records as Ludo returned them, plus labels. Re-run `ludo_recover.py` on it to rebuild this folder. |
| `manifest.json` | Every file with its sha256, size, generation id and original link. Check with `python3 tools/art-pipeline/ludo_recover.py --verify assets/art/ludo/hero-male/v1.0.0/manifest.json`. |

**Walk directions** (visual read, please confirm in the Ludo web studio): `caff7ac5` S, `37b4ae37` SW, `9f2a13df` W, `18c0ff8e` NW, `8aecce75` N, `bb938f7e` NE, `df072133` E, `d161007d` SE.

**Not in Ludo's history:** no image, video, API-job or custom-animation records exist on the account, so there is nothing else to recover. The model carries no separate skeleton file: the skeleton is the GLB's skin (`skintokens_rig`).

**As a base body:** bald and clean-shaven, which hair and beard layers need. The linen braies are part of the body mesh and texture; a trousers or leggings layer covers them. Bare feet.
