# Living world, part 2: road encounters, travelling bards and town criers

Owner ask (Asmax, 2026-12-11, launch list): "more random encounters, travelling bards and town criers that announce events". This note is the contract for the code in `shared/roadlife.js` (rules), `src/roadlife.js` (offline) and `server/src/world/roadlife.ts` (online).

## Principles

- **One core, two runtimes.** Every decision (where a bard is, what a crier says, what an encounter is) is a pure function in `SF_ROADLIFE` of the world clock, exported data and a hash. The game and the server run the same function over the same data, so offline and online agree without syncing anything.
- **Nothing saved.** No save format change. Bards and criers are rebuilt from the clock; encounter people and beasts vanish when unseen. Online, encounter beasts are `passing` creatures from `enc:<type>` spawners (max 0) and are never written to `world_state`.
- **Only our own names.** Bards, songs, criers and lines are Anniabreen's.
- **Cheap.** Road paths are planned once (offline incrementally, 20,000 search nodes a frame; online they are exported). Thinking runs once a second (offline) or every 20 ticks (online); at most 3 live encounters near a player.

## Travelling bards

`RL.BARDS`: five bards, each with a round of stops `[venue, play hours, road hours]`. The round repeats; `bardAt(b, absHour)` gives the stop, whether the bard is playing or on the road, and how far along. On the road the bard walks a path planned between the two venues (SIM search with doors open, string-pulled over standable ground; export fails if any point is not standable on the server's collision). Playing, the bard sings a song line every `BARD_EVERY` seconds when a player is within 16 m.

| Bard | Round |
| --- | --- |
| Merrow Quill | Abeerdoom: Exchange market, King's Rest, the Gull |
| Elsbet Larkin | Mynoc inn and market, the cart road to Vespar, Vespar market and inn, back |
| Sabeth Reedpipe | Moonglen market and inn |
| Quentin Fennick | Southwatch market, the long road to the Vespar fish hall, back |
| Wynn Harrowgate | Brackenwold market and inn |

## Town criers

`RL.CRIERS`: one per town (Abeerdoom, Mynoc, Vespar, Brackenwold, Moonglen, the Quay, Southwatch), standing by the market. Every `CRY.every` seconds, only with someone within `CRY.hear` m, the crier takes turns: the hour ("Oyez! … all's well"), the news, then a ship due or town gossip.

News (`newsLine`, kept 24 game hours, a line is called for 6 hours, duplicates within an hour dropped): a merchant raided, a camp cleared, a boss slain (where), a guild war declared, a murder reported, beasts or brigands on the roads (from encounters), an expedition back. Offline it comes from the world bus (`CampCleared`, `ActorKilled` of a boss, `CombatStarted` ambush, `MurderReported`, `ExpeditionEnded`); online from `World.event` (raid strikes, cleared camps, boss deaths), guild war declarations and counted murder reports. Every crier tells all the realm's news; a line names the town nearest to where it happened.

Ships are a timetable of flavour lines for now; real ships (PR #403) can feed news later.

## Encounters

The wild land is cut into 48 m cells (`ENC.cell`). Each cell carries a code exported from the build: danger band (by distance to the nearest town shrine: near 200 m, mid 420 m, far), terrain kind, and a starter flag (within 350 m of Abeerdoom's gates). Protected ground, dungeon levels, the storey sea, camps and sites have no code.

Every 150 s slot (`ENC.slot`) each coded cell near a player rolls once (`encRoll(code, cx, cy, slot)`, a hash: the same for everyone): chance by band (0 / 38 / 46 / 52 %), then a type by weights: pilgrims, a pedlar, a lost traveller, a herd, a beast pack or brigands; fiercer packs and bigger brigand bands farther out. In starter cells only peaceful folk or one starter-fair beast (grey or timber wolf), matching the starter grounds rule.

An encounter appears 20–30 m from the player, out of the way. People walk toward the nearest shrine or market and speak when you come near; the lost traveller follows you once you are within 6 m. Brigands shout and attack. Members leave after `ENC.life` seconds, or once far and unseen and not fighting. Offline, people can be attacked like any townsperson; online they cannot yet (the same as online townsfolk).

## Tests

- `tests/server/unit/roadlife.test.ts`: export (roads standable with doors open, walking pace, a crier per town, grid, spawners, bad data refused, old export without roadlife), bards on the clock, criers with listeners and news, encounters (announced, passing, leaving unseen), starter rule and determinism.
- `tests/world-smoke/crowdwalk.py` (in `run.py`): passers-by and creatures step round each other (`SF_MOVEMENT.crowdSteer`), and a passer-by heads for the nearest town on its own land (`RL.lands`, `RL.nearestOnLand`: Brackenwold is an island, 2026-12-14).
- `tests/world-smoke/roadwalkers.py` (in `run.py`): the passers-by walk on the navigator (offline) or a tile path (online), not straight at the goal (2026-12-14, the owner's report of pilgrims pinned on Abeerdoom's cemetery fence).
- `tests/world-smoke/roadlife.py` (in `run.py`): the same in the browser, plus talking, a kill, nothing saved, save and reload.

## Open follow-ups

- Pedlars are flavour; trading with them is not built.
- Online passers-by are not attackable.
- Ships: a timetable until real ships land.
- Boss news online names no place yet.
