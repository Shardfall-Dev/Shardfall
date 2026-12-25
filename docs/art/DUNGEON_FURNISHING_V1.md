# Dungeon furnishing V1

Every dungeon's halls get their own things (2026-12-23, after the owner's "Furniture amazing. Keep smashing new graphics."). It stands on the
floors, walls and stairs of the dungeon textures and is pictures only.

| Dungeon | Theme | Wall pieces | On the floor | Boss's hall |
|---|---|---|---|---|
| Sunken Bell | drowned chapel | organ, windows, saint, votive candles, boat, hymn shelf, cargo, font | glass, wet books, boards, starfish, pools, runner | bell mosaic |
| Liar's Keep | decayed manor | hearth, harpsichord, clock, chaise, portraits, sheeted chair, wardrobe | rugs, letters, cards, mirror glass, petals, runner | crowned mask |
| Hollowdeep | a mine left in a hurry | shoring with a lamp, bunks, miners' table, ore sacks, powder kegs, shift board | tools, gravel, rope, ore, duckboards | glowing crack |
| Gilt Maw | treasure halls | shelves of gold, serpent fountain, gold heap, golden guard, vases, serpent relief | coins, a trail of coins, shed skin, plates, sand, runner | coiled serpent |
| Sorrowstone | crypts | burial niches, candle steps, open coffin, urns, black drapes, mourners | gravestones, petals, bones, wax, dust, runner | weeping eye |
| Wyrmhold | dragon and cult remains | dragon skull, ribs, wing, nest, reliquary, scrolls, weapon rack | claw marks, scales, ash, bones, wax, runner | circle with a dragon's eye |

By the stairs down, on every level that has them, one piece says what waits below (`down` in `DUNF_KIT`): drowned bells, a wall of masks,
a gilded robber, walled skulls, an oath stone. Hollowdeep has none. It takes the nearest stretch of far wall, hall or passage.

## Rules

- **Pictures only.** No collider, no tile, no `PIECES` entry, nothing in saves or on the server. It is laid out last in `genWorld`, on its own
  seeded stream (`91000 + level * 17`), so nothing else moves.
- **Nothing may hide behind a piece.** Wall pieces stand only on a hall's north and west walls, only where the rock behind is solid as high as
  they reach, and are drawn in 16 px strips sorted against the wall. Floor pieces are drawn with the ground, under bodies, loot and effects.
- **Nothing may look like something you can use.** No chests, levers or ore veins in this kit.
- Kept clear: stairs, chests, lamps, ore, levers, false walls, passages, water, Wyrmhold's channels and every older prop.
- No blood or gore, so Reduced gore needs nothing here.
- A few pieces with candles or lamps add a small light (last number of the row).

## Files

- `src/dungeonfurnish.js`: `DUNF_KIT` says what each dungeon has and how often on each level. `?dungeons=old` shows the halls as they were.
- `tools/envkit/dungeon_props_blender.py`: the models (cloud Blender, 0 Ludo). A function `<dungeon>_<name>` is a wall piece,
  `<dungeon>_f_<name>` a floor piece. The commands to render and pack are at the top of the file.
- `assets/art/envkit/dungeonfurn-v1/`: 147 pictures, 2 atlas pages; 1083 KB in the offline build.
- `tests/world-smoke/dungeonfurnish.py`: the world is the same with and without it, every piece stands where it may, no one standing before a
  piece is drawn behind it.

A few props come from the Fantasy Props MegaKit (CC0, `assets/art/envkit/home-v1/models/LICENSE.txt`).
