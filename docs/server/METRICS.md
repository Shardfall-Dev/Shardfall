# Server health metrics (MP-03-02)

Lightweight and in-process: `server/src/metrics.ts`, no collector, no new service. One `Metrics` object lives on the `World`
(`world.metrics`); the world loop, `World.guard`, the gateway and the database pool feed it.

## Reading it

- `GET /api/metrics` returns the snapshot as JSON. Aggregates only, nothing about a player. With `METRICS_TOKEN` set it needs
  `Authorization: Bearer <token>` (401 otherwise). `/api/health` stays open and unchanged for the host's check.
- A structured log line `server metrics` (pino, field `metrics`) every `METRICS_LOG_SECONDS` (default 60, 0 turns it off; off in tests).
- `npm run test:load` prints the same snapshot after the run (`MAX_P99_STEP_MS` and `MAX_LOOP_P99_MS` add optional ceilings).
- The tick budget (`tests/server/unit/tick-budget.test.ts`, part of `npm run test:unit` and so of CI) plays the load test's 200-player crowd (200 characters, 600 piles at Saltmarsh Quay) in process, without sockets or a database, prints each system's ms per tick and fails when the whole step, the interest scan or any other system goes over its ceiling. The ceilings are in yardsticks, not milliseconds: the time the same process takes, between the same ticks, for a plain walk over every body near every character, so a slow or busy CI machine does not fail it. `TICK_BUDGET_SCALE` widens or narrows them. A new world system that is slow in a crowd shows up there first.

## What is measured

| Section | Numbers |
| --- | --- |
| `tick` | duration over the last 2 400 ticks (2 min): avg, p50, p95, p99, max; lifetime ticks, overruns (> 50 ms) and share; `lateness` (how late a tick started against its schedule); `systems`: calls, total, average, max and ms per tick for every guarded part (`move`, `fight`, `creatures`, `interest`, `pulse`, `pulse:<system>` …). `pulse:<system>` is nested inside `pulse`, so do not add them up. |
| `eventLoop` | `perf_hooks.monitorEventLoopDelay` p50 / p95 / p99 / max / mean in ms above the 10 ms sampling floor (0 = idle). Reset after every log line, so it describes the last interval. |
| `gc`, `memory`, `cpu` | GC count, major count, total and longest pause; rss, heap, external; CPU share since start. |
| `commands` | receipt-to-handled latency over the last 2 400 messages and per type (a `move` is only queued here; `hello` includes its database reads); `rejects` counts error codes sent to clients and `refused:<type>` combat/item refusals (at most 64 distinct codes). |
| `net` | bytes and messages in and out, `slowConsumers` (connections closed for a full send queue or socket buffer). |
| `saveQueue` | the gateway's ordered save queue (characters' items and positions, the world's own saves): `depth` (waiting or running), `oldestAgeMs`, jobs completed and failed, `waitMs` (queued until started) and `runMs` percentiles. |
| `realtime` | connections, send-queue depth (messages, KB total and max, limit in KB), bytes buffered in sockets, movement intents queued (total, max), bytes out per connection per second (avg, p95, max). The send queue is flushed every tick, so its age is at most one tick. |
| `db` | query latency (p50 / p95 / p99 / max over the last 2 400), count, errors, slow queries (> 250 ms), pool total / idle / waiting. Pool queries and transaction clients are both timed. |
| `integrity` | stored item rows quarantined at load since start (`quarantined`, `byReason`) and duplicate item ids reissued (`dupIds`); MP-02-05, [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md). |

## Not measured yet

- The load generator still runs in the server's process, so event-loop and CPU numbers include the bots; the child-process split from the backlog is a follow-up.
