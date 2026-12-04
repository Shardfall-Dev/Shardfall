# Crypt kit v1 (environment art)

Blender-made props for Sorrowstone, the tier-5 crypt dungeon. Source: the `crypt-v1` block in `tools/envkit/kit_blender.py` (helpers
prefixed `sr_`), packed by `tools/envkit/kit_pack.py --kit crypt-v1`. Rendered on the owner's PC (Blender 5.3, 64 samples, about 21 s) with
the mining-v1 camera and scale contract (`tools/envkit/README.md`). No Ludo credits. No recolour masks.

| Output | What |
|---|---|
| `assets/art/envkit/crypt-v1/atlas_crypt.png` | the atlas |
| `assets/art/envkit/crypt-v1/manifest.json`, `contact_sheet.png` | sprites, colliders, review sheet |
| `src/envkit-art-crypt.js` | generated embed (never edit by hand), listed in `build.sh` before `src/envkit.js` |

## Pieces

`sr_sarcophagus` (carved effigy on the lid) and `sr_sarcophagus_open` (lid gone, bones inside: a robbed tomb, `srTombArt`), `sr_shrine_lit` and
`sr_shrine_out` (a mourning shrine with its candles lit or burnt down, `srShrineArt`), `sr_mourner` (veiled weeping statue), `sr_angel`
(kneeling winged mourner), `sr_ossuary` (a wall of niches stacked with skulls and long bones), `sr_bonepile`, `sr_skull_pyramid`,
`sr_pillar`, `sr_pillar_broken`, `sr_bone_arch`, `sr_throne` (the Weeping Throne), `sr_brazier` (pale-blue grave fire), `sr_coffin`,
`sr_urn`, `sr_candles` and `sr_slab` (a carved floor slab, flat).

Colliders are in `SR_COL` in `kit_pack.py`.

## Use in the game

`srProp` (`src/sorrowstone.js`) places the pieces; tombs and shrines fall back to a plain procedural block if the kit is missing.
`dunDress` adds more pieces to every hall on its own seeded stream (`7171` plus the level), after the creatures and chests, so no layout,
spawner or chest moves.

## Commands

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit crypt-v1 --out <repo>/work/envkit/crypt-v1/raw --samples 64
python tools/envkit/kit_pack.py --kit crypt-v1 --raw <repo>/work/envkit/crypt-v1/raw
```
