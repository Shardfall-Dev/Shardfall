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


## Wood art (2026-12-18)

The owner asked for wood textures in "nice colours like real wood shades" and said the park bench "looked better before". `FW_WOODS` is the colour
(natural timber only, no fantasy tints), `furniture-v1/ludo/tex_<wood>.webp` the grain (only its brightness is used; `ludo/LEDGER.json`). `SF.FURN.WOODART`
lists the pieces drawn in their wood; every other piece keeps its town painting, which is richer than a model would be. Do not replace a painting with a
plainer model. `SF.FURN.PINEDEF` pieces with no recorded wood are drawn in pine. Backpack icons are still cut from the old paintings.

## CRAFT-07: the housing-goods catalogue and wood choice

Crafting Master Plan V2.0 stage CRAFT-07 (docs/design/CRAFTING_TRACKER.md). Builds on SBX-1a/1b; nothing is replaced.

- **46 new pieces** in `SF.FURN.LIST` (75 in all). Seating and tables (garden bench, fireside armchair, trestle table, high-backed seat);
  storage (tall wardrobe, linen press, apothecary shelf, chest of drawers, strongbox, cask rack, firewood, fish crates, handcart, grain
  sacks); display and shop furniture (weapon, polearm and bow racks, shield display, armour stand, jeweller's table, instrument stand,
  butcher's block, six market stalls that work as shop counters for a player vendor); signs (signpost, hanging shop sign, notice board);
  decorative wood and garden (planter, flower pots, trough, herb rack, hide frame, hitching rail, cart wheel, training dummy); light and
  cloth (Tinkering lanterns, torch post, brazier; Tailoring curtain and house banners). Each is an ordinary tradeable item (`nosell`,
  one lock down) and takes the same turn and nudge as the first 30.
- **Wood choice.** Every Carpentry piece made of logs is wood-primary like a bow: its recipe has `prim: 'wood'` and a `form: 'log'` line,
  so the craft window offers every wood the carpenter can work (oak needs Carpentry 65, yew 85 ... via `SF.workGate`), the server
  validates the choice (`craft.ts`) and the result carries `material`. The name follows the wood ("Oak bookcase"; an old piece with no
  wood keeps its name). `checkStoredItem` refuses a furniture `material` that is not a wood. Metal and cloth pieces take no choice.
  Exceptional quality comes from CRAFT-03's `placeable` profile, unchanged.
- **Drawing.** Online and offline a piece draws its stand-in painting (the town kit's) until its own wood painting exists:
  `SF.FURN.woodArt(id, wood, facing)` names `fw_<painting>_<wood>`; `fnSprite` uses it when `ENV_SPR` has it, else the stand-in. The
  online `things` view carries `m` (the wood) for pieces that have a wood painting.
- **Art stand-ins.** The 46 pieces reuse existing paintings (listed beside each in `src/furniture.js`); icons are cut from them
  (pack v1.0.11, `tools/furniture/make_icons.py`). Blender kit `furniture-v1` (`tools/envkit/kit_blender.py`) has 13 paintings in
  all seven woods (91 sprites, ids `fw_<painting>_<wood>`): render and pack with
  `blender -b -P tools/envkit/kit_blender.py -- --kit furniture-v1 --out work/envkit/furniture-v1/raw --samples 48` then
  `python3 tools/envkit/kit_pack.py --kit furniture-v1 --raw work/envkit/furniture-v1/raw`, then `./build.sh <current>`.
- **Not in this stage.** Doors, instruments, tools and the lumberjacking yield changes (CRAFT-04/07 follow-ups); the wardrobe does not
  hold clothes (a lock-down container is a separate system); no price change for rare woods (players price them).

### Wood models for 13 more pieces (2026-12-19)

The housing goods below used to keep one fixed town painting whatever wood the carpenter chose. They now have a model in each of the seven woods
(`fw_<painting>_<wood>`, 91 more sprites, same grain textures, 0 Ludo credits) and `SF.FURN.WOODART` names them: round tavern table, garden bench,
bookcase, weapon rack, bow rack, notice board, planter box, hitching rail, signpost, herb drying rack, hide stretching frame, linen press, cask rack.
Old pieces with no recorded wood still draw their town painting (`PINEDEF` is unchanged). Render: the `furniture-v1` command above (the kit now has 26 paintings).

## SBX-1c: the decorator (house toolbar)

Owner, 2026-12-19 (Polish): "Trzeba też system dekorowania z uo. Coś w lewo w górę wyżej. Ale zamiast komend mały toolbar do domu."
(we need the UO decorating system: something left, up, higher; but instead of commands a small house toolbar), "Dekorowanie domu to
ma być coś idealnego jak w UO lądzie z rare" (house decorating must be perfect, as in UO, with rares), "przez godzinę wszędzie ale w
domu jak zrobisz lock forever" (an hour everywhere, but in a house a lock down is forever), "domy w zależności od rozmiaru muszą mieć
jakiś limit itemów" (houses need an item limit by size).

- **Everything can be decorated.** Every lock down stands in the house as itself: furniture as its painting, anything else (a rare,
  a candle, a book, a plate, a weapon on show) as its backpack picture, not as an icon over the screen. Draw order is the world's:
  each is a placed piece sorted by its spot, so walls, trees and people in front cover it.
- **Height.** Raise and Lower move a lock down `SF.FURN.Z.STEP` (0.1) or, with Fine, `Z.FINE` (0.02), from the floor to `Z.MAX`
  (2.4, about the top of a tall shelf, under the ceiling). The height is the item's prop `fz`. A raised piece rests on whatever stands
  lower within 0.7 along both axes and is drawn just after it (`fnDepths`), so a basket on a table stays on top of it when nudged
  to the back edge. Stacking is by eye, as in the old game: a table top is about 0.78.
- **Fine nudges.** `SF.FURN.FINE` (0.05) instead of a quarter pace; the wall margin (`SF.FURN.WALL`, 0.3) still holds.
- **Turning.** Furniture steps through its facings; anything else has two (as itself and mirrored).
- **Released** into a pack an item loses its height, and its mirroring unless it is furniture (`SF.FURN.unplace`), so it stacks with
  its like again.
- **The bar** (`src/decorate-ui.js`): a Decorate button in your own house (owner or co-owner online) opens it. ◀ ▶ (nearest first)
  or a click in the world chooses a lock down; four arrows named by where it moves on screen; Raise, Lower, Turn, Fine; Lock down…
  (from the backpack, where you stand, then chosen); Release; Done (Escape). It shows "Locked down X / Y". It is not a window: no key
  but Escape is taken, a mouse click hands the keys back; with a controller it is the highlight's window while open (B closes it).
  On a phone held sideways it sits low between the Say button and the action buttons. Online, presses queue at the server's pace.
- **Limits** (unchanged, `SF_HOUSING.PLANS` lockdowns, by size): timber cottage 40, stone or whitewashed cottage 50, timber hall 90,
  granite hall 110, corner house 160 (later plans: tower 220, small keep 450, castle 900). Secure containers count separately.
- **Decay** (unchanged, `docs/design/GROUND_ITEMS.md`): anything dropped decays after an hour, in a house too; a lock down stays
  until released.

Tests: `tests/housing-smoke/decorate.py` (in `run.py`), SBX-1c tests in `tests/server/unit/housing.test.ts`.
