# Batch 03 Stage 5: extended player campaign without GM (main v0.131)

Real Chromium (`/opt/pw-browsers/chromium`, Playwright), the committed build `Shardfall_v0.131.html`, desktop 1280x720. Characters made through `__CC.quick` (the creator's commit path), town Abeerdoom, 100 starting gold. GM mode was not used. Shop buying used the real shop panel Buy buttons; crafting used real key `E` at the station and real clicks on the category, recipe and **Make** buttons, with the **real dice** (nothing forced). Positions were set by script to stand beside each NPC or station (walking itself is covered by `tests/abeerdoom-smoke`); the skill-use panels were opened with real clicks. This pass did not use WebKit or a phone viewport.

## What was run
- **Bowyer chain** (Blacksmithy 34, Bowcraft 33, Tinkering 33): royal smith sells 2 iron bars (33 gp), anvil Make: 6 iron shards (86% shown, succeeded), joiner/bowyer sells pine, bench Make: 3 attempts of arrows gave 60 arrows (72% shown). The chain costs about 10 gp per 20 arrows and arrows sell for 1 gp each. A failed attempt loses 1 input and 1 tool use, exactly as the preview says. Bowcraft rose 33.0 to 33.1.
- **Tailor** (Tailoring 34): cloth 2 gp from the provisioner; shirt (79.75% shown) failed once and lost 1 cloth; bandages 4 of 4 succeeded (5 bandages each), Tailoring +0.1. Odds shown in the panel match the skill page (34.8 displayed, 34.0 real).
- **Economy check** (all roles that deal in these goods): shop sell prices are well under cost. Shirt costs 8 gp of cloth and sells for 4, cloak 14 and 8, five bandages 4 and 5, iron bar buys 16 and sells 6, scribe pen buys 10 and sells 4. Crafting for profit from shop-bought cloth is a loss; arrows (1 gp each, about 0.5 gp to make) and bandages are roughly break-even. Not a defect; noted for the owner as a design fact.
- **Scribe** (Inscription 34, Magery 33): Magister Vell sells a scribe pen and blank scrolls; the Skills page Inscription Use button opens the panel; the first recipe (Scroll: Stumble) is refused with "That spell is not in your spellbook." (intended: a scribe needs the spell). The panel was titled "undefined".
- **Cook**: the only Abeerdoom cooking fire is inside the Castle Kitchens (door south, 276,1030). Reachable on foot by a flood fill that treats doors as passable (covered by the existing smoke test too).
- **Alchemist**: Abeerdoom has no alchemy still. `STATIONS` for the town were forge, anvil, bench, bench, forge, anvil and fire; the only still is in Saltmarsh Quay's apothecary, far away.
- **Skill progression and recipe odds**: panel odds agreed with `SF.craftPlan` in every run; skill gain happened on both successes and failures, 0.1 per about 3 to 5 attempts at 34.0.
- Page and console errors: none in any run.

## Findings (ranked)
| ID | Pri | Finding | Status |
|---|---|---|---|
| SF-QA-036 | P2 | Abeerdoom (every new character's start) had no alchemy still, so an alchemist (Alchemy is a starting skill) could not craft poisons, antidotes or draughts anywhere near the start. | FIXED-TESTED in this PR: still at Mortar & Moon (`src/abeerdoom.js`); `tests/abeerdoom-smoke/run.py` (red on v0.131, green now) walks in, opens the still with Interact and brews lesser poison |
| SF-QA-037 | P3 | The Inscription and Cartography crafting panels were titled "undefined" (`STATION_N` had no entries for `scribe` and `map`). | FIXED-TESTED in this PR (`src/game.js`); same smoke file checks all five panel titles |
| note | design | Crafting from shop-bought cloth cannot make a profit (see economy line above); arrows are never recovered (pass 2). | open for the owner |
| note | UX | Tamer, bard and rogue start with no weapon (pass 2); not retested. | open (see pass 2) |

## NOT tested in this pass
Tinkering and cartography through the Make button; inscription success (needs a spell learned first); cooking through the real Make button; mining, lumberjacking and fishing gathers in the wild; real death and corpse recovery for crafters; equipment upgrades by crafting (armour, weapons); phone touch driving; WebKit/Safari; hour-scale play. Open PRs #214 to #222 were not merged into the tested build; none of them touches the still or the crafting panel titles.
