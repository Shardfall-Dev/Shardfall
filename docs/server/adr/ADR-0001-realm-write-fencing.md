# ADR-0001: Fence every realm write with the realm epoch

**Status:** accepted and implemented (MP-02-01, 2026-12-04; proposed in Stage 00) · **Task:** MP-02-01 · **Risk:** R-01

## Context
`docs/server/LIVING_WORLD.md` rule 10 says one server process owns a realm. Today a booting process claims the next epoch
in `game.world_state` (`_owner` row, `store.ts claim`), and world saves check it. Character and item writes
(`Characters.saveInventory`, `savePositions`) do not, and a fenced process keeps serving its sockets. The Stage 00 probe
showed a fenced process committing a purchase after a newer process took the realm.

## Decision
1. Keep the existing epoch on the `_owner` row; do not add a lease service, Redis or advisory-lock daemon.
2. Every transaction that writes realm-owned state (characters, items, ground, journal, world rows) starts with
   `select 1 from game.world_state where realm_id = $1 and key = '_owner' and version = $2 for share` and aborts with a
   `FencedError` if no row matches. `claim` keeps `for update`, so a takeover waits for in-flight writes and no write
   straddles it.
3. A process that sees `FencedError`, or whose periodic owner check (once per world pulse, 5 s) finds a newer epoch,
   stops: refuses `hello` and commands with `try_later`, closes sockets with 1013, stops its savers, and stays 503 until
   the operator stops it. It never tries to win the realm back.
4. Graceful handover (deploys) stays "stop the old process (it saves), then start the new one"; overlapping processes are
   now safe but not a feature.

## Consequences
- One extra indexed primary-key read per save transaction (negligible next to the item rewrite).
- Characters belong to a realm, so the realm epoch also fences character writes; account-level writes (sessions, roster)
  are not realm state and are unchanged.
- Later stages (ground, ack-after-commit, journal, trade) reuse the same `assertOwner` call; nothing else may write
  realm state outside it.

## Alternatives rejected
- PostgreSQL advisory locks held for the process lifetime: tied to one connection; lost silently on pool reconnects.
- A row version per character (optimistic `state_version`): useful later for per-character ordering, but does not stop a
  stale process from writing characters it alone touches.

## Implementation (MP-02-01)
- `server/src/world/store.ts`: `assertOwner(tx, { realmId, epoch })`, `FencedError` / `isFenced`, `WorldStore.owns` for the
  periodic check.
- `server/src/characters/service.ts`: `saveInventory` and `savePositions` take the fence (`null` only when no living world
  runs, so nothing is claimed); `savePositions` is one transaction; a fenced write never writes a character of another realm.
- `server/src/world/living.ts`: `fenceFor`, `fence`, `whenFenced`, `checkOwner` every `LIVING.ownerCheckMs` (5 s).
- `server/src/realtime/gateway.ts`: positions are saved one realm per write; on fencing the gateway refuses upgrades (503),
  hello and every message (`try_later`), closes every socket with 1013 and stops its saver; nothing more is written.
- Account-level writes (sessions, roster, `last_played_at`) are unchanged, as decided above.
