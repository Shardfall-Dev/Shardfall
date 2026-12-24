# House looks

An owner chooses how a house looks, on the house sign ("House looks…"), online and offline. Looks are pictures only: the plan's
footprint, walls, door, storage, price and upkeep are the same whatever is chosen, so nothing can be hidden behind a garden and no
look is better than another in a fight or a theft.

## What an owner chooses

| Key | Choices (the first is the house as built) |
|---|---|
| `roof` | As built, russet tile, moss green, heather blue, golden straw, charcoal |
| `wash` (whitewashed cottage only) | White, cream, rose, pale blue, sage |
| `garden` | Doorstep, cottage garden, kitchen garden, blossom trees, clipped hedges, bare ground |
| `windows` | Lit in the evening, lit all night, always dark |
| `floor` | As built, timber boards, flagstones, packed earth |
| `hearth` | None, a fireplace on the back wall |

Every house, also one from before looks, gets the "as built" set: a doorstep with pots and firewood, a chimney on every plan, and
smoke in the morning and from late afternoon to bedtime (all day over a fireplace, never over a house whose windows are always
dark). The fireplace is a picture: cooking at home still takes a crafted stone hearth. It is only there by choice, because an
owner's own furniture may already stand at that wall.

## Rules

- `SF_HOUSING.LOOK` in `shared/housing.js` is the one list, for the game and the server. `cleanLook` keeps only what it knows; the
  first choice of each key is never stored.
- Only the owner chooses (not co-owners). The choice stays with the house when it changes hands.
- Online: the house command `look` carries the whole look. The server cleans it, keeps it in `game.houses.flags.look` (no schema
  change) and sends the house to everyone near. The same look again writes nothing. Taps are paced by the client and add up.
- Offline: `look` is an optional field on a house in the save; a save without it loads as before, and the save version is unchanged.
- Looks are free. **Open question for the owner:** should a change cost gold (a gold sink), and how much?

## Drawing (`src/houselooks.js`)

- No new art and no Ludo credits. A coloured roof or wall is the kit's own cells tinted once into a small sheet, when a house near
  you first needs it. All fourteen sheets together stay under 7 MB (checked by the test); a player normally meets a few.
- Gardens use the town kit's pictures. They have no colliders, stay inside the two open tiles every house keeps, and never stand in
  the doorway.
- Two repairs for all kit buildings came with it: the dotted pale line where two shingle roof tiles met, and lit specks in
  granite walls at night (`paneSpecks` in `src/daylight.js`).

Tests: `tests/housing.test.js`, `tests/server/unit/housing.test.ts`, `tests/housing-smoke/looks.py` (run by `run.py` in the
`housing` CI job).
