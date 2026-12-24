# Phone memory pass, 2026-12-24

Why: a phone's browser ends or reloads a page that holds too much. #891 used 12 to 17 % more memory than the build before it (`PHONE_PERF_PASS.md`), and nobody had looked at what is never let go. Measured on `claude/train-tonight-v331d` (e7f8ae46).

**Not measured on a real iPhone or any phone.** Everything here is desktop Chrome at phone size, without a graphics chip. Safari counts and frees pictures its own way, so these numbers compare builds; they do not say when an iPhone reloads the page.

## What was never let go

| What | After one walk | Why |
|---|---|---|
| Creature sheets, cut into one canvas per facing | 566 MB of canvases, growing with every species met | a wide sheet is 26 to 37 MB of pixels, about 85 % empty; kept for as long as the page was open |
| The creature sheets and colour masks themselves | about 1,000 MB if all are decoded | held after the canvases were cut from them |
| Figure sheets (people's clothes, armour, weapons) | about 1,000 sheets, growing with every outfit met | every clip of every piece anybody wore, bow and spell clips included |

The browser may drop the decoded pixels of a loaded picture by itself and make them again; it cannot do that with a canvas. The limit of 25aab45f covers one thing only, the hairless copies of figure sheets (32 MB on touch screens). It works and is unchanged.

## What changed

- **Only the painted part of a creature's cells is kept** (`bsPack`, `src/game.js`), for the art and its colour mask. Where that part is, is measured when the sheets are embedded (`BESTIARY.box`, `tools/embed_bestiary.py`; 55 KB). The sheet and mask are let go once cut. Recoloured cells are cropped the same way.
- **Species nobody near needs go** (`artNear`): over 64 MB on a touch screen (192 MB elsewhere), those not needed for 30 seconds, the longest unused first. Anything within about 500 pixels outside the screen counts as near and is loaded before it is seen, so offline a species now also loads earlier the first time.
- **Figure sheets nobody near wears go** (`h3Far`): over 360 sheets on a touch screen (1,400 elsewhere), those unused for a minute. Never your own. A person coming near has theirs fetched again (`n3Near`, `src/npc3d.js`).
- For other people only the clips they use are fetched ahead: standing, walking, running, the war stance, being hit, death, their weapon's blow and the clip being drawn.

## Before and after

844x390 at 3 pixels a point, processor not slowed. A walk of about five minutes: Abeerdoom, 700 m to the wilds, a loop there, two dungeons, back through the wilds, a round of the town. Both builds at the same time in browsers of their own, two rounds. MB, before / after.

| Place | Canvases, round 1 | Canvases, round 2 | Page's memory, round 1 | Page's memory, round 2 |
|---|---|---|---|---|
| Abeerdoom, start | 195 / 193 | 195 / 191 | 1469 / 1495 | 1335 / 1414 |
| Abeerdoom, after a round | 206 / 208 | 218 / 215 | 1266 / 1263 | 1291 / 1255 |
| Wilds, arriving | 504 / 314 | 471 / 300 | 1707 / 1520 | 1732 / 1439 |
| Wilds, after the loop | 578 / 367 | 500 / 316 | 1783 / 1539 | 1639 / 1484 |
| Liar's Keep | 665 / 390 | 585 / 334 | 1791 / 1534 | 1696 / 1466 |
| Sorrowstone | 719 / 418 | 645 / 349 | 1815 / 1537 | 1738 / 1473 |
| Back in Abeerdoom | 865 / 353 | 876 / 333 | 2165 / 1760 | 2260 / 1743 |

- Highest seen for the page: 2240 / 1870 and 2400 / 1908.
- Figure sheets held at the end: 963 / 651 and 1002 / 626. They are above 360 there because the last minute was spent among the people wearing them.
- "Page's memory" includes several hundred MB of decoded pictures that Chrome keeps while memory is free (460 MB in a dump taken in town). A phone gets a smaller share.
- **The start in Abeerdoom is no lighter.** This pass stops the growth; it does not make the first minute smaller.

Smoothness on the same walks: the median frame is 16 to 18 ms in both builds. The slowest 1 % of the last leg is 66 / 76 ms and 62 / 64 ms; frames over 300 ms there, 1 / 2 and 0 / 0. No difference that stands out from the noise, but this was not repeated with the processor slowed.

## Same look

- 6,782 creature cells of all 41 wide sheets and strips, up to three coats, drawn at their own size by the old and the new build: identical.
- Drawn larger (1.3 times; orc, rat, skeleton, wisp), an uncoloured creature differs in the rounding of some pixels, nearly always by 1 or 2 of 255 (the largest, 43, on a pixel that is 99 % see-through). Coloured ones are identical.
- `tests/web-pack`: the online page draws the same six towns as the single file.

## Checks

New: `tests/perf/memory.py`, last in `ci.yml`. `bestiary-smoke` now compares what the game draws with the whole sheet; before, it compared the sheet with itself. `hero3d-smoke` asks for another facing each try, because a picture the game had already kept made it wait for nothing.

## Not done

- A real phone, and Safari.
- The 53 MB page: offline its text is held about twice (110 MB). The online page does not carry it.
- The environment atlases (89 MB decoded) are all loaded; the browser may drop their pixels.
- The world map's picture (16 MB) and the six oldest creature sheets (25 MB of canvases) are kept as they were.
