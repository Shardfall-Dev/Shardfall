# Durable death and looting by others (MP-07-01)

Backlog task MP-07-01 ([MP_BACKLOG.md](MP_BACKLOG.md)), P0 before PvP. The PvP law is [PVP_LAW.md](../design/PVP_LAW.md);
the ground and the item writes are [ITEMS.md](ITEMS.md) and [CONSERVATION.md](CONSERVATION.md).

## What is written, and when

| Event | Written | With |
| --- | --- | --- |
| A death away from protected ground | at once, one transaction | the character's items (what is left), its ghost and health, the realm's ground row with the body and everything on it, the journal's `death` row |
| A take from a body (anyone's: full loot) | at once, one transaction | the taker's items, the ground row without the item, the taker's **law row** (the looting crime of an innocent's fresh body) |
| A murder report from the ghost | at once (new) | the killer's items write, which now carries its **law row** (the count) |
| A crime by a blow, a spell, a pet, a theft caught in the act, a blow at Tobin or Hale; a murder count for killing Tobin or Hale | at once (new) | the offender's items write and its law row |
| Position, stamina, the hotbar, pets, the Greenhand clock | every 30 s, on leaving, at shutdown | (unchanged) |

Before MP-07-01 the criminal flag and the murder counts went to the database only with the 30 s position save, so a crash in
the half minute after a kill, a report or a theft forgot them: a killer could come back blue with no count. Now the items write
(`Characters.saveInventory`, and `saveTrade` for a trade or a theft between characters) also writes `game.characters.law`
(`Progress.law`, from `World.lawRow`), and the world asks for that write as soon as the law changes something worth keeping
(`World.lawSaveNow`). All writes of a character go through the one save queue and are snapshotted when their turn comes, so a
later write never lands an older law row.

## The crash tests

`tests/server/kill-loot.test.ts`, on the real server and PostgreSQL, with the in-process stand-in for `kill -9` (the world,
its saves and the sockets stop without the shutdown save; the next process takes the realm):

1. A character strikes another down with real swings on open ground (both veterans, so full loot), the ghost reports the murder,
   a third character takes an item from the fresh body; then the crash, before any position save. After the restart: the
   victim is a ghost, the body is saved with the belongings, the looted item is with the looter and not on the body, every one
   of the victim's items is in exactly one place, the killer's crime and murder count and the looter's crime are in the
   database, and the killer comes back grey with one count.
2. A looter's take whose write fails (an injected trigger), a world save meanwhile, then the crash: the item is back on the body,
   never with the looter, and every item id is in one place.

Without the law row in the items write, test 1 fails on the killer's crime. The owner-side cases (a death, the owner taking
back its own belongings, a death whose write failed) are in `tests/server/ground.test.ts` and `tests/server/ack-commit.test.ts`;
the random workloads with a real SIGKILL in `tests/server/conservation.test.ts`.

## Still open

- A COMMIT whose answer was lost is treated as failed (the MP-02-06 security review), for takes and deaths too; looking up the
  write's journal row would settle it exactly.
- A ghost's list of murderers it may still report is not saved: after a crash before the report, the report is gone.
