# Client performance pass (Steam Deck and phones), 2026-12-12

Why: the Steam Deck work (PR #450) measured about 56 fps in Abeerdoom at 1280 x 800, falling to 10-12 fps with the CPU slowed 3x. This pass looked for the biggest per-frame costs and removed them without changing the picture.

## What changed

1. **Ground cache** (`GCACHE`, `groundCached` and `gcPaint` in `src/game.js`). The ground tiles, their overlays (shorelines, verges, floors, boardwalks) and the Hearthwake ground snow were drawn tile by tile every frame: about 1,200 image draws and 2.5 Mpx of overdraw in Abeerdoom at 1280 x 800. They are now drawn once into a layer 160 px larger than the view on every side and copied with one draw per frame. When the view nears the layer's edge, the layer scrolls: the part still in view is copied and only the uncovered strips are drawn, clipped, so walking never redraws the whole ground at once. The layer is redrawn whole only when the map (`tSet` bumps `MAPV`), the buildings, the snow setting, the world-kit switch or the view size change. Overworld only: dungeons still draw their ground every frame (their fallback water animates). `?gcache=off` draws the ground every frame as before. The picture is identical to the last pixel; `tests/perf/fps-smoke.py` checks this standing still, after walking, and after a tile change.
2. **Off-screen actors are skipped before the storey lookup** in `render()` (outside upper floors), and corpses off screen are no longer drawn.
3. **Night light map at half resolution** (`LIGHT_Q` in `src/game.js`, used by `drawLight` in `src/living.js`). The darkness and its soft round holes are radial gradients, so they are drawn at a quarter of the pixels and scaled up smoothly. The look is the same (mean difference 0.27 of 255 on a night scene); `?lightq=1` restores full resolution.
4. **Untinted overlays drawn from cached strips** (`matOver` in `src/mattint.js`). Belts, weapons, helmets, shields and necklaces in a default material were drawn straight from their sheet images; with about 200 sheets loaded in Abeerdoom the browser kept decoding those sheets again. They now use a plain copy of the direction row from the same bounded cache as the tinted strips (`MT.strips`, 12 Mpx).
5. **Tutorial drills** (`tutTick`) scan the actors once per step instead of once per drill.

No gameplay, art, save format or server change.

## Before and after

Chrome (headless, software drawing) on the cloud build machine, CPU slowed through DevTools as a stand-in for weaker hardware. "Deck" is 1280 x 800 at pixel ratio 1, "phone" 844 x 390 at pixel ratio 3 (back buffer 1140 x 527). Abeerdoom is the town square at 14:00; the wilds are the woods at (962, 587), the densest creature cell on the map. Six seconds of the running game per row; fps is frames counted, p95 the 95th-percentile frame time, draw the mean time of one `render()`.

| Screen | Place | CPU | fps before | fps after | p95 frame before | p95 after | draw before | draw after |
|---|---|---|---|---|---|---|---|---|
| Deck | Abeerdoom | 1x | 55.6 | 59.9 | 26.7 ms | 22.9 ms | 14.6 ms | 6.3 ms |
| Deck | Abeerdoom | 3x | 12.8 | 29.8 | 111.9 ms | 43.2 ms | 51.9 ms | 26.1 ms |
| Deck | Abeerdoom | 6x | 6.4 | 11.4 | 208.4 ms | 110.1 ms | 171.5 ms | 58.2 ms |
| Deck | woods | 1x | 57.9 | 59.8 | 22.1 ms | 20.9 ms | 12.5 ms | 6.5 ms |
| Deck | woods | 3x | 18.0 | 24.6 | 89.3 ms | 59.4 ms | 46.5 ms | 37.6 ms |
| Deck | woods | 6x | 4.2 | 5.9 | 487.6 ms | 266.3 ms | 104.4 ms | 69.9 ms |
| phone | Abeerdoom | 1x | 54.5 | 58.9 | 28.8 ms | 25.4 ms | 11.1 ms | 7.7 ms |
| phone | Abeerdoom | 3x | 16.1 | 23.7 | 85.4 ms | 56.7 ms | 39.7 ms | 26.0 ms |
| phone | Abeerdoom | 6x | 6.9 | 9.2 | 170.7 ms | 166.4 ms | 91.5 ms | 56.7 ms |
| phone | woods | 1x | 58.1 | 57.6 | 22.6 ms | 24.0 ms | 9.8 ms | 6.1 ms |
| phone | woods | 3x | 12.5 | 23.0 | 138.0 ms | 56.3 ms | 33.9 ms | 26.2 ms |
| phone | woods | 6x | 4.8 | 7.0 | 547.8 ms | 193.8 ms | 89.5 ms | 49.5 ms |

An Abeerdoom frame now takes about 190 image draws at 1280 x 800 (about 1,400 before).

## How to read these numbers

- This machine draws the canvas in software, on the same thread as the game, so the throttled rows also slow down pixel filling. A Steam Deck or a phone fills pixels on its GPU, where the remaining cost is mostly the game's own JavaScript. Expect real devices to land above these throttled rows, but only a real device can say by how much.
- Runs vary by roughly ±15 % at 3x and 6x; the 1x rows are capped by the 60 Hz display.
- The simulation step (`simStep`, 20 per second) costs about 2.6-3.2 ms at 1x in these scenes, so at 6x it alone takes a third of every second. That is the next target if weak devices still struggle: most of it is the per-actor loop over ~3,400 actors, nearly all in tier C (far away, not simulated).

## Reproducing

- `tests/perf/fps-smoke.py` (in CI): correctness of the ground cache and the light map, a draw-call budget, and the frame rate at 1x and 4x printed for the record.
- `tests/perf/phone.py`: the older phone profile (Quay, Vespar, Mynoc; tiers on and off).
- The table above came from a Playwright script that sets `Emulation.setCPUThrottlingRate`, places the character with `__SF.P` and counts `requestAnimationFrame` callbacks for six seconds; the CPU profiles came from the DevTools `Profiler` domain over the same runs.
