# Living wilderness delivery and verification

[Architecture](LIVING_WILDERNESS.md) · [Regional catalogue](WILDERNESS_ENCOUNTERS.md) · [Owner decisions](../STANDING_DECISIONS.md)

Stage 0 only. Everything below the baseline is proposed work. Each stage ends with an independently reviewable result, a disabled-by-default path for new capabilities, test evidence and a stop for review. No shipping commitment. Prioritize recoverability over encounter count.

## Baseline and open evidence

Audited 19 December 2026 on main `c79d94e920a02b02eb0c7593347fe0802a2f4a44`, build 0.328. Read AGENTS.md, CLAUDE.md, standing decisions, recent README, the world simulation plan and progress, server contracts, code and exports. Treat older design counts as historical. The current population export contains 1,698 spawner definitions. The road test reports 971 encounter cells. Do not equate either with active NPC count.

**Stage 0 local runs on unchanged gameplay**

- `node --import tsx --test --test-concurrency=1 tests/server/unit/{adventurer-outlaws,adventurer-trade,merchant,raids,camps,camp-trips,roadlife,ground-pile-kinds,ground,ledger,living,craft-quality,locks-tracking,gm-roles}.test.ts` passed all 14 files.
- `tests/world-smoke/roadlife.py` and `tests/world-smoke/wilds.py` passed 21 and 32 checks respectively in Chromium on the committed HTML. A temporary loopback HTTP wrapper preserved query strings because local file navigation was blocked. These are browser regressions for the current client. They do not prove online wilderness behaviour.
- The new lifecycle, SQL transactions, multiplayer journeys, hosted performance and accelerated runs described below have **no results yet**. No production service or live player account was used.

**Reproduced identity loss.** A temporary observer around Adventurers.stow in the existing Mott test saw a dagger with sid on entry and no sid in the appended pack record. Only uid and sid were absent at that point. The original crime test passed. This probe used its existing loot dagger, not an exceptional player craft. The later loss of additional properties in carried is a code finding. To repeat from the repository root, run the following in a disposable process. The wrapper only observes the existing fixture.

```sh
node --import tsx --test-name-pattern='Mott robs' <<'JS'
const { Adventurers } = require('./server/src/world/adventurers.ts')
const stow = Adventurers.prototype.stow
Adventurers.prototype.stow = function (a, it, ...args) {
  const count = a.pack.length, sid = it.sid
  const result = stow.call(this, a, it, ...args)
  if (it.id === 'dagger' && a.pack.length > count) {
    console.log(a.d.name, it.id, Boolean(sid), Boolean(a.pack[count].sid))
  }
  return result
}
require('./tests/server/unit/adventurer-outlaws.test.ts')
JS
```

Expected observation on this revision is `Mott, cutpurse dagger true false`. The future regression must compare the exact original UUID and validated properties, including after death and restore. Merely checking that both UUID fields are present would miss a replacement.

**Prior local QA on this same revision** (separate from Stage 0)

| Observation | Impact and next evidence |
| --- | --- |
| The four navigation cases from QA #646 passed. Peak path queue 48, longest service gap 1.25 s. The separate townsfolk peak tick test exceeded its 40 ms ceiling at 47.1 ms under concurrent load and 102.4 ms in isolation. | Profile worst steps by system, GC and scheduler delay before adding path requests. A maximum in one unit test is a different measure from the load gate's p99. Keep both. |
| GA2 gathering saw 44/70 depleted nodes at its 60 s check. A local observer matched all 26 absent coordinates to Nodes.refilled. | Count depletion and regeneration events over time. Do not infer free material or authorize NPC harvest from a missing snapshot record. Reconcile fish banks separately. |
| GA2 housing saw one extra garment and one recorded death, with gold balanced and zero duplicate IDs. | Confirm the respawn tunic's identity and issue event. Other campaigns account for this case. Do not exempt all garments from audits. |
| #709 ordinary-pile probe expects a single merged pile. Main deliberately separates drops. Special pile protection tests passed. | Keep type and quantity checks. Let the owning thread handle its assertion. Never let a nearby drop become cargo or reset protected timers. |
| QA-690 sampled zero speech bubbles in two runs. | Trigger a witnessed event for a targeted overlap test before using rumours as a discovery gate. |
| Theft, material weight, market, keeper and short seeded economy checks passed. | These do not cover the current loss of identity in Adventurers.stow or the expanded holder set. Test real material weight, split stacks and the existing stack compatibility rules across every boundary. |

## Coordination and dependencies

The Stage 0 scan found 725 remote heads and 30 open PRs including Codex #781–783. Inspected open PR file lists. Historical branch tips include `docs/world-architecture-brief` (cities and dungeons) and `feature/living-world-phase7a` (0.46). Neither is the integration base. Shared paths and owners below are coordination points, not reserved work.

- **Claude coordinator and merge queue.** Re-fetch main, compare all open file lists and active branch scopes at the start of each task. Reserve one interface and test area by written handoff. If paths overlap, defer to the owning thread or select another task. One codex branch and held, no-bump PR per task. No edits to Claude or QA branches, CI, versions or generated outputs by hand. Trigger CI once, leave merging to the queue. Record base, files, tests and unresolved assumptions. Do not send external messages.
- **World and network.** Recheck #422 (road life), #606 (fleeing), #779 (ground interest), #772 (gateway pacing), #776 (clock), #780 (wilds test) and #777 (soak). Changes on main can already include parts of open trains. Verify symbols rather than assuming a feature is missing. Require an explicit assignment before changing World.step, save/persistence or anti-cheat. The coordinator owns integration order for world.ts, living.ts, gateway.ts and shared exports.
- **Data and economy.** Ask the character-service owner to review custody schema, receipts and transition ordering against [epoch fencing](../server/adr/ADR-0001-realm-write-fencing.md) and [acknowledgements](../server/adr/ADR-0002-ack-after-commit.md). Request independent transaction and economy review before activation. Coordinate crafting #584, the rare framework, market, houses #377 and QA #637/#709. No migrations in this task.
- **Map and presentation.** Share a versioned placement-mask contract with world export, housing, ships and dungeon #413 owners. Preserve Sunken Bell, reserved islands, level and storey footprints. Coordinate controls #671, rendering #773 and paper dolls before adding prompts or visuals. Existing rendered art only. Missing character art goes to Asmax. No code-drawn substitutes.
- **Testing.** Reconcile load assumptions with QA #629 and AI evidence #646. Keep the existing test owners' fixtures untouched. Distinguish tests on main, tests added for a stage and issues found in someone else's open PR.

Before Stage 1 Asmax should confirm expansion timing against launch priorities and assign the persistence work. Before new actors touch player property agree on criminal permissions, handling of unproven legacy stock, exclusions, crime timing and ordinary decay after recovery. Before enabling caves agree on pocket allocation, evacuation grace, lawful recovery access and acceptable fallback exits. Before balancing agree on population, rarity, sink and reward targets. No unresolved choice should silently become a live default.

## Delivery sequence

Each row describes small sequential PRs. Publish fixture contracts before wiring the hot path. Every stage must include tests, its listed documentation and a rollback drill. A passing design review does not satisfy runtime criteria.

| Stage | Dependency and PR sequence | Acceptance and automated verification | Documentation and stop condition |
| --- | --- | --- | --- |
| 0 · Audit | Pin main, audit live interfaces, inventory overlapping work, draft architecture, map and catalogue. | Validate relative links, distinct encounter IDs, exported anchors, ten stage rows and baseline suites. Separate measured results from plans. | These three files. Review assumptions with Asmax and Claude. Stop before migrations. |
| 1 · Identity | After 0 and explicit persistence assignment, add read-only inventory census, shadow index, receipt and journal tests, then fenced transfer adapter for a single equipment class. | Real PostgreSQL uniqueness and rollback tests. Craft → trade → death → take across crashes. Every acknowledged SID appears exactly once, no unbalanced journal or stale-epoch write. Verify legacy read, backfill, shadow comparison and rollback. | Custody ADR, schema dictionary, reconciliation and recovery runbook. No new NPC custody until every writer of the class participates. |
| 2 · NPC property | After 1, adapt one existing outlaw, then lawful scavenger and equipment, then persistent field storage. Disable legacy counter conversion for tracked goods. | Test two competing players and NPCs, lawful refusal, Greenhand, distance, channel interruption, actual weight, gear use, wear, NPC death and restart. Recover the same exceptional weapon from the field store. | Loot-rights matrix and NPC inventory contract. Freeze the holder if integrity fails. |
| 3 · Camps | After 2, shadow scheduling, exclusion service, one neutral camp, then one hostile camp with supply tasks. Replace the field store with a real camp holder. | Across fixed seeds assert valid sites, no road/house overlap, unchanged legacy keys, no visible pop, bounded work and no unexplained population gain. Complete the sword trace through relocation, abandonment and recovery. | Camp state diagram, placement fixtures and per-region admission report. Stop admissions without removing current stores. |
| 4 · Transport | After 3, shadow Tobin's manifest, switch one approved leg, add raid interruption, then a second distinct load. | Verify W35/W13/W25 with witnesses, rescue and players absent. Reconcile each line on arrival, flight, loss and restart. W37 lumber never creates gear. No double restock or payment. | Route and receipt contracts, manifest reconciliation report, fallback to draining assigned journeys. |
| 5 · Interiors | After 3 and recovery proof, survey pockets, test a fixed empty graph, add variant links, then controlled occupants and hazards. | Exhaustively validate authored sockets and exits, then fuzz supported seeds. Exercise ghosts, pets, disconnected occupants, entry denial, repeated closure, crash during evacuation and stale generation. No orphaned item or login. | Pocket allocation map, content-version matrix and evacuation runbook. Disable new admissions while keeping exits. |
| 6 · Consequences | After 4 and 5, commit local incidents, apply hostility and witness rules, then bounded regional responses. | Replay ambush, patrol response, rival attack and camp flight on both simulation tiers. One applied effect per key, no unauthorized PvP transition, no reinforcement loop, no event-only minted value. | Reaction matrix, cause tree and decay report. Stop propagation independently. |
| 7 · Discovery | After 6, add ordinary evidence, then witness speech, Tracking and Detecting Hidden. | Test unskilled discovery, skill advantage, range, cooldowns, stale trails and secrecy with two clients. Confirm accessibility, reduced gore, phone and controller use. No inventory or hidden actor leakage. | Clue lifetime and visibility table, UI evidence and GM permissions. Basic discovery still works with advanced clues off. |
| 8 · Safety and scale | Apply safety checks from 1 onward. After 7 run fault campaigns, economic comparisons, 200-bot baseline and candidate, extended GM diagnostics and recovery drills. | Pass the matrix below, three accelerated horizons, existing load gates and measured comparisons. Independent review of writes and abuse cases. No unresolved loss, duplication, unsafe restore or permission defect. | Raw reports, reproducible seeds, risk register, capacity delta and rollback proof. Any tuning needs owner approval. |
| 9 · Content and QA | After 8, expand approved regional families in small batches. Review asset coverage and full routes. | Every enabled definition passes its seed, quiet, abandonment and intervention scenarios. Complete paired online playthroughs and long-run regression on the release candidate. Confirm all held items remain reachable with admissions off. | Content manifest and acceptance sheet by region, art sign-off and outstanding issues. Asmax alone decides release. |

### First engineering handoff

The next task can be a read-only test fixture on main. Use the existing Mott robbery setup, a real crafted item and an authoritative snapshot before and after the take. Record the original UUID, properties, journal category, restored pack and post-death body. Compare the item to the original after a forced restart. Capture the failing boundary in a disposable local run. Do not commit a permanently failing test to a mergeable branch. Review a proposed shadow census before any live write. The smallest proof is one item class and one route through custody.

## Test matrix for future stages

For each case run deterministic fixtures plus a different recorded seed. Capture commit, build, world hash, template versions, feature flags, commands, clock, workload, event IDs, journal bounds and redacted results. An expected failure must also prove unchanged state.

| Scenario | Required observations |
| --- | --- |
| Exceptional crafted recovery | Craft against real input rows, player purchase, veteran death, delayed physical robbery, NPC equipment change, camp deposit and later public recovery. Assert the UUID and every supported property after every restart. Verify a duplicate take fails. Repeat with no exceptional stock and require none to appear. |
| NPC combat and scavenging | Kill an equipped NPC, leave the body unclaimed, let a second actor reach it, then defeat or follow that actor. Recover the original. Animals ignore it. Try a full pack, heavy material, prohibited item and incompatible gear. |
| Rights and laundering | Repeat voluntary deaths, allied transfers, fee avoidance attempts, alternate accounts, guild/party/banner changes, logout and resurrection around the decision boundary. Check victim notification, criminal state, no protection bypass, no origin rewrite and no new profit from moving the same object. |
| Contested containers | Race take, take-all, split, equipment use, sale, decay and closure against a third player and an NPC. Reorder requests and retry the same ID across reconnect. Assert one winner for a whole item, conserved quantities for splits and consistent revisions for losers. |
| Crash consistency | At each lifecycle transition stop before reserve, after memory change, during SQL, after commit before ack and after acknowledgement. Inject failed writes, stale realms, restarts, invalid rows, oversize snapshots and delayed saves. Check fencing, pending projections, restore, idempotency, ledger and quarantine. |
| Routes and ambush | Dispatch, divert, rob, rescue, kill carrier, split and deliver. Block routes with actors, time departures, pull escorts away and change interest mid-fight. Verify no remote capture, reroll, detour payout, cargo substitution or extra cart. |
| Geometry and lifecycle | Sweep forests, swamps, mountains, roads, bridges, occupied plots and stairs. Test blocked paths and closed gates. Assert fair search service, no visible teleport, no loss when a home disappears and no camp inside a building. |
| Caves | Open, enter, loot, disconnect, die, reconnect, wait at entrances and pin doors. Try a stale generation after a lease is reused. Restore at every phase including a half-drained site. Check exit reachability, retained rights and exactly one accessible copy of every possession. |
| Farming and budgets | Repeated entry, restarts, alt rotations, camping, player relocation and simultaneous last-slot reservations. Persist quiet rolls and depleted stock. Verify bounded NPC stores and no benefit from forced rerolls. Respect the owner’s allowed macro policy. Review signals manually. |
| Empty and crowded realms | Compare zero observers, one traveller, 200 distributed and 200 at one incident. Cross interest boundaries during a consequential transfer. Verify no paused economy, duplicate simulation or invisible attacker. |
| Administration | Deny regular users debug data and commands at the server. Test revoked sessions, observer read-only restrictions, moderator test fixture isolation, audit receipts and absence of economic value from diagnostics. |

Use [the existing conservation harness](../server/CONSERVATION.md) on a disposable local stack only. Extend `tests/server/conservation/invariants.ts` first. Compare game.items, ground, ships, houses, vendors, all new holders and quarantined records at a common watermark. Include `tests/server/{fence,ack-commit,save-order,ground,kill-loot,craft-crash,trade}.test.ts` and add a real client reconnect test. Keep fault injection away from shared services.

For real gameplay, use two independent accounts on an authorized isolated realm and a read-only observer. One player crafts and sells, the other explores, dies and reconnects. Switch who reaches the loot first. Repeat at night and on mobile with normal controls, no privileged reveal. Capture what each person saw, the witness trail, route, time to recover and precise ledger result. Run a blind third participant through a cold camp and an empty cave to check comprehensibility. Record unsuccessful searches and confusing feedback too.

## Simulations and release evidence

**Planned accelerated runs.** Build a deterministic test clock for world time, ticks, deadlines and queued writes. Advance to each due transition, using full ticks for active movement and combat and bounded catch-up outside sight. Compare a short stepped reference against accelerated execution. Never use a single time jump that skips inventory or combat. Distinguish elapsed simulated time from in-game calendar days. With the current two-hour game day, 24 h, 7 d and 30 d of realm elapsed time cover 12, 84 and 360 game days. Report both units. Run the existing [economy simulation](../server/ECONOMY_SIM.md) separately in its native game-day units.

| Horizon | Workload | Acceptance evidence |
| --- | --- | --- |
| 24 hours | Same seeds with feature off and on. Empty overnight, busy roads, restarts at handoffs, repeated visits and one contested hotspot. | Reconcile every hour and each recovery. No stranded carrier, skipped event or unresolved receipt. |
| 7 days | Repeat several seeds with resource pressure, alternate routes, deaths, delayed camp recovery, repeated pocket reuse and arrivals at tier boundaries. | Trace the weapon across days, compare regional turnover, repetition and starvation. Verify legitimate scarcity and full route accounting. |
| 30 days | Paired controls with ordinary, trader-heavy and adversarial play, remote regions and persistent hotspots. Include a drain and cold restore. | Reconcile opening to closing supply, identity census, capacity trends, rare counts, craft demand and earning distributions. Investigate outliers before tuning. |

For a starting reproducibility set use seeds 1, 7 and 41 in each pair. Keep owner-approved prices and tables identical. Switch the feature only. Include player-hours, unobserved hours and empty cells in denominators. Compare distributions and report uncertainty across seeds. An invalid or incomplete run is not a pass.

| Measure | Calculation and decision |
| --- | --- |
| Currency and items | Sum real sources, sinks and transfers by reason, material, quality and maker origin. Compare opening plus net change with the closing census per holder. Zero unexplained discrepancy, duplicate live UUID, impossible parent, unbacked exceptional item or repeated issue token. |
| Craft demand and rarity | Count units made, repaired, consumed, broken and sold, player craft share, service life and new rare issues versus recoveries. Compare against unchanged control and owner decisions. Do not tune from resale value alone. |
| Exploration versus dungeons | Match party size, skills, exposure and play time. Report median and p90 net realized proceeds per player-hour after travel, supplies, repairs and losses. Show unsold goods and deaths separately. Exclude reacquisition of one's own item as earnings. Report empty trips and time to first clue. |
| Diversity and population | Per region report distinct families per travel hour, repeats across consecutive visits, quiet share, occupancy, births, deaths, recruitment and unresolved actors. Stratify by biome and visibility. |
| Camps and logistics | Count formations, moves, abandonment, age distribution, recovery backlog and active parties. Delivery success equals fully delivered journeys over terminal dispatches. Report partial, lost, returned and pending separately. Reconcile cargo units. |
| Pathfinding and server | Failures per attempted route, no-progress time, queue age, search nodes, live/cold transitions, CPU time, RSS, heap slope, GC, tick percentiles, bytes per observer, saved bytes and confirmation latency. Attribute costs per system. |

**200-player comparison.** Follow [LOAD_POPULATION](../server/LOAD_POPULATION.md) and its current verdict code. First capture the unchanged revision on an isolated authorized stack. Then compare a candidate with identical machine, seed, data and clients. Start from `npm run test:soak -- --mode soak --mix gameplay --bots 200 --hours 2 --report /tmp/wilderness-base.json`. Use a separate report for each candidate and hotspot run. Preserve the normal workload, add targeted encounter roles separately, and collect raw samples. Run a real-time 24-hour soak with the repository's segment validation independently from accelerated testing.

At this revision retain 19.5 ticks/s minimum, 15 ms average and 40 ms p99 ceilings, at most 1% over 50 ms, 250 ms command p99, 15 s confirmed-value ceiling, queue depth 200 and age 15 s, 60 s drain, 5 s login p95, 64 MB/h second-half heap growth and 1.5× tick drift ceilings. Apply all other existing gates, including activity, zero errors and counter continuity. Reject missing telemetry or an unnoticed restart. Do not use accelerated or in-process results to certify hosted capacity. Owner launch proof remains separate.
