# Anniabreen Online • Mega playtest • 15 December 2026

**Recommendation — hold release for cargo recovery.** A player can load a horse or sloop through ordinary controls, then have no way to retrieve a smaller amount. The goods remain present. Treat this as blocked access, not deletion. Verify the separate Pages failure before announcing the build.

Reproduction target [v0.311, e0ad184](https://github.com/Shardfall-Dev/Shardfall/commit/e0ad184599438cb81c4c47b099e845a4172b1432). QA only. No game edits or deployment. The older v0.307 runs are separated below.

## P1 • Pack animal cannot return a merged load

Buy a pack horse from Rolf. With carry capacity 197.5, put away four separate batches of 60 iron bars. Each batch weighs 120. The panel shows one stack of 240 weighing 480. Press Take. “Too heavy to carry.” All 240 stay on the animal. The panel offers no quantity control. A loaded animal also conflicts with the empty-cargo rule for stabling.

Trace src/packbeasts.js packMove (around lines 77–94), src/online.js owPackAct and server/src/world/world.ts packOp. The online command already supports qty. In the v0.307 World probe, horse and mule both rejected the whole stack but a request for 60 left 180 on the pet and 60 in the backpack with distinct stack IDs. Recheck that path at current HEAD before changing protocol.

## P1 • Offline ship cannot unload or dry-dock

Place a sloop at (331.5, 1124.5) from (331.5, 1120.5). Board, open the hold and stow five batches of 45 bars. One 225-bar stack weighs 450. Take fails. Save, reload, Continue, try again and return to shore. Dry Dock says “Empty the hold first.” One vessel remains, with 225 bars aboard and zero in the pack.

Trace src/ships.js shipTake, shipStow and shipDryDock around lines 190–200. Keep this finding scoped to offline ships. The earlier online hold path retained separate stacks.

**Acceptance for both** — offer partial withdrawal on existing saves, including touch. Reuse bank quantity controls where practical. Respect slots, current weight, ownership and proximity. Reject invalid or stale amounts without mutation. Test a full backpack, a matching stack, rapid repeat input and reload or reconnect. Move cargo out in legal trips, offloading between trips. Assert totals and distinct live IDs after every move. Finish by stabling or dry-docking. Preventing future merges alone leaves existing saves stranded.

## Closed regression • Architect buyback

v0.307 paid 1 gold for each of the six deeds offline. [PR #529](https://github.com/Shardfall-Dev/Shardfall/pull/529) addressed it. In v0.311 the six pairs of price and refund were 30,000 → 21,000, 36,000 → 25,200 twice, 72,000 → 50,400, 84,000 → 58,800 and 140,000 → 98,000. No deed remained after each sale. Keep the granite rounding case. Do not reopen the 1-gold issue.

## Browser evidence

See [replay.py](replay.py) and [browser.txt](browser.txt). Run from the repository root with Python Playwright, CHROME pointing to a local Chromium executable and the versioned HTML as the argument. Use a disposable working directory for screenshots. Verified HTML Git blob 35241f24628433ca0d88b12baa2ff5a595a04c19. The script seeds inventory, moves the character and uses game hooks for setup, then triggers rendered buttons via DOM clicks. These checks cover gameplay handlers and saved state. They do not measure physical touch accuracy, controller support or frame rate.

Both 1280×800 desktop and 844×390 mobile emulation reproduced both failures and passed all six deed cases. [Horse screenshot](844horse.png) · [Ship screenshot](844ship.png)

## P2 • Bank history disagrees with saved transfers

Six of 16 real saved transfers differed from game.econ_journal.items. All 16 persisted inventory deltas were correct. Supply audit drift and holdersOffCount were both zero. This damages investigations and support history. There is no evidence here of duplicated or missing funds.

| Direction | Item | Moved | Recorded |
|---|---|---:|---:|
| Withdraw | Bandage | 9 of 10 | 1 |
| Withdraw | Bandage | Remaining 1 | No item |
| Deposit | Bandage | 1 into existing stack | No item |
| Withdraw | Gold | 90 of 100 | 10 |
| Withdraw | Gold | Remaining 10 | No item |
| Deposit | Gold | 1 into existing stack | No item |

In server/src/world/world.ts around 7547–7565, counterOp mutates inventory before bankMove looks up the source ID. A partial withdrawal reads the smaller remainder. Merging away the last unit retires its ID. Capture immutable source data before transfer, record the actual successful amount once after success, and define source and destination IDs for merges. Keep net gold zero. Test failure, repeat delivery and restart.

[bank.cjs](bank.cjs) uses a local test session, positions a character at Odile, sends WebSocket commands, waits for saved acknowledgements, then compares SQL totals and journal rows. Run from repository root after npm ci with TEST_ADMIN_DATABASE_URL pointing to disposable local PostgreSQL only, using node --import tsx followed by the script path. [Raw rows](bank.jsonl). This probe asserts inventory deltas and prints journal differences for comparison.

## P2 • Architect capacity checks

[Direct server economy probe](architect.cjs) · [Output](architect.txt). Use node --import tsx from the repository root. This isolates server rules without a UI or network session.

* At STR 45, 79,000 coins weigh 197.5/197.5. Buying a 30,000 timber cottage fails before charging. A separately constructed final inventory of 49,000 coins and one deed weighs 122.75. In server/src/world/economy.ts buyDeed adds before debiting. Validate projected weight and slots after payment, then commit atomically. Check bank-only, mixed payment, last-slot and failed purchase cases.
* At STR 40 with 140,000 banked, buying and immediately selling the corner longhouse gives the correct 98,000 in the backpack. This puts the player at 245/180, Immobile, speed 0. The deed branch of sell pays without a cap. Decide whether to warn before accepting or offer bank delivery. Preserve the payout rate and avoid silently changing the economy.

## Independent cross-checks

[Server CI](https://github.com/Shardfall-Dev/Shardfall/actions/runs/49530158043) at the pinned revision passed 1,086 unit and 217 integration tests. Its 150-client run welcomed all 150, applied 59,700 inputs, averaged 5.701 ms and had zero overruns, disconnects or world errors.

[Build and browser CI](https://github.com/Shardfall-Dev/Shardfall/actions/runs/49530157975) passed build, four smoke shards, four world shards and soak. [Deployment](https://github.com/Shardfall-Dev/Shardfall/actions/runs/49530157975/job/152510656938) failed. Upload succeeded, deploy reported no github-pages artifact, and a later artifact listing showed one of 405,119,949 bytes. Check artifact discovery and retry history separately. This does not establish a live outage.

## Historical coverage • v0.307 only

Earlier run at 6dd998eba579c3833e405824ef160495676d91e0. Summary retained, raw earlier run files unavailable. Do not count this as current-build coverage.

* Rebuild and world export matched. Typecheck and JS suites passed. Server units passed 1,056/1,057 initially. One Abeerdoom watcher abandoned a walk (townsfolk.test.ts around 148). Three focused reruns passed. Of 95 selected integration tests, 91 passed initially and the four backup tests passed after installing pg_dump.
* Gameplay exercises included 379 item definitions, 2,739 variants, 2,405 equips, 994 work-order crafts, 59,600 offers, party loot, spell circles, healer, sailing, PvP law and taming. The five-level treasure sweep sampled 500,000 locations with no reported faults.
* Conservation seed 307, 24 bots, four kills, three disconnects and three failure windows. Over 157 seconds, 5,061 sent, 3,736 saved, 89 resent, zero timeouts and zero violations across ten checks.
* The earlier 200-client tests shared resources with other work. Mixed averaged 18.553 ms with 47/627 overruns. Crowd averaged 20.886 ms with 29/576. No disconnects or world or protocol errors. Both missed timing gates.
* The 30-day sandbox stopped after day one. Local soak was only verified through hour 11. The broad browser grid was interrupted. Phone poison and two-tab save observations were inconclusive. No claim of a completed month, physical-device testing or production capacity.

## Mobile layout observation

The 844×390 [sloop screenshot](844ship.png) shows the helm covering the bottom of the cargo panel, including part of the Bandage row. The hold shows 180 stones while backpack capacity uses 197.5 weight units. Those 180 stones equal 450 player weight units, so the numbers cannot be compared directly. Test scrolling to the last row with the helm open and show a common weight unit or a conversion. The visible Take button above the overlap triggers the capacity error independently. Physical touch reachability remains unverified.

## v0.311 local load results

Node 24.24.0, PostgreSQL 17.7, local server plus child load generator on the same host. Two sequential runs after browser testing. Each uses BOTS=200 DURATION=30 with npm run test:load. Use SCENARIO=mixed first, then SCENARIO=crowd PILES=600. These are scripted clients using HTTP character creation and WebSockets with pre-created test sessions. They move and 67 attempt combat. This excludes real login overhead and client rendering. The harness limits average tick time to 15 ms and permits at most 2% of ticks over 50 ms.

| Scenario | Welcomed | Mean tick | Over 50 ms | Inputs applied / dropped | Combat events | Disconnects / protocol / world errors |
|---|---:|---:|---:|---:|---:|---:|
| [mixed](mixed.txt) | 200 | 33.228 ms | 68/546 (12.45%) | 109,000 / 7,200 | 648 | 0 / 0 / 0 |
| [crowd](crowd.txt) | 200 | 45.646 ms | 152/490 (31.02%) | 96,400 / 17,600 | 1269 | 0 / 0 / 0 |

With 600 piles at Saltmarsh Quay, the smallest initial view had 809 bodies. The least connected view saw 199 other players.

Largest measured systems per tick across each health snapshot, including setup, in contrast to the timed window above

* mixed — interest 8.88 ms, townsfolk 7.342 ms, creatures 1.909 ms
* crowd — interest 20.051 ms, townsfolk 5.336 ms, creatures 1.575 ms

Both failed timing. Crowd also applied only 96,400 of about 122,036 expected inputs (79%, below the 90% gate). The harness counts dropped inputs separately from the wall-clock estimate. Prioritize profiling interest management, which more than doubled its measured time in the crowd. These single runs cannot isolate hardware effects or establish a production limit or a version regression.

## Claude Code handoff

> Fetch audit/v0.311-mega-playtest-2026-12-15 and read docs/qa/2026-12-15-v0311/README.md and its attached traces. Start implementation from current main and check pending PRs to avoid duplicate work. Reproduce each issue first. Follow the repository workflow and isolate changes by subsystem.
>
> 1. Restore partial cargo retrieval for pack animals and offline ships, including existing oversized saves. Test touch layout, weight units, loaded horse and mule, online quantity forwarding, failed operations and end-to-end stabling and docking. Keep all ownership and capacity checks.
> 2. Add database regression coverage for all 16 bank operations. Compare journal entries to persisted deltas. Preserve source identity through merges and keep net supply unchanged. Prove rejected and retried operations cannot double-record.
> 3. Test projected capacity for deed payments. Preserve the verified 70% refund. Flag any proposed change to payout destination for owner review.
> 4. Repeat mixed and crowd three times each on a fixed runner. Compare 150 and 200 bots on that same runner. Profile the busiest systems before changing code. Keep existing gates and report p95, p99, overrun share, input loss, visibility and disconnects. Check the Pages artifact failure separately without deploying.
>
> Return failing-before and passing-after evidence, exact commands, changed paths, commit hashes, CI results and remaining risks. Leave unrelated game balance and art alone.
