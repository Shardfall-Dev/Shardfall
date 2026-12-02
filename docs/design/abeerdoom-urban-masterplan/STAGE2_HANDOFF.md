# Stage 2 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 2 ONLY: royal and fortified spaces — the Royal Castle courtyard, Crown Green and the
> Greymantle Hold yard.** Opus medium (game system). No Fable. No Ludo, no new art. One branch, one PR; stop when the PR is open and
> CI is green; the merge queue picks the version.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`; if the Stage 1 PR ("Abeerdoom: an authored Exchange Square") has not merged, read its
> branch. Read, in `docs/design/abeerdoom-urban-masterplan/`: **STAGE1_REPORT.md**, then STAGE0_SURVEY.md §3–§4 and §6, MASTERPLAN.md
> (royal and fortified districts), ASSET_GRAMMAR.md. Read `src/towndecor.js` (`TD_AUTHORED`, `tdAuthored`, `tdZoneAt`, the gate at
> the top of `tdPut`, `TD_SETS.abeerdoom`) and the castle, Crown Green and Greymantle parts of `src/abeerdoom.js` (`genAbeerdoom`
> step 9 dressing; `AB_PLAN` anchors, walks and guard posts). Check open PRs touching those files first.
>
> Facts from Stage 0 (measured, v0.106): the castle courtyard [262, 962, 388, 1012] gets 145 props (98 from `tdPlazas`, 44 from
> streets) including **30 market stalls**, braziers, wells and knight statues; the Greymantle Hold yard [440, 820, 495, 858] gets 71
> (27 plaza) with **11 stalls**; on Crown Green [385, 976, 404, 1004] every hand-placed `TD_SETS` piece (2 knights, 2 lions, 2 red
> banners, the obelisk) is **rejected** (road / keep / near) and 11 random plaza props take the space.
>
> Build:
> 1. Make each of the three spaces an authored zone in `TD_AUTHORED.abeerdoom` (measure the real open rectangles in the built game
>    first; keep the castle walls, towers, gatehouse, drawbridge, throne hall interior, barracks and every guard post outside the
>    slots' way). If a zone must keep some automatic pass (for example street lamps along the castle road), add an explicit per-zone
>    option such as `closes: ['plazas', 'sets', 'parks']` to `TD_AUTHORED` and honour it in the `tdPut` gate, defaulting to closing
>    everything as Exchange Square does; Exchange Square must stay byte-identical.
> 2. Courtyard: a ceremonial, military space, not a market. No stalls, no wells, no handcarts. Use banners, braziers, a pair of knight
>    statues framing the hall door, tree planters or lanterns along the procession line to the throne hall, a weapon rack / training
>    corner near the existing dummies. Keep the procession axis and the castle walk clear.
> 3. Crown Green: re-site the knights, lions, banners and obelisk so they actually place (read the reason from `TD.authored`, move
>    each slot off the road tiles, keep zones and the King's Lantern monument's ring); remove those entries from `TD_SETS.abeerdoom`.
>    A formal green: lions flanking the approach, knights at the drawbridge end, banners, the obelisk on the axis, flowerbeds.
> 4. Greymantle Hold yard: a fortified estate's yard. No stalls. Hay bales, barrels, a weapon rack, a hitching rail, braziers by the
>    gate, a cart; keep the drawbridge and the gate clear.
> 5. Keep every `tdFree` rule; never `force`. A rejected slot is fixed by moving it, not by relaxing the rules. Use `TD.authored` /
>    `?decor=debug` in the real build to validate (the old `tools/abeerdoom/survey/probe_build.py` only patches pre-Stage-1 builds).
> 6. Optional small fix from Stage 1: at the Exchange Hall apron the two slot lamps stand near street-pass lamps just outside the
>    square; trim one family only if it can be done without changing the square's slots.
> 7. Tests: extend `tests/abeerdoom-smoke/run.py`: every new slot placed; zero market stalls and zero wells in the courtyard and the
>    Greymantle yard; the Crown Green set pieces present; the castle route and every acceptance walk within 10 % of the Stage 0
>    baseline (mine 13.1, arrival 118.6, banks 46.0, return 66.5, king 37.9, cargo 57.6 s); frame cost check still passes (castle
>    view); the per-town decoration fingerprint for every other town unchanged; Exchange Square's 31 slots unchanged.
> 8. Re-run `tools/export-world.py` (CHROME=path) and compare collider counts; run the abeerdoom smoke, world smoke and the node rules
>    suites; rebuild under the version `main` has (`./build.sh <current>`); README section `## vNEXT — Abeerdoom: royal courtyards`.
>    Before/after screenshots with `tools/abeerdoom/survey/shots.py` (its `castle_court` and `crown_green` views, desktop and phone)
>    committed under `docs/design/abeerdoom-urban-masterplan/stage2/` and listed in the PR.
>
> Do not touch streets, other towns, saves, server authority, Exchange Square's slots, the East market or the quays (Stage 3).
> Report the model actually used, changed paths and tests actually run, and end with the Stage 3 handoff prompt (East Bank market
> after drawing 04, and the working waterfront: Royal Docks quays).
