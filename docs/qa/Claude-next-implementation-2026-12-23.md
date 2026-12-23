# Prompt for Claude · Anniabreen Online Living Wilderness

You are coordinating the next implementation slice in Shardfall-Dev/Shardfall. Read AGENTS.md, CLAUDE.md, docs/STANDING_DECISIONS.md, the top of README.md, and the changed files of current open PRs before editing. The [Codex QA evidence appendix](Claude-handoff-2026-12-23.md) lists 23 PRs with branch names, commits and test results. The audited baseline was main `c79d94e`, build 0.328. Confirm current main and current file ownership.

Keep all Codex PRs on hold with `no-bump`. Work on an isolated branch and open one focused PR. Preserve other builders' work and coordinate ownership before touching shared files. Asmax controls balance, launch, hosting, public updates and release approval. Leave merges and deployments to the owner’s separate workflow.

## Review order

1. Read the architecture and delivery gates in #784. The roadmap through Stage 9 exists. Live implementation remains incomplete.
2. Review #785 and #787 independently. They guard character-row custody and fix an item-loss case during ground restore. Then review #786 for the read-only census and the marked dagger's player-only craft, trade, death, looting and restart journey.
3. Reproduce the Mott boundary from #788. Pickup strips the original ID. Reload rejects the dagger's object-valued crafting salvage metadata and loses the item. Death before reload creates replacement gear with a new ID and altered properties. That fixture uses a real server craft command, a synthetic player corpse and an in-memory save. Review #789 for the existing withdrawal regression and the proposed Ashfen pilot.
4. Use #790–796 as downstream placement, transport, cave, conflict, clue, baseline and acceptance evidence. Keep #781–783 in the separate QA review queue.
5. For rare finds, review #797–803. The latest two PRs verify one persisted winner under contested pickup and close-range basket rendering in the offline client. Run an unassisted discovery playtest on a disposable online realm, starting at the eastern Mynoc–Vespar turnout and alternating basket and empty trials. Record what drew players off the road, time to discovery, false leads, and whether players successfully rejoined the road. Keep crafted equipment progression and live loot settings outside this pilot.

Links for the first review pass are [architecture #784](https://github.com/Shardfall-Dev/Shardfall/pull/784), [inventory guard #785](https://github.com/Shardfall-Dev/Shardfall/pull/785), [census #786](https://github.com/Shardfall-Dev/Shardfall/pull/786), [ground restore #787](https://github.com/Shardfall-Dev/Shardfall/pull/787), [Mott diagnostics #788](https://github.com/Shardfall-Dev/Shardfall/pull/788), [scavenging pilot #789](https://github.com/Shardfall-Dev/Shardfall/pull/789) and [candidate acceptance #796](https://github.com/Shardfall-Dev/Shardfall/pull/796).

## First implementation request

Assign the Stage 1 transaction boundary for one non-stackable crafted item moving between a player corpse and one NPC. Keep the new path disabled by default. Before enabling it, name the authoritative holder representation, where the expected revision and realm fence are checked, and how the existing character and ground writers participate. Use a single database transaction for source removal, destination addition, the receipt and journal entry. Check custody and permissions at commit. A retry of a committed request returns the same result. A conflicting request with the same operation key or an outdated source revision is rejected.

Keep item UUID, definition, maker, quality, material, modifiers, durability and validated salvage metadata together. Existing owner and corpse protections still apply. The move has zero net creation or destruction. Preserve uncertain legacy records for investigation without assigning invented provenance. Stop before any live scavenging rollout until the return path through NPC death and player recovery preserves the original item.

Earlier overlaps were #422 and #779 in `server/src/world/world.ts`, #772 in the realtime gateway, #776 in living saves, #584 in crafting, and #377 in housing. Recheck all current touched paths. If ownership still overlaps, report the exact files and owners and keep the first PR limited to interfaces and disposable-database tests that are clear to change. Coordinate before writing schema or save-format changes and follow repo migration rules.

## Evidence required for review

| Check | Expected evidence |
| --- | --- |
| Successful transfer | One original UUID and matching properties. Source no longer owns it. One receipt and journal entry. |
| Two players or an NPC and a player contend | One committed winner and one current holder. The loser creates no item, charge, or loot notice. |
| A write fails or the server restarts before commit | The existing holder keeps the item and the destination has no copy. |
| Restart after commit before acknowledgement | The receipt is returned on retry. The item and journal still have one committed move. |
| Original NPC dies and a player recovers the item | NPC save and restore retain the item. The NPC corpse contains the original UUID. Player recovery uses current loot rights. |
| Protection and physical access | Test the Greenhand case, the existing crime outcome for a permitted outlaw take, interrupted approach, and arrival with nobody nearby. |

Use disposable PostgreSQL and real clients for the final evidence. Add a regression for the specific failure being repaired. Report commands, actual pass and fail results, the snapshot and receipt evidence, and what remains pending. Keep the activation gate closed if the audit cannot find exactly one committed holder.

## After the first slice

Extend that path to the Ashfen NPC pilot before camp storage. Then revisit the Mynoc–Vespar transport and aftermath pilot using one durable manifest. Caves need independent entry, evacuation, occupancy and property recovery verification. Stage 9's five scenes are proposed content, with art sign-off and paired candidate playthroughs pending.

The current-world 1-, 7- and 30-game-day economy simulations passed with zero audit violations or world errors. The isolated 200-client run retained all clients and averaged 11.835 ms per active tick, with no active overruns. Its health-window p99 was 49.896 ms against a 40 ms gate and included login setup. Preserve the failed gate and capture an interval-matched p99 on the future comparison. No live wilderness candidate has passed these gates yet.
