# Building shapes and orientations

Owner request (2026-12-03): buildings should not all face one way; entrances on any side, L-shaped footprints, two storeys. Keep the UO spirit.

## How buildings work today (survey, 2026-12-03)

- Every kit building comes from `kitBuilding(x, y, w, d, doorSide, mat, role, o)` in `src/game.js`: floor tiles `T.FL`, wall pieces on grid edges (`wall_<mat>_x` along X, `wall_<mat>_z` along Y, `_doorframe_` / `_window_` / `_b` variants), corners, one door leaf registered in `DOORS` (`regDoor`), and a roof group (`__roof` piece whose `grp.roof` list is drawn back to front).
- Callers: town data (`MYNOC_PLAN` in `src/mynoc.js`, `AB_PLAN` in `src/abeerdoom.js`), `house()` in `src/anniabreen.js` (Vespar, Brackenwold, Moonglen), `bld()` for Saltmarsh Quay in `src/game.js`, and the `?kit=proof` corner in `src/envkit.js`.
- Collision: each wall piece adds its `ENV_COL` boxes (`addSprCol`); doors add a closed-leaf box in `DOORK`. The server gets the same colliders through `tools/export-world.py` (doors are open online).
- Roof fade: inside a building the roof drops to 12% and near walls to 35% (`drawPiece`); PR #240 adds per-tile fading when the player stands behind a building. Both work on the roof tile positions, so they cover turned buildings too.
- Art: the kit has `_x` and `_z` walls, door frames, windows, door leaves (`door_open_left/right_x/z`, `door_closed_x/z`) and steps (`foundation_step_x/z`) for every material, but roof slopes, verges and gables only exist with the ridge along X.

## Stages

| Stage | What | Art | Rough usage |
|---|---|---|---|
| 1 (done in this PR) | Turned buildings: ridge along Y ("/" on screen), door on the east or west wall. Roof and gables are the X pieces mirrored at draw time (`kitMirror`); doors are axis-aware (`doorMid`). Five buildings in Vespar and Moonglen turned. | none (mirrored) | one Opus session |
| 2 (done) | Doors on the gable ends as well (a door on the short wall of either orientation), `door` per building in `MYNOC_PLAN` / `AB_PLAN` accepting `E` / `W`, and turned buildings in Mynoc and Abeerdoom (after Abeerdoom Stage 6 merges). Town smoke tests and NPC anchors follow. | none | small to moderate |
| 3 (done) | L-shaped buildings: two wings sharing floor and walls, with a valley where the roofs meet. Needs roof valley / hip pieces and an inner corner. | Blender renders on the owner's PC (Remote Control), no Ludo | larger |
| 4 (first slice built) | Two storeys: an upper floor with stairs, upper walls, the roof lifted a storey, the upper floor hidden while the player is downstairs and the ground floor's inside while upstairs. Design and first slice below ("linked storeys"). | none yet: kit walls cloned a storey up; the stair is drawn in code until a Blender stair piece exists | one Opus session for the slice; more buildings are data |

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

## Stage 4: two storeys (design, 2026-12-04)

### The question

The world is one flat tile map (`map`, `W` × `H`). Every system that matters works on (x, y) alone: collision (`ECOL` edge colliders, `canStand`), line of sight (`los`), the navigator (`navStatic`, `segFree`, the travel graph), distances (combat, aggro, speech, sound, law witnesses), saves (`P.x`, `P.y`), the server export (`tools/export-world.py`: tiles, colliders, `shared/collision.js`) and the server's own world. An upper floor stands over the same (x, y) as the ground floor.

### Two ways to do it

1. **A height level everywhere ("z").** Every actor, collider, tile, door and FX gets a floor number; collision, `los`, the nav grid and the travel graph are kept per floor; every distance check (there are hundreds: `dist`, `Math.hypot` in AI, law, sound, skills) must also compare floors; the save gains a field; the server export and `shared/collision.js` gain a dimension. Correct in the end, but it touches every system, the save format and the server contract at once: many PRs, and a long tail of "the guard upstairs hit me through the floor" bugs.
2. **Linked storeys (chosen).** An upper floor is a sealed pocket of the same map in empty sea, exactly like a dungeon level (`LEVELS`), linked to its building by stairs (`STAIRS`). The pocket holds the floor tiles, the upper walls' colliders, the opening and the furniture's colliders. Every system above works on it unchanged, because to them it is just more ground somewhere else. Only drawing knows the two belong together: the pocket is drawn over its building, a storey up.

UO itself draws this way (you see the street below from a balcony, the roof vanishes when you are under it), and nothing in the game needs an actor upstairs to be hit from the street, so the linked storey loses nothing a player sees.

### How it works (`src/storeys.js`)

- **Data.** `STOREY_PLAN` names the buildings (by their `AB.b` key) and their kind (`inn` gets guest rooms, `home` a bedroom). Everything else is derived from the built building, so footprint changes (turned buildings, L shapes) follow by themselves. Open-fronted buildings are skipped.
- **Pockets.** `genStoreys` runs after every population (the last line of `genWorld`), on fixed data with no dice, so nothing else moves. Pockets are laid left to right in `STOREY_SEA` (x 2100–2600, y 12–120, open north-east sea, clear of every dungeon pocket and of the sea the pending dungeons use); a pocket is only laid where all its tiles and a 2-tile margin are open water. Floor tiles are `T.FL` where the building stands, water everywhere else, so the pocket is sealed by its walls and the sea. `PROT` (guarded ground) is copied from the building; `zoneAt` answers with the building's zone.
- **Upper walls** are the building's own ground-floor wall and corner pieces (main block and L wing) cloned a storey up (`h: STOREY_H`, the kit's `WALL_H` 2.35); doorways become windows. Their colliders go into the pocket. The roof is lifted a storey (`drawPiece`), valleys included.
- **Stairs.** Three tiles against the inside of the north wall rising west (else the west wall rising north), placed on the first free run (no furniture, collider, station or door approach). The foot and the step above are walkable, the top is solid under the floor. Stepping onto the second step takes you to the landing upstairs; upstairs the floor is open over the two lower steps, with a railing on its open sides, and stepping into the opening takes you down to the foot. These are ordinary `STAIRS` links (`dg: 'storey'`) found through `STOREY_STAIRK`: no fade, no log line, no lost target, pets that follow you come along. The stair is drawn as stepped oak boxes in code; upstairs it is seen down the opening, clipped to it. A Blender stair piece (`stair_oak_x` / `_z`) can replace the drawing later without touching the rest.
- **Rooms upstairs.** An `inn` with its stair on the north wall gets a two-row passage behind the stair and guest rooms south of it: partition walls (the kit's walls, a storey up, colliders in the pocket) every four tiles, each room behind a doorway. Beds, chests, tables and stools go against walls, never on the stair, the opening, the landing or a doorway, and only where every open tile stays reachable from the landing.
- **Drawing (UO style).** Outside: ground walls, upper walls and the lifted roof (fading tile by tile behind the building, with the storey added to the reach). On the ground floor inside: the roof and every upstairs piece are hidden over you. Upstairs: `render` sets `VIEW` to the storey; the town is drawn in its own frame with the camera over the host building a storey up, the pocket's people in theirs (`CAM`, which input, names, effects and lights use), so a pocket point lands exactly over its host point. The upper floor is drawn per tile under everything on it; the ground floor's inside (pieces, people, signs hung on its far walls) is not drawn; near upper walls fade to 35% and partitions fade only where they hide you. `pxOf` maps any world point to the frame it is drawn in (names, health bars, taps, lights).
- **Navigation.** The travel graph already links both ends of every stair; storey ends are joined to each other per pocket and never to the open world, and `navLevel` treats an upper floor like a dungeon level, so `navTo` from the street to a guest room walks to the stair, goes up, and walks on. Nothing new runs per tick.
- **Saves.** A player upstairs is saved at pocket coordinates and loads there; no format change, no migration. Old saves are untouched (nobody stood in that sea). A later PR that removes a storey must move anyone standing in its pocket to the building's door.
- **Server.** The pockets are part of the exported world (tiles and colliders, `tools/export-world.py`), so the server's collision agrees with the game. The server has no stairs yet (dungeon stairs are offline only too); when server stairs come, house stairs come with them, same links.
- **Cost.** One map lookup per player tick for the stair; nothing per creature. The smoke test measures the world tick upstairs against the ground floor and a frame upstairs against one downstairs (`tests/storeys-smoke/run.py`).

### Limits of the first slice (follow-ups)

- Creatures do not follow you up the stairs (as in the dungeons). Arrows and spells cannot cross floors (nothing can see between them). Street sounds are not heard upstairs.
- Only Abeerdoom buildings (the King's Rest and five houses). More buildings are one line each in `STOREY_PLAN`; Mynoc, Vespar and the other towns can follow once the owner has looked at these.
- No doors upstairs (doorways only), no balconies, no third storey. Upper doors would need door leaves drawn in the host frame with colliders in the pocket (`regDoor` with an offset).
- Art (done, storey-v1 kit, `docs/art/ENVKIT_STOREY_V1.md`): the stair is a Blender piece per direction (`st_stair_x`, `st_stair_y`; the old boxes remain as the fallback) and every outer upper wall and corner sits on a joist band (`st_joist_*`).
- Done (2026-12-04): townsfolk use the upper floors. Abeerdoom's schedules sleep at the place `bed` (`storeyBedFor`: a free tile beside a bed upstairs, else home); the King's Rest has a lodger per guest room (`storeyLodgers`, made last in `populate`); walks to and from an upper floor go by the stair foot (`storeyVia` in `lifeGo`). Lanterns hang in the guest rooms and over each upper floor (inn-v1 kit).
