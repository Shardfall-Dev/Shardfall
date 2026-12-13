# Keep kit v1 (environment art)

Blender-made props for Liar's Keep and Gilt Maw, plus a few shared pieces that dress the Sunken Bell. Source: the `keep-v1` block in
`tools/envkit/kit_blender.py` (helpers prefixed `kp_`), packed by `tools/envkit/kit_pack.py --kit keep-v1`. Rendered on the owner's PC with
the mining-v1 camera and scale contract (`tools/envkit/README.md`). No Ludo credits. No recolour masks.

| Output | What |
|---|---|
| `assets/art/envkit/keep-v1/atlas_keep.png` | the atlas |
| `assets/art/envkit/keep-v1/manifest.json`, `contact_sheet.png` | sprites, colliders, review sheet |
| `src/envkit-art-keep.js` | generated embed (never edit by hand), listed in `build.sh` before `src/envkit.js` |

## Pieces

Liar's Keep (`kp_*`): `kp_mirror` (gilt frame, cracked glass), `kp_masks` (theatre masks on a stand), `kp_curtain`, `kp_banner`,
`kp_candelabra` (baked flames), `kp_throne`, `kp_lever_off` / `kp_lever_on` (the sprite is swapped when the false wall opens, `lkLeverArt`),
`kp_statue` (headless), `kp_armour` (stand with a halberd), `kp_banquet`, `kp_bookcase`, `kp_pillar`, `kp_pillar_broken`, `kp_rubble`,
`kp_shards` (flat decal).

Gilt Maw (`gm_*`): `gm_hoard` and `gm_hoard_small` (a taken pile shows the small one, `gmHoardArt`), `gm_coins`, `gm_coinstacks`,
`gm_counting`, `gm_vaultdoor`, `gm_serpent_bones`, `gm_urn`, `gm_brazier`, `gm_idol`, `gm_chest_broken`, `gm_shed_skin` (flat decal), `gm_pillar`.

Colliders are in `KP_COL` in `kit_pack.py`.

### Art pass 2 (extra dressing)

Liar's Keep: `kp_rug` (flat, worn crimson rug), `kp_chess` (a giant half-played chessboard), `kp_chandelier_fallen`, `kp_screen` (folding painted screen with scraped-out faces), `kp_mask_pile`.
Gilt Maw: `gm_balance` (brass scales, one pan heaped with coin), `gm_serpent_statue` (gilt serpent on a plinth), `gm_eggs` (a nest of five eggs), `gm_plates` (a spilled crate of table gold), `gm_ingots` (a stacked pallet of gold bars).
Built in the `PASS2` table of `kit_blender.py`; colliders in `kit_pack.py`; placed by `LK_EXTRA` / `GM_EXTRA` (and the boss-hall lists), per level.

## Use in the game

`lkProp` and `gmProp` take the kit piece through `LK_KIT` / `GM_KIT` and fall back to the old procedural drawing when a piece is missing.
`dunDress` (`src/game.js`) adds more props to every hall of the Sunken Bell, Hollowdeep, Liar's Keep and Gilt Maw: it runs after the creatures
and chests on its own seeded stream (`4141`, `5131`, `6151`, `7300` plus the level), so no layout, spawner or chest moves. It keeps the hall's
central cross (the passages) clear and never puts a prop beside a chest, lamp or stair.

## Commands

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit keep-v1 --out <repo>/work/envkit/keep-v1/raw --samples 64
python tools/envkit/kit_pack.py --kit keep-v1 --raw <repo>/work/envkit/keep-v1/raw
```

Art pass 3 adds two Ludo-made props, rendered from GLBs in `assets/art/ludo/dungeons/v3/` by `ludo_prop()` (`PASS3` in `kit_blender.py`): `kp_gilt_mirror` (Liar's Keep, all levels and the court) and `gm_serpent_throne` (Gilt Maw levels 2 and 3 and the hoard hall).
