# Inn kit v1 (environment art)

Hanging lights for the inns. Source: the `inn-v1` block in `tools/envkit/kit_blender.py` (helpers prefixed `ic_`, palette `ICPAL`),
packed by `tools/envkit/kit_pack.py --kit inn-v1`. Rendered on the owner's PC (Blender, 64 samples) with the mining-v1 camera and scale
contract (`tools/envkit/README.md`). No Ludo credits. No recolour masks.

**Status (2026-12-04):** the builders are in the repo, but the kit has not been rendered yet (the owner's PC was offline). The follow-up PR
renders it with the commands below, commits the outputs in the table and adds `src/envkit-art-inn.js` to `build.sh` after the tithe embed.
Until then the game draws every hanging light with the older painted chandelier (`td_inn_chandelier`).

| Output | What |
|---|---|
| `assets/art/envkit/inn-v1/atlas_inn.png` | the atlas |
| `assets/art/envkit/inn-v1/manifest.json`, `contact_sheet.png` | sprites, kinds, review sheet |
| `src/envkit-art-inn.js` | generated embed (never edit by hand), to be listed in `build.sh` after the tithe embed |

## Pieces

All three hang from the ceiling beams (2.35 m, the kit's wall height). The sprite's anchor is the floor point under the light, so the game
places it like any prop; kind `hang`: outlined, no ground shadow, no collider.

- `ic_wheel`: an old oak cartwheel hung flat on four chains, eight lit candles in iron cups round the rim.
- `ic_crown`: a two-tier wrought-iron crown on a central rod with scrolled arms, ten candles and a brass finial.
- `ic_lantern`: an iron lantern with warm horn panes round one candle, on a chain.

## Use in the game

`annInnFurnish` (`src/mynoc.js`) hangs one style per inn (chosen from the inn's position) over the tables (one to three, by the room's
width), a lantern over the bar and one in an L wing's guest chamber, through the `hanging` landmark drawer, and adds a light (`LIGHTS`) under
each. `storeyFurnish` (`src/storeys.js`) hangs a lantern in each guest room upstairs and over each house's upper floor. Without the kit the
drawer falls back to the older painted chandelier (`td_inn_chandelier`).

## Commands

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit inn-v1 --out <repo>/work/envkit/inn-v1/raw --samples 64
python tools/envkit/kit_pack.py --kit inn-v1 --raw <repo>/work/envkit/inn-v1/raw
```
