# ADR-0001: Fence every realm write with the realm epoch

**Status:** proposed (Stage 00, 2026-12-04) · **Task:** MP-02-01 · **Risk:** R-01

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
