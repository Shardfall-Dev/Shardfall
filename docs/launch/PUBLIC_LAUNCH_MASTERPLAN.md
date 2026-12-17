# Anniabreen Online: Public Launch Masterplan V1.0

Owner brief: Asmax, 2026-12-16 ("Public Launch Masterplan V1.0", workstreams PL-01 to PL-15). This file is the plan and the
dependency graph. Live status is in [LAUNCH_TRACKER.md](LAUNCH_TRACKER.md); the gates in [RELEASE_GATES.md](RELEASE_GATES.md);
risks in [RISK_REGISTER.md](RISK_REGISTER.md); the final decision sheet in [GO_NO_GO.md](GO_NO_GO.md). Hosting state and the
owner's next steps: [HOSTING_HANDOFF.md](HOSTING_HANDOFF.md) (from PR #594) and the ordered list [OWNER_STEPS.md](OWNER_STEPS.md).

**Goal:** prove, with evidence, that the existing game is stable, secure and operable for a public population with permanent
characters. Not more features. Public beta is aimed at December 2026 only if the gates pass; player data integrity wins over the
date.

## 1. Rules for this programme

- The repository wins over old docs and chat. Every claim in the tracker links a PR, a workflow run or a report.
- Status words: **verified** (evidence from a run against the real thing), **merged** (in `main`), **deployed** (running on a
  hosted realm), **tested** (a test or campaign ran and passed), **certified** (a release gate passed with evidence),
  **unverified** (nobody has checked), **blocked** (needs something named).
- No gate is marked passed without evidence. Emulation never stands in for real hardware; a mocked or in-process run never stands
  in for hosted capacity.
- The owner's calls stay his: buying services, production DNS, production deploys, destructive migrations, opening the realm, the
  alpha/beta wipe, the front-page switch, prices and upkeep, anything that names Ultima Online beyond the standing marketing rule.
- Secrets never in chat, logs, docs or GitHub text: only GitHub secret boxes, Fly secrets and the owner's Bitwarden.
- Exploit details stay out of public-facing docs and marketing (PL-05). Security findings go in the tracker by id and severity
  only; reproduction lives in the regression test and the private PR description.
- Scope control (brief §5): no new continents, cities, dungeons, castles, settlements, professions or large art overhauls before
  launch unless a demonstrated defect makes them release-critical.
- Project limits: at most 4 work threads + 1 QA bug-fix slot + the single Haiku merge-queue thread. The launch lead asks the
  coordinator for workers (task, model, effort); builders open a PR with `hold`, trigger CI once and stop; versions are chosen at
  merge time; never Fable.

## 2. Baseline (re-verified 2026-12-16 23:00 UTC by the launch lead)

| Area | Finding | Evidence |
| --- | --- | --- |
| `main` | `c46b53f`, build `Shardfall_v0.311.html`; v0.312 bump waiting (#592). Server CI green on `main` (`a91e82d`, `58d8005`). | `git log`, server.yml runs |
| Open PRs | 22 open, all `hold` except #592 and #115. Merge line (coordinator): #592 → #584 → #585 → #591 → #578 → #582 → #586 → #593 → #588; #587, #589, #594 anytime; new #590, #595 (QA v0.311). Stale: #115, #369, #377, #413, #422, #454, #507, #548. | GitHub API |
| Staging realm | **Live and healthy.** Fly app `anniabreen-test`, one Machine, shared-cpu-1x, 512 MB, Frankfurt, image `20261216-222043-a91e82d4` (main at `a91e82d`, one art-only commit behind). `/api/health` ok, 0 world errors; `/api/ready` db true, auth true; 18 migrations applied, none pending; 0 characters; 215 journal rows; epoch 1; last world save 28 s before the probe. | ops-probe run 49925560784 |
| Staging resources | Idle realm uses about 2 % of one shared vCPU (Fly baseline for shared-cpu-1x is **6.25 %**; CPU balance building, 0 throttling); about 245 MB of 512 MB free; about 5 KB/s out. | Fly Prometheus via the same run |
| Production realm | **Not deployed.** Environment `production` has its secrets and a required reviewer (owner); variable `PUBLIC_URL` still missing. | HOSTING_HANDOFF.md |
| Domain and site | `anniabreen.com` at Cloudflare (grey cloud), GitHub Pages serves the site at `/launch/` with a valid certificate (hosting thread, 22:40 UTC). Not re-checked by the lead: the sandbox cannot reach the site's hosts. | HOSTING_HANDOFF.md |
| Realm domains | `test.` and `play.anniabreen.com` not set up; no Fly certificates; orange cloud and Full (strict) off; origin secret not set (code merged in #563). | HOSTING_HANDOFF.md §3 |
| Database link | Supabase session pooler, TLS **without certificate verification** (`DATABASE_SSL=no-verify`, no `DATABASE_CA_CERT`). | probe env, handoff |
| Backups | `backup.yml` **skipped every day** (`BACKUPS_ENABLED` unset; no R2 bucket, no age key). A production deploy then runs **without** its pre-deploy backup (`deploy.yml` skips it silently). First hosted restore drill: staging, 254 rows in 14 tables, backup 15.8 s, restore + compare 93 ms, identical. | backup.yml runs; run 49925560784 |
| Monitoring | `/api/metrics`, `/api/health`, `/api/ready` exist (token-protected metrics). No alerting, no uptime alarm, no restart of a stalled tick. | `server/src/app.ts`, handoff §5 |
| Capacity | No hosted capacity numbers. 4 h soak on v0.285 (100 bots, GitHub runner, 8.9 ms avg tick, p99 15.3 ms); 250-bot ramp p99 23 ms (runner, in-process). Admission: `WS_MAX_CONNECTIONS` 2000 is a connection limit, not a capacity. No 24 h soak yet. No queue. | LOAD_POPULATION.md, memory of runs |
| Security | gitleaks secret scan in CI (#557). `npm audit --omit=dev`: 3 high (fastify, ws, @fastify/static), 2 moderate, 0 critical. No full adversarial audit of the current build. | `npm audit` 2026-12-16 |
| Moderation | GM roles (observer/moderator/admin), audited compensations, help queue, unstick, kick, notices, live events. **No durable in-game ban, suspension or mute**; bans rely on the Supabase user (lost within 10 min by session recheck). No GM MFA (password + allow-list). | `docs/server/GAME_MASTER.md`, `HELP.md`, routes |
| Crafting economy | Crafting Master Plan V2.0: CRAFT-01/02 done; 03, 04, 07, 09, 14a, 19a merged in train #580; 06, 10, 16a in the merge line; 05, 08, 11, 12, 15, 17, 18, 20–23 open. Its release gate (CRAFT-23) is a prerequisite of PL-07. | `docs/design/CRAFTING_TRACKER.md` |

## 3. Workstreams and dependency graph

```
PL-01 infra cert ──► PL-02 backups/DR ──► PL-15 RC + freeze ──► GO/NO-GO ──► public
   │                    ▲                      ▲
   ├─► PL-03 monitoring ┘                      │
   ├─► PL-04 capacity (needs PL-03 metrics, staging = prod size) ─► admission limits ─► PL-13 closed beta ─► PL-14 stress weekend ─┘
   │                                                                     ▲
PL-05 security ──► fixes ──► PL-06 persistence/integrity ────────────────┤
CRAFT-23 (crafting gate) ──► PL-07 economy sims ─────────────────────────┤
PL-08 balance (weapon balance v2 tools) ─────────────────────────────────┤
PL-09 new-player journeys, PL-10 devices (owner hardware) ───────────────┤
PL-11 moderation (bans/mutes, MFA) ──────────────────────────────────────┤
PL-12 site/wiki/legal (with marketing thread) ───────────────────────────┘
```

**Critical path:** PL-01 (realm domains, origin lock, DB cert) → PL-02 (off-site backups on, restore drill with real property) →
PL-04 (hosted capacity on the production machine size, CPU quota understood) → PL-13 closed beta → PL-14 → PL-15 → owner go.
PL-05 high findings and PL-11 bans block PL-13 (strangers join there).

**Parallel without clashing:** PL-05 (read-only audit), PL-08 (simulation tools exist), PL-09 (journeys on staging), PL-12 (with
the marketing thread), dependency upgrades. PL-07 waits for the crafting gate; it must not start a competing crafting project.

## 4. Workstream plans

Each row in the tracker carries owner, dependency, priority, acceptance, tests, PR and evidence. Summary of approach:

- **PL-01** Finish the owner's hosting steps one at a time (HOSTING_HANDOFF §3); prove each with the ops probe and the deploy smoke
  test: realm through Cloudflare (WSS through the orange cloud), origin lock refusing direct hits, player IP seen correctly,
  production/staging isolation (separate Supabase orgs, Fly apps, GitHub environments), DB certificate verification
  (`DATABASE_CA_CERT`), auth emails and rate limits, version compatibility (`/api/config` release, migrations), deploy and
  rollback procedure rehearsed on staging, costs and bandwidth recorded.
- **PL-02** Switch on off-site backups (R2 + age key: owner steps), make a production deploy refuse to run without a pre-deploy
  backup once the realm holds players, monthly drill, plus a **property drill**: a populated realm (bots with inventories, bank,
  houses, pets, vendors) backed up, restored into an isolated database, a server booted on it, every character's property and the
  ledger compared. Auth identities: Supabase project backups (Pro: daily) documented with their restore path; RPO/RTO written.
- **PL-03** Alerts from what exists: a scheduled GitHub workflow that probes health/metrics through Fly and opens an issue / pings
  Discord on failure (free), Fly's own metrics for CPU quota and memory, a stalled-tick watchdog, runbooks for the eight incident
  types (four exist in RUNBOOKS.md), maintenance announcements via GM notices.
- **PL-04** Hosted, not mocked: bots driven from a GitHub runner against staging over the real WebSocket, staging resized to the
  production machine for the run. Ramps 25/100/250 (500 if justified), login storm, capital crowd, PvP groups, economy roles; the
  CPU-quota balance watched the whole time; a 24 h soak. Certify a player number with headroom, then set admission (and a queue if
  needed) below it.
- **PL-05** Independent read-only audit (security agent) of the trust boundary and the list in the brief; dependency upgrades;
  history secret scan; findings → regression tests → fixes.
- **PL-06** Item lifecycle matrix online with failure injection at persistence boundaries (many kill tests exist: MP-07-01,
  CRAFT-19a, QA #434/#492/#506): fill gaps, do not redo.
- **PL-07** After CRAFT-23: population sims 20 → 3,000 (economic model) × 7/30/90 days with the existing economy sim.
- **PL-08** Re-run weapon balance v2, weapon matrix and server parity after every gear change; add spells, archery, pets, group
  fights; no new combat mechanics.
- **PL-09** Fresh accounts on staging without GM help, 15 min / 1 h / 5 h journeys per build; 20 h by real testers in PL-13.
- **PL-10** Owner device tasks (Windows, Mac, Deck, iPhone, Android, tablet); size and load numbers from the build.
- **PL-11** Durable bans, suspensions, mutes, reports with evidence, audited actions, GM MFA (Supabase MFA on GM accounts),
  community rules separating in-game crime from real harassment.
- **PL-12** With the marketing thread: realm status from the real realm, registration, gate, wiki accuracy, support contact,
  privacy/terms drafts for owner review, asset provenance.
- **PL-13/14/15** Closed founders' beta (20–50) inside certified capacity, then a public stress weekend, then a named release
  candidate and freeze. Wipe policy is the owner's.
