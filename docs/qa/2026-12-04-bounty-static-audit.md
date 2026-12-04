# Lead QA bounty audit — 2026-12-04
Baseline main v0.143, 807923f584f51fda863500ebe2e0944de1c3fcee. Static inspection of generated HTML and recent commits only; no new browser runs. Prior v0.141 report reviewed. No gameplay changes. Findings require deduplication against existing fixes and runtime reproduction before bounty acceptance.

| ID | Priority provisional | Evidence (generated HTML lines) | Reproduction / acceptance |
|---|---|---|---|
| SF-B001 | P1 | 16971–17005: batch token resets when P.batch null; delayed callback can match a subsequent batch | Cancel between attempts, start different recipe with insufficient materials for old recipe; stale callback must not alter new batch. Use independent monotonic generation. |
| SF-B002 | P2 | 13496–13512 restSpot returns rejected preferred position if no free candidate | Force crowded/blocked revival area in fixture, then reproduce through normal play where possible. Require verified standable unoccupied fallback. |
| SF-B003 | P2 conditional | 16822–16829, 16801: sequential delivery removal | Check all current quest definitions for overlapping deliveries; if none, classify as hardening, not current bug. Atomic reservation and commit regression. |
| SF-B004 | P2 | 16742–16755 ED1 checks anvil and town, not exact mine forge | Craft at Kingsforge after accepting ED1. Either require station identity or align quest text with intended behavior. FI1 similarly lacks forge identity; group as same issue unless independent root cause. |
| SF-B005 | P1 conditional | boot() 17400–17430: bounded recovery has no fallback | Upgrade old save, test blocked positions and exhausted search. Require valid fallback; preserve inventory. |
| SF-B006 | P2 conditional | 17321–17327, 17400–17410 saved piles and corpses restored at original positions | Old save containing loot where newly generated walls exist; check normal reachability. Preserve contents, ownership, expiry and relocate only if needed. |
| SF-B007 | P1 conditional | 16560 vendor sale ignores addItem result | Inspect container semantics first; test partial sale from saturated bag without gold stack. If addItem cannot fail, close as non-bug. Otherwise atomic rollback of player inventory and market. |

Additional investigation: Holdfast S1 may require an already-consumed bar; inspect stepDone before claiming defect. No actual bounty claimed; seven candidates would total USD 635 if all confirmed. Do not count previously reported v0.141 crowd, wardrobe or bag overlap findings again.

## Handoff
Reproduce on current main before editing, compare open PRs and existing QA records. Use canonical src modules, regenerate build via normal pipeline, add deterministic unit and browser regression coverage. Prioritize player item loss, stuck saves and crafting. No unrelated refactors or multiplayer changes. Report exact commands, assertions, logs and before/after behavior; distinguish confirmed, duplicate, intended and unconfirmed. Expand into real browser tests for ED1/CG1/FI1, shop selling, tame/pet persistence, dungeon stairs, door orientation, old-save migration, phone real touch, GM item matrix separately from normal gameplay.
