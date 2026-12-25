# The warband: a realm event that gathers players

Online only. **Off by default**: the server setting `WARBAND=on` turns it on. Owner, 2026-12-24: "Test server first", so it is on
in `server/deploy/fly.staging.toml` only. The owner decides when it goes further (his ask, 2026-12-24: "something big that
happens in the realm and pulls players together"). Rules and numbers `shared/warband.js` (`SF_WARBAND`), server `server/src/world/warband.ts`,
drawing `src/warband.js`.

## How it plays

1. **Muster, 10 minutes.** A band gathers round its banner in the wild. Everyone gets a line, the town criers call it, and the map shows the
   banner, the road it will take and the town it is after. The map's Nearby list has a row for it.
2. **March.** It walks its road at 1 m a second and halts when somebody fights it, so it can be broken anywhere on the way.
3. **Stand, 15 minutes.** It camps before the town's fields. It never enters protected ground, so shops, banks and quest givers go on as usual.
4. **The chief.** Once enough raiders have fallen the chief comes out. When the chief dies the band is broken.
5. **The hoard.** Everyone who did enough gets a share of their own in the bank. A band nobody breaks goes home unbeaten.

A band nobody can beat leaves by itself, also while it is being fought: at most 40 minutes or so after it first gathered. The next one musters 1 h 40 to 2 h 20 after the last ended, and waits while fewer than two living characters are in the realm.

| Band | Raiders | Chief | Marches on |
|---|---|---|---|
| the Kragmaw host | orcs, orcish mages, orc captains | Ghrusk Cinderjaw | Southwatch, Vespar |
| the Trollgate hungerers | ogres, trolls, ettins (half as many) | Gorrel Twicecrowned | Mynoc, Brackenwold |
| the Scalemire spears | lizardmen | Issrik Mudcrown | Southwatch |

The names are new proposals, not yet in the lore bible; the owner can rename them. Chiefs are existing creatures scaled, tinted and given the
boss flag. No new art was made.

## Two players or fifty

The size follows the number of characters who struck, or healed someone fighting, in the last 150 seconds. These are the numbers for strong fighters:

| Fighters | Raiders at once | Raiders to break | Chief's health |
|---|---|---|---|
| 2 | 6 | 14 | 850 |
| 10 | 15 | 46 | 3,650 |
| 50 | 44 | 150 | 17,650 |

## New characters or grandmasters

The band's strength follows the average might of those same fighters (before the first blow, of those who have come): their best fighting craft,
the skill that goes with it and their health (`WB.might`). From about skill 88 up the raiders are exactly the creatures of the wild. For
characters in their first hours they have about half the health, half the harm and 16 less skill, the chief about half the health, there are
fewer ranks to break and far fewer guards round the chief, and a share asks for less. The creatures in the wild do not change. Numbers: `weak`,
`strong` and `ease` in `WB.CFG`.

## Fair shares

- Harm dealt counts one for one, wounds closed count one for one, blows taken count half. 80 points earn a share (about half that for new characters). The last blow earns nothing extra.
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

`main` ran first on a busier machine, so the first two rows show no added cost, not a gain. A full fight adds about 2.2 ms while it lasts. The budget is 50 ms. These runs are from before strength was added; after
it the warband's own job took 0.12 ms a tick in the same fight (0.09 before).

**Gold.** A fighter earns 258 to 398 gold in the whole event, share and raiders' purses together, against about 2,430 gold in an hour of ordinary
hunting. With 100 online and 50 attending each time it is about 2.3 % of the gold made, and those players would otherwise have been hunting.
Shop prices are untouched.

**Real blows.** Simulated sword fighters who heal with bandages, step back when badly hurt and come back two minutes after a death. One run of
each fight, so a repeat can differ. "First evening" is what a scripted player on the real rules has after about three hours: Swordsmanship 66, Tactics 45, Healing 26, 79
health, an iron longsword and leather, and no longer a Greenhand. Range over the three bands.

| Fighters | By number only: result | With strength: minutes | Deaths, all together |
|---|---|---|---|
| 3 first evening | not one band broken in 18 minutes, 4 to 15 deaths | 5.9 to 11.5 | 1 to 9 |
| 5 first evening | none broken, 10 to 18 deaths | 3.9 to 8.9 | 1 to 9 |
| 10 first evening | none broken, 26 to 41 deaths | 1.9 to 7.3 | 0 to 5 |
| 50 first evening (one band) | not run | 3.8 | 32 |
| 50 at skill 75 in chain (one band) | 4.9 minutes, 9 deaths | 2.6 | 1 |
| 2 at skill 70 in chain | not run with this script | 2.9 to 4.3 | 0 |
| 2 at skill 100, or 10 at 95, in plate | the band is the same | 2.1 to 3.0 | 0 |

An earlier run of 50 at skill 75 showed 90 deaths: those fighters never stepped back. Repeats of the same fight differ a good deal, so read the
table as "winnable with some deaths", not as exact figures. As Greenhands (first five hours, belongings kept, left alone until they strike) 3 won
in 2.2 to 5.7 minutes with 0 to 2 deaths.

## Tests

`tests/server/unit/warband.test.ts` (roads, sizes, strength, shares, going home unbeaten, restart) and `tests/server/warband.test.ts` (real server and PostgreSQL: a crash with a band
abroad, a share paid once, also to someone who was away).

## Still open

- Real people fighting it, and the 200-client gate on the hosted realm.
- Offline has no warband.
