# Stage 5 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 5 ONLY: urban life — the activity graph, guard shifts, porters, dock workers and
> market-day citizens, using the existing townlife and online living architecture.** Opus medium (game system). No Fable. No Ludo,
> no new art. One branch, one PR; trigger CI once and stop; the merge queue picks the version.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`; if the Stage 4 PR ("Abeerdoom: trades, culture and homes"), Stage 3 ("East market and
> the quays"), Stage 2 ("royal courtyards") or Stage 1 ("an authored Exchange Square") has not merged, build on the newest of their
> branches (each contains the earlier ones) and say which. Read, in `docs/design/abeerdoom-urban-masterplan/`: **STAGE4_REPORT.md**,
> STAGE3_REPORT.md, STAGE0_SURVEY.md (§ on townsfolk: Abeerdoom has 0 townsfolk and 62 fixed named NPCs), MASTERPLAN.md §7 (urban
> life design) and the district table in §6. Read `src/townlife.js` (homes, routines, patrols, the travelling merchant),
> `src/abeerdoom.js` (`AB_PLAN` anchors, walks, `AB.homes`, `AB.spawns`, the service NPC table around line 440), `docs/server/LIVING_WORLD.md` and the server's
> living-world code before designing anything. Check open PRs touching those files first.
>
> Design (MASTERPLAN §7): an activity *graph*, not a script. Home → work or service → market or garden → home; guard post → patrol →
> post; cargo arrival → warehouse → market drop. Use the existing 120-minute game day and the existing simulation clock. Morning:
> workers and deliveries; day: bank and market peak, customers at service pockets; evening: inns and the Lute Quarter; night: reduced
> commerce, guards and lanterns. Stagger every actor by a seeded offset; nobody synchronises on a bell.
>
> Build:
> 1. **Measure first** (the method of Stages 1–4): which townsfolk and routines the game already runs in Mynoc and Vespar, what an
>    Abeerdoom home claims (`AB.homes`, `homes` in `townlife.js`), how many actors the frame budget and the tier system (`tiers.js`)
>    allow in the capital, and what the server simulates for towns today. Write the findings into STAGE5_REPORT.md.
> 2. **Citizens**: give Abeerdoom's homes residents with seeded names (first names must not clash with any other town's NPCs: tests
>    look NPCs up by first-name prefix) using the existing townsfolk and wardrobe data (`SF.WARDROBE`, `src/npc3d.js`); no duplicate
>    merchants, no fake quest markers, no stolen service posts. Routes use the real streets, bridges and door approaches that the
>    masterplan decoration keeps clear (the six acceptance walks and `TD.keep` are the contract).
> 3. **Guards**: shift change at the castle gate, Crown Bridge and the East Gate; patrol legs between the existing guard posts. The
>    existing named guards keep their posts; added patrols come from the same `townlife` patrol machinery.
> 4. **Porters and dock workers**: cargo from the Royal Docks quays and the East Quay to the warehouses and the Exchange Square market
>    drop, following the `cargo` walk's anchors; the stacks Stage 3 placed are the destinations. Moored boats stay scenery.
> 5. **Market day**: more citizens at the East market and Exchange Square at midday, at the stalls' service pockets, fewer at night;
>    the Lute Quarter and the inns fill in the evening; Gazebo Garden gets a few strollers.
> 6. **Online**: no fake client-side actors online. Follow the server Living World contract (every tick system goes through
>    `World.guard`, one step at a time, ten rules); if the server cannot yet simulate a role, show static environmental
>    storytelling there and say so. Do not call the game multiplayer.
> 7. Keep every named service NPC at its post and every tutorial reachable (Abeerdoom tutorial queue:
>    `docs/design/ABEERDOOM_TUTORIAL_QUEUE.md`). Never strand a named NPC, never remove a required service.
> 8. Tests: extend `tests/abeerdoom-smoke/run.py` (routines run for a game day without a stuck actor, nobody stands inside a
>    building footprint or a prop's collider, the six acceptance walks stay within 10 % of the Stage 0 baseline with the new
>    citizens walking, named NPCs still at their posts, the frame-cost check passes); run `tests/world-smoke/run.py`, `wilds.py`,
>    the Mynoc and Anniabreen smokes and the node rules suites; re-run `tools/export-world.py` if the exported population changes.
>    Rebuild under the version `main` has (`./build.sh <current>`); README section `## vNEXT — Abeerdoom: urban life`.
>
> Do not touch streets, decoration zones, other towns, saves or server authority. Report the model actually used, changed paths and
> tests actually run, and end with the next handoff (Stage 6: the West Gate yard and the King's Mine campus, then the final
> acceptance pass against MASTERPLAN §8) if the owner wants it.
