# Stage 8 economy and load baseline

Baseline commit `c79d94e`, build 0.328. Local Cloud environment, AMD EPYC 7763, quota of two CPUs and 8 GiB memory, Node v24.22.3. The live game code and balance settings are those on main. The baseline uses the existing harnesses and a private PostgreSQL instance. The economy run uses an in-memory realm.

## 200-client crowd run

Run the crowd test with the disposable PostgreSQL fixture configured.

```bash
BOTS=200 DURATION=20 SCENARIO=crowd PILES=600 MAX_P99_STEP_MS=40 MAX_OVERRUN_SHARE=0.001 npm run test:load
```

| Measurement | Result |
| --- | ---: |
| Clients welcomed before measurement | 200 of 200 |
| Minimum other players seen per client | 199 |
| Disconnects, protocol errors, world errors | 0 each |
| Active ticks | 401 in 20 seconds |
| Active average tick | 11.835 ms |
| Active ticks over 50 ms | 0 |
| Inputs applied / dropped | 79,600 / 0 |
| Health window p99 / maximum | 49.896 / 74.72 ms |
| Health window ticks over 50 ms | 4 of 496 |
| Server / client generator RSS | 373 / 134 MiB |
| Server / client generator CPU share | 0.44 / 0.162 |

The run failed the configured 40 ms p99 gate. The active average, active overrun and disconnect gates passed. The runner subtracts setup counters for its active average and overrun calculation. Its p99 reads the health window after the run, which still includes the 4.8-second setup. Capture interval-matched p99 on the future comparison before attributing the result to active gameplay or smoothing it away.

## Committed inventory and fault recovery

With the same private database fixture, `node --import tsx --test --test-concurrency=1 tests/server/conservation.test.ts` passed all 12 tests in 81.7 seconds. This includes the default seed 20261204 with 12 bots, two process kills, two connection disconnects and two write-failure windows. The suite also checked simultaneous ground claims, interrupted takes, and the save boundaries for banner gear and traps. The fixtures apply to existing item holders and commands.

## Economy replay

```bash
npm run test:economy -- --sandbox --days 1 --bots 30 --online 10 --seed 492 --report /tmp/econ-1.json
```

The simulator uses 24 in-game clock hours per game day. One game day corresponds to two simulated server hours. The sandbox mode has player-economy roles and logs the journal, item conservation checks, shop purse bounds and world errors. Game movement and combat use documented shortcuts, so this run cannot establish route performance, how rewards compare with real dungeon play, or how the proposed wilderness systems behave.

The one-game-day run recorded 400,194 gold sources, including 334,100 in starting funds, and 29,520 in sinks. The reconciled supply was 370,674 gold. Five audits reported zero violations and zero world errors. The sandbox counted 89 crafted units, and Tobin made seven arrivals delivering 96 units. The run took 131.9 seconds and produced digest `e28eb9a4a0a4f35b`.

The seven-day and 30-day runs have since finished with zero audit violations. Their results are in the pilot acceptance record, [PR #796](https://github.com/Shardfall-Dev/Shardfall/pull/796).

Follow the same command with `--days 7` and `--days 30` for the longer horizons. Record supply sources and sinks, audited quantities, exact horizon, seed, digest and simulation runtime. Keep those runs distinct from the 200-client load measurement. A candidate comparison needs the same build conditions, seed and role mix, plus evidence from the new holders, encounter admission, cave recovery and route outcomes. Stage 8 acceptance remains open until the candidate and the fault scenarios for those systems can be run.
