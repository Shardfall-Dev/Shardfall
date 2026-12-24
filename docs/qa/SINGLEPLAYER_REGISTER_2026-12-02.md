# Single-player expert QA: master task register (Stage 0)

Source report: `git show origin/qa/singleplayer-v0113-20261202:docs/qa/SINGLEPLAYER_EXPERT_QA_V0113_2026-12-02.md` (baseline v0.113, `6e8c5da`). Thread prompts: [SINGLEPLAYER_PROMPTS_2026-12-02.md](SINGLEPLAYER_PROMPTS_2026-12-02.md). Verified against main `4330d1f` (v0.114, includes #150 shop materials and #157 Extreme Beta register), 2026-12-02.

## How Stage 0 verified
- Read the code path of every finding on main `4330d1f`. All eight are still present exactly as the report describes; none was touched by #149 (v0.111), #144, #150 or #157. `src/ecology.js`, `src/magic.js` (`moveWithFollowers`, `recomputeStats`), `petLoadPos`, `TASKS.disarm`, `finishSkin`, `TASKS.repair` and `EQ.canEquip` are unchanged since the baseline.
- NOT executed in Stage 0: no finding was re-run (the report's own results are the evidence; no browser run, no assets here). Status OPEN therefore means "defective code present, reproduction from the audit". Each stage thread must prove UI reachability and show its own red test before it may set REPRODUCED.
- UI reachability, from reading the code (to be confirmed in each stage): 024 reachable via Snooping then Stealing on a creature (`snoop`/`stealit` use `npcPack`), then save and reload; 025 reachable via Stay command plus Recall/Gate; 026 reachable via save/reload next to bad terrain; 027 narrow (tasks cancel on damage/movement, world snares expire after 3 min, so a stale disarm needs the snare to expire mid-task); 028/029 plausible if the panel lets the player drop, bank or unequip the blade/target during the timed task; 030 reachable via a Strength buff then equip.
- No Ludo, no code or test changes in this PR.

## Register

| ID | Pri | Status | Where (main 4330d1f) | Stage | Model | Overlap / duplicates |
|---|---|---|---|---|---|---|
| SF-QA-024 | P1 candidate | FIXED-TESTED (v0.122; `tests/persist.test.js`) | `src/game.js` npcPack ~1675, killMon ~670; `src/ecology.js` ecoSave ~398, ecoRestore ~410; `src/world.js` packCreatures ~530 | 1 | Opus med | none. NPC/adventurer theft packs to be checked separately |
| SF-QA-025 | P2 | FIXED-TESTED (v0.122; `tests/pet-smoke/run.py`) | `src/magic.js` moveWithFollowers ~348 | 2 | Sonnet med | RELATED to SF-QA-009 (gate landing, same function; not duplicate: 009 is landing legality, 025 is the Stay order). 009 still OPEN, no PR |
| SF-QA-026 | P1 candidate | FIXED-TESTED (v0.122; `tests/pet-smoke/run.py`) | `src/game.js` petLoadPos ~3759, pet restore ~3798 | 2 | Sonnet med | RELATED to SF-QA-009 (follower landing) and stairs; separate load-time placement |
| SF-QA-027 | P2 | FIXED-TESTED (v0.122; `tests/delayed-smoke/run.py`) | `src/game.js` TASKS.disarm ~1740 | 3 | Sonnet med | same pattern as fixed SF-QA-013 (#149, TASKS.lock) but a different handler: not a duplicate |
| SF-QA-028 | P2 | FIXED-TESTED (v0.122; `tests/delayed-smoke/run.py`) | `src/game.js` skin ~1048, finishSkin ~1052 | 3 | Sonnet med | not a duplicate of the ghost-loot/carve guard in #139 (that checks corpse and reach, not the blade) |
| SF-QA-029 | P2 | FIXED-TESTED (v0.122; `tests/delayed-smoke/run.py`) | `src/game.js` repair ~3049, TASKS.repair ~1763 | 3 | Sonnet med | same family as SF-QA-008 (stale consumption, still OPEN, Stage 4a of programme 1, no PR) but a different handler: not a duplicate. QA-008 is the flask path; do not fold it in |
| SF-QA-030 | P1 candidate | Offline FIXED-TESTED (v0.128, `tests/equipment-smoke/strength.py`); online IN PR (2026-12-24, `tests/server/unit/boons.test.ts`) | `src/equipment.js` canEquip ~349; `src/magic.js` recomputeStats ~423; `src/game.js` strDropped ~124 | 4 | Opus med | none |
| SF-QA-031 | P2 design/QA | FIXED-TESTED (v0.127; `tests/procs.test.js`) | `src/game.js` applyBlow ~505; `src/procs.js` duel ~159 | 5 | Opus med | none |

The report's mention of QA-027/028/029 overlapping SF-QA-008/013: only the pattern overlaps (013 is fixed for locks; 008 is open for flasks); each of these three is a distinct unfixed handler. QA-025/026 versus SF-QA-009: related code and the same landing tile, but distinct contracts; whichever lands second must merge main in (never rebase) and keep both tests.

Status vocabulary: OPEN, REPRODUCED, FIXED-TESTED, ALREADY FIXED, NOT REPRODUCED, INTENTIONAL, BLOCKED. Update this table in each fix PR.

## Other open work at Stage 0 (not duplicated)
Open PRs: #161 (SF-QA-015/022 network order), #160 (SF-QA-018/023 save order), #159 (SF-QA-014 item sid), #158 (QA-020 online death), #156 (per-piece armour), #153 (limits), #152 (First Iron tutorial), #151 (Exchange Square), #140 (hunters stress matrix), #125 (GM spawns), #115 (alligators/serpents). None edits the code paths of 024 to 031 except possibly #152 (quest/NPC) and #156 (equipment/armour pieces, relevant to 030 if it touches `EQ.canEquip`): the Stage 4 thread must merge main first. In-flight threads named in the brief: SF-QA-002 NPC purchase (src/adventurers.js, src/market.js; disjoint) and a soak/world CI flake fix (CI only; soak and world(4) may fail unrelated PRs, see the CI note in project memory).

## Order and dependencies
Stages 1, 2, 3, 4, 5 are independent and can run within the four-thread limit (2 and 3 both edit `src/game.js`: merge main in, never rebase). Stage 4 and 5 start with a design confirmation (do not change rules before it). Stage 6 (browser campaign) starts after Stages 1-5 merge, may split by archetype into at most three threads, and fixes nothing: new findings get IDs from SF-QA-032. Merges and version numbers go through the merge queue.

## Stage 6 campaign findings (2026-12-03, v0.130; details in [SINGLEPLAYER_CAMPAIGN_STAGE6_2026-12-03.md](SINGLEPLAYER_CAMPAIGN_STAGE6_2026-12-03.md))
| ID | Pri | Status | Where | Note |
|---|---|---|---|---|
| SF-QA-032 | P3 | FIXED-TESTED (vNEXT) | `src/head.html` | merge-conflict markers shipped since v0.127; `tests/check-build.py` now rejects them |
| SF-QA-033 | P2 | FIXED-TESTED (vNEXT) | `src/game.js` `trainerHint` | first-screen teacher line is now for the character's own skills |
| SF-QA-034 | P3 | FIXED (vNEXT) | Abeerdoom trainers | no teacher for Carpentry, Lumberjacking, Hiding, Lockpicking, Stealing in the capital |
| SF-QA-035 | P3 | FIXED-TESTED (vNEXT) | `src/game.js` boot welcome line | Continue always said "Welcome to Saltmarsh Quay", even for an Abeerdoom or Mynoc character; details in [SINGLEPLAYER_CAMPAIGN_STAGE6_PASS2_2026-12-03.md](SINGLEPLAYER_CAMPAIGN_STAGE6_PASS2_2026-12-03.md) |
