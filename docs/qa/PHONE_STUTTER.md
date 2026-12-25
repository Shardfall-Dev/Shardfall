# Stutter while walking, after some minutes on a phone (2026-12-24)

Reported by the owner on an iPhone 17 Pro Max: smooth at first, then a stutter every few steps. **No real iPhone took part in this work.**
Measured in WebKit (Safari's engine) and Chrome at phone size, offline and against a local realm.

## Two things that kept coming back

**1. The ground was repainted in one go every few steps.** The ground cache kept a margin of 160 px round the view. Each time you had walked out
of it, about every four tiles, the whole picture was moved and every uncovered strip was painted, all in one frame. Settled snow from the weather
had a layer of its own that was painted whole, in one frame, just as often. A cool phone hides most of that; a warm, slowed one does not, and snow
only comes later.

Now both use one kind of layer (`newLayer`, `layReady`, `layCopy` in `src/game.js`): 128 px blocks on a canvas that wraps round. Nothing is moved.
One block is painted a frame, before it is seen, those you walk towards first; more only when they would come too late. One canvas instead of two.
Blended edge tiles (`WG.cache`) go one at a time, the longest unused first; all thousand went at once before.

**2. Your own clothes were unpacked again without end.** A phone keeps 40 MB of figure sheets open (`FIG.max`). Your own clips alone take about
49 MB, so the budget was always full: sheets unused for 20 seconds were closed. And whenever another person was dressed, the game took your look
for a new one and asked for all your sheets again. People standing near were caught in the same circle, because a finished figure is drawn from its
own strip and its sheets looked unused. It starts once the budget is full, after a minute or so, and never stops: fetching, decoding and copying pictures as you walk.

Now your sheets for what you are doing (at peace: standing, walking, running; at war: the war clips) stay open outside the budget (`h3Keep`), your
look is remembered apart from other people's, and sheets of people near the screen count as used. When you begin something whose sheets were
closed, you go on with the last movement for up to 0.3 s while they are unpacked in the background.

## Before and after

Offline, 900x400 at 3 pixels a point, snowing, both builds open and walked in turns (change 1 only). Milliseconds.

| | Slowest 5 % of frames | Slowest 1 % | Slowest drawing | Most time on ground in one frame | On snow |
|---|---|---|---|---|---|
| Chrome, town, before / after | 42 / 31 | 57 / 43 | 72 / 47 | 25 / 5 | 24 / 7 |
| Chrome, wilds, before / after | 30 / 28 | 41 / 33 | 40 / 19 | 22 / 5 | 26 / 3 |
| WebKit, town, before / after | 185 / 189 | 248 / 251 | 120 / 114 | 62 / 35 | 20 / 3 |
| WebKit, wilds, before / after | 251 / 196 | 442 / 329 | 384 / 334 | 36 / 25 | 28 / 2 |

WebKit without a graphics chip is slow enough here to hide most of the difference in whole frames. Painting block by block costs more in total
(200 against 167 ms over 14 s in town, 268 against 161 in the wilds, Chrome), spread over ten times as many frames.

Figure sheets closed after about a minute and a half of walking round Abeerdoom on a local realm: 218 before, 50 after, and none more in the last half
minute. The frame times of Chrome did not change with the second fix: it decodes elsewhere. What it saves on an iPhone is not measured.

Three and a half minutes of walking online (with change 1): no growth in memory, page elements or frame time, no correction from the server, no steps skipped. The live test realm
kept 20 ticks a second, so the server was not the cause.

## Checks

`tests/perf/fps-smoke.py`: how many blocks one frame paints while walking (counted, not timed); ground and snow painted in pieces equal the whole.
`tests/perf/memory.py`: with the budget full, your own sheets stay open and none goes round in circles. Both fail or cannot run on the old build.

## Not known

Whether this is all of what the owner saw. Heat, battery saver and Safari's own picture memory cannot be seen from here.
