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

---

# Production set v2 (weathered, `stone-v2`)

43 weathered sprites in `assets/art/abeerdoom/stone-v2/pieces/`, packed into `src/abeerdoom-art.js` (about 1 MB, `AB_ART` data URIs and `AB_ART_PIV`). Not yet in `build.sh` or the game; wiring is the owner's. Same renderer approach as v1 with weathering added: chipped and uneven surfaces (value-noise displacement), broken and missing merlons, damp darkening and green tint at the foot, moss and lichen specks, per-course and per-patch tone variation. All sprites share one 72-colour palette so neighbouring blocks never differ in tone. Ludo spend for v2: 0 credits (v1 textures reused; a paint-over was not needed). Ledger total stays 1.5.

## Names

| name | footprint (tiles) | notes |
|---|---|---|
| `cw_m<0..15>_v<0\|1>` (32) | 1x1 | solid curtain-wall block, 2.45 m (96 px) of masonry, merlons +0.40 m only on the masked edges; v1 has arrow slits on some exposed E and S faces |
| `tower_v0`, `tower_v1` | 3x3 | round tower, radius 1.35 m, about 150 px, 12 merlons (some broken), slit windows |
| `gatetower_v0`, `gatetower_v1` | 2x2 | square gate tower, about 135 px, crenellated, slit windows |
| `parapet_x_v0..2`, `parapet_y_v0..2` | 1x1 | 0.47 m high, 0.30 m thick, centred on the footprint's north edge line: x pieces on the line y = y0 from (x0, y0) to (x0+1, y0), y pieces on x = x0 from (x0, y0) to (x0, y0+1); a row joins seamlessly |
| `bridgepost_v0` | 1x1 | 0.9 m post, 0.62 m square cap, **centred on the pivot point** (the tile's north corner), where parapet runs meet |

## Mask convention (cw blocks)

`mask` bit 1 = north edge (neighbour tile y-1), 2 = east (x+1), 4 = south (y+1), 8 = west (x-1). An edge gets merlons, a plinth and a string course when the neighbour is **not** wall (tile-type `T.CW`, or a tower or gate tower footprint counts as wall). Where two adjacent edges are exposed a corner block joins the merlon rows. Hidden faces are solid and unweathered next to a neighbour, so blocks pack without gaps; noise and the mirrored texture repeat every 1 m, so exposed faces also line up between neighbours. Pick the variant by tile hash (v0 plain, v1 with slits).

## Pivot convention

`AB_ART_PIV[name] = [pivotX, pivotY, footprintW, footprintH]`. For a piece whose footprint's north corner (minimum x, minimum y) is the tile corner (x, y), the pixel (pivotX, pivotY) of the PNG lands on screen point (SX(x, y), SY(x, y)) = ((x - y) * 32, (x + y) * 16) in world pixels. Draw at `(SX(x,y) - pivotX, SY(x,y) - pivotY)`; for a 3x3 tower at tile (x, y) the same rule with (x, y) its north-corner tile. Raised decks add the lift (z * 39.19 px) on top. Draw in depth order (a multi-tile piece sorts by its front tile, x + w - 1 + y + h - 1).

## Rebuild

```sh
python3 tools/abeerdoom/stone_v2.py                  # renders to work/abeerdoom/stone-v2/raw, writes pieces/ + manifest.json (about 25 s on 4 cores; --only name,name, --jobs N)
python3 tools/abeerdoom/stone_pack.py                # writes src/abeerdoom-art.js
python3 tools/abeerdoom/stone_pack.py --check        # fails if the committed JS differs from a fresh pack
python3 tools/abeerdoom/stone_sheet2.py              # comparison sheet (copy to /mnt/project-files/abeerdoom/stone-v2-sheet.png)
```

## v2 quality notes

- Weathering is moderate on purpose: chips and bumps are about 1 px, broken merlons are random per block and per tower (about 10 to 25 percent missing or stumps), moss and lichen are specks, not patches.
- Texture courses come from one Ludo ashlar tile mirrored every 1 m on tile pieces: blocks along a face are symmetric about each tile centre, which can read as a faint repeat on long runs. v0 and v1 use different halves and course offsets of the texture.
- Wall tops are flat with the same texture (reads as paving); a hand-painted walkway top is a possible Ludo texture job (0.5 credit).
- Diagonal-only neighbours (an inside corner where just the diagonal tile is open) are not specially handled.
- The four v1 calibration pieces were not redone with weathering (optional); v1 stays as is.

---

# Buildings v1 (`abgrey`, `abtomb`)

Town building modules in the castle's weathered grey ashlar, so Abeerdoom's stone buildings read as the capital's own and the Mynoc granite look stays Mynoc's. 30 sprites in `assets/art/abeerdoom/buildings-v1/` (`atlas_abgrey.png`, `manifest.json` with sizes, pivots, colliders and the atlas sha256), embedded as `src/envkit-art-abeerdoom.js` (merges into `ENV_ATLAS` / `ENV_SPR` / `ENV_COL`, built right after `src/envkit-art-cemetery.js`).

## Names (same module contract as the granite set: walls 1 m long, 2.35 m high, 0.15 m thick; door opening 0.16 to 0.84; gables on RIDGE 3.25 m)

| material | modules |
|---|---|
| `abgrey` | `wall_abgrey_x/_z`, `wall_abgrey_window_x/_z`, `wall_abgrey_doorframe_x/_z` (each also `_b`, the texture's other phase for odd tiles), `corner_abgrey`, `gable_abgrey_far_x`, `gable_abgrey_near_x` |
| `abtomb` | the same set; darker, heavier moss and damp, windows are narrow slits (Royal Mausoleum) |

Roofs, chimneys and door leaves are reused (`roof_slate_*`, `chimney_cottage`): grey slate over grey stone reads right. Windows have dressed-stone lintel, sill, jambs, mullion and transom and a dark glazed pane; the door frame has dressed jambs and a lintel. Colliders are the granite ones, so collision (and `server/data`) is unchanged.

## Wiring

`KIT_MAT.abgrey` / `abtomb` and `KIT_TOWN_SKIN.abeerdoom` in `src/envkit.js`: `kitTownMat('abeerdoom', 'stone', role)` gives `abgrey` (`abtomb` for role `ab_mausoleum`). If any needed sprite is missing it returns the old `stone`, so the fallback is the previous look. Timber homes are unchanged.

## How it was made / rebuild

`tools/abeerdoom/buildings_v1.py` extends the stone_v2 SDF ray-marcher (envkit camera contract, Ludo ashlar texture, weathering, shared palette) with building geometry, crops each sprite and stores its anchor. No Blender needed (about 10 s).

```sh
python3 tools/abeerdoom/buildings_v1.py            # renders, packs the atlas, manifest and src/envkit-art-abeerdoom.js (--only name,name)
python3 tools/abeerdoom/buildings_preview.py       # preview sheet (default /mnt/project-files/abeerdoom/buildings-v1-preview.png)
./build.sh <version>
```

## Credits

0 credits spent: the v1 textures (`stone-v1/ludo/tex_ashlar_a.webp`) were reused; no new Ludo job. Ledger total stays 1.5 of the approved 20 (`stone-v1/ludo/LEDGER.json` note updated).

## Quality notes

The stone is paler than the Mynoc granite on purpose (it matches the castle). Block joints come from the texture and do not follow lintels; gables and walls are plain slabs with a coping, no carved detail. A Blender version could replace the sprites under the same names and pivots.
