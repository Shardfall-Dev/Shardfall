# Stage 6 handoff prompt (paste into a fresh thread)

> Abeerdoom Architectural Masterplan, **Stage 6 ONLY: the West Gate yard and the King's Mine campus, then the final acceptance pass
> against MASTERPLAN §8.** Sonnet medium for the decoration, Opus medium for any system change. No Fable. No Ludo, no new art.
> One branch, one PR; trigger CI once and stop; the merge queue picks the version.
>
> Repo Shardfall-Dev/Shardfall. Fetch `main`. Read, in `docs/design/abeerdoom-urban-masterplan/`: STAGE5_REPORT.md, STAGE4_REPORT.md,
> STAGE0_SURVEY.md, MASTERPLAN.md §6 (the West Gate, King's Mine and Cemetery rows) and §8, and ASSET_GRAMMAR.md. Read `src/towndecor.js`
> (`TD_AUTHORED`, the stage markers; the mews entries left in `TD_SETS.abeerdoom` are to be replaced by authored zones) and
> `src/abeerdoom-life.js` (so the yard's grooms and the mine's haulers use the same machinery).
>
> Build: (1) the West Gate yard `[268,1086,308,1124]` and the King's Mine forge yard `[554,849,597,862]` as authored zones, same method
> as Stages 1–4 (slots through `tdPut`/`tdFree`, rectangle closed to automatic passes, every slot placed, door approaches and the six
> acceptance walks clear); the cemetery stays untouched. (2) Add the grooms, travellers and mine haulers the masterplan lists to
> `ABL_ROSTER` (data rows only). (3) The final acceptance pass: score every district 1–5 on the §8 criteria with same-viewpoint
> screenshots (desktop and phone, day and night), and write it up in STAGE6_REPORT.md. Tests: extend `tests/abeerdoom-smoke/run.py`,
> run the usual suites, re-run `tools/export-world.py` if colliders change, rebuild under `main`'s version, README section
> `## vNEXT — Abeerdoom: West Gate and King's Mine`.
