# The first hour: how long until something pays (2026-12-30)

Phase 3 of the owner's QA brief of 2026-12-29. Build: `main` 77ac0c80 (v0.366), offline, Chromium 1243, Linux container. No real phone, no
real controller, no live realm. How many real newcomers did what is private and not in this repository; this file has only what was measured on the build.

## What the walking costs
`tools/qa/quest_pace.py` measures the shortest way on foot from the giver to each step and back, round the walls (4.1 m/s walking, 5.3 running).
It sets the quest state to read the arrows, so it is a measurement and not a playthrough. Fighting, gathering and talking come on top.

| Errand | There and back | Running | Paid (before) | Gold a minute of running |
| --- | --- | --- | --- | --- |
| BW1 A Blade for the Watch | 28 m | 5 s | 15 and 5 bandages | (at the door) |
| LT1 The Stolen Letter | 361 m | 68 s | 35, 18 on the body | 47 |
| FT1 Footpads in the Outer Fields | 599 m | 113 s | 45, and loot | 24 |
| VY1 Roads of Light and Water | 301 m | 57 s | 15 | 16 |
| BD1 Binding Wounds | 266 m | 50 s | 10 and 5 bandages | 12 |
| LW1 The King's Peace | 301 m | 57 s | 10 | 11 |
| TJ1 Timber for the Hearth | 401 m | 76 s | 12, and the logs | 10 |
| **CG1 The Cemetery Gate** | **443 m** | **83 s** | **10** | **7** |

## Confirmed and changed

### R-01 The Cemetery Gate paid least for the longest walk to a single kill, and nothing until you were back (UX, medium)
- Repeat: new swordsman, Hale, A Blade for the Watch, then The Cemetery Gate; walk to the gate, put the skeleton down, walk back.
- Expected: something at the place of the work, and pay in line with Hale's other fights. Actual: an empty body and 10 gold.
- Source: `GQD.CG1`, `TUT_PRACTICE.grave` (`src/game.js`), `creatureRemains` (`server/src/world/world.ts`).
- Now: a purse of 15 gold on the body, 15 from Hale, once a character: 22 gold a minute, still under the footpads and the letter thief.
- Trap found on the way: online the body's contents were decided before the blow was judged. That was harmless for the letter thief, whom any blow
  counts for. For the skeleton a spell or an arrow counts nothing and it rises again after 20 s, so its purse could have been had over and over.
  Only the blow that moves the step finds the purse now (`counts`, `server/src/world/quests.ts`), as offline.
- Tests: `tests/server/unit/quests.test.ts` (spell, bleed, bow, blade, twice), `tests/abeerdoom-smoke/starter_integrity.py`, `run.py`.

### R-02 Two errands 73 m apart, and the arrow led home between them (UX, medium)
- Repeat: hold The Stolen Letter and The Cemetery Gate, finish either. Actual: the arrow leads 181 to 222 m back to Hale, then out by the same road.
- Now `leadOnWay` (`src/leads.js`): work in hand within 110 m comes first, said in one line. Only for a Greenhand, once for each errand, never after
  Stop tracking or Hide suggestions. Nothing is accepted and nobody is moved.
- Played by keys only from the character creator, one run each (`tools/qa/hale_round.py`), from the last Accept:

| | Before | After |
| --- | --- | --- |
| first gold | 181 s | 96 s |
| both paid | 297 s, 795 m | 180 s, 461 m |
| gold in all | 63 | 83 |

  One run each: the fights differ by chance (64 s against 38 s for the skeleton). The metres do not.
- Test: `tests/world-smoke/first_hour.py`.

### R-03 The line of help was silent in the hardest early fight, and wrong for mages in the yard (bug, medium)
- Repeat: walk up to the restless skeleton with the leather cap still in the bag. Actual: "Put on the leather cap", all through the fight, also when
  badly hurt. As a mage beside Hale's rats: "Press Q to pick one, then 3 for Arcane Arrow, and 3 again to throw it", though only a blade, mace or spear counts there.
- Source: `drillAbout`, `newTip` (`src/newtips.js`). Test: `tests/world-smoke/guidance.py`.

### R-04 Nothing told which errands newcomers give up (telemetry gap)
- Every stay that ended after the first errand counted as `stop:errands`, whatever was in hand. Now day totals `quest:<id>:take`, `:done`, `:held`
  (`server/src/ops/steps.ts`, `docs/server/NEWCOMER_STEPS.md`). The privacy page says so. Test: `tests/server/unit/steps.test.ts`.

### R-05 Hale offered up to six errands on one page, one of them for two players (UX, low)
- Repeat: new swordsman online, alone, Hale, Work. Actual: The Stolen Letter, A Blade for the Watch, Stand and Stand Down, The King's Peace, Shoulder to
  Shoulder and Footpads, all with an Accept button; the seventh, The Cemetery Gate, follows A Blade for the Watch.
- Now `workHtml` (`src/leads.js`): what is in hand, then as many offers as make three together (always one), those that suit you first, and one press for all the
  rest. The page only: no errand is locked, and the server's rules are as before. Shoulder to Shoulder waits for a player within 40 m or a party.
- That fewer offers keep more players is a guess, not a finding. Compare `quest:<id>:held` before and after.
- Tests: `tests/world-smoke/first_hour.py`; played online by two characters on a local realm (alone, then with company, both errands accepted by the server).

### R-06 After a long jump the arrow to trees, water or ore showed the old place for up to 15 s (bug, low)
- Found by the test above. Source: `grounds` (`src/leads.js`), which kept its answer wherever you were. Test: `tests/world-smoke/first_hour.py`.

## Seen, not changed
- **Hale's window opens on Lessons** when you come back with work in hand that is not finished, so his other work is behind the Work tab.
- **A Fire in the Wild** is about 790 m of walking for 15 gold and a bedroll; the way measured there stops 38 m short of one spot.
- **The King's Peace, Binding Wounds, Timber for the Hearth** pay 10 to 12 gold a minute of running. They teach; nobody is sent to them by the arrow alone.
- `tests/server/unit/items.test.ts` "a creature killed online leaves remains" fails now and then: a rare magic drop is not in the list it accepts. Once
  in one full run here, then 0 in 3 alone, with and without this change.

## Limits kept
No level, no mandatory chain, no free equipment, full loot untouched. The new gold is 20 a character, once.
