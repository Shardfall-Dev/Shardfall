# Phone drawing pass, 2026-12-23

Why: phones emulated with the processor slowed 4 times drew 7 to 15 frames a second in a town or a dungeon (PR #865), and the new art, water and light add work. Measured on the second art train (d4598712). The earlier pass is `CLIENT_PERF_PASS.md`.

## The same picture for less work

| What | Before | Now | Where |
|---|---|---|---|
| Dungeon floors, and what lies on them | every tile drawn every frame (about 420 copies) | kept in the ground cache, as outdoors since #454; one copy | `gcPaint`, `groundCached` in `src/game.js` |
| Moving water | made and copied over the whole view wherever a shore was within 56 tiles | only the part of the view that has water; nothing where there is none | `wtrWet`, `waterDraw` in `src/water.js` |
| Overhead names | letters stroked and filled every frame | drawn once per name, colour and fade, then copied | `npPic` in `src/game.js` |
| Your own character | stacked from its pieces and outlined every frame | the last 64 stacked pictures are kept | `h3Stack` in `src/game.js` |
| Night and dungeon light | light map scaled up softly over the whole view | softly to half size, then doubled plainly | `draw` in `src/daylight.js` |
| Screen canvases | see-through, blended; back buffer cleared first | opaque, plain copies; not cleared under the ground cache | `src/game.js` |

Old and new builds were compared picture by picture, at phone and Deck size: town and quay by day and night, a beach, the coast, woods and all six dungeons. No pixel anywhere differs by more than 4 of 255.

A dungeon level whose floor still needs the old animated fallback water (its kit art missing) is drawn tile by tile as before (`GCACHE.moves`).

## Lower detail on a slow phone (`src/detail.js`)

Options → **Detail**: Auto (default), Full, Low. `?detail=auto|full|low` forces it. When frames stay under about 40 a second for three seconds, Auto takes one step, and so on:

1. the screen canvas goes from 3 to 2 pixels a point: names a touch softer, 1.3 instead of 3 million pixels to fill;
2. the morning mist goes; 3. the long shadows and the day's tint go (these two were there already);
4. the screen canvas is as large as the back buffer.

The back buffer, and so how much of the world you see, never changes. A screen with one pixel a point (most computers, the Steam Deck) has no steps 1 and 4. Steps last until the page is opened again. Automated browsers never step by themselves. The simulation radii (`src/tiers.js`) are read from the back buffer, so they do not depend on the detail either.

## Before and after

An 844x390 phone at 3 pixels a point, processor slowed 4 times, no graphics chip. Old build, new build and new build with Detail on Low were open together and measured in turns, because this machine's speed swings. Draw is the median time to draw one frame.

| Scene | Draw, old | Draw, new | Draw, Low | Frames a second, old / new / Low |
|---|---|---|---|---|
| Abeerdoom, midday | 41 ms | 29 ms | 19 ms | 9.7 / 11.9 / 20.5 |
| Abeerdoom, night | 60 ms | 47 ms | 42 ms | 7.4 / 9.9 / 11.9 |
| Dungeon (Liar's Keep) | 82 ms | 64 ms | 48 ms | 5.8 / 9.9 / 11.5 |
| Wilds in rain, run 1 | 60 ms | 39 ms | 25 ms | 8.1 / 5.7 / 13.8 |
| Wilds in rain, run 2 | 62 ms | 37 ms | 31 ms | 5.7 / 7.1 / 14.9 |
| Wilds in rain, run 3 | 74 ms | 47 ms | 29 ms | 9.3 / 12.4 / 21.7 |

The draw time falls in every run. The frame rate is noisier: in the rain, runs 1 and 2 had pauses of up to half a second or more in old and new alike, and in run 1 the new build came out slower for it. The cause of those pauses was not found. Frame rates here are only good for comparing builds.

## Checks

`tests/ui-smoke/run.py` now moves its leftover mouse off the backpack before the phone taps: it opened a hover tooltip 300 ms later, in the old build too, but only the faster build got there before the check.

`tests/perf/fps-smoke.py`: every dungeon floor from the cache equals drawing it tile by tile, standing and after walking; water costs nothing inland and is still drawn on the shore; Detail changes only the screen canvas.

## Not done

- **No real phone.** This machine has no graphics chip and does that work on the processor, so it overstates pixel work and cannot say what a phone will show.
- Laying out the action bar 8 times a second (about 6 % of the time in town) is fixed in #865, not here.
- `shadow()` and `ground()` in `src/daylight.js` belong to the art train's own speed fix.

## 2026-12-24: tonight's update (#891, 72a078be4) against the build before it (a6917301)

Same method: 844x390 at 3 pixels a point, processor slowed 4 times, no graphics chip, all builds open together and measured in turns. "Fixed" is the same work on `claude/train-tonight-v331b` with the change below. The travel graph was built before the clock started: the new build spreads it over its first minute offline (about 2 ms a frame, more on a slow phone), the old one stopped the game for a second or two to build it.

| Scene, last round | Draw: before / tonight / fixed | Frames a second: before / tonight / fixed |
|---|---|---|
| Abeerdoom, midday | 28 / 24 / 23 ms | 17.9 / 17.8 / 19.3 |
| Abeerdoom, night | 44 / 36 / 36 ms | 8.8 / 12.2 / 11.3 |
| Wilds, midday | 34 / 31 / 29 ms | 12.3 / 13.7 / 13.5 |
| Wilds, night | 48 / 42 / 40 ms | 11.3 / 12.6 / 10.1 |
| Dungeon (Liar's Keep) | 50 / 51 / 45 ms | 11.0 / 11.9 / 10.7 |
| Fight at night: 8 foes, bodies, blood, spells | 68 / 56 / 57 ms | 6.1 / 8.4 / 8.5 |
| 16 creatures of 16 sizes, round 1 | 44 / 46 / 45 ms | 9.2 / 5.1 / 9.1 |
| 16 creatures of 16 sizes, round 2 | 52 / 52 / 49 ms | 8.3 / 5.5 / 9.4 |

- Three earlier rounds of town and wilds (day, night, rain) agree on drawing: tonight's build took less time in 14 of 15 and 1 ms more in the other.
- The one clear slowdown is a mixed crowd of creatures drawn at another size than their art. In a profile of real frames `drawBestiary` took 10 ms before, 39 to 42 ms tonight, 8 ms fixed. The 16 MB cache held 110 whole cells and was made again all the time; it now holds more than 230 cells in 10 to 11 MB.
- Old and fixed pictures of 1,089 cells of 40 kinds: the largest difference is 12 of 255, on nine values.
- Memory of the whole browser, two rounds, MB (town / night / wilds / dungeon / crowd): before 1026, 1068, 1099, 1332, 2026 and 1022, 1055, 1159, 1370, 2118; tonight 1119, 1165, 1457, 1533, 2360 and 1272, 1145, 1364, 1438, 2286. Added up, tonight's build uses 17 % and 12 % more; the fix changes nothing beyond noise.
- The breathing of the eight oldest creature kinds drew each body in several bands: about 3 ms a frame for 24 of them at 4 times slowdown, against 0.2 ms before, and `bestiary-smoke` "sheets draw no slower than 2x the procedural art" failed for that reason. Each moved body is now put together once and kept (`cmKept` in `src/creature-motion.js`, at most 6 MB on a phone): 0.3 ms, and the check passes with its limit unchanged. The motion comes in fine steps for this: over 60 moments of each kind, no body's height is off by more than one pixel.
- A crowd of 24 of only those kinds, frames a second before / tonight / fixed, two rounds: 9.4 / 8.2 / 10.8 and 11.5 / 10.7 / 9.5. No difference that stands out from the noise.
- About 40 MB of the extra memory is art, if all of it is decoded: 13 animal sheets are one frame wider (about 20 MB together) and there are new dungeon, home, royal and street sheets. The rest was not traced.
- Offline game only, and no real phone.
