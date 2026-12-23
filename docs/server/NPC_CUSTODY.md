# NPC custody: the same item, from a body to an NPC and back

**Status: off by default, and nothing in the server calls it yet.** Scavenging of crafted goods stays off. This is the database
half of the repair for the defect PR #788 shows: an NPC that robs a body keeps a copy without the item's id, and its own body
gets a new item made from the kind and the wear, so a player's marked dagger comes back as a plain one.

Code: `server/src/world/custody.ts`. Tests: `tests/server/npc-custody.test.ts` (real server, disposable PostgreSQL).

## Who holds an item

| Holder | Where |
|---|---|
| a character | its rows in `game.items` |
| the ground (bodies, piles) | the realm's `ground` row in `game.world_state` |
| an NPC | the realm's `npc_custody` row in `game.world_state` (new key, written only by this code) |

The NPC's things have their own row, not the `adventurers` row, for two reasons: an `adventurers` snapshot taken before a take
cannot overwrite them, and today's `adventurers` reader drops any item that has an id. No table, column, migration or existing
row format changes. A server that does not know the key leaves the row alone.

## The two moves

Each is one transaction: the owner row (`assertOwner`, the realm's epoch), then `ground`, then `npc_custody`, both locked; the
checks; both rows written; the receipt. The record moves whole: id, kind, quantity and every property.

- `take`: one item off a body (a character's, an NPC's or a creature's; never a pile, ship or chest; never gold). `seen` is
  `revisionOf(body)` when the NPC decided; a body that has changed since is refused. `permit` is asked inside the transaction.
- `drop`: all the NPC holds onto its own body. It works with the feature off, so turning it off strands nothing.

The receipt is the journal row whose `tx_id` is the operation's id (`npc_take`, `npc_drop`): no gold, no category, one holder to
another. A retry with the same id gets the first answer back; the same id with another intent is refused.

`npcRights` holds the protections: in reach; a Greenhand's belongings and kills never; an innocent's body inside its loot rights
is a crime that only an outlaw commits, never under a guard's eyes. The caller records the crime **after** a take that is not a
replay. Today `Adventurers.take` calls `robbing` before `loot`, so an outlaw can turn grey for a take that then finds nothing.

`audit` is for boot: an item both on the ground and with an NPC stays with the NPC (a ground row captured before the take was
written after it). One that a character also holds is reported and left alone.

## Before it can be turned on

These need `world.ts` and `gateway.ts` (which open PR #772 is changing), so they are the next slice:

1. **World.** `advLoot` and `outlawRobs` ask for a take; the item leaves the body in memory at once and is noted in
   `World.taken` under `npc:<id>`, so every other snapshot of the ground still shows it until the take commits. `folkDied` drops
   what is held instead of making new items. `advReclaim` (an NPC back at its own body) takes by the same path.
2. **Queue.** Both moves run in the gateway's save queue. The world save updates the owner row last, so a move outside the queue
   could deadlock with it. The body must be in the saved ground row first: a fresh body can be up to a minute ahead of it.
3. **Characters.** An item write that brings something from the ground calls `assertFree` in its transaction.
4. **Boot.** `audit` beside `auditGround`, before anyone joins, and what each NPC holds read back into its pack weight.
5. **Town.** `sellAll` must not see what is held. Whether an outlaw may ever fence a player's item is the owner's call.
6. **Old packs.** What NPCs already carry has no id and stays as it is; no id is invented for it.
7. Then the conservation harness with real kills, the 200-client load and the 1, 7 and 30 day economy runs on that candidate.
