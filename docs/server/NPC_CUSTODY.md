# NPC custody: the same item, from a body to an NPC and back

**Status: wired into the running server, off by default (`NPC_CUSTODY`).** It repairs the defect PR #788 shows: an NPC that robs a
body keeps a copy without the item's id, and its own body gets a new item made from the kind and the wear, so a player's marked
dagger comes back as a plain one. With it off, that is still what happens.

Code: `server/src/world/custody.ts` (the database), `server/src/world/npchold.ts` (the world's memory), `Gateway.npcWrite` (the
queue). Tests: `tests/server/npc-custody.test.ts` (the transaction), `tests/server/npc-custody-live.test.ts` (Mott on the real
server, on and off), `npm run test:conservation -- --outlaws`.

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
  An item that is also somewhere else stays held, for a person to decide; the others are laid down without it.

The receipt is the journal row whose `tx_id` is the operation's id (`npc_take`, `npc_drop`): no gold, no category, one holder to
another. A retry with the same id gets the first answer back; the same id with another intent is refused.

`npcRights` holds the protections: in reach; a Greenhand's belongings and kills never; an innocent's body inside its loot rights
is a crime that only an outlaw commits, never under a guard's eyes. The caller records the crime **after** a take that is not a
replay. Today `Adventurers.take` calls `robbing` before `loot`, so an outlaw can turn grey for a take that then finds nothing.

`audit` is for boot: an item both on the ground and with an NPC stays with the NPC (a ground row captured before the take was
written after it). One that a character also holds is reported and left alone.

## In the running server

- **What is kept as itself** (`NpcHold.keeps`): a single thing off a character's body, one an NPC held before (`kp` on its body's
  ground row), or one with a maker. Gold, supplies and stacks are counted, not told apart, and go the old way, as does the kit an
  NPC was made with.
- **A take.** The item leaves the body in memory at once and waits in `World.taken`, so every other ground snapshot still shows it
  where it lay. The NPC carries its weight. `sellAll` never sees it.
- **A death.** What it holds lies on its body in `World.settling`: nobody takes it until the drop has committed. The body does not
  decay before that. `advReclaim` takes it back the same way.
- **The write.** `Gateway.npcWrite` runs in the save queue under the realm's key. One transaction writes the ground as it is now and
  then all the moves that wait, in order. A refused move goes back where it was and is logged.
- **A failed write** leaves the moves waiting, with the same operation ids, for the next retry. If the answer was lost, the database
  is asked whether it committed. While it cannot say, no other write may carry the ground.
- **The crime** comes from the receipt. Goods without an id are taken at once, so their crime comes at once; one search is one crime.
- **A character's item write** that brings something from the ground calls `assertFree` in its transaction.
- **Boot.** The audit runs whether it is on or off, and what each NPC holds is read back. An NPC that is a ghost at a crash keeps
  what it holds until its next death.

## What still stands before it is turned on

1. Decided (Asmax, 2026-12-23: "No outlaws not selling items"): an outlaw never sells an item it took from a player. It carries it until it dies, up to 30 things.
2. What NPCs already carry has no id and stays as it is; no id is invented for it.
3. An NPC taken out of the game's data while it holds something keeps it in the row, out of reach. Empty the row first.
4. Raiders on the merchant's road (`raiderTakes`) carry goods off as before.
