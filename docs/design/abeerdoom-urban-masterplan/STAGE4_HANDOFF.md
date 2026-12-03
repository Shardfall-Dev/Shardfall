# Stage 4 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 4 ONLY: the trades, culture and residential districts — Guild Street / Crown Road,
> the Lute Quarter with Lyre Garden, the East residential blocks with Gazebo Garden and the temple approach, and the East Gate
> rest bay.** Opus medium (game system). No Fable. No Ludo, no new art. If a render is needed, use the owner's PC through a Remote
> Control session, never the cloud. One branch, one PR; trigger CI once and stop; the merge queue picks the version.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`; if the Stage 3 PR ("Abeerdoom: East market and the quays"), the Stage 2 PR
> ("Abeerdoom: royal courtyards") or the Stage 1 PR ("Abeerdoom: an authored Exchange Square") has not merged, build on the newest of
> their branches (Stage 3 contains Stages 1 and 2) and say which. Read, in `docs/design/abeerdoom-urban-masterplan/`:
> **STAGE3_REPORT.md**, STAGE2_REPORT.md, STAGE0_SURVEY.md §3–§4 (the rows for these districts), MASTERPLAN.md §6 (the district
> table: Guild Street / Crown Road, Lute Quarter / Lyre Garden, East residential and Gazebo Garden, East Gate), ASSET_GRAMMAR.md.
> Read `src/towndecor.js` (`TD_AUTHORED`, `tdAuthored`, `tdZoneAt`, the gate at the top of `tdPut`, the landmark ring in `townDecor`:
> every `ab_*` landmark claims 2.6 tiles) and the matching parts of `src/abeerdoom.js` (`AB_PLAN` areas `lyre` [386,915,410,936],
> `gazebo` [556,900,602,942], `eastgate` [624,985,636,995]; streets `lute`, `guild`, `crown`, `orchard`, `lamp`, `temple`, `bell`,
> `eastlane`; buildings and homes in those districts; anchors; the acceptance `walks`). Check open PRs touching those files first.
> The towns must feel packed and alive (owner rule): fill with fitting pieces.
>
> Method (it worked in Stages 1–3): measure the real open rectangles in the built game first. A probe script that loads the build
> (`__CC.quick({name:'Mapper',template:'swordsman',town:'abeerdoom'})`, then reads `__SF.tAt`, `__SF.KBUILD`, `__SF.PIECES`,
> `__SF.TD.keep` and `__SF.TD.pts` for a rectangle) prints the tiles, buildings, doors and what the automatic passes put there; see
> STAGE3_REPORT's "What changed" for the kind of findings to expect. Keep every street, bridge, door approach, anchor and walk
> clear; check the north-facing home approaches first.
>
> Build:
> 1. **Guild Street and Crown Road** (trades; MASTERPLAN §6): shopfront signs and clutter at the public doors, demonstration yards,
>    grouped material racks against workshop walls (smiths, tanner, carpenter, armourer); formal Crown Road stays clear; artisan
>    props at the service side, not on bank routes. One authored zone for the street frontage, or one per block if the blocks are
>    separated by streets.
> 2. **Lute Quarter and Lyre Garden**: the conservatory approach framed with low beds, benches facing a performance spot,
>    tavern tables only in courtyards (the Lute inn), modest street furniture.
> 3. **East residential blocks** (between Orchard, Lamplighter, Temple and Bell Streets, excluding the bank): per home a front
>    (sign or flowerpot, a path) and a rear (one garden, laundry or woodpile composition); **Gazebo Garden** gets a path loop and
>    quiet seating; the temple gets a formal clear approach with healers reachable. Prefer a few authored zones per block over
>    one huge list; every home door approach stays clear.
> 4. **East Gate rest bay** [624,985,636,995]: clear approach, wayfinding to the bank, the moongate and the mainland, a short
>    shaded rest bay off the road (trees, a bench, a trough). The East Road and Temple Street ends stay open; the arrival walk
>    starts here.
> 5. Keep every `tdFree` rule; never `force`. A rejected slot is fixed by moving it. Exchange Square, the castle courtyard, Crown
>    Green, the Greymantle yard, the East market and both quays stay slot-for-slot unchanged.
> 6. Tests: extend `tests/abeerdoom-smoke/run.py` (the per-zone loop over `TD.zones` already checks placement and strays for every
>    zone; add each new zone to its zone tuple and add its composition: no market stalls or statues in homes' rows, benches face
>    the garden, the gate bay stays open); all six acceptance walks within 10 % of the Stage 0 baseline (mine 13.1, arrival 118.6,
>    banks 46.0, return 66.5, king 37.9, cargo 57.6 s); frame cost check passes; the per-town fingerprint for every other town
>    unchanged.
> 7. Re-run `tools/export-world.py` (set `CHROME` to the installed Chromium) and compare collider counts; run the abeerdoom smoke,
>    world smoke, wilds, mynoc, anniabreen and the node rules suites; rebuild under the version `main` has (`./build.sh <current>`);
>    README section `## vNEXT — Abeerdoom: trades, culture and homes`. Before/after screenshots with
>    `tools/abeerdoom/survey/shots.py` (add views for Guild Street, the Lute Quarter, a residential block, Gazebo Garden and the East
>    Gate bay, desktop and phone) under `docs/design/abeerdoom-urban-masterplan/stage4/`, listed in the PR.
>
> Do not touch streets, other towns, saves, server authority or the earlier zones. Report the model actually used, changed paths and
> tests actually run, and end with the Stage 5 handoff prompt (urban life: the activity graph, guard shifts, porters, dock workers
> and market-day citizens using the existing townlife and online living architecture; no fake client-side actors online; keep every
> named service NPC at its post).
