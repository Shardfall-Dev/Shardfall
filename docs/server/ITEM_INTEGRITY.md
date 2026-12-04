# Item integrity on load (MP-02-05)

Risk R-13: stored items were trusted when a character was loaded (`characterFromRows`), and a persistent item id met twice
was reissued without a trace. A corrupted row (a stack of three daggers, a sword worn on the neck) was played and saved
again as if nothing were wrong.

## What happens now

**Quarantine at load.** When a character enters play from the database (the gateway's `hello` for a character that is not
already in the world), every stored item row is checked by the shared rules (`checkStoredItem` in
`shared/game-rules-adapter.js`). A row fails when:

| Reason | Meaning |
| --- | --- |
| `unknown item` | the item id is not in `SF.ITEMS` |
| `bad quantity` | not a whole number of at least 1 |
| `stacked non-stackable` | more than one of an item that does not stack (the qty-3 dagger) |
| `bad slot` | worn in an equipment slot that does not exist |
| `wrong slot` | worn in a slot the item does not go in (a sword on the neck, gold as a bracelet) |

Each failing row is moved, in one statement, out of `game.items` into `game.item_quarantine` (migration
`20261204200000_item_quarantine.sql`) with its reason, its realm and the time. It is not sent to the player, not put into the
world, and so never saved again: the character's later writes replace its rows with what the world holds, which no longer
includes it. Gold moved out is a sink (`quarantine`) in the economy journal, in the same transaction, so the supply audit
(`GET /api/gm/economy`) still balances. Nothing is "fixed" automatically: a GM decides by hand whether to restore, replace
or let an item go.

A load while the character is still in the world (a reconnect, a takeover) does not quarantine: the world holds the items
and writes them whole, so a row removed under it would come back. Other reads (the roster, a resync fallback) only read.

**Duplicate ids.** `stamp` (server/src/world/items.ts) still gives a fresh id to an item whose id is already taken, so two
items never share one, but each such reissue is now counted and logged (`duplicate item id reissued`). No rule path copies
an id (a split stack never carries one), so every count is a defect to investigate. An item with no id yet (a split, new loot)
gets one as before and is not counted.

## Where to look

- `GET /api/metrics` → `integrity`: `quarantined` (rows set aside since start, and `byReason`) and `dupIds`. Aggregates only.
- The server log (stderr, JSON lines): `stored items quarantined` with the character and each row; `duplicate item id reissued`
  with the id and item.
- `GET /api/gm/quarantine?limit=N` (GM only, read-only, audited as `gm.quarantine_read`): the newest rows (default 100, at
  most 500) with the character's name, the item, its quantity and props, and the reason; `total` counts every row.

## Not done here

Item-level conservation (every item id in exactly one place across characters and the ground) is MP-02-06. The ground's
own restore check (`server/src/world/ground.ts`) already drops rows that fail the same rules.
