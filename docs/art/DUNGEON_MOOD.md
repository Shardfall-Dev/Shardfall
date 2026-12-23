# Dungeon mood: each dungeon's own dark, flame and air

Code `src/dungeonmood.js` (`DMOOD`), called from `src/daylight.js` (the light map) and once from `render` in `src/game.js` (the drips).
Test `tests/world-smoke/dungeonmood.py`. `?mood=old` shows the dungeons as they were.

## What it is

Until this pass all six dungeons shared one blue-black dark and one warm lamp colour. The stone (`DUNGEON_TEXTURES_V1.md`) and the
furnishings (`DUNGEON_FURNISHING_V1.md`) already told them apart in a lit hall; out in the dark they were the same place. Now:

| Dungeon | The dark | Its flame | The boss hall and the way down | The air |
|---|---|---|---|---|
| Sunken Bell (tier 1) | sea green | pale green lanterns; the chapel windows and fonts throw a cold blue | sea-green light over the mosaic | sea mist, rings of falling drops on the floor |
| Liar's Keep (tier 2) | violet | peach candles that all gutter at once now and then; the harpsichords glow violet | violet over the mask | thin violet haze, dust turning in the candlelight |
| Hollowdeep (tier 3) | earth black, closing in the furthest of any at its tier | the mine's own lanterns, unchanged | moss green over the crack | none: nothing is added to its drawing |
| Gilt Maw (tier 4) | old gold | gold braziers | gold over the serpent | gold haze; the coin heaps, trails and plates catch a light now and then |
| Sorrowstone (tier 5) | cold blue | blue ghost lamps; the wax walls stay warm, the one warm thing down there | pale blue over the eye | grave mist, pale lights rising slowly |
| Wyrmhold (tier 6) | red-black, the darkest edges | deep red fire that wavers hard; skulls and reliquaries glow red | the Red Altar beats: two strokes and a rest, on the last two levels | red haze, embers rising; the channels glow where they run |

In every dungeon the colour deepens and the dark closes in further from the edges of the view with each level down, the boss's hall has
a wide pool of the dungeon's own light over the picture in its floor, and each flight of stairs going down breathes that light, so the
way down can be found from across a hall.

## Rules it keeps

- **Only the picture.** `lightNow()`, `SIM.lightAt`, creatures' senses, hiding, Night Sight and the server are untouched: a dungeon is
  exactly as dark for the rules as it was. Nothing has a tile, a collider or a save; `LIGHTS` gains nothing (a furnishing's light only
  carries its piece's name, `df`, so it can be coloured).
- **Only under Options → Light: Full.** Light: Simple draws the dungeons as before.
- **Reduced effects** (and the system's reduced motion): the colours stay; nothing wavers, beats, drifts or rises.
- **Reduced gore:** Wyrmhold's channels do not glow (they are dark water there). Red light is not gore and stays.
- **The black rock between halls stays black.** The mist is light added to the light map, not a veil over the screen, so it brightens
  the floor it drifts over and cannot show on black. The test checks it.
- **Readable fights.** The ground round the player is never much darker than before (the test holds it over 70 % of the old
  lightness); the dark is lost at the edges of the view, not under your feet.

## What it costs

The dark, the lamps and the mist are drawn in the light map `src/daylight.js` already makes (a quarter of the view in size): a
gradient in place of a flat fill, the same lamp pools in other colours, and a few small copies of one soft tile. No new pass over the
screen. The rest is small: at most 56 sprites of a few pixels (embers), 16 thin rings (drips), 26 dots (dust).

Measured in one page, old and new in turns on the same world (`__DMOOD.set(false / true)`), at phone size (844 × 390, three pixels a
point) with the processor slowed four times, in a cloud machine without a graphics card, twelve places: the median frame was
2.3 ms longer on average (about 4 %), from −5 to +7 ms from place to place, which is this machine's noise. Hollowdeep's two places
measured +0.4 and −5.4 ms: nothing is added there but the gradient and one pool. **Not measured on a real phone.**

A slow device sheds the embers, drips, dust, glints and pale lights together with the morning mist (`DAYL.G.off`, `src/detail.js`);
the colours and the mist in the light map cost nothing worth shedding.

## Tuning

Everything is one table, `K` in `src/dungeonmood.js`: `dark` (what is left of white light in the dark, first level and last), `edge`
(how much is lost at the edge of the view, first and last), `lamp` (colour and waver), `heart` (colour, radius, strength), `fog`
(colour, strength, drift), `lit` (furnishings with a colour of their own), and the air (`drips`, `motes`, `sparks`, `glints`,
`gutter`, `beat`). A new dungeon gets a row. Keep Hollowdeep's row without air unless its drawing gets cheaper first.

## Not done

- One great piece stands on the far wall of each boss's hall, lit in the dungeon's colour (`land` in `DUNF_KIT`, `src/dungeonfurnish.js`;
  models in `tools/envkit/dungeon_props_blender.py`, rendered in Blender, 0 Ludo): the Maw's golden serpent head (Gilt Maw), the Weeper
  (Sorrowstone), the Tithe's furnace idol (Wyrmhold), the Great Glass (Liar's Keep) and the great bell (Sunken Bell). Pictures only, no
  collider. Hollowdeep has none.
- Stopped half way (owner, 2026-12-23): five smaller pieces for the stairs down of every level (`bell_carillon`, `keep_masks`,
  `gilt_gilded`, `sorrow_ossuary`, `wyrm_oathstone`) are modelled in the Blender script but not rendered into the atlas, not placed and
  not looked at in game. No new stone or floors.
- Not looked at on a real phone or with a live server.
