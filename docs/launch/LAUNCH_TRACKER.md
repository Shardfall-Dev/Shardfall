# Launch tracker

Maintained by the launch-lead thread; every change to a row names its evidence. Plan: [PUBLIC_LAUNCH_MASTERPLAN.md](PUBLIC_LAUNCH_MASTERPLAN.md).
Status words as defined there (verified / merged / deployed / tested / certified / unverified / blocked). Priority: P0 blocks the
closed beta, P1 blocks public launch, P2 after launch. Owner "lead" = the launch-lead thread; "owner" = Asmax by hand.

Last update: 2026-12-17 00:55 UTC.

## PL-01 Production infrastructure

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-01-01 | Staging realm healthy | lead | — | P0 | health ok, ready db+auth, no pending migrations | ops-probe run 49925560784 | **verified** |
| PL-01-02 | Ops probe workflow (Fly status, endpoints inside the Machine, Fly metrics, db:status) | lead | — | P0 | runs from GitHub without secrets in logs | #598 | tested |
| PL-01-03 | Website HTTPS enforced | owner | — | P0 | GitHub Pages "Enforce HTTPS" ticked | handoff step 1 | open |
| PL-01-04 | `test.anniabreen.com`: Fly certificate + DNS (grey) | owner | — | P0 | cert issued; health answers on the name | handoff steps 2–3 | open |
| PL-01-05 | Orange cloud + SSL Full (strict); WSS through Cloudflare | owner, lead checks | 01-04 | P0 | game connects and plays over `wss://test.anniabreen.com` | handoff step 4 | open |
| PL-01-05b | Cloudflare Access (free Zero Trust, email PIN, allow-list) on `anniabreen.com/play` (owner yes 12-17) | owner, lead checks | 01-05, #587 game under /play only | P1 | private window gets the PIN page; /launch and /wiki stay open | OWNER_STEPS.md step 4b | open |
| PL-01-06 | Origin lock (`CF_ORIGIN_SECRET`) on staging; direct `*.fly.dev` refused; player IP = client IP | owner + lead | 01-05 | P0 | probe: direct hit 403, via CF 200; `/api/ready` shows client IPs, not Cloudflare's | code #563; handoff step 5 | open |
| PL-01-07 | Database certificate verification (`DATABASE_CA_CERT`, `DATABASE_SSL=verify`) | owner (download CA) + lead | — | P1 | staging boots with verify; probe ready db true | — | open |
| PL-01-08 | Staging/production isolation | lead | — | P0 | separate Supabase orgs, Fly apps, GH environments, keys; no shared secret | handoff §1 (separate orgs, envs) | partly verified (prod not deployed) |
| PL-01-09 | Auth email delivery + rate limits | lead | 01-05 | P0 | real sign-up, confirm, password reset on staging; limits recorded | Brevo SMTP + limits set (handoff) | unverified |
| PL-01-10 | Google / Discord sign-in | owner + lead | #588 | P1 | buttons work on staging | handoff steps 6–7 | open |
| PL-01-11 | Client/server/rules/world/migration compatibility | lead | — | P0 | deploy refuses mismatched release; documented | `server/data/release.json`, release-refused counter | unverified |
| PL-01-12 | Deploy + rollback rehearsal on staging | lead | 01-05 | P0 | deploy N, roll back to N-1 image, realm healthy, saves intact; timed | — | open |
| PL-01-13 | Costs, limits, bandwidth | lead | 04 | P1 | monthly cost at certified population; bandwidth per player | hosting plan ~EUR 39/mo | partly |
| PL-01-14 | Production `PUBLIC_URL` variable, production deploy | owner | GO | P0 | — | handoff step 10 | waits owner |

## PL-02 Backups and disaster recovery

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-02-01 | Hosted restore drill (staging DB → empty PostgreSQL 17 on a runner, compare) | lead | — | P0 | identical | run 49925560784 (#598): 254 rows / 14 tables, backup 15.8 s, restore 93 ms, identical | **verified** (empty realm only) |
| PL-02-02 | Off-site encrypted backups on (R2 bucket, age key pair, `BACKUPS_ENABLED`) | owner (PC/R2 steps) + lead | — | P0 | daily run green; object in R2; monthly drill green | `backup.yml` skipped daily | blocked: owner R2 + age key |
| PL-02-03 | Production deploy refuses to run without a pre-deploy backup once the realm has players | lead | — | P0 | deploy fails closed when backups are off and characters > 0 | #598 (also fixes backup TLS default that would have failed the first real backup) | in PR |
| PL-02-04 | Property drill: populated realm (inventories, gold, bank, skills, equipment, pets, houses, vendor goods) restored, server booted, per-character and ledger comparison | worker (Opus med) | — | P0 | every table identical; per-character diff empty; supply audit balanced | #602: `tests/server/property-restore.test.ts` — live backup, restore into an empty DB, fresh server boot; characters, items, bonded pet, pack-horse cargo, house storage, vendor goods + gold match field for field; supply audit balanced; tamper check catches each change. 5,000 chars / 200k items: backup 2.2 s, restore+compare 3.1 s, boot 0.31 s | tested (CI stack); hosted copy waits PL-02-02 |
| PL-02-05 | Auth identity recovery (Supabase Auth users): Pro daily backups, restore path, test project restore | lead + owner | — | P1 | documented and tried once on the test project | — | open |
| PL-02-06 | RPO / RTO written and agreed | lead → owner | 02-02 | P0 | numbers in RUNBOOKS.md | #602: RPO up to 24 h with daily backups (pre-deploy copies narrow it); restore of 200k items about 3 s + boot; point-in-time recovery is a paid Supabase add-on (owner call) | proposed |
| PL-02-07 | Backup failure alert | lead | 03-01 | P0 | a failed run alerts | — | open |

## PL-03 Monitoring and live operations

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-03-01 | Free scheduled health/metrics watch (GitHub workflow every 10–15 min via Fly) with alerts (issue + Discord webhook) | lead | 01-02 | P0 | alert fires on a stopped staging realm | #598 `realm-watch.yml`: run 49930497918 green (health 200, ready 200, 0 errors); unwell path tested locally; owner adds `FLY_WATCH_TOKEN` (read-only) + `OPS_ALERT_WEBHOOK` | in PR |
| PL-03-02 | Stalled-tick watchdog restart | worker (Opus med) | — | P0 | stalled tick → process exits/restarts, saves intact | — | open |
| PL-03-03 | Alert thresholds: tick, players, CPU quota balance, memory, DB latency, save queue, WS errors, auth failures, currency creation, integrity violations | lead | 03-01 | P0 | each metric mapped to a threshold | #598 (a32b4c1): realm watch reads `/api/metrics` with repo secret `METRICS_TOKEN` (Deploy server now takes the same secret): duplicate item ids, save queue oldest > 30 s, suspicion flags (one `suspicion-alert` issue per realm, retitled + Discord post when the count rises; GM closes after review), prod alert while `SUSPICION_THRESHOLDS` unset; plus health, ready, Fly throttle and memory. Mock-tested. Open: auth failures, currency creation thresholds | in PR |
| PL-03-04 | Runbooks: crash, DB outage, dupe, economy corruption, leaked credentials, DDoS, failed deploy, emergency maintenance | lead | — | P0 | 8 runbooks | 4 exist (`docs/server/RUNBOOKS.md`) | partly |
| PL-03-05 | Maintenance announcement + safe reconnect | lead | — | P1 | GM notice, countdown, clean shutdown, clients reconnect | GM notices exist | unverified |
| PL-03-06 | Suspicious-activity log (owner ask 12-17): gold or item gain spikes per character/hour, impossible speed or teleport, skill gain rate, trade/vendor churn, many accounts per address; thresholds held in secret environment config (not in the public repo), GM read-only report + alert | worker (Opus med) | PL-03-01 | P0 | flags raised in tests for each signal; no false positives in a 2 h bot soak | PR #613 (stacked on #612): 9 signals (gold/item gains net, skill gains, trade/vendor churn, input flood, action flood, failed sign-ins, wrong GM password/code, accounts per hashed address), each flags in tests (unit 8/8 + real-server 5/5); GM panel list + review + mute/suspend prefill; `/api/metrics` suspicion counts; soak fails on any flag; 50-bot 6-min soak 0 flags. 2 h soak not run yet. Owner step: Fly secret `SUSPICION_THRESHOLDS` (staging + prod) | in PR (hold) |

## PL-04 Capacity

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-04-01 | Load runner can target a hosted realm (staging only, sessions via its DB) | worker (Opus med) | — | P0 | ramp runs from a runner against staging | #605 `load-staging.yml` (staging-only guards, Fly CPU/credit readout, launch roles, login storm) | in PR |
| PL-04-02 | Staging sized as production for the run (1 GB) | lead | owner OK (cost cents) | P0 | — | — | open |
| PL-04-03 | Ramps 25/100/250 (+500 if justified) on staging | lead | 04-01..02 | P0 | avg < 15 ms, p99 < 40 ms, < 1 % > 50 ms, 0 errors; CPU balance not draining | #605: 25 bots PASS (tick 3.6/14.3 ms); 100 bots tick 11.0/37.5 ms, 0.5 % > 50 ms but FAIL on saves (oldest 59.5 s, queue 194, ~3.6 saves/s); 250 blocked | partly; blocked on PL-04-08 + CPU call |
| PL-04-04 | Fly shared-CPU quota under sustained load (6.25 % baseline) | lead | 04-03 | P0 | balance trend over a 2 h hold; decide machine size | #605: idle realm 8–10 % (> 6.25 % baseline); credit gone in ~3 min at 100 bots, ~10–15 min at 25 | **confirmed risk**; owner CPU call |
| PL-04-05 | 24 h soak | lead | 04-03 | P0 | flat tick, flat memory, conservation 0 | Host: staging realm (owner 12-17, "better online"). #621 `soak-staging.yml`: 5 back-to-back segments (5,5,5,5,4 h) of 50 bots on one running realm, joined verdict (`soak-join.js`: heap slope ≤ 8 MB/h, rss +≤150 MB, tick ×≤1.5), caps and size put back after. Run waits for #621 + owner OK on performance-1x for the day (~$1.30) | in PR |
| PL-04-06 | Login storm, capital crowd, PvP groups, economy roles; more bot roles (crafters, mages, tamers, thieves, sailors, housing) | worker | 04-01 | P0 | scenario reports | 7 roles today | open |
| PL-04-07 | Certified capacity + admission limit / queue | lead → owner | 04-03..06 | P0 | number with headroom; `WS_MAX_CONNECTIONS` and in-world cap below it | — | open |
| PL-04-08 | Save throughput: the one serial save queue does ~3.6 saves/s; make independent saves run in parallel (per-key ordering), coalesce repeats, batch positions | worker (Opus med) | — | P0 | 100 bots on staging: oldest waiting save < 5 s, queue bounded; ordering, kill and #603 tests pass | — | open |

## PL-05 Security

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-05-01 | Dependency vulnerabilities: fastify, ws (non-major fixes), @fastify/static (major) | lead | — | P0 | `npm audit --omit=dev` 0 high | audit 2026-12-16: 3 high, 2 moderate → 0 in #599 (also keeps player IPs right: Fastify 5.12 ignores bare hop counts) | in PR #599 |
| PL-05-02 | Independent adversarial audit of the trust boundary (brief list) | worker (Opus high, security agent) | — | P0 | findings by severity; confirmed ones with regression tests | #603, report `docs/security/PL05_AUDIT_2026-12-17.md`: 0 critical; 2 high + 4 medium + 6 low confirmed and fixed with failing-then-passing tests (`tests/server/pl05-security.test.ts`); open: 3 medium (server spells/arrows pass town building walls, needs its own thread) + 6 low; 2 owner calls; gitleaks clean | in PR; re-audit after #599 + #603 land |
| PL-05-03 | History secret scan (full history, gitleaks) | lead | — | P0 | 0 findings or rotated | 12-14 full-history run clean; 12-17 audit run clean (#603) | **verified** |
| PL-05-04 | Stored content (books, names, adverts, help pages) escaping | worker | 05-02 | P0 | tests | — | open |
| PL-05-05 | Connection/resource abuse (admission, rate limits, WS pong DoS) | worker | 05-01 | P0 | tests | admission caps MP-01-03 | partly |
| PL-05-06 | Second attacker-style audit before launch, on the release candidate (owner ask 12-17) | worker (Opus high, security agent) | PL-15 RC, #599, #603 | P1 | fresh read-only pass by a different agent run; 0 open critical/high | — | open |

## PL-06 to PL-15

| Id | Task | Owner | Depends | Pri | Acceptance | Evidence / PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PL-06-01 | Item lifecycle matrix online (13 stages) with failure injection; reuse existing kill tests | worker (Opus med) | — | P0 | no dup, no loss | MP-07-01, CRAFT-19a, #434/#492/#506 campaigns | partly |
| PL-07-01 | Economy sims 20 → 3,000 × 7/30/90 days | Crafting plan CRAFT-21 → lead reviews | CRAFT-23 | P1 | crafting gate + brief metrics | `npm run test:economy` exists | waits crafting |
| PL-08-01 | Balance re-run after crafting gear changes (weapon_balance, weapon_matrix, server_parity) + spells/archery/pets/group fights | worker (Opus med) | crafting gear merged | P1 | B1–B7 pass, no dominant build | tools exist | open |
| PL-09-01 | New-player journeys on staging (15 min, 1 h, 5 h; 8 builds) | worker (Sonnet med) | 01-05 | P1 | findings + fixes | earlier playtests 12-11..12-14 | open |
| PL-10-01 | Device certification (Windows, Mac, Deck, iPhone, Android, tablet; keyboard, controller, touch) | owner + worker | 01-05 | P1 | real hardware results | Deck pending owner | open |
| PL-11-01 | Durable bans, suspensions, mutes (account level, audited) | worker (Opus med) | — | P0 | GM can ban/suspend/mute; survives restart; audited; tests | PR #612: `game.account_sanctions` (additive), refused at sign-in + every session lookup, live sockets closed, mute blocks speech + board posts, audited, survives restart; `tests/server/sanctions.test.ts` 6/6 | PR open (hold) |
| PL-11-02 | GM MFA (Supabase MFA required for GM accounts) | worker | — | P0 | GM routes refuse without aal2 | PR #612: `GM_REQUIRE_MFA` (forced on in production, server refuses to start without it), GM login takes a TOTP code, enroll/confirm in GM panel; tested vs local GoTrue. Owner step 6b before GM use | PR open (hold) |
| PL-11-03 | Community rules (crime in game vs real harassment), appeals | lead + marketing | — | P0 | owner-approved draft | — | open |
| PL-12-01 | Site/wiki claims match the deployed build; privacy, terms, support contact | marketing thread + lead | — | P1 | check-site passes, drafts approved | #587, #589, #548, #594 | in progress (marketing) |
| PL-13-01 | Closed founders' beta (20–50) | lead | P0 rows | P0 | — | — | not started |
| PL-14-01 | Public stress weekend | lead | PL-13 | P1 | — | — | not started |
| PL-15-01 | Release candidate + freeze | lead | all | P1 | named commit, tested rollback | — | not started |
