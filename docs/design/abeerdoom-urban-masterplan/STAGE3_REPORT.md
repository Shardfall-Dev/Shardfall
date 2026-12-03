# Stage 3 — East Bank market and the working waterfront

Built 2026-12-02 on the Stage 2 branch (PR #180, `claude/project-thread-g2syul`, which contains the Stage 1 PR #151; neither
merged yet) at `main` f8246c1 (v0.116). Read with [STAGE2_REPORT.md](STAGE2_REPORT.md), [STAGE1_REPORT.md](STAGE1_REPORT.md) and
[STAGE0_SURVEY.md](STAGE0_SURVEY.md). The next session's prompt is [STAGE4_HANDOFF.md](STAGE4_HANDOFF.md).

## What changed in the game

Three more authored zones in `TD_AUTHORED.abeerdoom` (`src/towndecor.js`), same rules as Stages 1 and 2: slots go through the
normal `tdPut`/`tdFree` (nothing forced), then the rectangle is closed to every automatic pass.

| Zone | Rect | Slots placed | Character |
|---|---|---|---|
| `east_market` | [550.0, 1051.0, 603.0, 1075.0] | 58 of 58 | Neighbourhood market: everyday goods, low planting, no monument |
| `royal_quay` | [322.0, 1106.0, 474.9, 1123.0] | 101 of 101 | Working waterfront, west quay and the warehouse street above it |
| `east_quay` | [500.0, 1106.0, 586.9, 1123.0] | 65 of 65 | The same on the far side of the Dock Bridge |

- **East market.** Measured first: the market is a bare paved rectangle (x 552–600, y 1054–1072) with no building on it; the only
  homes south of East Row stand west of Bell Street, so no north-facing home approach crosses it. The old automatic result was 12
  props: four knight statues, a flower cart, two stalls and banners, plus street-pass benches and planters. Now: the East Bank
  forecourt (x 558–567, from East Row down to the aisle) is kept empty and only framed by two lamps and two low beds; a small
  garden west of the market (two trees, beds, two benches, a lamp, shrubs, a planter); two short retail rows facing the aisle
  (y 1061–1065, x 569–599, kept empty): row north has produce, bread and a butcher with crates, sacks and barrels at their backs,
  a handcart and a flower cart; row south has cloth, pottery, fish and a second greengrocer with pots, barrels, crates and
  sacks. That is 7 stalls. One compact seating node in the north-east corner (tree planter, two stone benches, a lamp), a scribe's
  pitch across East Row from Inkwell & Quill (notice board, bench, scroll shelf), and low planting and lamps along the north
  and south margins and the east edge. No statue, knight, lion or obelisk.
- **Royal Docks, both quays.** Measured first: the deck (y 1114–1122) has an unbroken passage along it, three pier roots on the
  west (x 351–353, 392–394, 433–435) and two on the east (x 521–523, 557–559), and the existing landmark crate and barrel piles,
  bollards and the watchtower, which stay. The old result was 35 + 18 props including 7 market stalls, tree planters, knights, benches
  and flower beds. Now each quay has: stock beside every warehouse, customs, chandlery and inn door (crates, barrels, sacks, firewood
  and a cart wheel at the shipwright, hay at the chandlery); stock between the doors; lamps along the Quay Street pavement; carts,
  a hay wagon and stock on the street edge of the deck; cargo clusters and second stacks on the water side; torches either side of
  each pier root; the fish hall has a fish stall, fish crates and a net-drying line; the harbourmaster has a notice board and
  bench; the stocks by the harbour watch and the old fish crates are slots now. The passage (y 1115.5–1119.5) and every pier
  approach (2.5 tiles each side of a root) hold nothing. No statue, no flower bed, no tree, no stone seat, no stall but the fish stall.
- **Moved out of `TD_SETS`**: the two fish-crate entries and the stocks (now slots). The mews entries stay for a later stage.
- `tools/abeerdoom/survey/shots.py` gained the views `east_market`, `quay_west`, `quay_east` and `fish_hall`, shot on the phone too.

## Measured results (this container, Chromium 1243 headless)

| Check | Result |
|---|---|
| Authored slots | 224 new slots, all placed at their coordinates (58 + 101 + 65); earlier zones still 265 of 265 (Stage 1 and 2); nothing automatic in any zone |
| Composition | East market 7 stalls, no statue, knight, lion, obelisk or well; both quays 0 statues, 0 park planting or stone seats, 0 stalls but one fish stall each, nothing in a pier approach; forecourt and aisle empty |
| Walk times (full stick) | mine 13.1 s, arrival 118.6 s, banks 46.0 s, return 66.5 s, king 37.9 s, cargo 57.6 s: **identical** to Stage 0 |
| Frame draw cost | see the smoke output below; passes (docks view well inside Mynoc's cost) |
| Other towns | per-town count and hash of kit props unchanged (the pinned v0.108 fingerprints still match) |
| Server export | `tools/export-world.py` re-run: colliders 8,411 (Stage 2) → 8,396; `shared/collision.js` matches the game on all 370,056 sampled points, creature footing on 108,202; `server/data/` regenerated |

Tests run here: `tests/abeerdoom-smoke/run.py` (all pass, with the new Stage 3 checks), `tests/world-smoke/run.py`,
`tests/world-smoke/wilds.py`, `tests/mynoc-smoke/run.py`, `tests/anniabreen-smoke/run.py`, `tests/check-build.py`, the 21 node
rules suites from `ci.yml` (all pass), `tools/export-world.py`. The other browser suites run in CI.

New checks in `tests/abeerdoom-smoke/run.py`: the Stage 2 per-zone loop now covers the three Stage 3 zones (every slot placed at
its coordinates, no stray automatic prop); 4–8 stalls and no statue, knight, lion, obelisk or well in the East market; on each
quay no statue or fountain, no park planting or stone seat, no stall but the fish stall, nothing within 2.5 tiles of a pier root;
the East Bank forecourt and the market aisle hold no prop; the six acceptance walks stay within 10 % of Stage 0.

## Before and after

Left before (Stage 2 branch), right Stage 3 (desktop 1280×720 scaled to 75 %, phone 844×390):

- [stage3/cmp-desktop_east_market.jpg](stage3/cmp-desktop_east_market.jpg), [phone](stage3/cmp-phone_east_market.jpg)
- [stage3/cmp-desktop_quay_west.jpg](stage3/cmp-desktop_quay_west.jpg), [phone](stage3/cmp-phone_quay_west.jpg)
- [stage3/cmp-desktop_quay_east.jpg](stage3/cmp-desktop_quay_east.jpg), [phone](stage3/cmp-phone_quay_east.jpg)
- [stage3/cmp-desktop_fish_hall.jpg](stage3/cmp-desktop_fish_hall.jpg), [phone](stage3/cmp-phone_fish_hall.jpg)

## Notes for later stages

- The quays read as working ground but are sparser than before (the old trees, benches and beds are gone on purpose). If the owner
  wants them fuller, add stock, nets and carts as slots; never put park furniture back and never reopen the automatic passes.
  Moored boats and dock workers are the live-activity stage (Stage 5), not decoration.
- No art exists for a rope coil, net rack or scribe's stall; the net-drying line (`td_washing_line`) and a scroll shelf stand in.
  A future art stage could add them.
- Every `ab_*` landmark claims a 2.6-tile ring in `TD.pts`, and the east-quay anchor (540.5, 1118.5) keeps 1.5 tiles clear.
- The mews entries left in `TD_SETS.abeerdoom` (hay wagon, hay bales, hitching rail) stay until the West Gate stage.
