# What still looks like a placeholder

Surveyed 2026-12-23 on `claude/train-e` (v0.328) by screenshots and by listing every placed prop whose draw function only draws
shapes. Ranked by how often players see it. Effects are not in this list (handled separately).

## Done
- Forge, anvil, workbench, still, cooking fire (every town); town anvil, slack tub, pick rack, hearth, mine tents and campfire;
  throne and hall pillars in Abeerdoom; wild tents, huts and totems. All use Blender kit sprites that already existed
  (`src/propswap.js`, `envTall` in `src/game.js`).
- Creatures: wisp, bell sentinel, mimic and wreck crab, plus the missing death art (PR 836).

- Shrine, town monument, boundary stone, ore bin, mugs, scales, wall map, tally board, rope coil, meat hooks and packs: modelled
  with prop-forge and CC0 textures (`tools/envkit/realm/`).

## To render in Blender, most seen first
1. Shrine (every town, every death): a grey block with a small obelisk.
2. Ground heap (a crate and sack) and the items with no icon: hearthstar, clasp, buckle, gear, spring.
3. Inn and office small things: rugs, mugs, wall map, scales, tally board, cases, hooks, rope, packs.
4. Mine and workshop yard: ore bin, ore cart parts, coal, bellows, vat, hide gears, beam, truss, drafting table, rails, spoil, timber.
5. Town monuments: Mynoc monument, stage, stonework.
6. Wild walls (stacked grey blocks), Shore Beacon tower, boundary stone, the sunken bell marker.
7. Landmarks: ruined tower, crypts, water wheel, observatory dome, ferry, webs, bones, ruin portal.
8. Altar circles.
9. Banner war: flags, stones, plinths, stumps.
10. Summoned beings (spirit blades, aether vortex, elementals, daemon): plain glowing ovals and rings.
11. Dungeon chests and ore faces of their own (today every dungeon shares one chest and one ore rock).

## Looked at and fine
Trees, rocks, reeds, buildings, walls of Abeerdoom, gazebo, watchtower, drawbridge, fences, ships, painted shop signs, inn
furniture, moongate.

## Batch 3 (realm-v1, prop-forge + CC0)

Ruin walls, the Shore Beacon (cold), shop counters, set snares, coal, bellows, tanning vat, drafting table, timber stack, spoil heap, gears, roof truss and cut stone are drawn with sprites now. The Great Hall throne and pillars were already swapped in the first batch.

## Batch 4 (realm-v1, prop-forge + CC0)

The ruined tower, observatory dome, mine entrance, crypt, ferry, bone pile, leaning beam, town stage, post lantern and the heap for dropped goods are drawn with sprites now. Same textures as batch 3.
