# QA remediation: master task register (Stage 0)

Baseline: main `60ac796849d532dbe75722c67cad0093341f69e7` (v0.106, PR #139), checked 2026-12-02. Source report: [CONSOLIDATED_QA_V0106_2026-12-02.md](CONSOLIDATED_QA_V0106_2026-12-02.md). Thread prompts: [QA_REMEDIATION_PROMPTS_2026-12-02.md](QA_REMEDIATION_PROMPTS_2026-12-02.md).

## How Stage 0 verified
- Main has not moved since the audits (`60ac796` is still the head), so no finding can have been fixed on main.
- The code path of every finding was read at that commit and is still as the report describes (file and line ranges in the table).
- SF-QA-001 was also executed here against the real `SIM.mktTouch` from `Shardfall_v0.106.html` and reproduced the report's numbers exactly (see below). The other findings were not re-executed in Stage 0; their status is OPEN, meaning the defective code is present and the audit reproduction is the evidence. Each Stage thread must show its own red test first and then set REPRODUCED.
- No finding is marked FIXED-TESTED or ALREADY FIXED: no regression evidence exists for any of them. No existing test covers chest traps, gate landings, consumable cooldown saves, invisibility expiry or the gateway join race (searched `tests/`).

## Register

| ID | Pri | Status | Where (main 60ac796) | Stage | Model | Overlapping open work |
|---|---|---|---|---|---|---|
| SF-QA-001 | P1 | FIXED-TESTED (v0.114, #150; `tests/market-accounting.test.js`) | `src/world.js` mktTouch ~1013-1030 | 3a | Opus med | none |
| SF-QA-002 | P1 | FIXED-TESTED (v0.116, #164; `tests/world-smoke/market_purchase.py`) | `src/adventurers.js` advShop ~450; `src/market.js` mktAdvBuy ~78 | 3b (after 3a) | Opus med | none |
| SF-QA-003 | P2 | FIXED-TESTED (stock policy INTENTIONAL: a shop is a persistent store; quotes, cargo routing and the keeper list after a reload fixed; tests/world-smoke/market_dead_keeper.py) | `src/market.js` ~78-93 | 3c | Opus med | none |
| SF-QA-004 | P1 | FIXED-TESTED (v0.109, #148; `tests/server/join-race.test.ts`) | `server/src/realtime/gateway.ts` hello ~126-158 | 1 | Opus med | #140 adds only a load test file |
| SF-QA-005 | P2 | FIXED-TESTED (v0.316; `tests/server/unit/buy-weight.test.ts`) | `server/src/world/economy.ts` buy ~77-86 | 4c | Sonnet med | none |
| SF-QA-006 | P3 | IN PR (2026-12-24: long words are cut between whole characters, `tests/server/unit/chat.test.ts`) | `shared/chat.js` wrap ~32 | 6b | Sonnet med | none |
| SF-QA-007 | P1 | FIXED-TESTED (v0.119, #175; `tests/magery-smoke/invis.js`) | `src/magic.js` magicTick ~445 | 4b | Sonnet med | none |
| SF-QA-008 | P1 | FIXED-TESTED (v0.128, #171; `tests/combat-smoke/flask.js`) | `src/game.js` useConsumable/throwFlask ~911-925 | 4a | Sonnet med | #141, #144 touch game.js (other hunks) |
| SF-QA-009 | P1 | FIXED-TESTED (v0.120, #172; `tests/magery-smoke/landing.js`) | `src/magic.js` stepGate ~340-375 | 5a | Opus med | none |
| SF-QA-010 | P1 | FIXED-TESTED | `src/game.js` saveData/load; `src/rules.js` SF.consumeCdSave/Load | 5b (after 4a) | Opus med | skill delays `P.cdA` (≤10 s) audited, still not saved |
| SF-QA-011 | P1 | FIXED-TESTED (v0.111, #149; `tests/chest-smoke/run.py`) | `src/magic.js` chestSpell ~279; `src/game.js` openChest ~1935 | 2 | Opus med | #141, #144 touch game.js |
| SF-QA-012 | P2 | FIXED-TESTED (`src/skills.js` learn; `tests/skills-gain.test.js`) | `src/skills.js` learn ~94-101 | 6a | Sonnet med | none |
| SF-QA-013 | P1 | FIXED-TESTED (v0.111, #149; `tests/chest-smoke/run.py`) | `src/game.js` TASKS.lock ~1744, lockUse ~1657 | 2 (with 011) | Opus med | #141, #144 touch game.js |

Status vocabulary: OPEN, REPRODUCED, FIXED-TESTED, ALREADY FIXED, NOT REPRODUCED, INTENTIONAL, BLOCKED. Update this table in each fix PR.

## SF-QA-001 executed evidence (Stage 0)
`SIM.mktTouch` from the v0.106 build, shop selling one sword (price 64, input ore, 100 ore in store, 300 s per game hour), shelf at 0:

| Partition | Output | Ore used |
|---|---|---|
| every 20 s to 1200 s | 1 | 60 |
| one touch at 1200 s | 1 | 2 |
| every 20 s to 300 s | 0.25 | 15 |
| one touch at 300 s | 0.25 | 1 |
| one touch at 14400 s | 1 | 24 |

Same output, a 30x spread in material use: confirmed root cause is `Math.ceil` per partial restock. Script: this register's table was produced by loading the build the way `tests/adventurers.test.js` does.

## Open or in-flight PRs at Stage 0 (not duplicated)
#140 hunters stress matrix (Stage 7 coordinates with it), #141 horse/deer scale, #142 GM spawn list, #143 Abeerdoom masterplan design, #144 Bellkeeper boss damage, #145 tutorials Stage 0 docs, #146 Abeerdoom masterplan Stage 0. #141 and #144 edit `src/game.js` and its tests: Stage 2, 4a and 5b threads should merge main into their branch if those land first (merge, do not rebase).

## Order and dependencies
1 (004) and 2 (011+013) and 3a (001) touch disjoint files and can run in parallel. 3b needs 3a merged. 3c needs 3a and 3b. 4a, 4b, 4c are separate files except 4a/5b (same function): run 4a before 5b. 5a is independent. 6a, 6b are independent. Stage 7 starts after Stages 1-6 and is split into several threads. Merges and version numbers go through the merge queue.
