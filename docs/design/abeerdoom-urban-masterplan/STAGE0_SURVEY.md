# Stage 0 — survey, reconciliation and the validated Exchange Square plan

Survey of `main` at 60ac796 (v0.106), 2026-12-02. Read with [MASTERPLAN.md](MASTERPLAN.md). Everything here was measured in the
real built game (`Shardfall_v0.106.html`, Chromium, Playwright), not read off the drawings. No runtime code, art, streets or saves
changed in this stage.

Open PRs at survey time: #140 (200-hunter stress test), #141 (horse/deer scale), #142 (GM spawn list), #125 and #115 (old). None
touches `src/abeerdoom.js` or `src/towndecor.js`, so nothing clashes with Stages 1–2.

## Evidence

| File | What it shows |
|---|---|
| [stage0/01-city-map-v0.106.png](stage0/01-city-map-v0.106.png) | Whole city from the generated grid (`tools/abeerdoom/render_map.py`) |
| [stage0/02-exchange-current.png](stage0/02-exchange-current.png) | Exchange Square today: tiles, buildings, doors, colliders, walk corridors, keep zones, every prop by source |
| [stage0/03-exchange-validated.png](stage0/03-exchange-validated.png) | The validated plan below, placed by the game's own `tdPut`/`tdFree` |
| [stage0/cmp-bank_approach.jpg](stage0/cmp-bank_approach.jpg), [cmp-fountain.jpg](stage0/cmp-fountain.jpg), [cmp-market_rowA.jpg](stage0/cmp-market_rowA.jpg) | In-game desktop views, today (left) and the validated plan (right) |
| [stage0/castle-court-today.jpg](stage0/castle-court-today.jpg), [crown-green-today.jpg](stage0/crown-green-today.jpg) | Market stalls, statues and wells in the castle courtyard and on Crown Green today |

Tools (in `tools/abeerdoom/survey/`, need `CHROME=/path/to/chrome`): `probe_build.py` copies a build with logging around every
`tdPut` (source pass, plaza anchor, result, rejection reason), a debug hook and an opt-in `window.__AUTHOR` authored-zone mode;
`dump.py` exports tiles, colliders, buildings, doors, NPCs, keep zones and the decoration log; `zoom_map.py` draws the square;
`shots.py` takes the in-game views; `exchange_square_slots.json` holds the validated slots.

## 1. Corrections to the design package

The package is right about the problem. Its coordinates mostly hold; these differ from the real game:

| Package says | Real game |
|---|---|
| Fountain pocket, fountain at [425,1056] | That spot is on the **cargo acceptance walk** (x 416.5 north to y 1055.5, then east to the market drop [436.5,1056.5]). The fountain stays where it is today, [426.5,1050.5], which already sits between the spine and the cargo route. |
| Bank forecourt [396,1033,405,1045] | Also the start of the **king walk**, which leaves the bank door west along y 1033.5 to x 389.5 and north to Crown Green. The NW strip y 1032.5–1034.6 must stay open, so the forecourt lamps sit at y 1036. |
| Spine [384.5,1044,443.5,1049.4] | The real protected corridor is the arrival/banks walk at y 1047.5 (keep radius 1.1 + prop radius) plus the shrine keep (r 3 around [414.5,1050.5]). Matches closely. |
| Store north of the square "Jeweller" | It is **The Silver Stag** (jeweller), door S at x 426; Brightwater Provisions door at x 439. |
| West edge of the square usable from x 384 | Shore/moat tiles at x ≤ 385 make `tdFree` reject anything with a radius there; usable from x ≈ 386.5. |
| King's Rest door x 397, Exchange Hall door x 428 (both N, y 1066) | Confirmed. Their `tdDoorNear` aprons reach into the square only to y ≈ 1062. |
| Townsfolk to animate | **There are none.** Abeerdoom has 62 NPCs: 17 guards and 45 keepers or officials, all at fixed posts. `LIFE_TOWNS` in `src/townlife.js` covers only Vespar, Mynoc, Brackenwold and Moonglen, and `server/data/population.json` has only the cemetery undead for Abeerdoom. Stage 5 starts from zero citizens, not from a schedule to tune. |

## 2. Why the square looks random: three systems stack

In the square rect [384,1033,444,1062] today:

1. **`TD_SETS.abeerdoom` (hand-placed, `src/towndecor.js`)**: 12 entries tried, 7 placed: fountain, produce stall [398.5,1046] (in front of the bank), bread stall, pottery stall [444.5,1057] (on Exchange Row's mouth), flower cart, handcart and a **second noticeboard** [421.5,1040.5] that duplicates the herald's real one. Rejected by the keep zones: king's statue, flowerbed, fish, cloth and meat stalls.
2. **`genAbeerdoom` landmarks (`src/abeerdoom.js` line 304–305)**: 5 `awning` landmarks (each redrawn by `tdSwap` as a hashed market stall) with 5 crate stacks, the **well** [426.5,1044.5] 6 tiles from the fountain, and 2 benches, one on the spine side of the shrine.
3. **`tdPlazas`** (every 8 tiles on open paving, hashed into one of 7 compositions): 11 anchors in the square, 17 props: a knight statue, two braziers, double lanterns, barrels, tree planters and six more stalls.

Result: **14 market stalls** in no rows, two focal pieces (fountain + well) and a stray statue, none facing a building. The game's
`tdFree` only checks clearance, never composition, so all of it is "valid".

## 3. The same plaza pass misfires elsewhere in the capital

`tdPlazas` treats every 7×7 patch of cobbles as a market square. Measured placements (props placed by source):

| Area | Props | Market stalls | Comment |
|---|---|---|---|
| Royal Castle courtyard [262,962,388,1012] | 145 (98 plaza, 44 street) | **30** | Stalls, braziers, wells and knight statues fill the royal courtyard; see castle-court-today.jpg |
| Greymantle Hold yard [440,820,495,858] | 71 (27 plaza) | **11** | A fortified estate's yard dressed as a fair |
| Crown Green [385,976,404,1004] | 11 (all plaza) | 3 | Every hand-placed ceremonial piece (2 knights, 2 lions, 2 banners, obelisk) is **rejected** (road/keep/near) and random plaza props take the space |
| Royal Docks quay | 35 + 18 east | 7 | Tree planters, statues and benches on a working quay |
| East market [552,1054,600,1072] | 12 (all plaza) | 3 | Four knight statues in a neighbourhood market |
| King's Mine forge yard | 5 | 0 | Braziers and barrels, acceptable |
| Lyre Garden, Gazebo Garden | 21, 85 | 0 | Parks and streets passes; garden-like, acceptable |

Abeerdoom alone has 4,860 of the world's 6,893 decoration props (`TD_DENSITY.abeerdoom = 1`).

## 4. Fixed things the plan must respect (measured)

- **Acceptance walks** (all pass today, times below): arrival and banks along y 1047.5 and x 400.5; king along y 1033.5 → x 389.5; cargo along x 416.5 → y 1055.5 → [436.5,1056.5].
- **Keep zones** (`TD.keep`): shrine [414.5,1050.5] r 3; anchors r 1.5: bank door [400.5,1032.4], square [414.5,1047.5], herald [441.5,1036.5], noticeboard [439.6,1034.4], cart [386.8,1057.5], packhorse [389.6,1059.4], guard post [446.5,1043.5], market drop [436.5,1056.5]; signpost [445.5,1042.5].
- **Doors**: West Bank S x 400; Silver Stag S x 426; Brightwater S x 439; King's Rest N x 397; Exchange Hall N x 428; home 15 N x 442.
- **Semantic objects to keep**: shrine, herald's noticeboard (lm), cart, packhorse and hitch, signpost, guard post, all keepers.
- **Removable decoration** (no gameplay meaning; `grep` finds no logic reading these landmarks): the 5 awnings + crates, the well, the 2 benches, every `TD_SETS` and plaza prop in the square. Removing their colliders can change the server's world export: re-run `tools/export-world.py` and compare.

## 5. The validated Exchange Square plan

Tested by running the real decoration flow in authored mode: the square rect [383.5,1032.5,444.9,1062.9] is closed to
`TD_SETS`, streets, parks, plazas and the awning/well/bench landmarks; the slots below are placed first with `tdPut` (all
clearance rules unchanged). **31 of 31 slots pass**; 4 first-draft slots were moved after their exact blocker was found (forecourt
lamp on the king walk, two stock piles too close to their stalls, delivery pile on shore tiles) and one (delivery sacks) was dropped.

| Slot | Asset | World x, y |
|---|---|---|
| `fountain.focal` | td_fountain | 426.5, 1050.5 |
| `fountain.bench_w` | td_bench_stone | 423.0, 1050.5 |
| `fountain.bench_e` | td_bench_stone | 430.0, 1050.5 |
| `fountain.bed_nw` | td_flowerbed | 423.5, 1052.6 |
| `fountain.bed_ne` | td_flowerbed | 429.5, 1052.6 |
| `forecourt.lamp_w` | td_lantern | 397.5, 1036.0 |
| `forecourt.lamp_e` | td_lantern | 403.5, 1036.0 |
| `forecourt.planter_w` | td_planter_box | 396.5, 1038.5 |
| `forecourt.planter_e` | td_planter_box | 404.5, 1038.5 |
| `rowA.stall_produce` | td_stall_produce | 410.5, 1037.5 |
| `rowA.stall_bread` | td_stall_bread | 410.5, 1041.5 |
| `rowA.flower_cart` | td_flower_cart | 407.0, 1036.0 |
| `rowA.stock_crates` | td_crates | 407.8, 1039.5 |
| `rowB.stall_cloth` | td_stall_cloth | 433.5, 1038.5 |
| `rowB.stall_pottery` | td_stall_pottery | 433.5, 1042.5 |
| `rowB.stock_sacks` | td_sacks | 436.2, 1040.5 |
| `delivery.crates` | td_crates | 387.5, 1052.8 |
| `delivery.barrels` | td_barrels | 389.2, 1052.8 |
| `kingsrest.planter_w` | td_planter_box | 394.0, 1062.3 |
| `kingsrest.planter_e` | td_planter_box | 400.0, 1062.3 |
| `exhall.lamp_w` | td_lantern | 425.0, 1062.3 |
| `exhall.lamp_e` | td_lantern | 431.0, 1062.3 |
| `edge.tree_nw` | td_tree_planter | 386.5, 1040.5 |
| `edge.tree_w` | td_tree_planter | 386.5, 1047.0 |
| `edge.tree_se` | td_tree_planter | 442.5, 1060.5 |
| `edge.tree_ne` | td_tree_planter | 443.0, 1052.0 |
| `shrine.lamp_w` | td_lantern_double | 409.0, 1050.5 |
| `shrine.lamp_e` | td_lantern_double | 420.0, 1050.5 |
| `square.lamp_ne` | td_lantern | 443.5, 1036.5 |
| `square.lamp_sw` | td_lantern | 394.5, 1056.0 |
| `herald.bench` | td_bench_wood | 436.5, 1035.2 |

Composition: a clear bank forecourt framed by two lamps and two planters; four stalls in two short rows (A west of King's Way, B
in front of Brightwater with the herald and noticeboard behind), stock at the stalls' backs; one focal fountain with inward
benches and beds; the shrine framed by a lamp pair; a delivery corner beside the existing cart and packhorse; door aprons for the
King's Rest and Exchange Hall; four edge trees. Counts are within the package's first-pass ceilings (4 stalls, 1 fountain, 3
seats, 6 planting accents, 6 entrance/forecourt lamps).

Checks on that authored build (same machine, same build otherwise):

- `tests/abeerdoom-smoke/run.py`: **all pass**, every acceptance walk the **same time to 0.1 s** as today (below), all doors and anchors reachable, no page errors.
- Outside the square, about a dozen street-pass placements just east of it (x 445–467, Exchange Row) shift because their neighbours changed. Stage 1 must either accept this ripple inside Abeerdoom or start those streets from a fixed seed; other towns are untouched by construction but must be hash-compared.
- Visual note for Stage 2: at the Exchange Hall apron the two new lamps sit next to existing street-pass lamps outside the zone; trim one family there.

## 6. Baselines (v0.106, this container, Chromium 1243 headless)

| Check | Result |
|---|---|
| `tests/abeerdoom-smoke/run.py` | ALL PASSED, 60 s |
| Walk times (full stick) | mine 13.1 s, arrival 118.6 s, banks 46.0 s, return 66.5 s, king 37.9 s, cargo 57.6 s |
| Frame draw cost (smoke's best-of-5) | square 11.44 ms, castle 10.23 ms, docks 13.34 ms, Mynoc 14.46 ms; authored square 10.53 ms |
| Decoration | 6,893 props in the world, 4,860 in Abeerdoom; 288 landmarks swapped to kit art |
| Abeerdoom NPCs | 62 (17 guards, 45 keepers/officials), none moving |

Not run in Stage 0: the server living-world tick and network load (no Abeerdoom townsfolk exist on the server yet; the load
harness is open PR #140), and phone-hardware frame times. Stage 5 must baseline those before adding citizens.

## 7. Recommended stage order after this survey

1. **Stage 1 — authored zones + Exchange Square** (one PR): add district-owned authored zones to `src/towndecor.js`, close them to every automatic pass and to the square's awning/well/bench landmarks, place the 31 slots above. Doing Stage 1 and the square pilot together is small and fully measured now.
2. **Stage 2 — royal and fortified spaces**: castle courtyard, Crown Green (re-site the rejected knights, lions, banners and obelisk so they actually place), Greymantle Hold yard: close them to `tdPlazas` and give each a short authored set.
3. **Stage 3 — East Bank and the working waterfront**: East market (drawing 04) and the quays.
4. Entrance reveal, urban life (citizens from zero), ambience and QA as in [IMPLEMENTATION.md](IMPLEMENTATION.md).
