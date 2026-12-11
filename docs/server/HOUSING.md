# Player houses on the server (MP-08h-02, MP-08h-03)

Design and owner decisions: [`docs/design/HOUSING.md`](../design/HOUSING.md). Rules and numbers: `shared/housing.js` (`SF_HOUSING`,
the same file in the game and on the server). Backlog rows: `docs/server/MP_BACKLOG.md` (Stage UOR-3, MP-08h-01 to -12).

Step 2 was the first playable slice: deeds are sold, a house is surveyed and placed, it is saved with the deed, everyone in the
realm sees it and walks against its walls. Step 3 (below, "Doors, keys and the sign") adds the locked door, keys, the lists and the
sign. Contents (-04), upkeep and the fall (-05), demolish, transfer and buy-back (-06) come next.

## Data

| Table | What | Notes |
| --- | --- | --- |
| `game.houses` | one row per standing house: `id`, `realm_id`, `account_id`, `owner_id` (character, cascade), `plan`, `x`, `y`, `side`, `name`, `lists`, `upkeep`, `flags`, `rev` | unique index `houses_one_per_account` (one house per account, across realms and processes); RLS on, no access for `anon` / `authenticated` |
| `game.house_items` | reserved for MP-08h-04 (locked-down and secure contents) | empty in this step |

Migration: `supabase/migrations/20261211120000_player_houses.sql`.

At boot (`server/src/app.ts`) each realm's rows are loaded (`World.loadHouses`, `housing.ts houseFromRow`). A row that no longer
fits (unknown or later plan, bad side or place, bad ids) is skipped and logged, never deleted.

## Deeds

- Items `deed_<plan>` for every plan without `later` (`src/rules.js SF.addDeeds`; the build and the server adapter both call it),
  price = the plan's price, weight 0.1, never stacking; and `survey_rod` (60 gold).
- Sold online only by the **architect** (role `architect`: Oswin Marl at Beam & Measure, Mynoc). The world export makes him a
  shop post (`src/online.js ON_SHOP_ONLINE`, `server/data/economy.json`), so he stands at his counter online and is no longer a
  routine townsperson there. The rod is an ordinary shelf good of the living market. The deeds are added by the server
  (`economy.ts deedStock`) at the plan's price, outside the market and the keeper's purse, one at a time (`buyDeed`).
- Journal: the purchase is `counter.buy`, category **`housing`**, gold negative (a sink). No shop buys a deed (`sellPrice`); the
  architect's 70 % buy-back is MP-08h-06.

## Messages

`house { op: 'survey', plan, x, y, side }` (needs that plan's deed or the rod in the backpack; reads only; answered at once with
`combat { k: 'house', op: 'survey', ok, msg, reason?, tiles }`) and `house { op: 'place', deed, x, y, side }` (a value command,
answered after commit). Both share one pace per character (`HS.OP_PACE_MS`). Everyone in the realm hears `{ op: 'add', h }` and
`{ op: 'remove', id }`; the welcome and a resync carry `houses` (`H.view`: no owner id, account or lists). Full list in
`shared/protocol.js`.

## Placing (`World.housePlace`)

Checks, in order: housing on, alive, the deed in the pack (by item id), a placeable plan and side, whole tiles, the account's
houses known (`houseAway`, read at the hello from other realms), not in a trade, the realm's cap (`HOUSING.maxPerRealm`), then
`houseWho` (`H.placeRefusal`: one house per account counting this realm's houses and pending ones, criminal or murderer, war mode
within 10 s, within 12 m of the footprint) and `houseGround` (`H.canPlace`: the exported mask, 12 m from other houses, nobody on
the footprint or its margin). The survey runs the same two checks but does not see hidden characters or creatures; placing reveals
a hidden character it finds there and is refused.

Then, in one step: the deed leaves the pack, the house stands (`COL.setHouses` on the realm's view), a placer standing on the
footprint or the wall line is moved outside the door, the journal records `house.place` (the deed's move into `house:<id>`, no
gold), and the realm is told. If anything throws, the house is taken down (and a `remove` sent) and `World.command` puts the
character and the journal back.

## Saving

The house waits as `pending` on the placer. `Gateway.saveItems` carries every pending house of the character into the same
transaction as its items (`Characters.saveInventory` `also`), under the realm epoch only. `PgHouseStore.insertIn` inserts only if
the character exists, is not deleted and belongs to that account and realm; `on conflict do nothing` plus a check by id makes a
retry after a lost COMMIT harmless. If the unique index refuses the row (`HouseTaken`: the account owns a house elsewhere), the
transaction rolls back, `World.houseRefused` takes the house down, gives the deed back once (pack, else bank) with a
`house.refused` journal row, sets `houseAway` so the account cannot try again until its next hello, and the items are written
again at once without the house. A trade cannot complete while a house is pending, and a place is refused while a trade is open
or unsaved.

## Collision and sight

`shared/housing.js walls` gives the wall rectangles (thickness `H.WALL`, the doorway left open) and `rects` the floor.
`COL.setHouses` keeps them per realm view (`hcol`, `hin`): `canStand` stops at the walls, `houseAt` marks the floor (the wild
never steps on it), and `houseSight` stops sight at the walls (creatures' and characters' line of sight on the server). The client
applies the same lists to its prediction (`src/housing-ui.js hsRecollide`).

## Client (`src/housing-ui.js`)

Houses are built at runtime with the town kit (`kitBuilding`, `kitBuildingZ`, `kitBuildingL`); every piece, collider, light,
building record and floor tile one adds is recorded so it can be taken down exactly (a refusal, a resync). The kit's door is
taken out of `DOORS` (the server numbers only the world's own doors). The survey ghost and its carved-wood bar are drawn in code.

## Doors, keys and the sign (MP-08h-03)

- **The lock**: `game.houses.flags` holds `{ keyId, open }`. The lock is `shared/locks.js`'s model (`H.lockOf`: `{ locked: !open,
  keyId, nopick: true }`): no lockpick, Open Seal or Unravel Trap reaches it (those take chests and boxes only). `keyId` comes from
  the operating system's randomness (`housing.ts newHouseKeyId`), never the world's dice. A row from step 2 without one gets a
  fresh lock at load (no key fits until the owner changes the locks).
- **Keys**: placing gives two (`H.KEYS_AT_PLACING`): one in the pack (the bank if the pack is full), one in the bank, journaled
  with `house.place`. A refused house takes its keys back with it. Keys are ordinary items: traded, stolen, looted; a stolen key
  opens the door (old-school).
- **The door** (`house { op: 'door', id, open }`, `World.houseDoor`): live state, never saved, shut at every start. Open: standing
  inside (nobody is shut in), "doors open to all", owner / co-owner / friend, or a key in the pack (`H.doorRefusal`); a banned
  character never. It swings shut after `H.DOOR_OPEN_S` (20 s; ghosts and banned bodies in the doorway are moved out, anyone else
  delays it). A shut door is a leaf rectangle in the realm's house walls (`H.doorLeaf`, `COL.houseLeaf`): only that leaf changes,
  so a toggle costs the same however many houses stand; one use per door per 0.45 s.
- **The sign** (`house { op: 'sign', id }`, within `H.SIGN_REACH` of the point outside the door, or inside): name, owner, plan,
  condition, the door setting, whether you carry a key; the owner and co-owners also get the lists as `{ ref, name }` (`ref` an
  opaque hash of house and character, never an id).
- **Changes** (value commands, saved with the actor's item write): `name` and `doors` (owner), `list` / `unlist` (co-owners,
  friends, bans: chosen by `nid` among people in view, never hidden or veiled, disconnected bodies included; a ban only in the house
  or at its door, and it puts them out; anyone may leave a list but a ban), `eject` (owner or co-owner; someone inside or in the
  doorway who is neither), `rekey` (owner; `H.REKEY_FEE` 500 gold from the pack then the bank, journal `house.rekey`, category
  `housing`; a new lock and two new keys). A change raises `rev`; every editor since the last saved revision carries the house in
  its next item write (`Gateway.saveItems` → `PgHouseStore.updateIn`, `where rev < new`, so an older snapshot never overwrites a
  newer one). A change while the house is not yet in the database is refused. If anything throws inside an edit the house is put
  back (`houseEdit`), as `World.command` puts the character back.
- **Bans and arrivals**: a banned character stepping onto the floor is put out at once (`houseWalk`); anyone who comes into the
  world on a house floor that is not theirs stands outside the door (`houseArrive`).
- **Travel** (`World.houseTravelRefusal`): Blink Step, Mark Rune, Rune Recall, Rune Gate (at the cast and for each traveller at
  the mouth and the landing) and summons never end inside a house unless the caster is owner, co-owner or friend. Pets and summons
  never stand on a house floor (`creatures.ts petStand`); they wait by the door.
- **Logging out**: inside a house where the character is owner, co-owner or friend, out of combat 2 minutes, it leaves at once
  (`logout.ts` rest `'house'`).
- **Deletion** (coordinator decision 2026-12-11): a character who owns or co-owns a house cannot be deleted (409 `owns_house`),
  nor its account, until the house is passed on or turned back into its deed (MP-08h-06) or the co-owner leaves the list.
- Client (`src/housing-ui.js`): the kit door's leaf follows the server; E or a tap on it sends `door`; a carved "House sign"
  button appears by the door or inside and opens the sign window (rename, doors, change the locks with a second tap to confirm,
  the lists, people near you: Friend, Co-owner, Ban, Put out).
- Tests: `tests/server/unit/housing.test.ts` (MP-08h-03 cases and the review fixes), `tests/server/housing.test.ts` (PostgreSQL:
  keys, a friend, a rekey and a rename in the database, a restart, the deletion refusal), `tests/housing-smoke/run.py` (door leaf,
  sign window for owner, co-owner and stranger), `node tests/housing.test.js`.

## Open

- Key copies at a tinker (design 5.2) are not built; a lost key is replaced by changing the locks.
- The visit clock (`HS.visit`) is kept in memory only until MP-08h-05 saves `upkeep`.
- From the step-3 security review, left low: the deletion check reads the database only (an in-memory co-owner add not yet
  written can race a delete); a co-owner is added without asking them (they may leave at the sign); house names keep invisible
  Unicode; list and door journal rows carry only the house id; a ghost cannot open the door from inside (it can return to its
  shrine).
- Every welcome and resync carries the whole realm's houses; send by interest area before the realm cap matters.
- Player camps (D-05 bedrolls), gates and fields are not checked under a new footprint.
- NPC navigation caches (adventurers, townsfolk, guards) are not told about new walls; they collide but may path badly.
