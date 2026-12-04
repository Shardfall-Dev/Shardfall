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

## The invariants

Checked from the database when no server writes: at the start, right after each `kill -9` (before the restart), after each
restart, after any exit the harness did not ask for, and after the final clean stop.

| Check | Holds when |
| --- | --- |
| `place` | every item id is in exactly one place: one `game.items` row, or one stack in the saved ground row, never both, never twice on the ground, never with a quantity of 0 or less. After the clean stop also: every bot's backpack as the server last sent it equals the database |
| `gold` | the money supply by the journal (start + recorded sources − recorded sinks) equals the gold that exists, in total and per holder (`auditSupply`, [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)) |
| `acked` | every command the server confirmed as `saved` has its journal row: a confirmation never outlives a crash (MP-02-03) |
| `once` | no retry key is on two journal rows: a command sent again after a crash or a reconnect is applied once |
| `goods` | for each tracked kind (bandage, cloth), what is on characters and in piles and bodies equals the start + purchases − sales − decay by the journal: no item is made or lost by a move |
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
- Open (follow-up): a write whose COMMIT succeeded but whose answer was lost (the connection dropped during COMMIT) is
  treated as failed, so its transit entries stay. For a take, other writers then put the item back on the ground while the
  taker's rows already hold it; for a drop (since MP-02-03) other writers leave it off the ground while the dropper's rows no
  longer hold it. Either survives only a crash or takeover before the retry. Fix: when a write fails without an SQL error
  code, look up one of its journal `tx_id`s and treat a hit as committed.
- Open (low): a take whose taker's write can never commit (the character row deleted while in the world) keeps its entry
  until the restart: the item stays on every saved ground row and comes back on the ground. No duplicate.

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
