# Art production pipeline (v1.0.0)

How Shardfall's character and monster art is made from Ludo and Blender, reproducibly, without spending credits by accident. It sits in front of the existing renderer and packer in `tools/sprites3d/` and does not replace them.

```
                        ┌──────────────── humans (modular) ─────────────────┐
Ludo 3D model (rigged) ─┤ ludo_recover.py → glb_inspect.py → Blender:        │
  + clips (presets)     │ import_ludo_base.py → fit equipment per layer →    │→ sf_pack.py → game
  + rigid items         │ tools/sprites3d/sf_render.py (layers + masks)      │
                        └────────────────────────────────────────────────────┘
Ludo 3D model (rigged) ── createDirectionalSprites ── ludo_sheets_pack.py ───→ monsters (complete sprites)
```

## Decisions this follows

- Two human base models only: male (recovered, `assets/art/ludo/hero-male/v1.0.0`, never regenerated) and female (Stage 2). Players and human NPCs share them.
- Clothing, armour, hair, beards and weapons are **separate layers** on the same canvas and anchor, recoloured through R/G/B material masks. Paper-doll pieces must match the world sprites.
- Monsters are complete animated sprites, no modular equipment.
- Classic hand-painted medieval isometric look, 8 independently rendered directions, no placeholder or procedural stick-figure art.

## What Ludo can and cannot do for this (checked 2026-11-28)

| Need | Ludo | Consequence |
|---|---|---|
| Rigged human base | Yes: `create3DModel` Hero + rig. SMPL-style joint names, 30 finger bones | `bone_map.json` maps them to the Mixamo names `tools/sprites3d` documents |
| Animations for our rig | Yes: 656 presets (`listAnimationPresets`), `animate3DModelPreset` gives a GLB clip for this model (0.5 cr) | Clips go into Blender; `animation_presets_map.json` lists candidates for all 29 rig animations |
| 8 aligned directions | Yes: `createDirectionalSprites`, one sheet per direction from one model, same frame/scale/floor | Monsters can be produced entirely in Ludo |
| Hand-painted style | Yes: style `painted` (and 14 others), free previews | Monster look; reference for the Blender look |
| **Equipment as independent layers** | **No.** Accessories (max 8, rigid, one bone each) are baked into the same image as the body. No per-item pass, no holdout, no material mask, no skinned clothing | Modular humans are rendered in Blender with `tools/sprites3d/sf_render.py`, which does per-layer holdouts and masks. Ludo supplies the base, the clips and rigid items |
| Rigid item fitting | Yes, free: `fitDirectionalAccessory` (placement, grip, clipping checks), `attachDirectionalAccessories`, GLB download with each item under its bone | Use it to position weapons, shields and helmets, then reuse the placement in Blender as an `sf_bone` piece |
| Exports | `export3DModel` (free): FBX with rig and clips, OBJ, GLB with several clips merged | One GLB per body with every clip, for Blender |

The look must match across both routes. Ludo's `painted` style is Ludo's own renderer; Blender renders with `sf_render.py`'s lights plus `sf_pack.py`'s outline. Matching them is a Stage 2 task (an NPR/toon shader in the .blend), judged against `assets/art/ludo/hero-male/v1.0.0/previews/painted_p30_walk/`.

## Tools

All Python tools use the standard library only (Pillow for the image ones), so they run the same on Windows, macOS and Linux. Python on Windows is `py` or `python`; paths may use `\`.

| File | What it does | Credits |
|---|---|---|
| `ludo_recover.py` | Downloads every file a set of Ludo generation records points to, names them, records sha256 and metadata in `manifest.json`, never overwrites a different file. `--verify` rechecks a manifest. | 0 |
| `glb_inspect.py` | GLB report: meshes, skeleton, clips, textures, bounds. `--extract DIR` writes the textures; `--require-base` checks a model can be a base body. | 0 |
| `bone_map.json` | Ludo (SMPL) ↔ Mixamo bone names, finger bones, the bone each rigid slot follows (`sf_bone`). | — |
| `blender/inspect_glb.py` | Inside Blender: JSON report on a rigged GLB (geometry, materials and textures, skeleton, weights incl. weight bleed, clip root drift and foot contact). | 0 |
| `blender/make_test_outfit.py` | Adds a TEST proxy outfit (plain shapes, not production art) to a copy of the master .blend: 5 skinned pieces cut from the body with its own weights, 3 rigid pieces on bones. Exercises layered rendering. | 0 |
| `blender/test_blender_pipeline.py` | The real Blender run end to end: master .blend → body render → `sf_pack.py` → TEST outfit → layered render with depth and the combined truth → ground marker → `layer_check.py`. Writes only to `work/test_pipeline`. | 0 |
| `configs/hero_male_test_outfit.json` | Render config for the TEST outfit (9 layers, Walk, matte look). | — |
| `layer_check.py` | Checks layered renders against the combined render: wrong layer on top for fixed z order / per-direction order / per-pixel depth, shading lost between layers, depth sync, ground anchor, masks. Writes `z_by_dir` (a draw order per direction). | 0 |
| `test_layer_check.py` | Tests `layer_check.py` on synthetic renders. | 0 |
| `run_tests.py` | Runs every check above, plus the Blender run when Blender is found. | 0 |
| `blender/import_ludo_base.py` | Ludo GLB → a .blend `sf_render.py` can render: 1.8 m tall, feet on the origin, armature "Armature", one collection per layer, clips renamed to game actions, extra clip GLBs imported. | 0 |
| `configs/hero_male.json` | The male layer plan: body + 17 slot layers matching `src/equipment.js` slots plus hair and beard, with draw order. Source of the Blender collections. | — |
| `configs/hero_male_body.json` | Stage 1 test render: body only, Walk, 8 directions. | — |
| `animation_presets_map.json` | Candidate Ludo presets for each of the 29 animations in `GEAR.RIG_ANIMS` (`src/gear.js`), ids verified. | — |
| `ludo_sheets_pack.py` | Ludo per-direction sheets → one Shardfall sheet (rows S…SE, fixed cell, feet on the anchor, one scale), with checks. `--mirror-east` for the bestiary convention. | 0 |
| `ludo_cost.py` + `ludo_prices_*.json` | Dry-run price of a plan. `--budget` (default **0**) makes it exit 2 when the plan costs more. | 0 |
| `plans/stage2_proposal.json` | The Stage 2 proposal, priced by `ludo_cost.py`. Not authorised. | — |
| `replace_anim.py` | Replaces one clip of one creature in a packed bestiary sheet from a render of that action alone; every other frame, the palette and the manifest's other clips are kept. Used for the four-legged animals' idle (`quadruped.idle` in their configs, written by `blender/quadruped_keys.py`; legs stay at rest, head, neck and tail move). The horse needs `--layer horse --id horse` and `--layer horse_over --id horse_over` from a render of the `mount_pose.py --act Idle` scene. | 0 |
| `test_art_pipeline.py` | Checks the tools against the committed assets (no network, no Blender). | 0 |
| `configs/armor_sets_v1.json` | Armor stage 1: the five master families (common clothes, work clothes, leather, chainmail, plate), their pieces, neutral materials, mask parts and test outfits. Follows `docs/art/ARMOR_BIBLE.md`. | — |
| `blender/make_armor_set.py` | Builds one outfit on a copy of the master .blend: skinned pieces cut from the body (its own weights), rigid Ludo items fitted to bones with colour-split masks; writes the sf_render config. | 0 |
| `armor_stage1.py` | Armor stage 1 end to end: master (walk_forward as Walk), every outfit, layered renders with depth, layer_check, sf_pack, mask snap, per-frame order, previews and recolour demo, published to `assets/art/blender/armor-stage1/`. Report: `docs/art/ARMOR_PRODUCTION_STAGE1.md`. | 0 |
| `configs/armor_render_template.json` | Shared render settings for the armor outfits (no shadows, matte). | — |
| `test_armor_sets.py` | Checks `armor_sets_v1.json` (references, slots, at most two recolourable channels, reference colours) and the published results. | 0 |
| `blender/helm_shapes.py` | The remodelled helmets (2026-12-02): open, norse, bascinet, closed, plate/great, bone and dragon helms as rigid shells on the Head bone, measured from the rig (both bodies). Face openings, eye slits, spectacle rings and sockets are cut from a ring grid; trim is the secondary material; the inside and cut edges are dark, and the body holdout loses the covered head vertices so the face shows through open helmets and slits read dark on closed ones. Called by `make_gear_piece.py`. | 0 |
| `pieces.gear` (hero3d_v1.json) | Single-slot worn clothing from the body: shoes and boots (feet), cloth gloves (hands). `build_hero3d.py` runs `make_armor_set.py` on the master with the `gear_shoes`, `gear_boots` or `gear_gloves` outfit of `armor_sets_v1.json`, then `piece_core.py`; render and pack as any piece set. | 0 |
| `blender/make_scale_set.py` | Bone and dragon armour (bible M14): plates cut from the body (its weights), lifted onto the fitted leather outfit by ray cast, Solidify with dark lashing on the edges; ribs, sternum, spine, pauldrons, bands, vambraces, knee cops, shin plates, hand and foot plates. `--pattern bone` (ivory) or `dragon` (the same geometry in red scale). Run by `build_hero3d.py` for the `pieces.derived` sets. | 0 |

## Running it

Recover new Ludo work right after it is made (API links expire after 7 days):

```bash
python3 tools/art-pipeline/ludo_recover.py records.json --out assets/art/ludo/<asset>/<version>
```

```bash
python3 tools/art-pipeline/ludo_recover.py --verify assets/art/ludo/hero-male/v1.0.0/manifest.json
```

Inspect a model and check it can be a base body:

```bash
python3 tools/art-pipeline/glb_inspect.py assets/art/ludo/hero-male/v1.0.0/model/hero_male_rigged.glb --require-base
```

Build the Blender scene and render the Stage 1 test (needs Blender 4.2 LTS or newer; tested on Blender 5.3.0 on Windows 11. On Windows use the full path to `blender.exe`. With no system Python, Blender's own `python.exe` in a venv with Pillow and numpy runs the plain-Python tools):

```bash
blender -b -P tools/art-pipeline/blender/import_ludo_base.py -- --glb assets/art/ludo/hero-male/v1.0.0/model/hero_male_rigged.glb --layers tools/art-pipeline/configs/hero_male.json --out work/hero_male.blend
```

```bash
cp tools/art-pipeline/configs/hero_male_body.json work/
```

```bash
blender -b work/hero_male.blend -P tools/sprites3d/sf_render.py -- --config work/hero_male_body.json --preview
```

```bash
blender -b work/hero_male.blend -P tools/sprites3d/sf_render.py -- --config work/hero_male_body.json
```

```bash
python3 tools/sprites3d/sf_pack.py work/render_out/hero_male_body
```

`work/` is scratch space and `.gitignore` keeps it out of commits.

**The master .blend is not committed.** It is a build product: `import_ludo_base.py` rebuilds it from the committed GLB and `configs/hero_male.json` in about 10 seconds, records the GLB's sha256 and the Blender version inside it (`sf_master`) and in `--master-info`, and a 6 MB binary per rebuild would bloat the history. Commit the inputs (GLB, configs, scripts) instead. Hand-made Blender work that cannot be rebuilt by a script (sculpted or fitted clothing, for example) is different: it goes under `assets/art/blender/<asset>/<version>/` with a README saying how it was made.

Layered renders (equipment on separate layers):

```bash
blender -b work/hero_male.blend -P tools/art-pipeline/blender/make_test_outfit.py -- --out work/hero_male_test_outfit.blend
```

```bash
cp tools/art-pipeline/configs/hero_male_test_outfit.json work/
```

```bash
blender -b work/hero_male_test_outfit.blend -P tools/sprites3d/sf_render.py -- --config work/hero_male_test_outfit.json --depth --combined
```

```bash
blender -b work/hero_male_test_outfit.blend -P tools/sprites3d/sf_render.py -- --config work/hero_male_test_outfit.json --ground-marker
```

```bash
python3 tools/art-pipeline/layer_check.py work/render_out/hero_male_test_outfit --report work/layer_check.json --sheet work/layer_check.png
```

What the first real run measured (Blender 5.3, Walk, 8 directions × 8 frames, TEST outfit): the world origin lands on (63.99, 106.00) in every direction, the masks are pure, and the wrong layer ends up on top on 4.5 % of pixels with one fixed z order, 2.4 % with one order per direction and 0 % with per-pixel depth. Shadows that pieces cast on each other exist only in the combined render (about 11 % of pixels), so layered sprites need shadowless or very soft lighting (`"light": {"shadows": false}`).

Price a plan before anything is generated:

```bash
python3 tools/art-pipeline/ludo_cost.py tools/art-pipeline/plans/stage2_proposal.json --balance 1001.51
```

Pack Ludo directional sheets (monsters, or a quick look at any render):

```bash
python3 tools/art-pipeline/ludo_sheets_pack.py --sheets S=s.webp SW=sw.webp W=w.webp NW=nw.webp N=n.webp --mirror-east --grid 6x6 --frames 36 --cell 160 160 --anchor 80 137 --out out/creature_walk.png
```

Test everything (the Blender run is included when Blender is found; `--quick` renders 2 directions instead of 8):

```bash
python3 tools/art-pipeline/run_tests.py --blender "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
```

Without Blender (CI, cloud sessions):

```bash
python3 tools/art-pipeline/run_tests.py --no-blender
```

## Credit rules

- Nothing in this folder spends credits. The only tools that ever call Ludo are the free lookups and previews, run by a person or an agent.
- Every paid step goes into a plan file first, priced by `ludo_cost.py`, and the owner approves a budget. Run it with `--budget <approved>`.
- Preview first (`previewDirectionalSprites`, `fitDirectionalAccessory`: free), then buy.
- Recover anything paid for at once with `ludo_recover.py`, and commit the files with their manifest. Never keep a Ludo URL as the only copy.
- Never commit credentials. The Ludo key stays in the Ludo CLI's own login on the artist's machine.

## Contracts in use (two, on purpose)

- `tools/sprites3d` (and the painted-human path): 128×128 cells, feet at (64, 106), figure 72 px. The configs here use it.
  A player clip that does not fit (falls, knockback, the saddle, the polearm lunge) sets `clips.<name>.box` = [width, height,
  anchor x, anchor y] in `hero3d_v1.json`: the same pixels per metre in its own frame. Every layer of that clip must be rendered
  with it, from blends built from the current repo (old `work/` blends can carry older animations).
- World rig `classic-humans-v2` (`src/human-rig.js`, `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md` §3): 112×100 cells, feet at (56, 86).

Which one the rendered layers ship in is a game-integration decision for the development sessions; `sf_render.py` takes either through `cell` / `anchor` / `figure_px`. Bestiary monsters use 160×160, feet at (80, 137).
