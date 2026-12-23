# The economy journal (MP-02-04)

Backlog task MP-02-04 ([MP_BACKLOG.md](MP_BACKLOG.md)), risk R-06 ([MP_RISK_REGISTER.md](MP_RISK_REGISTER.md)). Code:
`server/src/world/ledger.ts`. Migration: `supabase/migrations/20261204190000_econ_journal.sql` (additive: a new table, a
view, a trigger; no existing row or column is read or changed).

## What it is

`game.econ_journal` is an append-only table with one row per economic transaction. Each row has a transaction id
(`tx_id`, a UUID made the moment the change happens in the world) and is written **in the same database transaction as
the change it records**. So a row exists exactly when its change was saved: a crash never leaves a row for a lost change,
and never a saved change without its row.

| Column | Meaning |
| --- | --- |
| `tx_id` | the transaction id (primary key; writing the same row again is a no-op, so a retried write is harmless) |
| `seq` | the order rows were committed in |
| `realm_id`, `at`, `written_at` | the realm; when it happened in the world; when it was committed |
| `op` | what happened: `counter.buy`, `counter.sell`, `counter.train`, `counter.deposit`, `counter.depositgold`, `counter.depositworn`, `counter.withdraw`, `item.drop`, `item.take`, `item.takeall`, `trade` (MP-06-02: a move between two characters, gold 0, written with both), `death`, `loot`, `decay`, `starter`, `purge`, `opening`, `reconcile`, `rare.drop` (a rare find as it drops: tier, source and spawner in `detail`, no items and no gold because the `loot` row beside it has them; `rarefinds.ts`, only while `SF.RARES.DROPS.ON`) |
| `actor` | the character that did it (no foreign key: the journal outlives a purge) |
| `request_id` | the command's retry key (a request id of 16-64 printable ASCII characters; any other id is not kept), or null |
| `category` | the source or sink, when the money supply changed (below), else null |
| `gold` | the change to the realm's money supply: + a source, − a sink, 0 a move between holders |
| `moves` | gold gained or lost per holder: a character id, or `ground` |
| `items` | the items that moved: server id, item id, quantity, from, to; stored short (below), read them from `game.econ_log` |
| `detail` | the keeper, the remains, the skill, pack/bank split and so on |

The database refuses any `UPDATE`, `DELETE` or `TRUNCATE` on the table (trigger `econ_journal_append_only`).

## Short items (PL-07-01)

An item is stored as one text, `def|qty|sid|from|to|into`, instead of an object: `lockbox|1|~UtKq2IrWQwGbrGeZ9VTTBg|@` is one
lockbox that left the row's own character. `@` is the row's `actor`, `~` and 22 characters is a UUID (also after a holder's prefix,
`house:~…`), an empty place is a field the item does not have. Code: `server/src/world/ledgeritems.ts`. Nothing is left out: an item
is only written short when reading it back gives exactly the same item, and any other keeps the object. Rows written before stay as
they are; both forms are read the same way:

- **`game.econ_log`** (a view): every column of the journal, the items always in the long form. Read items from here.
- **`select * from game.econ_trace('<item id>')`**: every row that names one item, in order, whichever form it is in; a second
  argument is the time to start from. A duplicated item shows two holders at once and the row that made the second; a lost one
  shows who had it last. It reads the whole journal once.
- `game.econ_short('<uuid>')`: an id's short form, to search the raw table for.

Measured with the real indexes (one of them is now a small range index, the rest of the saving is the items) over 200,000 rows each: 564 bytes a row became 394 (30 % less) (the mix of the economy simulation), 588 became
378
(36 % less) (the mix of 100 load bots). An older server still runs on a database with short rows; only its list of Game Master
compensations shows the short texts.

## Sources and sinks

| Category | Kind | When |
| --- | --- | --- |
| `opening` | source | once per realm, at the first boot after the migration: the gold that already existed, per holder |
| `starter` | source | a new character's starting purse, in the creation transaction |
| `loot` | source | a creature's remains with gold, written with the ground row that first holds them |
| `shop_sell` | source | a shop buys an item, paid from its purse (D-03, [SHOP_PURSES.md](SHOP_PURSES.md)): the realm's shops can make at most shops × 150 gold an hour; gold a buyer paid into a purse is handed back, not made |
| `quest` | source | an optional quest's purse, once per character (MP-05-10, [QUESTS.md](QUESTS.md)) |
| `shop_buy` | sink | a purchase |
| `training` | sink | a lesson |
| `repair` | sink | a paid repair at a keeper who works the piece's craft (gold sinks 2026-12-12, [GOLD_SINKS.md](../design/GOLD_SINKS.md)); the price goes into the keeper's purse up to its cap, like a purchase |
| `work_order` | source | a finished crafting work order paid out of the keeper's purse (SBX-3, [WORK_ORDERS.md](../design/WORK_ORDERS.md)); like `shop_sell`, only what the purse holds, so the purse refill stays the only shop gold made; item moves: the pieces handed in, the order, the reward |
| `decay` | sink | remains or a pile rot away with gold still in them |
| `purge` | sink | a deleted character is purged after its recovery window, or its account is deleted, with gold it still held |
| `quarantine` | sink | gold in a stored row that failed the rules was set aside when its character was loaded (MP-02-05, [ITEM_INTEGRITY.md](ITEM_INTEGRITY.md)) |
| `gm_grant` | source | a Game Master's compensation gave gold (MP-09-02, [GAME_MASTER.md](GAME_MASTER.md) "Compensations"); the row names the GM, the role, the reason and the transaction it corrects |
| `gm_event` | source | a Game Master's live event brought it into the world (SBX-8, [GAME_MASTER.md](GAME_MASTER.md) "Live events"): an event chest (op `gm.chest`, naming the GM, the role, the reason and the event, with the request id) or the loot of event creatures an admin raised with their loot (op `loot`, the event and the GM in its detail) |
| `gm_revoke` | sink | a Game Master's compensation took gold back (MP-09-02) |
| `scavenge` | sink | a wandering adventurer loots its own kill's gold off the ground (MP-04-04e, [ADVENTURERS.md](ADVENTURERS.md)): an NPC's purse is not money supply; the gold is back as `loot` when its body falls |
| `note_write` | sink | a bank note written at a bank (UOR-1a, [BANK_NOTES_AND_RUNE_TOMES.md](../design/BANK_NOTES_AND_RUNE_TOMES.md)): its gold leaves the supply into the note |
| `note_cash` | source | a bank note cashed at a bank: the same gold comes back; `auditSupply` reports notes written, cashed, outstanding and held |
| `guild_found` | sink | the gold paid at a bank to found a guild (MP-08c, [GUILDS.md](GUILDS.md)): 5,000, from the bank then the pack, in the same transaction as the new guild row |
| `reconcile` | either | at boot, when the restored ground differs from the journal's ground balance (below) |

Moves between holders change nothing in the supply and have no category: a drop or a take (character ↔ ground), a death
(character → its body), bank deposits and withdrawals (within the character; `detail.pack` / `detail.bank`).

`game.econ_totals` (a view) sums sources and sinks per realm and category; a category's positive and negative rows are shown
apart (a `reconcile` source never hides a `reconcile` sink).

## How rows reach the database

- **A character's rows** (every value command that changed something, and a death) wait in that character's list in memory.
  The character's next item write (`Gateway.saveItems`) takes them at the instant it snapshots the character's items, and
  `Characters.saveInventory` inserts them in its transaction. If that write fails they go back to the front of the list and
  the retry writes them.
- **The ground's own rows** (loot, decay) wait in the realm's list. The next write that carries the realm's ground row takes
  them at the instant it snapshots the ground: the periodic world save (`Living.save`) or a character's write with the ground
  (`Living.capture`). While the ground is held back for a character's retry (`holdGround`), its rows wait too.
- Remains that decay while they are still in transit (their owner's drop or death not yet committed) leave from the owner's
  own list, after the drop or death row, so the owner's write carries both.

## The audit

`GET /api/gm/economy` (Game Master only, audited as `gm.economy_audit`) returns per realm: the number of rows, sources and
sinks by category, `supply` (the sum of `gold`), `exists` (the gold in every character's items, deleted ones until purged,
plus the saved ground row), `drift` (`exists − supply`) and any holder whose gold the journal does not explain
(`holdersOff`). The same check is `auditSupply(db, realm)` in code. Both sides are what the database holds, so the check is
exact at any moment: the ground row and the ground's rows are written together.

At boot (after the ground is restored and audited, before anyone joins) each realm's journal is opened once, and after that
the ground is **reconciled**: world-owned remains not yet saved when the server stopped are lost by design (up to a minute,
MP-02-02), and remains that were already due, or a bad saved item, are dropped on restore, so the journal's ground balance is
set to the ground restored in memory with one `reconcile` row. Characters are never reconciled: their gold and their rows are
written together, so a difference there is a defect and the audit reports it.

Every boot leaves a row that says what the ground held (`reconcile`, or `checkpoint` with gold 0 when nothing differed; `detail.restored`),
and the next boot sums only the ground moves after it (`groundBalance`), so a boot does not slow down as the journal grows (PL-07-01).
A realm's first boot, the Game Master's audit and the backup status still read the whole journal (statement timeout 120 s for the first
two); retention (below) is what bounds those.

Known, bounded cases where `drift` is not 0 until the next boot's reconcile: creature remains left out of a ground row that is
over its size budget (`world.stats.groundUnsaved` counts them), and remains in transit that decay after their owner's write snapshotted them
but before it committed (the decay row then waits for that character's next write, or the next boot's reconcile). Both are counted or reported; neither touches a character's gold.

## Command identity

A journaled command's retry key is kept on its row. When a character comes into the world (after a restart, or after it left),
the gateway reads its retry keys of the last 10 minutes back from the journal: a command sent again with one of them is
answered `saved` (`replay: true`) and never applied twice. Commands are keyed by character and request id (not by session):
a character plays on one connection at a time, and a reconnect may carry a new session.

## Volume and privacy

Equip, unequip, split and merge are not journaled (nothing crosses the character's edge), so a retry of one of those after a
restart is applied again (harmless: each is refused or changes only the order of the backpack).

One row per purchase, sale, lesson, bank move, drop or take, per death, per creature kill with loot, per decay with items, per new
character and per purge. Rows are written in batches with the saves (the world save every 60 s carries the ground's rows).
While the database is down, rows wait in memory with the changes they describe. The journal holds character ids, item ids
and amounts, no account or personal data. Retention: kept in full for the alpha; before launch, a later migration may
aggregate and delete command-only rows (`gold = 0`, no item moved to or from the ground) older than 90 days, replacing the
append-only trigger with one that allows only that.
