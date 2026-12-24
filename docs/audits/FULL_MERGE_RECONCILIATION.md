# Anniabreen Online: full merge reconciliation audit

Owner brief: Asmax, 2026-12-18 08:24 UTC. Audited by Claude (Opus 5.5) with three Sonnet inventory workers, 2026-12-18.
Baseline: `main` at `7d6a096f4` (build v0.321), 709 pull requests, 682 branches, 1,652 commits on `main`.
Handover and re-run steps: [reconciliation/HANDOVER.md](reconciliation/HANDOVER.md). Data: [reconciliation/](reconciliation/).

Evidence levels used in this report:

- **Gameplay-verified**: a browser suite or a scripted run drove the built `Shardfall_v0.321.html` in Chromium during this audit and passed. Section 7 lists every run.
- **Source-verified**: the code is in `main`, called from gameplay or the server, and a test that CI runs covers it. These rows are `PRESENT_TESTED` in the inventories. This level does not prove that the feature works in a browser.
- **Not verified**: anything else. A status in a tracker, a PR description or a QA results file is not treated as evidence.

## 1. Executive summary

Almost all of the work that reached `main` is still there. Of 433 merged PRs, 313 still have at least 80 % of their added code lines in
`main`, and 144 more carry no measurable code. The 27 merged PRs below 80 % were rewritten on purpose by later work, and none of them
was lost. 146 PRs were closed without a merge but reached `main` through a merge train. I found no case where a merge, a train or a
conflict resolution silently threw away a finished feature. No test was deleted or skipped except the painted-sprite suite, which was
removed on purpose with the old sprites (#419).

**The gap is the other way round: a lot of finished work never reached `main`.** 50 open PRs hold about **10,600 lines of code that are not
in `main`**: 3,360 in the game client, 600 in the server and shared rules, 5,000 in tests, and 1,500 in tools. Owner-facing messages and a QA
results file already in `main` describe much of it as done. It includes:

- The whole controls overhaul, C1 to C14: 14 stacked PRs, #666 to #714.
- Paper doll v2: #696 and #698.
- Movable windows: #682.
- The 12-18 playtest fixes: #686.
- Pets learning from fights: #604.
- Discord sign-in and the owner's online-only decision: #588.
- The property restore drill: #602.
- Mynoc keepers' routines online: #369. It has been open since 12-11.
- The flee-at-rivers fix: #606 and #711.
- The winter snow speed-up: #684 and #691.
- Three 200-player server speed-ups: #694, #702 and #706.

The cause is not code loss. Every one of these PRs carries the `hold` label. Most are stacked on another open PR, several touch
`.github/` and so need a hand merge, and the queue has been lining them up faster than it lands them.

Players also do not always get what is in `main`. The website and the offline build at `/play/` come from the Pages workflow. On
12-18 it was cancelled six times in a row and then sat queued for over two hours behind 59 running CI jobs. The last successful deploy
was `5d5815672` at 05:30 UTC. The game file has not changed since then, but the site pages have. The staging server runs `c6079afc2`
(v0.321). `main` has newer server code under the same build number (#676, #707), and the server does not report which commit it runs.

**Readiness verdict: not ready for public launch.** The blockers are:

1. A live item-loss bug (FMR-001, P0). Its fix is open PR #716.
2. A live bug that stops desktop players from chatting online (FMR-003, P1). Its fix is in the unmerged controls stack.
3. The 200-player speed gate is failing, and the fixes sit in unmerged PRs (FMR-013).
4. The merge backlog (FMR-002).

None of these needs old work recovered from history. Each one needs a PR that is already open to be landed in a controlled order.

| Count | What |
|---|---|
| 709 | pull requests checked by code survival (`reconciliation/pr_survival.csv`) |
| 313 / 27 / 144 | merged: in main / rewritten by later work / no code to measure |
| 146 / 22 | closed unmerged: landed via a train or replacement / not in main (all 22 checked: superseded or prototypes, section 2.3) |
| 58 | open: 50 not in main, 6 already in main and should be closed, 2 partly in main |
| 39 | branches without a PR that carry commits not in main: 11 code branches (all superseded), 28 documents (section 2.4) |
| 462 | features and fixes inventoried (`inventory_claims.tsv` 93, `inventory_design.tsv` 163, `inventory_server_qa.tsv` 206) |
| 341 | of those source-verified (`PRESENT_TESTED`); 25 present without a CI test; 29 partial; 15 unmerged; 9 fix in an open PR; 8 open bugs with no fix |
| 23 | browser suites run against the built game in this audit: all pass (controls is flaky under CPU load), section 7 |

## 2. Branch and pull request reconciliation

Method (`tools/audit/pr_survival.py`):

1. Fetch every PR head as `refs/pr/<n>`. This includes PRs whose branches were deleted.
2. Take the PR's own diff from the point where it left `main`.
3. Look up every significant added line (14 characters or more, not punctuation only) in the same file on `main` today.

The tool skips generated files: the build HTML, `*-art.js`, manifests and the exported world data.

Two caveats. The cloud clone was shallow (51 commits), so every merge base was wrong until `git fetch --unshallow`. The tool now
refuses to run on a shallow clone. Also, a line that was reformatted counts as missing, so a low number is a reason to read the PR,
not proof of loss.

### 2.1 Merged PRs (433)

313 are in main (`IN_MAIN`). 27 are `IN_MAIN_EVOLVED`, meaning less than 80 % of their lines are present. I read every one of them:

| PR | Survival | Why lines are missing | Verdict |
|---|---|---|---|
| #142 GM spawn list names material and quality | 0/10 | `gmLabel` rewritten as `gmLabelOf` + `gmFit` (`src/gm.js:166,242`), same behaviour plus studs | SUPERSEDED (kept) |
| #249, #252 turned buildings | 11/46, 22/60 | building rows re-placed by the Abeerdoom masterplan (#258, #269) | SUPERSEDED (kept) |
| #447 icon pack v1.0.7 | 1/6 | pack is now v1.0.11 (`src/backpack-icons.js`) | SUPERSEDED (kept) |
| #419, #537 /launch/ page and its gate | 66/190, 0/12 | site moved to the domain root, game to `/play/` behind the tester lock (owner 12-17) | SUPERSEDED (kept) |
| #103 war mode online | 12/22 | `src/online.js` war handling rewritten with the PvP law (#351) | SUPERSEDED (kept) |
| #245 flaky tick test | 2/8 | wall-clock budget replaced by the synthetic yardstick (#417) | SUPERSEDED (kept) |
| #57-#62, #104 server v1 stages | 72-79 % | gateway/combat rewritten by MP-02-03, the law and later stages | SUPERSEDED (kept) |
| others (#23, #47, #92, #102, #110, #141, #248, #262, #269, #273, #275, #332, #424, #445, #466, #471, #477, #491) | 40-79 % | README sections, version strings, retuned numbers, or rows re-placed | SUPERSEDED (kept) |

No merged PR's feature was lost. For the riskiest trains, I traced lines that later disappeared to the commit that removed them:
`5c0d80172` (v0.310), `289f4902b` (v0.265) and `d4474a344` (v0.255). Each removal was an edit of a shared line, such as the
`stats = {...}` counter object or an import list. None was a deletion, so no train overwrote a file with an older copy.

### 2.2 Open PRs (58)

All open PRs except the QA reports carry `hold`. The `class` column is from `pr_survival.csv`.

**Already in main: close them.** #377 (housing step 1, 98 %, landed as #400), #413 (Sunken Bell kit, 93 %, landed via #477 and the
art train), #422 (train B, 94 %, landed as #426), #454 (Deck draw speed, 98 %, landed in #457), #584 (tailoring, 98 %, landed in the
v0.313 train `9dbe89b4e`), #699 (upright carry, 91 %, landed in the art train `d6fad1f47`; check the remaining 9 % before closing).
**Partly in main:** #507 (rename, 85 %: the rename landed another way; the rest is stale), #548 (wiki part 1, 67 %: rebase and re-check).
**Superseded:** #115 (alligators and serpents, open since 11-30 after the automerge failed on a conflict; Bestiary 2.0 added both creatures, so close it).
**Replaced:** #606 is replaced by #711 (#711 carries its diff).

**Not in main (50 PRs, about 10,600 unique code lines).** Grouped by system, oldest first:

| Group | PRs | State |
|---|---|---|
| Online Mynoc keepers' routines (MP-04-02h) | #369 | open since 12-11, no comments; the backlog row says Open |
| Discord sign-in + online-only realm (owner decision 12-16) | #588 | `.github` touched, needs a hand merge; the owner's decision is not recorded in main (FMR-005) |
| Launch plan, tracker, release gates, go/no-go | #597 (docs) | launch control documents exist only on this branch |
| Load recheck, Pages retry | #600 | |
| Restore drill with every kind of property | #602 | a launch gate (LGN, QAF-083) |
| Pets learn from fights | #604 | the website PR #672 describes it too |
| Flee at rivers | #606 → #711 | owner-reported 12-17, still live on v0.321 |
| QA reports (docs only) | #629, #631, #637, #646, #690, #708, #709 | the findings are only on branches; several reference fixes |
| Controls overhaul C1-C14 | #666, #668, #669, #671, #673, #674, #675, #680, #683, #687, #688, #692, #697, #701, #703, #712, #714 | 14-deep stack, two competing trains (#673 "replaces #668 #669 #671" and #701 "final QA of the whole line") |
| Sprite frames for falls, riding and lunges | #667 → #695 | |
| Furniture wood art | #670 | |
| Navigation metrics | #677 | |
| Hide untasted food poison online | #678 | |
| Movable windows | #682 → #693 | |
| Winter snow speed and readability | #684 → #691 | |
| Phase-3 sim speed test robust | #685 | |
| 12-18 playtest fixes (stamina, doll = world figure, minimap, signs) | #686 | failed `smoke (2)` twice on 12-18 (minimap overlap, then a flaky fps check) |
| 200-player server speed-ups | #694 → #700 → #702 → #706 | the launch speed gate depends on them (FMR-013) |
| Paper doll v2 | #696, #698 | owner review pending |
| Two-storey stair art | #705 | |
| Fleeing animals (replacement) | #711 | |
| Death/Hit wider sprite cells | #713 | |
| Test rng alias fix | #715 | |
| Ground piles keep player items (P0 fix) | #716 | FMR-001 |

### 2.3 Closed without merging, not in main (22)

I checked each one by hand. Every one is either SUPERSEDED or an abandoned prototype, and nothing is lost:

- **Prototype humans, paper doll and painted art, replaced by the 3D sprites and later the painted doll** (#601, #686, #698): #35, #36, #37, #39, #40, #41, #42.
- **#32: T2A attributes v0.30.** Superseded. Stats live in `src/stats.js` with `tests/stats.test.js`.
- **#29: inventory and save fixes v0.28.3.** Superseded. `SF.transfer` conservation and save round trips are covered by `tests/inventory.test.js` and `stability-smoke`.
- **#125: GM spawns keep quality.** Superseded by #142.
- **#140: 200-hunter load test.** Superseded by MP-10-01 #372 and the load runner.
- **#158: online death look.** Superseded. Death events and ghost handling are at `src/online.js:1585`.
- **#119, #261: market stalls and lived-in inns.** Landed in train #262. `awning_market` is in `src/game.js`.
- **#408, #513, #514: launch page.** Superseded by the root site.
- **#556: weapon grip shifts.** Superseded by #615, which re-rendered the weapon sheets.
- **#558: archer arms.** 75 % present; landed through #561.
- **Version-bump trains whose content landed under another number:** #224, #231, #233, #294, #330, #441, #463.

### 2.4 Branches without a PR

[reconciliation/branches_without_pr.md](reconciliation/branches_without_pr.md) has the full list. All 11 code branches are superseded,
and I checked each against main. 28 QA and design reports exist only on branches, so nobody reading `main` can find them (FMR-018).
Stashes and worktrees: the cloud clone has none, and I could not inspect local stashes on the owner's PC from here (FMR-019).

## 3. Feature status inventory

Three workers went through every source of promised or completed work, and I spot-checked their output (PX-01 `OW_KEYS`,
SF-QA-006 `C.wrap`, SF-QA-030 `overStrength`, `openPanel` → `resetInput`: all confirmed). The sources were:

- `marketing/FEATURE_TRUTH.md`, the CLAUDE.md standing decisions and `docs/STANDING_DECISIONS.md`.
- The UOR, SBX and CRAFT trackers, plus the dungeon, building, housing, ship, mount, vendor and banner-war plans.
- The MP backlog, the capability matrix and the server status.
- The QA registers, and the 12-17 and 12-18 audit result files.

Each row cites a file and line and a covering test:

- [inventory_claims.tsv](reconciliation/inventory_claims.tsv): public claims and standing decisions, 93 rows.
- [inventory_design.tsv](reconciliation/inventory_design.tsv): design trackers and plans, 163 rows.
- [inventory_server_qa.tsv](reconciliation/inventory_server_qa.tsv): server backlog and QA fixes, 206 rows.

| Status | Claims | Design | Server/QA | Total |
|---|---|---|---|---|
| PRESENT_TESTED (source-verified) | 66 | 111 | 164 | 341 |
| PRESENT (no CI test) | 8 | 13 | 4 | 25 |
| PARTIAL | 12 | 12 | 5 | 29 |
| UNMERGED | 1 | 1 | 13 | 15 |
| OPEN_FIX_UNMERGED | | | 7 | 7 |
| OPEN (no fix anywhere) | | | 7 | 7 |
| ASSET_MISSING | | 1 | | 1 |
| SUPERSEDED | 1 | | 4 | 5 |
| NEVER_IMPLEMENTED | | 1 | 1 | 2 |
| PLANNED (honestly marked) | | 20 | | 20 |
| UNVERIFIED | 5 | 4 | 1 | 10 |

By system, in short. The detailed rows are in the TSVs.

- **Character and equipment.** Creation, slots, 3D world sprites, material tints and exceptional names are source-verified, and the creation, equipment, paperdoll and backpack suites passed (section 7). Open items:
  - The paper doll still uses family stand-ins for 13 weapon families and lacks robe, cloak and tabard. Doll v2 (#698) is unmerged.
  - Jewellery is not drawn on the world figure (ASSET MISSING, DSN-034).
  - The sai is invisible on men (QAF-064, open, no PR).
- **UI and controls.** The legacy keyboard, hotbar, gamepad and Deck code is in main and tested. Everything in the 12-17 controls brief is unmerged: rebinding, profiles import and export, Quick Bind, controller layers, touch controls, Last Target and the 12-slot bar. Also unmerged: windows that keep you walking (QAF-052), Enter chat online (QAF-054, a live S1 bug) and movable windows (#682).
- **Combat and magic.** All 49 weapons and their procs, spells, precasting, bandages, poison, death, corpse looting, PvP law, guilds and banner war are source-verified. The combat and magery suites ran (section 7). Gaps:
  - The server does not drop over-strength gear when a buff ends (SF-QA-030, PARTIAL).
  - The weapon balance gates run only by hand (CLM-045).
- **Crafting and economy.** All CRAFT-01 to CRAFT-16a stages are in main, and so are shops, purses, banking, notes, vendors and trade. Gaps:
  - The committed crafting manifests are stale: `registry.js --check` fails (DSN-062).
  - Five binding economy gates are not in CI (FMR-009).
  - There is no home oven (DSN-043).
- **World and NPCs.**
  - All six dungeons, the towns, doors, storeys, wilds, boats, ferries and moongates are source-verified. Several world suites passed (section 7).
  - Mynoc keepers' routines online is unmerged (#369).
  - Fleeing animals freeze at shores; the fix is unmerged (#711).
  - Only Abeerdoom has upper floors (DSN-107).
- **Progression.** Skills, gains, the trainer cap, starter kit and tutorial quests are source-verified. "Pets learn from their fights" is unmerged (#604).
- **Multiplayer and infrastructure.**
  - Accounts, Google and Apple sign-in, the authoritative server, ack-after-commit, the item-integrity quarantine, backups and GM roles are source-verified.
  - Discord sign-in and online-only are unmerged (#588).
  - The property restore drill is unmerged (#602).
  - The 24 h soak has no recorded result (QAF-084).
  - The welcome message still sends `serverAuthoritative:false` (SRV-003). This is probably deliberate, but it is undocumented.

## 4. Regression report (silent regressions)

| Check | Method | Result |
|---|---|---|
| Whole files replaced or old versions reintroduced | survival of every merged PR; removal commit of every lost line in the 3 worst trains (section 2.1) | none found |
| Conflict resolutions discarding work | same; plus PRs closed after automerge conflicts (#115) | #115 only, superseded |
| Tests removed | every test file deleted on main's first-parent history | only `tests/painted*` (#419, intended) |
| Tests weakened or renamed away | every `test('...')`/`it('...')` name ever added to unit suites (1,221) vs now (1,258): 23 names gone | all 23 rewritten under the new rules (PvP law, spell coverage, yardstick budgets); none dropped without a replacement |
| Tests disabled | `.skip(`, `xit(`, `todo(` in `tests/` | none |
| CI lines removed | `ci.yml` history | only `painted` (intended) |
| Suites that exist but never run | every test file vs every workflow, `package.json` and the world-smoke list | **FMR-008**: 2 unit suites, 2 world suites, `rename-smoke`, `mynoc-smoke/playtest.py`, `perf/phone.py` never run in CI |
| Fixes later undone | `git log -S` on guard snippets of every fixed QA finding (worker 3) | none found |
| Features documented as fixed but not in main | QA results file vs main | **FMR-004**: 17 findings marked Fixed in `docs/qa/2026-12-18-player-experience-results.md` are only in open PRs |
| Offline/online parity breaks | worker 3 + spot checks | **FMR-007** Strength rule offline only |

## 5. Missing implementation and asset inventory

| Item | Kind | Where | Recovery |
|---|---|---|---|
| Jewellery worn on figure and doll | ASSET MISSING | DSN-034 | doll part in #698; world sprite needs renders (owner PC) |
| Paper doll robe, cloak, tabard and 13 weapon stand-ins | ASSET (unmerged) | QAF-044, QAF-063 | #698 |
| Sai invisible on men; dagger and kryss hidden facing S/E | OPEN | QAF-064 | new art task |
| Leather cap and seven blade icons look alike; 78 letter icons | ASSET | QAF-065, QAF-067 | #714 for the letter icons; the rest needs a priced Ludo batch (owner) |
| Stair piece and joist band | ASSET (unmerged) | DSN-108 | #705 |
| Tower, keep and castle house plans | NEVER IMPLEMENTED (honestly `later: true`) | DSN-017 | later (owner PC) |
| Housing end-to-end test | NEVER IMPLEMENTED | DSN-059 | FMR-016 |
| Party speech; guild charter in a house | PARTIAL (design deviation) | DSN-008, DSN-009 | owner call |
| War horses | NEVER IMPLEMENTED (docs say so) | SRV-087 | later |
| Home oven | PARTIAL | DSN-043 | small content task |

## 6. Production deployment comparison (12-18, 09:20 UTC)

| What | Value | Matches main? |
|---|---|---|
| main | `7d6a096f4`, build v0.321 | |
| Last successful Pages deploy | run 50232727635 at 05:30, commit `5d5815672` | **no**: 8 commits behind (site content #661-#664 and #681, #689, #704) |
| Pages runs since | 6 cancelled (each push cancels the waiting one), 1 queued from 07:06 and running at 09:18 | starvation, FMR-006 |
| Actions at 09:05 | 59 runs in progress, 16 queued | runner capacity is shared by CI and deploys |
| Website https://anniabreen.com/ | says "v0.321 · Coming December 2026" | build number yes, page content stale |
| /play/ (tester lock) | serves `game.599ce05b22ba.bin`, encrypted; the game file has not changed between `5d5815672` and main | game yes (by diff), not opened (no password here) |
| Staging server (anniabreen-test) | Deploy server run 50178148204 at 22:57 on `c6079afc2`; realm watch 08:52: health 200, ready 200, 48 in world (soak bots) | **no**: main has newer server code under the same v0.321 (#676 auth, #707 regrowth) |
| Production realm | not created (launch NO-GO) | n/a |
| Client/server compatibility | `server/data/release.json` binds protocol 8 and a sha256 of the rules files | good, but no git commit is reported anywhere (FMR-010) |
| Service worker / CDN | Pages `cache-control: max-age=600`; the play lock fetches the game with `cache: 'no-cache'` and names it by salt (#659) | no stale-cache risk found |
| Database migrations | `supabase/migrations/` applied by the deploy workflow | not compared live: staging DB not reachable from this sandbox (proxy 502 on test.anniabreen.com) |

## 7. Gameplay verification

Every run used the committed `Shardfall_v0.321.html` (main `7d6a096f4`) in Chromium 1243,
headless, through the repository's own browser suites, which drive the game as a player does (keys, clicks, windows, saves, reloads).
Online play (two clients against a server) was not run in this audit: the server needs Postgres and Docker, and the suite runs in
CI (`server.yml`). Real phones, a real Steam Deck and a real gamepad were not available: those rows stay unverified.

| Suite | What it drives | Checks passed | Result |
|---|---|---|---|
| creation | new character wizard, presets, save replace + backup | 130 | PASS |
| equipment | equip by material/quality, windows reopen after reload | 103 | PASS |
| paperdoll | painted doll drawn for both bodies and materials | 40 | PASS |
| backpack | bag modes, sort, tooltips, carry weight | 51 | PASS |
| ui | HUD and windows on desktop and phone sizes | 103 | PASS |
| keys | key bindings, WASD with windows | 39 | PASS |
| controls | right-mouse walk/steer, Shift run, select/attack, war mode with windows open | 26 | PASS alone; under 3-way CPU load 2 timing checks failed ("moving the pointer while holding steers the walk"): timing-sensitive, flaky |
| gamepad | controller walk, menus, loot window | 42 | PASS |
| combat | melee, archery, first aid, bosses, phone play-test fight | 14 | PASS |
| magery | casting, precast hold, targeting, cancel, spellbook migration | 17 | PASS |
| loot | kill and loot corpses, item integrity, stealing persistence | 81 | PASS |
| death | death, ghost, resurrection, ghost on dungeon stairs | 27 | PASS |
| skills | skill gain, trainers, stealing | 64 | PASS |
| craft-ui | crafting window, recipes, exceptional | 48 | PASS |
| housing | deeds, placement, furniture, rares, offline houses | 114 | PASS |
| ships | player ships offline | 27 | PASS |
| stability | save/reload round trips, conservation | 32 | PASS |
| hollowdeep | dungeon entry and levels | 19 | PASS |
| abeerdoom | capital layout, citizens, guards, draw cost | 203 | PASS |
| rename | v0.300 save (old name) loads in v0.321 | 6 | PASS |
| inn_seats | townsfolk inn seats (not in CI) | 7 | PASS |
| trade_goods | town trade goods (not in CI) | 12 | PASS |
| perf-phone | phone frame time under 6× CPU throttle (not in CI) | 6 | no failures; measurement still running when the report was written (e.g. landscape quay noon 10 fps, portrait Mynoc night 2 fps at 6× throttle) |

Also run by hand: `node tests/housing.test.js` and `node tests/ships.test.js` (never run by CI): ALL PASS.

**Gameplay-verified (offline build v0.321, desktop and phone viewport, Chromium):** these all passed in this audit:
- character creation
- equipping by material and quality
- paper doll drawing
- backpack
- HUD and windows
- keyboard and right-mouse movement
- emulated gamepad
- melee and archery
- spellcasting and precasting
- looting
- death and resurrection
- skill gain
- crafting
- housing
- ships
- save and reload
- a dungeon
- the capital
- loading an old (v0.300) save

**Not gameplay-verified in this audit:**
- **Online play.** Two clients and a server need Postgres and Docker. CI's `server.yml` runs those suites, and staging's realm watch reports health 200 with 48 bots in the world.
- **Real phones, a real Steam Deck and a real gamepad.** Only emulated viewports and the Gamepad API stub were used.
- **The password-locked `/play/` build.** It is encrypted, and its password is not available here.
- **Everything that exists only in open PRs** (section 2.2).


## 8. Findings

Priorities follow the brief: P0 data loss, security, duplication, game-breaking; P1 broken or missing major systems; P2 incomplete
features and integration; P3 visual and minor.

### FMR-001 (P0): dropped items can vanish into special ground piles (live on main and staging)
- System: server ground, housing ruins, merchant cargo. Expected: a player's dropped item stays theirs. Actual: a drop joined the nearest pile of any kind and renewed it to 10 minutes. That cut fallen-house ruins from an hour to 10 minutes and let merchant cargo reclaim player items.
- Found by: independent QA PR #709 (`docs/qa/2026-12-18-ground-trade-audit.md`, branch `qa/2026-12-18-ground-trade-audit`); three red probes reproduce it on v0.321 / `6aff57c`.
- Fix: open PR #716 (hold, no-bump), branch `claude/project-thread-15wfvl`, server only.
- Recovery: land #716 first, before any other server PR; deploy to staging; keep #709's probes as regression tests in `server.yml`.
- Production: staging affected. There is no production realm yet.

### FMR-002 (P1): 50 finished PRs not in main; the merge line cannot keep up
- Expected: work reported as done is in main. Actual: about 10,600 code lines in 50 open PRs (section 2.2). The oldest is #369 (12-11). The controls stack is 14 PRs deep, with two competing trains (#673 and #701).
- Root cause: every PR waits on `hold`. Stacks grow on top of stacks, so one failing base blocks everything above it. `.github` changes need a hand merge. Builders stop at an open PR (by rule) and nobody owns the oldest ones.
- Recovery: work the order in section 9, one landing at a time, oldest and smallest first, then each stack from its base. Close the 6 PRs that are already in main and #115. Pick one controls train (#701 contains the line) and close the other.
- Test requirement: after each landing, `tools/audit/pr_survival.py` must show the PR as `LANDED_VIA_OTHER_PR` or `IN_MAIN`.

### FMR-003 (P1): online desktop players cannot open chat (live on main)
- `src/online.js:1166`: `OW_KEYS` has no `Enter`, so the online key handler swallows it. Found as PX-01 (S1) in the 12-18 player-experience audit. Fixed in #692, which is stacked inside the controls line. Main does not have the fix.
- Recovery: land the controls line (FMR-002). If that slips, cherry-pick only the `OW_KEYS` and `chatKeyFree` change onto main as its own PR, with the `tests/keys-smoke/windows.py` case.

### FMR-004 (P1): a results file in main says 17 findings are fixed that are only in open PRs
- `docs/qa/2026-12-18-player-experience-results.md` (merged as #704) marks these Fixed: PX-01 to PX-07, UX-01, UX-02, UX-04 to UX-10, QAF-052 to QAF-062. In `main`, `openPanel` still calls `resetInput()` (`src/game.js:3603`), and a harmful held spell still hits the caster at its own feet (`src/magic.js:151`). Their tests (`tests/keys-smoke/windows.py`, `grid.py`, `tests/layout-smoke/`, `tests/equipment-smoke/look.py`) are not in main.
- Root cause: "fixed" was written when the fix PR opened, not when it landed.
- Recovery: change those rows to "fixed in PR #n, not yet in main" now. The definition of DONE in section 10 forbids this pattern from now on.

### FMR-005 (P1): owner decisions and launch control docs exist only on unmerged branches
- The owner's 12-16 decision ("once public server is up, no more single player") and Discord sign-in are only in #588. `docs/STANDING_DECISIONS.md` in main does not have the decision, although CLAUDE.md requires recording it in the same PR.
- The launch plan, tracker, release gates and go/no-go are only in #597. The pet-growth site page is only in #672.
- Recovery: land #597 (docs only, no bump) and #588 (hand merge). Until then, add the decision to `docs/STANDING_DECISIONS.md` in a docs-only PR.

### FMR-006 (P1): website deploys starve behind CI
- Pages has `concurrency: pages, cancel-in-progress: false`. Each new push replaces the waiting run, and the job waits for a runner behind every CI job (59 in progress at 09:05). From 05:30 to at least 09:18 UTC on 12-18, no deploy finished, so the site lagged main by 8 commits.
- Recovery: give deploys priority. Either run CI's heavy smoke jobs only on PRs and not again on main pushes that already passed as a PR, or cap the number of parallel smoke shards. Have `realm-watch` (already scheduled) compare the live site's build and commit with main and fail after 60 minutes of lag (section 10, `tools/audit/release_check.py`).

### FMR-007 (P1): the Strength requirement is not enforced online
- Offline, gear whose Strength requirement rises above the character's Strength when a buff ends goes back to the pack (`src/game.js:126` `strDropped`, SF-QA-030, v0.128). The server has no `overStrength` call (`grep server/src shared`: none). `src/magic.js:519` says "the server ... will apply the same rule", but it never did.
- Impact: online players keep wearing gear they could not put on (exploit protection).
- Recovery: add the same rule in `server/src/world` wherever stats change (buff expiry, hex, stat loss), using `SF.EQ.overStrength`, with a `tests/server/unit` case.

### FMR-008 (P2): test suites that exist but CI never runs
- Not run: `tests/housing.test.js` and `tests/ships.test.js` (absent from the unit loop at `ci.yml:62` and required by no other suite), `tests/world-smoke/inn_seats.py` and `trade_goods.py` (absent from `run.py`'s list), `tests/rename-smoke/run.py` (the save-compatibility check for the rename), `tests/mynoc-smoke/playtest.py` and `tests/perf/phone.py`.
- Correction to the inventories: `law.test.js`, `skills-gain.test.js` and `skills-mech.test.js` do run. `tests/world.test.js:257` and `tests/skills.test.js:72` require them, so the rows that call them unrun are wrong. `release_check.py` follows such requires.
- In this audit, `housing.test.js` and `ships.test.js` passed by hand. Section 7 has the browser ones.
- Recovery: add them to CI in one PR. `tools/audit/release_check.py` now fails on any test file that no workflow runs, unless it is listed as a helper.

### FMR-009 (P2): binding gates run only by hand; crafting manifests are stale
- Standing decisions say these must pass: `node tools/combat/weapon_balance.js`, `weapon_matrix.js`, `server_parity.ts`, `tools/economy/shop_purses.py`, `tools/economy/trade_routes.ts`, `node tools/crafting/registry.js --gate` and `npm run test:economy`. No workflow runs any of them.
- `registry.js --check` reports `recipes.json` and `summary.json` out of date, so the committed manifests do not match the code.
- Recovery: one "gates" job in `ci.yml` that runs the fast gates on PRs touching `src/`, `shared/` or `server/`, plus the economy sim nightly. Regenerate the manifests in the same PR.

### FMR-010 (P2): no release identity for server builds
- PRs labelled `no-bump` change server code (#676, #707) without a new build number. Staging reports v0.321 for both `c6079afc2` and `main`. No endpoint reports the git commit.
- Recovery: bake `GIT_SHA` into the Docker image in `deploy.yml` and return it from `/api/health` and `/api/config`. Show it in the client's About line. `release_check.py` compares it with main.

### FMR-011 (P2): stale status documents
- CLAUDE.md says Wyrmhold "stays sealed until built". It is built (`src/wyrmhold.js`, `wyrmhold-smoke` in CI).
- `docs/design/DUNGEONS.md` says dungeons are offline only. Six are online (`tests/server/unit/dungeons.test.ts`).
- SHIPS.md line 3 says step 2 is unbuilt. It is built.
- The CRAFTING_TRACKER "in PR" rows are all merged.
- FEATURE_TRUTH lists #584 and #585 as Planned. Both are in main.
- FEATURE_TRUTH's browser row cites `Shardfall_v0.311.html`.
- MOUNTS.md says the rider art is a stand-in. The Ride and RideRun sheets are in.
- The go/no-go file lists #590, #595 and #596 as unmerged. They are in v0.316.
- The QA registers still mark 18 fixed findings (SF-QA-001 to SF-QA-031) as open.
- The capability matrix section 6 and the STATUS lockfile blocker are stale.
- Recovery: one docs-only PR. This report does not edit them, to keep its own PR reviewable.

### FMR-012 (P2): open PRs that are already in main or superseded
- Close: #377, #413, #422, #454, #584, #115, and #606 once #711 lands. Close #699 after checking its last 9 %. Re-check #507 and #548.

### FMR-013 (P2): the 200-player launch speed gate depends on unmerged PRs
- The 12-17 go/no-go gate is tick avg < 15 ms. The last measured value was 16.3 ms (QAF-082). The speed-ups are in #694 → #700 → #702 → #706, all on hold. The 24 h soak started 05:25 UTC and holds staging deploys until 05:30 UTC on 12-19.
- Recovery: after the soak, land the speed-up stack in order, then re-run the 200-player test (planned already).

### FMR-014 (P2): known open bugs with no fix anywhere
- These have no commit or PR that targets them:
  - SF-QA-006: `shared/chat.js` `C.wrap` splits surrogate pairs (emoji).
  - QAF-068: the doorway jamb stop.
  - QAF-070: repeated log lines stack.
  - QAF-069: on phones in landscape, a window covers the hotbar (an accepted trade-off).
  - QAF-064: the sai is invisible on men.
  - QAF-065: icons look alike.
- Recovery: one issue each (section 9).

### FMR-015 (P2): design deviations not recorded as decisions
- Parties have no party speech (DSN-008).
- The guild charter is at a bank, not in a house (DSN-009).
- The welcome message sends `serverAuthoritative:false` (SRV-003).
- Recovery: owner call. Record whichever way he decides.

### FMR-016 (P2): promised tests never written
- The housing online end-to-end case (HOUSING.md section 11, MP-08h-07).
- The BW-10 two-side bot war soak.
- A test that names the CRAFT-05a recipes.
- The 1.6:1 turned-building rule.
- The lance +25 % mounted charge.

### FMR-017 (P3): jewellery and art gaps
See section 5.

### FMR-018 (P3): 28 QA and design reports only on branches
See `reconciliation/branches_without_pr.md`. Recovery: one docs-only PR into `docs/qa/archive/` and `docs/design/archive/`.

### FMR-019 (P3): local work on the owner's PC not audited
Work that was never pushed (Blender scenes, render folders, stashes in `C:\Users\pitre\Projects\Shardfall`) cannot be seen from the
cloud. Recovery: run `git status`, `git stash list` and `git log --branches --not --remotes` there once (a Remote Control step) and add the result to this report.

## 9. Recovery plan (in order)

Rules: no force-pushes, no mass reverts, no branch deletions. One landing at a time, each with CI green. After each landing:
`python3 tools/audit/pr_survival.py`, and update the inventories.

1. **#716** (P0 ground piles). Server only, no bump. Then deploy to staging after the soak window.
2. **Docs-only, no bump:** #597 launch docs, the stale-docs fix (FMR-011), FMR-004 status corrections, and the archive of branch-only reports (FMR-018). Also close #377, #413, #422, #454, #584 and #115 (FMR-012).
3. **CI coverage PR** (hand merge, touches `.github`): wire FMR-008 suites, the FMR-009 fast gates, and `tools/audit/release_check.py`. Regenerate the crafting manifests.
4. **Small, independent fixes from main:** #711 (then close #606), #678, #685, #715, #713, #369 (merge main into it first), #604 (then #672), #602.
5. **Server speed stack:** #694 → #700 → #702 → #706 after the 24 h soak ends (12-19 05:30 UTC), then the 200-player re-run.
6. **#588** Discord + online-only (hand merge), with the owner's decision recorded.
7. **Client stacks, each from its base:** #682 → #693; #667 → #695; #684 → #691; #686.
8. **Controls line:** choose #701 as the single integrated train (it already contains #666-#697, as its PR says). Land it, then #703, #712 and #714 on top. Close #673 and the PRs it contains.
9. **Art:** #670, #696 → #698 (owner review pending), #705.
10. **Server Strength rule** (FMR-007) and **release identity** (FMR-010): new PRs.
11. **Open bugs without a fix** (FMR-014) and **missing tests** (FMR-016): new focused tasks.

GitHub issues for the actionable findings are listed in section 12.

## 10. Permanent release verification process

New in this PR:

- **`tools/audit/pr_survival.py`**: re-runs section 2 at any time.
- **`tools/audit/release_check.py`**: one command a merge-queue session or a scheduled workflow runs. Each item fails or warns. It checks:
  - (a) Whether the live site's build line and the last successful Pages deploy match main's build and commit. It warns when a deploy is older than the newest main commit for more than 60 minutes.
  - (b) That every test file is run by a workflow or listed as a helper.
  - (c) Open PRs that are older than 3 days, or whose code is already in main.
  - (d) That every path and symbol in the feature registry still exists.
  - (e) That no doc in `docs/qa` says "Fixed" for a PR that is still open.
- **`docs/audits/reconciliation/feature_registry.json`**: a machine-readable registry built from the three inventories. Each feature has an id, a system, a status, its implementation paths and symbols, and its test. `release_check.py` fails when a registered path or symbol disappears, which catches a feature silently removed or overwritten.
- **Definition of DONE** (added to CLAUDE.md, owner rule 12-18). A task is done only when all of these hold:
  1. The implementation is complete.
  2. It is committed.
  3. Its PR is merged.
  4. It is integrated with current main.
  5. Regression tests pass and CI runs them.
  6. Required assets are present.
  7. It is deployed: `release_check.py` shows the deploy at or after the merge commit.
  8. It is verified through real functionality.

  Until all eight hold, the status words are "in PR #n" or "merged, not deployed". Never "fixed" or "done".
- **Completed-feature integration checklist**: [reconciliation/DONE_CHECKLIST.md](reconciliation/DONE_CHECKLIST.md). Copy it into every feature PR body.

Proposed next, needing a `.github` hand merge (section 9 step 3):

- A `release-check` job in `realm-watch.yml` (scheduled, already runs every hour).
- A post-merge smoke job: `creation`, `equipment`, `combat`, `loot`, `stability` on the deployed `/play/` build after each Pages deploy.
- Wire the unrun suites.
- The `GIT_SHA` release identity (FMR-010).

## 11. Final readiness assessment

| Area | State |
|---|---|
| Code in main vs history | sound: nothing finished was lost from main |
| Work in flight | at risk: 50 PRs, about 10,600 lines, not in main; owner-facing status overstates what is live |
| Data integrity | **blocked**: FMR-001 live until #716 lands |
| Online play basics | **blocked for desktop chat** (FMR-003) |
| Performance at launch size | **blocked**: gate depends on unmerged PRs (FMR-013) |
| Deployment pipeline | degraded: deploy starvation (FMR-006), no commit identity (FMR-010) |
| Test coverage | good but leaky: 9 suites never run, 7 binding gates manual (FMR-008, FMR-009) |
| Verdict | **NO-GO for public launch** until steps 1, 3, 5 and 8 of section 9 are done and re-verified |

## 12. GitHub issues

| Finding | Issue |
|---|---|
| FMR-001 (P0): dropped items can vanish into special ground piles (live on main and staging) | [#719](https://github.com/Shardfall-Dev/Shardfall/issues/719) |
| FMR-002 (P1): 50 finished PRs not in main; the merge line cannot keep up | [#720](https://github.com/Shardfall-Dev/Shardfall/issues/720) |
| FMR-003 (P1): online desktop players cannot open chat (live on main) | [#721](https://github.com/Shardfall-Dev/Shardfall/issues/721) |
| FMR-004 (P1): a results file in main says 17 findings are fixed that are only in open PRs | [#722](https://github.com/Shardfall-Dev/Shardfall/issues/722) |
| FMR-005 (P1): owner decisions and launch control docs exist only on unmerged branches | [#723](https://github.com/Shardfall-Dev/Shardfall/issues/723) |
| FMR-006 (P1): website deploys starve behind CI | [#724](https://github.com/Shardfall-Dev/Shardfall/issues/724) |
| FMR-007 (P1): the Strength requirement is not enforced online | [#725](https://github.com/Shardfall-Dev/Shardfall/issues/725) |
| FMR-008 (P2): test suites that exist but CI never runs | [#726](https://github.com/Shardfall-Dev/Shardfall/issues/726) |
| FMR-009 (P2): binding gates run only by hand; crafting manifests are stale | [#727](https://github.com/Shardfall-Dev/Shardfall/issues/727) |
| FMR-010 (P2): no release identity for server builds | [#728](https://github.com/Shardfall-Dev/Shardfall/issues/728) |
| FMR-011 (P2): stale status documents | [#729](https://github.com/Shardfall-Dev/Shardfall/issues/729) |
| FMR-012 (P2): open PRs that are already in main or superseded | [#730](https://github.com/Shardfall-Dev/Shardfall/issues/730) |
| FMR-013 (P2): the 200-player launch speed gate depends on unmerged PRs | [#731](https://github.com/Shardfall-Dev/Shardfall/issues/731) |
| FMR-014 (P2): known open bugs with no fix anywhere | [#732](https://github.com/Shardfall-Dev/Shardfall/issues/732) |
| FMR-015 (P2): design deviations not recorded as decisions | [#733](https://github.com/Shardfall-Dev/Shardfall/issues/733) |
| FMR-016 (P2): promised tests never written | [#734](https://github.com/Shardfall-Dev/Shardfall/issues/734) |
| FMR-018 (P3): 28 QA and design reports only on branches | [#735](https://github.com/Shardfall-Dev/Shardfall/issues/735) |
| FMR-019 (P3): local work on the owner's PC not audited | [#736](https://github.com/Shardfall-Dev/Shardfall/issues/736) |

FMR-017 (art gaps) is tracked in section 5 and in the existing art queue, not as its own issue.
