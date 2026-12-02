# Stage 1 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 1 ONLY: authored decoration zones + the Exchange Square pilot.** Opus medium
> (game system). No Fable. No Ludo, no new art. One branch, one PR; stop when the PR is open and CI is green.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`; if the Stage 0 PR has not merged, read its branch. Read, in
> `docs/design/abeerdoom-urban-masterplan/`: **STAGE0_SURVEY.md first** (it wins over the drawings), then MASTERPLAN.md §4,
> ASSET_GRAMMAR.md, IMPLEMENTATION.md "Decoration technical notes". Read `src/towndecor.js` and `src/abeerdoom.js` lines
> 292–310. Check open PRs touching those files first.
>
> Build:
> 1. In `src/towndecor.js`, add **district-owned authored zones**: data (e.g. `TD_AUTHORED.abeerdoom = [{ id: 'exchange_square',
>    rect: [383.5, 1032.5, 444.9, 1062.9], slots: [...] }]`). In `townDecor()`, after the keep zones are set and before
>    `TD_SETS`, place each zone's slots with the normal `tdPut` (never `force`; keep every `tdFree` rule). Then make **every**
>    automatic pass (`TD_SETS`, `tdWalls`, `tdStreets`, `tdParks`, `tdPlazas`) skip points inside an authored zone; `tdInside`
>    (shop interiors) keeps working. A rejected slot is skipped and reported, never replaced. Keep `?decor=off`, and keep every
>    other town byte-identical.
> 2. Use exactly the 31 slots in STAGE0_SURVEY.md §5 (`tools/abeerdoom/survey/exchange_square_slots.json`).
> 3. In `src/abeerdoom.js` line 304–305, stop placing the square's 5 `awning` + `crates` landmarks, the `well` at
>    [426.5,1044.5] and the 2 `bench` landmarks (purely decorative; nothing reads them). Keep the noticeboard, cart, packhorse,
>    hitch, signpost, shrine, guard post and all keepers. Remove the square's entries from `TD_SETS.abeerdoom` (the fountain
>    becomes slot `fountain.focal`); leave the Crown Green, docks and mews entries for Stage 2.
> 4. Debug: `?decor=debug` (or a dev hook) lists each authored slot with placed/rejected and the reason from `TD.why`.
> 5. Tests: extend `tests/abeerdoom-smoke/run.py`: all 31 slots placed at their coordinates; no market stall within 3 tiles of
>    the West Bank door; exactly one fountain and no well in the square; one noticeboard; at most 4 stalls in the square; walk
>    times within 10 % of the Stage 0 baseline (arrival 118.6 s, banks 46.0 s, king 37.9 s, cargo 57.6 s); frame cost check
>    still passes. Add a check that decoration outside Abeerdoom is unchanged (count + hash of placed props per town).
> 6. Re-run `tools/export-world.py` and compare client/server colliders. Run the relevant suites (abeerdoom smoke, world smoke,
>    rules), rebuild under the version `main` has (`./build.sh <current>`), README section `## vNEXT — Abeerdoom: an
>    authored Exchange Square`. Before/after screenshots with `tools/abeerdoom/survey/shots.py` (desktop + phone) in the PR.
>
> Do not touch streets, other towns, saves, server authority or other districts (castle courtyard, Crown Green, Greymantle,
> docks, East market are Stage 2–3). Report the model actually used, changed paths, tests actually run, and end with the Stage 2
> handoff prompt (royal and fortified spaces: castle courtyard, Crown Green, Greymantle Hold yard).
