# Dungeon devices online (MP-05-09b, first group)

The world's chests, their traps, Liar's Keep's mimics and its reveal levers are the server's. The rules are the offline
game's: `src/game.js` (`placeChest`, `chestTrapRoll`, `interactExtra`, the `lock` task, `liftLid`, `chestLoot`,
`springChestTrap`, `chestRelock`) and `src/liarskeep.js` (`lkInteract`, `lkSpring`, `lkTick`). Server code:
`server/src/world/chests.ts` (the pure rules) and the dungeon-device section of `server/src/world/world.ts`.

## Data

`tools/export-world.py` exports from the build, into `server/data/resources.json`:

- `chests`: every chest the world makes, `[x, y, tier, trapMin, mimic]`, sorted. A dug treasure chest is not one of them.
  `trapMin` is a dungeon's floor for its chests' traps (Gilt Maw 40 + 15 × grade, Sorrowstone 50 + 15 × grade, Wyrmhold
  55 + 15 × grade). The traps themselves are rolled by the server (they are rolled on the game's shared stream offline, so
  they are not part of the world's fixed shape).
- `devices`: the chest and floor tile numbers (`CH`, `CF`), Liar's Keep's `levers` `[x, y, zone]` and `walls` (the false
  walls) `[zone, x, y]`.

`server/data/population.json` gets one spawner per mimic (`mimic:x,y`, `max: 0`, so it never fills by itself) and the
`mimic` species.

## Chests

1. A character beside a chest (2 m, a little more for lag) sends `chest { op: 'open', x, y }`.
2. An open chest is looked into like remains (`remains { nid, full, items, open: true, chest: true }`).
3. A locked chest needs a lockpick in the backpack (refused: "A locked chest (difficulty N). You need lockpicks.").
   The pick takes `SF.LOCK_TIME` (2 s) standing still (`chest { k: 'pick', x, y, dur }`; moving, `chest { op: 'stop' }`,
   death or a stairway ends it with `chest { k: 'stop', reason? }`).
4. When the time is up the pick is checked again (same chest, still locked, in reach, a pick still in the pack) and
   resolved as one command (MP-01-04): Lockpicking is checked in `SK.lockWindow(SF.CHEST_DIFF[tier])` and learned; a failed
   pick breaks the lockpick three times in ten (journal `chest.pick`, saved at once).
5. A picked lock lifts the lid (`chest { k: 'picked' }`): the loot (`chestLoot`: gold, bandages, reagents, bars, lockpicks,
   draughts, bell shards, now and then a piece of gear with a hidden magic property) lies in remains at the chest for
   10 minutes (`actor.enter` kind `remains` with `chest: true`; the client draws the chest, not remains). It is a `loot`
   source in the economy journal, written with the ground row, like a creature's loot. Anyone beside it can reopen it and
   take from it with `item take` / `takeall`.
6. An armed trap fires on the picker before the loot shows (`combat { k: 'trap', x, y, t, how, dmg? }` to everyone in
   view): half the time an explosion of trap / 4 damage, else a poison needle (poison 3 from a trap of 70 up, else 2). The
   trap is spent. A trap that kills the picker shows the ghost nothing; the loot stays in the chest.
7. When the loot's remains decay (a recorded sink of what is left), the chest relocks with a new trap roll, never below its
   dungeon's floor. Offline the floor now holds through a relock too (it was lost at the first relock).

An open chest goes through a server restart with the ground (`game.world_state` row `ground`, kind `h`, with the chest's
tile in `ch`); a row naming a chest the world does not have, or one already open, is dropped and counted.

## Mimics

Trying a mimic chest wakes it at once, unless the character found it with Detecting Hidden: then the first try only warns
(`chest { k: 'breathes', x, y }`, "Something under that lid breathes…") and a second try within 6 s or later wakes it. The chest's tile becomes floor for the realm (`tiles { set }`), a mimic stands where it stood and goes for
whoever woke it (`combat { k: 'mimic', x, y, t, by }`). Its chest comes back 15 minutes later, once the mimic is dead or gone
and nobody is within 8 m. A woken mimic is a creature of its spawner: its loot is a creature's.

## Detecting Hidden and Remove Trap (MP-05-09c)

The offline rules (`src/game.js` `ABIL.detect` → `TASKS.search`, `untrapUse` → `TASKS.disarm`, `src/liarskeep.js`
`lkInteract`), in `server/src/world/chests.ts` (`trapPower`, `CHEST`) and the chest section of `world.ts`:

1. **Search**: `chest { op: 'search' }` (Detect Hidden on the Abilities or Skills page, or a hotbar slot). 10 s apart
   ("Detect Hidden is not ready (N s)."), `SF.SEARCH.wind` (0.8 s) standing still (`chest { k: 'pick', job: 'search', x, y,
   dur }`). Detecting Hidden is checked in 0-100 and learned, as one command (saved). On a success every chest trap and every
   mimic within `SK.detectRadius(skill)` whose power the skill beats (`SK.detectBeats`) is found: `chest { k: 'found', ok, r,
   list: [[x, y, power, mimic?], …] }`. A mimic's power is 45 (as Liar's Keep gives it). What a character found is its own:
   another character must search for itself. Hidden creatures and snares are not online, so a search finds only chests.
2. **A found trap** on a locked chest, with no lockpick: "A locked and trapped chest (trap N). Remove Trap, then pick the lock."
3. **Remove Trap**: `chest { op: 'untrap', x, y }` beside the chest. Needs 50 real Lockpicking and 50 real Detecting Hidden;
   10 s apart (given back when there is no trap at all, as offline); the character must have found the trap ("You see no trap
   on this chest. (Detecting Hidden may find one.)"). Two seconds standing still (`job: 'disarm'`), then the same chest must
   still be trapped, shut and in reach (SF-QA-027). Remove Trap is checked in `SK.trapWindow(power)` and learned: a success
   clears the trap (`chest { k: 'disarmed', x, y }`); a failure springs it on the disarmer three times in ten (the same blast
   or needle as on opening, seen by everyone in view), else "You fail to safely remove the trap." and the trap stays.
4. A sprung, disarmed or relocked trap is forgotten by everyone: the next one must be found again.
5. A found mimic cannot be disarmed ("That is no trap you can disarm. Something under that lid breathes."). Offline its 45
   could be "disarmed" and it still woke; online it is refused.

The Lockpicking ability button works on the chest beside you as Interact does. Tinker's lockboxes and practice trap boxes
are not online. Counters in `/api/ready`: world `searches`, `trapsFound`, `trapsDisarmed`.

## Levers

`lever { i }` (an index into `devices.levers`) within 1.8 m (a little more for lag) opens the lever's zone's false walls for
the whole realm: `tiles { set }` to everyone in the realm and `combat { k: 'lever', i, zone, by }` to those in view. A thrown
lever answers "The lever is thrown. The false wall stands open." Like doors, levers are live state and are not saved: after
a restart the false walls stand again.

## Tiles

What a device changed in a realm's ground is the realm's own: `shared/collision.js setTile` on the realm's view
(`COL.view`), so characters and creatures walk on it alike, while the ground itself and the world hash never change. The
welcome and a resync snapshot carry `tiles: [[x, y, t], …]`; the client applies the same list to its prediction world and its
own map (`src/online.js owTiles`).

## Not online yet (MP-05-09c)

- Treasure maps from third-tier chests and bosses (and digging).
- The other dungeon devices: Gilt Maw's hoards, Sorrowstone's tombs and mourning shrines, Wyrmhold's captives and Tithe
  casters.
- Spell resistance for creatures' magic bolts (with MP-05-06).

Tests: `tests/server/unit/chests.test.ts`, `tests/server/unit/chest-traps.test.ts` (MP-05-09c).
