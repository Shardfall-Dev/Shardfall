# Extreme Beta QA: task register (Stage 0)

Baseline of this check: main `6e8c5da` (v0.113, 2026-12-02). Audit baseline: `e5299ce` (v0.110). Source report: `origin/qa/extreme-beta-v0110-20261202:docs/qa/EXTREME_BETA_QA_V0110_2026-12-02.md` (report commit `6615d38`). Thread prompts: [EXTREME_BETA_PROMPTS_2026-12-02.md](EXTREME_BETA_PROMPTS_2026-12-02.md). The first programme's register (SF-QA-001..013) stays separate: [QA_REMEDIATION_REGISTER_2026-12-02.md](QA_REMEDIATION_REGISTER_2026-12-02.md).

## How Stage 0 verified
- Between `e5299ce` and `6e8c5da` main gained only #155 (Bellkeeper art, v0.113), #144 and unrelated client work. Nothing under `server/`, `shared/protocol.js`, `src/online.js` or the item transfer rules changed in that range for these findings, so every code path was re-read at `6e8c5da` and still matches the report (lines below).
- QA-014 was also executed here against the real `SF.transfer` from `src/rules.js`: two characters splitting one ground stack of 100 arrows (sid `orig-sid`) both receive an item with sid `orig-sid` (uids 5 and 4, quantities 40 and 60), the source is emptied, both transfers return `ok`. Rules-level reproduction only; the database consequence (second save stealing the first owner's row through `ON CONFLICT (id)`) is still unproven and needs two real clients.
- The other nine findings were not re-executed in Stage 0. Status OPEN means the defective code is present and the audit's reproduction is the evidence. Each stage thread must show its own red test first, then set REPRODUCED, and FIXED-TESTED only after executed regression tests.
- No finding is marked ALREADY FIXED: no commit or open PR addresses any of them. `tests/server/join-race.test.ts` (SF-QA-004) covers hello races only, not these.

## Register

| ID | Pri | Status | Where (main 6e8c5da) | Stage | Model | Overlapping work |
|---|---|---|---|---|---|---|
| SF-QA-014 | P0 candidate | FIXED-TESTED (v0.127; `tests/server/items.test.ts`) | `src/rules.js` SF.transfer ~514-528; `server/src/world/items.ts` stamp ~47-53; `server/src/characters/service.ts` saveInventory ~143-153; `server/src/world/world.ts` pickup/inventoryChanged | 1 | Opus med | Stage 1 thread already running in parallel; do not start a second |
| SF-QA-018 | P0/P1 candidate | FIXED-TESTED (v0.127; `tests/server/save-order.test.ts`) | `gateway.ts` itemQueue/saveItems 57-69, removeEntry ~196-201, hello 129-160; `world.ts` add ~190 | 2 | Opus med | none |
| SF-QA-023 | P1 candidate | FIXED-TESTED (v0.127; `tests/server/save-order.test.ts`) | `economy.ts` train 68-73; `world.ts` counter ~547-549; `service.ts` savePositions/saveInventory | 2 (with 018) | Opus med | none |
| SF-QA-015 | P1 | FIXED-TESTED (Stage 3 PR: red then green in `tests/server/net-order.test.ts`, browser check in `tests/e2e/online_flow.py`) | `gateway.ts` send/write/flush ~209-229; `src/online.js` ~103-105 | 3 | Opus med | none |
| SF-QA-022 | P1 candidate | FIXED-TESTED (Stage 3 PR: live resync, no DB read, `tests/server/net-order.test.ts`; browser rebuild in `tests/e2e/online_flow.py`) | `gateway.ts` resync ~123; `src/online.js` ~104-105 | 3 (after 015) | Opus med | none |
| SF-QA-016 | P1 | FIXED-TESTED (multiplayer beta stage 1: `tests/server/unit/movement.test.ts` red then green; gateway reload walk in `tests/server/movement.test.ts`) | `world.ts` add resume ~190-192, input ~215; `src/online.js` owEnter seq:0, owResume | 4 | Opus med | none |
| SF-QA-017 | P1 | FIXED (multiplayer beta stage 1: `owResume` takes `you.nid`, resets the intent counter, closes stale panels; client-only, covered by the e2e reconnect path) | `src/online.js` owResume (W.nid never updated), owEnt, owCombat | 4 | Opus med | none |
| SF-QA-019 | P2 | FIXED-TESTED (multiplayer beta stage 1: `tests/server/unit/items.test.ts` red then green) | `world.ts` add resume branch `had.info = o.info`; `gateway.ts` hello (wornOf from DB snapshot) | 4 | Opus med | none |
| SF-QA-020 | P2 | FIXED (v0.122, #199) | `src/online.js` owCombat death text; `world.ts` die ~371-383 (corpse drop; `inventoryChanged(a,true)` without look change; stale comment on line 371) | 5 | Sonnet med | none |
| SF-QA-021 | P1 scale gate | FIXED (MP-03-01 PR) | `gateway.ts` MAX_OUTBOX=512 / send ~213; `world.ts` interest loop ~262-275 (one `actor.enter` per unknown actor) | 6 | Opus med | #140 adds load tests only |

Status vocabulary: OPEN, REPRODUCED, FIXED-TESTED, ALREADY FIXED, NOT REPRODUCED, INTENTIONAL, BLOCKED. Update this table in each fix PR.

## Notes per finding (what Stage 0 confirmed by reading)
- **014**: `SF.transfer` partial split is `Object.assign({}, it, {uid: UID++, qty})`, so `sid` is copied. `stamp` only de-duplicates within the one character being stamped. Whole-stack transfers keep identity (correct). Destination merge into an existing stack can hide the symptom. Existing duplicate rows, if any, need diagnosis plus an explicit migration (never blindly reassign all ids).
- **015**: `send` increments `c.seq` when the text is built; `now = true` writes straight to the socket while earlier messages wait in `c.outbox` until the tick flush. Wire order can be seq 2 then seq 1; the client sees a non-consecutive seq and sends `resync`.
- **016**: the resumed branch of `World.add` keeps `lastSeq`; `input` drops `s <= lastSeq`/queued tail. The client starts `seq: 0` on owEnter and `owResume` does not reset it.
- **017**: `owResume` copies position, stamina and ack from `welcome.you` but keeps `ONW.nid`; `owEnt` and `owCombat` compare against the stale nid.
- **018**: `removeEntry` removes the actor and queues `saveItems` with rows taken at that moment; a later `hello` reads `chars.snapshot` without waiting for the queue, so the new actor can start from older rows and later overwrite newer ones. A failed save sets `invDirty` on a detached actor that `takeInvDirty` no longer finds.
- **019**: on resume `had.info = o.info` where `o.info.equip` came from the DB snapshot, not the live actor.
- **020**: the death log line says belongings stay with you, but `die` moves tradeable gear to a corpse outside protected ground (intended full loot, so only the wording and the remote look are wrong).
- **021**: 512 queued messages per connection closes it as a slow consumer; a first view of more than 512 bodies enqueues one `actor.enter` each in one tick.
- **022**: `resync` sends the persisted snapshot, and the client only refreshes lobby metadata on `snapshot`.
- **023**: payment (inventory rows) and lesson (skills) are saved by two different statements on two different schedules.

## Order and dependencies
Stage 1 (014) is running. Stages 2 (018/023), 3 (015/022), 4 (016/017/019) and 6 (021) touch mostly `gateway.ts`/`world.ts`: run them one at a time in this order (2, 3, 4, 6), merging main into the branch (not rebase) if another lands first. Stage 5 (020) touches `src/online.js` and one line in `world.ts`: it can run alongside any of them. Stage 7 (campaign) starts after 1-6. The hard limit of four work threads and one Haiku merge thread applies. Merges and version numbers go through the merge queue.
