# Townsfolk online (MP-04-02, Living World step 4)

The towns' people with a daily routine live in every online realm, as they do offline: miners go down to the face at dawn and
hand over at the mine mouth, porters haul cargo at Abeerdoom's docks, citizens stroll the squares and meet at the inns at noon,
students sit in Moonglen's library, and everyone goes home at night. The server keeps their day; the page draws them with the
offline game's own wardrobe.

## Who

`server/data/townsfolk.json` is exported from the build by `tools/export-world.py` (`src/online.js` `onTownsfolkSource`). It holds
every townsperson of `LIFE.npcs` with a schedule (`src/townlife.js`, `src/mynoc-people.js`, `src/abeerdoom-life.js`): 76 people in
Abeerdoom, Mynoc, Vespar, Skara Bryn and Moonglen. Left out, on purpose:

- anyone who keeps a counter online (a banker, shopkeeper, teacher or guild officer: the same rule as `economy.json`). They stay at
  their posts so the counters never close;
- the guards (they patrol and keep the law: MP-04-03, after the PvP contract MP-07-00);
- the travelling merchant and his caravan guard (step 7), anyone standing a fixed post or a guard shift;
- the King's Rest's three lodgers (`src/storeys.js`): their days differ from one load of the game to the next, so the export would
  not be stable, and they sleep upstairs.

For each person: the actor id (the wardrobe dresses them by it), name, role, profession, town, home, and each block of the day
`[from, to, act, spots]`. The spots are where the game's own `lifePlace` sends that person for the block, worked out in the page
with the clock set to the middle of the block (day 3, so Abeerdoom's inns take their turn the same way every export). People
choose in `LIFE.npcs` order with the earlier ones' choices for that hour already made, so a crowd spreads out as it does offline.
A wandering block (`wander`, `stroll`) carries four stops. A bed upstairs is the home below it.

The export checks that two loads of the build give the same file, that every spot is standable on the server's collision, and
`--check` that the committed file matches the build.

## The day on the server

`server/src/world/townsfolk.ts`, one `Townsfolk` per realm, made with the realm (`World.openRealm`, also on a character's join).

- **The schedule** is read with the game's own `SIM.scheduleAt` on the world clock, once a second (`FOLK.thinkTicks`).
- **Abstract** (rule 4 of `LIVING_WORLD.md`): when a block begins and nobody can see where the person stands or where the block
  takes them (no character within the view radius plus the leave margin of either point), they are there at once. With nobody
  online that is everyone, for one schedule look-up per person per second.
- **Live**: when somebody can see either end, they walk, at the game's townsfolk pace (`SF.WALK × .55`), on a tile path found by
  the game's own `SIM.newSearch` over the exported ground (every door open), string-pulled into straight legs. Searches share a
  budget per tick (1 500 nodes and 1.5 ms per realm) and are cached. A shut door in the way is opened and closed behind them, as
  offline, and everyone in the realm hears it (`door { i, open, by }` with the townsperson's nid). They never step where the
  realm's collision says no (shut doors, walls of magic). Stuck: they sidestep, then plan again, then (close enough, within
  4.5 m) count as there or try again ten seconds later. A walker nobody can see any more finishes the walk at once.
- **Wandering** blocks move on to the next stop every 14 to 30 seconds.
- **Nothing is saved.** Where everyone stands follows from the clock, so a restart puts them back where the day has them, and
  time the server was down needs no catch-up. There is no `game.world_state` row.

## What the page is told

- `actor.enter` kind `folk`: `{ nid, x, y, sect, speed, id, name, role, prof, town, hx, hy, act, doing }` (`id` the actor id, `hx, hy`
  the home, `act` the block, `doing` what they do now: the act, or `walk` on the way). Steps come in `state` moves like anyone's.
- `folk { nid, act, doing }` to those who see them, when either changes.

The page (`src/online.js` `owFolkEnter`, `owFolk`) makes a townsperson the offline renderer draws as it draws them offline: the
wardrobe dresses them by actor id, town and home, for work or rest by `life.doing` and `life.goal.act`. They keep no counter and
take no orders: a tap passes them by.

## Not yet

- Fear and shelter: creatures do not hunt townsfolk online, so nobody runs indoors.
- Meals at the inn's chairs, talk lines overhead, carrying a haul to the buyer, the forge and drill routines (`ablDo`, `mypDo`):
  they stand at the place their block names.
- Beds upstairs and any other stair (they sleep at home on the ground floor).
- Dying, being robbed or healed (needs law and the PvP contract).

## Tests

`tests/server/unit/townsfolk.test.ts`: the export (every person a whole day on standable ground, nobody who keeps a counter, a bad
file stops the boot); nobody online (everyone where the clock says through a day, nobody walks); a restart (the same places at the
same hour); a seen walk (announced as `folk`, walks on standable ground, told `walk` then the act, its steps in `state`); a walker
nobody sees any more is there at once; a walk out through shut doors opens and closes them; the cost of an empty realm and of a
watcher in Abeerdoom through a whole day.
