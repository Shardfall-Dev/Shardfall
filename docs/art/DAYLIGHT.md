# The light of the world, as drawn

`src/daylight.js` (`DAYL`). Options → Light: **Full** (default) or **Simple** (the older flat overlay, `drawLight` in `src/living.js`).

**Only the picture.** How dark it is comes from `SIM.lightAt` through `lightNow()` and `nightLook()`, as before. Creatures' senses, hiding, Night Sight and the server do not know this file exists. Nights (Classic / Dark / Darkest) still sets how deep the night is.

## What it draws

| Part | How | Tune |
| --- | --- | --- |
| Hour's colour | The scene is multiplied by a light map at a quarter of the back buffer's size. Multiplying keeps contrast that the flat overlay washed out | `HUES` |
| Dawn and dusk | A warm wash, strongest on the sun's side (upper left) | `low` in `draw` |
| Lamps, fires, spells | A warm pool on the ground (an ellipse), a small bloom at the flame, a soft flicker | `TINT`, `flick` |
| Lamps indoors | Not drawn through a closed roof; you see them when you step in | `lampFacts` |
| Windows | The glass is found from each wall sprite's own pixels and filled with lamplight. Each house has its own bedtime; inns, guards and the castle stay lit | `paneOf`, `windowLit` |
| Shadows | Buildings and everybody on foot; long at dawn and dusk, short at noon, faint by moonlight, weaker under cloud. They fall to the lower right like the ones painted into the trees | `frame`, `ground`, `shadow` |
| Morning mist | One repeating soft tile, 04:12 to 09:12, thicker by water, in woods and on marsh; a trace at night in the dampest places. Off in rain, fog and snow, which have their own air | `mistLevel`, `MOOD` (fourth number) |
| Mood of a place | A slight tint: towns warm, woods green, marsh teal, ridges cool, cemeteries pale, the south golden, each dungeon its own | `MOOD`, `ZMOOD` |

Hooks: `drawLight` (living.js); `drawEnt0`, `drawPiece` and `render` (game.js); the option row in `src/weather.js`. Weather and spell effects stay in their own files; a spell's light arrives through `VFX.lights()`.

Reduced effects, or the system's reduced motion, stops the flicker and the drift.

## A slow device

When frames stay under about 40 a second for three seconds, the game drops the mist, then the long shadows and the day tint (`pace`). What is left costs about what Simple costs. They come back when the page is opened again. Automated browsers never drop anything.

## Measured, 2026-12-23

Cloud machine, no graphics card, processor slowed 4 times; milliseconds for one whole drawn frame, median, Simple → Full. **Not measured on a real phone.**

| | Phone (844 × 390, ratio 3), city | Phone, open country | Steam Deck (1280 × 800), city | Deck, open country |
| --- | --- | --- | --- | --- |
| Noon | 26.4 → 30.0 | 13.2 → 14.7 | 29.0 → 34.0 | 19.0 → 20.8 |
| Dawn, 06:24, with mist | 38.5 → 43.9 | 22.3 → 27.1 | 52.8 → 61.2 | 38.1 → 47.3 |
| Dusk, 18:18 | 38.3 → 41.3 | 22.6 → 26.7 | 87.0 → 95.9 | 37.9 → 45.2 |
| Midnight | 38.8 → 38.1 | 25.6 → 28.0 | 64.8 → 64.7 | 43.1 → 40.6 |

With the extras shed (see above) Full was −1 to +3 ms from Simple on the phone, and −4 to +5 ms on the Deck size.

Visibility, `tests/world-smoke/daylight.py`: how far creatures and ground detail stand out (CIE L*). At night and in the dungeons creatures stood out more than before in every Nights setting, about 39 % more on average. The one place it is lower is bright dawn and late afternoon under Classic (8 to 9 % less, at hours when they stand out far more than at night anyway).
