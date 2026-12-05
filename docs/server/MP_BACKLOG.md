# Multiplayer backlog (Stage 00)

Dependency-ordered tasks from the Stage 00 audit of `main` `3fd1cb97` (v0.154). Evidence and status words:
[MP_BASELINE.md](MP_BASELINE.md), [MP_CAPABILITY_MATRIX.md](MP_CAPABILITY_MATRIX.md), risks R-xx and owner decisions D-xx:
[MP_RISK_REGISTER.md](MP_RISK_REGISTER.md). Stage numbers follow `MULTIPLAYER_MASTER_PLAN.md`.

Rules for every task (from CLAUDE.md and the master plan): one fresh thread and one PR per task; builders open the PR,
trigger CI once and stop; the merge queue picks the version; server-only PRs still get a minor number because they touch
`server/`. Critical tasks (marked ★) get an independent read-only review by `shardfall-security` before merge. Models:
Opus medium = `claude-opus` at medium effort; no Fable (cancelled by the owner unless he asks again).

Status values here: NEXT, READY (no blocking dependency), BLOCKED (on the task or decision named), LATER, IN PR, WIP.

## Exact next task

**MP-02-01 ★ Realm fencing on every durable write** (P0, Opus medium). Smallest change that removes the most dangerous
finding (R-01), needs no migration and no client change, and every later persistence task (ground, ack-after-commit,
journal) writes through the path it fences. Full ticket below; ADR: [adr/ADR-0001-realm-write-fencing.md](adr/ADR-0001-realm-write-fencing.md).
Start it after PR #271 merges (it touches `world.ts`; this task touches `gateway.ts` and `service.ts` mostly).

## Parallel lanes (respecting the 4-thread limit)

| Lane | Tasks, in order | Can start | Conflicts to watch |
| --- | --- | --- | --- |
| A — durability (critical path, serial) | MP-02-01 → MP-02-02 → MP-02-03 → MP-02-04 → MP-02-06 | after #271 merges | owns `gateway.ts` save path, `characters/service.ts`, `living.ts`, `store.ts`, migrations |
| B — creation bug | MP-01-01 | now | adds a migration: coordinate the file timestamp with lane A (lane A needs no migration until MP-02-02) |
| C — crowds and metrics | MP-03-01 (resume `8iq6vo`), then MP-03-02 | after #271 merges | `gateway.ts` send queue and `world.ts` interest loop: different functions from lane A, merge one at a time |
| D — docs/design only | MP-07-00 PvP contract proposal; D-03 merchant liquidity proposal | now | none (docs) |

Recommended now: A (MP-02-01) + B (MP-01-01). Add C when #271 is in. D whenever the owner wants to answer decisions.

## Stage 01 — trust boundary and release compatibility

### MP-01-01 Abeerdoom start online
- **Priority** P1 · **Department** server/data · **Model** Sonnet medium · **Status** DONE (`supabase/migrations/20261204160000_characters_abeerdoom_start.sql`)
- **Description** Online creation in Abeerdoom returns 500 because `game.characters.starting_town` allows only five older towns.
- **Existing** `CR.TOWNS` (rules) lists six towns incl. Abeerdoom; spawns exported for all six (`server/data/world.json`).
- **Evidence** probe `abeer.test.ts`; `supabase/migrations/20261128000001_server_foundation_v1.sql:84`. R-07.
- **Dependencies** none.
- **Files** new `supabase/migrations/<ts>_starting_town_abeerdoom.sql`; `tests/server/characters.test.ts`; maybe `src/online.js:70` default town.
- **Acceptance** creating with every id in `CR.TOWNS` gives 201; the character enters at that town's spawn (Abeerdoom near its shrine); a test fails if `CR.TOWNS` gains a town the constraint lacks. Decide with the owner's rule "Abeerdoom is every new character's start" whether the online creator default becomes `abeerdoom`.
- **Tests** `npm run test:server` (characters, realtime), `online_flow.py`.
- **Migration/recovery** additive: drop and re-add the check constraint with the six ids (no data change); rollback re-adds the old one only if no Abeerdoom rows exist.

### MP-01-02 Release manifest and compatibility handshake
- **Priority** P1 · **Department** build/protocol · **Model** Sonnet medium (Opus review of the contract) · **Status** IN REVIEW (PR vNEXT: `shared/release.js`, `tools/release-manifest.js`, `server/data/release.json`; compatibility = protocol + rules hash, build id display-only; git commit comes from the server's `GIT_COMMIT` env, not the file)
- **Description** One manifest: build id, git commit, protocol version, shared-rules hash (the adapter's loaded sources), world/population/economy hashes, schema version range. Exported with `server/data`, sent in `welcome`, compared by the client; a mismatch shows "update the page" and the client sends no gameplay mutation. Fix stale comments and `serverAuthoritative: false` (R-22).
- **Existing** protocol v8 check (`protocol.js`), collision hash check (`online.js owEnter`), `economy.json` world-hash check at boot, `export-world.py --check` in CI.
- **Evidence** R-11; v0.144 QA metadata drift.
- **Files** `tools/export-world.py`, `server/src/realtime/gateway.ts` (welcome), `src/online.js`, `shared/protocol.js` (doc), `.github/scripts/automerge-build.sh` (re-export at renumber: touches `.github/`, hand merge).
- **Acceptance** CI fails if the committed build and `server/data` manifest differ; an old client against a new server is refused before any mutation; build display version is independent from protocol and schema versions.
- **Tests** unit test for manifest hashing; integration test with a forged older manifest; e2e still green.

### MP-01-03 Connection admission limits — DONE
- **Priority** P1 · **Model** Sonnet medium · **Status** DONE (vNEXT): `cfg.admission` (`WS_MAX_PER_ACCOUNT` 3, `WS_MAX_PER_IP` 30, `WS_MAX_CONNECTIONS` 2000, `WS_HELLO_SECONDS` 10). Counted in `Gateway.open` (no interleaving), per-address also refused at the upgrade (429) before the session read. Over the account or address cap: close 4009 `TOO_MANY` (the page stops retrying and says why); server full: 1013 `server full` (the page retries with back-off); no hello in time: 1008. Address = Fastify `request.ip`, so `TRUST_PROXY` decides. Counters `refusedAccount`, `refusedIp`, `refusedFull`, `helloTimeouts`. Tests `tests/server/admission.test.ts`.
- **Description** Cap sockets per account (e.g. 3) and per IP, a `hello` deadline (e.g. 10 s), and a server-wide cap answered with 1013 "server full". Trusted-proxy config for the client IP.
- **Evidence** R-09, `gateway.ts:131-140`. **Files** `gateway.ts`, `config/index.ts`, `tests/server/realtime.test.ts`.
- **Acceptance** the fourth socket of one account is refused; an idle socket without hello is closed; caps are config.

### MP-01-04 ★ Command exception safety — DONE
- **Priority** P1 · **Model** Opus medium, review `shardfall-security` · **Status** DONE (vNEXT): `World.command` snapshots the character (`structuredClone` of `ch`), the remains within reach, `settling` and the drop record, and on an exception restores them and answers `COMMAND_UNDONE`; a write the command already queued snapshots after the restore and writes the state from before. An undo that throws raises `UndoFailed`: the gateway fences the process (no more serving or saving) and `index.ts` exits 1. Tests `tests/server/command-undo.test.ts` (buy, drop, failed undo over PostgreSQL), `tests/server/unit/command-undo.test.ts`. Counters `/api/ready`: world `commandsUndone`, `undoFailed`; gateway `valueUndone`, `undoFailed`. Journal rows (MP-02-04) an undone command recorded are dropped with it (`Ledger.mark`/`rollback`). Open: a death (`die`, not a command) is not covered.
- **Description** Run `item` and `counter` handlers through `World.guard` with an undo that restores the character's containers from a copy taken before the command; on an uncaught exception do not save actors whose command was mid-flight.
- **Evidence** R-10. **Files** `world.ts`, `gateway.ts`, `index.ts`. **Tests** unit test that injects a throw mid-transfer and checks the containers and DB are unchanged.

### MP-01-05 GM accounts mandatory — DONE
- **Priority** P1 · **Model** Sonnet low · **Status** DONE (config refuses `GM_PASSWORD_HASH` without `GM_ACCOUNT_IDS` when `NODE_ENV=production`; test in `tests/server/unit/gm.test.ts`)
- **Description** Refuse to enable GM unless `GM_ACCOUNT_IDS` is set (production and staging); doc update. Full RBAC is Stage 09.
- **Evidence** R-12, `gm/routes.ts:36`. **Files** `config/index.ts`, `gm/routes.ts`, `docs/server/GAME_MASTER.md`, `tests/server/gm.test.ts`.

## Stage 02 — durable persistence and anti-duplication

### MP-02-01 ★ Realm fencing on every durable write — DONE
- **Priority** P0 · **Department** persistence · **Model** Opus medium, review `shardfall-security` · **Status** DONE (regression test `tests/server/fence.test.ts`)
- **Description** Every write of realm-owned state checks, inside its own transaction, that this process still holds the realm's epoch; a process that loses it stops accepting commands at once.
- **Existing** epoch claim and fenced world saves (`store.ts`), `/api/health` 503 when fenced, ordered save queue (`gateway.ts:61-114`).
- **Evidence** R-01, probe `fence.test.ts` (fenced process committed a purchase).
- **Dependencies** none (start after #271 merges to avoid a `world.ts` conflict).
- **Files** `server/src/characters/service.ts` (`saveInventory`, `savePositions` take `{ realmId, epoch }`; `savePositions` becomes one transaction), `server/src/world/store.ts` (a shared `assertOwner(tx, realm, epoch)` = `select … from game.world_state where realm_id = $1 and key = '_owner' and version = $2 for share`), `server/src/world/living.ts` (expose the epoch; a cheap owner check every pulse), `server/src/realtime/gateway.ts` (pass the epoch; on a fence error or `living.stats.fenced`: refuse `hello` and commands with `try_later`, close sockets with 1013, stop the saver), `server/src/app.ts`, new `tests/server/fence.test.ts`, `tests/server/unit/living.test.ts`.
- **Acceptance** (1) the probe scenario: after process B boots, a buy on A is refused and the DB is unchanged; (2) a save queued on A before B's claim and executed after it is rejected; (3) B serves the same character normally; (4) `claim` waits for an in-flight fenced save (`for update` vs `for share`), so no save straddles a takeover; (5) A closes its sockets within one pulse (5 s) of losing the epoch; (6) no change in the single-process path (all existing tests green).
- **Tests** new two-process integration test; unit tests on `MemoryWorldStore`; full `npm run test:server`; 150-bot load (no regression in avg step).
- **Migration/recovery** none (uses the existing `_owner` row). Rollback: revert the PR; nothing persisted changes shape.

### MP-02-02 ★ The ground through a restart (bodies, remains, piles)
- **Priority** P0 · **Model** Opus medium, review `shardfall-security` · **Status** DONE (PR on top of MP-02-01): `game.world_state` row `ground` (no new table, no migration), tests `tests/server/ground.test.ts`, `tests/server/unit/ground.test.ts`
- **Description** LIVING_WORLD.md step 3. Revive the WIP on `claude/project-thread-aes3qx` (`2daccb0`): a `ground` system with stable ids `corpse:N` / `pile:N`; every drop, take and death writes the ground row and the character's items in **one** transaction under the epoch; boot audit; decay is a recorded sink. Bring the WIP up to `main`, finish its tests (the WIP notes 4 unit tests expecting `['core','population']`) and the nobody-online e2e.
- **Evidence** R-02, probe `ground.test.ts`.
- **Acceptance** drop → kill -9 → restart: the pile is there with the same ids and quantities; death away from protected ground → restart: the body and its items are there and owner-lootable; an item id is never in two places in the DB after any of these; decay removes and records.
- **Migration/recovery** additive (world_state row and/or a `game.ground_items` table — decide in the ticket); old saves unaffected.

### MP-02-03 ★ Acknowledge after commit; degraded mode; declared loss windows
- **Priority** P0 · **Model** Opus medium (Opus high only if the per-character ordering proves hard) · **Status** IN PR (stacked on MP-02-02)
- **Description** Value-changing commands (item, counter, and every later trade/loot/craft) reply only after their transaction commits; the client shows a pending state; the character's next value command waits for the previous commit. If a save fails, the character's value commands are refused ("the server is saving, try again") until it succeeds; `/api/ready` reports degraded. Position, wear and combat gains keep a periodic save inside an owner-approved window (D-04) and are documented as such.
- **Evidence** R-03, R-04, R-14, R-17.
- **Acceptance** a forced DB failure during a buy: the client is told it failed and the DB and memory agree after recovery; the R-04 split-stack dupe cannot be produced with fault injection (failed dropper write + kill -9); p95 command ack measured under the 150-bot load.
- **Done (vNEXT)** `gateway.ts` valueCmd/runValue: applied in memory at once (the tick never waits), confirmed with `combat { k: 'saved' }` after commit, per-character queue (8), `unsaved` at once on failure, refusals while degraded, retry 1 s doubling to 15 s, late confirmation; `/api/ready` → `saving`; retry keys (request ids of 16+ characters) remembered per character for 10 minutes (in memory: a retry across a server restart is MP-02-04's journal). Writes snapshot the character and the ground when their turn in the queue comes, not when asked. R-04: `World.settling` keeps a dropped or body item the character's until that character's write commits (nobody else takes it; no world save or other write carries it). Tests `tests/server/ack-commit.test.ts`, `tests/server/unit/ground.test.ts`. Not measured here: p95 ack under the 150-bot load (counters `ackMsTotal`/`ackMsMax`/`valueSaved` are in `/api/ready` for MP-03-02 to read).
- **Declared loss windows after this task** (owner decision D-04 still open for the numbers): a crash before a write commits loses that unconfirmed change (the player never got `saved`); position, stamina, wear and combat gains are saved every 30 s; an item picked up from the ground while the database fails, followed by a crash before the retry, can be lost (it is never duplicated). Two-party changes (trade, others' loot, PvP death) still need MP-02-04 before they ship.

### MP-02-04 ★ Transaction journal and command identity
- **Priority** P0 (before trade or PvP) · **Model** Opus medium · **Status** DONE in its PR (vNEXT): [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)
- **Description** Append-only `game.econ_journal` (tx id, realm, actor, op, item ids, qty and gold deltas by owner, reason, correlation/request id, time) written in the same transaction as the change; command dedup by (session, request id) so a retry after reconnect returns the stored result; faucet/sink totals by category.
- **Evidence** R-06. **Migration** additive table + indexes; retention policy noted for privacy.
- **Done (vNEXT)** `game.econ_journal` (append-only by trigger) and the view `game.econ_totals`; `server/src/world/ledger.ts`. A character's rows go into its item transaction (taken at the snapshot, given back on failure); the ground's rows (loot, decay) go with the ground row (world save or a character's write with the ground). Sources: opening, starter, loot, shop_sell (unlimited online, D-03), reconcile; sinks: shop_buy, training, decay, purge. Boot opens each realm's journal once and reconciles the restored ground. Dedup by (character, retry key): keys read back from the journal at hello, so a retry after a restart is answered. Audit `GET /api/gm/economy` (supply by the journal vs. gold that exists, per holder). Tests `tests/server/ledger.test.ts`, `tests/server/unit/ledger.test.ts` (random-mix conservation), `tests/server/gm.test.ts`. Not done here: item-level conservation (every item id in one place) is MP-02-06; arrows used and items broken by wear are not journaled.

### MP-02-05 Item integrity on load and quarantine
- **Priority** P1 · **Model** Sonnet medium · **Status** DONE in its PR (vNEXT): [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md)
- **Description** Run `checkStoredItem` on every loaded row; a bad row is moved to a quarantine table and reported, not played or silently "fixed"; `stamp` logs and counts a duplicate id instead of reissuing quietly.
- **Evidence** R-13. **Acceptance** a seeded qty-3 dagger row is quarantined on load and never re-saved; a duplicate id raises a metric.
- **Done (vNEXT)** `game.item_quarantine` (additive migration `20261204200000_item_quarantine.sql`); a character loaded into play (gateway `hello`, not already in the world) has every row checked by `checkStoredItem` (now also `wrong slot`, and inherited names like `constructor` are unknown); a failing row is moved out of `game.items` with its reason in one statement, never sent or saved again; gold moved out is a `quarantine` sink in the economy journal. `stamp` counts and logs a duplicate id (`integrity.dupIds` in `/api/metrics`). GM report `GET /api/gm/quarantine`. Tests `tests/server/integrity.test.ts`, unit `adapter.test.ts`, `items.test.ts`.

### MP-02-06 Conservation harness and fault injection
- **Priority** P1 · **Model** Opus medium · **Status** IN REVIEW (PR vNEXT)
- **Description** Seeded random workloads of drop/take/buy/sell/deposit across many bots with kill -9 and DB disconnects at random points; an invariant checker: every item id in exactly one place; total gold = start + recorded faucets − recorded sinks.
- **Done (vNEXT)** `tests/server/conservation/` (harness + invariant checker), `npm run test:conservation`, a short seeded run in CI (`tests/server/conservation.test.ts`). The server runs as a child process and is really killed with SIGKILL; PostgreSQL terminates its connections; a trigger fails item writes for seconds at a time. Invariants: place, gold, acked, once, goods, alive ([CONSERVATION.md](CONSERVATION.md)). Found and fixed: (1) a take in transit was lost if another write carried the ground before the taker's write and the server crashed (`World.taken`, `packGround`); (2) a connection dropped while checked out of the pool was an uncaught exception that stopped the server (`db/pool.ts`). Not covered: trades, crafting, combat deaths, several processes per realm.

## Stage 03 — networking and performance

### MP-03-01 Crowds: byte-sized send queue, paced first view, tick cost
- **Priority** P1 · **Model** Opus medium · **Status** DONE in its PR (branch `claude/project-thread-hy1ndb`): 200 in one spot, none disconnected, avg 11.6 ms, 0 of ~400 ticks over 50 ms (bots in-process; p99 needs MP-03-02's histogram)
- **Description** Resume the WIP (40 enters per tick nearest first; send cap in bytes), then profile the 200-in-one-spot case to an average tick under 15 ms (per-viewer cell scans and `JSON.stringify` per message are the first suspects; measure first).
- **Evidence** R-08. **Acceptance** 200 bots in one spot: none disconnected, avg < 15 ms, p99 < 40 ms on documented hardware, overruns < 0.1 %.

### MP-03-02 Instrumentation
- **Priority** P1 · **Model** Sonnet medium · **Status** PR open (`claude/project-thread-x9tpxq`): all but the child-process load generator, see `docs/server/METRICS.md`
- **Description** `perf_hooks.monitorEventLoopDelay`, tick-duration histogram (p50/p95/p99/max), per-system ms, save-queue depth and oldest age, DB query latency, bytes and messages per client, reject reasons by code; run the load generator in a child process so server numbers are clean.
- **Evidence** R-16, R-23. **Files** `world.ts` (stats only), `app.ts`, `gateway.ts`, `tests/server/load/bots.ts`.

### MP-03-03 Private information in payloads
- **Priority** P2 (P0 before PvP) · **Model** Sonnet medium · **Status** DONE in its PR (vNEXT)
- **Description** Send remains contents only to someone who opens them within reach; review every `actor.enter` field. R-19.
- **Done (vNEXT)** `actor.enter` kind `remains` carries `full` (anything inside: the glint the game draws), never the items.
  New item op `open { from }` (no protocol version change; the release rules hash keeps old pages out): within
  `ITEMS.openReach` (3 tiles), not a ghost, with the same right as taking (own body, loot, piles), the server answers
  `remains { nid, full, items, open: true }` and adds the character to the remains' `watch`; watchers (and anyone who takes
  from it) get `remains { nid, full, items }` on each change until they leave reach, die, leave the realm or disconnect; everyone
  else in view gets only `remains { nid, full }` when it flips. Opening changes nothing: answered at once by the gateway, outside
  the confirmed value queue, never journaled. `watch` is not saved. The client opens the loot window when the answer arrives.
  Field review of `actor.enter`: player (`characterId`, name, body, appearance, title, town, equip, position, speed, ghost) is
  what everyone sees in the game and in `presence`; `characterId` is an id, not a credential (every use is checked against the
  session's account). Creature `hp`/`max` are the health bars. Keeper fields are public posts. Remains `owner`/`ownerName`
  stay (whose body it is is shown in the game). Nothing private remains. Tests `tests/server/unit/items.test.ts` (MP-03-03),
  `tests/server/items.test.ts`.

### MP-03-04 Mobile and bad-network tests
- **Priority** P1 · **Model** Sonnet medium · **Status** DONE (`tests/e2e/network_flow.py`; it found a phone left stuck "Connected" after a network switch, fixed in `src/online.js`)
- **Description** WebKit iPhone profile, latency 100/200/400 ms, offline/online toggles, page hidden/visible, network switch; assert no duplicate effects, correct resume. Uses the browser flow suite.

## Stage 04 — living world online (align with `docs/server/LIVING_WORLD.md` steps)

| ID | Task | Depends | Model | Status |
| --- | --- | --- | --- | --- |
| MP-04-01 | Living market online (step 2): stock, purses, restock, `SIM.mkt*` | D-03, MP-02-04 | Opus medium | BLOCKED |
| MP-04-02 | Townsfolk with homes and schedules (step 4): export the nav graph, abstract by the hour, live near players | MP-02-01 | Opus medium | BLOCKED |
| MP-04-03 | Guards and law (needs PvP contract for players) | MP-04-02, MP-07-00 | Opus medium | BLOCKED |
| MP-04-04 | Camps, patrols, ambushes, adventurers, expeditions (step 6) | MP-02-01 | Opus medium | BLOCKED |
| MP-04-05 | Resource nodes (ore veins incl. `SF.DUNGEON_ORE`, trees, fish) with depletion | MP-02-02 | Opus medium | **DONE (vNEXT)** with MP-05-04: [GATHERING.md](GATHERING.md); nodes exported from the build, realm-shared stock, refill, living system `resources` |
Each must pass the nobody-online test, a live/abstract transition test with two observers, restart and downtime cap, and a
conservation check.

## Stage 05 — gameplay parity (vertical slices; each needs MP-02-03 first)

| ID | Slice | Model | Notes |
| --- | --- | --- | --- |
| MP-05-01 | Travel: stairs and `LEVELS` pockets, storeys (`STOREY_SEA`), doors (collision currently treats all doors as open) | Opus medium | **Stairs DONE (vNEXT)**: the game's 60 stair links are in the exported world and its hash; taken inside `shared/movement.js step` (server, prediction and replay alike), 1.5 s / 0.8 s rest (`MV.STAIR_CD`, sent as `you.sc`), a dungeon stair disarms. Tests `tests/server/unit/travel.test.ts`, `online_flow.py`. **Doors DONE (vNEXT, MP-05-01b)**: 156 doorways in the exported world and hash; shut state per realm (`COL.view`), `door { i, open }` / `door { i, open, by }` to the whole realm, shut doors block characters, prediction and creatures; not saved across restarts. Tests `tests/server/unit/doors.test.ts`. Dungeon creatures are still left out of the online population (MP-05-09) |
| MP-05-02 | Weapon procs (49 weapons, one automatic proc each) | Sonnet medium | **DONE (vNEXT)**: every weapon's proc rolled and applied by the server on creatures (bleeds, Double Strike, Cleave, holds, slows, Stagger, Armour Dent, the pre procs), creatures' weapon procs on characters (`SF.MON_WPN` shared), Riposte with weapon parries. `docs/server/WEAPON_PROCS.md`, tests `tests/server/unit/procs.test.ts`. **Innate numbers DONE (vNEXT, MP-05-02b)**: +attack/+defence, point blank, moving cut, the uniform range with reliable and metal points, damage types and the light/wounded/opening/beast bonuses, armour penetration, the V1.1 swing timer, stamina per swing, katana miss recovery, short-bow aim, wide arc; tests `tests/server/unit/innate.test.ts`. **Blade venom DONE (vNEXT, MP-05-02c)**: see its row below |
| MP-05-03 | Use and consumables: bandages, potions, food | Sonnet medium | **DONE (vNEXT)**: item op `use` (docs/server/USE.md): bandages on yourself and on other characters (heal, cure, resurrect a ghost; slips; Healing and Anatomy gains), the four potions with their cooldowns, food (fed regeneration, poisoned food), poison ticks. Tests `tests/server/unit/use.test.ts`. **MP-05-03b DONE (vNEXT)**: creature venom (species export `poison`), the cinder flask thrown at a point (`item { op: 'use', item, x, y }`), the hotbar kept by the server (`hotbar { slots }`); tests `tests/server/unit/use-b.test.ts`. **Open**: weapon venom (MP-05-02c), pets as patients (Veterinary, with MP-05-07) |
| MP-05-04 | Gathering: mining, lumberjacking, fishing with node contention, tool wear, capacity | Opus medium | **DONE (vNEXT)**: [GATHERING.md](GATHERING.md), `gather` command, foraging too, survey; dungeon ore (SF.DUNGEON_ORE) works online with the levels opened by MP-05-09. Not online: quest hooks. **Carving DONE (vNEXT, MP-05-04b)**: `item { op: 'carve', from }` on a creature's remains, any blade, once per remains (kept through a restart); [CAMPING.md](CAMPING.md), tests `tests/server/unit/camping.test.ts` |
| MP-05-05 | Crafting: every registry recipe, quality, maker mark, failure consumption, repairs | Opus medium | **DONE (vNEXT)**: stations exported with the resource layer (`server/data/resources.json` `stations`); `craft { op: 'make' \| 'repair' \| 'stop' }`, each attempt one command, saved and journaled (`craft.<skill>`). Docs `docs/server/CRAFTING.md`, tests `tests/server/unit/craft.test.ts`. Open: quest hooks. **Campfires DONE (vNEXT, MP-05-05b)**: `gather { op: 'camp' }` cuts kindling, lights a fire (the realm's fire-pit tile, a cooking fire for anyone while it burns), secure camp and bedroll; [CAMPING.md](CAMPING.md) |
| MP-05-06 | Magery: 64 spells by target type, mana and regeneration, reagents, 30 s precast hold, LOS, resist, fields, summons, travel | Opus medium (+ Sonnet per group) | **First group DONE (vNEXT)**: `cast` prep/hold/release, mana spent and regenerated by the server, reagents journaled, interruptions, the direct and delayed hits, Mindburst, the mends; creatures' magic bolts resisted with Resisting Spells. `docs/server/MAGIC.md`, tests `tests/server/unit/magic.test.ts` |
| MP-05-06b | Magery groups still offline: fields, summons, provisions, concealment, Restore Life; learning scrolls; active meditation | Opus medium / Sonnet per group | one group per PR; hostile spells on characters wait for MP-07-00. **Poison and cures DONE (vNEXT)**: Cure Venom, Circle of Cure, Inflict Poison on creatures (ticks on the population's clock) and on yourself; `docs/server/MAGIC.md`, tests in `tests/server/unit/magic.test.ts`. **Boons and hexes DONE (vNEXT)**: the stat boons and hexes, Mass Malison, Ward and Circle of Protection; natural stats in `ch.base` while any is active, saves write those; tests `tests/server/unit/boons.test.ts`. **Wards DONE (vNEXT)**: Rebounding Armor soaks creatures' melee blows and returns a fifth, Mirror Ward holds its charge (reflection waits for MP-07-00); tests `tests/server/unit/wards.test.ts`. **Travel DONE (vNEXT)**: Blink Step (a point in range and sight, open ground nobody stands on), Mark Rune (the rune holds the place, saved with it; never in a dungeon level, exported as `resources.json` `pockets`) and Rune Recall (travelCheck); `docs/server/MAGIC.md` "Travel", tests `tests/server/unit/travel-spells.test.ts`. **Rune Gate DONE (v0.193)**: a realm-shared pair of mouths for 30 s (`combat { k: 'gate' }`, welcome `gates`), `gate { id }` steps anyone living through to beside the far mouth; Dispel Field on a mouth comes with the fields. **Containers DONE (vNEXT)**: Rune Trap, Unravel Trap, Open Seal and Far Hand on the world's chests (a rune trap harms only its setter until MP-07-00), Arcane Lock refused (no world chest is owned); `docs/server/MAGIC.md` "Containers", tests `tests/server/unit/chest-spells.test.ts`. **Fields DONE (vNEXT)**: Wall of Stone, Wall of Flame, Wall of Venom, Wall of Paralysis, Wall of Aether and Dispel Field; walls are the realm's (`combat { k: 'field' }`, welcome `fields`), solid ones block walking in the realm's walkable view (`COL.setFields`: characters, prediction, creatures) and stone blocks sight; fire, venom and binds touch creatures and the caster only until MP-07-00; Dispel Field unravels one segment or closes a gate mouth; `docs/server/MAGIC.md` "Fields", tests `tests/server/unit/fields.test.ts`. **Summons DONE (vNEXT)**: Spirit Blades, Aether Vortex, Call Creature, the four elementals and the Abyssal Daemon (live pets with the spell's numbers, control slots shared with pets, not saved, fade after 90 s or 4 × Magery s), Banish Summon and Mass Banishment; wild summons pick creatures and their caster only and the banishings reach only your own summons until MP-07-00; `docs/server/MAGIC.md` "Summons", tests `tests/server/unit/summons-spells.test.ts`. **Provisions, Night Sight, Restore Life DONE (vNEXT)**: Conjure Rations (a ration into the pack within capacity, journaled `spell.provision`; a full pack keeps it held), Night Sight on yourself or another character (the timer in the status, not saved, death ends it), Restore Life on another character's ghost within 2 m and in sight; `docs/server/MAGIC.md` "Provisions, Night Sight, Restore Life", tests `tests/server/unit/provisions.test.ts`. **Mana spells and Paralyzing Bind DONE (vNEXT)**: Drain Mana and Mana Siphon (one resist roll, on yourself or a creature; no creature has mana today) and Paralyzing Bind (a creature or yourself, `rootUntil`, bosses and the freshly freed immune for 6 s); `docs/server/MAGIC.md` "Mana spells and Paralyzing Bind", tests `tests/server/unit/mana-bind.test.ts`. **Meditation and learning scrolls DONE (vNEXT)**: `cast { op: 'meditate' }` (game.js meditate's refusals, 5 s between tries, the check in `SK.medWindow`, armour that blocks; the settled trance regenerates at the active rate and ends on a step, a blow, a prepared spell, hiding, Escape, death or full mana; not saved) and `item { op: 'learn', item }` (a scroll into the first book, journaled `item.learn`); `docs/server/MAGIC.md` "Meditation and learning scrolls", tests `tests/server/unit/meditation.test.ts`. **Veiled Identity and Borrowed Form DONE (vNEXT)**: a borrowed name (everyone in view, speech and help lines; ownership, bodies and credit stay the character's) and a borrowed shape (`cast { op: 'release', nid, form }`, `look { t, name, form }`, drawn for others too), not saved, death ends them; `docs/server/MAGIC.md` "Veiled Identity and Borrowed Form", tests `tests/server/unit/guise.test.ts`. Still offline: concealment (Veil of Invisibility) and Unveil (Hiding is online since MP-05-08a). |
| MP-05-02c | Blade venom (Poisoning): a poison potion on the weapon in hand or on food, charges spent by wounding blows | Opus medium | **DONE (vNEXT)**: item op `poison` (2 s of work, the skill window, the vial back, journaled `poisoning`), charges per tier (+2 dagger and butcher knife) saved with the weapon, a wound poisons the creature on the population's clock; `docs/server/WEAPON_PROCS.md` "Blade venom", tests `tests/server/unit/venom.test.ts`. On characters: MP-07-00 |
| MP-05-07 | Taming and pets | Opus medium | **DONE (vNEXT)**: [PETS.md](PETS.md): `pet { op: 'tame' \| 'stop' \| 'follow' \| 'stay' \| 'attack' \| 'release' }`; taming by the game's rules (minimums, window, 4 s still, bite, limit 5), pets follow / stay / attack creatures with their species' blows, creatures fight back, a pet can die; pets saved with the character (`game.characters.pets`, additive migration), back beside the owner. Tests `tests/server/unit/pets.test.ts`, `tests/server/pets.test.ts`. **MP-05-07b DONE (vNEXT)**: `pet { op: 'feed' \| 'vet' \| 'lore' \| 'herd' }`: loyalty falls a step per 10 minutes in the world (`fedAgo` on the pet rows), hungry at 3, wild at 0; feeding by `SK.DIET` (journaled `pet.feed`); Veterinary bandages (heal or cure, journaled `pet.vet`); Animal Lore on any creature; Herding wild animals with a crook (`Creature.lured`). PETS.md "Care", tests `tests/server/unit/pet-care.test.ts`. **MP-05-07c DONE (vNEXT)**: the friendly spells on pets (mends, Cure Venom, boons, Ward of Protection, Circle of Protection takes pets in; a pet as an area's anchor; hostile spells refused), the ward and wild creatures' boons and hexes in creature-against-pet blows; PETS.md "Spells on pets", tests `tests/server/unit/pet-spells.test.ts` |
| MP-05-08 | Thief and bard skills | Opus medium | need law (MP-04-03) |
| MP-05-08a | Hiding and Stealth (no law needed: they touch nobody) | Opus medium | **DONE (vNEXT)**: [STEALTH.md](STEALTH.md): `hide { op: 'hide' \| 'stealth' \| 'stop' }`; Hiding (0.7 s still, a check in 0-100, 10 s apart, not with a creature on you within 2 m), Stealth's quiet steps (80 real Hiding, armour 18 at most), walking, sprinting, swings, released spells, Poisoning, Herding, Cartography and death reveal; a hidden character is shown to nobody else (`actor.leave`) and hunted by no creature; Detecting Hidden reveals hidden characters it beats; `state.you.hid` / `qs`. Not saved. Tests `tests/server/unit/stealth.test.ts`. Still need law: Snooping, Stealing, the bard skills (MP-05-08); invisibility and the disguise spells (MP-05-06b) |
| MP-05-09 | Dungeons and bosses (six), Reduced gore option online | Opus medium | **DONE (vNEXT)**: every dungeon spawner and boss in the exported population; boss slam (`aoe`), bolt (`ranged2`, dodgeable), boss ward share and re-forming, rare drops with magic; Options (Reduced gore) on the online bar. Tests `tests/server/unit/dungeons.test.ts`. **MP-05-09b chests, traps, mimics and levers DONE (vNEXT)**: [DUNGEON_DEVICES.md](DUNGEON_DEVICES.md), tests `tests/server/unit/chests.test.ts`. **MP-05-09c Detecting Hidden and Remove Trap on chests DONE (vNEXT)**: search finds chest traps and mimics for the searcher, Remove Trap disarms a found trap (springs 3 in 10 on a failure), a found mimic warns once; tests `tests/server/unit/chest-traps.test.ts`. **MP-05-09d hoards, tombs, shrines, cages and offering bowls DONE (vNEXT)**: `fixture { i }`, rewards journaled as loot, greed and shame per character, called creatures from `fx:` spawners; DUNGEON_DEVICES.md "Fixtures", tests `tests/server/unit/fixtures.test.ts`. **MP-05-09e summons DONE (vNEXT)**: the Gilded Wyrm's brood, the Lich's risen knights, the Archdaemon's flood and bound daemons, the Tithe-priests' bound daemons (`sm:<type>` spawners, max 0); DUNGEON_DEVICES.md "Summons", tests `tests/server/unit/summons.test.ts`. **MP-05-09f treasure maps DONE (vNEXT)**: maps from strong creatures, bosses, third-tier chests and dug treasure; `item { op: 'decode' }` (Cartography) and `item { op: 'dig' }` (a pickaxe, 3 s); the dug chest is guarded, picked and trapped like any chest, pays treasureLoot, kept through a restart by the `treasure` world system; DUNGEON_DEVICES.md "Treasure maps", tests `tests/server/unit/treasure.test.ts`. **MP-05-09g blood channels DONE (vNEXT)**: Wyrmhold's channels exported as `resources.json` `wades`, the slow (`SF.TRAP.slow`) inside `shared/movement.js step` so prediction agrees, sent in the welcome; DUNGEON_DEVICES.md "Blood channels", tests `tests/server/unit/wades.test.ts`. Spell resistance for creatures' magic bolts was already done with MP-05-06; dungeon ore came with MP-05-04 |
| MP-05-10 | Optional quests (Abeerdoom tutorials, Hale) with unique reward claims | Sonnet medium | **DONE (vNEXT)**: [QUESTS.md](QUESTS.md): FI1, BW1, CG1, ED1 online; `counter { op: 'quest', at, quest, act: 'accept' \| 'claim' \| 'more' }` at the giver; quest state in `game.characters.quests` (new migration), written with the items so a reward is paid once (no owed rewards online: a claim that does not fit is refused); progress from the server's own mining, smelting, forging and practice kills; Hale's practice drills raised per character on town ground, never saved; purse journaled as `quest`. Tests `tests/server/unit/quests.test.ts`, `tests/server/quests.test.ts`. MP-05-10b (vNEXT): the Quay's guild quests M1 and S1 online (Dena and Mara keep `quest` posts; Dena's pick and Mara's tongs lent as offline). Open: the beacon quest (MP-05-10c) |

## Stages 06-11 (outline; detailed when their dependencies land)

| ID | Task | Depends | Priority |
| --- | --- | --- | --- |
| MP-06-01 | Merchant liquidity and `SF.GEAR_SELL` online (R-05, R-20) | D-03, MP-02-04 | P0 before alpha economy |
| MP-06-02 | Secure two-party trade (offer revisions, accept invalidation, escrow, atomic commit, cancel on death/disconnect) | MP-02-04 | P1 |
| MP-06-03 | 30-game-day accelerated economy simulation online (seeded) | MP-06-01, MP-03-02 | P1 |
| MP-07-00 | PvP and full-loot design contract for the owner (notoriety, guards, logout, loot, decay) | D-05, D-06 | P1 (docs) |
| MP-07-01 | Durable atomic death and looting by others | MP-02-02, MP-02-04, MP-07-00 | P0 before PvP |
| MP-08-* | Parties, guilds, ignore/report, housing, vendors | Stage 02 | P2-P3 |
| MP-09-01 | Staging environment on the owner's chosen host (no purchase by Claude) | D-01 | P1 |
| MP-09-02 | GM RBAC, typed audited admin commands, compensating transactions | MP-02-04 | P1 |
| MP-09-03 | Backups, restore drill, runbooks (DB down, dupe, leaked secret, split brain) | MP-09-01 | P1 |
| MP-10-01 | Bot population with roles, ramp to 25/100/250, soaks (2 h, 24 h) | MP-03-02 | P1 |
| MP-11-01 | Internal test (2-25 players) gate: MP-01-01..05, MP-02-01..03, MP-03-01..02, MP-09-01 | — | gate |
