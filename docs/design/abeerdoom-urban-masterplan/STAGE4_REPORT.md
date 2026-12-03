# Stage 4 — trades, culture and homes

Built 2026-12-03 on the Stage 3 branch (PR #184, `claude/project-thread-g2syul`, which contains Stage 2 PR #180 and Stage 1 PR
#151; none merged yet) at `main` v0.116. Read with [STAGE3_REPORT.md](STAGE3_REPORT.md), [STAGE2_REPORT.md](STAGE2_REPORT.md) and
[STAGE0_SURVEY.md](STAGE0_SURVEY.md). The next session's prompt is [STAGE5_HANDOFF.md](STAGE5_HANDOFF.md).

## What changed in the game

Seventeen more authored zones in `TD_AUTHORED.abeerdoom` (`src/towndecor.js`, between the `stage4:begin/end` markers), same rules as
Stages 1 to 3: slots go through the normal `tdPut`/`tdFree` (nothing forced), then the rectangle is closed to every automatic
pass. 596 slots, all placed.

| Zone | Rect | Slots | Character |
|---|---|---|---|
| `lyre_garden` | [386, 906.5, 413, 938] | 44 | conservatory approach framed with beds and lamps (corridor x 400–405 kept empty), stone benches ring the bandstand, beds, lamps, shrubs and trees |
| `lute_north` | [386, 868.5, 413, 906.5] | 10 | the conservatory's back garden, a grove, King's Way lamps |
| `lute_quarter` | [413, 868.5, 474, 906.5] | 44 | the Lute & Laurel (front barrels and benches, courtyard behind), the north homes, North Road lamps |
| `lute_lane` | [413, 906.5, 474, 925] | 42 | bowyer, clothier (cloth line), guildhall (banners, planters), healer, homes; lamp pairs on Lute Lane |
| `guild_street` | [413, 925, 474, 961] | 63 | joinery and tannery fronts and service sides, Kingsforge racks, Steelward Armoury stands, homes |
| `crown_office` | [386, 938, 413, 961] | 14 | the Crown Office: planters, lamps, notice board and a signpost; trees behind |
| `crown_road` | [405, 961, 474, 1010] | 64 | homes, the Drawbridge (hitching rail, trough), the Mint (torch posts, racks); lamp pairs and planted trees along Crown Road, never on it |
| `east_north` | [507, 868.5, 640, 893] | 46 | North Road homes and the Lantern Gate inn with its courtyard |
| `east_orchard` | [507, 893, 548.5, 912] | 16 | Orchard Lane homes |
| `gazebo_garden` | [554, 895, 606, 944] | 54 | a loop of stone benches, beds and shrubs around the gazebo, lamps, a looser tree and shrub ring, four quiet corners |
| `east_lamp` | [507, 944, 548.5, 977] | 21 | Lamplighter Lane homes |
| `east_temple_street` | [498, 977, 548.5, 1008] | 41 | The Gilded Needle, Azure Spire, Mortar & Moon, Mercy House, homes |
| `east_temple` | [549.5, 962, 606, 1008] | 50 | the Hall of Lanterns (clear approach, braziers, lamps, beds, tree planters), the Watch House (torch posts, racks, stocks), homes |
| `east_lane` | [606.5, 962, 622, 1003] | 12 | East Lane homes |
| `east_gate` | [622, 981, 641, 1001] | 22 | see below |
| `east_row_w` | [498, 1027, 548.5, 1066] | 41 | Rivergate Trading House, the East Row homes (pots against the facade on the paving edge) |
| `east_row_e` | [586, 1026, 622, 1051] | 12 | the homes east of the bank |

- **Method.** The zones were first added empty, so the automatic passes left their rectangles bare. `tools/abeerdoom/stage4/gen.js`
  (run by `gen.py` inside a probe build that exposes `__DBG`) then tried every slot at its nominal spot and nearby fallbacks with
  the game's own `tdFree`, placed it with `tdPut` and exported the coordinates that worked; `splice.py` wrote the literal slot
  lists into `src/towndecor.js`. Slots that no spot would take were dropped, so every literal slot places on replay (checked).
  Kits per building (front on the street side, rear on the service side) and one rear composition per home are in `gen.js`; edit the
  slots directly in `src/towndecor.js` for later tuning, and re-run `gen.py` only to regenerate a district from scratch.
- **Homes.** Front: flowerpots on one side of the door, a planter, flowering shrub or more pots on the other. Rear: one of six
  compositions chosen by the home's number (vegetable plot and woodpile, washing line and barrels, beehives and a tree, chicken coop
  and hay, woodpile and sacks, two vegetable plots). The East Row homes have no yard on the street side (the wall stands on the
  paving edge), so their pots stand on the road tile against the facade.
- **East Gate.** The plaza is paved (x 624–636, y 985–995). Its road band (y 987.4–992.6) holds nothing. Lamps and three way-signs
  (bank, moongate, the East Road) stand on its north edge, two benches and lamps on its south edge; the rest bay on the grass south
  of it has four shade trees, a bench, a trough, a hitching rail, beds and a lamp.
- **Temple.** The Hall of Lanterns front is only two tiles deep before Temple Street, so its approach is kept clear; braziers, lamp
  pairs, beds and tree planters flank it outside the door corridor. Mercy House, the healer, is reachable along Temple Street.
- Not placed on purpose: any statue, stall, fountain, knight, lion or obelisk in these districts; Crown Road, Guild Street and
  every home door approach hold nothing.

## Measured results (this container, Chromium 1243 headless)

| Check | Result |
|---|---|
| Authored slots | 596 new slots, all placed at their coordinates (17 zones); earlier zones still 489 of 489; nothing automatic in any zone |
| Composition | 0 stalls, wells, statues, fountains in the new zones; Lyre Garden benches all within 9 tiles of the bandstand; the conservatory corridor and the East Gate road band are empty; every home has its front pair and a rear composition; no building door has a prop on its approach |
| Walk times (full stick) | within 10 % of Stage 0 (mine 13.1, arrival 118.6, banks 46.0, return 66.5, king 37.9, cargo 57.6 s; the smoke run prints the exact values) |
| Frame draw cost | passes (busiest square still inside Mynoc's cost) |
| Other towns | per-town count and hash of kit props unchanged (pinned v0.108 fingerprints still match) |
| Server export | `tools/export-world.py` re-run: colliders 8,396 (Stage 3) → 8,281; `shared/collision.js` matches the game on all 369,136 sampled points, creature footing on 108,202; `server/data/` regenerated |

Tests run here: `tests/abeerdoom-smoke/run.py` (all pass, with the new Stage 4 checks), `tests/check-build.py`, the 21 node rules
suites from `ci.yml`, `tools/export-world.py`; the world, wilds, Mynoc and Anniabreen smoke runs are listed in the PR. The other
browser suites run in CI.

New checks in `tests/abeerdoom-smoke/run.py`: the per-zone loop covers the seventeen Stage 4 zones (every slot placed at its
coordinates, no stray automatic prop); no stall, statue, fountain or well in any of them; Lyre Garden and Gazebo Garden benches face
their focus; the conservatory corridor holds no prop; the East Gate band is open and its signs, benches, trough and trees stand;
every home in these districts has front and rear props; no door approach is blocked.

## Before and after

Left before (Stage 3 branch), right Stage 4 (desktop 1280×720 scaled to 75 %, phone 844×390):

- Guild Street: [desktop](stage4/cmp-desktop_guild_street.jpg), [phone](stage4/cmp-phone_guild_street.jpg)
- Crown Road: [desktop](stage4/cmp-desktop_crown_road.jpg), [phone](stage4/cmp-phone_crown_road.jpg)
- Lyre Garden: [desktop](stage4/cmp-desktop_lyre_garden.jpg), [phone](stage4/cmp-phone_lyre_garden.jpg)
- Lute Lane: [desktop](stage4/cmp-desktop_lute_lane.jpg), [phone](stage4/cmp-phone_lute_lane.jpg)
- East homes (North Road): [desktop](stage4/cmp-desktop_east_homes.jpg), [phone](stage4/cmp-phone_east_homes.jpg)
- Lamplighter Lane homes: [desktop](stage4/cmp-desktop_east_lamp.jpg), [phone](stage4/cmp-phone_east_lamp.jpg)
- Gazebo Garden: [desktop](stage4/cmp-desktop_gazebo_garden.jpg), [phone](stage4/cmp-phone_gazebo_garden.jpg)
- Temple approach: [desktop](stage4/cmp-desktop_temple_approach.jpg), [phone](stage4/cmp-phone_temple_approach.jpg)
- East Gate: [desktop](stage4/cmp-desktop_east_gate.jpg), [phone](stage4/cmp-phone_east_gate.jpg)

## Notes for later stages

- No art exists for tavern tables, a sign board, an anvil, a bandstand audience or a garden path; benches and barrels, the
  signpost and the notice board stand in. A future art stage could add them.
- Rear yards are modest (two to four props each). If the owner wants them fuller, add slots to `TD_AUTHORED`; never reopen the
  automatic passes.
- The mews entries left in `TD_SETS.abeerdoom` stay until the West Gate stage.
- Every `ab_*` landmark claims a 2.6-tile ring in `TD.pts`; the generator fallbacks move a prop up to about 2 tiles from its
  nominal spot, so a dropped slot usually means a door approach or a walk.
