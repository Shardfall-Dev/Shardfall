# Creation paperdoll v1

Ludo outputs for the character-creation paperdoll (URLs expire after 7 days, so the picks are kept here as WebP).
Owner approval: up to 60 credits (thread decision, 2026-11-29). Spent about 19.

| Step | Tool | Credits | Notes |
|---|---|---|---|
| Bodies | `createImage` Hand-Painted 3:4, n=4 each (male, female) | 4 | picks `m-base`, `f-base`: jobs 248a2e52-a9f1-4940-b63f-e42c15cb574f, b8a7d3fe-7cbd-44b1-86a6-85e55f304503 |
| Hair and beards | `editImage` of the base, one job each: 6 male styles, 5 beards, 6 female styles (platinum-grey hair, nothing else changed) | 8.5 | files `<m|f>-<style>.webp` |
| Cut-outs | `removeBackground` (creative_edit false) | 1 | `m-cut`, `f-cut` |

`source/` holds the picks at full size (864x1152). Rebuild the game pack: `python3 tools/art-pipeline/build_creation_paperdoll.py --embed` (writes `pack/` and `src/creation-art.js`). The receding style came back close to the short one; it is kept as painted.

## Gear layers (in-game paper doll, 2026-12-16)

Owner approval: "Yes, full set (~30 credits)" (thread decision card, 2026-12-16), weapons accepted too. Spent about 32 on armour and about 28 on held weapons (about 60 in all).

| Step | Tool | Credits | Notes |
|---|---|---|---|
| Plate pilot | `editImage` of `m-base`, masked | 1 | |
| Suits | `editImage` of each base with `masks/mask_suit_<m|f>.png`, one per set and body (plate, chain, ring, leather, studded, bone, dragon) | 14 | picks `gear/<m|f>-suit-<set>.webp` |
| Suit redos | mask moved below the chin (a second head was painted) | 3 | m leather, m studded, f bone |
| Helmets | `editImage`, `masks/mask_head_<m|f>.png`, 10 per body | 10 | `gear/<m|f>-helm-<model>.webp` |
| Shields | `editImage`, `masks/mask_shield_<m|f>.png`, 4 per body | 4 | `gear/<m|f>-shield-<model>.webp` |
| Held weapons | `editImage`, `masks/mask_weapon_<m|f>.png`: the right fist closed round a weapon, 12 families per body (the owner: weapons not held properly, "yeah use it") | 28 | `gear/<m|f>-weapon-<family>.webp`; 56 results with retries (small weapons kept coming back zoomed in, and some raised the arm, which doubled it over arm armour). No dagger, bow or crossbow came out at the figure's scale: the dagger is the sword's layer with the blade shortened; bows and crossbows (and the female mace) are the gear art held in the sword painting's fist (`weapon_grip`); the female staff is her spear without its head. `gear/fists.json` marks each fist so it takes the skin tone or the glove colour |

Rebuild: `python3 tools/art-pipeline/build_paperdoll_gear.py --embed` (writes `gear-pack/` and `src/paperdoll-art.js`). Not painted yet: robes, cloaks, tabards, aprons, jewellery.
