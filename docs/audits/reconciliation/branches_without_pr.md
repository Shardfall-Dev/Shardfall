# Branches with commits that never had a pull request

682 remote branches were checked on 2026-12-18 (main at 7d6a096f4). 45 branches have no PR; 39 of them carry commits that are not
in main. For each, the branch's added lines were looked up in main (`python3 tools/audit/pr_survival.py` method, run by hand).

## Code branches

| Branch | Date | Commit | What | In main? | Verdict |
|---|---|---|---|---|---|
| claude/escort-followups-1 | 12-12 | dfc90746f | Escorts by ferry and boat, attackable travellers, journeys kept | 206/219 lines | SUPERSEDED: landed as PR #433 |
| claude/project-thread-mfcqpi-cf | 12-15 | 3ceadbd59 | Realm behind Cloudflare: origin lock, real address, phone deploy | 182/187 lines | SUPERSEDED: landed (origin lock in main) |
| claude/project-thread-8iq6vo | 12-04 | b0798dbdc | WIP crowd-size limit SF-QA-021, 200-bot crowd test | 64/86 lines | SUPERSEDED: crowd work landed in #370 and QA-021 in #518 |
| claude/project-thread-foarx1, -aes3qx | 11-29 | a0df2e709 | WIP Server Living World step 3, bodies and the ground | 131/429 lines | SUPERSEDED: rebuilt as MP-02-02 (#278) |
| claude/project-thread-xzsgmt | 12-03 | 34405b794 | Draw boots, shoes and cloth gloves | 0/47 lines | SUPERSEDED: boots/shoes/cloth gloves are drawn in main (`HERO3D` pieces `piece_boots_feet`, `piece_shoes_feet`, `piece_cloth_hands`) |
| claude/armour-layers-gm-fix | 11-30 | 796a0eba9 | GM spawn list names material and quality | 0/8 lines | SUPERSEDED: `gmLabel`/`gmLabelOf` in `src/gm.js` (PR #142, later reworked) |
| claude/project-thread-1un3hb | 11-29 | 99770f3fa | WIP boss wards take at most half a blow | 3/5 lines | SUPERSEDED: boss rework PR #144 |
| claude/project-thread-bsbe0m | 12-12 | e7fc96358 | Soak tooling run branch, "not for merge" | n/a | measurement only |
| claude/website-553 | 12-15 | 3f36f58d0 | Website screenshot harness, 34 shots (12 commits) | 159/199 files identical | SUPERSEDED: site landed via #553/#555; 40 files differ (older copies) |
| claude/website-close-play-gate | 12-14 | | Close the /launch/ Play gate | site moved | SUPERSEDED: /launch/ replaced by the root site + /play/ lock |
| claude/ludo-caravel-xdd0j9 | 12-12 | | Caravel Ludo model | 11/14 files identical | SUPERSEDED: PR #466 |

## Documents that exist only on a branch (not in main)

**Recovered 2026-12-24 (FMR-018):** the reports below are now in `docs/qa/archive/` and `docs/design/archive/`; probes and evidence stay on their branches.

These QA and design reports were pushed to a branch and never merged. Their findings are not lost (the branches exist), but
nobody reading main can find them. Recovery: one docs-only PR that brings them into `docs/qa/archive/` (FMR-018).

- audit/input-action-bar-20261217 `docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md`
- audit/launch-20261217-cargo `docs/qa/2026-12-17-launch/`
- audit/v0.101-gameplay-2026-11-30, audit/v0.105-200-hunters-2026-11-30, audit/v0.105-gameplay-2026-11-30, audit/v092-gameplay-2026-11-30, audit/v0.33-stability-2026-11-28 (`docs/audits/2026-11-30-*.md`, `v0.33-stability`)
- audit/v0.311-mega-playtest-2026-12-15 `docs/qa/2026-12-15-v0311/`
- claude/project-thread-19to5i `docs/design/WORLD_ARCHITECTURE_QUEUE.md`; docs/world-architecture-brief `docs/design/WORLD_ARCHITECTURE_BRIEF.md`
- design/banking-v2 `docs/BANKING_V2.md`; design/compact-ui-classic-backpack `docs/ui/COMPACT_MENU_AND_BACKPACK_V2.md`; design/narrative-masterplan-2026-12-03 `docs/design/NARRATIVE_MASTERPLAN.md`
- qa/deep-audit-v0106-20261201, qa/deep-audit-round2-v0106-20261201, qa/extreme-beta-v0110-20261202, qa/singleplayer-v0113-20261202, qa/gm-equipment-v0115-20261202, qa/launch-website-audit-2026-12-16, qa/player-experience-2026-12-18, qa/gameplay-audit-iii-2026-12-17 (one file differs)

Identical copies already in main (nothing to do): design/bestiary-2-uo-reference, design/server-foundation-v1, docs/abeerdoom-skill-tutorials,
docs/multiplayer-server-masterplan-20261204, docs/weapon-passive-v1-1, qa/consolidated-v0106-20261202.
