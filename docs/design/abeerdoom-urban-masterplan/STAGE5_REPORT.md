# Stage 5 — urban life

Built 2026-12-03 on `main` v0.131 (all of Stages 1 to 4 are merged). Read with [STAGE4_REPORT.md](STAGE4_REPORT.md), [STAGE0_SURVEY.md](STAGE0_SURVEY.md) (Abeerdoom had **0 townsfolk**) and MASTERPLAN §6 and §7. The next prompt is [STAGE6_HANDOFF.md](STAGE6_HANDOFF.md).

## Measured first

- Town life (`src/townlife.js`) runs shopkeepers, residents, guards and the cart merchant in the four old towns; `LIFE_TOWNS` also feeds the NPC adventurers, so Abeerdoom was left out of it (otherwise adventurers and the merchant would start routing through the capital). Mynoc adds its own people the same way (`src/mynoc-people.js`).
- Abeerdoom's 62 NPCs are 45 keepers and officials and 17 guards at fixed posts with no `life`. They stay exactly as they are.
- 45 homes (`AB.homes`), five inns, two quays, two markets, two gardens: all already built and decorated by Stages 1 to 4.
- The tier system (`src/tiers.js`) steps only actors near the camera; a far townsperson is placed by its schedule when it comes back into range (`lifeResume`). So 36 more actors cost nothing off screen. Guards are never below tier B, as before.
- Server: the Living World contract keeps the world server-side. The server does not simulate Abeerdoom's citizens, and `tools/export-world.py` exports only keepers and creatures, so online they are absent. No fake client actors were added to online play.

## What changed in the game

New `src/abeerdoom-life.js` (after `mynoc-people.js` in `build.sh`) and small hooks in `src/townlife.js` (`lifePlace`, `lifeDo`, `lifeResume`, `guardThink`, `lifeTalk`, `lifeDev`, and one `ablPopulate` call placed last in `lifePopulate` so no older actor's id moves).

| Who | Count | Day (game hours, each shifted by a seeded offset of ±27 min) |
|---|---|---|
| Market-day citizens | 14 | 06:30 up; 07:30 Exchange Square; 10:00 East market; 12:00 lunch at one of five inns; afternoon and early evening at Gazebo Garden, Lyre Garden, the square or the East market (chosen per person); 19:00 supper at an inn (indoors after nine); home 22:30 |
| Porters | 4 | cargo graph: dock → Customs House → King's Warehouse → Exchange Square market drop → dock (06:30–11:30 and 12:30–17:00) |
| Dock workers | 6 + 1 netmender | Royal Docks quay (4) or East quay (2) and the fish hall, moving along the working quay every 20–40 s; nothing parked on the pier |
| Gardener, scullion, groom | 3 | Crown Green, castle kitchens and service yard, the mews yard |
| Patrol guards | 8 | four sites (castle gate, Crown Bridge, East Gate, Exchange Square), a day watch from 06:00 and a night watch from 18:00 |

- **Activity graph, not a script.** Home → work or service → market or garden → inn → home, with hunger, fatigue and danger bending it (the town-life rules: a hungry citizen eats early, a frightened one goes indoors).
- **Cargo.** A porter loads at the dock, is stamped at Customs, stores the crate at the King's Warehouse (ledger `ABL.stock.ware`) and carries a stored crate on to the market drop (`ABL.stock.market`); `ItemTransferred` events are emitted. Moored boats stay scenery.
- **Shift change.** The relief sets out from the barracks (the Watch House for the East Gate) about seven game minutes early; the old watch waits at the post, says "All quiet at the East Gate.", and walks back. Event `ShiftChanged`.
- **No crowds at the banks.** Citizen spots are refused within 3.6 tiles of either bank door.
- First names are unique across all NPCs (the tests look NPCs up by first-name prefix): e.g. Odrun, Dunmar Hobday, Berrit Quayle, Cecily Fairweather, Watchman Ulric, Watchwoman Aldith.
- Overhead names, talk and inspect work as for any townsperson; the dev panel line shows citizens by act and guards by state.

## Measured after

| Gate | Result |
|---|---|
| Game day (24 game hours at full detail, `?tiers=off`) | no citizen or guard stuck, none inside a building footprint while at work, none inside a collider; dozens of cargo deliveries (the check asks for more than 20) and at least four shift changes |
| By the clock (tiers on, `lifeResume`) | 0 out of doors at 03:00, 14 or more at noon, 10 or more at 08:00, spread over 10 or more blocks |
| Named NPCs | all 62 unchanged, none gained a routine, none moved |
| Acceptance walks | within 10 % of the Stage 0 baseline with the citizens in the world (the existing section-5 walks) |
| Frame cost | the existing Mynoc comparison passes |
| Old towns | `tests/world-smoke/phase4.py` now looks only at the four old towns' people (it counted every townsperson); Mynoc people, Anniabreen, wilds and world smoke unchanged |

Tests run here: see the PR description (the full list with results).

## Findings the game-day test turned up

- A quay spot picked at x 314 was the West Bridge's water (x 312 to 319 is a gap in the standable row): a citizen never reached it. Quay spots now start east of the bridge, and every place is checked for footing, building footprint and bank thresholds; a place with no free spot sends the person home rather than to an unreachable point.
- Lunch at an inn across the city meant a path search of about a game hour; inns and afternoon stops are now the nearest three to each person's home. Abeerdoom's walks get a bigger search budget (400,000 nodes, the cart merchant's, in `lifeGo`).
- **Navigator gap, not fixed here:** the NPC navigator cannot find a way from the Lyre Garden (north-west bank) to the Gazebo Garden (north-east), although the player can walk it. Citizens are never sent between those two. Worth a look in a path-finding pass.

## Notes for later stages

- Evening life is inn-front only. The Lute Quarter's conservatory has a musician but no audience routine; a later pass could seat citizens at the bandstand.
- Citizens never use the banks or shops (they are scenery with routines, not customers); wiring them to service pockets is a future step.
- The server cannot simulate these roles. When it can, port `ABL_ROSTER` and `ABL_SITES` to the server's town step and drop the client copies.
- `ABL_ROSTER` is plain data: add a row to add a citizen (profession, base point for the home, work place key).
