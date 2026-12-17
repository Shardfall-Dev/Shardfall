# Release gates

From the owner's brief §4. A gate is **passed** only with linked evidence (a workflow run, a report, a merged test). Otherwise it
is **open**, **unverified** or **blocked** with what is needed. Two checkpoints use these gates: **Closed beta** (strangers on a
persistent realm, 20–50 players) and **Public launch**. Rows: [LAUNCH_TRACKER.md](LAUNCH_TRACKER.md).

| Gate | Required result | Closed beta needs | Evidence required | State (2026-12-16) |
| --- | --- | --- | --- | --- |
| G1 Infrastructure | Production certified | staging through Cloudflare with origin lock; production deployed with same config | PL-01-03..12 rows verified; probe + smoke runs | open |
| G2 Authentication | Real registration and recovery tested | email sign-up, confirm, reset, Google; limits known | staging runs with real mail | unverified |
| G3 Backups | Successful hosted restoration drill | off-site backups on, property drill passed, RPO/RTO set | PL-02-01..06 | partly (empty-realm drill passed) |
| G4 Security | No unresolved critical or high release blockers | audit done; highs fixed with tests; deps 0 high | PL-05 | #599, #603, #607 merged (v0.315): 0 critical, highs fixed with tests, deps 0 high, walls finding fixed. Passes pending the second audit at RC (PL-05-06) |
| G5 Persistence | No demonstrated duplication or property loss | lifecycle matrix with failure injection green | PL-06 | partly |
| G6 Capacity | Sustainable population certified by load and soak | hosted ramp + 2 h hold at beta size, CPU quota stable; 24 h soak before launch | PL-04 reports | hosted ramp 12-17 on perf-1x: 150 within every gate, 200 fails (tick avg 16.3; saves 17 s after a 200 login storm). Proposed certified ≈ 105. Open: fixed-judge re-run, 2 h hold, 24 h soak (running since 13:45 UTC 12-17) |
| G7 Economy | Crafting and economic release gates passed | not required for a wiped beta; required for the permanent realm | CRAFT-23 + PL-07 | waits crafting |
| G8 Gameplay | Core multiplayer journeys passed | 15 min / 1 h / 5 h journeys pass on staging | PL-09 | open |
| G9 Cross-platform | Actual supported hardware verified | Windows + one phone verified | PL-10 owner results | open |
| G10 Moderation | Operational tools and published rules | bans/suspensions/mutes, GM MFA, rules published | PL-11 | open |
| G11 Community | Support and communication channels | Discord server, support address | marketing + PL-12 | open |
| G12 Website and wiki | Accurate, current, production-ready | claims match the deployed build | PL-12 | open |
| G13 Release candidate | Immutable baseline, tested rollback | (launch only) | PL-15 | not started |
| G14 Owner approval | Explicit final go | owner go for the beta too | GO_NO_GO.md signed | — |

## Measured thresholds

| Measure | Threshold | Source |
| --- | --- | --- |
| Average world tick | < 15 ms at the certified population | brief PL-04 |
| p99 world tick | < 40 ms | brief PL-04 |
| Ticks over the 50 ms budget | < 1 % | brief PL-04 |
| World system errors, failed saves, protocol errors, server-side disconnects | 0 in ramps and soaks | LOAD_POPULATION.md ceilings |
| Item and gold conservation | 0 violations (journal supply = what exists) | CONSERVATION.md, db:status drift |
| Memory | flat over a 24 h soak (no growth trend beyond GC noise), under 70 % of the machine | brief |
| Fly CPU quota | balance not trending to zero over a 2 h hold at the certified population | Fly metrics (baseline 6.25 % per shared vCPU) |
| Launch capacity (owner, 2026-12-17) | **at least 100 concurrent players**, measured headroom to about 200, on the production machine size | owner: "server needs to be ready for at least 100 players, maybe more" |
| Capacity headroom | certified number = the largest stage passing all of the above, minus 30 % (so 100 needs a passing 150 stage; 200 headroom needs about 250-300) | lead's proposal |
| Restore | identical comparison; RTO and RPO within the numbers agreed in PL-02-06 | BACKUPS.md |
