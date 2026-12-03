# Single-player campaign, Stage 6 (second pass): main v0.131

Real Chromium (`/opt/pw-browsers/chromium`, Playwright from node), the committed build `Shardfall_v0.131.html`, desktop 1280x720. Characters made through `__CC.quick` (the creator's own commit path). Real key presses (Tab, Q, Space, E) wherever it was cheap, otherwise the game's own commands (`ACT.skuse`, `ACT.craft`, `talk`, `save`) with state read back from `__SF`. GM mode was not used. This covers what pass 1 (`SINGLEPLAYER_CAMPAIGN_STAGE6_2026-12-03.md`) listed as not tested, except SF-QA-034 (decided separately).

## What was run
- **Quay start and Brann** (swordsman, town Quay): welcome and tutorial lines, Brann's panel (needs standing within 4 m, as designed), Accept gives the wick, the wreck crab spawns, the beacon needs the dead crab, lighting it, Claim reward pays 40 gold and 5 bandages exactly once (a second Claim pays nothing), objective moves to Brine Road Gate. Pass.
- **Archer hunting** (Abeerdoom start, shortbow, 50 arrows): Tab, Q and Space with real keys; arrows leave one per release (exact), Archery, Anatomy and Tactics rise, the kill and loot work. Hare 1 arrow, rat 2, boar 8 to 18. Pass.
- **Bard** (lute kit): Peacemaking, Provocation and Enticement through the Skills page Use buttons: the target prompts appear, Musicianship rises, a failed song says so and the creatures turn on the bard. Success paths are covered by `tests/skills-smoke` (forced dice). Pass.
- **Tamer**: tamed hare, deer, boar and hound through the Use button (a pet each, loyalty 10), the five-pet limit text exists, pets attack on command, a pet and its health survive Save, reload and Continue. Pass.
- **Thief** (rogue): Hiding (a normal failed check at 50 is reported "can't seem to hide here"), Stealing from a named Abeerdoom shopkeeper: item taken, "You are caught stealing... criminal for two minutes", the 10 s cooldown message counts down; in Mynoc a warden killed the criminal at once in the protected road with belongings kept, as designed. Pass.
- **Every crafting recipe (206)** at skill 100 with materials, tool and station and the dice forced to success: all 206 produce the recipe's output (tailor 29, bowcraft 7, carpentry 7, alchemy 8, cooking 5, tinkering 10, cartography 4, inscription 64 with a full spellbook and a mage's mana, blacksmith 63 and mining forms 9). Every recipe tool (tongs, sewing kit, knife, map pen, scribe pen) is sold by an Abeerdoom shopkeeper. The Workbench, Alchemy still and Cooking fire panels open with E and list their recipes.
- **Skill progression**: Tactics 30.0 to 100.0 by real skill checks takes about 6,900 checks (50.0 after about 450, 70.0 after 1,200, 90.0 after 3,000). At the 700.0 total a gain in a Raise-locked skill takes points from the Lower-locked skill (mining 100.0 fell to 41.0 while parrying rose to 89.0, total stayed 700.0). The 225 stat total is covered by `tests/stats.test.js`; it could not be driven from the page (stats are derived).
- **Old saves**: characters made in v0.93 (Quay swordsman), v0.100 (Abeerdoom mage), v0.110 (Abeerdoom archer) and v0.110 (Quay blacksmith), saved after play, loaded in v0.131 through the title screen's Continue: name, town, position, gold, pack size, skill total, equipment and 49 skills all kept, no page errors. (v0.62, v0.66.1 and v0.74 builds are not in this clone's history.)

No page errors or console errors in any run.

## Findings (ranked)
| ID | Pri | Finding | Status |
|---|---|---|---|
| SF-QA-035 | P3 | Continuing a saved game always logged "Welcome to Saltmarsh Quay, <name>. Bank what you cannot afford to lose." even for an Abeerdoom or Mynoc character (the town name was only worked out for a brand-new character). | FIXED-TESTED in this PR (`src/game.js` boot: a loaded game says "Welcome back, <name>."); `tests/creation-smoke/run.py` checks the line after Continue |
| note | design | Arrows are never recovered: exactly one per release, hit or miss, nothing drops or can be picked up. A starter archer's 50 arrows cover about 25 rats or 3 to 6 boars; the workshop sells more. Not logged as a defect. | open question for the owner |
| note | UX | The tamer, bard and rogue templates start with no weapon. A tamer who meets a hound with a tamed boar at 72 HP died in under 30 s barehanded. Fits the templates; worth a hint line. | not logged as a defect |

## NOT tested in this pass
Phone touch driving of these skills; WebKit/Safari; hour-scale play; the 225 stat cap from the page; v0.62/v0.66/v0.74 saves; tailor, alchemist, scribe and bowcraft through the Make button and the dice (the recipe path was exercised with forced success only); selling stolen goods.
