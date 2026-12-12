# Tithe kit v1 (environment art)

Blender-made props for Wyrmhold, the tier-6 dungeon of the Crimson Tithe. Source: the `tithe-v1` block in `tools/envkit/kit_blender.py`
(helpers prefixed `wh_`, palette `WPAL`), packed by `tools/envkit/kit_pack.py --kit tithe-v1`. Rendered on the owner's PC (Blender, 64
samples, about 30 s) with the mining-v1 camera and scale contract (`tools/envkit/README.md`). No Ludo credits. No recolour masks.

| Output | What |
|---|---|
| `assets/art/envkit/tithe-v1/atlas_tithe.png` | the atlas |
| `assets/art/envkit/tithe-v1/manifest.json`, `contact_sheet.png` | sprites, colliders, review sheet |
| `src/envkit-art-tithe.js` | generated embed (never edit by hand), listed in `build.sh` after the crypt embed |

## Pieces

Gore pieces, each with a reduced-gore twin named `<piece>_rg` (heads become straw-and-cloth effigies, blood becomes dark water, carcasses
become sacks): `wh_heads_chain` (heads strung on a chain between posts), `wh_head_spikes` (heads on spikes), `wh_pool` and `wh_pool_big`
(blood pools, flat), `wh_channel` (a blood channel, flat), `wh_butcher` (a butcher's block with a carcass), `wh_hooks` (meat hooks with
carcasses), `wh_gibbet` (a hanging cage with remains) and `wh_altar` (the Red Altar).

Other pieces: `wh_cage_captive` and `wh_cage_open` (a captive's cage, shut with someone inside or standing open, `whCageArt`),
`wh_tithe_bowl` (an offering bowl, `whBowlArt`), `wh_chandelier`, `wh_bell` (the Tithe's bell), `wh_banner`, `wh_brazier`, `wh_pillar`,
`wh_pillar_broken`, `wh_candles`, `wh_grate` (a drain grate, flat) and `wh_rack` (a weapon rack).

Colliders are in `WH_COL` in `kit_pack.py`; each `_rg` twin uses its piece's collider.

### Art pass 2 (extra dressing)

Not gory, so no reduced-gore twins: `wh_sigil` (flat glowing summoning circle), `wh_obelisk` (black stone with banded red runes), `wh_brand_forge` (coals, branding irons, bellows, quench trough), `wh_idol` (basalt daemon idol), `wh_cauldron` (iron cauldron over embers).
Built in the `PASS2` table of `kit_blender.py`; colliders in `kit_pack.py`; placed by `WH_EXTRA` and `WH_ALTAR`.

## Use in the game

`whProp` (`src/wyrmhold.js`) places the pieces and records every gory one; `whGoreApply` swaps them all for their twins and back when
Options → Reduced gore changes (`SETTINGS.gore`, saved with the other options). Cages, bowls and blood pools fall back to a plain procedural
shape if the kit is missing. `dunDress` adds more pieces to every hall on its own seeded stream (`8181` plus the level), after the creatures
and chests, so no layout, spawner or chest moves.

## Commands

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit tithe-v1 --out <repo>/work/envkit/tithe-v1/raw --samples 64
python tools/envkit/kit_pack.py --kit tithe-v1 --raw <repo>/work/envkit/tithe-v1/raw
```
