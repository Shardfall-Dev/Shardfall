# Bestiary 2.0 art batch 1: skeleton + giant rat (costed manifest)

Status: **proposal, awaiting owner approval. Nothing generated, no credits spent.**
Prepared 2026-11-28. Spending starts only after PR #77 (orc pilot) merges.

## Live balance and prices (checked 2026-11-28 via Ludo getAccount/getPricing)

- Balance: **891.51 credits**, Pro plan, auto top-up **off**.
- create3DModelImage (concept) 0.5 · create3DModel prop 4 (+1 when rigged) · rigModel 1
- animate3DModelPreset (library clip on a humanoid rig) 0.5 · animate3DModel (prompt clip on a non-humanoid rig, 4 candidates) 0.5
- previewDirectionalSprites **free** (used to check every clip before buying it)
- Directional sprite sheets are **not** bought: rendering is done locally in Blender (orc pipeline), which saves 1 credit per direction per animation.

## Pipeline (same as the orc, PR #77)

Ludo model + clips → `tools/art-pipeline/blender/import_ludo_base.py` (master .blend in work/) →
`tools/sprites3d/sf_render.py` (8 independent directions, turntable) → `tools/art-pipeline/bestiary_pack.py`
(160x160 cells, pivot (80,137), 256-colour sheet + greyscale R mask) → bestiary pack with `replaces`.
No layered armour on creatures; variety from R-mask colour variants. No UO sprites or art are copied:
concepts are generated from our own text prompts in the orc's painted, muted style.

## Creature 1: skeleton (humanoid, clip-reuse test)

Goal: prove that a second humanoid can reuse the orc's clip set, so most humanoids cost only a model.

| Step | Tool | Credits |
|---|---|---|
| Concept image, A-pose, arms and legs clear of the body, rusty sword | create3DModelImage | 0.5 |
| Model, prop quality, humanoid rig | create3DModel prop + rig | 5.0 |
| Free test: orc clip GLBs (idle, attack, hit, death, walk_loop) retargeted onto the skeleton in Blender by bone name | Blender (local) | 0 |
| Free previews of zombie_walk_fwd_loop / zombie_idle_loop presets on the skeleton | previewDirectionalSprites | 0 |
| Only if the free reuse fails a check (foot contact, grip, proportions): buy the failing clips, max 5 | animate3DModelPreset | 0–2.5 |
| **Subtotal** | | **5.5 (max 8.0)** |

Checks: foot sliding < 2 px per walk frame, sword stays in hand through the attack contact frame, corpse inside the cell.

## Creature 2: giant rat (quadruped)

Ludo's library clips only fit humanoid rigs. A quadruped gets a General rig and prompt-based clips,
which are 16 frames long and cannot do walk cycles (Ludo docs, "Animating with Prompts"). So the walk is keyed in Blender.

| Step | Tool | Credits |
|---|---|---|
| Concept image, side-on neutral stance, tail clear of the legs | create3DModelImage | 0.5 |
| Model, prop quality, General rig | create3DModel prop + rig | 5.0 |
| Prompt clips: idle sniff, lunge bite (attack), flinch (hit), collapse on side (death, no return-to-pose) | animate3DModel ×4 | 2.0 |
| Walk / run cycle keyed procedurally on the rig (diagonal gait) | Blender (local) | 0 |
| **Subtotal** | | **7.5** |

Size: ~0.6 m long, rendered small in the same 160x160 cell (needs a per-creature scale in the config, no contract change).

## Ceiling

| | Credits |
|---|---|
| Planned (skeleton 5.5 + rat 7.5) | 13.0 |
| Contingency: skeleton fallback clips (2.5) + one re-rig or prompt re-roll per creature (2 × 1.0) | 4.5 |
| **Requested ceiling** | **17.5** |

Every job ID, actual charge, prompt and GLB is saved under `assets/art/ludo/<creature>/v1.0.0/` with a manifest,
as for the orc. Ludo URLs expire after 7 days, so files are downloaded the same day.

## Order of work

1. Wait for #77 to merge.
2. Skeleton concept → model → free reuse test → report result with previews.
3. Rat concept → model → prompt clips → Blender walk → previews.
4. Render, pack, integrate behind the existing v1 fallback, in-game screenshots, one PR per creature (or one for both).
