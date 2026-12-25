# Computers with built-in graphics, 2026-12-24

Why: the owner's laptop has an RTX 4090, and the game stuttered: the browser drew it on the Intel chip in the processor. "Can it automatically pick up proper gfx?"

## Can a page choose the graphics card?

Not on Windows. Chrome uses one graphics card for everything it does, on laptops generally the built-in one, and the `powerPreference` a page may state
[has no effect there](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips). A 2D canvas, which draws nearly all of the game, has no such setting at all. Edge is built on Chrome; we have not found its own word on this.
The one WebGL canvas (the moving water) states `high-performance` anyway: it can help on a Mac with two chips.
The player can choose: Windows Settings, System, Display, Graphics, the browser, High performance, then restart the browser. The game says so once, when it has had to draw less, and always under Options > Detail.

## What costs the most

A laptop screen of 2560x1600 at 150 %: the picture is drawn at all 4.1 million pixels, twice a full-HD screen, and about 25 million pixels are filled for a frame (ground, tint, air, water, sprites, the copy to the screen).
The game's own thinking is about 6 ms of a frame, walking through Abeerdoom online. v0.332 and v0.333 are about equal while walking; v0.333's gain is in the pauses on entering.

## What a computer now does by itself (`src/detail.js`, `detlSkip`, `detlJudge`)

Every two seconds the drawn frames are judged. One bad stretch does nothing; two in a row take one step.

1. A screen faster than 60 a second, frames uneven: every second (third, fourth) refresh is drawn, never under about 60 a second.
2. More than one frame in ten later than 25 ms: calmer water (half size); then no mist; then no long shadows and tint.
3. Still more than a third late, and the picture above 2.3 million pixels: drawn up to that size and scaled up, as phones do. The view comes closer. This is the only step that shows less of the world.

Full never does any of it, Low does all of it at once. Phones keep their own steps. The building the player stands in is now looked up once a frame, not once for every wall in view.

## Measured

A test machine with no graphics card, 2560x1600 at 150 %, Options > Detail on Auto, before the steps and about 30 seconds later:

| Place | Before | After |
|---|---|---|
| Abeerdoom, the square | 21 frames a second | 56 |
| Mynoc, the square | 16 | 40 |

### On the owner's laptop, 2026-12-25

Core i9-14900HX, Intel UHD Graphics beside an RTX 4090 Laptop, 2560x1600 at 150 %, 240 Hz, on mains; v0.333, Edge 159, `tools/perf/gpu_bench.js` (invisible browser, no frame limit). Another game was running beside it in all rows but the first:

| Frames a second | Abeerdoom | Mynoc shore |
|---|---|---|
| Intel, nothing beside it (first step of one run) | 226 | not measured |
| Intel, full screen, two runs | 90 and 101 | 60 and 58 |
| NVIDIA, full screen, one run | 101 | 58 |
| Intel, 1920x1080 at 100 % | 193 | 95 |

What it says:
- The Intel chip keeps about 60 even with another game running. It cannot fill a 240 Hz screen, so frames come unevenly. Step 1 (every second to fourth refresh) is made for that; we have not watched it on the real screen.
- In Mynoc both cards came out the same, so there the limit looks like the processor, not the graphics chip. The other game was using the NVIDIA card, so this is not a clean comparison.
- Calmer water, mist and shadows save little here (all of them together 5 to 10 frames a second in Mynoc). The closer picture is the one step that clearly helps: Mynoc 64 and 67 to 91 and 92.

`node tools/perf/gpu_bench.js <browser.exe> <game.html> 2560x1600@1.5` measures every step on a computer's own chip, in an invisible browser of its own.
