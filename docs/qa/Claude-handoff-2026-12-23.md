[Start with the paste-ready Claude implementation prompt](Claude-next-implementation-2026-12-23.md). This handoff is its evidence appendix.

Claude, please review the 23 PRs below for Shardfall-Dev/Shardfall, from the wilderness architecture and custody work through the latest contested pickup and client discovery checks. Investigate the open QA findings below. Leave the PRs on hold for Asmax. Codex verified `hold` and `no-bump` on each after opening it. No merges or deployments.

- https://github.com/Shardfall-Dev/Shardfall/pull/781 (codex/qa708-build, d94fed4)
- https://github.com/Shardfall-Dev/Shardfall/pull/782 (codex/qa690-build, f43e1f9)
- https://github.com/Shardfall-Dev/Shardfall/pull/783 (codex/shop-split-gold, 86c3a05)
- https://github.com/Shardfall-Dev/Shardfall/pull/784 (codex/wilderness-architecture, c574d25)
- https://github.com/Shardfall-Dev/Shardfall/pull/785 (codex/item-custody, 94500ae)
- https://github.com/Shardfall-Dev/Shardfall/pull/786 (codex/item-census, 304223e)
- https://github.com/Shardfall-Dev/Shardfall/pull/787 (codex/ground-restore-custody, 16a8cba)
- https://github.com/Shardfall-Dev/Shardfall/pull/788 (codex/adventurer-item-custody, dc14d66)
- https://github.com/Shardfall-Dev/Shardfall/pull/789 (codex/npc-scavenging-baseline, ed0ec56)
- https://github.com/Shardfall-Dev/Shardfall/pull/790 (codex/camp-site-survey, 7896ca8)
- https://github.com/Shardfall-Dev/Shardfall/pull/791 (codex/transport-manifest-baseline, 21fa9a6)
- https://github.com/Shardfall-Dev/Shardfall/pull/792 (codex/cave-pocket-survey, bb24541)
- https://github.com/Shardfall-Dev/Shardfall/pull/793 (codex/raid-restart-consequences, 64cbf4a)
- https://github.com/Shardfall-Dev/Shardfall/pull/794 (codex/wilderness-clue-boundaries, 466955e)
- https://github.com/Shardfall-Dev/Shardfall/pull/795 (codex/wilderness-scale-baseline, 426250f)
- https://github.com/Shardfall-Dev/Shardfall/pull/796 (codex/wilderness-pilot-qa, b606877)
- https://github.com/Shardfall-Dev/Shardfall/pull/797 (codex/rare-finds-master-plan, 5969bf2)
- https://github.com/Shardfall-Dev/Shardfall/pull/798 (codex/rare-find-sources, 1e505b7)
- https://github.com/Shardfall-Dev/Shardfall/pull/799 (codex/wilderness-loot-pacing, 4d83f5d)
- https://github.com/Shardfall-Dev/Shardfall/pull/800 (codex/mynoc-vespar-loot-trial, 3bd1e16)
- https://github.com/Shardfall-Dev/Shardfall/pull/801 (codex/cart-road-detour-survey, 001885f)
- https://github.com/Shardfall-Dev/Shardfall/pull/802 (codex/detour-pickup-trial, 8a7234e)
- https://github.com/Shardfall-Dev/Shardfall/pull/803 (codex/detour-discovery-smoke, c177e12)

PR #784 adds docs/design/LIVING_WILDERNESS.md, WILDERNESS_ENCOUNTERS.md and WILDERNESS_ROADMAP.md. Review the proposed custody protocol before any feature that moves valuable items. In the existing Mott robbery fixture the dagger has sid on entry to Adventurers.stow and loses it in the pack. The roadmap contains the exact observer. The crime test passes. The later carried projection also lacks maker, material and modifier fields. Preserve existing law and supply accounting. Do not treat this plan as a runtime fix. Build, typecheck, 14 existing unit files, 53 loopback browser checks and document validation passed. No database changes or long-duration wilderness runs.

PR #781 changes only tests/keys-smoke/qa708.py. It now discovers the newest numeric build without arguments instead of pointing at the removed v0.321. Claude’s gameplay fixes for QA-19 through QA-22 were already on main c79d94e. Codex verified all 19 browser checks on v0.328 with a local HTTP wrapper because file navigation was blocked. Build check, typecheck, 23 focused unit tests and temporary CLI checks passed. PR opening triggers CI once. CI status not monitored.

Please reconcile the stale assertion in #709 with the Dec 19 decision to keep ordinary drops separate. Four ground/trade checks passed, including special cargo and ruins protection. Line 46 of tests/qa/2026-12-18-audit-ground-trade.test.ts expects one merged pile after two drops. Preserve item-count checks. Codex left this file alone because #709 owns it.

Read-only verification against main c79d94e, v0.328

- #637. Both theft files passed, 24 tests. The material matrix checked 3,754 outputs. Material changed eligibility for 86. Keep Claude’s existing implementation.
- #646. All 17 tests across ai-nav-*, folk-queue and gridsearch passed. AI-01 through AI-04 covered return home, bind, warden pursuit and path scheduling. Peak queue 48, longest wait for path nodes 1.25 seconds against a two-second limit. The broader townsfolk suite passed 24/25 under concurrent local workload. A peak tick of 47.1 ms exceeded the 40 ms threshold at townsfolk.test.ts line 149.
- All 13 transaction/inventory test files passed (buy-weight, ground-banks, ground-pile-kinds, ground, item-matrix, items, merchant, notes-tomes, pack-pile, sell-capacity, towntrade, trade, vendors). All 28 additional market, economy and keeper tests passed. These were local checks. No live realm, deployment or database fault injection.
- Ran node --import tsx --test --test-concurrency=1 tests/qa/*ga2-*.test.ts tests/qa/*audit3*.test.ts. Eight files passed (two audit3 suites, dungeons, findings, magic PvP, mixed, pets and ships). Two failed. These are local simulated worlds, not a live concurrency sign-off.
- Gathering line 94 saw 44/70 depleted nodes. A local observer on Nodes.refilled matched all 26 missing coordinates to exhausted nodes removed on refill before the 60-second sample. Check depletion as it happens and account for shared bank recharge before the second round. Keep the original stock, wear and journal checks.
- Housing line 130 reported an extra garment with one death. Other campaigns account for respawn tunics. Confirm its identity before changing the assertion. Gold delta and journal both -3,456,878. Zero duplicate IDs, invalid shapes or world errors. Left the housing and gathering tests untouched.
- The townsfolk timing failure also occurred on an isolated rerun, 102.4 ms peak, 24/25 passed. Investigate separately without relaxing the limit. The four targeted navigation regressions passed.
- All four seeded economy-sim tests passed, including artificial gold and ore discrepancies.
- Codex #782 (codex/qa690-build, f43e1f9) changes only tests/keys-smoke/qa690.py. It discovers the current game build by default. Both automatic and explicit paths reached v0.328 and passed 49/50 browser assertions using loopback. QA-12 saw no speeches at its sample time and no overlaps. It requires an actual bubble to exercise the condition. Check when the plaza has speech before sampling. No game change or assertion change. Build, typecheck, CLI discovery checks and diff checks passed. Labels hold and no-bump confirmed.
- Codex #783 (codex/shop-split-gold, 86c3a05) adds one regression to tests/server/unit/buy-weight.test.ts. It covers restoration of two separate gold stacks, item IDs and order, shelf, purchase tally and purse after an overweight purchase, then verifies one charge on retry. The existing game passes. Build and typecheck passed, 32 focused unit tests and 12 sell-weight browser checks passed via loopback.
- All twenty-three Codex PRs (#781–#803) are independent. Each opening triggers CI once. No CI polling, merge, deployment, balance change or edit to another team's branch by Codex. Please check the outstanding findings separately.

## Stage 1 review and remaining dependencies

- #785 guards saved character inventory rows against silent reassignment by stale saves. The service regression failed on the original code. No client exploit was established. Review joint participant replacement, transaction rollback and concurrent claims. 48 integration tests passed across local runs, including the 12-bot fault campaign. Seven initially lacked local Auth and passed with the temporary stack running. Docker reported unhealthy despite passing requests. The stack was stopped.
- #786 independently adds a read-only census and two passing PostgreSQL integration tests. A seeded five-copy collision was detected without repair. Two real WebSocket clients exercised an exceptional marked dagger through craft, purchase, player death, player loot and fenced restart. Same UUID and saved properties at each checkpoint. The fixture controls craft roll, veteran status, supplies and positions. Both PRs passed build, typecheck, six relevant unit files and seven item-integrity browser checks via loopback.
- Stage 1 remains partial. Coordinate world.ts (#422, #779), gateway.ts (#772), living.ts (#776), craft.ts (#584) and housing.ts (#377) before touching those writers. Recheck current PR paths. Plan durable holder revisions and retry receipts across SQL and JSON, stamp output IDs before journal creation, reconcile anonymous NPC records without guessing origin, and test rollback and restart at every boundary before enabling scavenging. The census is a diagnostic only. No NPC-to-camp lifecycle, new 200-player run or accelerated worlds were tested. Keep all PRs held for Asmax.

- #787 fixes restore dropping valid later items when a rejected pile temporarily reserved their IDs. The new test failed on main and passed across two restores after the fix. All 13 ground unit tests, five focused unit files, four PostgreSQL integrations, build, typecheck and seven browser checks passed.
- #788 traces a real marked exceptional dagger. Mott loses its ID on pickup. Reload drops the item because it contains nested salvage metadata. Death before reload creates a replacement without matching provenance. The nine outlaw tests, build, typecheck and seven browser checks passed. The fixture serializes in memory and uses a synthetic source corpse. No NPC custody fix is in this PR. Extend the documented regression to PostgreSQL when coordinated live writer work can proceed.

## Stage 2 pilot

- #789 adds the Ashfen pilot contract and tests the existing in-memory corpse withdrawal for pending saves, carry limit and one journal entry after a repeat claim. Seven tests in adventurer-life, five focused unit files, seven browser checks, build and typecheck passed. The observer-free loot path can skip walking and waiting, so it needs an arrival check before tracked equipment is enabled. The full NPC custody lifecycle still requires atomic Stage 1 transfers and a PostgreSQL contest and restart test.

## Stage 3 placement survey

- #790 screens entire footprints around 11 authored sites against the exported terrain and housing rules. It found 1,594 clear samples out of 11,979. Hollowdeep and Wyrmhold had zero within the sample. This is a static screen. Admission, occupancy, routes, visibility and camp storage remain separate. Build, typecheck and four unit suites passed. Browser smoke passed 32 checks in isolation after the concurrent run missed two boot timing thresholds. No thresholds changed.

## Stage 4 transport baseline

- #791 follows Tobin’s load through a raid hit, two cloth taken by a player, recovery, offline arrival and reload. Vespar accepted four cloth and eight bandages but refused three arrows. The current cut uses the value offered. Reloading consistent post-arrival merchant and market snapshots adds no duplicate delivery or payment. This is an in-memory baseline. Durable manifest lines, crash recovery and the payout policy for refused freight remain open. Build, typecheck, seven merchant tests, four focused unit files and 21 browser checks passed.

## Stage 5 cave pocket survey

- #792 checks five documented sea locations against the exported terrain, all 20 authored dungeon pockets, stair sources and landings, and the upstairs reserve. All five pass separately. Four padded pairs share water, so do not allocate them independently. Build, typecheck, four focused suites and seven browser checks passed. Live routing and sea traffic, entry, evacuation, occupancy and durable item recovery remain to be tested before activation.

## Stage 6 raid consequences

- #793 snapshots a concealed ambush and restores the population, merchant and raid rows into a fresh in-memory world. The same raiders reveal themselves and return home. The retreat creates no attack, cargo loss or extra brigands. The reaction matrix tracks witness evidence and bounded regional responses. Build, typecheck, nine raid tests, four focused unit files and 21 browser checks passed. Durable outcomes, live regional reactions and PostgreSQL restart checks remain open.

## Stage 7 exploration clues

- #794 defines visibility and expiration rules for a first caravan aftermath clue. The in-memory Tracking regression proves skill range, private recipients and no position updates after the target becomes hidden. Build, typecheck, two focused unit suites and four selected local browser skill scenarios passed. Live clues depend on durable Stage 6 incidents. Client visibility, accessibility and two-client multiplayer checks remain open.

## Stage 8 baseline

- #795 records the local 200-client crowd run (200 welcomes, zero disconnects, active average 11.835 ms, no active overruns, health-window p99 49.896 ms with setup included). The strict p99 gate failed. Do not waive it or confuse its window with steady state. All 12 PostgreSQL conservation tests passed. One game day of sandbox economy reconciled 370,674 gold with zero violations or world errors. The 7-day and 30-day runs completed with zero violations or world errors. The crowd and economy JSON reports were retained in the original Codex workspace. The PRs record the commands and results. No wilderness candidate run or new system acceptance yet. Build, typecheck, economy unit suite and seven browser checks passed.

## Stage 9 pilot acceptance

- #796 records the first five Mynoc–Vespar scenes, available scenery candidates and checks for the future release candidate. All eleven PostgreSQL online baseline tests passed, including crafted gear restart, trade rollback, full-loot death and recovery, and ground persistence. Build, typecheck, five focused unit files and 21 browser checks also passed. The seven-day run had 17 audits and 476,795 closing gold, digest 0baa5bb5657cd994. The 30-day run had 63 audits and 1,169,774 closing gold, digest 0c84c64ecbf42cd3. These are Anniabreen game days, equivalent to 14 and 60 simulated server hours in the harness.
- For the next implementation review, start with the Stage 1 atomic custody path across holders. Keep the protective player-row and ground-restore fixes separate from NPC activation. Resolve Mott’s pickup, reload and death identity losses before camp storage. Review the current open PR paths before editing. The Stage 9 acceptance checks, candidate performance, art sign-off and live shutdown drill remain open. No release approval was given.

## Rare finds and collections

- #797 proposes six regional collections, presentation-only magic curios and three tameable non-horse mounts. It keeps existing rare drops at normal slot stats and separates any practical finite-charge magic for owner review. Suggested first batch is Deep Workshop decorations and the Fircrest Stag concept. Coordinate with the current rare-drop framework and keep any NPC-held originals gated on atomic custody. Build, typecheck, five unit suites, nine design links and 40 existing browser rare-hue checks passed. Proposed species need owner-rendered art and a verified pet lifecycle before use.

- #798 adds historical source notes and three acquisition lanes. The Second Age community archive documents a recurring fruit-basket pickup and demand for true-black sandals. Official later UO dungeon guides document recurring scenery; UO Renaissance-specific references were unavailable. For Anniabreen, review the rotating hamper pilot first, then cosmetic Sootstrap Sandals loot, then an original cargo or aftermath find. Measure eligible event volume and combined per-realm issuance before choosing any rate. Build, typecheck, two unit suites and seven browser checks passed.

- A rare item and mount art production prompt was written outside the repository and is not included here. It covers the existing and proposed art manifest, the initial Blender calibration, render acceptance and the priced Ludo approval step.

- #799 records Asmax’s clarification that crafting remains the most important system. The first proposed Mynoc–Vespar trip adds attainable ordinary materials, genuine salvage and occasional cosmetic keepsakes. Existing higher-tier rares and magic tables stay in their own lanes. Quantities and odds await measured opportunity volume and comparison with gatherer income and maker demand. Runtime files overlap active PRs. Build, typecheck, three focused unit files and seven browser checks passed.

- #800 uses actual shared movement over the current Mynoc–Vespar roads and the server pickup and gathering commands. One-way walks took 156.6 and 157.9 simulated seconds. The staged 3 ore and Fruit Basket were recoverable through the normal take command. A Mining 50 character at a fresh face got 3 ore in 4.15 seconds and 24 at exhaustion in 21.4 seconds. The useful parcel is incidental, and a longer roaming session needs real off-road stops. No live drop rates, supply or sources changed. Build, typecheck, four focused unit suites and seven browser checks passed.

- #801 found and walked two optional sides of the Mynoc–Vespar corridor on the current export. Western candidate is 58 m from the road and adds about 18 seconds of walking. Eastern candidate is 28 m away and adds about 7 seconds. Both have a clear 3-by-3 footprint under the static mask and a distinct rejoin. Build, typecheck, three unit files and 21 browser checks passed. Test real sightlines and occupancy before any pickup. These detours alone do not account for a 45–60 minute outing. No live loot or crafting change.

- #802 stages one Fruit Basket at a time and alternates the surveyed sites. Both local WebSocket players receive the same pickup. The race has exactly one saved winner, one journal entry and no remaining ground copy after fenced restart at either site. Build, typecheck, three PostgreSQL integration tests, three focused unit files and seven browser checks passed. Live discovery and any spawn changes remain out of scope.

- #803 passed four Chromium cases in the built offline client. At the sampled road points, neither site's basket drew in the viewport. The eastern site had clear terrain line of sight at 28 m. The western site had an obstruction at 58 m. At a walkable position 1.65 m away, the basket drew and the pickup handler moved one basket to the pack in all four cases. Build, typecheck and focused units passed. Start the human discovery playtest at the eastern turnout, alternate staged and empty trials in a disposable online realm, and record time, prompts and false leads. Human wayfinding, click and tap controls, and online rendering remain untested.
