# Stage 1 — authored decoration zones and the Exchange Square pilot

Built 2026-12-02 on `main` 978d977 (v0.108). Read with [STAGE0_SURVEY.md](STAGE0_SURVEY.md). The next session's prompt is
[STAGE2_HANDOFF.md](STAGE2_HANDOFF.md).

## What changed in the game

- **Authored zones** (`src/towndecor.js`, `TD_AUTHORED`): a district owns a rectangle and lists every prop in it as a named slot
  `[slot, asset, x, y, options?]`. `townDecor()` places the slots right after the keep zones are set and before `TD_SETS`, with
  the normal `tdPut` and every `tdFree` rule (never forced; options default to `{ road: 1 }` like the hand-placed sets). Only then is
  the rectangle closed: from that moment `tdPut` refuses any point inside it unless the call is the zone's own slot or a shop
  interior (`tdInside` keeps dressing shops), so `TD_SETS`, `tdWalls`, `tdStreets`, `tdParks` and `tdPlazas` all leave it alone.
  A slot that does not fit is skipped and recorded, never moved or replaced.
- **Report and debug**: `TD.authored` lists every slot with `placed` and, when rejected, the `TD.why` reason (`tile`, `road`,
  `ground`, `col`, `bld`, `door`, `piece`, `keep`, `near`, or `noart`). `?decor=debug` prints a one-line count and a table in the
  console. `TD.zones` holds the closed rectangles. `?decor=off` still leaves all decoration out.
- **Exchange Square** (`TD_AUTHORED.abeerdoom`, zone `exchange_square`, rect [383.5, 1032.5, 444.9, 1062.9]): exactly the 31 slots of
  STAGE0_SURVEY.md §5. **31 of 31 place.**
- **Removed from the square**: the 5 `awning` + `crates` landmarks, the `well` at [426.5, 1044.5] and the 2 `bench` landmarks in
  `genAbeerdoom` (`src/abeerdoom.js`), and the square's 12 entries in `TD_SETS.abeerdoom` (fountain, king's statue, flowerbed, six
  stalls, flower cart, handcart, the duplicate noticeboard). The herald's noticeboard, cart, packhorse, hitch, signpost, shrine,
  guard post and every keeper stay. Crown Green, docks and mews entries in `TD_SETS` are untouched (Stage 2).

The square now holds: one fountain with two inward stone benches and two beds; a clear West Bank forecourt framed by two lamps
and two planters; four stalls in two short rows (A: produce and bread with a flower cart and crates; B: cloth and pottery with
sacks, the herald behind); the shrine framed by two double lamps; a delivery corner by the cart; door aprons for the King's Rest
(planters) and the Exchange Hall (lamps); four edge trees; two corner lamps; a bench by the herald.

## Measured results (this container, Chromium 1243 headless)

| Check | Result |
|---|---|
| Authored slots | 31 of 31 placed at their exact coordinates; nothing automatic inside the zone |
| Square composition | 1 fountain, 0 wells, 1 noticeboard, 4 stalls, none within 3 tiles of the West Bank door |
| Walk times (full stick) | mine 13.1 s, arrival 118.6 s, banks 46.0 s, return 66.5 s, king 37.9 s, cargo 57.6 s: **identical** to Stage 0 |
| Frame draw cost (best of 5) | square 9.21 ms, castle 8.68 ms, docks 11.03 ms, Mynoc 13.09 ms (passes) |
| Other towns | kit props per town (count, FNV hash of sorted id@x,y) identical to v0.108 for Moonglen 762, Vespar 696, Mynoc 239, Quay 214, Brackenwold 121, the Abeerdoom cemetery 76 and the mine 1 |
| Abeerdoom | 4,784 → 4,785 kit props (the square lost the stacked passes and gained the slots; the street pass just east of it shifts, as Stage 0 predicted) |
| Server export | `tools/export-world.py` re-run: colliders 8,478 → 8,466, `shared/collision.js` matches the game on all 370,616 sampled points, creature footing matches on 108,202 points; `server/data/` regenerated |

Tests run: `tests/abeerdoom-smoke/run.py` (all pass, with the new checks), `tests/world-smoke/run.py` (all pass),
`tests/check-build.py`, the 20 node rules suites from `ci.yml` (all pass), `tools/export-world.py`. Not run here: the other
browser smoke suites (CI runs them).

New checks in `tests/abeerdoom-smoke/run.py`: every slot placed at its coordinates; no stray automatic prop in the zone; one
fountain, no well, one noticeboard; at most 4 stalls and none within 3 tiles of the West Bank door; the arrival, banks, king and
cargo walks within 10 % of the Stage 0 baseline; per-town count and hash of decoration outside Abeerdoom (pinned at v0.108: a PR
that means to redecorate another town updates its line there).

## Before and after

Left today, right Stage 1 (`tools/abeerdoom/survey/shots.py`, desktop 1280×720 and phone 844×390):

- [stage1/cmp-desktop_bank_approach.jpg](stage1/cmp-desktop_bank_approach.jpg)
- [stage1/cmp-desktop_fountain.jpg](stage1/cmp-desktop_fountain.jpg)
- [stage1/cmp-desktop_market_rowA.jpg](stage1/cmp-desktop_market_rowA.jpg)
- [stage1/cmp-desktop_rowB_herald.jpg](stage1/cmp-desktop_rowB_herald.jpg)
- [stage1/cmp-phone_bank_approach.jpg](stage1/cmp-phone_bank_approach.jpg)
- [stage1/cmp-phone_fountain.jpg](stage1/cmp-phone_fountain.jpg)

## Notes for later stages

- The square reads calmer and more open than before. The owner's standing rule is that towns feel packed and alive; the slot
  counts follow the package's first-pass ceilings, and life is meant to come from citizens (Stage 5). If the owner finds it too
  empty, add slots (planters, barrels, flowerpots against the shop fronts) to `TD_AUTHORED`, never reopen the automatic passes.
- At the Exchange Hall apron the two slot lamps stand near street-pass lamps outside the zone (Stage 0 visual note).
- `tools/abeerdoom/survey/probe_build.py` patches strings that Stage 1 removed (the awning loop and the well line) and so only works
  on pre-Stage-1 builds. For new zones, edit `TD_AUTHORED` and read `TD.authored` or `?decor=debug` in the real build instead.
