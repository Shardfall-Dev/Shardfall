# Shardfall NPC look assignments v1.0

Status: **production plan** (2026-11-28). **In game since v0.88** on the 3D sprites (`src/npc3d.js`): base family, palette, weapon, helmets, shields, robes, tabards and cloaks are drawn; heraldry, caps, hoods and most props wait for a later batch (see §NPC 3D coverage in `docs/art/SPRITES_PAPERDOLL_EQUIPMENT_GAPS.md`). The default look of each NPC role, built from the armour bible (`docs/art/ARMOR_BIBLE.md`) and the costume matrix (`docs/art/NPC_COSTUME_MATRIX.md`). Documentation only: no game code, data or art changes.

How to read it:

- **Item ids** are real ids from `src/equipment.js` and `SF.WEAPONS` (`src/rules.js`). NPC outfits stay cosmetic: never in an inventory, never loot, no armour granted (`SF.WARDROBE` rule).
- **Masters** are the M-numbers of the bible's master kit (§5). **Overlays** are `SF.WARDROBE.OVERLAYS` (`ov_` layers in the bible). **Props** are `SF.WARDROBE.PROPS`, held cosmetic objects; props marked *missing* have no art yet and are simply not drawn.
- **Dyes** are `SF.WARDROBE.DYES` names. Palettes are written primary / secondary / accent. Each role has 3 palettes so a crowd varies without new art.
- **Wardrobe key** is the `W.ROLES`, `W.UNIFORMS` or `W.HOSTILE` entry that already holds the role, or *new* when the data needs a role added in a later code PR.
- Two-handed weapons (`two: true`: glaive, battle axe, hatchet, war hammer, spear, bows, crossbows; and the staff prop) never pair with a shield.
- Metal on NPCs is **iron** unless a real item says otherwise.

## 1. Master families used

The whole cast of 19 roles uses 16 of the bible's 17 master groups plus overlays; no role needs a mesh of its own:

| Master | Roles using it |
|---|---|
| M01 Shirt, M02 Trousers, M07 Belt | all 19 (the under layer) |
| M03 Shoes / M04 Boots | all 19 |
| M05 Soft glove, M06 Cap | blacksmith, militia, guards, fisherman, bandit, ranger |
| M08 Robe | alchemist, scribe, mage, priest, noble |
| M09 Surcoat (tabard) | town guard, elite guard, captain |
| M10 Cloak | ranger, rogue, captain, noble, mercenary and merchant on the road |
| M11 Gambeson | village militia (once the item exists) |
| M12 Fitted leather (+ studded, ring patterns) | militia (interim), bandit, rogue, ranger, mercenary, Brackenwold and Saltmarsh guards |
| M13 Mail | town guard, elite guard, mercenary |
| M15 Plate | elite guard, captain |
| M16 Helmets, M17 Shields | military roles, bandit chief |

M14 Scale is not needed for any default look (it is reserved for bone and dragon gear and a future elite variant).

## 2. Summary table

| # | Role | Base family | Colour rule | Helmet | Cloak | Main hand | Off hand | Wardrobe key |
|---|---|---|---|---|---|---|---|---|
| 1 | Farmer | Work clothes | earth: oatmeal, dirt, moss | no (straw hat overlay) | no | hoe (prop, *missing*) | none | `farmer` |
| 2 | Fisherman | Work clothes | sea: slate, sea green, cream | cloth cap | no | fishing rod (prop) | basket (prop, at the stall) | `fisher`, `fishmonger` |
| 3 | Innkeeper | Common clothes + vest or dress + short apron | warm: burgundy, cream, brown | no | no | tankard (prop) | none | `innkeeper` |
| 4 | Merchant | Common clothes + vest + pouch | trade: subdued blue, rust, cream | no | on the road only | goods pouch (prop, *missing*) | none | `merchant`, `trader` |
| 5 | Blacksmith | Apron / craftsman (long apron) | forge: charcoal, linen, russet | no | no | smith hammer (prop) | none (tongs for armourers) | `blacksmith` |
| 6 | Tailor | Common clothes + long apron | textile: plum, sage, muted blue | no | no | sewing kit (prop, *missing*) | none | `tailor` |
| 7 | Alchemist | Robe + short apron | stained: olive, muted teal, oatmeal | no | no | vial (prop, *missing*) | none | `reagents` (alias *new*) |
| 8 | Scribe | Robe, no mantle | ink: stone, cream, muted blue | no | no | book (prop) | none | `scholar` |
| 9 | Village militia | Padded (interim: leather) over work clothes | village linen + one regional accent | cloth or leather cap | no | spear | none (spear is two-handed) | *new* `militia` |
| 10 | Town guard | Chainmail or ringmail + regional tabard | regional primary on tabard | regional helm | no (Brackenwold: yes) | per region | per region | `W.UNIFORMS` patrol |
| 11 | Elite guard | Chainmail + plate arms, or plate; surcoat with trim | regional, trim in accent | closed helm | no | sword | heater shield | *new* rank `elite` |
| 12 | Captain | Plate + surcoat + regional cloak | regional, trim and crest | plate or closed helm, crest | yes, regional primary | sword | heater or kite shield | `W.UNIFORMS` captain |
| 13 | Bandit | Bandit mixed set | dirt, charcoal, faded tan + one rust or scarlet scrap | none, headscarf or hood | sometimes | sword | none | `bandit_road` |
| 14 | Rogue | Dark leather | charcoal, soot black, wine | hood up | yes | dagger | none | `highwayman` |
| 15 | Mercenary | Ringmail or chainmail, no tabard | grey, brown, faded tan + personal sash colour | open or norse helm | on the road | sword | metal shield | `deserter` (+ *new* `mercenary`) |
| 16 | Ranger | Ranger / hunter outfit | forest, tan, brown | hood or leather cap | yes | shortbow | none (bow is two-handed) | `ranger` |
| 17 | Mage | Mage robes (robe + mantle) | cool: violet, stone, muted blue | no (hood optional) | no (mantle) | staff (prop) | none (staff is two-handed) | `mage` |
| 18 | Priest | Vestments (robe + stole + cord) | warm light: ivory, ochre, brown | no | no | holy symbol (prop, *missing*) | book (prop) | `priest` |
| 19 | Noble | Noble build (long robe-coat + cloak + trim) | rich: wine, ivory, indigo | no | yes | none (lords: sword) | none | `noble` |

## 3. Role sheets

Each sheet gives the pieces in slot order, the overlays, three palettes, and what must read at game scale.

### 1. Farmer
- **Pieces:** shirt (rolled sleeves), trousers, shoes, belt.
- **Overlays:** `straw_hat`, `wear`.
- **Palettes:** oatmeal / dirt / moss · dirt / oatmeal / moss · oatmeal / brown / olive.
- **Helmet:** none; the straw hat is the cue. **Cloak:** none.
- **Main hand:** hoe (prop, *missing*; draws nothing until painted). Shepherd variant: crook (*missing*). Stablehand: none. **Off hand:** none.
- **Reads as:** wide brim, rolled sleeves, faded earth tones; the lowest dyed step of the ladder.

### 2. Fisherman
- **Pieces:** shirt (rolled), trousers, boots, belt, cloth_cap (dye: secondary).
- **Overlays:** `apron_short` at the fish stall only.
- **Palettes:** slate / sea green / cream · faded navy / sand / sea green · sea green / linen / slate.
- **Helmet:** cloth cap. **Cloak:** none.
- **Main hand:** fishing rod (prop, plays `fish` at work). **Off hand:** fish basket (prop) for fishmongers at the stall.
- **Reads as:** cap, boots and the long rod; cool sea colours separate fishers from farmers.

### 3. Innkeeper
- **Pieces:** shirt, trousers, shoes, belt.
- **Overlays:** `vest` (male default) or `dress` (female default), `apron_short` (accent).
- **Palettes:** burgundy / cream / brown · wine / linen / brown · brown / cream / burgundy.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** tankard (prop). **Off hand:** none.
- **Reads as:** clean apron over a warm, dark waistcoat or dress; a step above labourers (vest, cleaner dye).

### 4. Merchant
- **Pieces:** shirt, trousers, shoes, belt.
- **Overlays:** `vest` (accent), `pouch`.
- **Palettes:** subdued blue / cream / rust · rust / cream / subdued blue · moss / cream / rust.
- **Helmet:** none. **Cloak:** only the travelling merchant on the road (`trader`, cloak in accent, boots).
- **Main hand:** goods pouch (prop, *missing*). **Off hand:** none.
- **Reads as:** vest and belt pouch, saturated-but-muted blue or rust. Wealthy merchants step up to the banker's robe.

### 5. Blacksmith
- **Pieces:** shirt (rolled), trousers, boots (thick hide), leather_gloves (thick, at work), belt (thick).
- **Overlays:** `apron_long` (accent, at work).
- **Palettes:** charcoal / linen / russet · brown / cream / dark brown · stone / oatmeal / russet.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** smith hammer (prop, plays `smith` at the anvil). **Off hand:** none; armourers (Rivet House) hold tongs (prop).
- **Reads as:** the long dark apron and gloves; the most recognisable craftsman. Off duty: apron and gloves come off (`workOnly`).

### 6. Tailor
- **Pieces:** shirt, trousers, shoes, belt.
- **Overlays:** `apron_long` (accent, at work), `dress` (female default); `measuring_tape` when its art exists.
- **Palettes:** plum / sage / muted blue · sage / cream / plum · muted blue / linen / plum.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** sewing kit (prop, *missing*). **Off hand:** none.
- **Reads as:** a long apron like the smith, told apart by its light, cool textile colours instead of charcoal.

### 7. Alchemist
- **Pieces:** shirt, trousers, shoes, robe, belt.
- **Overlays:** `apron_short` over the robe (the alchemist's cue), `pouch`.
- **Palettes:** olive / muted teal / oatmeal · grey / olive / brown · muted teal / oatmeal / dark brown.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** vial (prop, *missing*). **Off hand:** none.
- **Reads as:** a robe with a short apron: halfway between craftsman and scholar. Told from the healer (ivory robe, no apron) and the mage (mantle).
- **Data:** today alchemists fall under `healer` and `reagents`; add an `alchemist` alias to `reagents` with the apron overlay.

### 8. Scribe
- **Pieces:** shirt, trousers, shoes, robe, belt.
- **Overlays:** `pouch`; light `wear` (ink) on sleeves optional.
- **Palettes:** stone / cream / muted blue · muted blue / stone / violet · cream / stone / dark brown.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** book (prop). **Off hand:** none.
- **Reads as:** a plain robe with a book, no mantle.
- **Data:** `scholar` currently has a `mantle`, which makes it read as a mage. Recommend dropping the mantle from `scholar` so the mantle stays the mage's cue.

### 9. Village militia
- **Pieces (target):** shirt, trousers, boots, belt, `padded_tunic` and `padded_sleeves` (*proposed items*), cloth_cap or leather_cap.
- **Pieces (until padded exists):** shirt, trousers, boots, belt, leather_tunic (regular), cloth_cap; one in four wears ringmail_tunic.
- **Overlays:** `sash` worn as an armband in the regional primary; `wear`.
- **Palettes:** oatmeal / brown / regional primary · fadedtan / dirt / regional primary · linen / brown / regional primary.
- **Helmet:** cloth cap (dyed regional primary) or leather cap. **Cloak:** none.
- **Main hand:** spear. Variants: glaive, crossbow, or mace. **Off hand:** none with spear, glaive or crossbow; wooden shield (pine) with the mace.
- **Reads as:** a quilted (or leather) coat over work clothes, a cap and a spear. **No tabard, no heraldry, no metal helmet**: that is what separates militia from town guards.
- **Data:** add a `militia` role (or a rural use of the `recruit` rank).

### 10. Town guard
- **Pieces:** the regional patrol kit in `W.UNIFORMS` (unchanged):

| Region | Body | Helmet | Main hand | Off hand |
|---|---|---|---|---|
| Mynoc | chain tunic and leggings, leather gloves | open helm | mace | metal shield |
| Vespar | chain tunic, plate arms and gauntlets, chain leggings | bascinet | sword, or spear | heater shield (none with spear) |
| Brackenwold | studded leather, leather gloves, green cloak | leather cap | shortbow, or sword | none |
| Moonglen | chain tunic and leggings | chain coif | glaive | none |
| Saltmarsh Quay | ringmail tunic and sleeves, leather leggings | bascinet | spear, or sword | none, or wooden shield with sword |

- **Overlays:** `heraldry` on the tabard; sergeants add `trim`.
- **Colour:** tabard in the regional primary, shirt and trousers in the secondary, accent on trim. Iron metal.
- **Cloak:** none, except Brackenwold.
- **Reads as:** knee-length coloured tabard with a device, metal helmet, a real weapon. The tabard is the single strongest "law" cue in the game.
- **Ranks:** recruit (lighter armour, cloth cap in regional colour) → patrol → sergeant (better helm, trim), as in the data.

### 11. Elite guard
- **Pieces:** shirt, trousers, boots (thick), chain_tunic, plate_arms, plate_gauntlets, chain_leggings, plate_gorget, tabard (as surcoat, regional primary), belt; Vespar and Moonglen elites take plate_chest and plate_leggings instead of chain.
- **Overlays:** `heraldry`, `trim` (accent).
- **Colour:** regional, trim in the accent, iron metal.
- **Helmet:** closed_helm (face hidden). **Cloak:** none (the cloak is the captain's).
- **Main hand:** sword (Mynoc: mace). **Off hand:** heater_shield with the device painted large.
- **Reads as:** a guard with plate shoulders, a hidden face and a big heraldic shield.
- **Data:** add an `elite` rank to `W.RANKS` (between sergeant and captain): the captain kit without cloak and crest.

### 12. Captain
- **Pieces:** the captain rank in `W.UNIFORMS` (plate chest and arms; regional equivalents for Brackenwold and Saltmarsh), tabard, regional cloak.
- **Overlays:** `heraldry`, `trim`, `crest`.
- **Colour:** regional primary on cloak and tabard; trim in the accent.
- **Helmet:** plate_helm or closed_helm with a crest. **Cloak:** yes, regional primary.
- **Main hand:** sword (Moonglen: glaive, no shield). **Off hand:** heater_shield (Saltmarsh: kite_shield).
- **Reads as:** the only guard with a cloak and a crest. One per region.

### 13. Bandit
- **Pieces:** the three `bandit_road` variants (leather tunic and leggings; leather tunic with a hooded cloak; leather sleeves and cap with a vest). All follow the bible's mixed-set rule: never a full matching set, at least one slot missing or from another family.
- **Overlays:** `headscarf` or `hood`, `vest`, always `wear`.
- **Palettes:** brown / faded tan / rust · charcoal / brown / dark brown · dirt / oatmeal / rust.
- **Helmet:** none, headscarf or hood; leather cap in one variant. **Cloak:** in one variant.
- **Main hand:** sword (the existing cosmetic weapon). **Off hand:** none.
- **Sub-roles:** bandit archer (shortbow, bracer, no shield), marauder (ringmail + one plate arm, war axe), bandit chief (chain, studded sleeves, norse helm, mantle, battle axe, no shield).
- **Reads as:** mismatched worn leather, covered head, no heraldry.

### 14. Rogue
- **Pieces:** shirt, trousers, boots (thick), leather_tunic (regular, dark), leather_gloves, belt, cloak.
- **Overlays:** `hood` (up).
- **Palettes:** charcoal / soot black / wine · soot black / charcoal / dark brown · slate / charcoal / plum.
- **Helmet:** hood up. **Cloak:** yes, dark.
- **Main hand:** dagger (fencers: kryss). **Off hand:** none.
- **Reads as:** a narrow, dark, hooded figure, clean rather than worn. Told from bandits by the tidy dark kit and the hood with cloak; from rangers by the absence of green and the bow.
- **Data:** `highwayman`; town thieves (for example the cutpurses in the Living World) use the same look without the cloak.

### 15. Mercenary
- **Pieces:** shirt, trousers, boots (thick), ringmail_tunic or chain_tunic, leather_leggings or chain_leggings, leather_gloves, belt; one in three adds plate_arms.
- **Overlays:** `sash` in a personal colour; `wear` light.
- **Palettes:** grey / brown / scarlet · faded tan / brown / ochre · stone / dark brown / moss.
- **Helmet:** open_helm or norse_helm (mixed across a group). **Cloak:** on the road, in a neutral dye.
- **Main hand:** sword. Variants: war axe, battle axe (no shield), spear (no shield). **Off hand:** metal_shield (round), never with a regional device.
- **Reads as:** a complete, maintained military kit like a guard, but no tabard and mixed helmets. Deserters: the same with a faded tabard and heavy `wear`.
- **Data:** `deserter` exists; add a `mercenary` hostile or neutral role sharing its pieces. Hirelings keep real equipment.

### 16. Ranger
- **Pieces:** shirt, trousers, boots, leather_tunic, leather_leggings, leather_gloves, belt, cloak.
- **Overlays:** `bracer`, `pouch`; `quiver` when its art exists.
- **Palettes:** forest / tan / brown · moss / faded tan / dark brown · forest / oatmeal / pine. Hide: regular or wolf.
- **Helmet:** hood (outdoors) or leather_cap. **Cloak:** yes, forest or moss.
- **Main hand:** shortbow. **Off hand:** none (the bow is two-handed); knife on the belt is part of the belt overlay.
- **Reads as:** slim leather under a green cloak, bow in hand.

### 17. Mage
- **Pieces:** shirt, trousers, shoes, robe.
- **Overlays:** `mantle` (accent); `hood` optional; `pouch`.
- **Palettes:** violet / stone / muted blue · muted blue / stone / violet · indigo / stone / violet.
- **Helmet:** none (hood optional). **Cloak:** no; the mantle takes its place.
- **Main hand:** staff (prop; casting plays `caststaff`). **Off hand:** none.
- **Reads as:** ankle-length cool robe with a shoulder mantle and a staff. The mantle belongs to mages alone.

### 18. Priest
- **Pieces:** shirt, trousers, shoes, robe.
- **Overlays:** `sash` as a stole (vertical, accent), cord belt as fixed paint on the robe.
- **Palettes:** ivory / ochre / brown · brown / ivory / ochre · oatmeal / ochre / brown. Temple healers: ivory / sage / muted teal.
- **Helmet:** none. **Cloak:** none.
- **Main hand:** holy symbol (prop, *missing*); battle priests carry a mace. **Off hand:** book (prop).
- **Reads as:** light warm robe with a vertical stole. Healers who resurrect players use the same build, so a new player learns one look for "the person who heals you".

### 19. Noble
- **Pieces:** shirt, trousers, boots (thick), robe (worn belted as a long coat), belt (thick), cloak.
- **Overlays:** `trim` (secondary); `embroidery` when its art exists.
- **Palettes:** wine / ivory / indigo · indigo / ivory / wine · wine / cream / gold-brown.
- **Helmet:** none. **Cloak:** yes, in the accent.
- **Main hand:** none; lords and officers carry a sword. **Off hand:** none.
- **Reads as:** the top of the civilian ladder: ankle hem plus cloak, the richest dyes, fine boots, empty hands. Town clerks and officials use the same build without the cloak, in navy or slate, with a book.

## 4. Readability and hierarchy checks

- **Hem lengths sort the crowd:** hip (workers, leather, ringmail), mid-thigh (mail, padded), knee (tabards), ankle (robes). Each role keeps the hem of its step.
- **One cue per step** of the social ladder in the costume matrix; nothing skips a step (a farmer never gets a cloak and trim; a guard recruit never gets plate).
- **Pairs at risk,** checked in grayscale at native size: guard vs mercenary (tabard), mercenary vs bandit (complete vs mismatched), mage vs priest vs scribe (mantle vs stole vs plain), priest vs cultist (hood, dark), ranger vs rogue (green cloak and bow vs dark hood and dagger), smith vs tailor (dark vs light apron), merchant vs innkeeper (pouch vs apron).
- **Faces:** only elite guards, captains and closed-helm enemies hide the face. Every civilian shows a face.

## 5. Recommended production order

Highest gameplay importance first. Each step lists the **new** masters, patterns, overlays or props it needs; everything else is reused from earlier steps. Step 1 carries the most new work, and from step 8 on, most steps need no new mesh.

| Order | Role | Why it matters | New work it adds |
|---|---|---|---|
| 1 | Town guard | In every town; the law cue; players must spot guards at once | M01 shirt, M02 trousers, M04 boots, M05 glove, M07 belt, M06 cap, M09 tabard, M10 cloak (Brackenwold), M12 leather with the studded and ring patterns (Brackenwold, Saltmarsh), M13 mail (tunic, leggings, coif), M15 plate arms and gauntlets (Vespar), helmets (open helm, bascinet), shields (metal, heater, wooden), heraldry decals ×5; weapons mace, sword, spear, glaive, shortbow. Can ship one region at a time, Mynoc first (the mining town work) |
| 2 | Priest (and healer) | Resurrection and healing; a new player's first need after dying | M03 shoes, M08 robe, stole (`sash`), holy symbol prop |
| 3 | Blacksmith | Repairs, arms and armour shops, Blacksmithy training; every town | long apron, rolled-sleeve shape key, smith hammer prop |
| 4 | Merchant | Most shops and the travelling merchant | vest, pouch, goods pouch prop |
| 5 | Bandit | The most common human enemy; merchant ambushes (Living World 7) | headscarf, hood, `wear` (leather and cap come from step 1) |
| 6 | Mage | Magery vendor and trainer; Moonglen | mantle, staff prop |
| 7 | Innkeeper | Inns are the rest and meeting hubs | dress, short apron, tankard prop |
| 8 | Captain | One per region; justice and quest figure. Also completes plate for players | rest of M15 plate (chest, leggings, gorget), plate and closed helms, crest, trim, kite shield |
| 9 | Ranger | Archery trainer; Brackenwold | bracer (reuses leather and cloak) |
| 10 | Mercenary | Hirelings, deserters, arms trainers | norse helm (ring pattern comes from step 1) |
| 11 | Rogue | Town thieves and highwaymen | none (dark palette on leather, hood, cloak) |
| 12 | Elite guard | Banks, keeps and escorts | none (reuses plate pieces, closed helm, heater shield) |
| 13 | Fisherman | Ambient life and fish vendors; Saltmarsh | cloth cap pattern on M06, fishing rod and basket props |
| 14 | Farmer | Ambient life outside towns | straw hat, hoe prop |
| 15 | Alchemist | Reagent and potion vendors | none (robe + short apron), vial prop |
| 16 | Tailor | Tailoring vendor and trainer | sewing kit prop, measuring tape |
| 17 | Scribe | Clerks, scholars, libraries | none (robe, book prop) |
| 18 | Noble | Few in game today; quest givers later | trim and embroidery on robe and cloak |
| 19 | Village militia | Needs a new game item first; few spawn points | M11 gambeson (after the `padded_tunic` gameplay PR) |

After step 8, the full master kit except M11 Gambeson and M14 Scale exists, so steps 9–18 are mostly palettes, overlays and props: cheap to add, and safe to run in parallel.

### Fit with the modular armour batch

The Stage 1 armour batch (Common Clothes, Work Clothes, Leather, Chainmail, Plate) supplies M01–M07, M12, M13 and M15. With the tabard (M09), the robe (M08) and the cloak (M10) added, it covers production steps 1–12 above.
