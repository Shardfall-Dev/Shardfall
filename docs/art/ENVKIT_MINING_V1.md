# Mynoc mining kit v1 (environment art)

The first art-directed town kit, made for the Mynoc rebuild and meant to be reused by later towns. Source and export
command: `tools/envkit/README.md`. Atlas: `assets/art/envkit/mining-v1/atlas_mining.png`.

## Style

Weathered upland mining town: cool grey granite rubble, dark oak, faded limewash, blue-grey slate; warm light from the
forge and windows is the accent. Values are matched to the Saltmarsh kit (ground means within a few levels), so kits can
sit side by side. Props and trees get a 1 px dark outline; walls and ground do not (they tile).

## Building materials (`kitBuilding(x, y, w, d, door, mat, role, o)`)

| mat | walls | roof | gables | chimney |
|---|---|---|---|---|
| `granite` | `wall_granite_{x,z}`, `_window_`, `_doorframe_`, `corner_granite` | `roof_slate_{far,near}_x` | `gable_granite_{far,near}_x` | `chimney_cottage` (or `o.chimney`) |
| `whitewash` | `wall_whitewash_*` (granite plinth, limewash panels, oak frame), `corner_whitewash` | slate | `gable_whitewash_*` | `chimney_cottage` |
| `stone`, `timber` | the Saltmarsh kit, unchanged | | | |

Options: `o.open` replaces the door-side wall with `beam_timber_x` and `post_timber` (forges, sheds, weigh house);
`o.chimney = [x, y, id]` places a stack (`chimney_forge` is the broad forge stack).

## Props and nature (v1)

`forge_hearth` (2 tiles, coals glow and breathe in game), `anvil_stump`, `slack_tub`, `stock_rack`, `coal_heap`, `bench_oak`,
`tree_ridge_larch`, `tree_rowan`, `shrub_heather`, `boulder_granite`. Place with `kitProp(id, x, y)` (adds the collider).

## Ground and verges

`ground_{hill,packed,setts,scree}_{1,2,3}`. Inside a `kitRegion(x0, y0, x1, y1, {tileType: material}, {roadMaterial: 1})`
tiles draw with these, and road materials get verges: `edge_<m>_<N|E|S|W>`, `round_<m>_<corner>` on road tiles and
`fill_<m>_<corner>` on grass tiles, so stair-stepped roads read as bends.

## Street-corner proof

`?kit=proof` stages the kit on open grass south-east of Mynoc (forge, cottage, road bend, verges, trees, Brega at the
anvil). Developer flag only; nothing is saved. NPCs with a work prop now animate where the work is: a smith within reach
of an anvil or forge plays the hammering clip (layered renderer, `?gear=new`).

## Not done yet

Hand-held smith's hammer on the rig, the rest of the establishment kit (signs, scale, hide frames, carts, bins), more
grass and tree variants, cliffs and the cave mouth, interiors. A Ludo texture or paint-over pass is being evaluated
against this Blender look before any credits are spent.
