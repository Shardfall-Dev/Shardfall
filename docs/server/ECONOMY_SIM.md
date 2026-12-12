# The 30-game-day economy simulation online (MP-06-03)

Backlog task MP-06-03 ([MP_BACKLOG.md](MP_BACKLOG.md)). Code: `tests/server/economy/sim.ts`. Test:
`tests/server/unit/economy-sim.test.ts` (a short run in every unit-test run).

```
npm run test:economy -- --days 30 --bots 30 --online 10 --seed 1 [--miners 0.15] [--step 10] [--houses 0.4] [--simple] [--report econ.json]
```

It exits 1 if any check below failed. A 30-day run takes about 13 minutes on one cloud core.

## What it is

One realm of the **real server world** (`World` with its creatures, shop purses, living market, travelling merchant, raids and the
economy journal, `Living` with every world system) in one process, with no database and no sockets. Time is the
world's own: the world's 50 ms tick (`World.step`) runs as fast as it can, so 30 game days (60 hours of world time) take minutes.
The living world's pulse, the creatures' respawns, camps and fights far from everyone, the townsfolk, Tobin's road and the
Brigand's Rest raids all run exactly as on the server.

A seeded population of characters plays it, about `online` of them at a time (each world hour every character is online with
probability `online / bots`). Hunters work one of the three hunting grounds of `tools/economy/shop_purses.py` (half the wilds,
a third the first dungeon tiers, the rest the deep dungeons); a share of the characters (`--miners`, default 15 %) mine. Every
half hour online, when the pack is full and when they log off they go to town: they sell what they carry to the town's shops
(in a random order, on to the next shop when a purse is short), bank all but 3,000 gold, take a lesson once a game day (5.0 points,
up to the trainers' 33.0), buy bandages back up to 30 and, once a game day when worth 2,500 or more, buy a better weapon or
armour piece they can wear (up to a quarter of their worth), wear it and sell back what it replaced.

Every one of those is the server's own command (`World.counter` buy / sell / train / deposit / withdraw, `World.item` take /
split / equip / drop), so the prices, the shelves, the purses and the journal rows are the server's.

### Full play (the default since 2026-12-12, [GOLD_SINKS.md](../design/GOLD_SINKS.md))

The run above was every hunter a swordsman who bought bandages and nothing else (`--simple` still plays it that way). Full play
adds what players pay for: hunters are warriors (45 %), archers (25 %) and mages (30 %, hunting the dungeons only). Archers buy
arrows (500, topped up under 250) and shoot one a landed blow; mages buy reagents for 150 casts (topped up under 75) and cast
one spell a ~25 points of a creature's health (Aether Bolt in the first dungeon tiers, Flame Pillar deep). A fight wears the
weapon (25 / its durability a landed blow, a blow every 2.5 s of fight) and the struck region's armour (0.2 a blow, one every 6 s),
the server's combat.ts numbers. In town every piece under 70 % is mended at a keeper who works its craft (`counter repair`, the
`repair` sink); a piece too worn to mend is sold and bought new. 40 % of characters (`--houses`) buy the cheapest house deed once they
hold its price and 10,000 more. Purchases take at most what the shelf holds and 100 at a time, then one at a time from an
essential's emergency stock. The report adds `sinkShare`, `recurringShare` (without house deeds) and `lastWeekSinkShare`.

### Shortcuts (only here; each is marked SHORTCUT in the code)

- Travel is a teleport, and a town visit costs 2 minutes.
- A kill skips the fight: the creature is struck once for its whole health and the world's own death and loot follow
  (`Population.hurt`, `World.creatureRemains`: the loot table, the gold, the `loot` row). A kill takes the time
  `shop_purses.py` estimates (health ÷ 3.6 or 6 damage a second, plus 30 s of searching). The hunter takes the gold and every
  item a shop will buy; the rest rots with the body.
- Mining adds 25 ore every 34 s (the `shop_purses.py` rate) with the journal row the server's gather writes.
- A bandage is used every third kill, with the row the server's `use` writes.
- A new character's purse gets the `starter` row the database's creation transaction writes.
- Nobody dies, crafts or trades with another player. In `--simple` play nobody buys reagents, potions or arrows or pays for repairs; in
  full play nobody buys potions or scrolls, places a house or pays its upkeep.
- Full play: a fight's blows are counted from its length, not swung; a mage casts without mana or a spellbook.

## The checks

The journal's rows are taken every hour, as the server's writes take them, and the books are checked every world hour:

1. **The journal explains every coin.** The sum of every row's `gold` equals the gold that exists (every character's pack and bank
   and every remains on the ground), and each holder's `moves` add up to what it holds: the same check as `auditSupply` against the
   database ([ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).
2. **The purses stay within D-03**: every shop purse between 0 and its cap ([SHOP_PURSES.md](SHOP_PURSES.md)).
3. **The shops' faucet is bounded**: the shops never paid out more than their opening purses, their refills over the hours gone
   and what buyers paid in (`shops × (1,000 + 150 × hours) + purchases`).
4. **No world system threw** (`World.stats.errors` stays 0).

The report has a `digest`: the same seed and options give the same report. The unit test checks that, and that the audit catches
gold put into a pack without a journal row (`--leak`, the test's own option).

## Results (2026-12-07, `main` v0.236)

Three runs of 30 game days (60 hours of world time), 30 characters, about 10 online, 53 shops, 3,176 creatures:

| | seed 1 | seed 2 | seed 1, half miners |
| --- | ---: | ---: | ---: |
| hourly audits, violations, world errors | 62, 0, 0 | 62, 0, 0 | 62, 0, 0 |
| character-hours online | 566 | 597 | 591 |
| kills (an hour online, hunters) | 27,551 (49) | 30,710 (51) | 16,551 |
| ore mined | 89,475 | 77,775 | 247,375 |
| **sources**: loot | 1,884,847 | 1,789,539 | 1,267,665 |
| shop sales (D-03 purses) | 307,874 | 325,508 | 377,928 |
| starting purses | 3,000 | 3,000 | 3,000 |
| **sinks**: purchases | 46,839 | 50,791 | 43,377 |
| lessons | 28,060 | 29,680 | 29,870 |
| decay | 11,332 | 12,638 | 12,698 |
| plunder (Brigand's Rest raids on Tobin) | 6,179 | 7,284 | 7,140 |
| **supply at the end** | 2,103,311 | 2,017,654 | 1,555,508 |
| a game day (2 h of world time), net | +70,010 | +67,155 | +51,750 |
| the last week, a game day | +5.4 % | +4.7 % | +4.1 % |
| shops' share of new gold (D-03 constraint C2: at most 35 %) | **14 %** | **15 %** | **23 %** |
| shop purses: lowest realm total; most empty at once | 43,735; 5 | 38,239; 5 | 35,452; 9 |
| sales refused (every purse in town short) | 884 | 951 | 2,849 |
| price index at the end (1 = list price) | 1.025 | 1.020 | 1.026 |
| sold out, emergency stock | 0, 0 | 0, 0 | 0, 0 |
| Tobin's arrivals, goods delivered | 155, 2,182 | 154, 2,126 | 152, 2,200 |
| a character's gold at the end: median, 90th percentile, most | 45,671; 175,808; 201,310 | 50,368; 194,426; 226,980 | 33,668; 158,253; 208,358 |

## What it says

- **The books balance over 60 hours of play**: 186 hourly audits, every coin of about 2 million explained by the journal, through
  loot, sales, purchases, lessons, banking, decay, the merchant's raids and the shops' purses. No world system threw.
- **D-03 holds as designed.** The shops' share of new gold is 14–15 % with the default mix and 23 % when half the characters mine
  and sell ore, under the 35 % the owner accepted (constraint C2). A game day of 2 world hours can give at most
  53 × 150 × 2 = 15,900 gold from refills; the miner-heavy run's best day paid 15,383. There the purses of the busy towns run
  dry (up to 9 empty at once) and 2,849 sales were refused: the limit binds, as it is meant to, and only when ore floods the shops.
- **Gold sinks are weak online.** Sinks were about 4 % of sources. Supply grows by about 70,000 a game day with ten online (about
  3,300 an online hour per character), and nothing takes it back: deaths only move gold (full loot), lessons end at 33.0, and
  bought gear is sold back. The sim's characters never die, never repair and buy no reagents, potions or arrows, so real sinks are
  higher, but not twenty times higher. Loot gold, not the shops, is where new gold comes from (85 %). Whether that needs a sink
  (repairs, housing, upkeep, a gold-for-service NPC) was the owner's economy decision; answered 2026-12-12 ([GOLD_SINKS.md](../design/GOLD_SINKS.md)).
- **The living market is calm**: prices drift up about 2.5 % in 30 game days, nothing sold out and no essential fell to emergency
  stock with ten online; Tobin made about 150 runs and delivered about 2,200 goods.
- **The kill rate** measured with town visits (49–51 an online hour) is a little under the `shop_purses.py` estimate (53–78), so
  that script's hourly income is, if anything, high.

## Results with full play (2026-12-12, `main` v0.275 + paid repairs)

Two runs of 30 game days: sinks took back **34.7 %** (seed 434) and **30.4 %** (seed 1) of the new gold, 33.1 % and 25.0 % without
the one-off house deeds, against 6.8 % for the simple run of the same build and seed. Supply growth at the end fell from +4.4 % to
+3.1 % a day. Full table and reading: [GOLD_SINKS.md](../design/GOLD_SINKS.md). The simple results above stand as the 2026-12-07 record.

## Not covered

Deaths and full loot, crafting, player trade, consumables beyond bandages, repairs, pets, quests and the database: the
conservation harness ([CONSERVATION.md](CONSERVATION.md)) covers the database and crashes, the PvP crash test (MP-07-01) deaths
and looting. Bot counts are not players: the mix and rates are the stated estimates.
