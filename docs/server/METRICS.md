# Server health metrics (MP-03-02)

Lightweight and in-process: `server/src/metrics.ts`, no collector, no new service. One `Metrics` object lives on the `World`
(`world.metrics`); the world loop, `World.guard`, the gateway and the database pool feed it.

## Reading it

- `GET /api/metrics` returns the snapshot as JSON. Aggregates only, nothing about a player. With `METRICS_TOKEN` set it needs
  `Authorization: Bearer <token>` (401 otherwise). `/api/health` stays open and unchanged for the host's check.
- A structured log line `server metrics` (pino, field `metrics`) every `METRICS_LOG_SECONDS` (default 60, 0 turns it off; off in tests).
- `npm run test:load` prints the same snapshot after the run (`MAX_P99_STEP_MS` and `MAX_LOOP_P99_MS` add optional ceilings).
  The bots run in their own process (`tests/server/load/botclient.ts`, forked by `tests/server/load/bots.ts` once their
  characters exist and driven over IPC), so `eventLoop`, `cpu`, `gc` and `memory` describe the server alone; the generator's
  own CPU share and memory are printed under `loadGenerator`.
- The tick budget (`tests/server/unit/tick-budget.test.ts`, part of `npm run test:unit` and so of CI) plays the load test's 200-player crowd (200 characters, 600 piles at Saltmarsh Quay) in process, without sockets or a database, prints each system's ms per tick and fails when the whole step, the interest scan or any other system goes over its ceiling. The ceilings are in yardsticks, not milliseconds: the time the same process takes, between the same ticks, for a plain walk over every body near every character, so a slow or busy CI machine does not fail it. `TICK_BUDGET_SCALE` widens or narrows them. A new world system that is slow in a crowd shows up there first.

## What is measured

| Section | Numbers |
| --- | --- |
| `tick` | duration over the last 2 400 ticks (2 min): avg, p50, p95, p99, max; lifetime ticks, overruns (> 50 ms) and share; `lateness` (how late a tick started against its schedule); `systems`: calls, total, average, max and ms per tick for every guarded part (`move`, `fight`, `creatures`, `interest`, `pulse`, `pulse:<system>`, `send` …). `pulse:<system>` is nested inside `pulse`, so do not add them up. `move`, `fight`, `magic` and `interest` are timed once a tick for every character together (`calls` counts ticks, not characters). `send` (2026-12-18) is the end of the tick: each connection's queued messages leave in one socket write, one system call per connection; at 200 players it is the largest share of the tick outside the world's systems and grows with the number of connected players, not with what they do. |
| `eventLoop` | `perf_hooks.monitorEventLoopDelay` p50 / p95 / p99 / max / mean in ms above the 10 ms sampling floor (0 = idle). Reset after every log line, so it describes the last interval. |
| `gc`, `memory`, `cpu` | GC count, major count, total and longest pause; rss, heap, external; CPU share since start. |
| `host` | The machine itself: processor, cache sizes, the new-space setting node was started with, and `computeMs` / `memoryMs`, two fixed pieces of work timed at each read (`server/src/hostspeed.ts`). Hosted processors are shared: compare these before comparing two runs. |
| `commands` | receipt-to-handled latency over the last 2 400 messages and per type (a `move` is only queued here; `hello` includes its database reads); `rejects` counts error codes sent to clients and `refused:<type>` combat/item refusals (at most 64 distinct codes). |
| `net` | bytes and messages in and out, `slowConsumers` (connections closed for a full send queue or socket buffer). |
| `saveQueue` | the gateway's ordered save queue (characters' items and positions, the world's own saves): `depth` (waiting or running), `oldestAgeMs`, jobs completed and failed, `waitMs` (queued until started) and `runMs` percentiles. Since PL-04-08 the queue is ordered per key (`server/src/realtime/savequeue.ts`): one character's writes in order, anything that touches the realm's rows (ground, trades, vendors, contracts, houses, guilds, banner, herald) in order through the realm's key, the living world's saves as barriers, and unrelated characters side by side. A job that has to wait for more keys at its turn is counted once per attempt. The gateway's `realtime` gauge adds `saveLanes`: `lanes` (8: the pool's 10 connections minus two for logins and reads), `running`, `peak` and `requeued`; its counter `saveJoined` counts item writes that joined one still waiting for the same character. |
| `realtime` | connections, send-queue depth (messages, KB total and max, limit in KB), bytes buffered in sockets, movement intents queued (total, max), bytes out per connection per second (avg, p95, max). The send queue is flushed every tick, so its age is at most one tick. |
| `db` | query latency (p50 / p95 / p99 / max over the last 2 400), count, errors, slow queries (> 250 ms), pool total / idle / waiting. Pool queries and transaction clients are both timed. |
| `integrity` | stored item rows quarantined at load since start (`quarantined`, `byReason`) and duplicate item ids reissued (`dupIds`); MP-02-05, [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md). |

## The load generator in its own process

Measured on a 4-core cloud container with PostgreSQL on the same machine (`BOTS=150 DURATION=20 npm run test:load`, mixed):

| | bots in the server's process (before) | bots in a child process (now) |
| --- | --- | --- |
| server CPU share | 0.29 | 0.21 (the generator: 0.07, 100 MB) |
| event-loop delay p95 / p99 | 4.7 / 7.4 ms | 1.6 / 6.0 ms |
| tick avg / p99 | 4.9 / 11.3 ms | 4.8 / 14.3 ms |

The tick itself does not change (the bots never ran inside it); what was the bots' JSON and socket work in the server's
event loop and CPU numbers is gone. The 200-bot crowd (`SCENARIO=crowd`) now averages about 15 ms a tick either way, up from
11.6 ms when MP-03-01 measured it at v0.157: the world has gained systems since, so that scenario sits at its 15 ms ceiling.

The MP-10-01 soak runner (`npm run test:soak`, [LOAD_POPULATION.md](LOAD_POPULATION.md)) reads these numbers over HTTP and can play a separate generator process against them.
