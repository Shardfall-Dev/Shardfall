# Server Living World — design

Owner decision (Asmax, 2026-11-29): after Living World phase 7, the focus is the server, so that **the whole world simulates
online even when nobody is playing**. This document is the contract for that work. It is built in small pull requests, one
system at a time, each tested before the next starts (the same rule as `docs/WORLD_SIMULATION_MASTER.md`). Progress is the
table at the end and `docs/server/STATUS.md`.

## Where we start

| | Offline (browser) | Online (server) before this work |
| --- | --- | --- |
| World clock | Simulation seconds, paused while the game is closed | Wall clock since a fixed epoch: already runs with nobody online |
| Creatures | Living World phases 3, 6, 7: spawners, packs, camps, patrols, hunting, saved one by one | One population per realm, **made when the first character enters**, never saved: a restart repopulates the world |
| Townsfolk, guards, adventurers, the trader | Phases 4, 5, 7: homes, schedules, needs, fights, law, death | Only bankers, shopkeepers and teachers, standing at their posts |
| Market | Phase 7 (PR #118): stock, prices, purses | Unlimited stock at list price (since MP-04-01 the living market: [MARKET.md](MARKET.md)) |
| Expeditions, ambushes, healers | Phase 7 | None |
| World state through a restart | The save file | Characters and their items only |

## The contract

These ten rules are the part that is expensive to change later. Every later pull request follows them.

1. **The server owns the world.** Clock, creatures, townsfolk, market, camps, expeditions, bodies on the ground. A client is a
   window: it sends intents and validated commands, as today, and draws what the server tells it. The offline game is
   unchanged, and an offline save is never read by the server.
2. **A realm is always on.** Every open realm is booted with the server process, before any character joins, and ticks whether
   or not anyone is connected.
3. **World time is the wall clock.** `wt` is seconds since `CLOCK_EPOCH_MS` (a 120-minute day, as offline). Time the server
   was down still passed: at boot every system is told how long it was `away` and catches up by its own rule, with its own cap.
   Fights and other second-by-second timers keep using tick time and simply end at a restart.
4. **Two speeds of life.**
   - **Live**: within 56 tiles of a character. Stepped every 50 ms tick with the full rules. Nothing a player can see is
     ever simulated more coarsely than this.
   - **Abstract**: everything else, which with nobody online is the whole world. Not stepped. Advanced by the **world
     pulse** (every 5 s) with cheap rules: timers, schedules as a function of the hour, lazy catch-up by timestamps
     (`SIM.mktTouch`, `SIM.needsTick`), distant fights settled by `SIM.resolveEncounter`. Target cost: under 1 ms a pulse per
     realm, so an empty world costs almost nothing.
   - Going from abstract to live never happens in sight: an actor is put where its abstract state says it is only if no
     character can see that spot; otherwise it walks there (the offline `tierWake` rule).
5. **One module per system.** Each living system is a `WorldSystem` (`server/src/world/living.ts`): `key`, `version`,
   `restore(saved, away)`, optional `pulse(dt)`, `snapshot()`. The rules themselves stay in `src/world.js` (`SIM`) and the
   other shared modules, loaded through `shared/game-rules-adapter.js`. Nothing is re-implemented on the server. Every call
   into a system goes through `World.guard`, so a failing system is skipped and counted and never freezes the world.
6. **World state is rows.** Table `game.world_state (realm_id, key, version, data jsonb, saved_at)`, one row per system per
   realm. Saved every 60 s and at shutdown, only the rows that changed, all rows of a realm in one transaction so systems
   never disagree with each other. A row is capped at 2 MB.
   - If the database refuses that write for what a row holds, it is written again in parts: the id counter, then creatures,
     goods and gold together, then each stand-alone row by itself (`OWN_ROW` in `living.ts`). A part that is refused is logged
     and tried again at the next save. A new system is written with the goods unless it is added to `OWN_ROW`.
   - A row carries its `version`. A system reads every version it has shipped, or knowingly starts fresh.
   - If a row cannot be restored (bad data, a thrown error), the row is copied to `<key>.rejected`, the system starts fresh,
     and the error is counted. One bad row never blocks the boot.
   - If the rows cannot be **read at all** (database down), the server does not start the world. It never starts fresh and
     then overwrites a saved world.
7. **A player's value is written at once, the world's value may lag.** Anything that belongs to a character (items, gold,
   later a body's belongings, houses, vendors) is written in the existing immediate item queue. World-owned state (shop
   stock, a keeper's purse, where a deer stands) is written with the next world save, so a crash can roll the world back by
   up to a minute but can never duplicate or lose a character's property.
8. **Stable ids.** Every actor that persists carries the offline game's actor id (`npc:odile-banker`, `mon:rat:42`), issued
   by `SIM.newIds` from a counter saved in the realm's `core` row, never reused. `nid` stays the short per-process handle on
   the wire.
9. **Saved dice.** Each system draws from its own seeded stream per realm, and the stream's state is saved with the system.
   A restart never replays the same loot or the same decisions.
10. **One writer per realm.** At boot a process takes the realm's next **epoch** (a counter in `world_state`). Every world save
    checks it in the same transaction, and so does every character and item write (MP-02-01,
    [ADR-0001](adr/ADR-0001-realm-write-fencing.md): `assertOwner` takes the `_owner` row `for share`, `claim` takes it `for
    update`). A process that finds a newer epoch (a refused write, or its owner check every 5 s) has been replaced: it stops
    saving, closes every socket with 1013 and refuses new ones, reports `fenced`, and `/api/health` turns 503 so the host
    stops it. Run exactly one server machine per realm.

What a client may learn follows the existing rule: only what is within its view radius, plus whatever a counter or a
conversation shows. Abstract state is never sent.

## Build order

Each step is one pull request that ends with the same proof, the **nobody-online test**: boot the server with no clients, let
world time pass, check that the system moved by its rules, restart, check that the state came back and caught up.

| # | Step | What goes online | Depends on | State |
| --- | --- | --- | --- | --- |
| 1 | **Foundation** | Realms boot with the server; the pulse; `game.world_state`; epochs; the `core` row (ids, dice); the creature **population** survives restarts and catches up on downtime; creatures left mid-chase far from everyone settle at home | none | **Tested** (this PR) |
| 2 | Living market | Shop stock, prices that follow stock, keepers' purses, restock on the world clock (`SIM.mkt*`) | PR #118 merged | Done (MP-04-01): system `market`, `server/src/world/market.ts`, [MARKET.md](MARKET.md); purses: D-03, [SHOP_PURSES.md](SHOP_PURSES.md) |
| 3 | Bodies and the ground | Creature remains and dropped piles through a restart; a character's body written at once (rule 7) | 1 | Done (MP-02-02): system `ground`, `server/src/world/ground.ts` |
| 4 | Townsfolk | The build's named NPCs with homes and schedules: abstract by the hour, walking when live. Needs the navigation graph, homes and schedules exported by `tools/export-world.py` | 1 | Done (MP-04-02): `server/src/world/townsfolk.ts`, [TOWNSFOLK.md](TOWNSFOLK.md); no saved row (the clock says where everyone is) |
| 5 | Guards and law | Guards patrol and answer fights; notoriety and criminal flags online | 4 | Planned |
| 6 | Camps and the wild | Camp strength and clearance, road patrols, creature-versus-creature hunting, distant fights settled | 1 | Camp strength and clearance done (MP-04-04a); the rest planned |
| 7 | Adventurers and events | NPC adventurers, healers, the travelling merchant and ambushes, dungeon expeditions with their timers and deliveries to the market | 2, 4, 6 | In progress: the travelling merchant done (MP-04-01b): system `merchant`, `server/src/world/merchant.ts`, [MERCHANT.md](MERCHANT.md); raids on him by Brigand's Rest done (MP-04-01c): system `raids`, `server/src/world/raids.ts`; adventurers, healers, expeditions planned |
| 8 | Always-on hosting | One always-on machine and database for the realm, a metrics endpoint, a staging realm. **Hosting is the owner's decision** (`DEPLOYMENT.md`); until then the world lives only while a server process runs | owner | Waiting for the owner |

Steps 2, 3, 4 and 6 do not depend on each other and can run in separate threads, one task per thread.

## Step 1 — Foundation (what this PR builds)

- **`supabase/migrations/20261129000001_world_state.sql`**: the table, RLS on with no policies like the rest of the schema.
- **`server/src/world/store.ts`**: `PgWorldStore` (claim an epoch, load a realm's rows, save changed rows under the epoch
  check) and `MemoryWorldStore` for unit tests.
- **`server/src/world/living.ts`**: `Living` boots realms, restores systems in order, runs the pulse and the saves, and holds
  the two first systems:
  - `core`: the realm's actor id counter and the combat dice.
  - `population`: every creature as a `SIM.packCreatures` row (the offline save's own format and validator,
    `SIM.unpackCreatures`), each spawner's time to its next spawn, and the population's dice.
- **Catch-up for the population**: a spawner's timer runs down by the time away, and a spawner with vacancies gets the
  respawns it was owed, never above its cap and never in a character's sight. A creature whose saved spot is no longer
  standable (the map changed in a new build) is dropped and its spawner refills.
- **Settling**: a creature that was chasing, fleeing or hurt when the last character left its region used to freeze like that
  until someone came back. Now, after 30 s with nobody within the live radius of it or of its home, it is home, healed and
  idle.
- **`World.openRealm`**: makes a realm's population and keepers without a character. `Gateway`'s join path is unchanged.
- **`/api/ready`** reports `living`: realms, epoch, systems, last save, bytes, pulse cost, restore errors, `fenced`.
- No protocol change, no client change, no new build number.

### Not in step 1

Townsfolk, the market, bodies, camps and everything else in the table above. Creatures far from everyone still do not roam
(the offline game holds them too): they keep their place, their spawners and their graveyards keep their hours.

## Step 6, part 1 — camps (MP-04-04a)

The game's camps (`src/ecology.js` `ecoGenerate`: Kragmaw Camp, Greywolf Den, Brigand's Rest, Cutpurse Hollow, the Ashen
Barrows, Silkwood, Trollgate, Scalemire, Harpy Roost and the Hollowdeep and Wyrmhold mouths) keep their clearance online,
by the offline rules (`SIM.newCamp`, shared through `shared/game-rules-adapter.js`).

- **Data.** `tools/export-world.py` writes each camp into `server/data/population.json` `camps`: id, name, centre, `cap`
  (members when full), `recover` (seconds a cleared camp stays silent: 1500, dungeon mouths 900) and `trickle` (seconds between
  returns after that: 75). Every spawner with a `camp` must name one; the export and `loadPopulation` refuse otherwise.
- **Rules** (`server/src/world/creatures.ts`). A camp's spawners do not spawn while `canSpawn` says no. A member's death goes
  to `died`: the last one clears the camp (`campsCleared` in the world's stats; everyone viewing the camp's centre gets
  `combat { k: 'camp', ph: 'cleared', camp, name, clears }` and the game's line "… falls silent"). A member that leaves
  without dying (tamed, sunk at dawn, banished) goes to `removed` and never clears it. Each return after a clearance is a
  replenishment; the camp is whole again once it is full.
- **Through a restart.** The population row gains `camps`: per camp `ever`, `cleared`, `clears`, and the seconds left until
  recovery begins (`rec`) and until the next return (`next`), both moved on by the time the server was down (clamped to the
  camp's own times). Catch-up gives a cleared camp only the members it would have had while away (none before its recovery
  is out, then one per trickle); a camp never cleared refills as before. A row saved before camps were kept restores with
  fresh records counted from the members it holds. No migration, no protocol version change.
- **Not yet online.** Ambushes, adventurers and expeditions wait on steps 2 and 4. Trips and creature fights came with part 2.

## Step 6, part 2 — camp trips and creatures against creatures (MP-04-04b)

The camps' trips (`src/ecology.js` `ecoCampTick`, `src/patrols.js`) and creatures fighting and hunting each other
(`ecoThink`) run on the server by the offline rules, in `server/src/world/creatures.ts`.

- **Data.** `tools/export-world.py` adds to each camp in `population.json` its `trips`: for each kind of road trip its species
  make, the routes `src/patrols.js` `patRoute` gives in both directions down the nearest road (`[x, y]` waypoints, 22 m
  apart, every one standable), the old short sortie down the trail (`short`) and the waits; `raids: true` marks Brigand's
  Rest, which raids instead and sends no trips (as offline). Species gain `agg`, `prey`, `sated`, `call` and `sortie`.
- **Trips.** Once a second a camp whose time has come sends idle members of the kind that travels: Kragmaw's orcs and
  Scalemire's lizardmen patrol their road (120 / 100 m) and back, the Ashen Barrows dead walk theirs only at night and turn
  back at dawn, Cutpurse Hollow's bandits wait 60 s beside theirs, Greywolf's pack goes to one of its hunting grounds (the
  prey spawners 60 to 160 m away, `SIM.huntGrounds`, picked by the prey alive now) and may hunt only there. Near a character
  the leader walks the route step by step at 0.55 of its pace, the rest following; far from everyone the trip goes on at the
  same pace from waypoint to waypoint, and whatever hostile it meets (or the prey at its ground) is fought out at once. A
  leg it cannot finish in 90 s is skipped; a leader that dies ends the trip. Trips draw dice from their own stream
  (`patrols:<realm>`), so no other system's rolls move. Not saved, as offline: a member saved more than 25 m from home walks
  back after a restart; packs are saved as the creatures' own packs.
- **Creatures against creatures.** A creature near a character that has no character to deal with looks over the creatures
  around it every other look (about 0.9 s at rest): it runs from a predator (timid ones also from anything strange too
  close), goes for an enemy (faction hostility, or a territorial creature on its ground; never its own spawner's kin; one
  with a retreat rule only if it can win) or hunts prey when hungry (its meal lasts `sated` seconds), by `ecoThink`'s
  scores. Blows are stepped as against a character (telegraph, strike, recovery); the world resolves them species against
  species (`pets.ts` `beastBlow`) and tells those in view (`combat { k: 'tele' | 'hit' | 'miss' | 'death' }` with a creature as
  `t`). A creature that dies leaves remains with a loot roll (`killer` its killer's name); a predator that killed its prey
  feeds there for 12 to 20 s. A character in sight always comes first. Out on a trip, a creature fights from where it
  stands and walks back there after.
- **Distant fights.** Once a second, a fight between creatures only with nobody near any of them is settled at once by
  `SIM.resolveEncounter` from their numbers (accuracy, defence, damage, pace, armour, retreat rule), at most three a second:
  the dead die once (remains, camp and spawner counts, a predator feeds), the rest keep the health left and walk back; in a
  draw the side worse off breaks away 5 to 20 m, out of everyone's sight. A fight with a character, a pet, a summon or a
  practice creature in it or near it is never settled, nor a three-way brawl.
- **Cost.** Every ten ticks the population notes which creatures stand within 46 tiles of a character (in sight; a newcomer
  counts as in sight until the next look). One in the live radius but out of sight does not roam at rest; chasing, fleeing or
  walking home it steps every other tick, twice as far; it looks over other creatures only in sight; its trip hops and its fights
  settle as if nobody were near. A creature standing still is pushed apart every fourth tick (four times as far), grid lookups
  touch only the cells a circle reaches, and every creature is born with all its fields (the trip ones too) so the creature
  code keeps one shape and is not re-compiled. The 120-player step costs less than before trips (about 5 ms against 6.5 ms
  locally; `tests/server/unit/creatures.test.ts`).
- **Not yet online.** Raids on merchants, adventurers and expeditions (steps 2 and 4). Tests: `tests/server/unit/camp-trips.test.ts`.

## Step 6, part 3 — hidden creatures and their ambushes (MP-04-04c)

The game's hidden creatures (`m.hidden`: src/ecology.js, src/patrols.js, game.js aiMon, TASKS.search, src/magic.js unveil) run on
the server in `server/src/world/creatures.ts` (`conceal`, `reveal`, `ambush`) and `world.ts`.

- **Who hides.** A species with `hideChance` (exported with the species: brine smugglers .5, road bandits .3) lies hidden by that
  chance when it comes into the world and each time it gets home (not out on a trip). Cutpurse Hollow's bandits hide while their
  lurk trip waits by the road (and a short sortie of a kind that hides while it waits); walking back or the trip ending brings them
  all out. The roll draws from its own stream (`hiding:<realm>`), so no other dice move. Saved with the population (the game's own
  row flag); a reload keeps who is hidden.
- **Unseen.** A hidden creature is in no character's view (`actor.leave`, then nothing, as a hidden character) and cannot be chosen
  for a blow, a shot or a spell ("No valid target."); a cleave passes it by. At home it keeps still. It still senses characters
  and may go for one, unseen.
- **Ambush.** An enemy of characters that is hidden springs on the nearest character (not a ghost, not hidden) within
  `AMBUSH_RANGE` 2.4 m: it comes out, winds its blow up at once and shouts; those who meet it in the next 1.5 s get the shout with
  it (`actor.enter` `say: 'Ambush!'`). Out on a trip, the whole party comes out and fights from where it lay.
- **Found.** Any blow or spell on it (even one that does nothing) brings it out. Detecting Hidden finds one in its radius when
  `SK.detectBeats(skill, species hide or 0.8 of its difficulty)`; Unveil brings each one in its radius out on
  `MG.revealChance(Magery, Detecting Hidden, difficulty or 40, 0)`. `chest { k: 'found' }` and the Unveil event carry `mons`.
  Other creatures sense a hidden one as the game does (`SIM.detect` with `hidden`).
- Tests: `tests/server/unit/hidden-creatures.test.ts`.

## Step 6, part 4 — the wandering adventurers (MP-04-04d)

The six lawful adventurers of the offline game hunt, fight, heal, flee, die and come back in every realm, and answer Tobin's cry
for help: [ADVENTURERS.md](ADVENTURERS.md). Their own living system (`adventurers`) keeps them through a restart; with nobody
near they walk on at the same pace and their fights are settled at once. Tests: `tests/server/unit/adventurers.test.ts`.
