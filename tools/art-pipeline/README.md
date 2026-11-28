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
| `blender/import_ludo_base.py` | Ludo GLB → a .blend `sf_render.py` can render: 1.8 m tall, feet on the origin, armature "Armature", one collection per layer, clips renamed to game actions, extra clip GLBs imported. | 0 |
| `configs/hero_male.json` | The male layer plan: body + 17 slot layers matching `src/equipment.js` slots plus hair and beard, with draw order. Source of the Blender collections. | — |
| `configs/hero_male_body.json` | Stage 1 test render: body only, Walk, 8 directions. | — |
| `animation_presets_map.json` | Candidate Ludo presets for each of the 29 animations in `GEAR.RIG_ANIMS` (`src/gear.js`), ids verified. | — |
| `ludo_sheets_pack.py` | Ludo per-direction sheets → one Shardfall sheet (rows S…SE, fixed cell, feet on the anchor, one scale), with checks. `--mirror-east` for the bestiary convention. | 0 |
| `ludo_cost.py` + `ludo_prices_*.json` | Dry-run price of a plan. `--budget` (default **0**) makes it exit 2 when the plan costs more. | 0 |
| `plans/stage2_proposal.json` | The Stage 2 proposal, priced by `ludo_cost.py`. Not authorised. | — |
| `test_art_pipeline.py` | Checks the tools against the committed assets (no network, no Blender). | 0 |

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

Build the Blender scene and render the Stage 1 test (needs Blender 4.2 LTS or newer; on Windows use the full path to `blender.exe`):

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

`work/` is scratch space: keep it out of commits. The .blend is rebuilt from the committed GLB at any time.

Price a plan before anything is generated:

```bash
python3 tools/art-pipeline/ludo_cost.py tools/art-pipeline/plans/stage2_proposal.json --balance 1001.51
```

Pack Ludo directional sheets (monsters, or a quick look at any render):

```bash
python3 tools/art-pipeline/ludo_sheets_pack.py --sheets S=s.webp SW=sw.webp W=w.webp NW=nw.webp N=n.webp --mirror-east --grid 6x6 --frames 36 --cell 160 160 --anchor 80 137 --out out/creature_walk.png
```

Test:

```bash
python3 tools/art-pipeline/test_art_pipeline.py
```

## Credit rules

- Nothing in this folder spends credits. The only tools that ever call Ludo are the free lookups and previews, run by a person or an agent.
- Every paid step goes into a plan file first, priced by `ludo_cost.py`, and the owner approves a budget. Run it with `--budget <approved>`.
- Preview first (`previewDirectionalSprites`, `fitDirectionalAccessory`: free), then buy.
- Recover anything paid for at once with `ludo_recover.py`, and commit the files with their manifest. Never keep a Ludo URL as the only copy.
- Never commit credentials. The Ludo key stays in the Ludo CLI's own login on the artist's machine.

## Contracts in use (two, on purpose)

- `tools/sprites3d` (and the painted-human path): 128×128 cells, feet at (64, 106), figure 72 px. The configs here use it.
- World rig `classic-humans-v2` (`src/human-rig.js`, `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md` §3): 112×100 cells, feet at (56, 86).

Which one the rendered layers ship in is a game-integration decision for the development sessions; `sf_render.py` takes either through `cell` / `anchor` / `figure_px`. Bestiary monsters use 160×160, feet at (80, 137).
