# Abeerdoom urban design atlas
Owner brief: 2026-11-30. Design-only package, based on main 60ac796849d532dbe75722c67cad0093341f69e7 (v0.106). The owner likes the existing streets and art; the square outside the bank feels random and the city quiet; north-facing entrances are hard to find. Do not rebuild the road network or replace the visual direction.
 
**Building shapes (2026-12-04):** how the city uses both orientations, L shapes and door sides is [MASTERPLAN.md §10](MASTERPLAN.md#10-building-shapes-orientation-l-shapes-and-door-sides). **Stage 5 is done** (urban life: citizens, shift guards, porters, dock workers): [STAGE5_REPORT.md](STAGE5_REPORT.md); next: [STAGE6_HANDOFF.md](STAGE6_HANDOFF.md). **Stage 4 is done** (trades, culture and homes): [STAGE4_REPORT.md](STAGE4_REPORT.md); next: [STAGE5_HANDOFF.md](STAGE5_HANDOFF.md). **Stage 3 is done** (East market, Royal Docks quays): [STAGE3_REPORT.md](STAGE3_REPORT.md); next: [STAGE4_HANDOFF.md](STAGE4_HANDOFF.md). **Stage 2 is done** (castle courtyard, Crown Green, Greymantle Hold yard): [STAGE2_REPORT.md](STAGE2_REPORT.md); next: [STAGE3_HANDOFF.md](STAGE3_HANDOFF.md). **Stage 1 is done** (authored zones + Exchange Square): [STAGE1_REPORT.md](STAGE1_REPORT.md). **Stage 0 is done: read [STAGE0_SURVEY.md](STAGE0_SURVEY.md) first** (measured corrections, the validated Exchange Square slots and baselines; it wins where it differs from the drawings). Then [MASTERPLAN.md](MASTERPLAN.md); use [IMPLEMENTATION.md](IMPLEMENTATION.md) for staged contracts and [CLAUDE_HANDOFF.md](CLAUDE_HANDOFF.md) for the next session. [ASSET_GRAMMAR.md](ASSET_GRAMMAR.md) defines placement by role and existing art. All graphics are editable SVG conceptual drawings, not runtime assets or measured collision captures.

## Visual atlas
| Drawing | Purpose |
|---|---|
| [01 City structure](01-city-structure.svg) | Existing named buildings, district envelopes, streets, bridges and proposed focus sites |
| [02 Existing Exchange Square](02-exchange-existing.svg) | Existing explicit prop candidates, before procedural passes |
| [03 Proposed Exchange Square](03-exchange-proposed.svg) | Functional zoning, route and candidate arrangement |
| [04 East Bank](04-east-bank.svg) | Smaller neighbourhood market, civic apron, pedestrian aisle |
| [05 Placement grammar](05-placement-patterns.svg) | Four repeatable architectural compositions |
| [06 Entrance reveal](06-entrance-reveal.svg) | Normal, approach and inside rendering states |

![Proposed Exchange Square](03-exchange-proposed.svg)

## Evidence and limits
Read src/abeerdoom.js, src/towndecor.js, src/game.js, docs/design/abeerdoom-plan.md, docs/server/LIVING_WORLD.md, docs/AI_TEAM_ROUTING.md and CLAUDE.md at the cited baseline. City geometry diagram parses 45 named building records, 9 district rectangles, 21 road lines and 7 bridge rectangles. It deliberately omits homes, exact shore shape and generated collision. Existing-square drawing shows source candidates, not a screenshot or final placement. Proposed polygons and coordinates are design hypotheses to be checked against generated world, route tests, existing landmarks and current main. No new sprites generated; no game code, assets, generated world or live site changed. No runtime tests claimed.
