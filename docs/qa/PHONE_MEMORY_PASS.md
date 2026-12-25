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
- **A species that went keeps its standing pose and its body** (0.1 to 2 MB each, `bsStub`), so one that appears without warning is drawn standing, never missing, until its sheet is back.
- **Far-off creatures are decoded in the background**, a facing at a time (`bsPack`). One already on the screen takes the quickest way there is (`bsUrgent`).
- **Figure sheets nobody near wears go** (`h3Far`): over 600 sheets on a touch screen (1,400 elsewhere), those unused for a minute and a half. The whole outfits' standing and walking sheets always stay: a person is drawn from them while the pieces load. Never your own. A person coming near has theirs fetched again (`n3Near`, `src/npc3d.js`).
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
- The table was made before the last changes of this PR (standing poses, background decoding, 600 sheets instead of 360). One more walk with them: canvases 193 at the start and 363 at the end, the page 1885 at the end and 2018 at its highest. The old build ended at 865 to 876 and 2165 to 2260, and peaked at 2240 to 2400.
- Figure sheets held at the end: 963 to 1002 before, 708 now.
- "Page's memory" includes several hundred MB of decoded pictures that Chrome keeps while memory is free (460 MB in a dump taken in town). A phone gets a smaller share.
- **The start in Abeerdoom is no lighter** with this part. Part 2 below is about that.

Smoothness on the same walks: the median frame is 16 to 18 ms in both builds, and frames over 300 ms in the last leg are 0 to 2. No difference that stands out from the noise.

## With the processor slowed four times

Walking from town into the wilds, and jumping straight into the wilds, two dungeons, back to the wilds and back to the town. Counted: creatures and people on the screen drawn without their art.

- Walking: nothing missing, before or after.
- First arrival by a jump: 3 to 4 sightings of a creature whose art was not there yet, in both builds.
- Coming back by a jump after everything had been let go: nothing missing in three runs.
- Longest frame on coming back, before / after: 616 / 232, 327 / 343, 250 / 412 ms. Noise either way. Frames over 250 ms on a loop through the wilds: 22 / 12 and 22 / 9.

## Same look

- (Measured on this PR's first version; the later changes touch when a sheet is cut, not how.) 6,782 creature cells of all 41 wide sheets and strips, up to three coats, drawn at their own size by the old and the new build: identical.
- Drawn larger (1.3 times; orc, rat, skeleton, wisp), an uncoloured creature differs in the rounding of some pixels, nearly always by 1 or 2 of 255 (the largest, 43, on a pixel that is 99 % see-through). Coloured ones are identical.
- `tests/web-pack`: the online page draws the same six towns as the single file.

## Checks

The browser suites for creatures, figures, capes, pets, bodies, drawing speed and the online page pass on this build. New: `tests/perf/memory.py`, last in `ci.yml`. `bestiary-smoke` now compares what the game draws with the whole sheet; before, it compared the sheet with itself. `hero3d-smoke` asks for another facing each try, because a picture the game had already kept made it wait for nothing.

## Not done

- A real phone, and Safari.
- The 53 MB page: offline its text is held about twice (110 MB). The online page does not carry it.
- The environment atlases (89 MB decoded) are all loaded; the browser may drop their pixels.
- The six oldest creature sheets (25 MB of canvases, 16 MB more for their recoloured copies) are kept as they were.

## Part 2: the first minutes in Abeerdoom

**Also not measured on a real iPhone, nor in Safari.** Desktop Chrome at phone size, as above.

What filled the first minute, before (online page, 247 to 269 MB of canvases):

| What | MB of canvases |
|---|---|
| Clothes, armour, hair and skin of the people in view, dyed or tinted, one full-size strip per facing | about 150 |
| The six oldest creature sheets and two recoloured ones | 41 |
| The small map: the whole realm at one pixel a tile | 16 |
| Screen, back buffer and kept ground | 22 |

On top of that, 70 to 120 figure sheets are drawn from in that minute. Each is 6 MB once unpacked, 400 to 670 MB together, and about 90 % empty. Chrome keeps what fits in its own limit (about 530 MB) and throws the rest away, to unpack it again later. Sound held nothing worth cutting.

What changed:

- **Figure sheets are cut to their paint** (`src/figcuts.js`): one small canvas per sheet, 8 facings, each only as large as its paint. The full picture is let go. Every strip made from a sheet keeps only that part too. The boxes are measured beforehand (`HERO3D.box`, `tools/art-pipeline/hero3d_boxes.py`; 127 KB, 58 KB on the line). `--check` fails in CI when art was rendered again and the boxes were not.
- **Unpacked in the background** (`figSoon`): for people near the screen before they are seen, for your own clothes one after another. Somebody whose next sheet is not there yet keeps their last frame for up to 0.3 seconds; after that it is opened on the spot, as before.
- **Closed again** (`figTidy`): past 40 MB on a touch screen (120 MB elsewhere), sheets nothing was drawn from for 20 seconds.
- **The small map** keeps 160 by 160 tiles around you.

After 45 seconds of walking round the centre of Abeerdoom, part 1 / part 2, side by side at the same time. MB.

| | Canvases | Page |
|---|---|---|
| Online page, round 1 | 247 / 148 | 1158 / 993 |
| Online page, round 2 | 269 / 149 | 1191 / 1024 |
| Single file | 245 / 155 | 1346 / 1263 |

Of what is left on the online page, about 420 MB is pictures Chrome keeps unpacked as long as memory is free (530 before).

Same look: 450 figures in random clothes, clips, facings and frames, 110 of Abeerdoom's people with every frame of what they were doing, and 28 of them seated: identical pixels.

Processor slowed four times: people get their clothes at the same pace in the first seconds after entering, and the loading cover of the online page lifts no later (26.6 and 32.2 s before, 23.8 and 29.3 s after). The final builds at the same time, median / slowest 5 % of frames in ms:

| | Part 1 | Part 2 |
|---|---|---|
| Standing, 6 to 11 s after entering | 78 / 178 | 106 / 186 |
| Standing, 11 to 16 s | 84 / 172 | 108 / 233 |
| Standing, 16 to 21 s | 131 / 366 | 79 / 234 |
| First round of the town | 135 / 301 | 160 / 356 |
| Second round | 103 / 246 | 103 / 238 |

One run of the same build can differ from the next as much as these do. The first ten seconds may still be a little slower, while your own clothes are unpacked. People drawn with their last frame for a moment: 51 / 46 times in the first six seconds, 5 / 25 in the first round, 0 / 4 in the second.

Seen on the way, in both builds: with the processor slowed four times the first 10 to 30 seconds in the world have single frames of several seconds. Not looked into.

## Work animations (2026-12-24)

Mining, chopping and fishing added 393 figure sheets. None is fetched before somebody works: your own preloading skips them (`H3_WORKC` in `src/game.js`), another worker's sheets come when their work is seen. They are cut and unpacked in the background like every other sheet, nothing pins them, and past the budgets they go. Until all of a figure's work sheets are unpacked it stands as before. Test: `tests/perf/memory.py`. After 45 s in Abeerdoom, single file, two runs each: canvases 151 and 156 MB on v0.333, 158 and 157 MB with these; the page 1278 and 1370 MB, then 1326 and 1289 MB.
