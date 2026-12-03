# Stage 3 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 3 ONLY: East Bank and the working waterfront — the East market (drawing 04) and the
> Royal Docks quays.** Opus medium (game system). No Fable. No Ludo, no new art. If a render is needed, use the owner's PC through
> a Remote Control session, never the cloud. One branch, one PR; trigger CI once and stop; the merge queue picks the version.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`; if the Stage 2 PR ("Abeerdoom: royal courtyards") or the Stage 1 PR ("Abeerdoom: an
> authored Exchange Square") has not merged, build on the newest of their branches and say which. Read, in
> `docs/design/abeerdoom-urban-masterplan/`: **STAGE2_REPORT.md**, STAGE1_REPORT.md, STAGE0_SURVEY.md §3–§4 (the East market and
> quay rows), MASTERPLAN.md §5 (East Bank) and the Royal Docks row of the district table, ASSET_GRAMMAR.md, and drawing
> `04-east-bank.svg`. Read `src/towndecor.js` (`TD_AUTHORED`, `tdAuthored`, `tdZoneAt`, the gate at the top of `tdPut`, the docks and
> mews entries left in `TD_SETS.abeerdoom`, and the landmark ring in `townDecor`: every `ab_*` landmark claims 2.6 tiles) and the
> East Bank, East Row, Bell Street, quay and dock parts of `src/abeerdoom.js` (`AB_PLAN` areas `eastmarket` [552,1054,600,1072],
> `quayside` [300,1114,474,1122], `quaysidee` [496,1114,586,1122]; buildings, homes, anchors, the `cargo` and `banks` walks, guard
> posts `post_dock`, `post_exchange_br`; step 9 dressing: piers, boats, shipping crates, barrels, bollards, the watchtower).
> Check open PRs touching those files first. The towns must feel packed and alive (owner rule): fill with fitting pieces.
>
> Facts from Stage 0 (measured, v0.106): the East market gets 12 props, all from `tdPlazas`, including 3 market stalls and **four
> knight statues** in a neighbourhood market; the Royal Docks quay gets 35 (+18 on the east quay) with **7 market stalls**, tree
> planters, statues and benches on a working quay.
>
> Build:
> 1. Measure the real open rectangles in the built game (`TD.authored`, `?decor=debug`, the probe in STAGE2_REPORT's method:
>    tiles, `PIECES`, `KBUILD`, `TD.keep` per area) before choosing slots. Keep East Row, Bell Street, Quay Street, the bridges,
>    every door approach, every pier and gangway, the boats, the moored royal packet and the cargo walk clear.
> 2. **East market**: an authored zone. MASTERPLAN §5: reserve x 558–567 y 1044–1054 as the forecourt connection from the bridge to
>    East Bank; a small garden west of the market; two short retail rows facing an aisle y 1061–1065 in x 569–599; 4–8 stalls
>    depending on the homes and clear routes; low planting, everyday goods, a scribe frontage, one compact seating node. No royal
>    statue or oversized monument, no knights. Verify the north-facing home approaches south of East Row first.
> 3. **Royal Docks quays** (both quays): authored zones. A working waterfront: cargo clusters (crates, barrels, sacks, fish crates)
>    near the warehouse and customs doors, fish racks near the fish hall, rope and bollards, a hand cart or two, lamps; a clear quay
>    passage and gangways; no park furniture, no statues, no market stalls on the pier (a fish stall at the fish hall is fine).
>    Move the docks entries of `TD_SETS.abeerdoom` (fish crates, the stocks by the harbour watch) into slots; leave the mews entries
>    to a later stage unless the mews lie inside a new zone.
> 4. Keep every `tdFree` rule; never `force`. A rejected slot is fixed by moving it. Exchange Square, the castle courtyard, Crown
>    Green and the Greymantle yard stay slot-for-slot unchanged.
> 5. Tests: extend `tests/abeerdoom-smoke/run.py` (the Stage 2 per-zone loop over `TD.zones` already checks placement and strays
>    for every non-square zone; add each new zone's composition: market stall limits, no statues in the market, none on the
>    quays); all six acceptance walks within 10 % of the Stage 0 baseline (mine 13.1, arrival 118.6, banks 46.0, return 66.5,
>    king 37.9, cargo 57.6 s); frame cost check passes (the docks view); the per-town fingerprint for every other town unchanged.
> 6. Re-run `tools/export-world.py` (CHROME=path) and compare collider counts; run the abeerdoom smoke, world smoke and the node
>    rules suites; rebuild under the version `main` has (`./build.sh <current>`); README section `## vNEXT — Abeerdoom: East market
>    and the quays`. Before/after screenshots with `tools/abeerdoom/survey/shots.py` (add `east_market`, `quay_west`, `quay_east`
>    views; desktop and phone) under `docs/design/abeerdoom-urban-masterplan/stage3/`, listed in the PR.
>
> Do not touch streets, other towns, saves, server authority or the earlier zones. Report the model actually used, changed paths and
> tests actually run, and end with the Stage 4 handoff prompt (the residential and trades districts per MASTERPLAN's district
> table: Guild Street, the Lute Quarter, East residential and Gazebo Garden, the East Gate rest bay).
