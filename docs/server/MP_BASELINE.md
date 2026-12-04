# Multiplayer baseline (Stage 00)

**Audited:** `main` at `3fd1cb97` (build v0.154), 2026-12-04, against the master plan `docs/server/MULTIPLAYER_MASTER_PLAN.md`
(branch `docs/multiplayer-server-masterplan-20261204`, commit `ecadede8`, included in this PR unchanged).
**Status words** (used in every Stage 00 document): VERIFIED (run or reproduced here), PARTIAL (works for a subset, or a
required property is missing), OFFLINE_ONLY (the browser game has it, the server does not), BLOCKED (cannot be built until
another task lands), UNKNOWN (not checked yet). A handler existing is not enough for VERIFIED.

Companion documents: [MP_CAPABILITY_MATRIX.md](MP_CAPABILITY_MATRIX.md), [MP_RISK_REGISTER.md](MP_RISK_REGISTER.md),
[MP_BACKLOG.md](MP_BACKLOG.md), [adr/](adr/).

## 1. What the server is today

One Node 22 / TypeScript process (`server/src/index.ts`), Fastify 5.8.5, `ws` 8.21 via `@fastify/websocket`, PostgreSQL 16
(`pg` 8.16), Supabase Auth (GoTrue v2.186 in dev). About 3,000 lines of server code. A modular monolith already: keep it.

| Module | Lines | Role |
| --- | --- | --- |
| `server/src/app.ts` | 137 | Wiring, `/api/health` (503 on tick stall or fencing), `/api/ready` metrics, boot of the living world |
| `server/src/auth/*` | 490 | Supabase sign-in (email, Google, Apple), encrypted cookie sessions, CSRF, origin guard, provider recheck |
| `server/src/accounts`, `characters/*` | 320 | Account, character creation from validated choices (server-generated kit), roster, delete/restore, snapshot, item and position saves |
| `server/src/realtime/gateway.ts` | 335 | WebSocket gateway: hello, takeover, reconnect grace (10 s), heartbeat, rate limit, ordered send, one ordered save queue |
| `server/src/world/world.ts` | 561 | The 50 ms world loop: movement, interest grid, fights, arrows, remains, item and counter commands |
| `server/src/world/creatures.ts` | 448 | One creature population per realm from the exported spawners; AI, settle, pack/unpack |
| `server/src/world/combat.ts` | 73 | One swing / one creature blow on the shared rules |
| `server/src/world/items.ts`, `economy.ts` | 195 | Item ids and rows, loot rolls; banks, shops, trainers |
| `server/src/world/living.ts`, `store.ts` | 212 | Living World step 1: realm epoch claim, `core` + `population` rows, 5 s pulse, 60 s world save |
| `server/src/gm/*` | 115 | GM password elevation (scrypt hash from env), online list, notice, kick |
| `shared/protocol.js` | 161 | Protocol v8: strict client message validators (unknown keys, types, ranges) |
| `shared/movement.js`, `collision.js` | 171 | The one movement step used by server and client prediction |
| `shared/game-rules-adapter.js` | 142 | Loads the browser game's rules (`src/rules.js`, `skills.js`, `equipment.js`, …) into Node |
| `supabase/migrations/` | 4 files | `realms`, `accounts`, `sessions`, `auth_flows`, `characters`, `items`, `audit_events`, `world_state` |
| `server/data/` | — | `world.json` + `world.bin.gz` (collision), `population.json` + `ground.bin.gz` (spawners), `economy.json` (posts, prices) exported from the build by `tools/export-world.py` |

The client side is `src/online.js` (655 lines): title-screen accounts and roster, the online world loop with prediction,
reconciliation, interpolation, and an **allowlist** of HUD actions that may run online (everything else is held back with a
"not available online yet" note). That allowlist is the existing fail-closed boundary and should be kept.

### Simulation loop (verified by reading `world.ts:237-283`)
Per 50 ms tick: movement (input credit ≤ 3, at most one intent per tick on average) → fights, arrows, remains decay →
creatures → every 100 ticks the living-world pulse → interest management (16-tile grid, view 40 tiles, leave margin 4) →
flush. Every phase runs inside `World.guard`. No database call is awaited inside the tick (saves are queued promises).

### Persistence today (verified by reading and by probes)
| What | Where | When written | Fenced by realm epoch? |
| --- | --- | --- | --- |
| Character items + skills/stats/hp/ghost | `game.items`, `game.characters` | Queued right after each item/counter command (`gateway.ts:79-85`), one ordered promise chain; wear and arrows every 30 s | **No** |
| Position, stamina, combat progress | `game.characters` | Every 30 s, on leave, on shutdown (`gateway.ts:87-96`) | **No** |
| Realm id counter + combat dice | `game.world_state` key `core` | Every 60 s and at shutdown (`living.ts`) | Yes (`store.ts` save) |
| Creature population | `game.world_state` key `population` | Every 60 s and at shutdown | Yes |
| Creature remains, dropped piles, a dead character's body | memory only (`world.ts:78`) | **Never** | — |
| Merchant stock / purses | none: unlimited stock at list price, unlimited purse | — | — |

## 2. Test baseline (actually run, this audit)

Hardware: cloud container, 4 vCPU Intel Xeon @ 2.10 GHz, 15 GB RAM, Node v22.23.5, Python 3, PostgreSQL 16 + GoTrue
v2.186 + Mailpit from `server/dev/docker-compose.yml` (Docker Hub pulls worked this time). Load generator runs in the same
process as the server (as `bots.ts` is written), so tick timings include generator cost.

| Command | Result | Time |
| --- | --- | --- |
| `npm ci` | ok | — |
| `npm run typecheck` | **pass** | 3.8 s |
| `npm run test:unit` | **108 / 108 pass** | 6.1 s |
| `npm run migrate && npm run migrate` | ok (4 migrations; second run idempotent) | — |
| `npm run test:server` | **81 / 82 pass**, 1 fail: `auth.test.ts:154` "Google / Apple plumbing" got 400 instead of 302 from GoTrue's `/authorize`. Environmental: GoTrue cannot reach Google discovery from this sandbox; the same test passes in CI on `main` (`server.yml` run on `af7dce45`, success). | 1 m 59 s |
| `BOTS=150 DURATION=20 node --import tsx tests/server/load/bots.ts` | **ALL PASS**: 400 ticks, avg step 5.61 ms, max 27.4 ms, 0 overruns, 59,700 inputs, 0 dropped, 18.5 kB/bot/s, 69 actors in view on average, 2,931 creatures (117 active), 50 fighters, 0 world errors, 168 MB | 25 s |
| `CHROME=/opt/pw-browsers/chromium python3 tools/export-world.py --check` | **pass**: `server/data` matches `Shardfall_v0.154.html` (81 counters, 281 prices) | 21 s |
| `CHROME=/opt/pw-browsers/chromium python3 tests/e2e/online_flow.py` | **35 ok, 0 FAIL** (desktop Chrome + phone-sized touch Chrome; register, confirm, create, walk, see each other, forced resync, sign out) | ~4 min |
| `node --test tests/qa/adversarial-v0144.test.cjs` | **4 / 4 pass** (the v0.144 offline regression hypotheses are fixed in the offline rules) | <1 s |

### NOT RUN (with the command to run them)
| Suite | Why not | Command |
| --- | --- | --- |
| WebKit / iPhone 13 profile of the browser flow | WebKit not installed in this container | `E2E_WEBKIT=1 python3 tests/e2e/online_flow.py` (CI runs it) |
| `tests/e2e/live_world.ts` developer harness | Needs global Node Playwright + Chrome wiring; not in CI | `NODE_PATH=<global node_modules> npx tsx tests/e2e/live_world.ts Shardfall_v0.154.html --phone` |
| Production image | Out of scope for docs audit | `docker build -f server/Dockerfile -t shardfall-server .` |
| 200-bot crowd scenario (branch `claude/project-thread-8iq6vo`, `b0798dbd`) | Not on main; numbers below are the coordinator's report from that thread | `git checkout b0798dbd && BOTS=200 node --import tsx tests/server/load/bots.ts` |
| #140 hunters stress matrix | Open PR, not on main | `node tests/server/load/hunters.cjs` on that branch |
| Real phones, network switching, background/lock, high RTT | No devices / emulator here | Manual on the owner's son's Mac + a phone, or Playwright with `route` throttling |
| 2 h / 24 h / 72 h soaks, fault injection | Not built yet (Stage 10) | — |

Reported, not re-run: on `claude/project-thread-8iq6vo` a 200-bot single-spot crowd at Saltmarsh Quay disconnects all
200 as slow consumers on `main`; with that branch none disconnect but ticks average 29.7 ms and 21 of 595 ticks exceed
50 ms (budget: avg < 15 ms).

### Probes written for this audit (not committed; kept in `/mnt/project-files/multiplayer/stage00-probes/`)
Each is a `node:test` file run against the local stack: copy into `tests/server/_probe/` and run
`node --import tsx --test tests/server/_probe/<file>`.

| Probe | Result |
| --- | --- |
| `abeer.test.ts`: create an online character with town `abeerdoom` | **HTTP 500**. `game.characters.starting_town` check constraint (`20261128000001_server_foundation_v1.sql:84`) allows only quay, vespar, mynoc, skara, moonglen; the rules (`CR.TOWNS`) offer Abeerdoom and every template defaults to it. The online creator defaults to quay (`src/online.js:70`), so the e2e passes, but choosing the capital fails. |
| `fence.test.ts`: process B boots the same realm, process A is fenced (`/api/health` 503), then a player still connected to A buys 5 bandages | **Accepted and committed**: bandages 10 → 15, gold 100 → 90 in the database after A was fenced. |
| `ground.test.ts`: drop 40 of 100 gold, clean shutdown, restart | Pile seen while running; after restart `world_state` has only `core` + `population`, no remains, **40 gold gone** (DB holds 60). Same path for a dead character's body. |

## 3. Discrepancies between documents and code

| Document says | Code does | Evidence |
| --- | --- | --- |
| CLAUDE.md: "Abeerdoom is … every new character's start" | Online creation in Abeerdoom fails (500) | probe `abeer.test.ts`; migration line 84 |
| Master plan §2: "Track all 49 skills and 64 spells" | Registry confirmed: 49 skills (`SF.SKILLS`), 64 spells (`SF.SPELLS`); server uses 7 skills in combat (weapon skills, tactics, anatomy, parrying) and trainer lessons; 0 spells | `node -e "…load().SF.SKILLS.length"`; `combat.ts:33-67` |
| `docs/server/LIVING_WORLD.md` step 3 "Planned" | Correct; WIP exists on branch `claude/project-thread-aes3qx` (`2daccb0`, no PR) with a `ground` system design | memory + `git ls-remote` |
| Gateway header comment "nothing else the client sends can change game state: combat, items, gold … are refused" (`gateway.ts:13`) | Stale: items, counters, combat stance and resurrection are accepted commands since protocol v4-v8 | `gateway.ts:161-165` |
| `world.ts:140` "no gameplay command other than movement has a server handler yet" | Stale: `target`, `war`, `resurrect`, `item`, `counter` are handled | `world.ts:295-554` |
| `welcome.serverAuthoritative: false` | Movement, creatures, combat, items, economy are authoritative (`welcome.authoritative`) | `gateway.ts:229` |
| STATUS.md "Saving: at once after every command" | Queued after the reply is sent; success is acknowledged before commit | `world.ts:550-551`, `gateway.ts:79-85` |
| Living world "fencing: one process per realm" (rule 10) | Only world-state rows are fenced; character and item writes are not, and a fenced process keeps accepting commands | `store.ts` vs `service.ts:126-165`; probe `fence.test.ts` |
| Standing decision: 49 weapons, one automatic proc each | No proc runs on the server (`combat.ts` has none) | grep `proc` in `server/src` |
| Merchant buy-back (owner 2026-12-03, `SF.GEAR_SELL`) | Online sale is a flat 40 % (`economy.ts:47-51`), no material/quality premium, no wear reduction except work tools | `economy.ts` |
| Offline market (purses, "that is all I can pay for today") | Online merchants have unlimited purse and stock | `economy.ts:89-99` vs `game.js:3522` `mktSell` |

## 4. Answers to the brief's ten questions (short)

1. **Exists:** accounts, sessions, characters, the 50 ms authoritative world with movement, creatures, PvE melee and archery,
   death/ghost/resurrection, items (equip, drop, take, split, merge), banks, shops, trainers, overhead chat, reconnect grace
   and resync, GM notice/kick, living-world foundation (epochs, population and RNG saved), load and browser tests, CI.
2. **Verified here:** typecheck, 108 unit, 81/82 integration (1 environmental), 150-bot load, browser flow, export check.
3. **Incomplete:** everything after PvE melee — see the matrix: magic, gathering, crafting, consumables, taming, PvP and law,
   trading, townsfolk, stairs and dungeons, doors, quests, the market, ground persistence.
4. **Dangerous:** a replaced process still writes characters and items (P0); the ground, corpses included, is lost on every
   restart (P0); success is acknowledged before the commit (P0 before any player trade or PvP); unlimited merchant gold.
5. **Reusable:** the protocol validators, the movement/collision pair, the ordered save queue, `World.guard`, the
   `WorldSystem` contract and epoch claim, the shared rules adapter, the client allowlist, the load bot and browser flow.
6. **Under development:** #271 reconnect fixes (merge queue), crowd limit WIP `8iq6vo` (paused), ground system WIP `aes3qx`
   (stale, no PR), #140 load tests (open since 11-30), #223/#272 (offline only, no server overlap).
7. **Needs refactoring:** save path (fence + commit-before-ack + per-command transaction identity), gateway send queue
   (bytes, not messages), world interest loop under crowds, startup item validation.
8. **Do not change:** the stack, single-process-per-realm, protocol validator style, the shared rules as the one source,
   the 50 ms tick, movement credit model, offline isolation (online never reads `localStorage` saves).
9. **Highest-priority next task:** MP-02-01, realm fencing on every durable write (see backlog).
10. **Safe in parallel:** see `MP_BACKLOG.md` §"Parallel lanes".
