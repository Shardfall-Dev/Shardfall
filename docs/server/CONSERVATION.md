# Conservation harness and fault injection (MP-02-06)

Backlog task MP-02-06 ([MP_BACKLOG.md](MP_BACKLOG.md)). Code: `tests/server/conservation/harness.ts` (the workload and the
faults), `tests/server/conservation/invariants.ts` (the checker). CI runs a short seeded run in
`tests/server/conservation.test.ts`; longer runs are by hand:

```
npm run test:conservation -- --seed 7 --bots 24 --seconds 120 --kills 4 --disconnects 4 --fail-windows 3 [--keep]
```

It needs the same services as `npm run test:server` (`server/dev/docker-compose.yml`).

## What it does

- Starts the **real server as a child process** on a fresh database, makes one account and character per bot (a session row
  made directly, the character through the real API) and puts half of them at Gus's counter (a shop) and half at Odile's (a
  bank).
- **Bots** play over WebSockets as the browser does: buy and sell bandages and cloth, drop gold or goods, take from the piles
  around them (one stack, part of a stack, or everything), deposit gold or goods, withdraw. Every command carries a retry key.
  A bot waits for each answer (`saved`, `unsaved` then a late `saved`, or `refused`). When its connection goes, it reconnects
  and sends the command it was waiting on **again with the same key**.
- **Faults** at moments the seed picks:
  - `kill -9` of the server process while the bots go on sending (commands in flight, writes half-way), then a new process on
    the same database;
  - **database disconnects**: PostgreSQL terminates every connection of the server;
  - **write-failure windows**: a trigger makes every item write fail for 0.8–3.5 s (answers `unsaved`, retries, late `saved`).
- The seed fixes every bot's choices and the fault schedule. The interleaving still depends on timing, so a failure prints
  the seed, the fault log and the violations; `--keep` keeps the database for a look.

## Contracts in the workload (#492 campaign A)

The bank bots also work the notice board's contracts (`--no-contracts` plays the older workload): they post deliveries for the goods
they trade, deliver to each other's, take their own down and collect what the bank keeps for them, so the kills, database
disconnects and write-failure windows land on escrow and parcels too. The checker counts the goods waiting in the realm's `contracts`
row as a place of their own (an id there and with a character at once is a `place` violation), and the `gold` check already counts
the row as the holder `contracts`. The run ends with a count of the `contract.*` journal rows. A seeded run (seed 23, 24 bots, 90 s,
3 kills, 2 disconnects, 3 write-fail windows) kept every invariant with 79 posts, 17 deliveries, 61 cancels and 10 collections.

## Outlaws (`--outlaws`)

`--outlaws` starts the server through `tests/server/conservation/outlaw-server.ts`: NPC custody on, and all through the run bodies
with marked daggers appear beside the bots, outlaws rob them, bots take from the same bodies, outlaws die and walk back for their
things. Write-failure windows also refuse the custody receipts. What NPCs hold is a place of its own, and an item that ever went
through an NPC's hands must still exist somewhere unless it decayed. See [NPC_CUSTODY.md](NPC_CUSTODY.md).

## The invariants

Checked from the database when no server writes: at the start, right after each `kill -9` (before the restart), after each
restart, after any exit the harness did not ask for, and after the final clean stop.

| Check | Holds when |
| --- | --- |
| `place` | every item id is in exactly one place: one `game.items` row, or one stack in the saved ground row, never both, never twice on the ground, never with a quantity of 0 or less. After the clean stop also: every bot's backpack as the server last sent it equals the database |
| `gold` | the money supply by the journal (start + recorded sources − recorded sinks) equals the gold that exists, in total and per holder (`auditSupply`, [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)) |
| `acked` | every command the server confirmed as `saved` has its journal row: a confirmation never outlives a crash (MP-02-03) |
| `once` | no retry key is on two journal rows: a command sent again after a crash or a reconnect is applied once |
| `goods` | for each tracked kind (bandage, cloth), what is on characters and in piles and bodies equals the start + purchases + what an NPC adventurer's body brought (its `loot` row, written with the ground row that first holds it) − sales − decay by the journal: no item is made or lost by a move (QA #434: before this, a dead NPC adventurer carrying bandages showed as a false `goods` violation) |
| `alive` | the server never exits by itself (a disconnect or a failing write must not take the process down) |

Creature corpses are left out of `goods`: world-owned remains not yet saved are lost at a crash by design (MP-02-02), and the
boot `reconcile` row covers their gold.

## What it found (fixed in the same change)

1. **Take in transit.** An item taken off the ground is still on the ground in the database until the taker's write commits.
   Another character's write with the ground, or a world save, snapshotted the ground without it; a crash before the taker's
   write then lost it (neither with the taker nor on the ground). Found as a `gold` and `goods` violation after a `kill -9`.
   Now the world keeps such takes (`World.taken`, the mirror of `settling` for drops) and every snapshot but the taker's own
   writes the item back where it lay (`packGround`), the part taken added to what is left of its stack, or the whole
   remains if it is gone from memory, until the taker's write commits (`settledUpTo`). Command undo (MP-01-04) restores it
   too. Tests: the "take in transit" cases in `tests/server/conservation.test.ts`.
2. **A database disconnect stopped the server.** The pool listens for errors only on idle clients; a client checked out
   between two queries of a transaction whose connection dropped raised an `error` nobody listened to, and the uncaught
   exception made the process save and exit. Now every client has a listener (`server/src/db/pool.ts`): the transaction
   fails and the write is retried like any failed write. Found as an `alive` violation. Test: "a connection dropped in the
   middle of a transaction" in `tests/server/conservation.test.ts`.

### Independent review of the fix (2026-12-04)

- Fixed: two takers of one stack. While one character's part of a stack is not written, nobody else can take the rest of
  it (it answers "only just put down", as for a drop in transit), so one item id is never saved with two takers.
- Fixed: a character that takes back from its own drop or body before that drop or death is written: the put-back is
  skipped (the database still has the item with that character).
- Fixed (follow-up, vNEXT): a write whose COMMIT succeeded but whose answer was lost (the connection dropped during COMMIT)
  was treated as failed, so its transit entries stayed: for a take, other writers put the item back on the ground while the
  taker's rows already held it; for a drop, other writers left it off the ground while the dropper's rows no longer held it.
  A crash or takeover before the retry kept the duplicate or the loss. See "Lost COMMIT answers" below.
- Open (low): a take whose taker's write can never commit (the character row deleted while in the world) keeps its entry
  until the restart: the item stays on every saved ground row and comes back on the ground. No duplicate.

## Lost COMMIT answers

The item, trade, position and world writes (`Characters.saveInventory`, `saveTrade`, `savePositions`, `PgWorldStore.save`)
go through `writeTx` (`server/src/db/pool.ts`) instead of the plain `tx`:

- the transaction's id is taken with BEGIN (`BEGIN; SELECT pg_current_xact_id()`, one round trip, no extra query);
- when COMMIT fails for any reason, its fate is asked on another connection with `pg_xact_status`, the function PostgreSQL
  provides for exactly this case, up to 4 times (250 ms, 500 ms, 750 ms apart while the database is unreachable or the
  commit is still in progress);
- `committed`: the write is returned as done, so the gateway confirms it (`saved`), clears its transit entries and does not
  retry it; `aborted`: the original error, as before; unknown (the database could not be asked in time, or the id is too
  old): an `AmbiguousCommit` error and the caller retries as before. A retry rewrites a whole snapshot, so committing the same
  state twice changes nothing, and its journal rows are idempotent by `tx_id`. What is left is only the case where the
  database stays unreachable for the whole check, and then the next write cannot commit either until it is back;
- the broken connection is discarded, never handed out again (`release(err)`);
- `/api/metrics` `db.commits`: `lost` (COMMITs that failed), `recovered` (committed after all), `aborted`, `unknown`.

Tests: `tests/server/lost-commit.test.ts` against a real PostgreSQL: a COMMIT answer lost after it committed (returned as
done, the pool goes on working), a connection cut before COMMIT (aborted, fails), a deferred constraint refusing the COMMIT
(aborted, the SQL error stands), the database unreachable for the check (ambiguous), and through the gateway a drop and a
take whose COMMIT answers are lost: both confirmed, nothing left in transit, no write counted as failed, and after a world
save and a crash the 40 gold is with the taker only, never also on the ground. The last test fails on the code before this
change.

## Runs

| Date | Seeds | Bots | Length | Faults per run | Confirmed commands per run | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-04 | 21, 22, 23 | 32 | 120 s | 5 kill -9, 5 disconnects, 4 failure windows | about 14 000 | no violation |
| 2026-12-04 | 11, 12, 13 | 24 | 40 s | 12 disconnects | about 4 700 | no violation |
| 2026-12-04 (after the review fixes) | 31 | 32 | 120 s | 5 kill -9, 5 disconnects, 4 failure windows | about 13 400 | no violation |

## Not covered yet

- Trades between players, crafting, deaths in combat, creature loot taken by players: the bots stay in town.
- Several server processes on one realm (fencing has its own tests, `tests/server/fence.test.ts`).
- Arrows used and items broken by wear are not journaled (ECONOMY_LEDGER.md), so wear and archery stay out of `goods`.
