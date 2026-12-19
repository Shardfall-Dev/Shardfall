# Storey kit v1 (environment art)

The stair and the floor-edge joist band of the two-storey buildings (`src/storeys.js`, `docs/design/BUILDING_SHAPES.md` Stage 4). Source: the
`storey-v1` block in `tools/envkit/kit_blender.py` (helpers prefixed `st_`, palette `STPAL`), packed by `tools/envkit/kit_pack.py --kit storey-v1`.
Rendered on the owner's PC (Blender, 48 samples) with the mining-v1 camera and scale contract (`tools/envkit/README.md`). Original, no Ludo, no masks.

| Sprite | What | Kind |
|---|---|---|
| `st_stair_x` | the stair rising west: foot 3 tiles east of the anchor, top at the anchor tile corner, height 2.35 m | prop |
| `st_stair_y` | the same rising north (foot 3 tiles south of the anchor) | prop |
| `st_joist_x`, `st_joist_z` | the rim joist and four beam ends along one wall tile, relative to the wall piece's own origin, z 0 = the floor line a storey up | wall |
| `st_joist_x_b`, `st_joist_z_b` | the same shifted half a tile, for the `_b` wall variants | wall |
| `st_joist_c` | the corner block under a corner post | wall |

## Use in the game

`drawStoreyStair` calls `envDraw(g, 'st_stair_' + dir, s0x, s0y)` at the stair's top corner tile (the clip to the stairwell opening upstairs is
unchanged); without the kit it falls back to the stepped boxes. `storeyWalls` places a joist piece with each cloned upper wall and corner piece
(`h: STOREY_H`, drawn just after the wall), so doorways turned into windows keep their band. Partition walls inside an inn stand on the floor and get none.

## Commands

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit storey-v1 --out <repo>/work/envkit/storey-v1/raw --samples 48
python tools/envkit/kit_pack.py --kit storey-v1 --raw <repo>/work/envkit/storey-v1/raw
```
