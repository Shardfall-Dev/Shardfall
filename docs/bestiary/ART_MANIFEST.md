# Bestiary 2.0 — costed art production manifest

Status: plan only. Nothing has been generated or spent. Every paid batch needs the owner's yes first (CLAUDE.md).
Prices: live Ludo price list read on 2026-11-28 (`getPricing`), balance 891.51 credits, auto top-up off.
Source of the creature list: `docs/bestiary/catalogue.json` (statuses b2, b3, b4 and the v1 sprites the owner wants replaced).

## How a creature is priced

| Kind | What Ludo makes | Credits | What Blender does (free, on the owner's PC) |
|---|---|---|---|
| Humanoid (orc rig) | concept image 0.5 + rigged model 5 (prop 4 + rig 1) | **5.5** | reuses the orc's clips; renders 8 directions; if a clip does not carry over, buy just that clip (0.5 each, at most 2.5) |
| Quadruped | concept 0.5 + rigged model 5 + idle, bite, hit, death (4 × 0.5) | **7.5** | walk and run cycles (Ludo cannot make quadruped walks); 8 directions |
| Flying, crawling, floating, plant | concept 0.5 + model 5 | **5.5** (winged bipeds 6.5 with a wing-flap clip) | the whole animation set (flap, slither, hover, squash) on a custom rig |
| Variant (colour, size, horns, a held prop) | nothing | **0** | recolour masks, scale, swap a prop; same rig and clips |

Rendering in Blender instead of Ludo's sprite sheets saves 8 credits per animation per creature. Every animation is checked in Ludo's free preview before it is paid for.

## Batches (classic and T2A first)

| Batch | New models | Planned | Ceiling | In-game creatures it covers (with free variants) |
|---|---|---|---|---|
| 0 (already approved) | skeleton, giant rat | 13 | 17.5 | skeleton → skeletal knight, skeletal mage, bone variants; giant rat |
| **1 Classic core** | humanoid: zombie, ratman, ogre, lizardman, troll, ettin, lich · quadruped: wolf, bear, deer, boar, hare | **76** | **100** | zombie, ghoul; ratman, ratman archer, ratman mage; ogre, ogre lord; lizardman; troll, frost troll; ettin; lich, Lich Lord; dire, grey, timber and white wolf, marsh hound, dog; brown, black, grizzly and polar bear; red deer, great hart; boar, pig; hare, rabbit (≈27) |
| 2 Flyers, crawlers, elementals | mongbat, harpy, gargoyle, earth/air/fire/water elementals, slime, giant spider, scorpion, serpent, headless one, mummy, wraith, cougar, alligator | 94 | 115 | + greater mongbat, stone harpy, stone and fire gargoyle, blood and poison elemental, dread/frost/mire spider, snake, giant/silver/lava/ice serpent, spectre, shade, bogle, panther, snow leopard, cat, hell cat, lava lizard (≈35) |
| 3 Dungeon and T2A | daemon, dragon, gazer, cyclops, terathan (2), ophidian, centaur, corpser, whipping vine, bog thing | 65.5 | 80 | + imp, ice fiend, drake, wyvern, white wyrm, elder gazer, titan, terathan drone/warrior/matriarch/avenger, ophidian warrior/mage/knight/matriarch, reaper, bogling, hell hound (wolf variant) (≈28) |
| 4 Farm and town animals | cow, sheep, goat, horse, chicken, bird | 41 | 48 | + bull, mountain goat, pack horse, llama, eagle (≈11) |
| **Total, batches 1–4** | **48 models** | **276.5** | **343** | ≈100 creatures |

Optional audio: 16 creatures have no sound of their own (`ECO.sndNote`). Ludo sound effects are 2 credits each; alert, attack and death for one creature is 6, so all 16 would be about 96.

Not costed: later-era creatures (gated in the catalogue until their systems exist), mounts as rideable animals, sea creatures, bosses that need new combat systems.

## Recommended first approval

Batch 1, ceiling **100 credits** (76 expected). It replaces every remaining bestiary v1 humanoid with Ludo art in the approved orc style, and proves the two rigs that the rest of the bestiary reuses: about 27 creatures for 100 credits, leaving about 775 credits.

Production order inside the batch: wolf first (one quadruped rig becomes six creatures), then bear, then the humanoids in spawn order (lizardman, troll, ettin, zombie, ratman, ogre, lich), deer, boar, hare. Gameplay for each new id is integrated in the same PR as its art (src/bestiary2.js pattern).
