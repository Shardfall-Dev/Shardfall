# Furniture and house decorating (SBX-1)

Row SBX-1 of `docs/design/SANDBOX_AUDIT_2.md`, built in two steps. Step **SBX-1a** (built): furniture as crafted items that stand in
a house as themselves, turned and nudged by the owner. Step **SBX-1b** (built, section below): home crafting stations as lock downs
that count as stations for the owner, co-owners and friends.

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

## SBX-1b: home crafting stations

Era rule: a house could hold its own forge, anvil and the like, and its people worked there. Ours:

| Piece | Station kind | Made by | Made at | Materials | Keeper price | Sold by |
| --- | --- | --- | --- | --- | --- | --- |
| Small forge (`fn_forge`) | forge | Blacksmithy 50 (diff 75) | anvil, tongs | 12 iron bars, 6 pine | 900 | smith |
| Anvil (`fn_anvil`) | anvil | Blacksmithy 40 (diff 65) | anvil, tongs | 10 iron bars | 600 | smith, miner |
| Workbench (`fn_workbench`) | bench | Carpentry 40 (diff 60) | workbench, knife | 14 pine, 4 iron shards | 350 | carpenter, bowyer's workshop, tinker |
| Alchemy table (`fn_alchemy`) | still | Tinkering 45 (diff 65) | workbench, tongs | 6 pine, 1 iron bar, 4 vials | 450 | apothecary |
| Stone hearth (`fn_hearth`) | fire | Carpentry 60 (diff 80) | workbench, knife | 10 pine, 4 iron bars | 700 | carpenter, bowyer's workshop |

- **Rules** (`src/furniture.js`): `SF.FURN.stationOf(id)` (the kind, or null), `SF.FURN.STATIONS`, `SF.FURN.stationUser(role)` (owner,
  co-owner, friend), `SF.FURN.STATION_NO` (the refusal), `SF.FURN.SHOPS` (who sells which). The pieces are ordinary furniture
  otherwise: tradeable, `nosell`, one lock down each, turned and nudged like the rest.
- **Where it works**: only for someone standing inside that house (a station never reaches through a wall), within the usual station
  reach (2.2). An anvil needs a forge within 2 m, as everywhere: a home smithy is the two side by side.
- **Offline** (`src/furniture-ui.js`): `fnShow` also puts each locked-down station into `STATIONS` (`{ k, x, y, home, w }`, the tile
  whose middle is the piece's spot); `nearestStation` and `anvilHasForge` accept a home station only through `fnStationOk` (you may,
  and you stand inside that house). Your own house's stations are always yours offline.
- **Online** (`server/src/world/world.ts`): `homeStations(actor)` reads the lock downs of the house the character stands in; `stationsOf(realm,
  actor)` adds the ones it may use to the world's stations for crafting and repairs; `stationForA` gives the house's refusal when only
  someone else's station is in reach. The `things` view carries `w: 1` for those who may (the client's craft window); the server
  decides every attempt.
- **Prices** are above the materials' worth, so buying is the dearer road and the gold goes out of the game; merchants never buy them
  back. No loom yet: no painting of one, and nothing to weave.

