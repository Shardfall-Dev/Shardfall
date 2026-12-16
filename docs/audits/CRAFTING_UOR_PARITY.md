# Crafting: UO Renaissance parity matrix (CRAFT-02, finished)

Reference only: Anniabreen keeps its own names, art and numbers (CLAUDE.md, STANDING_DECISIONS.md). Nothing here copies Ultima Online
art or names into the game. Ideas from after the era are allowed under our own names (owner, 2026-12-13).

## 0. Era line and sources

"The era" is Renaissance, May 2000, to just before Publish 14, as `docs/design/UOR_AUDIT_AND_PLAN.md` fixed it. Columns below
separate **Era** (before that line), **Post-era** (later in the original game, and what the modern UO:R shard added), **Ours**
(an Anniabreen choice) and **Departure** (an era feature we change on purpose).

Sources read for this pass (official uo.com publish notes unless marked community):

- [Publish 1, 23 Nov 1999](https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/1999-2/1999-publish-01-23rd-november/)
- [Publish 5, 27 Apr 2000](https://uo.com/?p=11148)
- [Publish 7, 3 Sept 2000](https://uo.com/?p=11152)
- [Publish 14, 14 Nov 2001](https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/2001-2/2001-publish-14-14th-november/)
- [Publish 16, 2002](https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/2002-2/publish-16-changes-and-bug-fixes-24th-july/) (via UOGuide's summary)
- [Feb 1999 notes](https://uo.com/?p=11119)
- Community, undated and so treated as the modern shard unless a publish note says otherwise: [UOGuide Exceptional](https://uoguide.com/Exceptional), [UOGuide Tools](https://uoguide.com/Tools), [UOGuide Blacksmithy](https://www.uoguide.com/Blacksmithy), [UOGuide Publish 16](https://www.uoguide.com/Publish_16).

Not read: UOGuide's Tinkering and Publish 1 pages (blocked by the site's robots rules). Facts that rest on nothing dated are marked
**unverified** and stay "our choice".

## 1. The verify rows, resolved

| Question | Finding | Source | Consequence |
|---|---|---|---|
| Exceptional on clothing | Yes in the era. Publish 1 (Nov 1999) says Bowcrafters, Carpenters and Tinkers join Blacksmiths and Tailors as makers of exceptional items | P1 | Clothing quality is era-correct, no departure |
| Maker's mark | Era. Grandmasters are prompted whether to add their name to an exceptional item (P1). The "Do not mark / Always mark / Prompt" toggle is Publish 14 | P1, P14 | Our "GM + exceptional + asked" is the era rule; a saved toggle is a later improvement (CRAFT-14) |
| Exceptional on tools | Exceptional tools have more uses (modern guide, undated) | UOGuide Tools, Exceptional | Era status **unverified**; keep it, it matches owner rule 4 (CRAFT-04) |
| Exceptional furniture | Mark only, no other benefit (modern guide) | UOGuide Exceptional | Matches our "mark only" furniture profile |
| Tool uses | Some tools limited, some not; no counts given anywhere read | UOGuide Tools | Era numbers **unverified**; our 100 stays our choice |
| Make last / make N | **Post-era.** Publish 14 adds "Make Last", a "Last 10" list, Make Now, More Info and multi-make (cut cloth, arrows, bolts, boards, meat) | P14 | Ours for launch (owner: no minigames, good usability); CRAFT-14 |
| Crafting gump | Era had a category-and-item gump; P14 replaced it with the "new menu", started by double-clicking the tool, materials pulled automatically | P14 | Station windows stay; auto-pull and make-last are Ours |
| Salvage (smelt gear) | **Post-era.** "Smelt Item" (smiths) and "Unravel Item" (tailors) arrive in Publish 14 | P14 | Previous matrix wrongly called it era. It is Ours (CRAFT-05), with a loss so smelting never beats mining |
| Repair | Smith only for items, added to the menu at P14; era repair was by other means | P14 | Our kits and keeper repair stay Ours |
| Spellbook crafting | No source found that spellbooks were player-made in the era | none | **Unverified**, stays Later; do not claim era parity |
| Rune books | Era. Inscribers could craft rune books from Nov 1999: 8 blank scrolls + a recall scroll + a gate scroll + a rune, 16 runes | P1 | Previous matrix called our rune tome post-era. It is an era feature |
| Jewellery | Tinkering with gems; P14 limits diamond jewellery exploits, so it existed | P14 | Smithed jewellery here is a Departure; moving it to Tinkering with gems is optional (CRAFT-08) |
| Coloured ores and metal armour | Eight coloured ores arrived Feb 1999: smelting needs mining skill, colours don't mix, coloured ingots made **armour and shields but not weapons** | Feb 1999 notes | Weapons by metal are Ours. Armour-rating gains by ore were Sept 2002 (P16) |
| Bulk orders | **Post-era.** Publish 14, blacksmiths only at first; small below 70 skill, large from 70, quantity 10/15/20, normal or exceptional | P14 | Work orders (SBX-3) are Ours; spined/horned/barbed hides and bone armour are Sept 2002 |
| Runic tools | No dated source read; known only from later play | none | Excluded, stays out for power creep reasons |
| Craft delay | P14 sets all crafting skill delays to one second; backpack of 125 items refuses crafting (Dec 2001) | P14 | Cap and delay are ours (`seconds`), see CRAFT-14 |

## 2. By profession

| Profession | In the era | Here (v0.311) | Status | Notes |
|---|---|---|---|---|
| Mining | Coloured ores, mining-skill smelting (Feb 1999) | 10 metals incl. mithril (ours), gates, dungeon ore | Implemented + Ours | Iron smelting is Blacksmithy here (CR-QA-006) |
| Blacksmithy | Weapons, armour, shields; exceptional, mark | 65 recipes | Partial | 7 weapons without recipes (CRAFT-05a); smelt-item is post-era, ours |
| Tailoring | Clothing, leather, studded, bags, bandages; exceptional + mark | 32 recipes | Partial | No bags, pouches, sashes, bedrolls; bone armour is post-era (kept) |
| Textiles | Wool, flax, spinning wheel, loom (as house/town tools) | none, cloth is bought | Missing (required) | CRAFT-06 |
| Carpentry | Furniture, staves, shields, instruments, kegs (P1) | 29 recipes | Partial | No instruments, kegs, doors, signs |
| Lumberjacking | One wood | 7 woods (ours) | Implemented + Ours | Coloured woods are post-era |
| Tinkering | Tools, keys, locks, traps, clocks, sextants, gears, jewellery, potion kegs (P1) | 13 recipes, no tools | Missing (required) | CRAFT-08 |
| Bowcraft | Bows, crossbows, shafts, arrows, bolts, exceptional (P1) | 7 recipes | Partial | No shafts/feathers chain (CRAFT-10) |
| Alchemy | Potion families in strengths, taste identification (P1) | 8 recipes | Partial | CRAFT-09 |
| Inscription | Scrolls, rune books (P1), blank scrolls bought | 64 scrolls + rune tome | Implemented | Buy-back arbitrage (CR-EC-02) |
| Cartography | Maps of four scales, treasure maps (P5 skill gain by difficulty) | 4 maps | Partial | Maps need a use |
| Cooking | Bread, meats, pies | 8 recipes | Partial | CRAFT-12 |
| Fishing, skinning | Era | Fishing, deep sea, hides | Implemented + Ours | Hide kinds post-era |
| Musical instruments | Carpentry/tinkering (era); exceptional 10% effect is modern | NPC only | Missing (required) | CRAFT-07 |
| Boat building | Deeds from shipwrights | Ship deeds (UOR-6) | Implemented | Player-built hulls Later |
| Masonry, glassblowing | Not in the era | none | Excluded for launch | Later |
| Jewellery | Tinkering + gems | Smithed rings/necklaces | Departure | CRAFT-08 may move it |
| House construction | Deeds from architects | Deeds, upkeep, stations | Implemented | |

## 3. By system

| Feature | Era? | Here | Status | Justification / action |
|---|---|---|---|---|
| Exceptional quality | Weapons, armour, clothing, bowcraft, carpentry, tinkering goods (P1) | weapon, shield, armour, clothing | Partial | Owner rule 4 extends it to every product: **Ours** |
| Maker's mark | GM prompt (P1) | GM + exceptional + asked | Implemented | `creatorId` on every quality item |
| Mark toggle | P14 | none | Post-era | Optional UI (CRAFT-14) |
| Coloured-metal armour | Armour and shields only (Feb 1999) | metal armour + weapons | Departure | Weapons by metal: owner's weapon balance v2 keeps gear-gap targets |
| Material choice for tools | none | none | Ours (planned) | CRAFT-04 |
| Tool uses | Limited, numbers unverified | 100 | Implemented | per-material maximums, CRAFT-04 |
| Repairs | smith / deeds | kits + keeper | Implemented + Ours | |
| Salvage | P14 | action to build | Ours | CRAFT-05; loss on return |
| Player vendors | Era | Hired in houses | Implemented | filters later (CRAFT-17) |
| Bulk orders | P14, post-era | Work orders (SBX-3) | Ours | modest rewards; player demand first |
| Runic tools, special woods/hides | post-era | none | Excluded | power creep |
| Crafting gump | Era menu | Station windows | Partial | CRAFT-14 |
| Make last / make N / auto-pull | P14 | batch up to 20 | Partial | Ours; CRAFT-14 |
| Potion kegs | Nov 1999 (P1) | none | Missing (optional) | CRAFT-09 decides |
| Rune books | P1 | rune tome | Implemented | |
| Commissions with escrow | none | SBX-4 | Ours | CRAFT-18 |

## 4. Meaningful departures (justified)

1. **Exceptional everything** (owner principle 4): in the era combat consumables had no quality. Ours get small or prestige-only bonuses (CRAFT-03).
2. **Material tools** (owner principle 5): new; more uses and prestige, never rare-ore power.
3. **Coloured woods and hides, bone armour**: post-era (Sept 2002) but already here; they keep clear uses.
4. **Commissions and purchase orders**: no era counterpart; escrow replaces trust in a full-loot world.
5. **NPC armour as a Poor-quality safety net**: era NPCs sold normal stock; here NPC gear is the floor.
6. **Weapons by metal**: era coloured ingots made armour only; ours make weapons too, inside the gear-gap targets.
7. **Salvage and make-last**: both Publish 14, post-era, wanted for usability and the wasted-ingot problem.
8. **Smithed jewellery**: era jewellery was Tinkering; ours stays with smiths until CRAFT-08 decides.

## 5. Corrections to the first pass

Rune tome is an era feature (P1), not post-era; salvage and make-last are post-era (P14), not era; clothing exceptional and maker's mark are era (P1).

## Appendix: every recipe in `docs/crafting/manifests/recipes.json` (240)

Era calls are by product type, not by number. Weapon and armour stats are never era numbers.

| id | Skill | Category | Era call | Status here | Note |
|---|---|---|---|---|---|
| `ironbar` | blacksmithy | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `ironshard` | blacksmithy | Fittings | Ours | Implemented | fittings chain; era smiths did not make fittings, tinkers made parts |
| `dagger` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `sword` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `strap` | tailoring | — | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `bandage` | tailoring | — | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `shortbow` | bowcraft | — | Era | Implemented | era bowcraft |
| `buckler` | carpentry | — | Era | Implemented | era carpentry weapon or shield (UO smiths made the buckler; our choice) |
| `arrows` | bowcraft | — | Era | Partial | era bowcraft; era ammo came from shafts + feathers, ours from pine + iron shard |
| `draught` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `antidote` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `cinder` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `cookedmeat` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `cookedfish` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `lockpick` | tinkering | — | Era | Implemented | era tinkering product |
| `trapkit` | tinkering | — | Era | Implemented | era tinkering product |
| `repairkit` | tinkering | — | Ours | Implemented | era repair was a smith action, later a deed; kit is ours |
| `venom` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `silkband` | tailoring | — | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `rivets` | blacksmithy | Fittings | Ours | Implemented | fittings chain; era smiths did not make fittings, tinkers made parts |
| `nails` | blacksmithy | Fittings | Ours | Implemented | fittings chain; era smiths did not make fittings, tinkers made parts |
| `hinges` | blacksmithy | Fittings | Ours | Implemented | fittings chain; era smiths did not make fittings, tinkers made parts |
| `smelt_dull_copper` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_shadow_iron` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_copper` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_bronze` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_golden` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_agapite` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_verite` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_valorite` | mining | Smelt | Era | Implemented | coloured ores since Feb 1999; smelting needs the ore skill |
| `smelt_mithril` | mining | Smelt | Ours | Implemented | extra metal, no era counterpart |
| `broadsword` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `vikingsword` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `katana` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `scimitar` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `cutlass` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `boneharvester` | blacksmithy | Weapons | Post-era type | Implemented | name echoes a later-era weapon; our own stats (WEAPON_ROWS) |
| `crescentblade` | blacksmithy | Weapons | Post-era type | Implemented | name echoes a later-era weapon; our own stats (WEAPON_ROWS) |
| `axe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `doubleaxe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `executionersaxe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `largebattleaxe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `twohandedaxe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `bardiche` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `scythe` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `warfork` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `shortspear` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `pike` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `lance` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `doublestaff` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `sai` | blacksmithy | Weapons | Post-era type | Implemented | name echoes a later-era weapon; our own stats (WEAPON_ROWS) |
| `club` | carpentry | Weapons | Era | Implemented | era carpentry |
| `maul` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `warmace` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `hammerpick` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `scepter` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `blackstaff` | carpentry | Weapons | Era | Implemented | era carpentry |
| `gnarledstaff` | carpentry | Weapons | Era | Implemented | era carpentry |
| `quarterstaff` | carpentry | Weapons | Era | Implemented | era carpentry |
| `tetsubo` | blacksmithy | Weapons | Post-era type | Implemented | name echoes a later-era weapon; our own stats (WEAPON_ROWS) |
| `compositebow` | bowcraft | Weapons | Era | Implemented | era bowcraft |
| `repeatingcrossbow` | bowcraft | Weapons | Era | Implemented | era bowcraft |
| `cleaver` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `butcherknife` | blacksmithy | Weapons | Era | Implemented | era weapon type; era coloured ingots never made weapons, ours do (departure 6) |
| `poison_lesser` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `poison_greater` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `poison_deadly` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `greater_draught` | alchemy | — | Era (by effect) | Partial | era potion families in strengths; names ours (CRAFT-09) |
| `fishstew` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `meatpie` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `feast` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `bolts` | bowcraft | — | Era | Partial | era bowcraft; era ammo came from shafts + feathers, ours from pine + iron shard |
| `crossbow` | bowcraft | — | Era | Implemented | era bowcraft |
| `heavycrossbow` | bowcraft | — | Era | Implemented | era bowcraft |
| `lockbox` | tinkering | — | Era | Implemented | era tinkering product |
| `trapbox` | tinkering | — | Era | Implemented | era tinkering product |
| `mappen` | tinkering | — | Era | Implemented | era tool made by tinkers |
| `scribepen` | tinkering | — | Era | Implemented | era tool made by tinkers |
| `sextant` | tinkering | — | Era | Implemented | era tinkering product |
| `spyglass` | tinkering | — | Era | Implemented | era tinkering product |
| `clockwork` | tinkering | — | Era | Implemented | era tinkering product |
| `crook` | carpentry | — | Era | Implemented | era carpentry |
| `map_local` | cartography | Maps | Era | Implemented | era maps; treasure maps separate |
| `map_city` | cartography | Maps | Era | Implemented | era maps; treasure maps separate |
| `map_sea` | cartography | Maps | Era | Implemented | era maps; treasure maps separate |
| `map_world` | cartography | Maps | Era | Implemented | era maps; treasure maps separate |
| `seasteak_seacod` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `seasteak_silverjack` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `seasteak_blackeel` | cooking | — | Era | Partial | era cooking; thin catalogue (CRAFT-12) |
| `cloth_cap` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `shirt` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `trousers` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `cloth_gloves` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `tabard` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `cloak` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `robe` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_cap` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_gloves` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_gorget` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_sleeves` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_leggings` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `leather_tunic` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `shoes` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `boots` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `belt` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `studded_gorget` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `studded_gloves` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `studded_sleeves` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `studded_leggings` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `studded_tunic` | tailoring | Armor | Era | Implemented | era tailoring; exceptional on tailored goods since Nov 1999 |
| `bone_helm` | tailoring | Armor | Post-era | Implemented | tailor-made bone armour appears Sept 2002 (P16) |
| `bone_gloves` | tailoring | Armor | Post-era | Implemented | tailor-made bone armour appears Sept 2002 (P16) |
| `bone_arms` | tailoring | Armor | Post-era | Implemented | tailor-made bone armour appears Sept 2002 (P16) |
| `bone_legs` | tailoring | Armor | Post-era | Implemented | tailor-made bone armour appears Sept 2002 (P16) |
| `bone_chest` | tailoring | Armor | Post-era | Implemented | tailor-made bone armour appears Sept 2002 (P16) |
| `ringmail_gloves` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `ringmail_sleeves` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `ringmail_leggings` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `ringmail_tunic` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `chain_coif` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `chain_leggings` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `chain_tunic` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_gorget` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_gauntlets` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_arms` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_leggings` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_chest` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `bascinet` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `open_helm` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `norse_helm` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `closed_helm` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `plate_helm` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `great_helm` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `metal_shield` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `kite_shield` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `heater_shield` | blacksmithy | Armor | Era | Implemented | era armour; coloured-metal bonuses came Sept 2002 (P16), ours via EQ.METAL_ARMOR |
| `wooden_shield` | carpentry | Armor | Era | Implemented | era carpentry |
| `dragon_gloves` | blacksmithy | Armor | Ours | Implemented | era dragon armour was loot-only; ours is smithed |
| `dragon_helm` | blacksmithy | Armor | Ours | Implemented | era dragon armour was loot-only; ours is smithed |
| `dragon_arms` | blacksmithy | Armor | Ours | Implemented | era dragon armour was loot-only; ours is smithed |
| `dragon_legs` | blacksmithy | Armor | Ours | Implemented | era dragon armour was loot-only; ours is smithed |
| `dragon_chest` | blacksmithy | Armor | Ours | Implemented | era dragon armour was loot-only; ours is smithed |
| `ring` | blacksmithy | Armor | Departure | Partial | era jewellery was Tinkering with gems; here smithed, no quality profile yet |
| `bracelet` | blacksmithy | Armor | Departure | Partial | era jewellery was Tinkering with gems; here smithed, no quality profile yet |
| `necklace` | blacksmithy | Armor | Departure | Partial | era jewellery was Tinkering with gems; here smithed, no quality profile yet |
| `fn_stool` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_crates` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_bench` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_chair` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_chest` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_barrels` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_table` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_cabinet` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_table_long` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_table_round` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_keg` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_bottle_rack` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_settle` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_pantry` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_desk` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_bookcase` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_curio` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_bed` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_screen` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_banquet` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_rug_blue` | tailoring | Furniture | Era | Implemented | rugs and forms are house decoration |
| `fn_rug_red` | tailoring | Furniture | Era | Implemented | rugs and forms are house decoration |
| `fn_dress_form` | tailoring | Furniture | Era | Implemented | rugs and forms are house decoration |
| `fn_candelabra` | tinkering | Furniture | Post-era | Implemented | house decoration, ours |
| `fn_mirror` | tinkering | Furniture | Post-era | Implemented | house decoration, ours |
| `fn_forge` | blacksmithy | Furniture | Post-era | Implemented | forge and anvil as placeables are a housing addition, ours |
| `fn_anvil` | blacksmithy | Furniture | Post-era | Implemented | forge and anvil as placeables are a housing addition, ours |
| `fn_workbench` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `fn_alchemy` | tinkering | Furniture | Post-era | Implemented | house decoration, ours |
| `fn_hearth` | carpentry | Furniture | Era | Partial | era carpentry; furniture exceptional only gives the mark |
| `insc_magery_01` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_02` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_03` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_04` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_05` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_06` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_07` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_08` | inscription | Circle 1 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_09` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_10` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_11` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_12` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_13` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_14` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_15` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_16` | inscription | Circle 2 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_17` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_18` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_19` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_20` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_21` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_22` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_23` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_24` | inscription | Circle 3 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_25` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_26` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_27` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_28` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_29` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_30` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_31` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_32` | inscription | Circle 4 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_33` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_34` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_35` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_36` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_37` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_38` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_39` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_40` | inscription | Circle 5 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_41` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_42` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_43` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_44` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_45` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_46` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_47` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_48` | inscription | Circle 6 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_49` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_50` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_51` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_52` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_53` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_54` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_55` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_56` | inscription | Circle 7 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_57` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_58` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_59` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_60` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_61` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_62` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_63` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_magery_64` | inscription | Circle 8 | Era | Implemented | era scrolls; buy-back arbitrage is ours to fix (CR-EC-02) |
| `insc_rune_tome` | inscription | Books | Era (by effect) | Implemented | era rune books: inscribers made them from Nov 1999 (P1), ours is the rune tome |
