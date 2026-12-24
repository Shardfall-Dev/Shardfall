# Dungeon stone (kit `dungeon-v1`)

Floor, walls and stairs of the six dungeons, one look each, and Hollowdeep's water. Before this, all six shared the `rm_wall_*` blocks and
five drew the code-made speckle tile. Drawing only: tiles, blocking, sight, saves and the exported world are untouched. No Ludo credits.

| dungeon | floor | wall |
|---|---|---|
| Sunken Bell | `large_grey_tiles`: big wet slabs, green-grey | `mossy_stone_wall` |
| Liar's Keep | `floor_tiles_06`: a worn chessboard | `medieval_blocks_03`: smooth cut blocks |
| Hollowdeep | `rock_ground_02`: bare rock and grit | `rock_wall_10`: broken rock |
| Gilt Maw | `floor_tiles_02`: dressed stone, brown-gold | `old_sandstone_02`: golden sandstone |
| Sorrowstone | `large_floor_tiles_02`: cold blue slabs | `white_sandstone_blocks_02`: pale stone |
| Wyrmhold | `slab_tiles`: near-black, reddish joints | `medieval_blocks_02`: rough dark red-grey rock |

All are Poly Haven textures, CC0 1.0 (commercial use and redistribution allowed, no credit asked). Fetch only these files, never in bulk.
The water, the stairs' shape, the banks and the shadows are ours, made in code.

## How it is drawn (`src/dungeonart.js`)

- Floor: one texture over 4×4 tiles, so slabs run on from tile to tile (`dun_<d>_f<i><j>`).
- Walls: a block draws only its open sides, and its place in a 2 m texture follows its tile, so a run of blocks reads as one wall.
  Between you and the camera it is see-through as before. Liar's Keep's false walls go through the same code and look like any other wall.
- Stairs up stand on the floor and are sorted with the actors; stairs down are an opening in the floor. They face away from rock behind them.
- `dun_shade_*`: shadow at the foot of a wall. `dun_bank_*`: the edge of the water.
- A missing sprite falls back to the older tile.

Keep floors dark and low in contrast (the tone and contrast numbers in `SRC`), walls lighter than floors.

## Rebuild

```
python3 tools/envkit/textures_v2.py --src work/tex --fetch --only dun_     # downloads the sources (all of them), writes textures-v2/dun_*.webp
python3 tools/envkit/dungeon_kit.py --out work/envkit/dungeon-v1/raw       # about 15 s, numpy and Pillow only
python3 tools/envkit/kit_pack.py --kit dungeon-v1 --raw work/envkit/dungeon-v1/raw
./build.sh <current version>
```
