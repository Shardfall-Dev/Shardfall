# Player houses on the server (MP-08h-02, MP-08h-03, MP-08h-04, MP-08h-05, MP-08h-06)

Design and owner decisions: [`docs/design/HOUSING.md`](../design/HOUSING.md). Rules and numbers: `shared/housing.js` (`SF_HOUSING`,
the same file in the game and on the server). Backlog rows: `docs/server/MP_BACKLOG.md` (Stage UOR-3, MP-08h-01 to -12).

Step 2 was the first playable slice: deeds are sold, a house is surveyed and placed, it is saved with the deed, everyone in the
realm sees it and walks against its walls. Step 3 (below, "Doors, keys and the sign") adds the locked door, keys, the lists and the
sign. Step 4 ("Contents") adds lock downs and secure containers. Step 5 ("Upkeep and the fall") charges the weekly fee and lets an unpaid or
abandoned house fall into ruins. Step 6 ("Demolish, transfer, buy-back") lets a house change hands.

## Data

| Table | What | Notes |
| --- | --- | --- |
| `game.houses` | one row per standing house: `id`, `realm_id`, `account_id`, `owner_id` (character, cascade), `plan`, `x`, `y`, `side`, `name`, `lists`, `upkeep`, `flags`, `rev` | unique index `houses_one_per_account` (one house per account, across realms and processes); RLS on, no access for `anon` / `authenticated` |
| `game.house_items` | MP-08h-04: one row per item a house holds: `id` (the item's own id), `house_id` (cascade), `item_def`, `qty`, `props`, `state` (`down`, or `secure` for a secure container and its contents), `container` (the secure container an item lies in), `access` (a secure container's: `owner`, `coowner`, `friend`, `anyone`), `x`, `y` (where it stands; null inside a container) | migration `20261212200000_house_items_place.sql` adds `x`, `y` |

Migration: `supabase/migrations/20261211120000_player_houses.sql`.

At boot (`server/src/app.ts`) each realm's rows are loaded (`World.loadHouses`, `housing.ts houseFromRow`). A row that no longer
fits (unknown or later plan, bad side or place, bad ids) is skipped and logged, never deleted.

## Deeds

- Items `deed_<plan>` for every plan without `later` (`src/rules.js SF.addDeeds`; the build and the server adapter both call it),
  price = the plan's price, weight 0.1, never stacking; and `survey_rod` (60 gold).
- Sold online only by the **architect** (role `architect`: Oswin Marl at Beam & Measure, Mynoc). The world export makes him a
  shop post (`src/online.js ON_SHOP_ONLINE`, `server/data/economy.json`), so he stands at his counter online and is no longer a
  routine townsperson there. The rod is an ordinary shelf good of the living market. The deeds are added by the server
  (`economy.ts deedStock`) at the plan's price, outside the market and the keeper's purse, one at a time (`buyDeed`), paid from the backpack, then the bank (owner call 2026-12-13; the journal row's `detail` splits `pack` and `bank`).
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
  so a toggle costs the same however many houses stand; one use per door per 0.45 s. Those near hear it at once, anyone farther when
  they come near (`World.doorNews`, as for the towns' doors).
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

## Contents (MP-08h-04)

Design section 6. Rules in `shared/housing.js` (`H.STORE`, `storeItemRefusal`, `downRefusal`, `putRefusal`, `storeUsed`), applied by
`world.ts houseStoreCmd`.

- **Ops** (value commands, answered after commit): `house { op: 'down', id, item }` and `{ op: 'secure', id, item, access? }` (owner
  or co-owner standing on the floor; the item comes from the top of the backpack and stands where they stand), `{ op: 'release', id,
  item }` (back into the releaser's backpack; a secure container only when empty), `{ op: 'access', id, box, access }` (owner or
  co-owner; only the owner sets or changes `owner`), `{ op: 'put', id, box, item }` and `{ op: 'take', id, item }` (as the access lets
  them in, inside and within `H.STORE.REACH` of the container). `{ op: 'storage', id }` reads (answered at once): the counts, the lock
  downs and containers for the owner and co-owners, a container's contents only to those its access lets in, standing inside.
- **Limits**: the plan's lock downs and secures (a secure container counts as a secure, not a lock down); `H.STORE.BOX` (125) stacks
  in one container; secures are tinker's lockboxes for now (`H.STORE.BOXES`; house fittings come with MP-08h-10); no gold or bank
  notes (the supply audit counts coin with characters, vendors and banks), only tradeable items, no container with things in it;
  nothing new while the house owes three weeks (`H.condition noNewLockdowns`).
- **Furniture (SBX-1a, `src/furniture.js` `SF.FURN`)**: a lock down that is furniture can be arranged by the owner or a co-owner
  standing inside within `H.STORE.REACH` of it: `house { op: 'turn', id, item }` steps its facing (the item's prop `fr`, saved in the
  row's props) and `{ op: 'nudge', id, item, dir }` (`dir` `xm` | `xp` | `ym` | `yp`) moves it `SF.FURN.STEP` (a quarter pace) along
  the floor's x or y axis, refused when the new spot is closer than `SF.FURN.WALL` to the floor's edge (the row's x, y). Both are value
  commands with the same busy rule as release (another character's unsaved change to it refuses), journaled `house.turn` and
  `house.nudge` with no item moves. The `things` view carries `r`, a piece's facing, when it is not 0. Furniture never blocks walking.
- **The decorator (SBX-1c)**: every lock down and secure container, not only furniture, is arranged the same way (`SF.FURN.arrangeRefusal`).
  `nudge` takes `fine: 1` (`SF.FURN.FINE`, 0.05); `house { op: 'lift', id, item, dir: 'up' | 'down', fine?: 1 }` raises or lowers it
  `SF.FURN.Z.STEP` (0.1, fine 0.02) between the floor and `SF.FURN.Z.MAX` (2.4), stored as the item's prop `fz` (row props, no schema
  change), journaled `house.lift`. Turning a thing that is not furniture mirrors it (two facings). A nudged secure container's contents
  follow its spot. `things` carries `r` for any turned lock down and `z` for a raised one. Released (or left in a ruin) an item loses
  `fz`, and `fr` unless it is furniture.
- **Home crafting stations (SBX-1b, `SF.FURN.stationOf`)**: a locked-down small forge, anvil, workbench, alchemy table or stone
  hearth is a forge, anvil, bench, still or fire for crafting and repairs (`World.stationsOf(realm, actor)`, `homeStations`), only for
  the house's owner, co-owners and friends (`SF.FURN.stationUser`) standing inside that house. Anyone else in reach of one is refused
  with `SF.FURN.STATION_NO`. The `things` view carries `w: 1` for those who may. Nothing new is stored: the station is the lock down.
- **Release goes to the backpack** (not to a loose pile on the floor as the design first said): the item never touches the ground
  row, so a house's contents and the ground never share an item, and a full backpack refuses the release instead of dropping it.
  Loose items dropped on a house floor are ordinary ground piles, but (MP-08h-05) they do not decay while the house stands, up to
  `H.looseCap` (125) stacks a house, first come first kept (`World.groundKeeps`: an expired pile on a standing floor gets a fresh
  `pileLife`); past the cap, and once the house is gone, the ordinary timers run.
- **Saving**: an item moves between the backpack and the house in one step; the actor's item write carries the house rows it changed
  (`World.houseItemWrites` → `Gateway.saveItems` → `HouseStore.itemsIn`, after the house rows, under the realm epoch), so the
  database never holds an item both with a character and in a house, nor in neither. Each changed item is the actor's (`h.unsaved`,
  by item, with the contents revision `irev`) until the write carrying that revision commits: nobody else may release, take or set it
  meanwhile ("still being saved"), so two writes never race over one row; a failed write keeps it owed and the retry carries it. An
  upsert into a house that is not in this realm's table throws and rolls the whole write back. A trade cannot complete while a house
  item is owed (`pairBlocked`), and house commands are refused while a completed trade is unsaved.
- **Loading**: at boot, with the houses (`World.loadHouseItems`). The query leaves out any row whose id a character also holds in
  `game.items` (the character's copy is the property); a row of an unknown item, a house not standing, or a container that is not
  there is skipped and reported, never deleted.
- **Journal**: `house.down`, `house.secure`, `house.release`, `house.put`, `house.take` (item moves between the character and
  `house:<id>`, no gold), `house.access` (no items). The conservation invariants (`tests/server/conservation/invariants.ts`) count
  `game.house_items` as a place of its own.
- **Seeing**: a character standing on a house's floor hears `{ op: 'things', id, t: [{ d, x, y, s? }] }` (no ids) on coming in and
  whenever it changes; nobody outside is told (security review M1: never realm-wide). The client draws them while you stand in that house (item icons; fittings art is MP-08h-10). Nothing in a house can be stolen, snooped,
  picked or reached by Far Hand: it is in no pack and not on the ground.
- **Client**: the sign window's **Storage** button (`src/housing-ui.js hsOpenStore`, panel `hstore`).
- Tests: `tests/server/unit/housing.test.ts` (MP-08h-04 cases: rules, roles, caps, access levels, restart, a failed write, an in-flight
  write), `tests/server/housing.test.ts` (PostgreSQL: rows written with the items, a restart, release back to the character),
  `tests/housing-smoke/run.py` (the storage window for owner, friend and stranger).

## Public houses and rune libraries (SBX-2)

- `flags.open` is the public setting (no new column): `HS.view` adds `pub: 1`, and a `doors` change is broadcast as `op: 'add'` with
  the new view, like a rename. Going public adds crier news `{ k: 'house', name, near, lib? }` (`World.houseNews`, the realm's
  `Roadlife.nearTown`); so does locking a rune tome down in a public house. News is the session's (never saved).
- `World.libraryTome(a, house, sid)` resolves a library: a `down` thing whose item is a `rune_tome`, the character inside the
  footprint within `HS.LIBRARY.REACH`, `HS.libraryRefusal` passing (role and `pub`). It is used by `chargePrep` (prep with
  `tome` and `house`), the prep's end (re-checked, then `houseBusy` refuses while another character's change to the tome is
  unsaved; the spent charge is `houseTouch`ed onto the caster's next write), and `travel` (a release with `rune` and `house`).
- `house { op: 'bind', id, item }` (`houseStoreOp`): `MG.tomeCharge(pack, tome, true)` from the caster's pack into the locked-down
  tome; journaled `house.bind` with the scrolls in `items` (used up, no gold); the house row rides the write.
- `storageView` adds `lib` (public items with x, y) for those `HS.libraryRefusal` lets in; the client keeps one item per tome
  (`src/housing-ui.js hsLibSet`) for `src/magic.js` (`LIB`, `libTomes`) and asks for the view on coming into a house whose things
  show a rune tome.

## Upkeep and the fall (MP-08h-05)

Design section 7 (owner, 2026-12-11: a weekly maintenance fee and a long road to collapse). Rules: `shared/housing.js` (`pass`,
`charge`, `payArrears`, `visit`, `condition`, `warning`); server: `World.housePass` and friends (`server/src/world/world.ts`), the
gateway's hourly timer and writes (`Gateway.housePassNow`, `houseRealmWrite`, `houseFallWrite`), the clock `houseClockSystem`
(`server/src/world/housing.ts`). No migration: the state lives in `game.houses.upkeep` (`{ plan, placed, at, due, unpaid, retry,
purse, visited, debt }`), which every house write now carries (`HouseStore.updateIn`).

- **The clock**: realm seconds, the wall clock less every second the realm was down (`houseclock`, a living-world row holding the
  offset; at boot it grows by Living's `away`). So a realm down a day gives every house a day back and charges no fee for it. A crash
  before the next world save counts again from the same last save.
- **The hourly pass** (`HOUSE_PASS.everyMs`, first run a minute after boot): per realm, the owners who are not in the world and have a
  week (or an unpaid week's daily retry) due get their bank gold read in one query (`HouseStore.bankGold`); then every standing house is
  brought up to the clock by `H.pass`. A house whose absent owner's bank could not be read waits for the next pass (the pass catches up).
- **Paying a week**: the house's purse first, then the owner's bank, all or nothing per week; a week nobody can pay is unpaid and
  tried again once a realm day.
  - Owner in the world: the gold leaves the live bank; the house row rides the owner's next item write (`dirtyBy`), with one journal
    row `house.upkeep` (category `housing`, a sink; moves from the owner and from `house:<id>`).
  - Owner away: their bank cannot change while they are away, so the database's figure is what it holds. The bank's part is a promise
    (`up.debt`, counted against what the bank holds at the next week); it leaves the bank, journaled `house.upkeep`, the moment the
    owner comes back (`World.houseDebtIn`, in that character's next write with the house). A bank that holds less by then (only a
    defect gets there) pays nothing and the weeks go back to unpaid. The purse's part leaves at once: journal `house.upkeep` on the
    house's own key, written with the house row in a realm write of its own (`houseRealmWrite`: one transaction under the realm epoch,
    `HouseStore.realmTx`). A character write that carries the house first takes those journal rows with it, so a row's gold and its
    journal always land together.
- **Prepay and pay at the sign** (owner or co-owner, value commands): `{ op: 'prepay', id, gold? }` moves backpack gold into the purse
  (up to 8 weeks of fee; journal `house.prepay`, a move into `house:<id>`); `{ op: 'pay', id }` clears every unpaid week at once,
  backpack then bank (journal `house.upkeep`, a sink). Both count as a visit. The sign shows the owner and co-owners `up` (fee, purse,
  weeks covered, owed, days to the next week, days since a visit, days left).
- **The ledger**: `heldGold` counts each purse as the holder `house:<id>` (from `game.houses.upkeep->purse`), so `auditSupply` checks it.
- **The visit clock**: the owner or a co-owner stepping onto the floor, opening the door from outside, or paying at the sign; friends
  do not count. It is saved with the next house write (the pass writes a house whose upkeep changed, visits included).
- **Warnings**: at login to the owner and co-owners (`combat { k: 'house', op: 'upkeep', warn: 1, msg }`) from "Upkeep overdue" or
  "Quiet" on, naming the house, the town it is nearest and the days left; a week that could not be paid is told to those in the world.
- **The fall** (4 unpaid weeks, or 90 days without a visit, even if paid): only when nothing of the house is still being written (no
  unsaved contents or edits; else the next pass). The house leaves the world at once (`{ op: 'remove', id }` to everyone); every lock
  down, secure container, its contents and the purse's gold lie in **ruin piles** (`ruins of <name>`, `ITEMS.pileCap` stacks each) at
  its middle, under their own item ids, for `H.RUINS_LIFE_S` (an hour, owner call 2026-12-13; it holds through a restart: `ground.ts` knows a `ruins of ` pile) from the fall's commit; anyone may take, no crime (H-6). The piles are in transit by the key `house:<id>` (`settling`) until the fall's
  own write commits: nobody takes from them ("only just put down") and no other write carries them, and they do not decay meanwhile.
  That write (`houseFallWrite`, in the one save queue) snapshots the ground with that writer key, deletes the house row (its
  `game.house_items` go with it, on delete cascade) and writes the journal (`house.fall`, a move from `house:<id>` to the ground, with
  every item), in one transaction under the realm epoch. A failure is tried again at the next pass; a crash before it finds the house
  standing again, still owing, and it falls again. The account may place a new house at once; vendors in it quit (their own rule).
  An absent owner's unsettled promise is not forgiven: it moves to the realm's `housedebts` row (see the review note below).
- **Security review (MP-08h-05)**: no high findings; fixed: a house any character's write still owes (an edit, a prepay, a pay,
  a debt, contents), or whose present owner has an unsaved trade, is left for the next pass, and a realm write never takes such a
  house (M1, L1: so a row's gold never lands without its journal or the other way round; trades are also refused while a house change
  or debt is unsaved); a fallen house's unsettled promise stays owed in the realm row `housedebts` (written with the fall, taken from
  the bank at the owner's next login and leaving the row only with that owner's write; M2); kept floor piles are bounded realm-wide
  (`HOUSE_FLOOR_KEEP` 1000 stacks, well under the drop limit `ITEMS.maxPileItems`; M3); the pass's rollback restores the bank and the
  journal (L2); ruins' time runs from the fall's commit (L3). Open from it: a very large fall (a keep or castle, not yet placeable) on a
  near-full ground row could fail its write until the ground shrinks.
- **Not built here**: a GM freeze is the global `H.decayOn` (no command yet); GM-paid weeks (`gm_grant`); the downtime cap of the
  living world is not applied (every second down is given back).
- Tests: `tests/server/unit/housing.test.ts` (MP-08h-05: purse then bank, all or nothing, the owner away and back, the fall and its
  transit, the visit clock, the downtime clock, floor piles), `tests/server/housing.test.ts` (PostgreSQL: prepay with the backpack's
  gold, the pass's own write and journal, the fall's rows, ruins on the saved ground, `auditSupply` for the purse, a restart).

## Demolish, transfer, buy-back (MP-08h-06)

Design section 8. Rules in `shared/housing.js` (`demolishRefusal`, `transferRefusal`, `buyBack`, `DEMOLISH_PEACE_S` 60, `TRANSFER`
{ REACH 3 m, OFFER_S 30 }, `BUYBACK_RATE` 0.7); server `World.houseDemolish`, `houseOffer`, `houseAccept`, `houseDecline`,
`houseTransferRefused` (`server/src/world/world.ts`); buy-back `economy.ts deedBack`. No migration.

- **Both need a house nobody's write still owes** (`World.houseOwed`): no unsaved edit (`rev > saved`), no unsaved contents, no purse rows
  waiting for their realm write (`Ledger.hasSys`), no realm write on its way (`House.realmBusy`, set by `houseRealmSnap`, cleared by
  `houseRealmWritten`) and no earlier transfer not yet written. Also nothing owed (`up.unpaid`, `up.debt`) and no hired vendor in it.
- **Demolish** (`house { op: 'demolish', id }`, a value command): the owner, standing inside, `DEMOLISH_PEACE_S` out of combat
  (`lastCombat`, war mode counts as combat), no lock downs or secures, no open trade. The house leaves the world at once (`remove` to
  the realm); its deed (a fresh `deed_<plan>`) and the purse's gold go to the pack, else the bank. Journal `house.demolish`: the deed and
  the gold move from `house:<id>` to the owner (no category: nothing made or lost). The owner's next item write deletes the row
  (`World.houseDeletes` → `HouseStore.demolishIn`, `where owner_id` too) in the same transaction as the deed's arrival; until it commits
  the owner cannot complete a trade (`pairBlocked`). Old keys stay where they are and open nothing.
- **Transfer**: `house { op: 'transfer', id, nid }` (the owner at the sign) offers it to someone in view within `TRANSFER.REACH` m of
  the owner whose account's houses are known (`houseAway`) and who owns none (this realm counted in memory, other realms from the hello);
  they hear `combat { k: 'house', op: 'offer', id, name, plan, from, s }`. Nothing changes until `house { op: 'accept', id }` (a value
  command of the new owner, within `OFFER_S`; every check again, neither side in a trade or an unsaved one) or `{ op: 'decline', id }`.
  On accepting: owner, account and shown name change (and the house's name, if it is still the default `H.defaultName` of the old owner: `H.nameAfter`, owner call 2026-12-13; a chosen name stays), the lists are cleared, the doors locked, a new lock (`newHouseKeyId`) and two keys
  for the new owner (`houseKeys`), a visit; `rev` rises and only the new owner's write carries the row (`dirtyBy`), with the journal row
  `house.transfer` (the keys, from the old owner in `detail`). `HouseStore.updateIn` now writes `owner_id` and `account_id` too. The
  purse, clocks and contents stay with the house.
- **A transfer the database refuses**: `houses_one_per_account` (the new owner's account placed a house in another realm at the same
  moment) throws `HouseTaken` from `updateIn`; the gateway's existing branch calls `World.houseRefused`, which hands it to
  `houseTransferRefused`: the house goes back to the old owner as it was (`House.xfer.prev`: lists, lock, revision), the new keys leave
  the new owner and the journal row is dropped (`Ledger.dropCharacter`); then the character is written again without the house.
- **Buy-back**: the architect (`counter { op: 'sell' }`) pays `H.buyBack(plan)` for a deed of a placeable plan, outside the keeper's
  purse and the market, as deeds are sold outside them; the offer list shows it. Journal `counter.sell`, category `shop_sell` (a
  source; the purchase was a `housing` sink, so 30 % stays sunk). No other shop buys a deed.
- **Client** (`src/housing-ui.js`): the owner's sign window gains "Turn back into a deed…" and, by each person near, "Give house…"
  (both ask for a second tap); an offer opens a small Accept / Decline window for its 30 s.
- Tests: `tests/server/unit/housing.test.ts` (MP-08h-06: the protocol, the shared rules, demolish with the purse and the row deleted,
  a transfer offered, declined and accepted, a transfer the database refuses, the buy-back).
- **Security review (MP-08h-06)**: no high findings. Fixed: taking a house down settles the running week's share of the fee
  (`H.weekSoFar`: purse, then pack, then bank; journal `house.upkeep`, `housing`), so demolishing and placing again never skips a week
  (M1); a house whose item rows the loader skipped (`House.held`) cannot be demolished, so those rows never go with it (L1); one live
  offer per house, and a refusal never says whether someone's account owns a house (L2). Left low: a transfer back and forth changes
  the locks for free (it needs two accounts working together); a transfer the database refuses marks the taker's account as owning a
  house until their next hello.
- **Sale through the trade window** (the title deed, UOR-3g): built; rules, durability and the security review in
  [TRADE.md](TRADE.md) "Houses". Security review (house trade): fixed H1 (a refused trade is put back only if nothing moved through the
  traders since the commit, every other message is held meanwhile, the receiver's houses elsewhere are read again at the offer), M1
  (an owner change must hit its row), lows L1 to L4 (no "saved" for a trade put back, the upkeep put back, the hold released if the
  house is gone, one refusal line).
- **Not built here**: key copies. (Offline houses were built later: `src/housing-offline.js`, `tests/housing-smoke/offline.py`; see `docs/website/FEATURE_STATUS.md` row F7.)

## Open

- MP-08h-04: a co-owner can release the owner's lock downs (the design's co-owner rights; an owner who wants things to themselves uses a
  secure container set to the owner).
- Key copies at a tinker (design 5.2) are not built; a lost key is replaced by changing the locks.
- From the step-3 security review, left low: the deletion check reads the database only (an in-memory co-owner add not yet
  written can race a delete); a co-owner is added without asking them (they may leave at the sign); house names keep invisible
  Unicode; list and door journal rows carry only the house id; a ghost cannot open the door from inside (it can return to its
  shrine).
- Every welcome and resync carries the whole realm's houses; send by interest area before the realm cap matters.
- Player camps (D-05 bedrolls), gates and fields are not checked under a new footprint.
- NPC navigation caches (adventurers, townsfolk, guards) are not told about new walls; they collide but may path badly.
