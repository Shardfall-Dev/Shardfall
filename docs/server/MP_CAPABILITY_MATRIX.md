# Multiplayer capability matrix (Stage 00)

> **Historical: this audit is from v0.154 (2026-12-04) and is out of date.** Most rows have changed since (dungeons, guards, law, housing, vendors and more are now online). For the current status of every feature use [../website/FEATURE_STATUS.md](../website/FEATURE_STATUS.md). Do not copy status words from this table into public text.

`main` `3fd1cb97` (v0.154), 2026-12-04. Status words as in [MP_BASELINE.md](MP_BASELINE.md). "Path" traces client input →
protocol → server handler → persistence → reply → client. Evidence: file:line, a test that ran in this audit (see the
baseline's test table), or a probe. A capability is VERIFIED only when a test or probe exercised it here.

Column key: **Auth** = account/session/ownership checked; **Range** = reach or line of sight checked server-side;
**Durable** = how the result is stored; **Ack** = when the client is told it worked.

## 1. Platform, identity, connection

| Capability | Path | Status | Evidence / gap |
| --- | --- | --- | --- |
| Email sign-up, confirm, sign-in, reset | `online.js` → `/api/auth/*` → Supabase Auth → encrypted cookie session | VERIFIED | `auth.test.ts` (16/17), `online_flow.py` |
| Google / Apple sign-in | `/api/auth/oauth/:p` → PKCE → callback | PARTIAL | Passes in CI; failed here only because GoTrue cannot reach Google from the sandbox |
| CSRF, origin check, client header | `auth/guard.ts` | VERIFIED | `auth.test.ts` |
| Session revocation closes sockets | `gateway.closeSessions` + 30 s recheck (`gateway.ts:307-312`) | VERIFIED | `realtime.test.ts` |
| Character creation (server-generated kit, stats, ids) | `/api/realms/:r/characters` → `validateCreation` → insert | PARTIAL | VERIFIED for quay/moonglen; **Abeerdoom start returns 500** (DB check constraint) — probe `abeer.test.ts` |
| Roster, delete with recovery, restore, purge | `characters/routes.ts` | VERIFIED | `characters.test.ts` |
| WebSocket upgrade (same-origin cookie, full session) | `gateway.ts:117-125` | VERIFIED | `realtime.test.ts` |
| One character per connection; takeover; one character per account per realm | `gateway.ts:190-223` | VERIFIED | `join-race.test.ts`, `realtime.test.ts` |
| Reconnect grace (10 s) and resume | `gateway.ts:255-265`, `world.add` resume | PARTIAL | Works; SF-QA-016/017/019 open, fixed in PR #271 (queued) |
| Resync on sequence gap | `gateway.ts:174-185` | VERIFIED | `net-order.test.ts`, `online_flow.py` forced gap |
| Ordered delivery (seq) | `gateway.send` | VERIFIED | `net-order.test.ts` |
| Message validation (unknown keys, types, ranges, size 16 KiB) | `shared/protocol.js` `parseClient` | VERIFIED | `unit/protocol.test.ts` |
| Rate limit per connection (40 burst, 20/s) | `gateway.ts:142` | VERIFIED | `realtime.test.ts` |
| Per-account / per-IP connection admission, global capacity cap | — | OFFLINE_ONLY n/a → **missing** | Many sockets per account may be opened before `hello`; no server-wide cap |
| Slow consumer handling | outbox 512 messages, socket buffer 1 MiB (`gateway.ts:288-294`) | PARTIAL | A 200-bot crowd is disconnected (SF-QA-021); fix WIP on `8iq6vo` |
| Release compatibility (build, rules, world, schema) | `welcome.world.hash` collision hash; client compares (`online.js` `owEnter`) | PARTIAL | Only the collision hash and protocol v8 are checked; no build id, rules hash, economy/population hash or schema range |
| Health / readiness / metrics | `/api/health` (503 on stall or fencing), `/api/ready` | PARTIAL | No event-loop delay, p95/p99 tick, DB latency, queue age, bytes per client |

## 2. Movement and world

| Capability | Path | Status | Evidence / gap |
| --- | --- | --- | --- |
| Walk / run intents, server speed, stamina, encumbrance | `move` → `world.input` → `MV.step` (`world.ts:243-255`) | VERIFIED | `movement.test.ts`, e2e "no corrections" |
| Client prediction + reconciliation, remote interpolation | `online.js` | VERIFIED | e2e |
| Speed / teleport hacks | directions normalised (`movement.js cleanInput`), credit ≤ 3 | VERIFIED | `unit/movement.test.ts` |
| Collision (world bin, doors treated as open) | `shared/collision.js` | PARTIAL | Matches the build on sampled points; **doors are always open**, no locks |
| Interest management (grid, enter/leave) | `world.ts:263-279` | PARTIAL | Works at 150 bots; crowd of 200 in one spot fails (021) |
| Stairs, `LEVELS`, dungeon pockets, two-storey upper floors | — | OFFLINE_ONLY | No stair handling in `server/src` (grep); Sunken Bell spawners/keepers excluded from export |
| Boats, ferries, packet boat, public moongates | UOR-1e: `voyage { at }` / `voyage { to }` ([VOYAGES.md](VOYAGES.md)) | VERIFIED | `unit/voyages.test.ts` |
| Doors, locks, keys | Doors: MP-05-01b (shut state per realm, `door` messages) | DOORS ONLINE; lockboxes and keys ONLINE (UOR-1e, [LOCKS.md](LOCKS.md), `shared/locks.js`); locked house doors wait for housing | `World.door`, `shared/collision.js` doors |
| World clock (day/night) | `creatures` clock, `welcome.clock` | VERIFIED | `creatures.test.ts` |
| Minimap / world map | client only | VERIFIED (client) | e2e shows world |

## 3. Creatures and PvE combat

| Capability | Path | Status | Evidence / gap |
| --- | --- | --- | --- |
| Spawners, wildlife AI, packs, flee (`preyFlee`) | `creatures.ts` | VERIFIED | `creatures.test.ts`, `unit/creatures.test.ts` |
| Population survives restart, catches up on downtime | `living.ts` `population` | VERIFIED | `living.test.ts`, `unit/living.test.ts` |
| War mode stance (peace default, never saved) | `war` → `world.setWar` | VERIFIED | `combat.test.ts` |
| Arm on a creature, melee swing (reach, LOS, timer) | `target` → `fightStep` (`world.ts:310-335`) | VERIFIED | `combat.test.ts` |
| Archery (aim, arrows used, flight, drift) | `world.ts:321-358` | VERIFIED | `unit/combat.test.ts` |
| Weapon procs (49 weapons, one each) | — | ONLINE (PvE, MP-05-02) | `docs/server/WEAPON_PROCS.md`; innate weapon numbers MP-05-02b; blade venom MP-05-02c (`unit/venom.test.ts`) |
| Creature blows, parry, armour regions | `creatureHits` | VERIFIED | `unit/combat.test.ts` |
| Skill and stat gain from combat | `combat.ts` `note` | PARTIAL | Gains happen; saved only with the 30 s position save or the next item save (`gateway.ts:90`) |
| Wear and breakage | `wornOut` | PARTIAL | Saved within 30 s (declared loss window needed) |
| Creature loot (rolled on the server dice) | `rollLoot` → remains | PARTIAL | Rolled server-side; remains are memory only |
| Bosses (scaled, tinted, flag) | — | OFFLINE_ONLY | Dungeons are not reachable online |
| Two players on one creature: one reward | `resolveSwing` → `p.hurt` once | UNKNOWN | No test with two attackers |
| Healing (bandages, potions, food) | `World.useItem` (`use.ts`) | VERIFIED (logic) | MP-05-03, `unit/use.test.ts`; creature venom, the cinder flask and the hotbar: MP-05-03b (`unit/use-b.test.ts`); weapon venom MP-05-02c; pets with MP-05-07 |
| Death → ghost, body with tradeable gear outside protected ground | `die` (`world.ts:374-385`) | PARTIAL | Works; body is memory only: **lost at restart** |
| Resurrect at a shrine / return to bound shrine | `resurrect` | VERIFIED | `combat.test.ts` |
| Disconnect during a fight | the old-school logout rule (D-05, [LOGOUT.md](LOGOUT.md)): five minutes in the world, attackable, unless in an inn out of combat or at one's own secure camp | DONE (vNEXT) | Who may attack or loot the body is D-06 / MP-07-00 |

## 4. Items, bank, shops, trainers

| Capability | Auth | Range | Durable | Ack | Status | Evidence / gap |
| --- | --- | --- | --- | --- | --- | --- |
| Equip / unequip | own item by UUID | — | queued tx (`saveInventory`) | before commit | PARTIAL | `items.test.ts`; ack-before-commit |
| Drop (stack or part) | own item | — | **ground not saved** | before commit | PARTIAL | probe `ground.test.ts`: dropped gold lost on restart |
| Take / take all from remains | own body only, 2.2 m | yes | queued tx | before commit | PARTIAL | `items.test.ts`, `pvp.test.ts`; full loot of others' bodies, an innocent's fresh body is a crime ([PVP_LAW.md](../design/PVP_LAW.md)) |
| Split / merge / merge all | own pack | — | queued tx | before commit | VERIFIED (logic) | `unit/items.test.ts` |
| Use / consume (bandage, potion, food) | own pack item; bandage on another character | 2 m (+0.5 lag) for a bandage | queued tx | before commit | VERIFIED (logic) | MP-05-03, `unit/use.test.ts`; containers: not online |
| Bank deposit / deposit gold / deposit worn / withdraw (capacity) | own item | 4.5 tiles of a banker | queued tx | before commit | VERIFIED (logic) | `economy.test.ts` |
| Shop buy (stock list, price, gear one at a time, capacity) | — | 4.5 tiles | queued tx | before commit | VERIFIED (logic) | `economy.test.ts`; the shelf since MP-04-01 (`unit/market.test.ts`) |
| Shop sell (40 %, starter gear refused) | own item | 4.5 tiles | queued tx | before commit | PARTIAL | Unlimited purse (faucet); no `SF.GEAR_SELL` premium; gold added without a capacity check (not a defect in normal play: gold 0.001 kg) |
| Trainer lessons (choose value, cap 33.0, paid in full) | — | 4.5 tiles | queued tx incl. skills (SF-QA-023) | before commit | VERIFIED (logic) | `unit/trainers.test.ts` |
| Stored item shape on load (non-stackable qty 1, known id, slot) | — | — | — | — | PARTIAL | Checked at creation only (`service.ts:76`); `characterFromRows` loads rows unchecked |
| Player-to-player trade (MP-06-02) | own backpack items by UUID, both traders' acceptance of one revision | 3 m (4 m keeps it open) | one transaction for both characters (`Characters.saveTrade`), journal op `trade` | after commit, to both | VERIFIED (vNEXT) | `unit/trade.test.ts`, `trade.test.ts` (pair write, injected failure, supply audit); [TRADE.md](TRADE.md) |
| Merchant stock, purses, restock (living market) | — | 4.5 tiles | world row `market` (60 s) | — | VERIFIED (logic) | MP-04-01, [MARKET.md](MARKET.md), `unit/market.test.ts`; the travelling merchant's cargo since MP-04-01b ([MERCHANT.md](MERCHANT.md), `unit/merchant.test.ts`); raids on it since MP-04-01c (`unit/raids.test.ts`) |

## 5. Skills (49) — online state

| Group | Skills | Online |
| --- | --- | --- |
| Combat | archery, fencing, macefighting, swordsmanship, wrestling, tactics, parrying, anatomy | PARTIAL: used and gained in PvE swings/blows; weapon procs online (MP-05-02) |
| Trainer-raisable | any skill in `SK.TRAINERS` for posted keepers | PARTIAL: value raised; most then have no use online |
| Healing | healing, veterinary | OFFLINE_ONLY |
| Magic | magery, meditation, evaluatingintelligence, resistingspells, inscription, spiritspeak | PARTIAL (MP-05-06: `cast` prep/hold/release, mana regeneration, Magery, Evaluating Intelligence and Resisting Spells learn online; inscription not yet; active meditation and learning scrolls online since MP-05-06b) |
| Gathering | mining, lumberjacking, fishing | ONLINE (vNEXT, MP-05-04): server-resolved strokes, shared nodes, tool wear, skill gain ([GATHERING.md](GATHERING.md)) |
| Crafting | alchemy, blacksmithy, bowcraft, carpentry, cooking, tailoring, tinkering, cartography, inscription, smelting, repairs | ONLINE (vNEXT, MP-05-05): server-resolved attempts at exported stations, quality and maker's mark, failure losses, tool wear, repairs ([CRAFTING.md](CRAFTING.md)) |
| Wild | animaltaming (pets follow, stay, attack; saved with the character: MP-05-07, `unit/pets.test.ts`), veterinary, animallore, herding (feeding and loyalty too: MP-05-07b, `unit/pet-care.test.ts`; friendly spells on pets: MP-05-07c, `unit/pet-spells.test.ts`) | VERIFIED (logic) |
| Wild | camping, tracking | Tracking VERIFIED (logic, vNEXT, UOR-1e): look, list and follow a trail on the server ([TRACKING.md](TRACKING.md), `unit/locks-tracking.test.ts`) |
| Bard | musicianship, peacemaking, provocation, enticement | VERIFIED (logic, vNEXT, MP-05-08c): songs at creatures resolved on the server ([BARD.md](BARD.md), `unit/bard.test.ts`) |
| Thief | hiding, stealth, snooping, stealing, lockpicking, poisoning, removetrap, detectinghidden | OFFLINE_ONLY, except Poisoning: blades and food online (MP-05-02c); Lockpicking, Detecting Hidden and Remove Trap on the world's chests (MP-05-09b/c); lockboxes (lock, unlock with their key, pick) and practice boxes (arm, Remove Trap) in the pack (UOR-1e, [LOCKS.md](LOCKS.md)); Hiding and Stealth online (MP-05-08a, [STEALTH.md](STEALTH.md)), Detecting Hidden also reveals hidden characters; Snooping and Stealing online on humanoid creatures and other characters (MP-05-08b, [THEFT.md](THEFT.md)) |
| Lore and misc | armslore, itemidentification, tasteidentification, forensicevaluation, begging; active anatomy, evaluatingintelligence and spiritspeak | VERIFIED (logic, vNEXT, MP-05-08d): resolved on the server with the game's lines ([LORE.md](LORE.md), `unit/lore.test.ts`); begging from townsfolk only |

Every skill is stored and survives online (skills JSON on the character); only the rows above marked PARTIAL can change
online.

## 6. Spells (64, eight circles of eight, `SF.SPELLS` magery.01-64)

**PARTIAL** since MP-05-06 (`docs/server/MAGIC.md`): the `cast` message prepares, holds (30 s) and releases on the server
with mana, reagents, range, line of sight and resistance. Online: the direct and delayed hits (magery.05, .12, .18, .30, .42,
.43, .51), Mindburst (.37) and the mends (.04, .29). The other 54 are refused at preparation (nothing spent) until their
group comes online: boons and hexes, wards, poison and cures, areas, fields, summons, travel, containers and the rest.

## 7. Living world (server side)

| System | Status | Notes |
| --- | --- | --- |
| Realm boot with nobody online, 5 s pulse, epoch claim | VERIFIED | `living.test.ts` |
| `core` row: id counter and combat/loot dice survive restart | VERIFIED | `unit/living.test.ts` |
| Creature population survives restart, settles off-screen | VERIFIED | `living.test.ts` |
| Ground: remains, piles, corpses through a restart | OFFLINE_ONLY on main; WIP `aes3qx` | Probe: lost |
| Market (stock, prices, purses) | OFFLINE_ONLY | needs `SIM.mkt*` (merged offline) |
| Townsfolk homes and schedules, Abeerdoom life, inns, upper floors | PARTIAL (MP-04-02) | the scheduled townsfolk keep their day online and walk it near players ([TOWNSFOLK.md](TOWNSFOLK.md)); not yet: fear, chairs, talk, upper floors |
| Guards, law, criminals | OFFLINE_ONLY | |
| Camps, patrols, ambushes, adventurers, expeditions, trader | PARTIAL (MP-04-04a) | camp strength and clearance online (a cleared camp stays silent, then trickles back; saved, caught up); the trader and raids on him online since MP-04-01b/c ([MERCHANT.md](MERCHANT.md)); sorties, patrols, ambushes, adventurers, expeditions still offline |
| Resource nodes (ore veins incl. `SF.DUNGEON_ORE`, trees, fish) | OFFLINE_ONLY | |
| Dungeons (6), bosses, Reduced gore option | OFFLINE_ONLY | |

## 8. Social, PvP, ownership, operations

| Capability | Status | Notes |
| --- | --- | --- |
| Overhead speech (range, clean, limit) | VERIFIED | `unit/chat.test.ts`, `realtime.test.ts` |
| Parties, guilds, ignore/report | UNKNOWN (offline) / ignore ONLINE (MP-08a, vNEXT) | ignore list online ([SOCIAL.md](SOCIAL.md)); report, player parties and guilds missing |
| PvP attack, notoriety, murder counts, guards | PARTIAL (vNEXT) | melee and arrows at characters, blue/grey/red, crimes, murder reports and counts, the murderer's penalty, full loot ([PVP_LAW.md](../design/PVP_LAW.md), `pvp.test.ts`); guards online and spells on characters are parts 2 and 3 |
| Full-loot of other players' bodies | BLOCKED | Body owner-only by design until Stage 02/07 |
| Housing, vendors | OFFLINE_ONLY n/a | future |
| GM: online list, notice, kick | VERIFIED | `gm.test.ts` |
| GM: individual accounts | PARTIAL | `GM_ACCOUNT_IDS` is optional; without it any account knowing the shared password elevates |
| GM in-world powers, RBAC, audit of item creation | OFFLINE_ONLY n/a | MP-09-02 (vNEXT): roles observer/moderator/admin (`GM_ROLES`), typed audited compensations (grant, revoke) with journal rows; spawn/teleport still offline only |
| Economy ledger, faucet/sink accounting | missing | counter trades are only logged (`gateway.ts:52`) |
| Backups, restore drill, runbooks | VERIFIED | MP-09-03 (vNEXT): `npm run db:backup` / `db:restore` / `db:drill` (`server/src/ops/backup.ts`, [BACKUPS.md](BACKUPS.md)), [RUNBOOKS.md](RUNBOOKS.md); `backup.test.ts` |
| PITR, staging/production split, scheduled backups, deploy | missing | no host (owner decision) |

## 9. Regression hypotheses from earlier QA (rechecked)

| Hypothesis | Offline (`tests/qa/adversarial-v0144.test.cjs`, 4/4 pass) | Online today |
| --- | --- | --- |
| Merchant selling ignores backpack capacity | Not a normal-play defect (slots unlimited, gold 0.001 kg) | Same: `economy.ts:97` adds gold with no capacity argument; cannot fail; keep a test |
| External-market payout creates currency | Documented open-market fallback (design, owner said "not a defect") | Different and larger: **no purse at all** online; every sale mints gold |
| Partial sales | Fixed offline (market says "that is all I can pay") | Online sells exactly `qty`; no purse, so no partial path |
| Multi-unit weapon purchase | Fixed | Online buy refuses `qty ≠ 1` for gear/non-stackables (`economy.ts:81`) — fixed |
| Non-stackable quantity > 1 | Fixed in shape/audit | Online: rejected on creation and by `SF.transfer`; **not checked when rows are loaded** (`game-rules-adapter.js:105-113`); only reachable with a corrupted DB row |
| Invalid item shapes | Fixed | As above |
| World metadata vs build version mismatch | — | Consistent at v0.154 (`export-world.py --check` passes). Risk remains at merge renumbering: the queue must re-export; client checks only the collision hash |
