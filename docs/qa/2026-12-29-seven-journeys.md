# Playtest: seven characters, an hour each (2026-12-29)

Phase 2, journeys 1 to 7 of the owner's "adversarial real-player QA" brief (melee, mage, archer, tamer, miner and blacksmith, explorer
without quests, returning player), with the Phase 4 evidence for every confirmed fault. Journeys 8 to 10 are in
[2026-12-29-phone-pad-party.md](2026-12-29-phone-pad-party.md).

**Build:** found on v0.366 (`35394e34`) and v0.367 (`5b2f51d0`); every fault was checked again on v0.367 before this PR. The last
runs are on v0.367 with this PR and PR #1007 (the arrow round walls, doors that open) merged in.
**Where:** a private realm for each player (`tests/e2e/realm_server.ts`, `LIVE=1`: the living world, PostgreSQL 16), headless Chromium,
1100×700, keys and mouse. The live beta was not touched.
**How:** `tools/qa/journeys.py`. New characters made in the creator, played in real time with keys and clicks on what is on the screen.
No teleport, no GM, no gifts, no finished quests. The page and the server are only read, every 15 s, to see whether they agree. The one
thing set by hand is the returning player's past: skills, gear and bank.
**It is a script:** it knows the way round walls and reads names off the page, it does not judge looks or fun, and it is slower than a person in a shop.

## Confirmed faults, fixed in this PR

### SJ-01 Online, a target that got away holds your swing for ever, and the next one is "Attacking" but never struck (high)
- **Where:** every online fighter. Hit the melee player (minute 23, over 5 minutes), the explorer (minute 21, over 5 minutes) and the archer
  (minute 23, 11 minutes until stopped).
- **Steps:** attack a creature, let it run out of sight alive (or walk away from it), then choose another creature beside you.
- **Expected:** the attack is over, or the card says whom you are attacking.
- **Actual:** the card says "⚔ Attacking" over the new one, the button says "Armed · ready", an archer even reads "Aimed", and nothing is ever
  struck or shot ([three players](img/2026-12-29-seven-journeys/attacking.jpg)). What strikes you is not struck back either. On the server the melee player
  was still armed on a wounded creature 251 m away.
- **Cause:** `fightStep` (`server/src/world/world.ts`) kept `a.armed` until the target died. `combatTarget` (`src/hud-ui.js`) named the
  chosen creature, not the one the swing is armed on (`P.armT`).
- **Fix:** the server lets go of a target that is out of your sight (44 m) and says "Your target got away."; the offline game does the same
  (`attackTick`, `src/game.js`). The card says "Attacking" only of the creature you are attacking.
- **Test:** `tests/server/target-got-away.test.ts`.

### SJ-02 Online, the rats of "A Blade for the Watch" never attack the recruit (medium)
- **Steps:** take the errand from Hale, stand a step out of a sword's reach of a barracks rat.
- **Expected:** they "come at you first", as Hale says and as they do offline. **Actual:** they stand still. The melee player stood more
  than 90 s at 1.6 m from an idle rat.
- **Cause:** `think` (`server/src/world/creatures.ts`): no creature looks at anybody on guarded ground, and the yard is guarded.
- **Fix:** a drill's creature goes for the character it rose for, and for nobody else. **Test:** `tests/server/barracks-rats.test.ts`.

### SJ-03 "You strike by yourself. Stay beside it." is shown where you cannot strike (medium for a newcomer)
- **Steps:** arm a sword and stop 1.5 to 1.7 m from a rat. **Expected:** "Walk up to it". **Actual:** "Stay beside it", and no swing.
- **Cause:** `newTip` (`src/newtips.js`) allowed 0.3 m more than the swing does (reach + 0.05 m). **Fix:** the same number.
- **Test:** `tests/world-smoke/guidance.py`.

### SJ-04 Interact beside Tobias does the other thing than the errand asks (medium)
- **Steps:** take "Edge and Handle", stand between Tobias and the anvil, press E: first with the dagger still to make, then with it made.
- **Expected:** the forge, then Tobias. **Actual:** his shop while the dagger was to be made, and the forge once it was to be handed in, so the errand could not
  be finished with E. Offline and online.
- **Cause:** `errandHere` / `errandPerson` (`src/leads.js`): the errand's place counted only when it was a node, and the station came first even on
  "Return to". **Fix and test:** both, `tests/world-smoke/guidance.py`. The smith now hands it in at once.

### SJ-05 A new mage is never told that their spells have stopped teaching (medium)
- **Steps:** start a mage, play. **Expected:** Magery moves, or something says why not.
- **Actual:** Magery stayed at 50.0 for as long as the mage was played with those spells (25 minutes). With a circle IV spell it rose at the first casts. A new mage starts at 50.0 with circle I alone, and circle I teaches to 20.0,
  II to 34.3 and III to 48.6 (`SK.magCircleWindow`). Nothing says so. A circle IV scroll costs about 70 gold, which this mage had at minute 10.
- **Fix:** no rule or number changed. After fifteen such spells one line says which circle would teach and where its scrolls are, once a visit,
  and the spellbook's note lists the circles that still teach (`src/magic.js`, `src/online.js`). **Test:** `tests/magery-smoke/outgrown.js`.

### SJ-06 "Press Tame", but Tame is behind the ⋯ button (low)
- **Steps:** as a new tamer take the first taming errand and choose a hare. **Expected:** the button the errand names.
  **Actual:** it is one menu down. **Fix:** Tame stands on the card once you have begun Animal Taming or an errand asks for it (`tfModel`, `src/hud-ui.js`).
- **Test:** `tests/world-smoke/guidance.py`.

### SJ-07 "Saddle Up" does not see that you came on a horse (low)
- **Steps:** ride to Bree and take the errand. **Expected:** the riding step is done. **Actual:** "Ride a horse 0/1" in the saddle, until you
  get down and up again. **Cause:** only mounting was counted. **Fix:** accepting it in the saddle counts, offline (`gqAccept`,
  `src/game.js`) and online (`questCounter`, `world.ts`). **Tests:** `tests/server/unit/quests.test.ts`, `tests/abeerdoom-smoke/run.py`.

**Before and after:** SJ-01, 02 and 07 have server tests that fail without the change; the three checks in `guidance.py` were run on v0.366 and fail there. SJ-04
was also played again to the reward.

## Found here, fixed elsewhere
- **Locked in a shop after trading:** E at the shut door opened the shopkeeper's window again and a click read the sign (Wendel Crane; Hester
  Vane, more than 4 minutes). PR #1007.
- **Your own bandage showed no bar online.** Fixed in v0.367 (PR #1008).

## The journeys: NOT FINISHED (work stopped by the owner, 2026-12-30 06:02 UTC)

| Journey | Played on the newest build | Result so far |
| --- | --- | --- |
| Melee | the full 60 minutes | 8 errands paid, 119 kills, 0 deaths, 521 gold, Swordsmanship 73.1, no page error, page and server agree |
| Archer | about 57 of 60 minutes | 8 errands paid, 0 deaths at the 30-minute check, Archery 61.8 then |
| Mage | about 25 of 60 minutes | 6 errands paid at 15 minutes, 0 deaths, moongate to Moonglen, circle IV spell learnt, Magery rises |
| Returning player | 35 minutes in an earlier run | gear worn, bank, lesson, 14 minutes in the Sunken Bell and out again, 0 deaths |
| Explorer | 41 minutes, before the SJ-01 fix | three wild places and Mynoc on foot, 0 deaths |
| Tamer | about 20 minutes, on v0.366 | first taming errands paid, horse tamed and ridden at about 13 minutes |
| Miner and blacksmith | about 20 minutes, on v0.366 | smelting, dagger and repair errands paid |

**Left to do:** 60 minutes for the mage, returning player, explorer, tamer and smith; death and recovering a body with gear to lose; the regression suites on
the final build (`abeerdoom-smoke`, `sfx-smoke`, `world-smoke/guidance.py`, `check-build.py`); then the PR.
