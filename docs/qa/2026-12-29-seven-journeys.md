# Playtest: seven characters, an hour each (2026-12-29)

Phase 2, journeys 1 to 7 of the owner's "adversarial real-player QA" brief (melee, mage, archer, tamer, miner and blacksmith, explorer
without quests, returning player), with the Phase 4 evidence for every confirmed fault. Journeys 8 to 10 are in
[2026-12-29-phone-pad-party.md](2026-12-29-phone-pad-party.md).

**Build:** found on v0.366 (`35394e34`) and v0.367 (`5b2f51d0`); every fault was checked again on v0.367 before this PR. The journeys
below were played on v0.369 with this PR merged in (melee: v0.367).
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

## The journeys

All on the final build, 60 minutes of play each, except melee (v0.367 with this PR). Gold counts what is carried.

| | 5 min | 15 min | 30 min | 60 min |
| --- | --- | --- | --- | --- |
| **Melee** (sword) | 4 errands paid, 208 gold, 11 kills | 7 errands paid, 227 gold, 15 kills | 330 gold, 42 kills, Swordsmanship 60.3 | 8 errands paid, 521 gold, 119 kills, Swordsmanship 73.1, 0 deaths |
| **Mage** | 223 gold, first spells thrown, first Moonglen errand under way | 6 errands paid, Moonglen by moongate, circle IV spell learnt, Magery 50.6, 129 gold | 27 gold after running out of reagents at 22:06; three small errands done | 2 gold, 23 kills, 9 errands paid, Magery still 50.6, 2 deaths (a sheep, a dock rat) once the reagents were gone |
| **Archer** | 227 gold, 10 kills, Archery 52.0 | 8 errands paid, 232 gold, crook made, bow lesson | 180 gold, 25 kills, Archery 63.0 | 142 gold, 59 kills, Archery 74.7, 0 deaths |
| **Tamer** | first hare tamed and stabled, 173 gold | horse tamed and ridden to Vespar, riding errand paid in the saddle, 1 death (to a horse) | 304 gold, four more animals tamed, fights beside a horse | 313 gold, 7 errands paid, Animal Taming 50.3, 3 deaths to horses (two were the script standing still) |
| **Miner and blacksmith** | first bar, dagger and repair all paid by 5:18 | 321 gold, first sales, a work order taken | 413 gold, Mining 53.2 | 522 gold, Mining 56.2, Blacksmithy 52.4, 0 deaths |
| **Explorer** (no errands followed) | out by the north gate, two roads, a wild place at 5:25 | three wild places, Mynoc on foot at 10:50, four shopkeepers met | 144 gold, 38 kills, Fencing 68.3 | 158 gold, 59 kills, Fencing 74.4, 0 deaths |
| **Returning player** | bank out and in, shopping, a lesson, gear on | footpads paid at 7:17, in the Sunken Bell from 9:37 | out again by the stairs, loot sold for 407 | 2,463 gold, 174 kills, Swordsmanship 78.0 to 90.3, 0 deaths |

**Death with gear to lose** (a middling fighter, not a Greenhand, in chain and ringmail): killed in the cemetery by a lich and its dead at
9:48. The ghost walked to the healer and was restored after 66 s, was told where the body lay (224 m, 11 minutes left), and was back beside it
95 s later. "Take all" gave back everything, all 563 gold included, and put the armour, sword and shield on again. The body was not looted, and nothing was lost or doubled.

### First times (minutes:seconds)
First kill within 0:03 to 0:15 (the market rats) for new characters. First piece of armour worn 2:45 to 3:15. First talk with a townsperson 2:53 to 4:20.
First sale: smith 9:14, melee 35:36. The explorer had no loot before 5:38 and needed no bandage before 16:25.

### Passed
- **Opening:** market rats, the king, Hale and the Stolen Letter, for melee, mage, archer, tamer and smith; the letter kept, sold and handed in.
- **Reload in play:** every journey, back in 12 to 19 s, in the same place, with the same pack, clothes, skills and errands; pets too.
- **Client and server:** in the runs in the table no page error, and the page and the server agreed on position, pack, gold and gear at every check.
- **Travel:** moongates, bridges, gates and doors on foot, dungeon stairs in and out, riding.
- **Trade and work:** bank, shops, lessons, a scroll learnt from the counter, mining, smelting, forging, repairs, a work order, bow and crook making, stabling.
- **Fights:** pursuit, bandages, poison, Riposte and other weapon procs, spells held and thrown, looting, fights beside a pet.
- **Pictures:** worn gear matched the paper doll and the sprite in the screenshots looked at. No systematic check of every item.

### Player experience, not changed
- **In war mode the second click on an animal strikes it.** A new tamer still stood in war mode from the market rats, clicked the horse they
  were to tame twice, and struck it ("Attack armed on horse"). It was then too angry to tame, and killed them. As designed (as in the old game); a line such as
  "Leave war mode (Tab) to tame it" would help.
- **A horse can kill a newcomer.** An animal that is struck, or that a failed attempt has angered, does not give up on a tamer who stands still: deaths at 8:46 in one
  run and 11:58 in another. A Greenhand loses nothing by it. (Two later deaths were the test player's own fault: it kept pressing Tame with every pet slot full.)
- **"You have no chance of taming this creature (grey wolf: 53.1)"** is clear, but from 50 to 53.1 only horses and quiet animals remain, and nothing names them.
- E beside a townsperson sometimes shows nothing the first time (Brega, Brother Cael, Nim Halloway, Nettle, Wendel Crane); a double-click opened
  the window each time. Seen in several runs, no exact steps found, so it is listed as suspected.
- The signs of wild places give nothing on E; their text comes by itself.
- The footpad errand is not offered to mages (it needs Tactics 10), and nothing says so.
- After a reload it takes two clicks on the start page to be back in the world.
- "Your horse cannot see you." follows "Pets attack" when a wall is between you, which reads as if the horse were blind.

### Balance, seen but not judged
- **A new mage runs out of money, and then stays poor. The one point here that wants a decision.** Arcane Arrow, the only attack spell they
  start with, burns a black pearl (5 gold) and a nightshade (1) for about 5 damage. Played twice: both mages bought the circle IV scroll (74 gold) and reagents, and both were
  out of pearls and money at minute 22 to 33. The second then did three small errands (34 gold), spent it on pearls, and had 2 gold from minute 34 to
  the end. Together the two bought 60 black pearls for 304 gold, and nearly everything near town that a mage can kill carries no gold. With no reagents a mage has only
  fists: a sheep and a dock rat killed this one. Magery stood still for the last 45 minutes. Ways out the test player did not take: skinning and selling hides, a dagger, picking
  other work. The melee player gained gold in the same hour; the archer went from 232 to 142, mostly on arrows.
  *Suggestion:* more reagents in the mage's starting pack or as gifts from the mage's first errands.
- A smith's hour paid about 340 gold after the lessons, less than a fighter's in gold but without risk. The test player kept digging with a
  full pack, so this is a low estimate.
- Self-bandaging at Healing 0 to 1 nearly always fails.
- The explorer, who skips the errands, still had no armour after an hour: nothing they killed carried any.

### Suspected, not confirmed
- The first press of E beside a townsperson (see above).

### Not tested
A real computer, phone or controller; browsers other than Chromium; the drawing of every item on the paper doll; a body looted by another player
(covered by the server tests only); dungeons below the first level of the Sunken Bell.

## Checks run on the final build
`npm run typecheck`; all 1,683 server unit tests; `barracks-rats.test.ts`, `target-got-away.test.ts`; `world-smoke/guidance.py`,
`first_hour.py`, `newcomer_play.py`; `magery-smoke`, `abeerdoom-smoke`, `sfx-smoke` (doors), `keys-smoke`, `pet-smoke`, `combat-smoke`, `controls-smoke`,
`layout-smoke` (`run.py` and `hud.py`); `check-build.py`. All pass. (`combat-smoke`'s reload part first lacked the old v0.16 build in this
container; it passed once that was fetched.) The other suites are left to CI.
