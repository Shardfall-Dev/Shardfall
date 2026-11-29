# Weapon roster plan (proposal, not approved)

Goal: fill the weapon roster out toward the 49-weapon list of the classic era (the owner's reference list, 2026-11-28).
That list is a roster and silhouette reference only. All art is our own, and names stay generic.

## What we have (2026-11-28)

- **Game items (16):** dagger, kryss, knife, sword, mace, hammer, waraxe, battleaxe, hatchet, pickaxe, glaive, spear,
  shortbow, crossbow and heavycrossbow, plus buckler.
- **3D models (23):**
  - the stage 2 pilot: longsword, battle axe, dagger;
  - gear batches 2 and 3: mace, war hammer, war axe, spear, halberd (used for the glaive), kryss, skinning knife, hatchet,
    pickaxe, shortbow, crossbow, heavy crossbow;
  - the war mace (built in Blender);
  - helmets and shields (not weapons).

## How each missing weapon is made

There are three ways, from cheapest to most expensive:

- **V (variant, 0 credits).** An existing model is rescaled or reproportioned in `ludo_items`, with its own recolour.
- **B (Blender, 0 credits).** Simple turned or straight shapes are built by a script, like the war mace.
- **L (Ludo, 4.5 credits).** create3DModelImage (0.5) plus create3DModel prop at about 10k triangles (4). These are for
  silhouettes worth a real model.

| Group | Weapon | Way | Based on | Credits |
|---|---|---|---|---|
| Swords | broadsword | V | longsword, wider and shorter | 0 |
| | thin long sword | V | longsword, longer and narrower | 0 |
| | cutlass | L | | 4.5 |
| | katana | L | | 4.5 |
| | scimitar | L | | 4.5 |
| | northern broad sword | L | | 4.5 |
| Knives | butcher knife | L | | 4.5 |
| | cleaver | L | | 4.5 |
| Polearms | bardiche | L | | 4.5 |
| | halberd | have | gear batch 2 | 0 |
| Axes | axe | V | war axe, longer haft | 0 |
| | two-handed axe | V | battle axe, longer haft | 0 |
| | double axe | L | | 4.5 |
| | executioner's axe | L | | 4.5 |
| | large battle axe | L | | 4.5 |
| Blunt | war mace | have | Blender | 0 |
| | club | B | tapered wooden club | 0 |
| | maul | B | long haft, iron block head | 0 |
| | hammer pick | L | | 4.5 |
| | smith's hammer | L | | 4.5 |
| Staves | quarterstaff | B | straight pole, iron caps | 0 |
| | black staff | B | dark pole, metal bands | 0 |
| | gnarled staff | L | | 4.5 |
| | shepherd's crook | L | | 4.5 |
| | magic wand | L | | 4.5 |
| | pitchfork | L | | 4.5 |
| Spears | short spear | V | spear, shorter | 0 |
| | war fork | L | | 4.5 |

**Total: 17 Ludo models, 76.5 credits.** Six weapons are built in Blender and five are variants, all at 0 credits. That
brings the roster to all 49 silhouettes.

The cost can be split into batches:
- **Swords and knives:** 6 models, 27 credits.
- **Axes and polearms:** 4 models, 18 credits.
- **Blunt, staves and spears:** 7 models, 31.5 credits.

## Not included in the price

- **Game items:** each new weapon needs an item entry with stats, a skill and an attack animation in `src/rules.js` and
  `src/gear.js`. This is game work, with no credits.
- **Backpack icons:** these can be rendered from the 3D models in Blender at 0 credits, instead of being painted.
- **Animation clips:** the roster reuses the weapon clip set (1-hand bash, slash and thrust, 2-hand overhead, polearm, bow,
  crossbow). That set is priced separately.
