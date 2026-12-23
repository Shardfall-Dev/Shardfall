# Living wilderness stage 1 — character inventory custody

## Transaction boundary

The server persists a character inventory as a complete snapshot. A single-character write owns that character's existing rows. A joint trade or theft write owns exactly its two participants' rows. The [realm fence](adr/ADR-0001-realm-write-fencing.md), character checks and ordered locks precede replacement. The gateway still owns request ordering and [confirmation after commit](adr/ADR-0002-ack-after-commit.md).

Previously an incoming UUID conflict reassigned the row even if it belonged to a character outside the write. A test supplying stale data directly to the save service reproduced this. It does not show that a game client can submit such a snapshot.

The service now removes both old inventories together in a joint write, then inserts both replacements inside the same PostgreSQL transaction. This permits the receiver to be written first. The game.items primary key rejects any UUID held by an outsider or repeated across the replacements. The failure rolls back the replacements, progress, associated writes and journal entries together. Replaying a committed snapshot with the same journal transaction ID still records it once.

An unexpected items_pkey violation is logged as `item custody conflict` with the item and the characters, on every retry, and warrants investigation: that character's progress is not saved until it is resolved. Preserve the affected data, compare the persisted holders and pending saves, and inspect the transaction IDs. Never fix a collision by stamping a new UUID, deleting the other holder's record or confirming a failed write. A genuinely inconsistent snapshot can keep failing in the existing retry queue. Do not retry an old snapshot as a new transfer.

## Scope and evidence

Run `node --import tsx --test tests/server/item-custody.test.ts` with the [local integration stack](LOCAL_DEVELOPMENT.md). The tests use disposable databases and cover an unrelated holder, a duplicate destination, rollback, reverse-order replay, a stale former owner and two simultaneous claims. Also exercise trade, craft-crash, ground, kill-loot, fence, save-order, save-lanes and ack-commit.

The stable identity here is game.items.id, the server sid. Snapshot replacement already recreates physical rows. Do not infer the original crafting time or a monotonic ownership revision from created_at or state_version. Journal tx_id deduplicates entries, not arbitrary future requests with different intent. This guard cannot detect a UUID copied from a JSON holder or a stale snapshot that omits an item. It does not authorize NPC acquisition.

Before expanding custody, reconcile the other stores and cover every writer with durable transfer receipts. In particular, the current craft command journals the output before inventory stamping and an adventurer's pack strips sid. Do not infer authorship from matching names or item types. No schema or save-format change is required for this guard. Removing it would restore the unsafe reassignment behaviour. Keep the guard during investigation and roll forward with verified snapshots.
