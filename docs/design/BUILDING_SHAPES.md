# Building shapes and orientations

Owner request (2026-12-03): buildings should not all face one way; entrances on any side, L-shaped footprints, two storeys. Keep the UO spirit.

## How buildings work today (survey, 2026-12-03)

- Every kit building comes from `kitBuilding(x, y, w, d, doorSide, mat, role, o)` in `src/game.js`: floor tiles `T.FL`, wall pieces on grid edges (`wall_<mat>_x` along X, `wall_<mat>_z` along Y, `_doorframe_` / `_window_` / `_b` variants), corners, one door leaf registered in `DOORS` (`regDoor`), and a roof group (`__roof` piece whose `grp.roof` list is drawn back to front).
- Callers: town data (`MYNOC_PLAN` in `src/mynoc.js`, `AB_PLAN` in `src/abeerdoom.js`), `house()` in `src/anniabreen.js` (Vespar, Skara Bryn, Moonglen), `bld()` for Saltmarsh Quay in `src/game.js`, and the `?kit=proof` corner in `src/envkit.js`.
- Collision: each wall piece adds its `ENV_COL` boxes (`addSprCol`); doors add a closed-leaf box in `DOORK`. The server gets the same colliders through `tools/export-world.py` (doors are open online).
- Roof fade: inside a building the roof drops to 12% and near walls to 35% (`drawPiece`); PR #240 adds per-tile fading when the player stands behind a building. Both work on the roof tile positions, so they cover turned buildings too.
- Art: the kit has `_x` and `_z` walls, door frames, windows, door leaves (`door_open_left/right_x/z`, `door_closed_x/z`) and steps (`foundation_step_x/z`) for every material, but roof slopes, verges and gables only exist with the ridge along X.

## Stages

| Stage | What | Art | Rough usage |
|---|---|---|---|
| 1 (done in this PR) | Turned buildings: ridge along Y ("/" on screen), door on the east or west wall. Roof and gables are the X pieces mirrored at draw time (`kitMirror`); doors are axis-aware (`doorMid`). Five buildings in Vespar and Moonglen turned. | none (mirrored) | one Opus session |
| 2 (done) | Doors on the gable ends as well (a door on the short wall of either orientation), `door` per building in `MYNOC_PLAN` / `AB_PLAN` accepting `E` / `W`, and turned buildings in Mynoc and Abeerdoom (after Abeerdoom Stage 6 merges). Town smoke tests and NPC anchors follow. | none | small to moderate |
| 3 (done) | L-shaped buildings: two wings sharing floor and walls, with a valley where the roofs meet. Needs roof valley / hip pieces and an inner corner. | Blender renders on the owner's PC (Remote Control), no Ludo | larger |
| 4 | Two storeys: an upper floor level with stairs, upper walls, the roof lifted a storey, and the upper floor hidden while the player is downstairs (and the ground floor's ceiling while upstairs). Collision, line of sight, navigation and the server export gain a floor level. Needs a short design first. | upper-floor wall and stair pieces | largest |

## Notes

- Mirrored roofs are lit from the mirrored side. If that ever looks wrong next to unmirrored pieces, render real `_z` roof pieces in Blender with the kit's light and drop the mirror for them (`kitMirror` returns an existing `_z` id untouched).
- Turned buildings need `w` even (the gabled roof runs in pairs along Y), just as X buildings need `d` even.

## Using the shapes in towns (masterplan)

How towns use the two orientations, gable doors, doors on any wall and L shapes is a planning rule, not a per-building whim: see [the Abeerdoom masterplan §10](abeerdoom-urban-masterplan/MASTERPLAN.md#10-building-shapes-orientation-l-shapes-and-door-sides) (door faces the street that serves it, orientation follows the frontage, corners turn with an L or a gable door, formal buildings stay formal, never more than three neighbours alike). Code support added with it: `gable` passes through `genAbeerdoom` for Abeerdoom plan rows, every east or west door and every L wing door gets a dirt path to the street (`sidePath`), and an inn's guest beds fit its wing and keep clear of the wing's own door (`annInnFurnish`).

## Stage 2 as built

`kitBuilding(..., { turn: true })` with door `S`/`N` builds the turned building with its door on the short gable wall (same door tile as the unturned one, so paths and anchors stay). `{ gable: true }` with door `E`/`W` puts the door on the short end wall of a "\\" building. Towns use `turn` in their plan data; Mynoc 10 buildings, Abeerdoom homes alternate plus 8 shops. Buildings with open fronts and wide halls (w > 8 in Mynoc) stay unturned: a turned wide building becomes a long sawtooth of ridges.

## Stage 2c: turned buildings run the other way (owner, 2026-12-03 evening)

After Stage 2 the owner still saw every building on one angle ("lets say on normal compass they facing from NW to SE ... we could do some buildings from SW to NE"). In-game screenshots showed why: `turn` swapped the ridge, but the town data kept the old footprints, which are wider than deep (8 × 6 homes, 10 × 8 shops). A turned 8 × 6 house is four short "/" ridges on a block whose long walls still run "\", and the eye reads the block, not the ridges. In Abeerdoom 40 of the 47 turned buildings and in Mynoc all 14 had that shape.

The fix is data: every turned building is now deeper than wide, at least 1.6 : 1 (6 × 10 homes, 6 × 12 and 8 × 10 shops, 4 × 8 cottages), with the door kept on the same tile (gable doors) or the same lane wall (E / W doors), so paths, lanes and keepers stay put. Footprints were fitted against streets, other buildings (2-tile gap), landmarks, anchors and townsfolk by a probe in the running game. Abeerdoom pairs lane houses by overlapping rows instead of an equal `y`. Mynoc: the butcher (no room to deepen) is unturned and Cog & Pin keeps an unturned block with a gable door (`gable: 1`). Vespar turns four more houses and Moonglen its bank and the Magister's house (`house(…, turn)`), each next to an unturned neighbour, so both diagonals stand side by side. No new art: the walls are the kit's `_z` pieces and the roofs the mirrored X pieces, as before.

Shares now (main blocks; L wings left as Stage 3 built them): Abeerdoom 41 of 94 run "/", Mynoc 9 of 27, Vespar 8 of 21, Moonglen 3 of 8. Screenshots: `/mnt/project-files/building-shapes5/`.

## Stage 3 as built (L shapes)

`kitBuildingL(x, y, w, d, doorSide, mat, role, { turn, wing: { at, w, d, door } })` in `src/game.js`.

- Unturned main block (ridge along X): the wing hangs south from its west (`at: 'W'`) or east (`'E'`) end, ridge along Y; `wing.w` even. Turned main block (`turn`): the wing runs east from its north (`'N'`) or south (`'S'`) end, ridge along X; `wing.d` even. Wings only go on the camera's side (south or east), so the valleys face the viewer; a wing behind would need the same pieces on the main roof's far slope.
- The main block's wall is cut where the wing joins (`o.cut`), the wing has no wall on that side and skips corners it shares with the main block (`o.skipCorners`); walls, colliders, doors, lanterns and steps are the ordinary kit pieces. The main block's door must sit on a wall the wing does not cover; `wing.door` gives the wing its own door (gable end or long side).
- Roofs are 2-tile gabled pairs, so each of the wing's ridges runs into the main block's last ridge. On that row the main block draws valley halves `a` / `b` instead of its near slope (`o.valley`), and the wing starts one row early with halves `c` / `d` (`o.join`) instead of its gable and verge. `a`, `b`, `d` are the plain near tile and `c` the far tile, bisected along the diagonal where two equal-pitch roofs meet; `c` (never seen: it faces away) and `d` carry the lead valley line, and they are drawn last. The wing's halves are drawn mirrored like the rest of its roof (`kitMirror`), so they keep its light, and one set of eight sprites (with `_b` texture phases) serves both layouts.
- Turned roofs are lifted by the wall-height difference (`lift`, 5 px for whitewash and dark timber, 0 for granite and grey ashlar); the wing's valley halves are lifted with it, and the lead line covers the step.
- `KBUILD` gets both rectangles: the wing is `{ role: 'wing', main }`. `insideBuild` returns the main block (roof fade, overhead names, town life); `tdKind` uses the main block's role and shop interiors dress only the main block.
- Only the slate roof has valley art. Another roof gets the same footprint with the wing's gable butted against the main eave (no valley).
- Art: `roof_cut` in `tools/envkit/kit_blender.py`, rendered on the owner's PC (Remote Control) and packed with `kit_pack.py --merge --calibrate roof_slate_near_x` (keeps the shipped sprites byte for byte, measures the new machine against the shipped kit). Pass an absolute `--out` on Windows: a relative one lands at the drive root.
