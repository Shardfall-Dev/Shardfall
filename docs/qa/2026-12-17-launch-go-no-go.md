# Mega public launch QA — GO / NO-GO (2026-12-17)

Owner brief: Asmax, 2026-12-17 09:53 UTC. Audit input: branch `audit/launch-20261217-cargo`
(`docs/qa/2026-12-17-launch/README.md`, `probe.cjs`). Main at sign-off: `c023b1e` (v0.315 + #630).
Gates and thresholds: `docs/launch/RELEASE_GATES.md` (PR #597). This report feeds those gates and does not replace them.

> **Since then (2026-12-24):** #590, #595 and #596, named below as unmerged, landed together in v0.316. The rest of this report stands as signed off on its day.

## Verdict

**NO-GO for public launch. Capacity is now good enough for a closed beta, pending the 24 h soak.**

- One realm on Fly `performance-cpu-1x` 2 GB holds **150 concurrent players inside every tick and save gate**. Under the
  headroom rule (largest passing stage minus 30 %) that certifies **about 105 players**, which meets the owner's "at least 100".
- **200 players fails.** Steady state misses the tick-average gate (16.3 ms > 15). A 200-player login storm misses tick
  average, p99, the over-budget share and the save-age gate (17.3 s > 15 s). The owner's "headroom to about 200" is not met.
- No duplication, loss, failed save or world error was seen anywhere: load, storm, crash/restart suites and conservation.
- The gates still open (below) are infrastructure, auth, backups on hosted data, the 24 h soak, real hardware, community and owner sign-off.
  None of them is a gameplay defect found in this pass.

## 1. Save queue fix #608 on hosted staging (item 1)

Staging `anniabreen-test`, performance-cpu-1x 2048 MB (fra), image `20261217-094041-20c034ad` (v0.313, includes #608),
rules `ac740c79…`, 0 non-bot characters. Launch mix: every role, with the trader, banker, crafter and miner crowd at the Quay.
Numbers come from the raw report JSON, not the `ok` flag, because the judge gave false passes before #630.

### Ramp, 300 s per stage (run 50055393169)

| Bots | tick avg | p99 | worst sample p99 | > 50 ms | oldest save | ack max | save depth | db p99 | Fly busy | throttle | connected |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 25 | 3.48 | 9.0 | 20.4 | 0.13 % | 0.35 s | 1.07 s | 2 | 28.9 | 13 % | 0 | 25/25 |
| 100 | 8.14 | 17.6 | 37.6 | 0.12 % | 1.00 s | 2.26 s | 3 | 35.8 | 25 % | 0 | 100/100 |
| 150 | 12.86 | 25.2 | 46.1 | 0.50 % | 0.87 s | 2.26 s | 7 | 38.8 | 39 % | 0 | 147/150 * |
| 200 | **16.31** | 35.1 | 44.2 | 0.37 % | 1.65 s | 2.27 s | 8 | 47.1 | 46 % | 0 | 199/200 * |

\* The missing bots are churners mid-rejoin (leave and return by design). There were 0 refused or failed upgrades.

All stages ran at 20 ticks/s. Totals: 0 failed saves, 0 db errors, 0 world errors, 0 quarantined items, 0 duplicate ids,
`valueUnsaved` 0, and the CPU balance rose throughout. **#608 is verified:** the oldest save is 1.65 s or less, against the 15 s gate and
#608's 5 s target. Before #608 it was 59.5 s at 100 bots (`docs/launch/load/2026-12-17-staging-ramp-100.json`).
The largest tick cost is interest management: 0.7 / 1.7 / 2.8 / 3.7 ms per tick at 25 / 100 / 150 / 200, then creatures at 1.6 ms.
Interest is the first place to optimise if 200 is wanted.

### Login storm, 200 bots (run 50063492625)

All 200 characters were made and welcomed in 41.8 s. Login p50 was 3.13 s, p95 3.66 s and max 3.70 s, inside the 5 s welcome gate.
The 180 s window after the storm **fails**: tick avg 21.6, p99 52.0, worst sample p99 58.0, 1.20 % over 50 ms,
oldest save 17.3 s, save depth 77, ack max 27.0 s, db p99 66.5 ms, Fly busy 44 % avg / 62 % max, throttle 0.
There were still 0 failed saves, 0 duplicate ids and 0 world errors.

Not run: a 150-bot storm (offered to the launch lead), a 2 h hold at the certified size, and the 24 h soak.
The launch lead runs the soak on staging redeployed to v0.315, after #630.

Runner note: main's load runner now reads `game.account_sanctions` (#612). Against a v0.313 realm it dies, so the storm ran
from `claude/project-thread-aufi58` pinned to `20c034ad`. Staging must match main before the soak.

## 2. Pack-animal cargo (item 2): fixed, live in v0.315

Confirmed on v0.313, offline and online. A merged 300-ore pile left by a dead, released or disloyal pack animal refused
Take, Half and Take all for a STR 50 character; Take all stopped at the first refusal; the pile expires after 600 s.
The fix is PR #624 (landed in train #628, v0.315): `SF.EQ.pickupMost` / `SF.EQ.takeAll`, shared by the game and the server item op.
It takes the most that fits, and Take all continues past refusals. It never goes over the limit, never splits a non-stacking item,
and keeps range, rights, crime, expiry and journal behaviour. Tests (red on main first): `tests/server/unit/pack-pile.test.ts`
(two looters, expiry, conservation, unique ids, journal quantities), `tests/equipment.test.js`, and the pack pile in `tests/pet-smoke`.
`items.test.ts` now asserts the stricter contract. #590 (live pack controls) does not overlap and is still open.

## 3. Merchant payout weight and online conservation (item 3): fixed, live in v0.315

Confirmed: a sale added its gold with no carry check, in both market modes and online.
PR #623 (in v0.315): `SF.PAYOUT_OVERFLOW = 'bank'` pays coins that fit into the pack and the rest into the bank, and the keeper
says so. The sale stays atomic. The owner card is still open; `'refuse'` is a one-line switch.
Tests: `tests/server/unit/sell-capacity.test.ts` 6/6 (red on main first), `tests/backpack-smoke/sell-weight.py`, and a DB test showing an
overflow sale survives kill -9 and a restart with the same ids and one `shop_sell` row.
Conservation: `conservation.test.ts` 12/12, plus the harness with kill -9, DB drops and write failures at seeds 1, 7, 42, 617
and 2026, all OK. Restart suites (economy, trade, craft-crash, kill-loot, join-race, save-order, ack-commit, ground, ledger,
lost-commit) 51/51. W3 added seeds 31884 and 7, both OK.
Other payouts: PR #626 (in v0.315) applies the same switch to the architect and shipwright deed buy-backs, and to found or given
gold (hoards, begging, escort fees, offline contract rewards, quest purses). Work-order and quest goods already refused
for weight, and online contract rewards and vendor collections already paid to the bank. Tests: `tests/server/unit/payout-capacity.test.ts`,
`tests/backpack-smoke/payout-weight.py`.

## 4. Remaining test programme (item 4)

| Area | Result | Evidence |
|---|---|---|
| Audit probe on main | crafting matrix 1,353 plans / 2,706 outputs, 0 errors; 888/888 death cases | probe re-run on v0.313 |
| CI on main `c9d6cb58` | all 4 smoke and 4 world shards, server, soak, build green | check runs on c9d6cb58 |
| Server suites (local) | unit 1140/1140; integration all except `auth` (known local-env failure); realtime 12/12; 6-day economy sim 0 violations | `/mnt/project-files/qa-launch-2026-12-17/w3/W3_REPORT.md` |
| Journeys, desktop 1280×800 and touch 844×390 | Abeerdoom start; exceptional, material and durability survive save, reload and bank; horse buy, ride and death; mage spell; no page errors | W3 report |
| Journeys (v0.314) | gamepad 38/38; mine → smelt → forge → sell → bank → relog; shear → spin → weave (stations simulated); arrows → hunt → loot; First Iron mentor quest with a full bag (reward waits, paid once); horse death frames inside the cell (v0.314 fix) | `w3b/W3B_REPORT.md` |
| Trade + crash | pickaxe and exceptional mithril sword keep material, quality, durability and creator through trade; after SIGKILL and restart the buyer has both once, the seller none, no duplicate ids | W3b (socket level) |
| Two clients, PvP / Greenhand | Greenhand shield both ways (2 attempts, 2 refusals, 0 damage); veteran hitting an innocent goes grey; revoke line ×2; murder report after reconnect counted once; shrine restore | W4, real server + Postgres |
| Bug found by W4 | Greenhand revoke was saved only with the next 30 s position save (a crash restored protection) → **fixed, PR #625, live in v0.315** | |
| Gameplay audit (separate thread) | GP-02 shop weight checked before paying and GP-03 Greenhand stays in a party with a grey → PR #634 in line; GP-01 bandage buy/craft/sell gold loop waits for the owner | PR #631, #634 |

Not run, or run only at unit level: real phones, a real Steam Deck and Windows hardware (G9, owner); armour and weapon clipping
matrix and paper-doll alignment per slot; town walls blocking attacks, pets and moongate escape mid-fight on real sockets (unit tests only);
bandage on a grey; real email/Google sign-in under load (LV12); hosted restore including houses, vendors, pets and ships
(#602 still open); client FPS on real hardware.

## 5. Release gates (RELEASE_GATES.md)

| Gate | State after this pass | What closes it |
|---|---|---|
| G1 Infrastructure | open | production deploy and origin lock (launch lead) |
| G2 Authentication | unverified | real mail and Google runs on staging; sign-in under load (LV12) |
| G3 Backups | partly | hosted property restore drill (#602 open) |
| G4 Security | **passes once #597's criteria are re-checked**: #599 and #603 are merged (v0.315), the walls finding was fixed in #607 (v0.315) | lead confirms |
| G5 Persistence | **evidence green**: conservation at 7 seeds with crash injection, 51 restart suites, load runs with 0 dupes or losses, property-loss and weight bugs fixed (#623, #624, #625, #626) | still open from v0.311 QA: #590, #595, #596 are unmerged |
| G6 Capacity | **150 passes, 200 fails**; ~105 certified on perf-1x; 24 h soak and 2 h hold not yet run | soak on v0.315; optimise interest for 200 |
| G7 Economy | partly: every gold payout respects carry weight (#623, #626); GP-01 money loop open | owner call on GP-01; CRAFT-23 |
| G8 Gameplay | journeys pass offline and on local server; staging 15 min / 1 h / 5 h journeys not run | staging journeys |
| G9 Cross-platform | open | owner hardware results |
| G10 Moderation | code live (#612, #613 in v0.315); rules publication not verified | lead |
| G11 Community, G12 Website, G13 RC, G14 Owner | open | launch lead and owner |

## What still prevents public launch

1. 24 h soak on v0.315, and a 2 h hold at the certified size (G6).
2. 200-player headroom: tick average and storm save backlog. Optimise interest, or cap admission at about 150 per realm for launch (owner call).
3. Unmerged QA fixes from v0.311: #590 (live pack and hold parts), #595 (bank journal rows), #596 (architect weight).
4. GP-01 money loop (owner decision); GP-02/GP-03 (#634) to land.
5. Hosted restore with full property (#602), real-mail auth, production infrastructure, real hardware, community channels,
   release candidate and rollback, owner sign-off.

Raw logs: `/mnt/project-files/qa-launch-2026-12-17/load/` (project files); worker briefs and reports are in the same folder.
