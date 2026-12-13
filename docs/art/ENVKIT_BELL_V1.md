# Bell kit v1 (environment art)

Blender-made props for the Sunken Bell, the tier-1 drowned chapel by Abeerdoom. Source: the `bell-v1` block in `tools/envkit/kit_blender.py`
(helpers prefixed `sb_`), packed by `tools/envkit/kit_pack.py --kit bell-v1`. Same camera and scale contract as the other kits
(`tools/envkit/README.md`). Built procedurally in the cloud with `pip install bpy==5.3.0`, about 15 s. No Ludo credits, no recolour masks.

| Output | What |
|---|---|
| `assets/art/envkit/bell-v1/atlas_bell.png` | the atlas |
| `assets/art/envkit/bell-v1/manifest.json`, `contact_sheet.png` | sprites, colliders, review sheet |
| `src/envkit-art-bell.js` | generated embed (never edit by hand), listed in `build.sh` after `src/envkit-art-keep.js` |

## Pieces (17)

Barnacle-crusted columns `sb_pillar` and `sb_pillar_broken`; fishing nets on two posts `sb_net` and a tangled `sb_net_heap` with cork floats;
kelp `sb_kelp_a` (tall) and `sb_kelp_b`; rotted barrels `sb_barrel` and `sb_barrel_tipped`; a rusted anchor `sb_anchor`; a `sb_chain` heap;
a drowned-chapel lamp post `sb_lantern` (pale green glow); a wreck's ribs `sb_ribs`; chapel pews `sb_pew` and `sb_pew_broken`;
a verdigris bronze bell on its side `sb_bell`; `sb_shells`; and `sb_weed`, a flat decal (no outline, no shadow). Colliders are `SB_COL` in `kit_pack.py`.

Art pass 2 redrew two pieces that read poorly: `sb_anchor` is now a big admiralty anchor (about twice the height) with its chain running off, and `sb_chain` is a pile of real alternating links in dark iron (it used to read as rust berries). The bell palette is `SBPAL` (it was `SPAL`, which shadowed the crypt kit's palette and broke a later `crypt-v1` render).

## Use in the game

`src/game.js` (the Sunken Bell block of the dungeon generator) feeds them to `dunDress`, on the existing seeded stream (`7300` plus the level), so no
layout, spawner or chest moves. Level 1 is nets, kelp, barrels, pews and lamps; level 2 adds barnacle columns, chains and ribs; level 3 adds anchors and more
columns; the bell chamber (boss hall) gets the fallen bell, anchors, ribs, lamps and columns. `dunDress` skips ids whose art is missing.

## Commands

```sh
python3 -m venv work/bpyenv && work/bpyenv/bin/pip install bpy==5.3.0 numpy pillow
work/bpyenv/bin/python tools/envkit/kit_blender.py --kit bell-v1 --out work/envkit/bell-v1/raw --samples 32
work/bpyenv/bin/python tools/envkit/kit_pack.py --kit bell-v1 --raw work/envkit/bell-v1/raw
./build.sh <version>
```

`sb_altar` (art pass 3): a Ludo-made drowned altar with a verdigris censer, `assets/art/ludo/dungeons/v3/bell_altar.glb`, rendered by `ludo_prop()` in `kit_blender.py` (`PASS3`). Placed in the bell chamber (more of them shifted the server's creature spawn draws and broke three brittle server tests).
