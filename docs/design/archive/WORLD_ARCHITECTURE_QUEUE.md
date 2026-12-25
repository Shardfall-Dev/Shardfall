# World architecture queue (Task 0 work table)

Brief: `docs/design/WORLD_ARCHITECTURE_BRIEF.md` on branch `docs/world-architecture-brief` (commit 4ca26b1). This file is the tracking table. Task 0 changes no game code, renders nothing and spends no Ludo credits.

**Snapshot: 2026-11-29 14:15 UTC.** `main` = `9d8775e` (v0.85, PR #80 merged). Open PRs and their reserved versions: #109 v0.82, #115 v0.83, #117 v0.83, #114 v0.84, #118 v0.85 (collides with main, will renumber), #112 v0.86, #119 v0.87, #120 v0.87, #121 v0.88. **Next free version for a build from `main`: v0.89** (re-check the open PR list first, per CLAUDE.md). #11 and #16 are closed but their content is in `main` (`src/anniabreen.js`, `src/frontier.js`): provenance only.

Rules for every row: one thread, one row. Read only your row, local instructions and the files it names. Preserve NPC names/ids, doors, anchors, ferries, moongates, stairs, quest triggers and save positions. No game changes outside your location, no auto-merge, no deploy. Ludo only after Asmax approves a priced batch. Update your row (branch, SHA, PR, test result) in the same PR; re-read the file just before editing.

Status words: `ready` (clean base, can start), `blocked` (names the dependency), `in review` (open PR), `merged` (checked).

## Settlement registry (what counts as a city)

| Place | Kind | Where it lives | Gets a row? |
|---|---|---|---|
| Saltmarsh Quay | town (starter slice, zone `quay`) | `src/game.js` `ZONES.quay`, NPCs ~line 1030 | yes, C6 |
| Mynoc | town + mine | `src/mynoc.js` `MYNOC_PLAN`, `src/anniabreen.js` | yes, R-B |
| Vespar | town (three islands) | `src/anniabreen.js` ~L130-170 | yes, C1 |
| Skara Bryn (+ `skaraland` landing) | town | `src/anniabreen.js` ~L172-220 | yes, C2 |
| Moonglen | town | `src/anniabreen.js` ~L222+ | yes, C3 |
| Abeerdoom | capital, starting town | PR #112 `src/abeerdoom.js` (`AB_PLAN`) | yes, R-A |
| Southwatch | outpost/crossroads with a shrine (`FRONT_SITES`, k `outpost`) | `src/frontier.js` | no (landmark) |
| Miner's Cross, forest fork, watchtower | crossroads | `src/anniabreen.js` | no |
| Shore Beacon, Ashfen shrine/camp, Quay/Skara/Moonglen shrines | landmarks/shrines | `src/game.js`, `src/anniabreen.js` | no |
| Cutpurse Hollow, Greywolf Den, Silkwood, Trollgate, Harpy Roost, Kragmaw, Scalemire, Ashen Barrows, Brigand's Rest | camps | `FRONT_SITES` | no |
| Five cemeteries | per-town grounds | PR #114 `src/cemeteries.js` | no (Abeerdoom's is inside #112) |

No other named town exists in `main` or in any open PR. Re-verify when #112 lands.

## Cities

| ID | Place and deliverable | Status | Base / dependencies | Relevant paths and tests | Branch / PR / evidence |
|---|---|---|---|---|---|
| C1 | **Vespar** architecture pass | **ready** | Base `main` (Vespar's code is all on main). Soft overlaps, rebase not blockers: #114 cemetery west of Vespar (`src/cemeteries.js`, `CEMETERIES`), #119 awning/crate/bench sprites (`src/envkit.js`), #120 shop badges read building role ids (`src/shopicons.js`: keep `vespar_*` role ids), #112 edits `src/anniabreen.js` elsewhere, #121 NPC sprites. Keep the old in-town churchyard as decor. | `src/anniabreen.js` Vespar block (`house(...)`, `deck`, `lm('boat')`, `npc(... 'vespar')`); `tests/anniabreen-smoke/run.py` (Vespar walks: bank routes, east bridge, boat/packet); `tests/world-smoke/towns_v022.json` + `expansion.py` (town tile identity: update the stored reference only for intended tile changes, and say so); `tools/export-world.py --check`; `tests/check-build.py`. In game: arrive from west cemetery, cross stone bridge, bank square, Workshop lane, Customs Bridge, quay footbridge, Moonglen boat and Quay packet boarding. | none yet |
| C2 | **Skara Bryn** | ready, queue after C1 | Base `main`. Soft overlap #114 (cemetery by ferry landing). Keep household and work destinations. | `src/anniabreen.js` Skara block (`skara_bank/inn/bowyer/fletcher/stable/rangers`, `AL.skTree`, `AL.skGate`, ferry `lm('ferry')`); `tests/anniabreen-smoke` (ferry out and back, orchard gate to Moonglen); `towns_v022.json`. | none yet |
| C3 | **Moonglen** | ready, queue after C2 | Base `main`. Soft overlap #114. Keep island, boat, students' routes, astronomer's night shift, three-stone moongate. | `src/anniabreen.js` Moonglen block (shrine `moonglen`), `src/townlife.js` schedules; `tests/anniabreen-smoke` (college, observatory, herb loop, boat); `towns_v022.json`. | none yet |
| C6 | **Saltmarsh Quay** (only if warranted) | ready, decide in-thread | Base `main`. Tide-marked landing, sheltered packet stop, frontage on the arrival/quest route. Check legacy quest and travel anchors against the starting flow: **Abeerdoom (#112) becomes the default start**, so first confirm whether the Quay still matters as an arrival. If #112 has merged, re-read that decision. | `src/game.js` (`ZONES.quay`, quay NPCs, Shore Beacon, packet); `tests/anniabreen-smoke`, `tests/world-smoke`, guild/beacon quest tests. | none yet |
| R-A | **Abeerdoom** rework, one district at a time | **blocked** | Blocked on #112 merging (code is not on `main`). Then follow-up for #119 stalls (already fixes the placeholder props). Brief says do the other cities first. | `src/abeerdoom.js` (`AB_PLAN`, global coords), `src/abeerdoom-art.js`, `docs/design/abeerdoom-plan.md`; `tests/abeerdoom-smoke/run.py`; map `tools/abeerdoom/render_map.py`. A separate queued thread (density pass with Ludo and Blender) overlaps this row: merge the two scopes before starting. | #112 (in review) |
| R-B | **Mynoc** rework | blocked (soft) | Base `main`, after C1-C3. Soft overlaps: #119 (awning/crate/bench swap), #120 badges, #121 NPC art. Keep `ANN_RIGID`, role ids and NPC names (save ids), crowd fixes. | `src/mynoc.js` (`MYNOC_PLAN`, `MYNOC_LMD`), `src/mynoc-people.js`, `docs/design/mynoc-v2-plan.md`; `tests/mynoc-smoke/run.py`, `tests/world-smoke/mynoc_people.py`. | none yet |

**Older settlements needing a pass:** Vespar, Skara Bryn and Moonglen were built in one sweep (v0.20) with landmarks drawn in code and "a later art pass" promised in #11; they have had no layout revisit since. Mynoc had v2 (v0.55) and needs only the brief's polish. Saltmarsh Quay predates all of it and is the oldest, but its role changes if Abeerdoom is the start.

### City briefs (copied from the master brief; each worker reads only its own)

- **C1 Vespar.** Walk the player from the west cemetery over the stone bridge into Market Island. Let the bank door and awnings frame a modest trading square. On Workshop Island put shop doors on the lane with working yards toward the water. On Customs Island turn warehouse loading doors toward the quay, with a weigh point, fish hall and sheltered customs desk. Give each bridgehead a distinct silhouette. From Customs Bridge keep the water, fish hall door and timber crossing visible. Return via the quay footbridge and test the boat boarding points.
- **C2 Skara Bryn.** Make the ferry crossing the heart of the settlement. On the mainland lead field lanes past the stable and ranger hall to a covered waiting place. Across the water bring the inn, bank, bowyer and fletcher close around the old tree. Show how timber becomes bows with a drying rack under an eave, a shaving bench and a clear lane to the range. Keep the two piers mutually visible. The orchard path to the moongate should feel quieter than the inn porch. Preserve existing household and work destinations.
- **C3 Moonglen.** Give the south harbour a sheltered landing and a short, inhabited climb past the reagent shop and inn. Frame the college entrance from the approach. Through the first arch reveal the bank and mage, then use the second to frame the library and observatory dome. A medicinal garden with potting benches makes a return loop. Save the strongest night light for the occupied observatory. Preserve the island, boat, students' routes, astronomer's night shift and three-stone moongate.
- **C6 Saltmarsh Quay.** If a pass is warranted, use a tide-marked landing, sheltered packet stop and inhabited frontage along the existing arrival or quest route. Check legacy quest and travel anchors against the current starting flow.
- **R-A Abeerdoom.** Keep the River Abbe, both banks, five stone bridges, two drawbridges, Exchange Square, Royal Docks, King's Mine and Lord Scottish's moated castle. Walk West Bank → bridge → East Bank and docks → castle gate. Give the exchange a covered trading edge, the docks a working frontage and castle approaches a clear sightline. Use weathered grey stone for civic works, timber and warm plaster in domestic streets. Fix dead setbacks with stoops, shared yards and active corners. Tighten one district at a time. Keep ceremonial space in the courtyard, room for bank crowds and working access to the mine.
- **R-B Mynoc.** Keep the chimney visible on the south approach and the bank readable from the anvil. Trace ore from the NE adit past cart siding, scale and smithy. Use spoil retaining walls, charcoal bays, cooling tubs and wheel ruts only where the work explains them. Bring cottage gardens, washing and sheltered benches to the quiet west lanes. Keep the ore-cart route wide and evening gathering places clear. Preserve the existing Mynoc kit, routines and crowd fixes.

## Dungeons (architecture-only rows)

Zero Ludo credits. A sealed mouth stays sealed until its gameplay task opens it. The matching section of `docs/design/DUNGEONS.md` (currently only on #117's branch `claude/project-thread-4ur0rg`, not on `main`) overrides the art-direction notes here on tier, level count, ore, boss and encounters.

| ID | Dungeon and deliverable | Status | Implementation owner / base | Relevant paths and tests | Branch / PR / evidence |
|---|---|---|---|---|---|
| D1 | **Sunken Bell** (tier 1, Ashfen) architecture pass | ready | Playable in `main` (3 levels, Bellkeeper). Base `main`. Read the existing Ashfen layout first. Touches the same level builder #117 reuses. | `src/game.js` (Bell levels, `LEVELS`), `src/expeditions.js` and the NPC expedition (#118 uses the Bell: do not break its `has(x,y)` regions); Bell smoke in `tests/world-smoke`, `tests/anniabreen-smoke`. | none yet |
| D2 | **Hollowdeep** (tier 3) | **blocked** | Gameplay owned by #117 (levels built, props procedural). Art owned by `claude/hollowdeep-kit-v1` (22 Blender props, 1 commit, not in a PR). Blocked until #117 merges and the kit branch lands or is confirmed as the base. Then coordinate with both. | `src/hollowdeep.js`, `assets/art/envkit/hollowdeep-v1`, `docs/design/DUNGEONS.md`; `tests/hollowdeep-smoke/run.py` (17 checks). | #117 (in review), kit branch |
| D3 | **Liar's Keep** (tier 2) | ready as a plan | Mouth sealed in `main` (`FRONT_SITES liarskeep`, art `keep`). No interior in any PR. Deliver a level plan and kit handoff only; a gameplay thread must build it. | `src/frontier.js`; `docs/design/DUNGEONS.md` Liar's Keep section; handoff to the future interior thread. | none yet |
| D4 | **Gilt Maw** (tier 4) | ready as a plan | Sealed; same as D3. Mouth also touched by #115 (giant serpent guard). | `src/frontier.js`, #115. | none yet |
| D5 | **Sorrowstone** (tier 5) | ready as a plan | Sealed; same as D3. Mouth also touched by #115. | `src/frontier.js`, #115. | none yet |
| D6 | **Wyrmhold** (tier 6) | ready as a plan | Sealed; same as D3. Must keep Reduced gore equivalents. | `src/frontier.js`; DUNGEONS.md Wyrmhold section (brutal Crimson Tithe cult). | none yet |

### Dungeon briefs (copied)

- **Sunken Bell.** Read the existing Ashfen layout first. Repeat a tide line, bell hardware and water-worn masonry across the descent. Let the player follow traces of the bell's old purpose from the first landing to the Bellkeeper. Keep first-time exits legible.
- **Hollowdeep.** Reuse the hollowdeep-v1 kit and coordinate with #117 and its art branch. Upper galleries follow timbered haul routes from the working miners' camp. Drowned shafts show a high-water line and failed drainage. In the hollow heart, let the supports fall away so the Hollow Mother's cavern reads as a different scale. Inspect every mineable face, stair and forge approach.
- **Liar's Keep.** Lead the player through the remains of a false royal court. Repeat a crooked crown or mismatched heraldic carving at successive thresholds. Let the final throne axis explain the False King. Give the return stair a consistent visual cue even where corridors deliberately mislead.
- **Gilt Maw.** At the Vespar cliffs, show the history of wealth moving out and danger moving in. Progress from loading ledges and sorting bays to narrowing rock jaws and the Gilded Wyrm's chamber. Use restrained mineral glints so ore faces and loot remain identifiable.
- **Sorrowstone.** At Mirefen, carry damp stone and a recurring mourning motif down through four levels. Give each landing a distinct silhouette. Frame a procession toward the Lich of Sorrowstone and leave casting sightlines and retreat routes visible.
- **Wyrmhold.** Across four levels, show the Crimson Tithe's occupation through human-scale supply rooms and ironwork, then a ritual procession that opens into the Archdaemon's arena. Preserve clear floor contrast for combat telegraphs and equivalent silhouettes, routes and lighting in Reduced gore mode.

Level counts above come from the master brief; if DUNGEONS.md differs, DUNGEONS.md wins.

## How to build one location (summary of the brief's steps)

1. Confirm the base SHA and overlapping PRs; read only your row. 2. Walk the location at normal zoom; capture arrival, busiest service, return route; sketch the footprint with real coordinates. 3. Fix streets and building relationships first (doors toward paths, sheds and yards where buildings meet, lamps at decisions, benches where someone would stop). 4. Reuse existing kits; Blender for modular parts; Ludo only with approval and a recorded spend. 5. Preserve stable ids, anchors, doors, ferries, stairs, quest triggers, saved positions and collision parity. 6. Verify at desktop and phone zoom, walk both ways, watch a resident complete a trip, check night lighting, run the targeted suites plus `tools/export-world.py --check`. 7. Own branch, review PR, update this table. Finish with the handoff row: completed task | branch and commit | PR | tested route and result | outstanding dependency, plus a ≤100-word prompt for the next row. After all rows are reviewed: one cross-location travel and visual-regression thread.

## Usage estimate (rough, planning guesses, not measurements)

Relative size: S ≈ a short thread, M ≈ a normal build thread, L ≈ a long thread with several test and screenshot loops. Model per the owner's plan v2: Opus medium for engineering/layout, Sonnet medium for docs and art production. Ludo defaults to 0; any credit spend is asked first.

| Row | Threads | Model / effort | Size | Ludo credits (if approved) |
|---|---|---|---|---|
| C1 Vespar | 1 | Opus medium | M-L | 0 (reuse kits); up to ~5 only for a missing landmark |
| C2 Skara Bryn | 1 | Opus medium | M | 0 to ~5 |
| C3 Moonglen | 1 | Opus medium | M | 0 to ~5 |
| C6 Saltmarsh Quay | 1 (maybe skipped) | Opus medium | S-M | 0 |
| R-A Abeerdoom (district by district) | 3-4, one district each | Opus medium | M each, L in total | 0 to ~10 (overlaps the queued density pass) |
| R-B Mynoc | 1 | Opus medium | M | 0 |
| D1 Sunken Bell | 1 | Opus medium | M | 0 |
| D2 Hollowdeep | 1 | Opus medium | M | 0 |
| D3-D6 Liar's Keep, Gilt Maw, Sorrowstone, Wyrmhold | 4 (plan + kit handoff, no interior) | Sonnet medium for plans, Opus medium if kit scripts | S-M each | 0 |
| Final cross-location regression | 1 | Opus medium | M | 0 |

Totals: about 14-16 threads; engineering threads dominate (C1-C3, R-B, D1, D2, regression are the heavy ones). Blender renders of new kits go on Asmax's PC (RTX 4090). Nothing here starts until Asmax says so.
