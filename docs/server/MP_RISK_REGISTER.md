# Multiplayer risk register (Stage 00)

`main` `3fd1cb97` (v0.154), 2026-12-04. Priorities as in the master plan: **P0** security, duplication, data loss,
unauthorised authority, critical correctness; **P1** core multiplayer function and operational reliability; **P2**
performance, expansion, more gameplay; **P3** convenience and future. Verdict: **CONFIRMED** (reproduced or shown by a test
here), **CODE** (follows directly from the code, not reproduced), **PLAUSIBLE** (needs a specific failure to happen; not
reproduced). Backlog ids refer to [MP_BACKLOG.md](MP_BACKLOG.md).

No real players, no host and no production data exist yet, so none of these is being exploited; they are gates for the
first hosted test.

## P0

| ID | Risk | Verdict | Evidence | Impact | Backlog |
| --- | --- | --- | --- | --- | --- |
| R-01 | **FIXED by MP-02-01** (every character and item write checks the realm epoch; a replaced process closes its sockets; `tests/server/fence.test.ts`). Was: **A replaced (fenced) process keeps accepting commands and writing characters and items.** Fencing covers only `game.world_state`; `saveInventory` and `savePositions` never check the realm epoch, and the gateway keeps serving sockets after `living.stats.fenced` turns true. | CONFIRMED | probe `fence.test.ts`: after B booted the realm and A reported 503, a buy on A committed (bandages 10→15, gold 100→90). `service.ts:126-165`, `store.ts` save, `living.ts:128` | Two writers on one realm during any deploy overlap or accidental double start: lost updates, rollback of a character to old state, and item rows moved between characters by `on conflict (id) do update set character_id` | MP-02-01 |
| R-02 | **The ground is not durable: dropped items, creature remains and a dead character's body vanish at every restart.** | FIXED (MP-02-02) | probe `ground.test.ts`: 40 gold dropped, clean restart, 40 gold gone; `world.ts:78` (`remains` map), `die` `world.ts:374-385` | A death away from protected ground plus any restart or crash loses the whole kit; drop-to-friend hand-offs are lost | MP-02-02 (reuse WIP `aes3qx`) |
| R-03 | **Success is acknowledged before the database commit.** `counter`, `item` and `inv` replies are sent from memory; the save is a queued promise (`world.ts:550-551` → `gateway.ts:79-85`). A failed save is retried but never reported; a crash before commit silently rewinds the character. **Mitigated (MP-02-03, vNEXT):** confirmed only after commit; a failed write is told at once. | CODE | `gateway.ts:65-85`, `world.ts:434-440` | A player is told a purchase, sale or deposit happened that is later undone. Acceptable for a solo-character change only if a loss window is declared; not acceptable for any two-party change (trade, loot of others, PvP death) | MP-02-03 |
| R-04 | **Split stacks can be duplicated when one character's save fails and the process dies before the retry.** A drop of part of a stack gives the part a new id; if the dropper's write fails (DB blip) and a taker's write succeeds, the database holds the full stack on the dropper and the part on the taker. **Fixed (MP-02-03, vNEXT):** items in transit (`World.settling`) are written only with their owner; fault-injection test `ack-commit.test.ts`. | PLAUSIBLE | `rules.js:529-545` (part gets new uid/sid), `gateway.ts:65-70` (a failed job does not stop the chain), `service.ts:146-165` | Gold duplication (gold is a stack) under DB trouble plus a crash | MP-02-03 |
| R-05 | **Unlimited merchant gold online.** **Closed (MP-06-01, D-03 decided 2026-12-06: [SHOP_PURSES.md](SHOP_PURSES.md)).** Shops pay 40 % from no purse with no limit (`economy.ts:89-99`); offline merchants have finite purses and a documented open-market fallback. | CODE | `economy.ts:89-99` vs `game.js:3522` | Infinite faucet: farm creature loot and sell. An economy decision, but the master plan forbids silent unlimited liquidity | MP-06-01 (owner decision D-03) |
| R-06 | **No durable transaction identity or economic ledger.** Counter trades are logged to stdout only (`gateway.ts:52`). No command id, no dedup on retry, no faucet/sink totals. | CODE | `gateway.ts:52`, protocol has request `id` but nothing persists it | Cannot audit or reverse a dupe; retries after reconnect are not replay-safe once commands become two-sided | MP-02-04 (addressed: [ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)) |

## P1

| ID | Risk | Verdict | Evidence | Impact | Backlog |
| --- | --- | --- | --- | --- | --- |
| R-07 | **Online characters cannot start in Abeerdoom** (the capital and the owner's chosen start): HTTP 500. | CONFIRMED | probe `abeer.test.ts`; check constraint `20261128000001_server_foundation_v1.sql:84` | Any player who picks the capital or a template's default town in the creator fails creation | MP-01-01 |
| R-08 | **Crowds disconnect everyone.** 200 bots in one spot exceed the 512-message outbox and are closed as slow consumers; with the WIP fix the tick averages 29.7 ms. | CONFIRMED (coordinator's run on `8iq6vo`) | `gateway.ts:288`; `world.ts:263-279` | A busy capital or bank breaks the session for all | MP-03-01 |
| R-09 | **No connection admission limits.** No cap per account, per IP or per server; sockets can be opened and held without `hello`. | CODE | `gateway.ts:131-140` | Cheap resource exhaustion | MP-01-03 |
| R-10 | **Exceptions inside a command can leave half-mutated memory that is later saved.** *Closed for item and counter commands by MP-01-04 (World.command undo); a death is not covered yet.* `item`/`counter` handlers are not wrapped in `World.guard` with undo; an uncaught exception saves everything then exits (`index.ts:22`). | CODE | `gateway.ts:137,161-165`, `index.ts:17-22` | A bug mid-transfer can persist a partly moved stack | MP-01-04 |
| R-11 | **Release compatibility is partial.** Only protocol v8 and the collision hash are checked; rules, prices, population and schema can differ between client and server. Metadata is rewritten at merge time by the queue. | CODE | `gateway.ts:229`, `online.js` `owEnter`; v0.144 QA found a 0.144/0.145 metadata drift | Client shows wrong prices/rules; a half-deploy can run mismatched data | MP-01-02 |
| R-12 | **GM elevation can be a shared password.** `GM_ACCOUNT_IDS` is optional. | CODE | `gm/routes.ts:5,36` | Anyone who learns the password elevates (powers today: notice, kick) | MP-01-05 |
| R-13 | **Stored items are not validated on load.** `characterFromRows` trusts DB rows; `checkStoredItem` runs at creation only. `stamp` silently reissues duplicate item ids instead of quarantining. **Mitigated (MP-02-05, vNEXT):** rows that fail the rules are quarantined (`game.item_quarantine`) when a character is loaded into play; duplicate ids are counted and logged. | CODE | `game-rules-adapter.js:105-113`, `service.ts:76`, `items.ts:48-54` | A corrupted row (qty 3 dagger, duplicate id) is played and re-saved instead of flagged | MP-02-05 |
| R-14 | **Progress written on a 30 s timer.** Skill/stat gains, wear, hp and position are saved every 30 s or with the next item save; no declared loss window. | CODE | `gateway.ts:35,87-96,128` | Up to 30 s of gains rewound by a crash; fine if declared | MP-02-03 (declare window) |
| R-15 | **Combat logout.** A disconnected character stays 10 s (can be hit), then leaves the world entirely. | CODE | `gateway.ts:255-265`, `P.RECONNECT_GRACE_MS` | PvE: mild. PvP: an escape. Owner policy needed before PvP | D-05, MP-07-00 · **FIXED (vNEXT)**: the old-school rule ([LOGOUT.md](LOGOUT.md)): five minutes in the world, attackable, unless in an inn out of combat or at one's own secure camp; switching characters cannot cut it short |
| R-16 | **Metrics are thin.** No event-loop delay, tick percentiles, DB latency, save-queue depth/age, bytes per client in `/api/ready`. | CODE | `world.ts:97`, `app.ts:105-112` | Cannot certify the 25/100/250 targets | MP-03-02 |
| R-17 | **Database outage is invisible to players.** Commands keep succeeding in memory while saves fail; no degraded mode. **Mitigated (MP-02-03, vNEXT):** degraded mode refuses item and counter commands while a write is retried; `/api/ready` `saving`. | CODE | `gateway.ts:83,94` | Long outage + restart = large rewind | MP-02-03 |
| R-18 | **Online gameplay is a small subset** (no magic, gathering, crafting, use, stairs, dungeons, townsfolk, guards, PvP, trade). | CONFIRMED | Matrix | Not a safety risk (client allowlist fails closed); a scope gap for alpha | Stage 04/05 |

## P2

| ID | Risk | Verdict | Evidence | Backlog |
| --- | --- | --- | --- | --- |
| R-19 | Remains payloads send every item of every body in view to everyone in view (`world.ts:231`) | FIXED (vNEXT) | contents only to who opens them within 3 tiles (`openRemains`); others learn only full/empty | MP-03-03 |
| R-20 | Online sale price ignores `SF.GEAR_SELL` (owner decision 2026-12-03). **Closed (MP-06-01).** | CODE | `economy.ts:47-51` | MP-06-01 |
| R-21 | Weapon procs absent online (standing decision: one proc per weapon) | CODE | grep | MP-05-02 (closed for PvE: `tests/server/unit/procs.test.ts`) |
| R-22 | Stale comments and `serverAuthoritative: false` mislead the next builder | CODE | `gateway.ts:13,229`, `world.ts:140` | MP-01-02 |
| R-23 | Load test generator shares the server process; timings mix both | CODE | `bots.ts` | MP-03-02 |
| R-24 | Integration test for Google OAuth needs outbound network from GoTrue | CONFIRMED (here) | `auth.test.ts:154` | note in LOCAL_DEVELOPMENT |

## Owner decisions needed (not invented here)

| ID | Question | Why it blocks |
| --- | --- | --- |
| D-01 | Hosting provider, region, budget, staging vs production | Stage 09; no deploy without it |
| D-02 | Alpha persistence: wipe at beta, or keep characters? | Migration strictness for MP-02-* |
| D-03 | Merchant liquidity online: finite purses like offline (with or without the open-market fallback), or a deliberate fixed faucet? **Decided 2026-12-06** (delegated by the owner): finite purses per shop per realm, no fallback online, [SHOP_PURSES.md](SHOP_PURSES.md) | R-05 |
| D-04 | Acceptable loss window for non-economic progress (position, skill gains, wear): 30 s? | R-14 |
| D-05 | Combat logout rule (how long a disconnected character stays attackable) | R-15, Stage 07 · **DECIDED 2026-12-06** (Asmax: as in old-school UO): five minutes in the world unless in an inn out of combat or at one's own secure camp; [LOGOUT.md](LOGOUT.md) |
| D-06 | Full-loot rules: who may loot when, item exemptions, corpse decay, insurance (none in T2A) | Stage 07 · **DECIDED 2026-12-06** (Asmax: full loot, the Greenhand's first 5 hours excepted; the law copied from old-school UO): anyone loots a body; an innocent's in its first 90 s is a crime; [PVP_LAW.md](../design/PVP_LAW.md) |
| D-07 | Realm count and characters per account per realm | Stage 08/11 |
