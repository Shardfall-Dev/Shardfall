# Furniture and house decorating (SBX-1)

Row SBX-1 of `docs/design/SANDBOX_AUDIT_2.md`, built in two steps. Step **SBX-1a** (this document, built): furniture as crafted items
that stand in a house as themselves, turned and nudged by the owner. Step **SBX-1b** (next): home crafting stations (a small forge,
an anvil, a loom, an oven) as lock downs that count as stations for the owner, co-owners and friends.

Owner context: the standing "full blast, don't ask" go-ahead (2026-12-11); the audit's four open owner calls do not touch this row.
No Blender or Ludo work was needed: every piece uses a painting already in the game.

## Rules (`src/furniture.js`, `SF.FURN`, shared by the game and the server)

- **Pieces**: 25, listed in `SF.FURN.LIST` with their name, weight, skill, minimum and difficulty, materials and facings. Carpentry
  makes 20 (skill 0 to 70), Tailoring 3 (rugs, a dress form), Tinkering 2 (a candelabra, a standing mirror). All at a workbench with
  the skill's usual tool (knife, sewing kit, tongs). Materials are pine logs, with iron shards or cloth for some; rarer woods are not
  used (era-true: the furniture of the time was plain wood).
- **Items**: category `furniture`, tradeable, `nosell` (no merchant buys furniture: crafting it from cheap logs must not become a gold
  source; players trade it and sell it on vendors). `SF.PRICES` holds a notional value from the materials.
- **In a house**: locking down follows `H.downRefusal` unchanged; a piece is one lock down and stands where its owner stood.
- **Facing**: the item's own prop `fr` (absent = 0), so it is saved wherever the item is. `SF.FURN.turned(it)` steps it through the
  piece's facings (4 for the chair, 2 for most, 1 for round or upright pieces).
- **Nudge**: `SF.FURN.nudged(insideTile, x, y, dir)` moves `SF.FURN.STEP` (0.25) along the floor's x or y axis (`xm`, `xp`, `ym`,
  `yp`), refused when the spot would come closer than `SF.FURN.WALL` (0.3) to the floor's edge.
- **Who**: `SF.FURN.arrangeRefusal`: owner or co-owner, inside, within `H.STORE.REACH` of the piece.
- **Walking**: furniture does not block (as the town kit's benches and barrels do not): a house can never be closed off by its fittings,
  and nothing new needs the server's collision.

## Art (`src/furniture-ui.js`)

A piece is a placed sprite in `PIECES` (depth `x + y`; a rug `x + y - 1.5`, under whatever stands on it). A facing is a painting from
the town kit (`td_*`), the interiors (`int_*`) or Liar's Keep (`kp_*`), or that painting mirrored: in the 2:1 isometric view a
left-right mirror is the piece turned a quarter, drawn by `envDrawFlip` through an `ENV_SPR` entry flagged `[7]`. Backpack icons are cut
from the same paintings (`tools/furniture/make_icons.py` → `assets/backpack-icons/v1.0.8/icons_64`).

New paintings (for example a proper four-poster bed, wardrobes, a loom) can come later from the owner's PC or Ludo; adding one is a
row in `SF.FURN.LIST` and an icon.

## Online

`house { op: 'turn', id, item }` and `{ op: 'nudge', id, item, dir }`: value commands answered after commit, the change riding the
character's item write (`game.house_items`: `props.fr`, `x`, `y`), journaled `house.turn` / `house.nudge`. The `things` view sent to
those inside carries `r` (the facing) for furniture. Protocol and server details: `docs/server/HOUSING.md` (Contents).
