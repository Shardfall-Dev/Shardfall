# Hollowdeep kit v1 (environment art)

Blender-made props and generated ground for Hollowdeep, the three-level flooded mine under the mountain: wet dark rock,
ore seams, carts and rails, mine timbers, iron cages, bones and glowing cave fungus. No Ludo credits were used.
Source: `tools/envkit/` (the `hollowdeep-v1` block in `kit_blender.py`, the `hd_floor*` materials in `kit_ground.py`).
It follows the mining-v1 camera and scale contract exactly (`tools/envkit/README.md`): yaw 45°, elevation 30°,
orthographic, 1 tile = 1 m, rendered at 2x and reduced.

## Outputs

| Path | What |
|---|---|
| `assets/art/envkit/hollowdeep-v1/atlas_hollowdeep.png` | the atlas (one 1024 px page) |
| `assets/art/envkit/hollowdeep-v1/manifest.json` | sprites `[atlas, sx, sy, w, h, pivotX, pivotY]`, colliders, kinds, masks |
| `assets/art/envkit/hollowdeep-v1/masks/<id>_r.png` | R recolour masks (see below) |
| `assets/art/envkit/hollowdeep-v1/contact_sheet.png` | review sheet |
| `src/envkit-art-hollowdeep.js` | generated embed: merges into `ENV_ATLAS` / `ENV_SPR` / `ENV_COL` and fills `globalThis.ENV_MASK`. Never edit by hand. Not yet wired into `build.sh` or `src/game.js` (the Hollowdeep code branch does that). |

## Pieces

Props are anchored at their foot (tile centre for one-tile pieces); place with `kitProp(id, x + 0.5, y + 0.5)`.
Sizes are the packed sprite in pixels (shadow included).

| id | what | sprite | collider | mask |
|---|---|---|---|---|
| `hd_vein_a` | rock face, one diagonal ore band, ~1.2 m | 80×64 | yes | R |
| `hd_vein_b` | lower, wider face, ore in clusters, ~1.05 m | 79×64 | yes | R |
| `hd_vein_c` | tall face, two seams, ~1.25 m | 88×65 | yes | R |
| `hd_vein_spent` | `hd_vein_a`'s rock, ore chipped out (dark pockets, crumbs) | 80×64 | yes | – |
| `hd_cart` | ore cart, loaded, along game x | 88×57 | yes | R (the ore in the load) |
| `hd_cart_tipped` | cart on its side, ore spilled toward the viewer, loose wheel | 91×64 | yes | R (spilled ore) |
| `hd_rails_x`, `hd_rails_y` | one tile of track along each grid axis, centred on the tile; rails run the full tile so segments join | 50×28, 51×28 | – | – |
| `hd_timber_set` | mine frame across a gallery running along y (posts at x ±0.44, lintel, knee braces, wedges), ~2.3 m | 136×109 | the two posts | – |
| `hd_timber_set_y` | the same frame turned for a gallery running along x (extra id) | 136×109 | the two posts | – |
| `hd_beam_fallen` | collapsed timber on rubble, snapped post stub | 74×48 | yes | – |
| `hd_pick_rack` | rack of picks and shovels, box of wedges | 84×67 | yes | – |
| `hd_ore_pile` | heap of ore and rock | 47×30 | yes | R |
| `hd_spoil` | rubble heap | 58×36 | yes | – |
| `hd_lantern` | lamp hanging from a post and arm, glowing glass at 1.45 m | 92×86 | post | – |
| `hd_cage` | iron cage, door hanging open, skull and bone inside | 111×82 | yes | – |
| `hd_bones` | skull, long bones, half-sunk ribs | 39×18 | – | – |
| `hd_fungus_a` | tall cluster of teal-green glowing caps (emissive) | 52×36 | – | – |
| `hd_fungus_b` | glowing brackets on a boulder and a carpet of buttons | 52×34 | – | – |
| `hd_puddle` | standing-water decal, flat (no outline, no shadow) | 35×19 | – | – |
| `hd_forge` | dry-stone camp smelter, glowing mouth toward the viewer, stack, bellows, crucible, slag | 95×79 | yes | – |
| `hd_crates` | three crates and a keg | 72×58 | yes | – |

Colliders are in `HD_COL` in `tools/envkit/kit_pack.py` (tile units about the foot, same convention as `ENV_COL`).
`hd_rails_*` and `hd_puddle` have kind `wall` (no outline, no ground shadow) so tiles and decals join cleanly. The glow on
the lantern and fungus is baked into the sprite; a runtime light (like the mining forge's `kitForgeFx`) can be added on top.

## Art pass 2 (extra dressing)

`hd_stalagmites`, `hd_crystals` (teal glow-crystals), `hd_winch` (a timber hoist over a shaft), `hd_miner_remains` (ribs, a rusted helmet, a pick), `hd_support` (stone-and-timber roof prop).
Built in the `PASS2` table of `kit_blender.py`; colliders in `kit_pack.py`; placed by `HD_EXTRA`: props and a winch up top, stalagmites and miners' bones in the drowned shafts, crystals in the Hollow Heart.

## Ground

(No longer drawn since kit dungeon-v1, `DUNGEON_TEXTURES_V1.md`.) `ground_hd_floor_1..4` (wet dark cave stone: slabs split by cracks, damp patches, grit, glints) and
`ground_hd_floor_wet_1..4` (the same stone under a few centimetres of still dark water, ripple lines). 64×33 diamonds,
periodic so they tile without seams, anchored at the top vertex like every kit ground tile. The four variants share the
crack pattern and differ in detail. `kitRegion` picks variants 1–3 through `VAR`; variant 4 is there for a level's own
picker. Mean colours are darker than the surface kits on purpose (`TARGET` in `kit_ground.py`).

## Recolour masks (ore tinting)

Ore is painted as plain **iron** (`#8e8f8a`, low saturation), as `docs/art/ARMOR_BIBLE.md` §4 asks for metal. Each masked
piece ships `masks/<id>_r.png`, the same size and pivot as its sprite: red `(255, 0, 0)` on ore pixels, black on the rest of
the object, transparent elsewhere (outline and shadow pixels are never masked; edges go to the larger share). The embed
also carries them as `ENV_MASK[id]` data URIs. To show a seam of another metal, recolour the red pixels with the
luminance-preserving method from `docs/equipment/RENDERING.md` toward the metal's colour cue in `SF.METALS`
(`src/rules.js`): iron `#8e8f8a`, dull copper `#8a6646`, shadow iron `#45454c`, copper `#c0603e`, bronze `#c8963e`,
golden `#f2cc3a`, agapite `#d09090`, verite `#4aac62`, valorite `#5a80d8`. The contact sheet shows the iron paint; a
tint test of all nine metals over `hd_vein_a..c`, `hd_ore_pile` and `hd_cart` was checked by eye during the build.

In Blender the mask comes from a second render pass: every object a builder appends to `HD_MASK` renders white,
everything else black, same camera (`hd_mask_pass`).

## Commands

On the owner's PC (Windows, Blender 5.3, Python 3.13 with Pillow and numpy). Give Blender an **absolute** `--out`: a
relative path is resolved against the drive root by Blender's renderer.

```sh
blender -b -P tools/envkit/kit_blender.py -- --kit hollowdeep-v1 --out <repo>/work/envkit/hollowdeep-v1/raw --samples 64
python tools/envkit/kit_ground.py --kit hollowdeep-v1 --out work/envkit/hollowdeep-v1/raw
python tools/envkit/kit_pack.py --kit hollowdeep-v1 --raw work/envkit/hollowdeep-v1/raw
```

Render time for all 22 props at 64 samples on CPU: about 18 s; ground about 1 s. `--only id,id` re-renders single pieces
(re-run the packer afterwards). `.blend` files (`--save-blend`) and raw renders stay in `work/` (git-ignored).

## Not done yet

Cave walls and cliff edges, ladders and shaft mouths, a water edge overlay between `hd_floor` and `hd_floor_wet`, the boss
cavern's set pieces, and runtime light for lamps and fungus.

`hd_crusher` (art pass 3): a Ludo-made abandoned ore crusher with blue crystal, `assets/art/ludo/dungeons/v3/hollow_crusher.glb`, rendered by `ludo_prop()` in `kit_blender.py` (`PASS3`). Placed on all three levels and in the Hollow Heart.
