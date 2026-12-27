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
   another character must search for itself. A search finds hidden creatures (`mons`), hidden characters (`people`) and
   snares (`snares`) too.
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

## Snares (snare kits)

The offline rules (`src/game.js` `ABIL.trap`, `TASKS.trap`, `worldTick`, `untrapUse`) with every number from `SF.TRAP`, in
`server/src/world/snares.ts` and the snare section of `world.ts`:

1. **Setting**: `chest { op: 'snare' }` (Set snare on the Abilities page or a hotbar slot) with a snare kit in the pack: 1.5 s standing
   still (`job: 'snare'`), then the kit is spent (journal `snare.set`, saved at once) and `chest { k: 'snared' }`. Two at a time per
   character, 4 m from any other snare, never on a ship's deck. It arms after a second and lasts 3 minutes. It is not saved, and it
   goes when its setter leaves the world.
2. **Seeing**: `chest { k: 'snares', list: [{ id, x, y, mine? }] }` is what a page draws: your own and your party's (`mine`), and the
   ones you have found with Detecting Hidden or Unveil (power 40). Nobody else is told of a snare.
3. **Springing**: the first creature (not a tame one, not a summons) within 0.7 m or other living character within 0.6 m springs it, once:
   6 damage and 2 s of slowed steps (`combat { k: 'trap', how: 'snare', x, y, t, dmg, slow }` to everyone in view). It never springs
   on its setter or their party, nor either way with a Greenhand.
4. **The law**: on another character it is the setter's attack, as a rune trap is: a crime against an innocent, counted for a murder
   report, and the guards answer in town.
5. **Disarming**: `chest { op: 'unsnare', id }` (Remove Trap or Interact beside one you have found) needs 50 real Lockpicking and 50 real
   Detecting Hidden, shares Remove Trap's ten seconds and takes 1.5 s. A success gives an iron shard (journal `snare.disarm`); a failure
   springs it on the disarmer three times in ten, and then nobody is blamed.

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

## Fixtures (MP-05-09d)

Gilt Maw's hoard piles, Sorrowstone's tombs and mourning shrines, Wyrmhold's captives' cages and offering bowls. The offline
rules are `src/giltmaw.js` (`gmInteract`, `gmTake`, `gmTick`), `src/sorrowstone.js` (`srInteract`, `srRob`, `srPray`, `srTick`)
and `src/wyrmhold.js` (`whInteract`, `whFree`, `whTake`, `whTick`). Server code: `server/src/world/fixtures.ts` (the pure rules)
and the fixture section of `world.ts`.

**Data.** `resources.json` `fixtures`: `list` is every fixture as `[kind, x, y, zone]` (kind `hoard`, `tomb`, `shrine`, `cage`,
`bowl`), in the order GMW.hoards, SRS.tombs, SRS.shrines, WHS.captives, WHS.bowls (the page builds the same list, so an index means
the same fixture on both sides); `levels` is each level's gold range and what wakes (`wake`) or answers the alarm (`alarm: [type,
n]`); `goods` and `rare` are the grave goods (SR_GOODS, SR_RARE), `thanks` the captives' gifts (WH_THANKS). `population.json`
gets one spawner per creature a fixture can call (`fx:x,y:type`, `max: 0`, like a mimic's), and the `bound_daemon` species.

**Use.** `fixture { i }` within the kind's reach (hoard 1.8 m, tomb 2, shrine and cage 1.9, bowl 1.7, a little more for lag).

1. A pile, a tomb, a cage or a bowl pays as one command (MP-01-04): gold, and a tomb's or a cage's goods, go into the backpack,
   journaled on the character as a `loot` source (`fixture.<kind>`) and saved at once. Goods the pack cannot hold lie in a pile
   at the fixture (a `loot` source on the ground), as offline `give` drops them. The user gets `fixture { k: 'took', i, gold,
   goods, left, warn?, curse?, mourn? }`.
2. Gold: a pile and a tomb pay the level's range, a cage too, a bowl 120-260 + 40 per level below the first. A tomb adds one of
   the grave goods and at most one rare piece; a cage one of the thanks.
3. What it calls, on the user (state `stalk`, everyone in view sees `combat { k: 'fixture', i, kind, by, woke: [[nid, type]] }`):
   a pile wakes the level's creature 35 % of the time on the first level, else 45 %, 1.4 m away; a tomb raises its sleeper as
   often; a cage's alarm brings the level's Tithe (one or two); a bowl brings a bound daemon that is pulled back after 45 s
   (`combat { k: 'banished', t }`).
4. Greed and shame are each character's own, per level, and live (not saved). The third pile on a level warns, every pile after
   it poisons the taker (the Maw's venom, 2 on the first level, else 3); greed on a level is forgiven when all its piles are back.
   The second tomb warns, every tomb after it brings a pale wraith.
5. A lit shrine fills health, mana and stamina, cures poison and forgives the level's shame (`fixture { k: 'prayed', i, was }`).
6. A used fixture is used for the realm (`fixture { k: 'state', i, used }` to everyone in it; the welcome and a resync carry
   `fixtures: [i, …]`); using it again answers `fixture { k: 'empty', i, msg }` with the offline line. It comes back after the
   offline time (pile and bowl 20 min, tomb and cage 25 min, shrine 15 min) once nobody is within 10 m.

Which fixtures are used is saved with the realm (the living system `fixtures`: index, place and the wall time it comes back), and a
reward and its mark are one transaction: the claimer's item write carries the row (`server/src/world/claims.ts`), every other write
still has it unused until then. A called creature is not
brought back by a restart: its spawner holds none (max 0), so its saved row is dropped. Counters in `/api/ready`:
world `fixturesUsed`, `fixturesBack`, `fixturesWoke`.

## Summons (MP-05-09e)

The bosses and the Tithe's casters call help online as offline (src/giltmaw.js `gmTick`, src/sorrowstone.js `srTick`,
src/wyrmhold.js `whTick`). The rules are in `server/src/world/summons.ts`; `World.summonStep` applies them once a second.

| Summoner | When | What |
|---|---|---|
| False King | at half his life, once | two reflections step out of him, gone after 40 s |
| Gilded Wyrm | at half its life, once | three of its brood beside it, gone after 45 s |
| Lich of Sorrowstone | at two thirds, and at one third | two risen knights at its sarcophagi each time (`summons.risen`, two to a stage), gone after 60 s |
| Archdaemon | at two thirds | the flood: its hall's six pools (`summons.pools`) burn anyone standing in one, 12 a second for 40 s |
| Archdaemon | at one third | two bound daemons beside the altar (`summons.altar`), gone after 45 s |
| Tithe-priest, High Priest | fighting a character within 10 m, then every 40 s | one bound daemon beside it, gone after 45 s |

- A blow that takes a boss past two stages at once calls both, in order. Each stage is called once for that creature.
- The called come from one spawner per kind that never fills by itself (`sm:kings_reflection`, `sm:wyrm_brood`, `sm:risen_knight`, `sm:bound_daemon`,
  max 0, exported with the population): they carry nothing, stalk the summoner's target and are pulled back with
  `combat { k: 'banished', t }`. A restart does not bring them back.
- Events to everyone near: `combat { k: 'summon', a, kind, stage, say, woke: [[nid, type], …] }` (the overhead line and the
  offline journal line on the client). The flood is the realm's: everyone within view of the altar is told once,
  `combat { k: 'flood', left }`, and the pools show; a character in a pool gets `combat { k: 'burn', t, dmg }` each second.
- Where the risen rise, the altar and the pools are exported from the build (`resources.json` `summons`, `src/online.js`
  `onSummonSource`).

Counters in `/api/ready`: world `summoned`, `floods`, `floodBurns`.

## Treasure maps (MP-05-09f)

The offline rules (`src/game.js` `newTreasureMap`, `ITEM_SKILL.decode`, `digUse`, `treasureUp`, `treasureLoot`; `src/skills.js`
`SK.TMAP_*`), kept by the server. Pure parts in `server/src/world/treasure.ts`, applied by `World` (`decodeMap`, `beginDig` / `digStep`).

| Where a map comes from | Chance | Level |
| --- | --- | --- |
| a creature of difficulty 75 or more | 15 in 100 | 1-3 |
| a boss | always | 4 or 5 |
| a third-tier chest | 20 in 100 | 1-2 |
| a dug treasure chest | 30 in 100 | one up, at most 5 |

- A map is the item `tmap` with `{ level, seed, tx, ty }`. The server picks the spot when it makes the map, from the map's own seed
  (`treasure.ts` `mapSpot` / `spotFault`, the same rules as offline `game.js` `tmapSpot` / `tmapFault`): ground a character may stand
  on, not protected town ground, not a stair, not a doorway, not inside a dungeon level (`resources.json` `pockets`), not on a
  house's floor, and ground that joins at least `ROOM` (1,000) walkable tiles. That last rule (QA-025, #506) keeps maps off the
  world's sealed cliff plateaus and islets (the largest is 318 tiles; the smallest town ground 8,518): before it, about 1 map in 1,000
  pointed where nobody could walk. When 400 tries miss, every tile is scanned from a start the same stream picks, so a spot is found
  whenever one exists; if none does, no map is made (no longer the unchecked 300, 300). Swept with `tools/qa/treasure_sweep.ts`
  (server) and `tools/qa/treasure_sweep_offline.py` (the built game): 500,000 maps each, every one good, both sides the same spot.
- **Decode**: `item { op: 'decode', item }`. Needs a mapmaker's pen in the backpack and Cartography at least the level's floor
  (`SK.tmapWindow`: -3, 41, 51, 61, 70, each a 60-point window). Cartography is checked and learned. A success marks the map
  `decoded` (saved at once) and the decoder hears `chest { k: 'decoded', item, x, y, lvl, msg }`; the page pins the spot. A failure
  is `chest { k: 'decoded', item, fail: true, msg }` and leaves the map as it was.
- **Dig**: `item { op: 'dig', item? }` within 3 m of a decoded, undug map's spot (the one named, else the first), with a pickaxe in
  the backpack or in hand. The digging is `chest { k: 'pick', job: 'dig', dur: 3 }`, 3 s standing still (moving or another task ends
  it: `chest { k: 'stop' }`). Then, as offline (`game.js` `TASKS.dig`), Mining is checked against the level's window
  (`SK.digWindow`: 0-50 at level 1 up to 60-110 at level 5; #506): a failure finds nothing yet, leaves the map undug and says
  "Keep digging" (`chest { k: 'stop', reason }`). On a success the map is `dug` (saved at once), a locked chest stands on the spot (tier 2 from level 3, tier 1
  below; trap 30 / 45 / 60 / 75 / 90 by level) and the level's guardians (`SK.TMAP_GUARDS`, skeletons up to an earth elemental) rise
  beside it and go for the digger. The digger hears `chest { k: 'dug', item, x, y, lvl }`; everyone near sees
  `combat { k: 'treasure', x, y, lvl, by, woke: [[nid, type], …] }`; the chest tile reaches the whole realm as `tiles`.
- The dug chest is a chest like the others: Detecting Hidden finds its trap, Remove Trap disarms it, a lockpick opens it, an armed
  trap fires on the opener. Its loot (`treasureLoot`) is the tier's chest loot, the level's gold (`SK.TMAP_GOLD`), one piece of
  good gear per level (worn 70-100 %, a hidden magic property 8 times in 10, up to the level) and 30 times in 100 a map one level up.
  It lies in the open chest for 10 minutes as any chest's; when that decays the chest is gone for good (it never relocks).
- The guardians come from one spawner per kind that never fills by itself (`tm:skeleton`, `tm:orc`, `tm:troll`,
  `tm:earth_elemental`, max 0, exported with the population). A restart does not bring them back.
- **Through a restart**: the realm's dug chests are the world system `treasure` (one row in `game.world_state`, no migration),
  `[x, y, level, trap, opened]`, restored before the ground. A shut chest comes back shut with its trap. An opened one comes back only
  together with its open loot (ground kind `h`); if that loot did not come back, the chest is removed on the first tick, so the same
  treasure is never rolled twice. The dig is one write (QA-024, #506): the map's dug mark, the ground and the `treasure` row go in
  the same transaction (every write that carries the ground carries the dug chests too, and a held ground holds them as well), so
  a crash or a failed write leaves either an undug map and no chest or a dug map and its one chest
  (`tests/server/treasure-crash.test.ts`).
- **When the ground changes** (QA-026, #506): a decoded map whose spot no longer keeps the rules (a house built over it since) points
  at the nearest spot that does when its holder digs or reads it again (`chest { k: 'decoded', moved: true, x, y, msg }`; the page
  pins the new spot); nothing is dug in a house. A house is not placed over a dug chest (`occupied`). A restored chest that can no
  longer stand where it was (`chestFault`: water, a wall, a stair, a doorway) moves to the nearest good spot within 200 m with its
  level and trap, and is counted as `moved` in the restore note; town ground, a dungeon level or an islet leave a chest where it is
  (a wreck's chest comes ashore beside its angler, wherever that is). Offline `treasureLoad` does the same.
- What the server never takes from the page: the spot, the level, the chest, the loot.

Counters in `/api/ready`: world `mapsDropped`, `mapsDecoded`, `treasuresDug`.

## Blood channels (MP-05-09g)

Wyrmhold's blood channels (src/wyrmhold.js `WHS.channels`: six on the Slaughter Pits, wh3, and four on wh4) slow anyone wading
through them, as offline: the pace drops by `SF.TRAP.slow` (a quarter) while the character stands in one.

- Exported by `tools/export-world.py` as `server/data/resources.json` `wades`, boxes `[x0, y0, x1, y1]` (src/online.js
  `onWadeSource`); the export fails if they are missing or malformed.
- The server sets them on the ground (`shared/collision.js setWades`, shared by every realm's view) and sends them in the welcome
  (`world.wades`); the client sets the same list on its prediction world. The slow lives inside `shared/movement.js step`
  (`MV.WADE`, `COL.wadeAt`), so the server, the prediction and its replay slow on exactly the same steps.
- Not in the world's hash: wades never block anything.
- Offline the slow lingers 0.3 s after you step out (`P.slowUntil`); online it ends on the step you leave the channel, so the
  movement step needs no extra state.
- Creatures are not slowed, as offline (whTick slows only the player).

Spell resistance for creatures' magic bolts (a boss's `ranged2.magic` bolt, a lich's) came with MP-05-06: Resisting Spells halves
them and learns from them (`server/src/world/magic.ts creatureSpell`, tests in `tests/server/unit/magic.test.ts`).

## Not online yet (MP-05-09g)

- Hiding being revealed by decoding a map (offline `useAbilityReveal`): done with MP-05-08a ([STEALTH.md](STEALTH.md)).

Tests: `tests/server/unit/chests.test.ts`, `tests/server/unit/chest-traps.test.ts` (MP-05-09c), `tests/server/unit/fixtures.test.ts`
(MP-05-09d), `tests/server/unit/summons.test.ts` (MP-05-09e), `tests/server/unit/treasure.test.ts` (MP-05-09f),
`tests/server/unit/wades.test.ts` (MP-05-09g).
