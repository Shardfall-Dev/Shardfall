# Gameplay mega audit II — Anniabreen Online, 17 Dec 2026

Pinned main adbc9cab3c26d68c731793e4149d576b5b73bcc3 (v0.315). Compared with 48aee5c9: only load/soak tooling changed, not gameplay. Previous audit #631 remains separate. No production edits. Independent execution against actual server World and shared rules, local source snapshot using Node 24 TS compatibility loader. Five separate 200-actor scenarios (1,000 actor instances across runs), NOT 1,000 concurrent sessions. No live sockets/database/production test. Programmatic placement at valid world coordinates, fixture starter kits or seeded veteran stats, NPC spawners disabled for trade/duels, actual rat actors for PvE, actual crafting stations. Callbacks observed, not persisted DB writes. No visual client testing.

## Results

| Campaign | Observed |
|---|---|
| Trade | 200 actors; 10 rounds of 100 overlapping trade sessions; 5,000 commands, 900 completed trades, 100 cancel, 100 stale acceptances refused. 900 pair-save callbacks. 220,000 gold, 22,000 bandages, 200 daggers and starter gear conserved; all SIDs unique, item shapes valid. 0 errors. |
| PvE | 200 starter characters each target an actual rat; 200/200 kills, 0 player deaths, 200/200 corpses looted, +1,120 gold matching corpse contents; 200 repeat takeall refused; 0 World errors. Combat took 22.8 simulated seconds. Fixture reposition for loot reach, not automated pathfinding. |
| PvP | 200 veterans in 100 fights (strong attacker, idle victim); 100 deaths, 100 murder reports recorded, 100 duplicate reports refused, 100 full-loot transactions, 10,000 corpse gold moved, 20,000 total gold conserved, 100 resurrections. 0 errors, no duplicate IDs. |
| Craft | 200 characters on real forge/bench stations, 1,000 smelts + 1,000 bandage attempts; 1,947 successes, 53 failures, 2,948 ore and 1,973 cloth consumed; 974 bars + 4,865 bandages produced; 2,000 journal rows match attempts; 0 errors. Real seeded RNG, not forced success. |
| Banking + notes + P2P trade | 200 actors deposit starter gold and write 200 notes; 100 two-way trades transfer 200 notes, 200 cash transactions, 200 replay cash attempts refused; 20,000 gold before/after, no outstanding notes, unique IDs, 0 errors. Initial crowded-bank exchange immediately after one interest tick was refused (expected bounded enter budget); successful run moved pairs to spread locations and waited 0.5s, then returned them to bank. Not a claimed defect. |
| Loot matrix | 78 species x 500 rolls = 39,000 rolls. 94,347 outputs, 7,188 with magic/bonus/affixes field, 0 invalid item or stored row shapes. Includes seasonal-mode alternation, not empirical drop-rate balancing. |
| Theft boundary | Two failing regression cases, same confirmed root cause, see below. |

### Timing observations (local raw World.step wall time, NOT hosted latency/SLO)

| Scenario | Ticks sampled | p95 ms | Maximum ms |
|---|---:|---:|---:|
| Trade | 774 | 5.04 | 64.54 |
| PvE | 456 | 30.66 | 455.42 |
| PvP | 781 | 14.58 | 304.70 |
| Craft | 345 | 12.94 | 91.28 |

50ms step configured; transient spikes justify profiling on production-equivalent staging, particularly combat and interest/update bursts. No claim of production performance failure from this runner; exact spike cause unmeasured; includes startup/cold paths, synthetic actors and direct calls. Do not equate p95 step time with client RTT.

## GA2-01 HIGH: material-adjusted equipment misses theft weight rule and snoop UI

server/src/world/theft.ts:68–79 (stealPick, packView); src/game.js:2135–2139 offline theft path also reconstructs base item from id/qty and loses kgMul. SF.itemKg respects kgMul, equipment fields set it by material, and SK.STEAL.maxStones = 10. Normal legal recipe outputs and valid saved item rows; fixtures built with SF.EQ.make. Actual World.thief snoop/steal followed by normal steps, at skill 100, controlled RNG .01 for repeatability. 
- Golden ringmail tunic: true 13 stones, base/display 10, pure selector eligible, actually stolen from innocent player's pack, pair-save callback 1. Should refuse at hard 10-stone cap.
- Mithril plate chest: true 6.3 stones, base/display 14, selector refused, actual server message 'That is too heavy to steal.' Should be eligible (not guaranteed success). 
- Two assertions intentionally red. Same underlying defect; do not inflate count. Source-level scope likely more material variants and skill windows; test legal recipes/materials only.
- Proposed fix use full item data with qty=1 for per-unit actual weight (and explicitly decide nested contents if supported); consistent weight in eligibility/difficulty, snoop view, offline parity. Preserve actual stealing design, no extra restrictions. Test gold/stack quantities, all crafted material/quality combinations, >10, exact 10, <10, snoop display, failed refusal changes no inventory, permitted steal conservation and journal. Do not change armor material tables to fix theft.

## Handoff / reproduction

Seven standalone probes in tests/qa/2026-12-17-audit2-*. Use native project's installed TS runner, e.g. node --import tsx --test tests/qa/2026-12-17-audit2-{mass,pve,pvp,craft,notes,theft}.test.ts and node --import tsx tests/qa/2026-12-17-audit2-loot.cjs. Commands are examples, not verified in native runner (local compatible loader was used). Theft probe intentionally fails; do not add red diagnostic unchanged to CI. Native full suite and staging mandatory. Verify current main and active PRs before making changes. No duplicate work on #631. 
Run separately 200 authenticated mixed-profession clients over staging with actual persistence, realistic rendering and movement; measure tick p95/p99/max, DB queue, reconnect and restart durability, item/currency reconciliation with ledger. Include more advanced monsters, full raids, player teamwork, magic PvP, pets, house/vendor, sailing, gathering, browser input/graphics. Use staging only, preserve real data. Return measured results and evidence, not fictitious simulations.
