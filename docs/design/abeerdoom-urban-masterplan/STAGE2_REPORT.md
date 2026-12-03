# Stage 2 — the royal and fortified spaces

Built 2026-12-02 on the Stage 1 branch (PR #151, `claude/project-thread-2rrntj`, not yet merged) merged with `main` f8246c1
(v0.116). Read with [STAGE1_REPORT.md](STAGE1_REPORT.md) and [STAGE0_SURVEY.md](STAGE0_SURVEY.md). The next session's prompt is
[STAGE3_HANDOFF.md](STAGE3_HANDOFF.md).

## What changed in the game

Three more authored zones in `TD_AUTHORED.abeerdoom` (`src/towndecor.js`). Each closes its rectangle to every automatic pass
after its own slots are placed, exactly as Exchange Square does, so no per-zone `closes` option was needed (the automatic street
lamps were not worth keeping inside these spaces; each zone lights itself). Every slot uses the normal `tdPut`/`tdFree` rules;
nothing is forced.

| Zone | Rect | Slots placed | Character |
|---|---|---|---|
| `castle_court` | [261.0, 964.2, 376.0, 1016.9] | 139 of 139 | Ceremonial and military: no stalls, wells or handcarts |
| `crown_green` | [384.9, 975.5, 404.9, 1004.9] | 28 of 28 | A formal green before the drawbridge |
| `greymantle_yard` | [430.6, 820.2, 496.4, 857.4] | 67 of 67 | A fortified estate's working yard |

- **Castle courtyard.** Braziers inside the gatehouse and torches on the curtain wall; the procession avenue along y 990.5
  (four pairs of planted trees, three pairs of red and blue banners, double lamps at its end); planted trees and lamps along the
  diagonal turn to the hall and the last stretch north; two knight statues framing the Great Hall door, flowerbeds and braziers
  along the hall front, planters and lamps at the council chamber; a training corner by the three dummies (weapon and polearm
  racks, shields, mail, hay targets, a bench, barrels) and racks at the barracks front; the king's statue in a garden of beds,
  trees, benches and a lamp pair on its axis; a tree-lined walk with benches south of it; a knights' memorial obelisk with beds,
  trees and lamps; the parade ground (kept open) framed by banners north and south, braziers at its corners, three archery butts
  with a bow rack, racks and armour stands along the east wall; a stores corner by the cart way (barrels, crates, sacks,
  firewood, hay, a cart wheel); planted trees and torches along the west wall.
- **Removed from the courtyard**: the `well` landmark at [330.5, 994.5] in `genAbeerdoom` (it stood beside the procession). The
  dummies, the gate and hall banners, the throne room and every guard post stay.
- **Crown Green.** The seven `TD_SETS.abeerdoom` entries that were always rejected are gone from `TD_SETS`; the green's pieces are
  slots now. Measured reasons: the `ab_banner` landmarks beside the drawbridge claim a 2.6-tile ring in `TD.pts` (every `ab_*`
  landmark does), which pushed the knights to y 987.45 / 993.55 (still framing the drawbridge end, clear of the guard posts and
  the king walk); the lions were rejected as `road` because their entries lacked `road: 1`. Result: knights at the drawbridge
  end, lions flanking the approach from Crown Road (x 402.5), four banners, four beds round the King's Lantern, the obelisk on its
  axis at [394.5, 1000.5], a small formal garden (beds, benches, a double lamp, two planted trees) on the north side, planted trees
  and lamps along the east edge. Crown Road (y 990.5) and Castle Lane (x 388.5) stay open.
- **Greymantle Hold yard.** Braziers at the gate; an avenue from the door to the gate (x 459.5–467.5) of planted trees and double
  lamps; the estate's banners along the hold's front and planters at its door; the stable side (two hitching rails, two troughs,
  the hay wagon, bales, sacks, barrels, crates, firewood, a handcart, a cart wheel); the arms side (weapon, polearm and bow racks,
  shields, mail, plate and leather on stands, three hay targets, two benches, braziers, a lamp); cypress rows, firewood, a kitchen
  plot and torches on the west grass; cypresses, beehives, a coop and a torch on the east grass.
- `tools/abeerdoom/survey/shots.py` gained the views `castle_avenue`, `castle_statue` and `hold_yard`, shoots the Stage 2 views on
  the phone too, and takes an optional comma list of views.

## Measured results (this container, Chromium 1243 headless)

| Check | Result |
|---|---|
| Authored slots | 234 of 234 new slots placed at their coordinates; Exchange Square still 31 of 31; nothing automatic in any zone |
| Composition | courtyard and hold yard: 0 market stalls, 0 wells (before: 30 and 11 stalls); courtyard: 0 handcarts; Crown Green: 2 knights, 2 lions, 4 banners, 1 obelisk, the King's Lantern |
| Walk times (full stick) | mine 13.1 s, arrival 118.6 s, banks 46.0 s, return 66.5 s, king 37.9 s, cargo 57.6 s: **identical** to Stage 0 |
| Frame draw cost (best of 5) | square 10.39 ms, castle 9.88 ms, docks 13.22 ms, Mynoc 14.41 ms (passes) |
| Other towns | per-town count and hash of kit props unchanged (the pinned v0.108 fingerprints still match) |
| Server export | `tools/export-world.py` re-run: colliders 8,466 (Stage 1) → 8,411; `shared/collision.js` matches the game on all 370,176 sampled points, creature footing on 108,202; `server/data/` regenerated |

Tests run here: `tests/abeerdoom-smoke/run.py` (all pass, with the new Stage 2 checks), `tests/world-smoke/run.py`,
`tests/check-build.py`, the 21 node rules suites from `ci.yml` (all pass), `tools/export-world.py`. The other browser suites run
in CI.

New checks in `tests/abeerdoom-smoke/run.py`: for each Stage 2 zone, every slot placed at its coordinates and no stray automatic
prop; no market stall and no well in the courtyard and the hold yard; no handcart in the courtyard; Crown Green's knights,
lions, banners, obelisk and the King's Lantern present; the walk check now covers all six acceptance walks (mine and return
added).

## Before and after

Left before (Stage 1 + main), right Stage 2 (`tools/abeerdoom/survey/shots.py`, desktop 1280×720 scaled to 75 %, phone 844×390):

- [stage2/cmp-desktop_castle_court.jpg](stage2/cmp-desktop_castle_court.jpg), [phone](stage2/cmp-phone_castle_court.jpg): the turn on the procession route
- [stage2/cmp-desktop_castle_avenue.jpg](stage2/cmp-desktop_castle_avenue.jpg), [phone](stage2/cmp-phone_castle_avenue.jpg): the avenue from the gate
- [stage2/cmp-desktop_castle_statue.jpg](stage2/cmp-desktop_castle_statue.jpg), [phone](stage2/cmp-phone_castle_statue.jpg): the king's statue garden
- [stage2/cmp-desktop_crown_green.jpg](stage2/cmp-desktop_crown_green.jpg), [phone](stage2/cmp-phone_crown_green.jpg)
- [stage2/cmp-desktop_hold_yard.jpg](stage2/cmp-desktop_hold_yard.jpg), [phone](stage2/cmp-phone_hold_yard.jpg)

## Notes for later stages

- The courtyard is 113 × 49 tiles of paving; even with 139 pieces the parade ground and the turn read open in one camera view.
  That is deliberate for a muster ground, but if the owner wants it fuller, add slots (more banners, braziers, planters along the
  walls) to `castle_court`, never reopen the automatic passes. Life there should come from routines (guard change, court
  procession: Stage 5).
- Any `ab_*` landmark claims a 2.6-tile ring in `TD.pts` (`townDecor`, the landmark ring). Slots next to castle banners, towers or
  the drawbridge must keep that distance.
- The optional Stage 1 follow-up (the two Exchange Hall apron lamps beside street-pass lamps just outside the square) was not done:
  trimming the street pass there would change the street placements east of the square and the gain is small.
