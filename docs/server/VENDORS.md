# Player vendors on the server (UOR-4a)

Rules and the player's view: [`docs/design/VENDORS.md`](../design/VENDORS.md). Numbers: `shared/housing.js` `H.VENDOR` (the same
file in the game and on the server). Code: `server/src/world/vendors.ts` (the book, the saved row, the wage), `World.vendor*`
in `server/src/world/world.ts`, the gateway's `vendor` message, the client's `src/vendors-ui.js`. Tests:
`tests/server/unit/vendors.test.ts`.

## State and saving

A realm's vendors are one living-world row, `game.world_state` key **`vendors`** (version 1): `{ v: [{ id, h (house), o (owner
character), a (account), on (owner's name), n (name), x, y, g (gold), w (seconds worked toward the next wage), q (1: quit), at,
it: [{ s (item id), d (item def), n (qty), p (props), $ (price), t (description) }] }] }`. No new table, no migration.

What passes between a character and a vendor is written **in that character's own item transaction, with the row**: the gateway's
write carries the `vendors` system (`Living.capture(realm, ['vendors'])`) while `World.vendorDue(character)`. A purchase moves
the buyer's gold (backpack, then bank) and the item and the vendor's gold in one transaction; a stock, a take-back, gold given or
collected, a rename and a dismissal the same way. The command is a value command, confirmed after commit (`combat { k: 'saved',
what: 'vendor' }`).

**One writer at a time** (`VendorBook.touch` / `busy`). A vendor changed by a character belongs to that character until the write
carrying the change commits: meanwhile anyone else who tries to deal with it hears "The vendor is busy with another customer"
(it takes one commit, normally milliseconds). Every write of that character carries the vendor as it is now; every other write
of the row (the world's own minute save, another character's write) carries **`base`**, the vendor as it was before the change,
which is what the database may hold (nothing at all for a vendor not yet written: a new vendor exists in the database only once
its placer's write commits, with the contract gone from the placer's items). When the writer's write commits with the vendor's
latest revision the vendor is clean; if it changed again since, what was written becomes the new base. A failed write keeps the
base and is retried with the character's items. So the row is never ahead of any character's items, and a crash at any moment
leaves the database consistent: nothing duplicated, nothing lost.

A trade cannot complete, and a pair write never happens, while either trader has a vendor change unsaved (`pairBlocked`), and a
vendor command is refused while the character's last trade is still being saved.

**Undo.** A vendor command that throws is put back with the character (`World.command`: `vendorMade` restores the vendor's
fields, a new vendor is removed, a dismissed one stands again).

## The wage

`vendors` system pulse → `World.vendorPulse`: wall-clock seconds while this process serves the realm, at most 120 s a pulse (a
stalled process never bills a day at once; downtime never counts). A clean vendor that has worked `H.VENDOR.DAY` pays
the wage on the **most the stall listed since its last wage** (`peak`, saved as `pk`; `wageOf`), so taking goods off for a
moment does not dodge the per-500 part, from its gold, or **quits** if it holds less (`q: 1`; it stops selling, keeps goods and gold; the owner is
told and everyone in view hears `combat { k: 'vendor', t, quit: true }`). A dirty vendor is charged once it is clean. Each wage is
a journal row `vendor.wage`, category **`vendor_wage`** (a sink), moves `{ 'vendor:<id>': -wage }`, kept in the ledger under the
realm's `vendors` key (`Ledger.sys`) and written by whichever write next carries the `vendors` row (`Living.saveNow` /
`capture`): the row and its wage rows together.

## Journal and audit

Gold held by a vendor is the holder **`vendor:<id>`** in `game.econ_journal` moves. `ledger.ts heldGold` counts each vendor's
`g` from the saved `vendors` row, so `auditSupply` balances per vendor as it does per character and for the ground.

| op | category | moves | items |
| --- | --- | --- | --- |
| `counter.buy` of `vendor_contract` | `housing` (sink, −1,250) | buyer | the contract to the buyer |
| `vendor.place` | — | — | the contract from the placer to `vendor:<id>` (it is used up) |
| `vendor.stock` / `vendor.take` | — | — | the good between the owner and `vendor:<id>` |
| `vendor.buy` | — (a transfer) | buyer −price, `vendor:<id>` +price | the good to the buyer (detail: pack / bank split) |
| `vendor.give` / `vendor.collect` | — | between owner and `vendor:<id>` | — |
| `vendor.price` / `vendor.rename` | — | — | — |
| `vendor.dismiss` | — | `vendor:<id>` −gold, owner +gold | every good to the owner (`to: 'bank'` where it went to the bank) |
| `vendor.send_away` | — | — (the house's owner; nothing changes hands) | — |
| `vendor.home` | — | `vendor:<id>` −gold, hirer +gold | every good to the hirer's bank |
| `vendor.wage` | `vendor_wage` (sink) | `vendor:<id>` −wage | — |

## Messages

`vendor { op, … }` (shared/protocol.js `VENDOR_OPS`):

| op | fields | who |
| --- | --- | --- |
| `open` | `at` (the vendor's nid) | anyone; answered at once, changes nothing |
| `place` | `item` (contract id), `x`, `y` | owner or co-owner of the house at (x, y) |
| `buy` | `at`, `item`, `price` (the price shown) | anyone but the hirer |
| `stock` | `at`, `item` (backpack), `price`, `desc?` | the hirer |
| `price` | `at`, `item` (a good), `price`, `desc?` | the hirer |
| `take` | `at`, `item` | the hirer |
| `give` | `at`, `qty` | the hirer |
| `collect` | `at`, `qty?` (all if absent) | the hirer |
| `rename` | `at`, `name` | the hirer |
| `dismiss` | `at` | the hirer; the owner of the house for another's vendor (it is sent away, below) |

Answers: `combat { k: 'vendor', op: 'view', nid, id, name, owner, mine, quit, goods: [{ id, itemDef, qty, props, price, desc }],
purse (your gold, pack and bank), and for the hirer gold, wage, days, left, slots, msg? }`; to the hirer anywhere in the realm
`{ op: 'sold', msg }`, `{ op: 'quit', msg }`, and on dismissal `{ op: 'gone', id, nid, msg }`. Events to those in view:
`{ k: 'vendor', t: nid, quit: true }`, `{ k: 'vendor', t: nid, name }`. Refusals: `combat { k: 'refused', what: 'vendor', reason }`.
One vendor command per character every `HS.OP_PACE_MS`.

A vendor is a keeper (`this.keepers`, post kind `vendor`, role `vendor`, key `pv:<id>`): it enters view like a shopkeeper
(`actor.enter` kind `npc`, `counter: 'vendor'`, `quit?`). Counter commands at it are refused; the client opens the vendor window
instead.

## Checks on every command

Vendors on (`vendorsLive`: a living world; housing on; a ledger), alive, the vendor exists and is not dismissed, within
`REACH` (3 m), **inside that house's footprint**, not banned from it, not busy with someone else, and for management the hirer.
Buy: not quit, not the hirer, the good still there, the **price sent equals the price now**, not in a trade, enough gold in the
backpack and bank together, and the good fits the backpack after the gold leaves (checked on a copy before anything changes).
Stock: in the backpack, sound, tradeable, not coin, not a full container, room on the stall, a valid price. Place: a contract in
the backpack, a house at the spot, owner or co-owner there, house saved, spot on the floor 0.6 m clear of the walls, within 4 m,
1 m from another vendor, under the house's cap, not in a trade, under the realm's cap (`VENDORS.maxPerRealm`).

**Row budget.** All of a realm's vendors share one row, and `LIVING.maxRowBytes` is 2 MB. `VendorBook.bytes()` (each vendor's
size cached per revision; a dirty vendor counted twice, since other writes carry its base) must leave room for one more full
vendor (`VENDORS.vendorMax`, 48 KB) under `VENDORS.rowBudget` (1.4 MB) before a place, stock, a description change or a rename;
a stock also needs the vendor itself to stay under `vendorMax`. A change that could take the row over is refused before
anything changes, never applied and then left unsaved. About a hundred full stalls fit; one row per vendor is the follow-up.

**Text.** Descriptions and names are cut by code point, never mid-character; lone surrogate halves (which `jsonb` refuses),
control, bidi and zero-width characters are removed (`shared/housing.js` `clean`), and the protocol refuses ill-formed text. A
name is letters, spaces, apostrophes and hyphens only, and none of `H.VENDOR.RESERVED` (guard, architect, GM, …), or the vendor
keeps the name it has.

**Sent away (PL-05-06).** The owner of the house may `dismiss` any vendor in it, so no vendor can hold up a demolition or a transfer
(their view carries `away: true`, the page shows "Send away"). The vendor leaves the world with its goods and gold (`Vendor.away`, `aw: 1`
in the row, written in the house owner's own transaction) and no longer counts in the house. At the next pulse with the hirer in the
world, everything goes into the hirer's bank in the hirer's own transaction (`World.vendorHome`): nobody ever writes another
character's bank.

**No house.** A vendor whose house is not in the realm (its owner's account deleted, a house that will fall or be demolished)
fails closed: only its hirer may deal with it (take, collect, dismiss), and once the realm's houses are loaded the pulse makes it
quit.

## Restore

`unpackVendors`: every vendor and good is checked (ids, place, gold, prices, the rules' stored-item check, item shape); a bad
good or vendor is not served and is counted, never invented; an item id used twice is never reissued (the repeat is kept marked `dup:1`, so it stays aside on every later restart even after the other copy is sold; QA-011b, #492). What fails is **kept**
(`Vendor.kept`, `VendorBook.kept`) and written back untouched with every save, for a Game Master: nothing is lost by the save
after a restore. A row this process cannot read at all (another version after a rollback, a broken shape) is **frozen**
(`World.freezeVendors`): written back exactly as it was, and every vendor command refused, instead of the realm starting with no
vendors and overwriting their goods and gold. Each vendor becomes a keeper again at its spot.

## Open

- House fall and demolition (MP-08h-05/-06) must make their vendors quit and hand goods back (bank) in the same transaction.
- Deleting a character that has a hired vendor, or an account with one, is refused (409 `hires_vendor`, beside housing's
  `owns_house`): dismiss it first. A vendor left without its house still quits and fails closed.
- One row per vendor (a `game.vendors` table or a key each) before a realm needs more than about a hundred full stalls.
- A write whose commit outcome is unknown leaves the vendor's base as it was; the ground row has the same exposure (MP-02-06
  lost-COMMIT follow-up).
- Every welcome lists vendors only as they come into view (keepers), so there is no realm-wide list to send.
