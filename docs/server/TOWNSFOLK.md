# Townsfolk online (MP-04-02, Living World step 4)

The towns' people with a daily routine live in every online realm, as they do offline: miners go down to the face at dawn and
hand over at the mine mouth, porters haul cargo at Abeerdoom's docks, citizens stroll the squares and meet at the inns at noon,
students sit in Moonglen's library, and everyone goes home at night. The server keeps their day; the page draws them with the
offline game's own wardrobe.

## Who

`server/data/townsfolk.json` is exported from the build by `tools/export-world.py` (`src/online.js` `onTownsfolkSource`). It holds
every townsperson of `LIFE.npcs` with a schedule (`src/townlife.js`, `src/mynoc-people.js`, `src/abeerdoom-life.js`): 76 people in
Abeerdoom, Mynoc, Vespar, Brackenwold and Moonglen. Left out, on purpose:

- anyone who keeps a counter online (a banker, shopkeeper, teacher or guild officer: the same rule as `economy.json`). They stay at
  their posts so the counters never close;
- the guards (they patrol and keep the law: MP-04-03, after the PvP contract MP-07-00);
- the travelling merchant and his caravan guard (their own walk on the cart road since MP-04-01b, [MERCHANT.md](MERCHANT.md)), anyone standing a fixed post or a guard shift;

For each person: the actor id (the wardrobe dresses them by it), name, role, profession, town, home, and each block of the day
`[from, to, act, spots]`. The spots are where the game's own `lifePlace` sends that person for the block, worked out in the page
with the clock set to the middle of the block (day 3, so Abeerdoom's inns take their turn the same way every export). People
choose in `LIFE.npcs` order with the earlier ones' choices for that hour already made, so a crowd spreads out as it does offline.
A wandering block (`wander`, `stroll`) carries four stops. A bed upstairs is exported where it is, in its floor's pocket (MP-04-02e).
The King's Rest's three lodgers are in since MP-04-02e: they are made last offline, so their actor numbers follow however many
creatures the wilds rolled before them; the export works out their places with a fixed number instead (and their day's shift comes
from the name, `storeyLodgerOff`), so every load gives the same file.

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
  offline, and everyone near hears it (`door { i, open, by }` with the townsperson's nid). They never step where the
  realm's collision says no (shut doors, walls of magic). Stuck: they sidestep, then plan again, then (close enough, within
  4.5 m) count as there or try again ten seconds later. A walker nobody can see any more finishes the walk at once.
- **Wandering** blocks move on to the next stop every 14 to 30 seconds. Since 2026-12-11 so do standing blocks (the evening at the hall, a meal, an hour at home, a shift at work, a muster): the export gives them up to four stops a step or two apart, in the same room (`townlife.js` `lifePotterSpot`, as offline pottering), so nobody stands a whole block on one spot.
- **Nothing is saved.** Where everyone stands follows from the clock, so a restart puts them back where the day has them, and
  time the server was down needs no catch-up. There is no `game.world_state` row.

## Fear and shelter (MP-04-02b)

As offline (`game.js lifeThink`, `lifeDanger`; `src/world.js` `SIM.NEEDS.safety`), once a second:

- A townsperson looks for the nearest live creature, not a pet, that would fight a citizen (`ecology.js ecoEnemy`: the species'
  temper and the factions, `Population.enemyOf(d, 'citizens')`) within 12 m and in sight (`Population.los`). One frightens them:
  safety goes to 1. A fright from under 0.5 shouts the game's shelter line overhead ("Get inside! Something is out there!").
- Safety falls by 6 a game hour. While it is over 0.3 they drop their block and make for shelter (`lifePlace 'shelter'`): home if
  it is within 45 m, else the nearest building of their town, a step to one side of its centre so a crowd does not stack. Nobody
  sees either end: they are there at once; seen: they walk, as any walk (doors, budget, retries).
- Calm again (about three game minutes after the last sight of the creature), they take up the hour's block.
- `townsfolk.json` `shelters`: per town, each building's centre or the nearest point round it one can stand on (none upstairs or
  in a dungeon level), from the game's `lifeTownGeo(town).blds` (`src/online.js onFolkShelters`).
- Practice drills frighten as offline (they are creatures of the game's rat and skeleton kinds); creatures stay off town ground,
  so a fright in town needs a creature at its edge, a camp's trip or a creature that chased someone in.

## Talk lines (MP-04-02b)

The game's lines (`townlife.js LIFE_LINES`, exported as `townsfolk.json` `lines`):

- at a meal or the evening's gathering (`eat`, `social`), with someone else at the same thing within 3.5 m, a townsperson faces them
  and says one of that act's lines, every 25 to 61 s (by their id), when a living character is within 16 m;
- asleep at home, "Zzz…" every 7 s when a living character is within 14 m;
- the fright's shout (above).
A line goes out as `folk { nid, act, doing, say }` to those who see them; the page shows it overhead (`say`). A tap on a
townsperson within 2.5 m gets a word from the same lines by what they are doing, on that page only (`owFolkTalk`, as offline
`lifeTalk`); it changes nothing on the server.

## Small talk and rain

Shared rules in `shared/folktalk.js`, design [TOWN_DAYS.md](../design/TOWN_DAYS.md).

- The talk above now comes from `SF_FOLKTALK`: by act, hour, the realm's sky and the town's news (a fright, a witnessed crime; ten
  minutes). A neighbour answers 3 s later. A town does not repeat its last eight lines.
- A townsperson greets a character passing within 5 m, never a hidden one.
- `people[].out` (the blocks spent in the open) and `people[].rain` (`{ act: 'social' | 'home', spots }`): when it rains where
  they stand, someone in such a block goes to the rain spots, up to 15 s apart, and back after two dry minutes. A bad entry stops
  the boot. The walks are ordinary walks, and jumps when nobody sees. Nothing is saved.
- Counter keepers are not in this file, so rain never closes a shop.

## The inns' chairs (MP-04-02c)

As offline (`townlife.js lifeSit`):

- `townsfolk.json` `seats`: every inn chair the game furnishes (`src/mynoc.js annInnFurnish`, `ANN.seatMap`) as `[x, y, tx, ty]`,
  where a patron sits and the point of the table they face; none upstairs or in a dungeon level (`src/online.js onFolkSeats`).
- At a meal or the evening's gathering (`eat`, `social`), arrived at the block's place, a townsperson sits with odds of seven in ten
  by person, game day and block, so a restart makes the same choice. They take the free chair that suits them within 10.5 m
  (|dx| + |dy|; nearest, with a small per-person preference), and ask again 20 s later if none.
- Nobody sees: they are on it at once. Seen: they walk to it, as any walk; a chair not reached within 45 s, or a walk that gives
  up, is skipped by everyone for ten minutes.
- On it: exactly at the chair, facing the table, for 0.8 to 1.7 game hours (by id), told as `folk { …, sit: 1 }` (also in
  `actor.enter`). Then they stand, step back to the block's place and may sit again after 0.6 game hours. A new block or a fright
  frees the chair at once. Seated, they still talk to company near, without turning from the table.
- Who sits where is not saved: the first look at the clock after a restart seats the same people on the same chairs.

## Hauls (MP-04-02d)

As offline (`townlife.js lifeGather`, `lifeSell`; `abeerdoom-life.js ablDo 'haul'`):

- At work in a gather block, a miner (Mynoc's two crews too) or a woodcutter takes a stroke every 6 s from the nearest stocked rock
  face or tree within 2.5 m of where they stand. These are the realm's own nodes, the ones players work (`server/src/world/gather.ts`
  `Nodes`): a stroke takes one from the stock, a face they empty is told to everyone in view (`combat { k: 'node', empty: true }`)
  and gives nothing until it refills, and a fresh node rolls its specialty on its own random stream (the players' dice do not move).
  A fisher lands a fish every other cast (no node).
- With 8 in hand they take the haul to their buyer: the place of their own `trade` block (the game's `lifeBuyer`, exported; Mynoc's
  miners leave theirs at the mining camp). `act` is `trade` on the way and there. The sale empties their hands; 20 s later they go
  back to the block's place (SIM.decide's commitment offline). A scheduled trade block sells what they carry on arrival. Unseen,
  both legs are jumps, as any walk.
- Abeerdoom's porters walk their round leg by leg, in order: the ship, customs, the King's Warehouse, the market drop
  (`ABL_LEGS`, exported as the haul block's four stops), 4 to 7 s at each (by id). A crate comes off the ship and goes down at the
  market drop, with one of the game's haul lines overhead when a character is within 16 m (at most every 30 s).
- What anyone carries is not saved: a restart starts everyone empty-handed. The towns' stores the sales and crates fill offline
  (`LIFE.stock`) wait on the living market online (MP-04-01).

## Beds upstairs (MP-04-02e)

Offline (`src/storeys.js`, owner's choice 2026-12-04) the King's Rest's lodgers sleep in their guest rooms and Abeerdoom's citizens
whose house has an upper floor sleep in its bedroom; everyone else sleeps at home as before. Online the same eight people do:

- `townsfolk.json` `storeys`: each upper floor with a stair as `{ id, foot, landing, box }`: the stair's foot on the street, the top
  step in the floor's pocket (the two ends of its `STAIRS` links) and the pocket's box (`src/online.js onFolkStoreys`). The sleep
  block's spot is the bed (`storeyBedFor`), in the pocket. A bed upstairs on no floor with a stair stops the boot.
- A walk between floors (`storeyVia` offline) goes to the stair: down first (to the landing, then the foot), or to the foot of the
  other floor's stair and up to its landing; the stair itself is one step, as a character's stair link; then the walk goes on. Each
  search stays on one floor. Unseen, they are simply there, as any walk (a walker on the way to a stair counts as seen while anyone
  sees where it leads).
- The page draws a step longer than 8 m as a jump rather than a slide across the map (`owInterp`), for townsfolk and anyone taking a
  stair.

## Mynoc's routines (MP-04-02f)

As offline (`src/mynoc-people.js` `mypDo`), for the Mynoc townsfolk who live online (those who keep a counter stand at their posts;
Brega the forgemistress, Gorm the veteran and Lark the fiddler do their routines there since MP-04-02h, below):

- Jory, the forge apprentice, in a `fetch` block walks between the rack at the forge's door and the hearth's side, 10 to 13 s at
  each (by id). The two spots are the game's `mypFetchSpots`, exported as `people[].steps.fetch`. Only while someone sees him:
  unseen he stays where he is.
- Recruits at the `drill` swing every 4 to 6 s: `folk { …, swing: 1 }` to those who see them (the page plays the lunge, and now
  and then the swing's sound).
- At the `muster` the shift boss calls it (one of the game's `mustercall` lines) every 30 s while one of his crew stands within
  8 m, if a character is within 16 m.
- Arriving for a one-off act (`handover`, `deliver`, `receive`, `parts`, `notice`, `lead`, `feed`, `survey`, `tend`, `inspect`,
  `unload`, `campfire`, `wait`, `cartwait`, `wash`), the townsperson says its line once that block and day, if a character is within
  16 m.
- The ore runs: Mynoc's miners leave their hauls at the mining camp (the realm's camp pile, `Townsfolk.ore`). Garth the carter, on
  arriving for `cartload`, takes up to 24 from it; at `cartweigh` they go on the weigh house's pile; at `cartforge` up to 10 of it
  go on to the forge yard, at most once in ten minutes. This runs with nobody online too (arrivals unseen are jumps). His
  `actor.enter` and every `folk` message carry `cart` (the load); the page draws the ore cart behind him while his block is a
  cart block, heaped while loaded (`src/mynoc.js mynocTow`). The piles are not saved (`LIFE.stock` offline is not either); the
  living market (MP-04-01) will give them a use.

## Abeerdoom's tending and docking (MP-04-02g)

As offline (`src/abeerdoom-life.js` `ablDo` `stroll`, `dock`, `tend`, `serve`):

- A work block in Abeerdoom (the dockers and the netmender at the quays, the haulers in the mine yard: `dock`; the gardener on
  Crown Green and the grooms at the mews: `tend`; the scullion at the castle kitchen: `serve`) is exported with four spots of its
  place, the ones `ablPlace` picks in turn (`L.sn`), as a stroll's. They move on to the next every 22 to 38 s (by id and stop;
  a stroll's stop is 14 to 30 s).
- At work they take a stroke every 5 to 8 s while anyone sees them: `folk { …, swing: 1 }`, the lunge the page plays for the drill
  (offline `e.lunge`). Unseen, nothing is done.
- Arriving at a stop of a stroll or of work, one time in three (by id and second) they say the act's line (`stroll`, `dock`,
  `tend`, `serve`) if a character is within 16 m, then nothing for 40 s.
- The porters' round was already online (MP-04-02d). Abeerdoom's patrol guards and shift changes wait for law (MP-04-03).

## The keepers' routines (MP-04-02h)

Offline (`src/mynoc-people.js` `mypDo`) three of Mynoc's keepers have a routine of their own: Brega the forgemistress works the
forge, Veteran Gorm Ashby calls the drill in the practice yard and Lark the fiddler rehearses and plays his sets. Online they keep a
counter (Server Economy v1), and a counter stays open all day, as an old-school vendor's does: they never walk off to a meal or to
bed. In the blocks of their day that are a routine they do it at their post (`server/src/world/keepers.ts`):

- `townsfolk.json` `keepers` (`src/online.js onKeeperRoutines`): `{ key, name, town, blocks, steps? }`, the counter's post key,
  only the routine's blocks `[from, to, act]` (forge, drill, rehearse, perform), and Brega's round `steps.forge`: the hearth, the
  anvil and the slack tub in mypDo's order, each `[x, y, seconds there, 1 for the hammer]` (7, 12 and 7 s). A spot a character
  could not stand on is moved to the nearest point within 1 m that one can; the slack tub has none, so for that step she stays at
  the anvil, as mypDo does when it cannot go there. A bad file stops the boot.
- Brega, in a forge block while anyone sees her, walks her round at the townsfolk's pace. The way between two spots is found once
  on the ground (a breadth-first search on a half-metre grid within 8 m of her post, string-pulled) and walked; a wall of magic in
  her way stops her where she is. On reaching the anvil she swings (`folk { nid, act: 'forge', doing, swing: 1 }`; the page plays
  the lunge and the smith's ring). While a living character stands within reach of her counter (4.5 m) she stops and serves where
  she stands: the counter is wherever she is (`world.ts keeperAt`, the reach check uses her body). Out of the forge, or seen by
  nobody, she is back at her post.
- The veteran, in a drill block while seen, swings every 4-6 s (`folk { …, swing: 1 }`) and calls the drill (`drill` lines) at most
  every 18 s to a character within 16 m.
- The fiddler, in a rehearse or perform block, says a line every 20 s when a character is within 16 m: the rehearsal's stops
  (`again`) in the afternoon; at night a tune (`tune`) when townsfolk at their evening (doing `social`) stand within 8 m, else
  `emptyhall`. The three kinds of line are now in the game's `LIFE_LINES`, used by mypDo and exported with the others.
- Nothing is saved: a restart puts every keeper at the post.

## What the page is told

- `actor.enter` kind `folk`: `{ nid, x, y, sect, speed, id, name, role, prof, town, hx, hy, act, doing }` (`id` the actor id, `hx, hy`
  the home, `act` the block, `doing` what they do now: the act, or `walk` on the way). Steps come in `state` moves like anyone's.
- `folk { nid, act, doing }` to those who see them, when either changes, and `folk { nid, act, doing, say }` with a line overhead
  (MP-04-02b). `act` is `shelter` while they shelter. `sit: 1` while on an inn chair (MP-04-02c), in both.
  `swing: 1` for a swing at the drill (and, MP-04-02g, a stroke at Abeerdoom's work), and `cart` (the ore cart's load) for the carter, in `actor.enter` too (MP-04-02f).

The page (`src/online.js` `owFolkEnter`, `owFolk`) makes a townsperson the offline renderer draws as it draws them offline: the
wardrobe dresses them by actor id, town and home, for work or rest by `life.doing` and `life.goal.act`. They keep no counter and
take no orders: a tap passes them by.

## Not yet

- Being hunted: creatures do not attack townsfolk online (they only take fright and shelter, MP-04-02b).
- Keepers walking their whole day (meals, home, bed): online a keeper keeps the counter all day (MP-04-02h does their routines at
  the post). The clerk's noticeboard and the shift board.
- Any stair other than an upper floor's (no townsperson's day takes them into a dungeon).
- Dying, being robbed or healed (needs law and the PvP contract).

## Tests

`tests/server/unit/townsfolk.test.ts`: the export (every person a whole day on standable ground, nobody who keeps a counter, a bad
file stops the boot); nobody online (everyone where the clock says through a day, nobody walks); a restart (the same places at the
same hour); a seen walk (announced as `folk`, walks on standable ground, told `walk` then the act, its steps in `state`); a walker
nobody sees any more is there at once; a walk out through shut doors opens and closes them; the cost of an empty realm and of a
watcher in Abeerdoom through a whole day. MP-04-02b: the shelters and lines in the export; a bear in sight sends someone to
shelter with one shout, calm again they go back to their day; a deer frightens nobody; a watcher hears the shout; Zzz and words at
supper only in earshot. MP-04-02c: the chairs in the export; the evening crowd seated unseen, one to a chair, facing the table,
up again after the sitting and for the next block; a seen patron walks to the same chair, is told `sit`, and a fright gets them up.
MP-04-02d: every miner and woodcutter works beside a node of their kind and has a buyer, the porters' four legs; unseen, strokes fill
their hands from the realm's nodes, the run, the sale and back to work, nothing from an emptied face; seen, the walk to the buyer told
as `trade`; a porter's legs in order and a crate down at the market drop. MP-04-02e: the floors and beds in the export, the three
lodgers a bed each at the King's Rest, a bed on no floor stops the boot; unseen, the sleepers are upstairs at night and down by day;
seen from the landing, a lodger comes up the stair to bed and goes down it in the morning.
`tests/server/unit/keepers.test.ts` (MP-04-02h): the export (the three keepers at counters, their blocks, Brega's round with a
walkable way between every two spots, a bad file stops the boot); nobody online, every keeper at the post all day; Brega watched in
the forge hours leaves her post, reaches the anvil, swings there, stays within 6 m and is back after the forge; a customer at her
counter holds her round and the counter opens; the veteran's swings and calls; the fiddler's rehearsal and night lines, none out of
earshot.
