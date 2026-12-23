# Royal kit (royal-v1): Lord Scottish's castle and throne room

The castle of Abeerdoom drawn as a royal seat, in the crown's arms: a gold stag under a gold crown on royal blue. The layout is `src/royalcastle.js` (`royalDress`, after `homeFurnish`), the pictures are the kit `royal-v1`.

- **Pictures only.** No collider, door, person, save or server message changes. `?castle=old` draws the castle as it was.
- **What it holds:** round towers with blue cone roofs, a gatehouse with raised portcullis and banners, turrets and a porch on the Great Hall, a paved way and royal seal in the court, standards, braziers, urns and stags; in the throne room a marble floor, a dais, a blue carpet, the throne under its cloth of estate, stained glass and banners.
- **Towers** stand centred on the wall's centre line and are wider than the wall. Wall tiles inside a tower are not drawn (`ROYAL.under`, read by `abWallTile`), so no wall cuts through one. A tower sorts by its middle (`d = x + y`), fades while the player is behind it, and is added to the draw list when its foot is just below the screen (`royalTall`).
- **Floors** (marble, paving, seal) are baked into 4 x 4 tile canvas chunks.
- **Lights:** the braziers light at night. Candle stands that would be drawn behind a pillar or under a brazier are removed.
- **Test:** `tests/world-smoke/castle.py` compares the two worlds.

## Pictures

```
python tools/envkit/royal_blender.py --out work/envkit/royal-v1/raw
python3 tools/envkit/kit_pack.py --kit royal-v1 --raw work/envkit/royal-v1/raw
```

The first needs a Python with `bpy` (or `blender -b -P tools/envkit/royal_blender.py -- ...`). `kit_pack.py` keeps `rk_` pieces in their true colours.

## Source and licence

Modelled by script for this game (`tools/envkit/royal_blender.py`). No outside models, no painted portraits, no Ludo credits.
