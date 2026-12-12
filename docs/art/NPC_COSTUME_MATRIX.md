# Shardfall NPC costume matrix v1.0

Status: **approved for planning** (2026-11-28). Maps the armour and clothing families of `docs/art/ARMOR_BIBLE.md` to the kinds of human NPC in Shardfall. Documentation only; no game code, data or art changes.

The live outfit data stays in `src/wardrobe.js` (`SF.WARDROBE`: `ROLES`, `UNIFORMS`, `HOSTILE`) and `src/gear.js` (`GEAR.PRESETS`). This matrix is the art plan those tables should converge to. Where it proposes something the data does not have yet (militia, elite guards, padded armour), it says so. NPC outfits remain cosmetic: real item ids, never in an inventory, never loot, no armour granted.

## Key

| Mark | Meaning |
|---|---|
| **●** | Default: the family most of this group wears |
| **○** | Common variant: a minority, or one rank or sub-role |
| **·** | Rare: one named NPC, a chief, or a special event |
| (blank) | Never. Using it would break readability or hierarchy |

## The matrix

Columns: Civ = civilians, Craft = craftsmen, Mil = village militia, Guard = town guards, Elite = elite guards, Band = bandits, Merc = mercenaries, Rang = hunters and rangers, Mage = mages, Priest = priests, Noble = nobles and officials.

| Family | Civ | Craft | Mil | Guard | Elite | Band | Merc | Rang | Mage | Priest | Noble |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Common clothes | ● | ○ | ○ | | | ○ | | | | | |
| Work clothes | ○ | ● | ○ | | | ○ | | ○ | | | |
| Robe | ○ | ○ | | | | | | | ○ | ○ | ○ |
| Apron / craftsman | | ● | | | | | | | | | |
| Travel cloak | ○ | · | | | | ○ | ○ | ● | ○ | · | ○ |
| Padded / gambeson ¹ | | | ● | ○ | | ○ | ○ | | | | |
| Leather | | · | ○ | ○ | | ● | ○ | ● | | | |
| Studded leather | | | | ○ ² | | ○ | ○ | ○ | | | |
| Ringmail | | | ○ | ● | | ○ | ● | | | | |
| Chainmail | | | | ● | ● | · | ● | | | · | |
| Scale / lamellar ³ | | | | | ○ | · | · | | | | |
| Plate | | | | · | ● | · | · | | | | · |
| Mage robes | | | | | | | | | ● | | |
| Priest / cult vestments | | | | | | · ⁴ | | | | ● | |
| Noble / officer surcoat | | | | ○ ⁵ | ● | | | | | | ● |
| Ranger / hunter outfit | | | | ○ ² | | ○ | | ● | | | |
| Bandit mixed set | | | | | | ● | ○ ⁶ | | | | |

Notes:
1. Padded has **no game item yet** (proposed `padded_tunic`, `padded_sleeves`). Until a gameplay PR adds them, militia wear leather or ringmail and the gambeson shows only as the hem under mail.
2. Brackenwold's regional uniform is studded leather with a green cloak (`W.UNIFORMS.skara`).
3. Iron scale has no game item yet. Bone and dragon exist; dragon is never worn by an ordinary NPC.
4. Cultists use the vestment build in soot black and plum.
5. Guard sergeants and captains wear the surcoat with trim; every guard wears the regional tabard (same master, M09).
6. Deserters: a guard kit with the heraldry removed and `ov_wear`.

## Groups

For each group: the families, the silhouette cue that must read at game scale, colour rules, and how it maps to the current wardrobe data.

### Civilians
- **Families:** common clothes (default), work clothes, robe for elders and officials of small rank, travel cloak on the road.
- **Silhouette cue:** soft, unarmoured, bare head or soft headwear; no belt weapons.
- **Colour:** 2 dyes + 1 accent from the muted range (oatmeal, rust, dusty blue, brown, moss). Poorest: undyed and faded with `ov_wear`.
- **Hierarchy inside:** beggar (patched, frayed cloak) < labourer < villager < elder (cloak, cleaner dye).
- **Wardrobe today:** `villager`, `elder`, `beggar`, `prisoner`, `traveller`, `farmer`.

### Craftsmen
- **Families:** apron / craftsman (default at work), work clothes off duty; robe for alchemists and scribes.
- **Silhouette cue:** the apron (long or short), rolled sleeves, a tool prop in hand; gloves for smiths and tanners.
- **Colour:** each trade has a hue family so a crowd sorts itself: smiths charcoal and russet, tailors plum and sage, tanners dark brown and ochre, fishers slate and sea green, woodworkers pine and moss, cooks warm grey and linen.
- **Wardrobe today:** `blacksmith`, `miner`, `woodcutter`, `fletcher`, `tinker`, `tailor`, `tanner`, `fishmonger`, `fisher`, `cook`, `assayer`.

### Village militia *(proposed group)*
- **Families:** padded (default once it exists), leather or ringmail meanwhile, over work clothes.
- **Silhouette cue:** mid-thigh quilted coat, cloth or leather cap, a spear or glaive, a plain wooden shield. Visibly part-time: work trousers and boots, no matching set.
- **Colour:** the village's own undyed or ochre linen with **one** regional accent (armband via `ov_sash`, or a cap in the regional primary). No tabard and no heraldry; that marks a town guard.
- **Wardrobe today:** none. Proposed `militia` role (or reuse the guard `recruit` rank outside towns).

### Town guards
- **Families:** chainmail or ringmail by region (default), studded for Brackenwold, regional tabard (M09) always.
- **Silhouette cue:** knee-length tabard in the regional colour with heraldry, a metal helmet, a polearm or sword and shield.
- **Colour:** the regional table (`W.REGIONS`): primary on the tabard, secondary on shirt and trousers, accent as trim. Metal is iron.
- **Rank ladder (existing):** recruit (ringmail or leather, cloth cap in regional colour) → patrol (the regional kit) → sergeant (better helm, trim).
- **Wardrobe today:** `W.UNIFORMS.<region>` ranks recruit, patrol, sergeant.

### Elite guards *(proposed rank)*
- **Families:** chainmail with plate arms and gauntlets, or full plate; iron scale where a region later gets it. Surcoat with trim.
- **Silhouette cue:** closed helm (face hidden) and a heater or kite shield with the device painted large. The only guards whose faces are hidden, apart from captains.
- **Colour:** regional primary and secondary, accent trim, always iron metal.
- **Usage:** keep, bank and palace guards, a governor's escort.
- **Wardrobe today:** none. Proposed `elite` rank between sergeant and captain in `W.RANKS`, built from the captain kit without cloak or crest.

### Captains (guard officers)
- **Families:** plate (or the regional equivalent), regional cloak, surcoat or tabard with trim, crest on the helm.
- **Silhouette cue:** the cloak plus a crested closed or plate helm. One per region.
- **Wardrobe today:** `captain` rank in each `W.UNIFORMS` region; Quaywarden Brann is the Saltmarsh captain.

### Bandits
- **Families:** bandit mixed set (default) built from leather, studded, ringmail and work clothes; hood or headscarf; travel cloak for highwaymen.
- **Silhouette cue:** mismatched pieces, at least one bare or missing slot, headscarf or hood, no tabard.
- **Colour:** dirt, charcoal, faded tan, brown; one scarlet or rust accent; `ov_wear` always.
- **Hierarchy inside:** cutpurse (clothes + dagger) < road bandit (leather) < bandit archer < marauder (ringmail + a plate arm) < chief (chain, norse helm, mantle, two-handed weapon).
- **Wardrobe today:** `bandit_road`, `bandit_archer`, `highwayman`, `marauder`, `bandit_chief`, `smuggler`, `fence`.

### Mercenaries
- **Families:** ringmail and chainmail (default), padded for the poorest, a scale coat as a rare foreign touch.
- **Silhouette cue:** a full but non-uniform military kit: complete armour like a guard, but no tabard or a faded one, mixed helmet styles.
- **Colour:** neutral campaign colours (grey, brown, faded tan) with one personal colour on a sash or cloak. Never a regional primary.
- **Difference from bandits:** a complete, maintained kit and a shield; bandits are mismatched and worn. **From guards:** no heraldry, no regional tabard.
- **Wardrobe today:** `deserter`, `trainer` (arms trainers read as retired mercenaries), `hireling` (real equipment).

### Hunters and rangers
- **Families:** ranger / hunter outfit (leather over work clothes, cloak, bracer).
- **Silhouette cue:** slim leather body under a cloak, hood often up outdoors, bow on the back or in hand.
- **Colour:** forest, moss, tan, dark brown; regular or wolf hide.
- **Wardrobe today:** `ranger`, `herbalist` (gatherer), Brackenwold guards share the palette.

### Mages
- **Families:** mage robes (robe + mantle).
- **Silhouette cue:** ankle hem plus shoulder mantle, staff.
- **Colour:** cool and deep (violet, indigo, muted blue, ash blue), stone trim. Moonglen's violet is the default.
- **Wardrobe today:** `mage`, `student`, `scholar`, `rogue_mage`.

### Priests
- **Families:** priest / cult vestments (robe + stole + cord belt).
- **Silhouette cue:** ankle hem plus a vertical stole, bare head or hood down; holy symbol prop.
- **Colour:** warm and light (ivory, oatmeal, ochre, brown). Healers of the temple: ivory and sage. Cultists: soot black, plum, bone trim, hood up.
- **Wardrobe today:** `priest`, `healer`, `cultist`.

### Nobles and officials
- **Families:** noble surcoat build (robe in the long-coat cut, cloak or mantle, trim), robe for officials.
- **Silhouette cue:** ankle hem plus a cloak, fine boots, no tools and no armour; officials carry a book.
- **Colour:** the richest dyes (wine, indigo, ivory) with a gold-brown cloth accent. Officials use navy and slate.
- **Wardrobe today:** `noble`, `banker`, `assayer`.

## Social hierarchy at a glance

The ladder below is what a player should read from a crowd without clicking anyone. Each step up adds **one** visible cue; nothing skips a step.

| Step | Cue added | Who |
|---|---|---|
| 1 | Undyed, patched cloth | beggars, prisoners |
| 2 | Dyed clothes, belt | villagers, labourers |
| 3 | Apron or vest, tool in hand | craftsmen, merchants, innkeepers |
| 4 | Ankle-length robe | scholars, healers, priests, mages, officials |
| 5 | Cloak plus trim, fine boots | nobles, wealthy merchants |
| — | *Military track* | |
| A | Quilted coat, cap, spear | militia |
| B | Metal body armour, metal helmet, regional tabard | town guards |
| C | Closed helm, plate pieces, large heraldic shield | elite guards |
| D | Cloak and crest over plate | captains |

Outlaws sit off the ladder: mismatched pieces, wear and the absence of heraldry say "not part of the order".

## Readability checks

Run on every new costume before it ships (they extend the wardrobe smoke test):

1. **Grayscale lineup:** every group in the table above is distinguishable in grayscale at native size.
2. **Pairs most at risk**, which must differ by silhouette, not only by colour: guard vs mercenary (tabard), mercenary vs bandit (complete kit vs mismatched), mage vs priest (mantle vs stole), priest vs cultist (hood up, dark), ranger vs bandit archer (clean vs worn, cloak colour), noble vs banker (cloak).
3. **Night tint:** regional colours still separate under the night overlay.
4. **Phone:** 60 people on an 844×390 screen; roles still sort by silhouette.
