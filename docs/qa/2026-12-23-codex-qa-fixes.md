# Codex QA of v0.328: fixes and regression pass (2026-12-23)

Asked by the owner on 2026-12-23, from Codex's gameplay QA of v0.328 (commit 617c447). Every reported issue was reproduced, fixed
and tested, then the wider game was played and the suites were run.

- **Builds.** "Before" is `claude/train-e` 9fa1525. "After" is branch `claude/project-thread-03qcky`, on top of `claude/train-e` 7a16145.
- **Environment.** A one-core Linux container, headless Chromium, and a local Postgres 17, GoTrue and Mailpit from `server/dev/docker-compose.yml`. Only disposable characters and accounts; nothing touched the public or staging realm, and nothing was deployed.
- **Commits.** Train F (#845) carries CQ-01 to CQ-07 and the server test fixes. CQ-08 to CQ-10 and this report follow in this pull request, which is on hold until then.

Severity: **S1** blocks play or breaks the economy, **S2** hurts within minutes, **S3** visible but small, **S4** minor.

## Confirmed bugs, fixed

| ID | Bug | Sev | Where | Found by |
|---|---|---|---|---|
| CQ-01 | Practice creatures gave endless hides, and their bodies had the wrong name | S1 | offline and online | Codex |
| CQ-02 | Practice creatures could be tamed | S2 | offline and online | this pass |
| CQ-03 | "A Safe Place for Gold" paid for depositing anything | S2 | offline and online | Codex |
| CQ-04 | The bank lesson named a button the bank does not show | S3 | offline and online | Codex |
| CQ-05 | The first-loot hint was spent on an empty practice body | S3 | offline | Codex |
| CQ-06 | Phone target buttons lay over the player | S2 | phones | Codex |
| CQ-07 | Welcome messages, objective and controls panel overlapped | S3 | desktop and phones | Codex |
| CQ-08 | The offline game froze once for seconds, some minutes in | S2 | offline | this pass |
| CQ-09 | Talking to two Mynoc keepers after hours did nothing | S3 | offline | this pass |
| CQ-10 | "You fell 2 pine log." | S4 | offline and online | this pass |

### CQ-01, CQ-02 and CQ-05: practice creatures

![Before: a barracks rat leaves "Dock rat remains" with a Carve button. After: "Barracks rat remains", nothing to carve.](img/2026-12-23-codex/rat-before-after.jpg)

- **Repro (before).** Accept *A Blade for the Watch* from Sergeant-at-arms Hale, kill the yard rats and carve each body. Three waves gave 6 hides, and the rats keep coming back. The same worked on the restless skeleton in the cemetery drill, and for a second player on the server.
- **Cause.** The body was emptied of loot but stayed marked as carvable, and it was named after the species instead of the creature. The hint fired on any first kill.
- **Fix.** `killMon` and `tameStart` in `src/game.js`; `creatureRemains` and `tameStart` in `server/src/world/world.ts`. A practice body is saved as already carved, so a restart or reconnect opens nothing. Ordinary creatures, creatures called up by a Game Master, and quest progress work as before.
- **Tests.** `tests/abeerdoom-smoke/starter_integrity.py` (new): three waves killed by the player, a guard and others, save and reload, the skeleton, and an ordinary rat that still gives its loot, hint and one hide. `tests/server/unit/quests.test.ts`: owner and stranger, repeated spawns, saved and restored bodies.

### CQ-03 and CQ-04: the bank lesson

![Before: depositing smith tongs completes the gold step. After: it does not count.](img/2026-12-23-codex/bank-before-after.jpg)

- **Repro (before).** Accept *A Safe Place for Gold*, deposit smith tongs, withdraw them, claim. The reward was paid with no gold in the bank.
- **Cause.** The quest counted any deposit event, whatever was deposited.
- **Fix.** Deposit events now carry the number of coins moved, and the quest needs more than zero. "Deposit all gold" and one stack both count. Goods, worn pieces, bank notes, gold already in the bank and refused deposits do not. A saved quest that already counted its deposit keeps it. The text names Take, Take all and Withdraw, which are the buttons shown.
- **Files.** `src/game.js`, `server/src/world/quests.ts`, `economy.ts`, `world.ts`, `docs/server/QUESTS.md`.
- **Tests.** `starter_integrity.py` presses the real buttons, including a partial Take, Take all, a repeated claim and a reload. `quests.test.ts` covers the same cases on the server.

### CQ-06 and CQ-07: controls and text

![Before and after at 568x320 and 1280x720.](img/2026-12-23-codex/controls-and-text-before-after.jpg)

Fixed in the thread "Fix overlapping controls and text", branch `claude/project-thread-zlnukw` (56d0446). These results are that thread's, not re-run here.

- **Repro (before).** At 568x320 a tap on the player hit Target; at 667x375 it hit Last. At 1280x720 the message log ran under the controls panel.
- **Cause.** The target strip was fixed to the right end of the action bar, and the log and controls panel had fixed offsets.
- **Fix.** `src/actionbar.js` keeps a clear box round the player. New `src/hudfit.js` fits the log into the free space, and the controls panel uses two columns on low screens.
- **Test.** `tests/layout-smoke/hud.py` checks nine listed sizes and others between them, with both fonts, resizing, rotation and reload.

### CQ-08: the freeze

- **Repro (before).** Start a new offline character and play on. When the first adventurer set out on a long journey (after 6.7 minutes of game time in the profiled run), one game step took 2.9 to 3.7 seconds here. A faster computer freezes for less time.
- **Cause.** The first long journey built the whole travel graph, with all its path searches, in one step.
- **Fix.** The build now runs about 2 ms per drawn frame after the world opens (`navWarm`, `src/living.js`; `loop`, `src/game.js`). It was ready 16 seconds after entering the world. The finished graph is byte for byte the old one.
- **Test.** `tests/world-smoke/phase2.py` compares the graph built in slices with the graph built at once.

### CQ-09 and CQ-10

- **CQ-09.** Brega the forgemistress and Lark the fiddler gave no answer away from their post, and the page logged `Cannot read properties of undefined`. Their working hours are listed as "forge" and "rehearse", and the code looked only for "work". Fixed in `src/townlife.js`; tested in `tests/world-smoke/mynoc_people.py`, which fails on the old build.
- **CQ-10.** Fixed in `src/game.js` and `src/online.js`. No test of its own.

## Intermittent server tests, fixed

The item, equipment and trade tests took 150 to 250 ms of silence as success, and the trade tests waited 1.8 s of real time for a 1.5 s rule on the server's clock. A slow database broke both.

- **Fix.** `answered` and `offerSettled` in `tests/server/helpers.ts` wait, with a limit, for the server's own answer to that request, or for its clock and both players' trade pages. No assertion was removed, no sleep was lengthened, and no trade or pending-save rule was changed. The database ownership, accounting and reconnect checks are as they were.
- **Proof.** Plain CPU load did not reproduce the failures. A database slowed by 0.6 s per item write did:

| Suite, slow database | Before | After |
|---|---|---|
| items | 1 passed, 3 failed | 4 of 4 |
| trade | 1 passed, 2 failed | 3 of 3 |

`tests/loot-smoke/run.py` had the same weakness (a fixed 0.7 s wait for a window) and now waits for the window.

## What was run

| Check | Result |
|---|---|
| `npm run -s typecheck`, `tests/check-build.py` | clean |
| Client Node suites | 29 of 29, 2,467 checks |
| Server unit suite | 1,457 of 1,457 |
| Server suites on a real database (70 files) | 327 of 328 tests; the other is an environment failure, below |
| `npm run test:conservation` | 5,809 confirmed commands, 16 forced faults, 10 checks: no item or gold lost or created |
| Browser suites in `ci.yml`, with the world tests | 73 runs. On the final build everything passes except one check in `phase2.py`, which fails the same way on the old build on this machine (below) |

The server and most browser suites ran on 402378d. After joining main 67111cd (Train E), only the type check, the build check, the quest unit tests and `starter_integrity.py` were run again; the merge train's CI is the full run on that base. The later commits change the offline game, one online message and tests, and the suites closest to them were run again on the final build.

## What was played

Offline, in a real browser. "By hand" means real key presses and mouse clicks. The character was moved between places by script.

| Journey | How | Result |
|---|---|---|
| Creating a character | All 11 professions through the real creator; "Advanced" was not played | works |
| Moving, windows, save and reload | By hand, each of the 11 professions | nothing changed on reload |
| First quest fight | By hand: talk, accept, war mode, target, kill | works |
| Mining, felling, smelting | By hand | works |
| Preparing a spell, death, restoring at a healer | By hand; death set by script | works, Greenhand keeps belongings |
| Quest rewards | Script: 45 quests, double accept, early claim, repeated claim | nothing paid twice. 37 were completed; 4 are online only, and 4 (M1, S1, FI1, LS1) were not completed by the script |
| Random play | Script: 15,000 random actions (buttons, keys, purchases, sales, deposits, crafts, fights, deaths) over 11 characters, with a save and reload every 500 | found CQ-09; no lost, duplicated or invalid item |
| Long session | Script: 3 hours of game time in four places | memory level at 224 to 225 MB for the last 1.5 hours |

Online play is covered by the thread "Find and fix bugs before launch", on a local realm: all eight templates offered online at that time, all 27 starter quests, death, crafting, bank, trade, moongates, a dungeon and a server restart. Its later round (magic, taming, party, theft, murder, housing, ships, controller) was reported to this thread, but its full suites had not been run on it. Its fixes are in their own pull requests.

## Failures that are not game bugs

- **Environment.** `auth.test.ts`, the Google sign-in redirect: GoTrue has to reach accounts.google.com, which this container blocks.
- **Slow machine.** `equipment`, `loot`, `sfx` and `mynoc` failed while three jobs shared the one core, and passed alone (`loot` with its new wait). In `phase2.py`, "live loop" needs the game to run at half speed or better during the first three seconds after loading. It reached 0.36 to 0.37 here, and 0.30 to 0.40 on the build before the fixes, so CQ-08 did not cause it.
- **Test edited during the run.** `mynocppl` and `phase2.py` in world shard 2 failed on the first pass because the new checks ran against the build from before the fixes.

## Not fixed, or not confirmed

- **Seen by the bug hunt.** "Set snare" has no server side and says so.
- **Suspected.** The pixel font makes 5 look like S and 7 look like 1 at small sizes. Not measured, and a design choice.

## Not tested

- Real phones, tablets, Steam Deck, Safari and Firefox. Everything here ran in Chromium on Linux.
- The overnight soak. The launch lead owns it.
- CQ-06 and CQ-07 together with the other fixes in one build. The merge train is the first place they meet.
- Frame rate on real hardware. Frame times on this machine say little.
- Playing every quest to the end by hand, and every dungeon.
- Restart and database failure drills, and combat balance, which have their own threads.

## Commits

On `claude/project-thread-03qcky`:

| Commit | What |
|---|---|
| c3cfcb6 | CQ-01 to CQ-05 |
| 5ada324 | Intermittent server tests |
| 4f0cae4 | CQ-09, loot test |
| 029360c | CQ-10, test for CQ-09 |
| dd2d2b3 | CQ-08 |
