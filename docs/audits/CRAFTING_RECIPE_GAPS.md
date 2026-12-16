# Crafting: recipe and production-route gaps (CRAFT-01)

Source: `docs/crafting/manifests/items.json` (every one of the 386 runtime items, its recipes, NPC sellers and other routes), from
`node tools/crafting/registry.js` on `main` `411859c` (v0.311). "Route" evidence for loot, gathering and quests is a string
mention in the exported world data or the gathering code: it proves the item can appear there, not how often.

## 1. The audit's missing list, checked against the whole runtime

Every item the independent audit named is still without a recipe after all modules and dynamic registrations ran.

| Item | Exists | Recipe | How players get it today | Verdict |
|---|---|---|---|---|
| Battle axe, kryss, spear, mace, war axe | yes | none | smith/weaponsmith shops, loot | **Documented choice** in `src/rules.js` ("stay shop and loot weapons, as since v0.30"). Owner principle 6 overrides it: give them recipes (CRAFT-05) |
| Glaive, war hammer (`hammer`) | yes | none | shops, loot | **Missing, undocumented**: not in the v0.30 exception list. CRAFT-05 |
| Pickaxe, hatchet, smith tongs, sewing kit, skinning knife, fishing rod | yes | none | NPC shops (4–8 sellers each), quests | **Missing and required** (principle 6): CRAFT-04 designs, CRAFT-08 builds (tinkering) |
| Smithing hammer | **no item** | — | — | Smithing uses tongs only. CRAFT-04 decides: keep tongs as the one smithing tool (recommended, no new micromanagement) |
| Empty vial | yes | none | 6 shop roles | Missing. Glassmaking is after the era. Options for CRAFT-09: keep NPC vials as a listed essential (recommended for launch), or let Tinkering make them |
| Cloth | yes | none | 4 shop roles, loot | **Missing chain**: no wool, cotton, flax, thread, spinning wheel or loom anywhere (CRAFT-06) |
| Blank scroll, blank map | yes | none | mage; outfitter, provisioner | Missing: paper chain (CRAFT-11) |
| Spellbook, book | yes | none | mage, apothecary, tailor | Missing (Inscription, CRAFT-11) |
| Reed lute (instrument) | yes | none | musician, provisioner | Missing (Carpentry, CRAFT-07) |
| Bedroll | yes | none | outfitter, provisioner | Missing (Tailoring, CRAFT-06) |
| Dye tub | yes | none | tailor | Missing (Carpentry or Tinkering, CRAFT-06) |
| Key (blank) | yes | only as the lockbox's by-product | quests | Missing as its own recipe (Tinkering, CRAFT-08) |
| Stamina and mana tonics | yes | none | apothecary | Missing (Alchemy, CRAFT-09) |
| Scissors, saw, drawknife, mortar and pestle, shovel | **no items** | — | — | Not in the game. The game uses one knife for wood, bow and some tinker work, tongs for metal and tinker work. CRAFT-04 decides which (if any) to add; each new tool must pay for itself in recurring demand |

## 2. Other items with no production route

From `items.json` (`noProductionRoute`), grouped. Raw resources (ore, logs, hides, reagents, fish, meat, sinew, silk, dragon scale)
are gathered, which is their intended route, and are not listed.

| Group | Items | Intended route |
|---|---|---|
| Old one-piece armour and vest | `clothvest`, `leather`, `chain`, `plate`, `garment`, `journal` | Legacy items kept for old saves; no route needed (mark `legacy` in CRAFT-03's profiles) |
| Trade goods | 6 `tg_*` | Bought from their home keeper by design (TOWN_TRADE.md); could later be made by players (CRAFT-16 option) |
| Rares, deeds, bank note, vendor contract, work order, ship deeds | 19 rares, house/ship deeds, `bank_note`, `vendor_contract`, `work_order` | Intentional exceptions (special acquisition) |
| Dye pots | 21 `dye_pot_*` | NPC and work-order rewards by design; a Tailoring/Alchemy dye recipe is an option for CRAFT-06 |
| Food | `travelloaf`, `softcheese`, raw fish species | Cooking (bread, cheese need a farming or dairy input the game lacks): CRAFT-12 |
| Magic | `wand`, `rune` | Loot (wand, UOR-7); `rune` is a magic shop good (Inscription could make blank runes, CRAFT-11) |
| Tools | `disguise_kit`, `survey_rod` | Disguise kit: Tailoring (CRAFT-06); surveyor's rod: architect only (intentional) |
| Metal | `bellshard` | Loot only, and the **only** input for the top two Tinkering recipes (spyglass, clockwork): see the economy audit, progression |

## 3. Professions with thin catalogues

| Skill | Recipes | Comment |
|---|---:|---|
| Alchemy | 8 | No heal/cure/stamina/strength/agility/night-sight families in three strengths; `draught` and `greater_draught` only |
| Cooking | 8 | No bread, pies beyond meat pie, drinks, rations |
| Tinkering | 13 (3 furniture) | No tools, no keys, no hinges/gears chain of its own; top recipes need loot-only bell shards |
| Bowcraft | 7 | Shafts, feathers and heads are not intermediate items (arrows take pine + iron shard) |
| Cartography | 4 | Four map sizes, no exploration products |
| Carpentry | 29 (22 furniture) | Furniture has no wood choice or quality; no doors, signs, boats parts, instruments |

## 4. What is not a gap

- Inscription's 64 scrolls and the rune tome are complete for the 8 circles (legacy spells are skipped by design).
- All 10 coloured metals smelt (Mining 65–100) and every metal weapon and metal armour recipe takes every metal.
- Every bow and crossbow has a recipe (the shortbow, crossbows and crook in `src/skills.js`, the rest generated).
