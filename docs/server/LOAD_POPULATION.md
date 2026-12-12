# Bot population, ramps and soaks (MP-10-01)

A population of bot characters with roles, played over the real WebSocket gateway the way the page plays, ramped to 25, 100
and 250 and held for soaks (2 h, 24 h). It answers "does the server hold a crowd that does what players do, for hours?" with
the server's own numbers (MP-03-02, [METRICS.md](METRICS.md)).

- `tests/server/load/population.ts`: the bots and their roles.
- `tests/server/load/soak.ts`: the ramp and soak runner (`npm run test:soak`), its ceilings and the JSON report.
- `tests/server/population.test.ts`: 14 bots, every role, 20 s, in CI with the other server tests, so the bots keep working.
- `.github/workflows/soak.yml`: a manual (workflow_dispatch) run on a GitHub runner, report uploaded as an artifact.

`tests/server/load/bots.ts` (`npm run test:load`, the crowd and the mixed walk) stays as it is: it is the MP-03-01 crowd gate
and CI's quick load step.

## Roles

| Role | Share | What it does | What it exercises |
| --- | --- | --- | --- |
| hunter | 35 % | starts near one of the weak hostile spawners nearest the Quay (spread 60 m apart), takes war mode, walks at the nearest creature, loots its remains, asks the shrine for a body when it dies | combat, creature AI, deaths, remains, loot saves, resurrection |
| walker | 20 % | walks at random around the Quay | movement, interest management, send queues |
| miner | 12 % | stands at a rock face near the Quay with a pickaxe and mines; on an emptied face moves to the next; drops ore now and then | gathering, node contention, the resources system, ground piles |
| trader | 10 % | at Gus the provisioner: buys and sells bandages | counter commands, D-03 purses, the living market, the confirmed save queue |
| talker | 10 % | strolls and speaks a line every 8-20 s | speech fan-out, the chat limiter |
| churner | 8 % | walks, then leaves and comes back every 60-120 s | hello, character loads, logout, first views |
| banker | 5 % | at Odile the banker: deposits and withdraws | bank rows and their saves |

The roles are assigned in a fixed interleaved order (largest remainder), so bots 0..24 already hold every role in its share and
the mix is the same at 25, 100 and 250. `--mix hunter=1` (or `MIX=…`) changes it. Bots are seeded (`--seed`); timing still varies.

Setup is the same as the other server tests: a session written into the test database, the character made through the real
API (`POST /api/realms/anniabreen/characters`), then, before its first login, its position set near its job and its tools put in
its pack (a pickaxe for miners; 10 bandages and 400 gold for traders and bankers). Nothing else is reached around the server.
Bots send only what the page can send. Refusals (an emptied face, a Greenhand's kill, not enough gold) are counted in the report,
not failures: a crowd gets refused.

## Running it

Needs `server/dev/docker-compose.yml` up, as for `npm run test:server`.

```
npm run test:soak -- --stages 25,100,250 --stage-seconds 120 --report reports/ramp.json      # the ramp (default)
npm run test:soak -- --mode soak --bots 100 --hours 2 --report reports/soak-2h.json         # a 2 h soak
npm run test:soak -- --mode soak --bots 100 --hours 24 --sample-seconds 300 --report …      # a 24 h soak
```

- **ramp**: grow to each stage (in batches of 10 logins), settle 15 s, measure for `--stage-seconds`, sampling every 10 s;
  each stage is judged on its own numbers.
- **soak**: grow to `--bots` and hold for `--hours`, sampling every `--sample-seconds` (60). Judged on the whole run and on
  drift (below). A log line every sample.

### Which server

The runner reads the server only over HTTP (`/api/metrics`, `/api/health`) and plays it only over the gateway, so the server can
be anywhere local:

- default: in this process (`tests/server/helpers.ts startServer`, a fresh database). The bots share the process, so event-loop
  and CPU numbers include the load generator; tick, command, save and database numbers are the server's own.
- external: `SERVER_URL=http://localhost:8787 DATABASE_URL=postgres://…localhost… SESSION_ENCRYPTION_KEY=<the server's key>`.
  The runner refuses anything but localhost. This is how a server in its own process (MP-03-02's child-process runner, or
  `npm run dev`) is measured with clean event-loop and CPU numbers. A `Target` in `population.ts` is just a base URL, the
  database pool and a way to make a session.

## Ceilings

A failing run still writes its report and exits 1. Each can be set by flag or environment.

| Check | Default | Flag / env |
| --- | --- | --- |
| world system errors (`/api/health` errors) | none | — |
| bots disconnected by the server, slow consumers, failed save jobs, protocol errors to bots | none | — |
| bots connected at the end | all (churners may be between logins: 5 %) | — |
| tick average (2-minute window) | 15 ms | `--max-avg-ms` / `MAX_AVG_STEP_MS` |
| tick p99 | 40 ms | `--max-p99-ms` / `MAX_P99_STEP_MS` |
| ticks over the 50 ms budget | 1 % | `--max-overrun-share` |
| command latency p99 (receipt to handled) | 250 ms | `--max-cmd-p99-ms` |
| save queue depth / oldest job at any sample | 200 / 15 s | `--max-save-depth`, `--max-save-age-ms` |
| login (hello to welcome) p95 | 5 s | `--max-welcome-p95-ms` |
| soak ≥ 1 h: heap growth over the second half (least squares) | 64 MB an hour | `--max-rss-growth-mb-per-hour` |
| soak ≥ 1 h: tick average, last quarter over first quarter | 1.5× | `--max-tick-drift` |

The tick defaults are MP-03-01's acceptance (average under 15 ms, p99 under 40 ms).

## The report

`--report file.json`: options and limits, the role counts, node version and CPU, one window per stage (or the soak) with tick
avg / p95 / p99 / max and overruns, ms per tick of each world system, command latency and rejects, save queue, database latency
and pool, bandwidth in and out, memory, event loop, CPU, GC, login times, and what the bots did in that window (`bots_`: messages,
engagements, loots, deaths, ore, buys, sells, deposits, lines spoken and heard, reconnects, saves confirmed, refusals by reason).
`series` holds every sample (tick, memory, save depth, command and database p99, errors) for plotting a soak.

## Measured

2026-12-11, in-process, a 4-core cloud container (Intel Xeon 2.1 GHz), seed 1, 120 s a stage:

| Bots | Tick avg | p99 | max | Overruns | Out | RSS | Login p95 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 25 | 2.5 ms | 6.6 ms | 12 ms | 0 / 2 400 | 179 kB/s | 223 MB | 43 ms |
| 100 | 6.3 ms | 12.0 ms | 16 ms | 0 / 2 400 | 1.1 MB/s | 246 MB | 37 ms |
| 250 | 13.9 ms | 24.4 ms | 67 ms | 1 / 2 399 | 4.7 MB/s | 329 MB | 91 ms |

All pass. At 250 the costliest systems per tick are interest (3.0 ms), creatures (1.8 ms), move (0.5 ms) and fight (0.4 ms).
Over the run: 1 775 saves confirmed, none unsaved; 34 deaths, 119 loots, 297 strokes, 620 buys, 605 sells, 457 bank moves,
374 lines spoken (heard 8 501 times), 36 reconnects; no world errors, no disconnects, no protocol errors.

Not run here: the 2 h and 24 h soaks. A cloud thread cannot hold a process that long. The 2 h soak runs from the
`Soak (manual)` workflow (GitHub runners stop a job at 6 h). The 24 h soak needs a machine that stays up: the staging host
(MP-09-01, the owner's choice) or a local PC, with the external target above.
