# Abeerdoom grey castle stone, calibration set v1 (stone-v1)

Four calibration pieces in classic-isometric grey castle stone, made to let the owner judge scale, colour and style before
anything else is generated. Original art; no UO artwork or names. Not wired into the game (no game code or build change).

## What exists

`assets/art/abeerdoom/stone-v1/pieces/` (one sprite per tile, pivot = the tile's top vertex, the same point as a 64x32 ground tile's top corner; `manifest.json` has size, pivot and sha256):

| piece | what |
|---|---|
| `wall_x_a`, `wall_x_b` | straight curtain wall along x, 0.72 m thick, body 2.5 m + 0.42 m merlons (about 114 px), plinth and string course |
| `wall_y_a`, `wall_y_b` | the same along y |
| `wall_x_slit` | straight wall with an arrow slit on both faces |
| `corner_se` | outside corner: arms toward +x and +y, taller square buttress with a crenellated ring |
| `arch_x` | wall tile with a 0.66 m wide, 1.83 m high round arch, lighter archivolt with voussoir joints |
| `bridge_x` | one river-bridge span along x: deck 0.9 m above the water, arch under it, 0.82 m parapets with coping and half posts that join into full posts across tiles |

`_a`/`_b` are the two phases of the painted course texture, which spans 2 m: lay x pieces with a/b alternating by tile x parity (y pieces by tile y parity) and the courses run through the joins. `stone-v1-calibration.png` (3x) and `_1x.png` show an assembled run (corner, walls, arch) at true game scale beside a Shardfall human (idle strip from `src/assets.js`), the Mynoc granite door frame and a street-setts tile. Copies are in `/mnt/project-files/abeerdoom/`.

## How it was made

1. Ludo `createTile` (square, texture, Hand-Painted) gave the stone: `ludo/tex_ashlar_a.webp` (used), `tex_ashlar_b.webp` (spare, smaller blocks) and `tex_flagstone.webp` (bridge deck). Ledger with job ids, prompts and checksums: `ludo/LEDGER.json`. **Spent 1.5 credits** of the 20 approved (balance 445.01 to 443.51). No 3D generation, no paint-overs.
2. `tools/abeerdoom/stone_render.py` models each piece as a signed-distance field in metres and ray-marches it with the envkit camera contract (yaw 45, elevation 30, orthographic, 1 tile = 1 m; `docs/art/ENVKIT_WORLD_V1.md`). The Ludo texture is projected on the faces, lit like the envkit (sun from the screen's left and front), with a soft shadow and ambient occlusion, rendered at 2x and reduced by `tools/envkit/kit_pack.py` (`pixelate`, kind `wall`: alpha-weighted reduction, 36-colour palette, grade, no outline). It needs only numpy and Pillow: this container has no Blender or bpy and the pieces needed none. Runtime about 4 s.
3. `tools/abeerdoom/stone_sheet.py` builds the sheet.

## Rebuild

```sh
python3 tools/abeerdoom/stone_render.py            # pieces + manifest.json (--only id,id for some)
python3 tools/abeerdoom/stone_sheet.py             # calibration sheet (reads the mining-v1 atlas, src/assets.js, world-v1 ground tiles)
```

## Quality notes (honest)

- The look is clean, readable and consistent, and the Ludo stone gives a real hand-painted feel, but the 3D shapes are plain boxes with rounded edges. It is closer to the envkit's Blender look than to hand-painted UO stonework: no chips, no broken top edges, no lean.
- Courses and block sizes come from the texture and do not follow the arch curve; only the archivolt ring has radial joints added in the shader.
- The sheet's water under the bridge is the world-v1 shallow-water Ludo tile (light green), only a stand-in. The bridge is 1 tile wide: a real crossing needs deck-only centre tiles, ramps and end piers.
- Free-standing tiles show end caps; in a run they disappear. A wall stub next to an arch has only 0.17 m piers, so the gate wants flanking towers or a 2-tile gatehouse.
- Inner (walkway) sides are not modelled; the camera never sees them for walls whose merlons face the viewer, but walls facing away need the walkway and rear parapet.

## Roll-out

- Pieces to add (each is a short SDF function plus a PIECES entry, about 1 s to render): wall ends and T junction, inside corner, round and square towers (`ab_tower`, `ab_watchtower`), gatehouse (2-tile gate, portcullis and gate leaves as separate sprites), wall steps and stairs, ruined and mossy variants, bridge centre, ramp, end pier, cutwater, a 2-wide bridge; a recolour mask (R) for banners and stain variants.
- Ludo: another 2 to 4 textures (mossy, dark, roof slate) at 0.5 credit each; optional editImage paint-overs (0.5 credit per piece) once the owner confirms the direction; budget for the full kit roughly 10 credits.
- Engine side (separate task, art engineer): `kit_pack.py` atlas and embed (`src/envkit-art-*.js`), per-neighbour piece choice in `abWallTile` by mask (as the cliffs do), colliders, and replacing `ab_tower`, `ab_portcullis` and the bridge landmarks in `src/abeerdoom.js`.
- A Blender (bpy) render of the same pieces would give true geometry detail; keep the names and pivots so the packer and manifest do not change.
