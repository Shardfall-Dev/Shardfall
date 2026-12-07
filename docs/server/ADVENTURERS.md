# The wandering adventurers online (MP-04-04d)

Living World step 6, part 4. The offline game's simulated players (`src/adventurers.js`, the pure rules in `src/world.js`:
`SIM.ADV_CFG`, `ADV_STYLES`, `ADV_ROSTER`, `advChoose`, `advTarget`, `advSpell`) live in every realm on the server
(`server/src/world/adventurers.ts`, wired in `world.ts` and `townsfolk.ts`).

## Who and where

- The six lawful adventurers of `SIM.ADV_ROSTER`: Aldric (sellsword, Vespar), Brenna (mace fighter, Mynoc), Corvin (fencer,
  Mynoc), Dara (archer, Moonglen), Elsbeth (mage, Moonglen), Fenwick (healer, Vespar). Each has its home by its town's market, as
  `advMake` places it.
- `tools/export-world.py` writes them into `server/data/townsfolk.json` `adventurers` (`src/online.js onAdventurersSource`): id,
  name, archetype, town, courage, body, cloth, home, and up to four **hunting grounds**. A ground is a spawner chosen by
  `advPickGround`'s rule (a creature that fights back, not a boss, not in a dungeon or on protected ground,
  `ADV_CFG.hunt.min` to `.max` from the town's centre, no harder than its power + 5, scored the same way, one per 25 m), with the
  **way there** from its home found once by the game's own search and string-pulled over standable ground. The export checks
  every home and every way walkable with every door shut.
- **The road watch** (an online addition): Mynoc's and Vespar's adventurers have one more ground, a point of Tobin's cart road
  14 m from the ambush point on their town's side, within `AMB_CFG.help` of it. Setting out while Tobin is on his road, an
  adventurer goes to watch it six times in ten; it stands there up to five minutes (or until he has passed and nothing has come).
  Offline an adventurer only hears his cry when a hunt happens to take it within 45 m of the road.

## What they do

- **Decisions** are the game's: `SIM.advChoose` about once a second (rest in town, hunt, fight, flee, go home), `SIM.advTarget`
  for whom to fight (never a fight it expects to lose unless the creature is on it already), with the game's numbers: power is
  health × 8 for them and health × average blow per swing for a creature (`ecoPower`). They go home when low on bandages, arrows
  or reagents, when night falls (the cautious, courage under .8), when badly hurt and out of healing, or when a ground has had no
  game for `ADV_CFG.searchFor` seconds; they rest at least 20 s in town between outings.
- **Walking**: along the exported way out and back, round the ground to points within 8 m, straight to a foe or to a cry. Near a
  character every step goes through the realm's collision (sliding round what is in the way); with nobody near they are simply
  further along at the same pace (walk `SF.WALK × .6`, run × .95).
- **Fighting**: the build's blow resolver with their archetype's outfit (`SIM.ADV_STYLES`: stats, skills, weapon, shield and
  armour): a swing is `playerSwing` at a creature, `characterSwing` at a character, on their own swing timer; an archer spends an
  arrow a shot; a creature's blow at them is `creatureBlow` against that outfit. The mage keeps 2 to 8 m off and casts; the healer
  fights with its mace and heals.
- **Magery** (`SIM.advSpell`): mana and Meditation, the book chance, the cast time, a set of reagents a cast (given back if a blow
  breaks the cast, half the mana kept), the circle's resist against the creature's (`spellHit`, `creatureResist`). Heals land on
  themselves.
- **First Aid and draughts**: a bandage below `ADV_CFG.bandageAt` by `SF.firstAidCheck` / `firstAidResolve` (a blow while
  bandaging is a slip), a healing draught below `potionAt` on its cooldown.
- **With nobody near** a fight is settled at once by `SIM.resolveEncounter` (as the camps' trips and the raids); a mage settles
  with its best attack spell's roll at its cast time. Creatures they kill leave remains in their name.
- **Tobin's cry** (`ambCallHelp`): when Tobin cries for help, every adventurer within `AMB_CFG.help` (45 m), out of town, not
  running and above 60 % health, runs to him and takes on what is on him or hostile there; after 20 s with nothing to fight it
  walks back to its way and home.

## The law, death and coming back

- They are innocent people: a character's blow at one is a crime (the attacker turns grey, guards who see it come), a kill a
  murder count. They fight back in self-defence while the law gives them the right (the attacker's aggression record).
- At 0 health one dies: a body with what it wore (weapon, shield, armour), what it carried and its purse, loot rights as an innocent's
  body; it is back at its home ten minutes later (`SIM.NPCD_CFG`, where nobody watches it happen if that can be helped), whole and
  kitted out again. Offline the ghost walks to a healer and goes back for its body (MP-04-04e).

## Saved

The living system `adventurers` (rule 7 of [LIVING_WORLD.md](LIVING_WORLD.md)): for each, what it is doing (a fight, a flight or
a cry is saved as the walk home), the ground and the waypoint, where it stands, health, mana, supplies, purse, a death on the
world clock (seconds ago; the time away counts as waited) and its record. A row from an unknown id, an unknown ground or bad
numbers is dropped.

## Loot, market and bank (MP-04-04e, part 1)

The game's own town life for them (`src/adventurers.js` `advLoot`, `advTown`, `advSell`, `advShop`, `advBank`; the pure
`SIM.advShopping` and `SIM.mktBuyUpTo`), on the living market and D-03's purses:

- **Looting its own kills.** A creature it kills leaves remains in its name; it takes from them what the offline adventurer takes
  (gold, its supplies, and goods worth 2 gold or more that weigh 4 kg or less), up to 60 kg of loot. Near a character it walks over
  (within 1.3 m) and rummages for 0.6 s; with nobody near it simply has it. A fight or a flight comes first; after 25 s it leaves a
  kill it cannot reach. Anyone may still loot the rest.
- **The journal.** An adventurer's purse is not money supply (only characters and the ground are holders), so the gold it takes off
  the ground is a sink, category `scavenge` (as the raiders' `plunder`); it is back on the ground as `loot` when its body falls.
  Before this, that gold lay in the remains until they decayed (a `decay` sink): in the 2-day economy sim (seed 1) `decay` fell from
  4,143 to 1,109 and `scavenge` took 4,116.
- **Selling** in its town (one errand every 2.5 s, as `advTown`): each good to a keeper of its town who deals in it (onto that
  shelf, at the market's buy-back curve), else to any counter of its town as a character may; paid from the keeper's D-03 purse,
  only what the purse covers. What no keeper will ever buy (not a trade good) is left behind; what nobody can pay for today waits in
  its pack for the next visit (30 kinds at most). There is no open-market fallback online (offline an unsold good fetches half its
  price from outside the town): no gold from outside the purses.
- **Restocking**: `SIM.advShopping` at its town's prices (the cheapest keeper with one on the shelf), bought off the shelves of the
  keepers who deal in it, cheapest first, each unit at its own price; the price goes into the keeper's purse up to its cap (D-03:
  the rest leaves). Only what no keeper in its town deals in comes from outside at the list price, as offline (Dara's arrows in
  Moonglen; Fenwick's reagents and draughts in Vespar, which has no reagent seller or apothecary). It keeps 20 gold back, pays from its purse first and
  then its bank, and when it can pay for nothing it does not try again for 120 s (`SIM.advChoose` `skip.shop`). Reagents are bought
  as sets (one of each its spells need); odd ones are kept loose.
- **Banking**: a purse above 80 gold goes to its bank, 60 kept in hand. A new adventurer has 40 in hand and 150 in the bank
  (`advMake`). Loot worth `ADV_CFG.returnValue` (300) since it last sold sends it home (`SIM.advNeeds` "pack full of loot").
- **Its body** holds everything it carried: its kit, its loot, its bandages, draughts, arrows and reagents, and its purse. Back in
  town ten minutes later it has only its bank and buys its supplies again (its kit is still given back whole: the ghost's walk to
  its body is still to come).
- **Saved** with the living system `adventurers`: the pack (known items, whole quantities, no server ids), the bank, the loose
  reagents and the loot since it last sold. A bad pack row is dropped.

The 25-minute nobody-online test sees about 65 lootings, 370 gold of loot sold to the purses and 300 gold of supplies bought.

## Not yet (MP-04-04e, later parts)

Repairs and wear, skill gains, moving on to another town, the ghost's walk back to its body (and buying lost kit back from the
bank), the outlaws of the Ashfen camp (Vesk and Mott), dungeon expeditions, and the healer tending hurt townsfolk.

Tests: `tests/server/unit/adventurers.test.ts`, `tests/server/unit/adventurer-trade.test.ts`.
