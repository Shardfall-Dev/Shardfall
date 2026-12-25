# House looks

An owner chooses how a house looks, on the house sign ("House looks…"), online and offline. Looks are pictures only: the plan's
footprint, walls, door, storage, deed price and upkeep are the same whatever is chosen, so nothing can be hidden behind a garden and no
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
  change) and sends the house to everyone near. The same look again writes nothing. The client sends it once, when the owner pays.
- Offline: `look` is an optional field on a house in the save; a save without it loads as before, and the save version is unchanged.
- Picks on the sign are a draft. The page names the deeds they take; nothing is used before the owner presses "Use the deeds".

## Deeds made by crafters

Owner, 2026-12-24: "To change color you need deed made by crafter", "Make it good not too hard but not too easy. Crafters need work".
Every new choice uses up one deed from the owner's backpack (`src/lookdeeds.js`, `H.LOOK_DEEDS`). No keeper sells or buys them and
there is no gold fee: players make them and set the price. Skill is the least that can try, then where it becomes easy.

| Deed | Covers | Craft | Skill | Made of |
|---|---|---|---|---|
| Plain roofing | russet, golden straw, charcoal | Carpentry | 55 / 75 | 16 pine logs, 12 iron shards |
| Fine roofing | moss green, heather blue | Carpentry | 80 / 97 | 20 pine logs, 2 iron bars, 16 iron shards, 6 shell dust |
| Plain limewash | cream, sage | Tailoring | 50 / 70 | 10 shell dust, 4 cloth, 4 reed ash |
| Fine limewash | rose, pale blue | Tailoring | 78 / 95 | 16 shell dust, 6 cloth, 6 reed ash, 4 marshroot |
| Plain garden | cottage, kitchen | Carpentry | 50 / 70 | 10 pine logs, 8 flax, 3 marshroot |
| Fine garden | blossom trees, clipped hedges | Carpentry | 78 / 95 | 16 pine logs, 12 flax, 6 marshroot, 6 iron shards |
| House lamps | windows lit all night | Tinkering | 50 / 70 | 2 iron bars, 3 vials, 4 lantern oil |
| Plain floor | timber boards, packed earth | Carpentry | 55 / 75 | 14 pine logs, 8 iron shards |
| Flagstone floor | flagstones | Blacksmithing | 75 / 93 | 14 iron ore, 1 iron bar, 6 shell dust |
| Fireplace | fireplace | Blacksmithing | 82 / 98 | 8 iron bars, 6 iron ore, 6 shell dust |

Free, with no deed: anything back as built, bare ground, dark windows, and the doorstep, chimney and smoke every house has. All the
deeds a change takes must be there, or none is used. Online the deeds and the look go in one command and one database write (journal
`house.look`, which names the deeds), so a dropped connection or a crash leaves either both done or neither, and sending the same look
again uses nothing. A house taken down loses its look.

## Drawing (`src/houselooks.js`)

- No new art and no Ludo credits. A coloured roof or wall is the kit's own cells tinted once into a small sheet, when a house near
  you first needs it. All fourteen sheets together stay under 7 MB (checked by the test); a player normally meets a few.
- Gardens use the town kit's pictures. They have no colliders, stay inside the two open tiles every house keeps, and never stand in
  the doorway.
- Two repairs for all kit buildings came with it: the dotted pale line where two shingle roof tiles met, and lit specks in
  granite walls at night (`paneSpecks` in `src/daylight.js`).

Tests: `tests/housing.test.js`, `tests/server/unit/housing.test.ts`, `tests/housing-smoke/looks.py` (run by `run.py` in the
`housing` CI job).
