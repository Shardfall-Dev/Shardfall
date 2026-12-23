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

Launch roles (PL-04, `--mix launch`: every role, shares below; the default mix above keeps only the classic seven):

| Role | Launch share | What it does | What it exercises |
| --- | --- | --- | --- |
| hunter / walker / miner / trader / banker / talker / churner | 20 / 12 / 9 / 7 / 5 / 7 / 6 % | as above | as above |
| crafter | 7 % | at the bench nearest the Quay with tongs, iron bars, pine and straps: makes lockboxes, three at a time (Tinkering 50) | crafting, station checks, inputs used up, exceptional rolls, craft saves |
| mage | 8 % | hunts with spells: Arcane Arrow at the nearest creature from 7 m, Lesser Mend on itself when hurt, meditates when low | casting, reagents, mana, spell damage, meditation |
| tamer | 5 % | at the rat and hare grounds nearest the Quay: tames the nearest wild one from 2 m, lets each tamed pet go 2 s later | Animal Taming, pets made and released |
| thief | 6 % | renounces its Greenhand standing, works the thieves' corner by the PvP field: snoops on another thief or a fighter, steals 1.2 s later | Snooping, Stealing, theft saves, crimes |
| pvp | 8 % | renounces its Greenhand standing, fights in groups of four (two a side) east of the Quay: war mode on the nearest bot of the other side, a bandage when hurt; a ghost walks to the shrine nearest its home | PvP blows, deaths, full loot, the PvP law (criminals, murderers), resurrection |

Gameplay roles (launch QA, PR #631 campaign, `--mix gameplay`: the owner's 200-player gameplay test; places, paths and the audit
in `tests/server/load/gameplay.ts`):

| Role | Bots of 200 | What it does | What it exercises |
| --- | --- | --- | --- |
| hunter / resurrect | 30 / 10 (40 PvE) | hunter as above; resurrect renounces its Greenhand standing, fights the Quay cemetery's undead (or the strongest creatures within 300 m) with no healing until it dies, walks as a ghost to the shrine, is restored and takes everything from its own body | deaths, resurrection, full loot of one's own body |
| pvp | 30 | as above | as above |
| miner / crafter | 15 / 15 | as above | as above |
| tamer / mage | 20 / 20 | as above | as above |
| trader / banker / trade | 5 / 4 / 6 | trade: pairs at the Quay bank; the leader opens a trade, each side offers a spyglass, a few bandages or a little gold, both accept once the offer has settled | MP-06-02 secure trade, the two-character transaction |
| dungeon | 15 | from the Sunken Bell's surface stair down level by level (a distance field to each stair down), fights what comes within 7 m, loots its kills, fights the strongest creature at the bottom; a ghost deep down returns at the bound shrine and walks back | dungeon stairs and levels, dungeon creatures, the boss level, deaths far from a shrine |
| sailor | 10 | buys a sloop deed from Bram Keelson (7,500 gold), places her on open water by the shore near him, boards, raises the anchor, sails forward and back, drops the anchor, goes ashore and dry-docks her; again | ships, the shipwright's counter, orders aloud, placing and docking (value commands) |
| houser | 10 | places a timber cottage from a deed on the nearest open land (the Quay's island is starter ground) or finds the one it owns; visits: opens the door with its key, goes in, secures a lockbox, puts a spyglass in or takes it out, goes out and shuts the door | housing, keys and doors, secure containers, house items |
| churner | 10 | as above (new and reconnecting players) | as above |

The audit (`--mix gameplay`, or `--audit` / `LOAD_AUDIT=1` with any mix): before the bots are made the runner reads the database
(the gold audit `auditSupply` and the item snapshot of `tests/server/conservation/invariants.ts`); after the bots stop and the save
queue drains it checks: gold supply by the journal equals the gold that exists (its drift unchanged from the start, so a realm's old
drift is not blamed on the run) and every bot character's gold matches its journal; every item id is in exactly one place (character
items, house items, the ground, contract parcels), no empty stacks, no duplicate ids; no retry key on two journal rows; the spyglasses
(no creature drops them, no shop needs them, no role uses them up: the trade bots swap them, the housers store them) are exactly the
start plus what was seeded; and every bot's character logs in again and receives its inventory. A write still landing gets two more
looks 10 s apart. The report carries it as `dbAudit`; a failure fails the run. What the population puts in packs before the first
login is recorded: gold as an economy-journal source (`op 'loadbot.seed'`, category `loadbot`), everything in `tally.seeded`.
On a hosted realm the bots' characters are played again, and the run before's may still be in the world, lingering after its
closing reload (D-05, 5 minutes). The server rewrites a character it holds from memory, so a stake written under it never enters
the game (the 24 h soak of 2026-12-18, segment 3: three "missing" spyglasses). So nothing is written before the realm holds no
character in the world (`/api/metrics` `realtime.inWorld`), or at most `LOAD_LINGER_SECONDS` (330) after the runner started
(`Population.settle`). A staked bot welcomed into a body the server still held is counted (`stake_in_live_body`) and fails the audit.

Restock loops (LV11): a role whose work runs out does what a player does, at the Quay's keepers (every shop buys any trade good,
paid from its D-03 purse; nothing is put in a pack after the first login, no database top-ups mid-run):

| Role | What runs out | Its loop |
| --- | --- | --- |
| crafter | iron bars, pine, tongs | a tinker: mines its own ore at the grade-1 faces nearest the Quay forge (seeded pick, Mining 20), smelts it at the forge (three ore a bar), buys pine from Pell, makes lockboxes; sells them to a keeper while its gold is under 150 (else, and what no purse pays for, it leaves them by the bench as before); a worn-out pick or tongs it buys again from Gus |
| miner | the face, the pick | on an emptied face (or one beyond its skill: grade 3 and 4 faces are no longer picked) it moves to another; sells ore to a keeper while its gold is under 200 (else drops it now and then, as before); a worn-out pick it buys from Gus |
| mage | reagents | loots its kills; under six Arcane Arrows' worth it sells what it looted to Sorrel and buys pearls, nightshade and the mending reagents; with none and no gold it fights with its fists for gold for up to five minutes |
| hunter, mage, tamer | the ground's spawns | aims only at creatures it can walk to from its ground (the ground's distance field, not across water or behind a wall) and gives one up after 25 s; 45 s with nothing in sight: on to one of the three nearest other grounds within 230 m; strayed off the ground's field, back along a 240 m field (laid out at start, as every field the bots walk). A tamer waits out Animal Taming's own delay (the refusal says how long) |
| pvp | bandages | takes what lies on a fallen fighter's body nearby (full loot); with none left buys more from Gus |
| trader | gold (each buy and sell loses 60 %) | buys only with 15 gold to spare and sells down a pile; spent out, fights for gold at the nearest hunting ground until it has 120 |
| dungeon | health | its bandages when under half (Healing 20) |

Errands go one at a time, 1.3 s between counter commands, a different keeper each time it sells (so no one purse is emptied);
a keeper away from its counter is given up after two minutes (`tally.errandsLost`). Bots open a closed door in their way (`door
{ i, open }`, as the page does), and the walking fields (`gameplay.ts flowTo`) no longer step through a thin wall between two open
tiles. `tally.restock` counts each purchase and sale by role and good, with `smelts`, `moved` (another face or ground) and `earning`
(spells of fighting for gold). Sailors, housers, trade pairs, bankers and resurrect bots use nothing up. A hunter's kill (the
server's death message for its target) counts as confirmed work, as a dungeon bot's does; its loot is a second outcome.

Gain pace (LV11): the server flags a character that gains skills and stats by use faster than its review limit (`gm/watch.ts`
`skill_gain`, 300 an hour by default), and the judge fails a run on any flag on an ordinary bot. A bot playing for hours keeps
under it as a player would by pausing: each working role has a budget of 20 gains that refills 4.5 a minute (so no hour holds
more than 290); with none left it leaves war mode and rests near its post until one is back (`tally.gains`, `tally.rests`). Trade
pairs wait 65–80 s after each completed trade (about 50 an hour) for the same reason (`trade_churn`, 60 an hour).

### GA2 roles (`--mix ga2`)

Gameplay audit II (PR #637) item 5 asked for its campaigns (PR #641, `tests/qa/2026-12-17-ga2-*.test.ts`, report
`docs/qa/2026-12-17-ga2-campaigns.md`) to run on staging with real connections and database persistence. The `ga2` mix plays them
as seven roles over the real gateway; their places and walking fields are in `gameplay.ts ga2Places` (laid out before a run). In
200 bots: 30 duelists, 30 raiders, 24 pet fighters, 30 gatherers, 20 estate players, 30 deck crew and 36 artisans. Pairs and groups
are filled in order of arrival (a bot's place among its role's bots), so a smaller run has fewer whole groups, not thinner ones.
The audit is on with this mix, as with `gameplay`.

| Role | Group | What it does | What it exercises |
| --- | --- | --- | --- |
| duelist | pairs | at a duel spot in the field east of the Quay (no watch); the pair takes turns to strike first, the other answers once struck (lawful); the strongest attack the mana allows (Magery circles 6, 4, 3, 2, 1), Greater Mend under 40 %, meditation when empty; a ghost reports its murderer 40 % of the time; the winner loots the body and, the pair being sparring partners, hands the loser's spellbook, spare reagents and the gold it took back at its feet once it stands beside it again (the loser picks the pile up; with no book it waits); a breath of 60-90 s between duels; reagents bought again from Sorrel (a murderer is refused there) | spells between players, reagents, mana, the PvP law (aggression, murder reports), full loot, deaths and restores |
| raider | fives | a party (the first invites the others as they come into sight, each accepts and switches party loot on) of veterans in plate delves Hollowdeep, Gilt Maw or Sorrowstone (tiers 3-5) from the surface stair level by level, fights what stands in its way, bandages itself, loots its kills and fallen members, and fights the boss at the bottom; a ghost is restored at the bound shrine (the nearest one it can walk back from) and walks back | parties, party loot, stairs and dungeon levels, tier 3-5 creatures and bosses, deaths far from a shrine |
| petfighter | pairs | on a wild ground of beasts near a shrine: tames a bear, wolf, boar or the like, sets it on the creatures about and loots the kills, feeds it every five minutes; the pair's first sets its pet on its partner's pet every four minutes (a crime) and the partner answers with its own; a bonded pet that falls is called back from its spirit with a bandage (bonding needs two hours of play with the pet: on staging, characters played again keep their pets); a beast too angry to tame is left for three minutes, and a ground with none left sends the pair's bot on to another of the grounds | taming, pet orders, pets against creatures and against pets, the law of a pet's attack, bonding, spirits and revival |
| gatherer | | four minutes each of mining, lumberjacking and fishing at the faces, trees and water nearest the Quay; an emptied node sends it on to another (they refill), and when every node near is emptied it moves on to the next kind; sells what it gathered to a Quay keeper, or drops some when too heavy; a worn-out tool is bought again from Gus | gathering of all three kinds, node depletion and refill, contention |
| estate | pairs | the owner places a cottage from a deed (or finds its own), opens it, walks to the middle of the room (round to the door again if it is shut out), secures a lockbox, locks a stool down, lists its visitor as a friend and opens the box to friends, puts a dagger in; the visitor follows it in, takes the dagger and leaves it on the floor for the owner to pick up. Even pairs hire a vendor (contract) the owner stocks with a dagger at 20 gold, the visitor buys and the owner collects; odd pairs give the house to each other every few rounds (transfer, accept) | housing storage and access lists, lock downs, vendors (stock, buy, collect), house transfer |
| deckhand | fives | captain, two crew, two raiders at a shore by the shipwright. The captain buys a sloop deed, places her, boards (her key opens the locked plank) and holds a muster at anchor for 150 s; the raiders (refused at the locked plank before her) and the crew board, the raiders attack the crew on the deck, the crew answers, the living loot bodies on the deck, the crew and raiders go ashore after 100 s; a ghost on a deck is restored at the bound shrine. Then the captain sails out, fishes from the deck for 30 s, sails back, goes ashore and dry-docks her. No ship cannons exist, so none are played | ships (place, board, orders aloud, leave, dock), deck combat, loot at sea, fishing from a deck |
| artisan | | one character's round: mines at the faces by the Quay forge, smelts, forges daggers at the anvil (straps from Pell), sells them to Harl, fights for gold at the nearest hunting ground, banks its gold at Odile and takes 80 back | mixed professions: gathering, smelting, crafting, selling, fighting and banking by one character |

These are veterans, as in PR #641's campaigns (test setup, said here): before the first login the population sets the character's
skills and stats (`VET` in `population.ts`; locked, so a run gains nothing on them and the skill-gain review limit is not touched by
them), packs a veteran's gear (plate, a broadsword and a heater shield for raiders; a broadsword for deck crews), which the bot puts on
at login with the page's own `item { op: 'equip' }`, writes the duellists' six spells into their spellbooks, and binds raiders, pet
fighters and deck crews to the shrine nearest their work. Stakes (`TOOLS`): reagents and 4,000 gold for duellists (reagents for about an hour of duels: a sparring pair has no income); 7,600 gold and a rod
for a deck captain (the sloop deed is bought from Bram Keelson); a cottage deed for an estate pair's owner and a vendor contract for
even pairs; meat and travel loaves for pet fighters; three daggers, a lockbox and a stool for estate players. Gold is journaled as
`loadbot.seed`, as for every role.

`load-staging.yml`: `mix: ga2`; `fail_idle_roles: true` fails a window in which a working role (the GA2 roles included) confirmed
nothing in its last quarter. A ramp `stages: 25,100` with `stage_seconds: 900` stays under 100 bots (no `large` needed).

New characters are Greenhands (no stealing, no PvP), so thieves, PvP fighters and resurrect bots say the renouncing line twice on
their first login, as a player would. `LOAD_DEBUG_ROLE=<role>` prints what that role's bots are told (not states or views).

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

## Login storm

`--mode storm --bots N`: every character is made at once (`POST /api/realms/anniabreen/characters`), then every bot connects at
once. The report's `storm` block has the creation and login (hello to welcome) p50 / p95 / max; a character that could not be
made or a bot never welcomed fails the run. The population is then held `--stage-seconds` and judged like a ramp stage.

## Hosted staging (PL-04)

`.github/workflows/load-staging.yml` (manual, `staging` environment) runs the population against the hosted staging realm
(https://anniabreen-test.fly.dev, a Fly shared-cpu-1x with 512 MB). Production is never played:
`tests/server/load/hosted-guard.ts` lets the runner play only a host on its staging list, refuses the production Fly app and any
`play.` / `www.` / `prod` / `live` host by name, and needs `LOAD_TARGET=staging`; at run time it also refuses a realm with more
than `LOAD_MAX_PLAYER_CHARACTERS` (20) characters that are not bots (read before any write) and a database whose sessions the
server does not accept (SERVER_URL and DATABASE_URL must be the same realm).

- Sessions are written to the realm's database (the `staging` environment's `DATABASE_URL` secret) with the realm's own
  `SESSION_ENCRYPTION_KEY`, read from the Machine over `flyctl ssh` and masked at once (never printed or stored). A bot has no
  Supabase user, so its session's provider check is put three days ahead.
- Bot accounts are stable (auth subject `loadbot:<role>:<i>`): a later run plays the same characters again (missing tools topped
  up) instead of filling the realm with new ones. A realm keeps at most one character per role and index ever used.
- Every bot comes from the runner's one address, so the job raises `WS_MAX_PER_IP` and `RATE_LIMIT_PER_MINUTE` on the staging
  Machine for the run when the population needs it (one restart) and puts them back afterwards (another restart).
- The bots say the release of the page the realm serves (`SF_RELEASE` in its HTML) in their hello, as a player's page would.
- Each sample also reads Fly's Prometheus: CPU busy share, the shared-CPU quota balance (`fly_instance_cpu_balance`) and
  throttling. A shared CPU runs on a 6.25 % baseline plus burst credit, so a load that fits in a short ramp can be throttled
  hours into a soak: each window reports `fly.balanceStart` / `balanceEnd` / `throttleMax`.
- `--stop-on-fail`: the ramp stops at the first failing stage. More than 100 bots or a soak over 2 hours needs `large: true`
  (the launch lead's go: CPU credit and cost).
- The job prints the whole report (aggregates only) in its log and step summary. Raw reports are kept in `docs/launch/load/`.

## Ceilings

A failing run still writes its report and exits 1. Each can be set by flag or environment.

| Check | Default | Flag / env |
| --- | --- | --- |
| world system errors (`/api/health` errors) | none | — |
| `/api/health` not ok (stalled tick, fenced) at any sample | none | — |
| bots disconnected by the server, slow consumers, failed save jobs, protocol errors to bots | none | — |
| bots never welcomed since the stage began growing (logins before the window count) | none | — |
| bots connected at the end | every bot that is not a churner (churners are judged by their own login errors) | — |
| database errors in a window | 0 | `--max-db-errors` / `MAX_DB_ERRORS` |
| world clock over a window | 19.5 ticks a second | `--min-tick-rate` / `MIN_TICK_RATE` |
| tick average (2-minute window): the mean of every sample after the first, and each sample on its own | 15 ms | `--max-avg-ms` / `MAX_AVG_STEP_MS` |
| tick p99: the mean of every sample after the first, and each sample on its own (the report counts the samples over) | 40 ms | `--max-p99-ms` / `MAX_P99_STEP_MS` |
| ticks over the 50 ms budget | 1 % | `--max-overrun-share` |
| command latency p99 (receipt to handled), at the end and at every sample after the first | 250 ms | `--max-cmd-p99-ms` |
| a confirmed-value command answered `saved` (receipt to after its commit), largest new in the window | 15 s | `--max-ack-ms` / `MAX_ACK_MS` |
| after the bots stop: save queue empty, health ok, no restart, no failed saves / db / world errors over the run | 60 s | `--max-drain-ms` / `MAX_DRAIN_MS` |
| save queue depth / oldest job at any sample | 200 / 15 s | `--max-save-depth`, `--max-save-age-ms` |
| login (hello to welcome) p95 | 5 s | `--max-welcome-p95-ms` |
| soak ≥ 1 h: heap growth over the second half (least squares) | 64 MB an hour | `--max-rss-growth-mb-per-hour` |
| soak ≥ 1 h: tick average, last quarter over first quarter | 1.5× | `--max-tick-drift` |

The tick defaults are MP-03-01's acceptance (average under 15 ms, p99 under 40 ms). Before 12-23 the report's `tick.avgMs` / `p99Ms` were the last sample's 2-minute window only; they are now the mean over the window's samples, the last sample is `lastAvgMs` / `lastP99Ms`, and `systemsMsPerTick` is the mean over the samples too.

The verdict fails closed (QA audit 2026-12-17, `docs/qa/2026-12-17-load-verdict-audit.md` LV01–LV09): a window whose telemetry is
missing, whose server counters go back (a restart), that handled no commands or in which the bots did nothing that counts as play
is INVALID, which fails the run. The judge lives in `tests/server/load/verdict.ts`; the 24 h joiner (`soak-join.js`) judges the
day from every segment's raw samples: segments s1–s5 once each, one realm, build, commit, machine and bot count, the server's uptime
keeping pace with the clock, and at least 23.5 h (of the 24 h plan) with every steady bot on and the realm healthy, counted only
between samples at most 5 minutes apart. `tests/server/unit/load-verdict.test.ts` holds the negative controls.

Workload (LV11): each window reports `workload.roles`: per role the messages that were work, the outcomes the server confirmed
back to that bot (a value command answered `saved`, a stroke that gave ore, a piece made, a spell released, a pet tamed, a theft
that took something, a blow between fighters, a hunter's quarry killed) and refusals, with the confirmed count in the window's first and last quarter.
`workload.idleInLastQuarter` names working roles that confirmed nothing in the last quarter (still trying into refusals, or given
up). It is logged and reported; `--fail-idle-roles` / `FAIL_IDLE_ROLES=1` makes it fail the window. Before the restock loops the
roles ran out of inputs within minutes (a 7-minute 30-bot soak: crafters, miners, PvP and tamers idle by the last quarter). With
them (2026-12-17, local, in-process, 30 minutes each, `--fail-idle-roles`): 30 bots of the launch mix and 80 of the gameplay mix
left no working role idle in the last quarter and raised no suspicious-activity flag (the 80-bot audit clean); both runs still
failed on the tick in their first two to four minutes (p99 45 and 85 ms; the old bots showed 114 and 116 ms there) and the 80-bot
run on its world clock (18.7 ticks a second), which are the server's, not the bots'. The switch stays off by default. Per-message rate limits are counted
apart (`tally.rateLimited`), not as protocol errors.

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

### Hosted staging, 2026-12-17 (PL-04)

The staging realm (Fly `shared-cpu-1x`, 512 MB, Frankfurt, build 0.311, commit a91e82d4; database Supabase through its pooler),
played from a GitHub runner (4 cores, AMD EPYC 9V74) by `.github/workflows/load-staging.yml`, launch mix, seed 1, 120 s a stage.
Raw reports with every sample: [docs/launch/load/](../launch/load/).

| Bots | Tick avg | p99 | Over 50 ms | Saves: deepest queue / oldest wait | Out | RSS | Login p95 | Fly CPU busy | Quota balance | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 25 | 3.6 ms | 14.3 ms | 0.16 % (4 / 2 429) | 9 / 3.2 s | 235 kB/s | 224 MB | 265 ms | 14 % | 4 621 → 3 601 in 2.5 min | pass |
| 100 | 11.0 ms | 37.5 ms | 0.5 % (13 / 2 400) | 194 / 59.5 s | 1.7 MB/s | 233 MB | 474 ms | 31 % | 4 502 → 1 227 in 2 min | **fail**: saves |

No disconnects, no world errors, no protocol errors, no failed saves, no items quarantined, nothing told unsaved at either size.

- The tick holds 100 players inside the gates (avg < 15 ms, p99 < 40 ms, < 1 % over 50 ms), close to the p99 limit.
- **Saves fall behind at 100.** The ordered save queue finished about 3.6 jobs a second (a job's p99 490 ms; database p99 45-54 ms
  per query from Fly to the Supabase pooler), so it grew to 194 jobs and a change waited up to 59 s for its confirmation. Nothing
  was lost, but a crash in that window would have lost up to a minute of play. Throughput of the save path against the hosted
  database is the first thing to fix before 100 concurrent players.
- **The shared CPU's burst credit drains.** Fly's baseline for a shared-cpu-1x is 6.25 %. The realm used about 8-10 % idle,
  14 % with 25 bots and 31 % with 100; the quota balance fell about 400 a minute at 25 and about 1 600 a minute at 100, so 100
  players would be throttled within about 3 minutes and 25 players within about 10-15 (not yet observed: throttling stayed 0 in
  these short stages). A capacity claim needs a longer run and a performance CPU, or a larger shared one; that is the owner's call
  (cost).


### GA2 mix, local, 2026-12-17 (gameplay audit II item 5)

In-process, a 4-core cloud container (Intel Xeon 2.1 GHz), local PostgreSQL 16, `--mode ramp --stages 100 --stage-seconds 1800
--mix ga2 --fail-idle-roles` (audit on with this mix). Three 30-minute runs; the first two found roles that ran out of work and were
fixed before the next. Raw reports in the project files (`qa-launch-2026-12-17/load/ga2/`).

| Run | Seed | Tick avg | p99 | max | Overruns | Out | RSS | Audit | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 7 | 9.1 ms | 15.3 ms | 18.0 ms | 0 / 35 962 | 860 kB/s | 463 MB | ok: drift 0, reload 100/100 | fail: duelist, estate, petfighter idle in the last quarter |
| 2 | 11 | 7.0 ms | 10.8 ms | 17.8 ms | 0 / 35 990 | 958 kB/s | 481 MB | ok: drift 0, reload 100/100 | fail: petfighter idle in the last quarter |
| 3 | 21 | 5.8 ms | 9.8 ms | 12.6 ms | 0 / 35 989 | 928 kB/s | 482 MB | ok: drift 0 (supply 40 232), 6 471 journal rows, 1 232 items, reload 100/100 | **all pass** |

Run 3: login p95 55 ms; no world errors, disconnects, reconnects or unsaved values (3 521 value commands saved). Confirmed work over
the 30 minutes (done / last quarter over first): artisan 1 631 (1.00), deckhand 3 884 (0.09), duelist 1 028 (0.32), estate 1 604
(0.66), gatherer 994 (0.03), petfighter 248 (0.73), raider 485 (0.17). Of the GA2 scenarios: 117 duels won, 903 duel casts, 22 murders
reported (27 ghosts chose not to), 29 kits handed back; 14 parties formed, 93 dungeon levels descended, 12 parties at the bottom,
296 kills and 801 boss engagements; 76 beasts tamed, 117 kills by pets, 65 pets lost, 4 pet-on-pet fights; 226 puts and 225 takes
in secure boxes, 96 vendor stockings and 90 vendor sales, 19 house transfers; 7 ship boardings by captains, 92 deck fights, 39 kills
on decks; 79 full artisan rounds (mine, smelt, forge, sell, fight, bank).

What the runs found and fixed in the bots (not the server): full loot strips the losing duellist of its spellbook (the winner now
hands it back with the reagents and gold), pet fighters left their grounds along paths no field covered (they now go back along a
laid-out field and bandage themselves), gatherers waited at emptied nodes (they now change kind), and estate owners stood in the
doorway (they now walk to the middle of the room). Not reached in 30 minutes: a bonded pet's death and revival (bonding needs two
hours of play with the pet). Gatherers and deck crews slow down late in the window (nodes near the Quay emptied; ships at anchor
waiting on the muster) without going idle.

## A profile from the staging machine

`load-staging.yml` takes `profile_after` (seconds after the bots start): 60 s of processor profile on the Machine itself, printed at the top
of the Report step as function names and shares (`tests/server/load/profile-remote.js`). Staging reads memory several times slower than a
development box, so a local profile does not show what costs most there. Positions are those of the code as tsx loads it.
