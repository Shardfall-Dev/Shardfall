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
| 3 | L-shaped buildings: two wings sharing floor and walls, with a valley where the roofs meet. Needs roof valley / hip pieces and an inner corner. | Blender renders on the owner's PC (Remote Control), no Ludo | larger |
| 4 | Two storeys: an upper floor level with stairs, upper walls, the roof lifted a storey, and the upper floor hidden while the player is downstairs (and the ground floor's ceiling while upstairs). Collision, line of sight, navigation and the server export gain a floor level. Needs a short design first. | upper-floor wall and stair pieces | largest |

## Notes

- Mirrored roofs are lit from the mirrored side. If that ever looks wrong next to unmirrored pieces, render real `_z` roof pieces in Blender with the kit's light and drop the mirror for them (`kitMirror` returns an existing `_z` id untouched).
- Turned buildings need `w` even (the gabled roof runs in pairs along Y), just as X buildings need `d` even.

## Stage 2 as built

`kitBuilding(..., { turn: true })` with door `S`/`N` builds the turned building with its door on the short gable wall (same door tile as the unturned one, so paths and anchors stay). `{ gable: true }` with door `E`/`W` puts the door on the short end wall of a "\\" building. Towns use `turn` in their plan data; Mynoc 10 buildings, Abeerdoom homes alternate plus 8 shops. Buildings with open fronts and wide halls (w > 8 in Mynoc) stay unturned: a turned wide building becomes a long sawtooth of ridges.
