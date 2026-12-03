# GM equipment and graphics programme: Stage 0 register, gap list and stage prompts

2026-12-02. Baseline: main `f8246c1` (v0.116). Source audit: branch `origin/qa/gm-equipment-v0115-20261202`, files `docs/qa/GM_EQUIPMENT_GRAPHICS_QA_V0115_2026-12-02.md` and `docs/qa/GM_EQUIPMENT_COVERAGE_V0115_2026-12-02.csv` (read them with `git show`). Stage 0 is docs only: no game code changed, no Ludo spend, no multiplayer, no deployment.

Owner brief: complete, authentic UO-style equipment. Every equipped piece visible in its layer, in the right material colour, with the right weapon silhouette, in backpack, paperdoll and world alike. Keep balance unless a demonstrated defect needs a change. Do not generate sprite sets per material.

## 1. Overlap check (verified against GitHub on 2026-12-02 22:15 UTC)

| Item | State | Verdict |
|---|---|---|
| PR #125 (v0.90, GM spawns keep quality and material, UO-style names) | Open, not merged, last updated 2026-11-30. Based on v0.97-era `94d9134`; GitHub says dirty; it conflicts with main in `src/gm.js` and `src/head.html` and its build file rename would delete v0.116. Own diff is small: `src/equipment.js` (non-family branch of `EQ.make`, `SF.itemName`/`EQ.fullName`), `src/gm.js` (`GM.lastItem`, confirmation message), `src/rules.js` (`SF.qualityPrefix`, `SF.namePrefix`, `SF.capName`), `src/game.js` 4 lines, three smoke tests, one rules test. | **Do not merge or rebase it.** Main still has the bare non-family path (`EQ.make` returns only `cond/maxc/omax/origin`), so GM-001 is still open on main. Stage 1 re-applies #125's idea as one fresh PR from current main and closes #125 with a link. Its naming change (iron unprefixed, quality in `SF.itemName`) alters item names everywhere and touches three smoke tests; keep it only if Stage 1 re-runs those tests green. |
| PR #156 (per-piece armour layers, v0.106) | Open, not merged (the project memory line "per-piece armour #156 done" is wrong). 1 commit, conflicts with main only in `tools/sprites3d/sf_render.py`. Adds 1,040 `piece_<set>_<slot>` sheets, `h3Pieces()`, `h3Stack()`. | **Superseded by #170.** Close #156 once #170 merges. |
| PR #170 (robe, tabard, cloak, buckler; contains #156 plus a merge of main) | Open, in the merge queue. `git merge-tree` against main f8246c1 shows no content conflicts; GitHub reports "dirty", most likely only the build file (`Shardfall_v0.115.html`) that the queue renames at merge. Touches `src/game.js`, `src/hero3d-art.js`, `tools/art-pipeline/*`, `tools/sprites3d/sf_render.py`, `tests/hero3d-smoke/run.py`, README. | **Stage 2 must start after #170 merges.** It owns the area Stage 2 will rework (`h3Pieces`, `h3Stack`, `h3Outfit`). Do not start Stages 2 to 4 before the merge. |
| Thread "Model missing gear pieces in Blender" (now stopped) | Early work is on branch `claude/project-thread-wdfm9x` (based on #170, one WIP commit `e2b66df`, no PR): `tools/art-pipeline/blender/make_gear_piece.py` (gorgets, chain coif, leather and cloth caps, belt) plus gear job types in `build_hero3d.py` and `configs/hero3d_v1.json`. Only test renders exist: the belt looked right, the coif covered too much face. Nothing is rendered into sheets or wired into the game; jewellery and clothing tint were not started. | **Stage 3a starts from this branch** (after #170 merges, merge or rebase it onto main; do not redo the script). Fix the coif face opening first. Pieces are marked "in flight" below. |
| Other open PRs touching GM or equipment | None found in the open list (#151-#172). #158 (online death look) and the QA PRs touch other files. | No clash seen. |

Ordering rule for the stages: merge #170 and the Blender-pieces PR first; Stage 1 (GM code, no art) can run now in parallel with them because it only touches `src/gm.js`, `src/equipment.js`, `src/rules.js` and tests.

## 2. Finding register

Status key: **OPEN** = confirmed still true on main f8246c1; **AUDIT** = taken from the audit, not re-verified here (needs the browser in Stage 6); **IN FLIGHT** = a PR or thread covers part of it; **DONE** = nothing found open.

| ID | Sev | Finding | Status on main | Covered by | Stage |
|---|---|---|---|---|---|
| GM-001 | P1 | Weapons and shields outside the gear families lose material and quality when GM-spawned (894 of 1,341 weapon tests asked for non-normal quality, got normal; 1,098 material mismatches). | OPEN, verified: `EQ.make` non-family branch in `src/equipment.js` returns bare fields. | #125 (stale, re-apply) | 1 |
| GM-002a | P2 | Shortbow, crossbow, heavy crossbow, buckler have no primary material although made of wood; woods not offered. | AUDIT (`gmMats` supports wood only when `d.prim==='wood'`). | none | 1 |
| GM-002b | P2 | Four weapon-tools (hatchet, pickaxe, knife, crook) have no material and ignore quality. Decide: intentional, then hide the irrelevant GM options. | AUDIT | none | 1 |
| GM-002c | P2 | Five studded pieces have a secondary metal (rivets) but GM never passes `sec`, always iron. | OPEN, verified: `gmGive` passes only `material` and `quality`. | none | 1 |
| GM-002d | P2 | Global material selector silently falls back when the choice does not fit the item. | AUDIT | none | 1 |
| GM-003 | P1 | World sprites ignore material and quality: `h3Weapon` and `h3Sheet` key by id/model only; no material channel in `h3Pieces`/`h3Sheet`/overlays; `h3Set` aliases ring/chain, leather/studded/bone; dragon unmapped; neck omitted; feet follow leggings not boots. | OPEN, verified (no material code in `src/game.js` h3 functions; no `piece_` sheets on main). | #156/#170 give slot independence only | 2 |
| GM-004 | P2 | 34 weapons have no world model of their own and render as another weapon (15 own models: 12 weapons + 3 tools). Warmace already uses the war mace model, so is fine. | OPEN, verified: 15 `weapon_*` sheet folders in `hero3d/v1.0.0`. | none | 3 |
| GM-005 | P2 | Armour/shield world art gaps: cloth cap, leather cap, chain coif, bone helm, dragon helm, gorgets, dragon chest (draws common clothes), bone/studded draw leather, ringmail draws chain. Buckler: now drawn as wooden shield. Robe, tabard, cloak: now drawn. | IN FLIGHT: robe/tabard/cloak/buckler in #170; gorget, coif, caps, belts, jewellery in the Blender thread; bone/dragon still need Ludo. | #170, Blender thread | 3 |
| GM-006 | P2 | Bag and paperdoll: non-family weapons skip the family bag tint/chip wrapper, so a coloured weapon looks identical in the bag; 5 armour pieces show a glyph; 32 weapons use alias tiles; painted paperdoll art for 7/45 weapons only; no art for ring/bracelet/necklace, buckler, shirt/trousers/tabard/shoes; gear doll never draws neck/tunic/jewellery. | AUDIT | none | 4 |
| GM-007 | P2 | Tooltip: shows no Poor (-4); `compareLines` uses only the base weapon range, so normal iron vs exceptional valorite shows no delta. Non-family `EQ.value` ignores material/quality. | AUDIT | none | 4 (shared damage helper in 1) |
| GM-008 | P2 design | "Whole set" is by family: plate set has no helmet; "Helmets" set gives mutually exclusive helmets. | AUDIT | none | 1 (design decision, ask Asmax if it changes meaning) |
| NEW-S0-1 | P3 | #125 is stale; its naming change alters `SF.itemName` globally. | OPEN | n/a | 1 |
| NEW-S0-2 | P3 | Project memory says #156 is done; it is not merged. | Fixed in team memory this stage. | n/a | n/a |

Not a defect (recorded so nobody "fixes" it): fists are not an inventory item; no jewellery stats in V1 is intentional; the manifest weapon overlay covers six clips by design (Stage 3 must still decide hide or show for cast, hit and death); armour material tables and quality multipliers are balance and stay as they are.

## 3. Coverage gap list

Counts come from the coverage CSV (102 gear ids) and the files on main. "Own" means a dedicated sprite sheet, "alias" means another item's art stands in.

**Weapons (49 combat ids).** World model: 15 own (dagger, longsword for sword, war hammer, glaive, shortbow, crossbow, heavy crossbow, battle axe, war mace for mace and warmace, war axe, kryss, spear, plus hatchet, pickaxe, knife), 34 alias or reuse. Missing, grouped with the cheapest method (see section 5):
- Swords: broadsword, vikingsword, katana, scimitar, cutlass, boneharvester, crescentblade. 
- Axes: axe, doubleaxe, executionersaxe, largebattleaxe, twohandedaxe.
- Polearms and spears: bardiche, scythe, warfork, shortspear, pike, lance, doublestaff.
- Blunt and staves: club, maul, hammerpick, scepter, tetsubo, blackstaff, gnarledstaff, quarterstaff, crook.
- Ranged: compositebow, repeatingcrossbow.
- Small blades: sai, cleaver, butcherknife.
Bag tile: 13 own, 32 alias. Painted paperdoll art: 7 of 45 (sword, hammer, waraxe, mace, spear, shortbow, crossbow).

**Armour (41 ids, 7 families plus helmets).**
- Head: drawn today: bascinet, open, norse, closed, plate (great helm borrows plate helm). No overlay: cloth cap, leather cap, chain coif, bone helm, dragon helm. In flight (Blender thread): coif, caps. Needs Ludo or a Blender sculpt: bone helm, dragon helm.
- Neck: three gorgets (leather, studded, plate) have no render and no painted icon. In flight.
- Chest, arms, hands, legs, feet: per piece in #156/#170 for common, work, leather, chain, plate sets. Bone and studded draw as leather, ringmail as chain, dragon unmapped. Needs: own look or an agreed, documented reuse.
- Shields (5): wooden, metal, kite, heater draw; buckler draws the wooden model (#170). No buckler painted paperdoll art.
- Clothing (8): robe, cloak, tabard drawn from #170 (robe tinted). Shirt, trousers colour, shoes, belt: no layer. Boots: feet follow leggings, not boots. In flight: belts, clothing tint.
- Jewellery (3): ring, bracelet, necklace: no world, bag or paperdoll art. In flight (Blender thread).

**Cross-cutting.**
- Male and female: both bodies exist for all current sheets; every new asset needs both. Verify each in Stage 6, not by file listing.
- Eight directions and clips: base sheets have 14 clips by 8 directions. Weapon overlays cover six clips. Stage 2 and 3 must state which clips each overlay type (weapon, shield, helm, piece, cloak) draws and test alignment per clip.
- Material masks: there is no per-material channel in the h3 renderer today. The paperdoll gear renderer has recolour masks for the painted set, the 3D sheets do not. Stage 2 designs the shared mask channels.
- Secondary material: studded rivets only; `sec` is stored and priced but never drawn or set by GM.
- Icon, paperdoll, world consistency: three separate lookups (bag atlas, `GEAR.ART`, h3 sheets) with three alias tables. Stage 4 needs one table that says, per id, which asset each of the three uses and whether it is own, alias or missing.

## 4. Test baseline for later stages

Audit executed: 2,589 isolated spawn/equip tests plus 516 quantity checks, no browser. Not yet run by anyone: real browser, GM window via UI events, screenshots, contact sheets, 8 directions, save/reload. That is Stage 6 and partly Stage 1 (use `tests/gm-smoke/run.py` with an equipment matrix). Every stage must state which of its checks ran in a real browser.

## 5. Ludo credit estimate (nothing spent; ask Asmax before any spend)

Account on 2026-12-02: 346.51 credits (Pro, auto top-up off). Prices from `docs/art/WEAPON_ROSTER_PLAN.md`: 4.5 credits per prop model (image 0.5 plus model 4). Methods: V variant of an existing model (0), B Blender build (0), L Ludo model.

Weapons, 34 missing:
- V (0 credits, 9): broadsword, axe, twohandedaxe, shortspear, pike, lance, boneharvester, sai, compositebow, repeatingcrossbow, crescentblade. 
- B (0 credits, 8): club, maul, tetsubo, scepter, blackstaff, quarterstaff, doublestaff, plus a straight cloned pole for any staff.
- L (15 models, 67.5 credits): vikingsword, katana, scimitar, cutlass, doubleaxe, executionersaxe, largebattleaxe, bardiche, scythe, warfork, hammerpick, gnarledstaff, crook, cleaver, butcherknife.
Armour (optional): bone and dragon sets (helm, chest, arms, gloves, legs share one model per set): 2 sets at 4.5 to 9 credits each, so 9 to 18. Skip if Blender sculpts them.
Jewellery, gorgets, coif, caps, belts: Blender, 0 credits.

**Stage 3 maximum: about 86 credits, 67.5 of them weapons.** Recommended: Stage 3a does every 0-credit item first; Stage 3b asks Asmax for approval of the exact L list before generating, and checks `docs/art/bestiary2/ludo_ledger.tsv` and the gear ledgers first so nothing is bought twice. Alias is acceptable and documented for items Asmax accepts as "reuse".

## 6. Stage prompts (self-contained; one thread and one PR each)

Common rules for every stage: read `CLAUDE.md` and `AGENTS.md`; the repo wins. Branch from current `main`; one PR; rebuild under `main`'s version with `./build.sh <current>` and head the README section `## vNEXT: title`; do not choose the version. Run the checks relevant to your files, open the PR, trigger CI once and STOP (the Haiku merge-queue thread owns CI waiting and merging). No multiplayer work, no deployment, no hand edits to generated HTML (edit `src/`, rebuild). Never spend Ludo credits without Asmax's written yes. Keep balance unchanged unless you demonstrate a defect with numbers. Use only the game's own names. Read the audit and register first: `git show origin/qa/gm-equipment-v0115-20261202:docs/qa/GM_EQUIPMENT_GRAPHICS_QA_V0115_2026-12-02.md` and `docs/qa/GM_EQUIPMENT_REGISTER_2026-12-02.md`.

### Stage 1: GM spawning, materials, qualities, secondary materials (Sonnet Medium)
Start now; it needs no art. Fixes GM-001, GM-002a-d, GM-008, NEW-S0-1.
1. Check #125 is still open and unmerged; do not rebase it. From current main, re-apply its fix: make `EQ.make` in `src/equipment.js` give weapons and shields outside the gear families their material, quality, durability, weight (`kgMul`) and name, as a crafted piece gets them (see `EQ.fields` for armour). Add `GM.lastItem` so the confirmation names the real item. Re-implement `SF.itemName` prefixes only if all three smoke tests pass and the change is documented; otherwise leave names as main has them and add quality to the GM label only. Close #125 with a comment linking your PR.
2. Declare primary wood for shortbow, crossbow, heavycrossbow and buckler if crafting recipes use wood (check `src/rules.js` recipes and `src/crafting`); apply the same woods as composite and repeating crossbows. Decide the four weapon-tools (hatchet, pickaxe, knife, crook): if material stays fixed, hide the material and quality controls for them in the GM window rather than silently ignoring them.
3. GM window: pass an independent secondary metal for pieces with `d.sec` (studded). Show a note when the selected material does not fit an item instead of silently falling back.
4. Whole sets: decide between family batch and curated suit; implement a clearly named "full suit" (include the helmet) and show contents, test overflow to ground and save/load. If the meaning of an existing button changes, ask Asmax with a decision card first.
5. Tests: extend `tests/gm-smoke/run.py` and `tests/equipment.test.js`: every gear id by every supported primary material by 3 qualities, spawn then equip, compare durability, weight, protection or raw damage with a crafted piece; 8 hides by 10 metals by 3 qualities for studded; save, reload, compare. Report the number of combinations run. State that the combinations ran in isolated JS or in a browser.
Out of scope: any sprite or icon work.

### Stage 2: Shared material mask and layering architecture (Opus Medium)
Start only after #170 is merged (check). The WIP gear branch does not block it, but Stage 2 must define mask-friendly output for it. Fixes GM-003.
Goal: one render path in which any worn piece (armour piece, weapon, shield, helm, cloak, clothing, secondary parts) is drawn with a material colour and quality tint taken from the item, without generating per-material sheets. Design first in `docs/art/EQUIPMENT_MATERIAL_MASKS.md`, then implement.
- Read `src/game.js` (`h3Outfit`, `h3Pieces`, `h3Stack`, `h3Weapon`, `h3WeaponLook`, `h3Sheet`, `drawPlayer3D`), `src/npc3d.js`, `src/hero3d-art.js`, `tools/art-pipeline/build_hero3d.py`, `configs/hero3d_v1.json`, `docs/art/ARMOR_BIBLE.md`, `docs/equipment/RENDERING.md`, and how `SF.WARDROBE` recolours NPCs by palette band.
- Decide: mask channels (primary, secondary, cloth), whether masks live as extra sheets or as a packed channel in the existing ones, how the recolour is cached per (sheet, material, quality), memory cost (never decode every creature sheet at start; sheets lazy-load), and the occlusion order for stacked pieces. Keep the single outline round the whole figure.
- Material colours must come from the existing material tables (`SF.MAT`, `EQ.METAL_ARMOR`, `EQ.HIDES`, `SF.WOOD`) so GM and crafting agree.
- Map every id in the coverage CSV to a (sheet, mask) pair or to an explicit documented fallback. Fix the wrong aliases: studded, bone, ringmail, dragon, great helm, feet-follow-boots.
- Apply to NPCs through the wardrobe data, not renderer special cases.
- Tests: extend `tests/hero3d-smoke/run.py`: pixel checks that two materials of one id render different palettes with identical alpha; both bodies; 8 directions; a sheet cache test; frame-time check on a full suit.
- If the new masks need re-rendering sheets on Asmax's PC, prepare scripts and a precise handoff; do not bypass the sandbox. Ask Asmax before spending usage on a long render.

### Stage 3: Missing armour and weapon assets (Sonnet Medium; split 3a and 3b)
Start after Stage 2 defines the mask format. Fixes GM-004, GM-005.
- 3a (0 credits): build every V and B weapon in section 5, plus the gear pieces on branch `claude/project-thread-wdfm9x` (gorgets, chain coif, caps, belt: finish, render both bodies and wire them; the coif currently covers too much face) and then jewellery and clothing tint, using `tools/art-pipeline` and the existing Blender import script; geometry only, mask-friendly, no per-material copies. Both bodies, eight directions, correct grip and hand placement per weapon class (one-hand, two-hand, polearm, bow, crossbow). Decide hide or show of overlays in cast, hit and death clips and record it.
- 3b (Ludo): list the 15 L weapons and any bone/dragon armour set with their credit cost (4.5 each) and wait for Asmax's yes before generating. Check the coverage CSV and ledgers first for duplicates; download every result into the repo with a sha256 manifest (links expire after 7 days). Update `docs/art/bestiary2/ludo_ledger.tsv` style ledger.
- Verify that sprites actually load and draw: a screenshot contact sheet of every new item, both bodies, 8 directions, idle, walk and one attack clip, committed under `docs/qa/` or `/mnt/project-files/`. A mapping entry is not done until the contact sheet shows the sprite.

### Stage 4: Inventory icons, paperdoll and tooltip comparisons (Sonnet Medium)
Start after Stage 3a. Fixes GM-006, GM-007.
- Build one table (data, not code branches) of per-id bag icon, paperdoll art and world sheet, each marked own, alias or missing; generate a check that fails on a missing entry that is not on an explicit accepted-exception list.
- Render bag icons for all weapons from the 3D models in Blender (0 credits) where the alias tile is wrong; make the bag tint/chip wrapper apply to non-family weapons so a valorite axe looks different from iron.
- Fill the paperdoll gaps: cloth cap, gloves, gorgets, buckler, shirt, trousers, tabard, shoes, jewellery; make the gear doll draw neck, tunic and jewellery.
- Tooltip: reuse the shared effective-damage calculation (`SF.rawDamage`) including Poor -4, Exceptional +4 and metal bonus; label raw range vs scaled player damage; make `compareLines` show the right delta; agree economy (`EQ.value`) before changing it and ask Asmax if prices change.
- Tests: `tests/ui-smoke`, `tests/backpack-smoke`, and a tooltip unit test for 3 materials by 3 qualities of one weapon. Screenshots of bag, paperdoll and world of the same item side by side.

### Stage 5: GM equipment inspector improvements (Sonnet Medium)
Start after Stage 1. Add to the GM window an inspector for any equipped or bag item: id, material, secondary, quality, durability, weight, effective AR or damage, which bag/paperdoll/world asset it resolves to (own, alias, missing), and a button to equip a full suit, remove all, and cycle material and quality on the equipped item. No gameplay changes; GM rights never go into the save; never commit a GM password. Tests in `tests/gm-smoke` through real UI events on desktop and phone sizes.

### Stage 6: Full browser graphics and mechanics regression (Sonnet Medium)
Run last, after Stages 1 to 5 are merged. Serve the latest build over HTTP, use a disposable test save and the GM window with real UI events. Spawn, equip and screenshot all 49 weapons, all armour, shields, clothing and jewellery, in each supported material and in poor, normal and exceptional quality, both bodies, 8 directions, idle, walk, run, war idle, war walk, attack, cast, hit and death. Mixed sets, one-hand and two-hand with shield, low strength, durability loss and breaking, weapon switching, save and reload. Verify each image loads, has the right dimensions and real alpha, frame alignment and palette pixels; produce contact sheets per family and for all weapons. Compare stats against crafted items. Report only what ran. File defects as a register with severity; fix only trivial ones, open follow-ups for the rest. Docs and screenshots PR; no balance changes.

## 7. Dependencies and order

#170 merges. Stage 1 can start at once. Then Stage 2, then 3a, then 4 and 5 in parallel (if the 4-thread limit allows), then 3b after Asmax's Ludo approval, then Stage 6. Max four work threads at once and one Haiku merge thread, per the project limits.
