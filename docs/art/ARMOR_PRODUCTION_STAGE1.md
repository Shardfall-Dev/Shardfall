# Armor production, stage 1: the modular pipeline (2026-11-28)

The first modular equipment batch for the shared human bases: five master families, a layered walk test, recolour masks and the checks that say whether the layers really composite. **No Ludo credits were spent.** The art rules come from `docs/art/ARMOR_BIBLE.md` (PR #75): slots, draw order, mask channels and the master kit.

## What was built

| Piece | Where |
|---|---|
| Set definitions: 5 families, 30 pieces, materials, mask parts, outfits | `tools/art-pipeline/configs/armor_sets_v1.json` |
| Blender set builder (skinned pieces cut from the body, rigid Ludo items fitted to bones, masks, render config) | `tools/art-pipeline/blender/make_armor_set.py` |
| End-to-end runner: master, outfits, layered renders, checks, packing, previews, recolour demo | `tools/art-pipeline/armor_stage1.py` |
| Shared render settings (128×128, feet at 64,106, 72 px figure, 30°, no shadows, matte) | `tools/art-pipeline/configs/armor_render_template.json` |
| Config and result checks without Blender (in `run_tests.py`) | `tools/art-pipeline/test_armor_sets.py` |
| Rendered results, sheets, masks, manifests, previews | `assets/art/blender/armor-stage1/v0.1.0/` |

Rebuild everything (Blender 5.3 on the owner's PC took about 17 minutes on the RTX 4090 Laptop GPU, EEVEE on Vulkan):

```bash
python tools/art-pipeline/armor_stage1.py --blender "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
```

`--outfits poc_walk --quick --no-publish` is a 1-minute smoke test (4 directions, nothing copied into the repo).

## 1. The male base

The recovered Hero (`assets/art/ludo/hero-male/v1.0.0`) was not regenerated. `import_ludo_base.py` builds the master .blend from it with Ludo's `walk_forward` clip (`hero-male-clips/v1.0.0`, converted onto the rig by the orc pilot's importer) as **Walk**. The original `walk_loop_quaternius` is kept as `Ref` and proves the clip conversion. The female base shares the same 52-joint skeleton, so every config here applies to it unchanged. It still needs its own fit pass, see the limits below.

## 2. Ludo and modular equipment

Rechecked against Stage 1 (`ART_PRODUCTION_STAGE1.md`): Ludo cannot deliver equipment as separate layers. Its accessories are at most 8 rigid props, one bone each, baked into the same image as the body. There are no per-item passes, holdouts, masks or skinned clothing. What Ludo is good for here:

- the rigged bases and their animation clips;
- rigid item models (helm, sword, shield, already bought in stage 2 and used below);
- free fitting previews.

Everything modular is therefore done in Blender.

## 3. How the pieces are made

**Skinned pieces** (shirt, trousers, shoes, boots, gloves, tunics, leggings, sleeves, hauberk, coif, caps, belt, apron, cloak, plate shells) are cut out of a copy of the body mesh by region. A region is the dominant bone plus height levels measured on this rig: neck, chest, waist, hip, thigh, knee, calf, ankle. So each piece keeps **the body's own skin weights**: it deforms exactly like the skin under it in every clip, and nothing drifts between layers. Each piece gets this modifier stack:

1. offset off the skin;
2. a flare for hems and skirts;
3. a solidify rim so cut edges never show the inside;
4. the armature.

"stiffen" blends skirts and cloaks towards one torso bone so they swing less with the legs.

**Rigid pieces** follow one bone (`sf_bone`):

- the Ludo great helm on `Head`, scaled to cover the head;
- the Ludo longsword in the right hand, blade forward and tilted down;
- the Ludo heater shield on the left forearm, facing out;
- procedural pauldrons and knee cops for plate.

A Ludo item has one baked texture, so its faces are split into mask channels by the colour under them: sword grip wrap is B, shield wood is R, rim and boss are G.

**Mesh reuse** follows the bible's master kit. The trousers, boots, glove and cap meshes are shared across families (`reuse` / `reuse_mesh` in the config). Studded and ringmail need no new mesh: they are surface patterns on the leather master.

| Family | Pieces (game item ids) | Master kit |
|---|---|---|
| Common Clothes v1 | shirt, trousers, shoes, cloth_gloves, cloak (optional) | M01 M02 M03 M05 M10 |
| Work Clothes v1 | work shirt (elbow sleeves), trousers, boots, work gloves, belt, apron (cosmetic) | M01 M02 M04 M05 M07, apron overlay |
| Leather Armor v1 | leather_tunic, leather_sleeves, leather_gloves, leather_leggings, boots, leather_cap | M12 M05 M04 M06 |
| Chainmail v1 | chain_tunic (hauberk), chain_leggings, chain_coif, leather gloves, boots | M13 M05 M04 |
| Plate Armor v1 | plate_chest, plate_arms (+ pauldrons), plate_gauntlets, plate_leggings (+ knee cops), boots, great_helm (Ludo) | M15 M16 M04 |

Shields and weapons are compatible with every family: they are rigid on the hand bones and have their own layers (`weapon`, `shield`), shown on the walk test, the chainmail and the plate outfits.

## 4. Neutral materials and recolour masks

Everything is rendered first in the **neutral reference materials** from the bible (§4.1):

| Kind | Reference | Pattern (value only, never hue) |
|---|---|---|
| metal | iron `#8e8f8a` | hammered noise; mail = fine ring texture; plate = horizontal lames |
| leather | regular hide `#9a6a40` | grain noise |
| cloth | undyed linen `#c8bca0` | weave noise |
| wood | pine (`SF.WOOD.pine`, from the Ludo shield texture) | texture |
| fixed | straps `#4a3322`, brass `#b08d3c`, arming-coat hem `#7d7264` | never recoloured |

Mask rules, per piece:

- R = primary, G = secondary, B = fixed.
- At most two recolourable channels per piece, one material kind each. `test_armor_sets.py` enforces this.
- Every opaque mask pixel belongs to exactly one channel. EEVEE filters the mask pass like the colour pass, so pixels where two parts meet come out blended. `armor_stage1.py` snaps them to the larger share (bible rule 1) before checking and after packing.
- Each piece's channel kinds are in its manifest (`pieces[].channels`, for example `{"primary": "leather", "fixed": "fixed"}`), so `SF.GEAR` knows which item material fills which channel.
- Recolour = the target colour divided by the reference colour, multiplied into the painted pixel. A piece painted in its reference keeps its shading, and the reference itself leaves the paint unchanged. `poc_walk/poc_walk_recolour.png` shows it with neutral, thick hide + bronze + oak, wolf + shadow iron, and dragon + valorite + yew.

Per-family channels follow bible §4.3:

- **Cloth:** R dye, B laces.
- **Leather:** R hide, B buckles and laces.
- **Chain:** R metal, B hem.
- **Plate:** R metal, B straps.
- **Belt:** R hide, G metal buckle.
- **Shield:** R wood, G metal.
- **Sword:** R blade, B grip wrap.

## 5. The walk test (proof of concept)

`assets/art/blender/armor-stage1/v0.1.0/poc_walk/` holds:

- the base body, the leather chest piece, the great helm, the longsword and the heater shield, each on its own sheet with its own mask (`pack/<layer>/Walk.png`, `.mask.png`), 8 frames × 8 directions;
- `poc_walk_walk_layered.gif`: the layers stacked again in all 8 directions;
- `poc_walk_exploded.png`: each layer alone next to the stack;
- `poc_walk_masks.png`, `poc_walk_recolour.png`;
- `poc_walk_layer_check.json` / `.png` and `pack/manifest.json`, which includes `z_by_dir`, `z_by_frame` and the pieces.

The other five outfits have the same files in their own folders.

## 6. Results of the checks

Second run, Blender 5.3 on the owner's PC: 18.5 minutes for all six outfits, Walk, 8 frames × 8 directions (`run_log.txt`, `summary.json`). Every outfit builds and renders, and `layer_check` passes on all six.

"Wrong layer on top" is the share of figure pixels where stacking the separate layers puts a different layer in front than the combined render does. It is given for one fixed draw order and for one order per direction (`z_by_dir`), as a mean over the 8 directions.

| Outfit | Layers | Masks impure | Anchor (world origin, px) | Wrong on top: fixed order | per direction | per-pixel depth | Shading diff | sf_pack |
|---|---|---|---|---|---|---|---|---|
| poc_walk | 5 | 0 | 63.99, 106.00 in all 8 | 2.0 % | 2.1 % | 0.000 % | 0.6 % | body bob only |
| common_clothes | 6 | 0 | same | 6.6 % | 3.0 % | 0.000 % | 1.0 % | body bob only |
| work_clothes | 7 | 0 | same | 10.6 % | 3.6 % | 0.000 % | 1.5 % | body bob only |
| leather | 9 | 0 | same | 3.8 % | 3.6 % | 0.000 % | 1.6 % | body bob only |
| chainmail | 9 | 0 | same | 4.9 % | 5.5 % | 0.000 % | 1.7 % | body bob only |
| plate | 11 | 0 | same | 14.7 % | 7.7 % | 0.000 % | 0.9 % | body bob only |

What the table shows:

- **Alignment:** every layer lands on the same anchor in every direction and frame (0.01 px off). Layer sync, meaning a layer lagging the armature, is at most 0.23 % of pixels, at edges.
- **Masks:** pure after the snap (bible rule 1). Between 13 and 40 thousand edge pixels were snapped per outfit.
- **Occlusion:** a **per-pixel depth composite reproduces the combined render exactly** (0.000 % in every direction of every outfit). Plain stacking does not:
  - The errors sit where a swinging hand or forearm passes in front of the torso in some frames and behind it in others, where the legs cross, and around plate's pauldrons.
  - An order per frame (`z_by_frame`, solved from the depth passes) helped where the per-direction order is worst: chainmail NW 22 % → 9 %, leather N 20 % → 13 %, the walk test NW 14 % → 5 %. It made plate worse in W, N and NE (for example W 9 % → 17 %), because a single order cannot express "arm in front of the chest at the top, behind it at the hip".
  - Those per-frame numbers use a simpler pixel count than `layer_check` (edge pixels included), so compare them only with each other.
- **Shading:** about 1 % of pixels differ in colour between the stack and the combined render, from soft lighting differences, with shadows off.
- **sf_pack:** the only problem is on the body sheet, the same in every outfit. The top of the head moves 4 px in S and SE (the check allows 3). That is the bob of Ludo's `walk_forward` clip, not the armour.
- **Look:** neutral materials read as linen, hide and iron at 72 px, and the recolour demo keeps the shading for every material set. The great helm, sword and shield sit on the head and hands in all 8 directions (`*_exploded.png`, `*_walk_layered.gif`).

Fixes between the first and second run:

- Limb segments now run joint to joint. glTF bones have made-up tails, so in the first run sleeves, gloves and plate arms were cut short.
- Metallic is scaled down, because sf_render's scene has no environment to reflect. In the first run the helm rendered as a black ball.
- Masks are snapped to their dominant channel.
- The per-frame draw order was added.

## 7. Technical limits (read before mass production)

1. **Draw order is the big one.** Stacking the layers, even with one order per direction, puts the wrong layer on top on 2 to 8 % of pixels (15 % for plate with one fixed order). Per-pixel depth is exact. Choices for the game integration:
   - (a) ship a depth sprite per layer (16-bit, already rendered with `--depth`) and composite each outfit once per change into a cache. This is exact. **Recommended.**
   - (b) split the near and far arm, glove and held item into their own layers, as the bible's §3.3 already anticipates.
   - (c) accept the per-direction order and its 3 to 8 % at the edges.
   
   This is a decision for the game side before mass production, because it changes what every piece ships with.
2. **Skinned shells are tight.** A piece cut from the body follows the body plus an offset, so it never hangs loose. Hip-length tunics, leggings, boots, gloves, caps and hauberks work. Robes, surcoats, long cloaks and skirts (bible masters M08 to M10) need extra skirt or cape bones, or a cloth bake. The hauberk's skirt stretches between the legs, and the cloak shows through gaps between the body and the arms when seen from the front.
3. **Plate is v1:** skinned shells with rigid pauldrons and knee cops. The bible's M15 wants rigid plates per bone, which bend nowhere. That is a hand-modelled v2 in Blender, and it would also cut plate's ordering errors.
4. **The Hero mesh has shorts and hair baked in.** Hair cannot be switched off under a closed helm: the helm simply covers it. A coif or cap can clip long hair, and the female base's bun is part of her body mesh. Separate hair needs the hair cut off the body mesh in Blender. That is a one-time job per base.
5. **The female base is untested here.** The configs measure their levels on whatever rig they get, so the same sets should build on her. Her fit pass (narrower shoulders, shaped breastplate, bible §3.5) has not been done.
6. **Body head bob of 4 px** in S and SE comes from Ludo's `walk_forward` clip. Either raise sf_pack's walk tolerance, or smooth the root motion when the clip is imported. The armour is unaffected.
7. **Only Walk was rendered.** The other male clips from stage 2 (idle, run, ready, slash, cast, hit, death) need no credits: about 2 to 3.5 minutes per outfit per action on the 4090.
8. **Ludo items have one baked texture.** Their mask channels come from a colour split (grip wrap, wood face, rim). Each new item needs its rule checked, and items with mixed colours on one surface will not split cleanly.
9. **Size.** Six outfits × one action is 14 MB of PNG. Mass production should ship per-piece sheets, not outfits, and probably WebP: about 40 master meshes × 8 clips × 2 bodies.
10. **Not in the game.** Which contract the game uses (128×128 here, or the world rig's 112×100) and the `SF.GEAR` hookup are game-integration work. Nothing here touches game code or saves.

## 8. Next steps and cost

Everything below can be done **without Ludo credits**:

1. Choose the occlusion approach (limit 1).
2. Render the 7 other clips for these sets.
3. Fit the female base.
4. Cut hair off both bases.
5. Hand-model plate v2 and the robe, surcoat and cloak masters with skirt and cape bones.

Optional Ludo spend, not approved: more rigid props for M16 and M17 and weapons at 4.5 credits each (0.5 concept + 4 model, stage 2 prices). For example, four helmets (bascinet, open, norse, closed), three shields (buckler is done; wooden, metal, kite) and five weapons make **12 items ≈ 54 credits** of the 928.51 left. Price it with `tools/art-pipeline/ludo_cost.py` and ask the owner before generating.

## 9. Stage 1b: depth occlusion, every clip, the female base (2026-11-28)

Decided on the owner's standing instruction to take the recommended option: **layers are composited per pixel by depth**. This was limit 1, option (a).

- **Depth sheets.** Every layer and action now ships `pack/<layer>/<Action>.depth.png` next to its colour and mask sheets: 16-bit greyscale on the same grid, the largest value in front.
- **Format and reference compositor.** The manifest says `"occlusion": "depth"` and describes the format. `depth_composite` in `tools/art-pipeline/armor_stage1.py` is the reference compositor for the game integration. Every preview now uses it, including the outline pixels sf_pack adds.
- **Draw orders kept.** `z_by_dir` and `z_by_frame` stay in the manifest for comparison only. A per-pixel depth composite is exact (0.000 % in every direction of every outfit and of both bodies). No fixed order gets there.

Third run (Blender 5.3, 4090), 38 minutes in total:

| Step | Time | Result |
|---|---|---|
| Walk test with all 8 male clips (Walk, Idle, Run, Ready, Slash1h, Cast1h, Hit, Death), `--actions all` | 12.6 min | `layer_check` passes. 40 depth sheets. `poc_walk/poc_walk_actions.png` shows every clip in SW with all layers following the body |
| The 5 sets again, with depth | 17.6 min | all `layer_check` pass, depth sheets for every layer |
| Female base, `--base female`: walk test, leather, common clothes | 7.7 min | every piece built on the first try (the levels are measured on her rig), `layer_check` passes, depth 0.000 %. Results in `v0.1.0/female/` |

Known, not armour problems:

- **sf_pack body checks.** sf_pack applies its walk-cycle checks (feet back on the anchor, steady head) to every action. They flag Slash1h, Cast1h, Hit and Death, which legitimately move the head, and Idle, whose feet sit about 7 px under the anchor. The female walk bobs 4 px in W.
  - These checks need per-action limits in `sf_pack.py`.
  - The Idle foot offset needs a look when the clip is imported.
- **Ready clip.** The combat-ready pose holds the sword through the helmet. The sword fit is made for walking. Combat clips need a grip pose, or a second fit per clip.
- **Death clip.** (Fixed: Death and Hit now have their own 192 px cell, see README vNEXT.) The corpse slides out of the 128 px cell. The orc pilot fixed the same thing with a back-drift and a larger cell.
- **Female fit.** It runs, but it is a straight cut of her mesh: no narrower shoulders and no shaped breastplate yet. Her hair bun is still part of the body mesh (bible §3.5).

Size: 31 MB of PNG for the published results. Mass production should keep only the per-piece sheets and move to WebP (limit 9).

## Stage 1c: weapon clips

The stage 2 Ludo clips are generic motion capture. The hands are open, Ready is a boxing guard and Walk swings the arms, so a
held weapon (the war mace first) flops around. Classic-style weapon play needs its own clips.

- **How a clip is made.** Ludo createAnimation (0.5 credits, with `right_hand: grip`), then animate3DModelPreset onto the
  male base (0.5 credits), then `import_ludo_base.py --anim-glb`.
- **One clip serves everyone.** All bodies share one rig, so each clip works for every armour set and every human NPC.
- **Blender does the free part.** It aims the weapon (the `aim` field in `ludo_items`), corrects the grip and pins the feet.

| Mode | Clips |
|---|---|
| Peace | idle with the weapon held low, walk, run |
| War mode | stance idle, stance walk, stance run |
| Attacks | 1-hand overhead bash, 1-hand slash, 1-hand thrust, 2-hand overhead, polearm thrust, bow shot, crossbow shot |
| Defence | block |
| Paperdoll | paperdoll pose (a still) |

That makes 14 moving clips. With 2 versions of each to pick from, it comes to about 21 credits. It needs the owner's OK
before any spending. Hit, Death and Cast1h stay as they are.

## Stage 1d: dressed figures

The owner's verdict on the stage 1 look, 2026-11-28, was "thats look crap". Garments cut from the bare body and pushed out
have no folds, seams or painted detail.

The new route is `blender/fit_ludo_outfit.py`:

1. Ludo redraws the male base wearing a whole set (create3DModelImage with the base concept as the image).
2. create3DModel turns that drawing into a rigged prop model.
3. The script moves the result onto the master skeleton, drops the faces that are still bare skin, and cuts the rest into
   slots (chest, arms, hands, legs, feet, hair) by their dominant joint, keeping Ludo's texture.

Each set costs about 5.5 credits. The owner approved up to 50 credits for the look fix.
