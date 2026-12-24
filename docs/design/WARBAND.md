# The warband: a realm event that gathers players

Online only. **Off by default**: the server setting `WARBAND=on` turns it on. The owner decides when (his ask, 2026-12-24: "something big that
happens in the realm and pulls players together"). Rules and numbers `shared/warband.js` (`SF_WARBAND`), server `server/src/world/warband.ts`,
drawing `src/warband.js`.

## How it plays

1. **Muster, 10 minutes.** A band gathers round its banner in the wild. Everyone gets a line, the town criers call it, and the map shows the
   banner, the road it will take and the town it is after. The map's Nearby list has a row for it.
2. **March.** It walks its road at 1 m a second and halts when somebody fights it, so it can be broken anywhere on the way.
3. **Stand, 15 minutes.** It camps before the town's fields. It never enters protected ground, so shops, banks and quest givers go on as usual.
4. **The chief.** Once enough raiders have fallen the chief comes out. When the chief dies the band is broken.
5. **The hoard.** Everyone who did enough gets a share of their own in the bank. A band nobody breaks goes home unbeaten.

The next one musters 1 h 40 to 2 h 20 after the last ended, and waits while fewer than two living characters are in the realm.

| Band | Raiders | Chief | Marches on |
|---|---|---|---|
| the Kragmaw host | orcs, orcish mages, orc captains | Ghrusk Cinderjaw | Southwatch, Vespar |
| the Trollgate hungerers | ogres, trolls, ettins (half as many) | Gorrel Twicecrowned | Mynoc, Brackenwold |
| the Scalemire spears | lizardmen | Issrik Mudcrown | Southwatch |

The names are new proposals, not yet in the lore bible; the owner can rename them. Chiefs are existing creatures scaled, tinted and given the
boss flag. No new art was made.

## Two players or fifty

Everything follows the number of characters who struck, or healed someone fighting, in the last 150 seconds.

| Fighters | Raiders at once | Raiders to break | Chief's health |
|---|---|---|---|
| 2 | 6 | 14 | 850 |
| 10 | 15 | 46 | 3,650 |
| 50 | 44 | 150 | 17,650 |

## Fair shares

- Harm dealt counts one for one, wounds closed count one for one, blows taken count half. 80 points earn a share. The last blow earns nothing extra.
- Every share is the same roll of the same table, separately for each player. One share per account.
- The table is the ores and rare finds of the altar chiefs at about a fifth of their chance, with 160 to 240 gold. The chief itself carries nothing.
- A share is owed for 7 days to a player who has left, and paid once, crash safe, through the claims table.

## What it keeps to

- No road or camp within 350 m of Abeerdoom or on protected ground; a test walks all five roads.
- The raiders exist only while somebody is within about 56 m. Otherwise the band is a number moving on a road.
- State is one row (`warband`) of the realm's world state: the phase, place, fallen, chief's health, credit and debts come back after a
  restart. After more than 15 minutes down, the band has gone home.
- The tick job runs through `World.guard`, once a second in a phase of its own.

## Measured (2026-12-24, in process, no network or database)

**Server tick, 200 characters**, average ms a tick, two runs each on two cores:

| | ms |
|---|---|
| `main` v0.331 | 12.9, 12.8 |
| this branch, switched off | 10.0, 11.1 |
| on, band abroad, nobody near it | 11.3, 10.8 |
| on, 50 characters crowded together, no band | 9.4, 9.9 |
| on, the same 50 fighting 44 raiders | 11.9, 11.8 |

`main` ran first on a busier machine, so the first two rows show no added cost, not a gain. A full fight adds about 2.2 ms while it lasts. The budget is 50 ms.

**Gold.** A fighter earns 258 to 398 gold in the whole event, share and raiders' purses together, against about 2,430 gold in an hour of ordinary
hunting. With 100 online and 50 attending each time it is about 2.3 % of the gold made, and those players would otherwise have been hunting.
Shop prices are untouched.

**Real blows.** Simulated sword fighters who heal with bandages, walk straight at the nearest raider and use no tactics. A fallen one came back after two minutes.

| Fighters | Band | Minutes | Deaths |
|---|---|---|---|
| 2 grandmasters in plate | each of the three | 2.3 to 4.0 | 0 |
| 2 at skill 70 in chain | each of the three | 11.5 to 12.1 | 5 to 8 |
| 10 at skill 80 in chain | each of the three | 2.6 to 7.6 | 3 to 22 |
| 50 at skill 75 in chain | the Kragmaw host | 14.1 | 90 |

Every one of these was won. It is a dangerous fight for middling characters, and death is full loot there. To soften it, lower `alive` and `ranks` in `WB.CFG`.

## Tests

`tests/server/unit/warband.test.ts` (roads, sizes, shares, restart) and `tests/server/warband.test.ts` (real server and PostgreSQL: a crash with a band
abroad, a share paid once, also to someone who was away).

## Still open

- Real people fighting it, and the 200-client gate on the hosted realm.
- Offline has no warband.
