# Town price gaps and trade runs (SBX-5)

Row SBX-5 of [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md): every town has goods of its own and goods it lacks, so carrying goods
between towns by foot, pack beast or ship pays, and roads and seas get traffic (and robbers). UO in spirit: the old towns had
their own trades and their vendors' prices differed; our own names and numbers.

## The rule

One pure table, `shared/towntrade.js` (`SF_TOWNTRADE`), used by the game offline (`src/market.js`) and the server online
(`server/src/world/market.ts`, `economy.ts`), so a counter quotes the same in both.

- Goods fall into eight kinds (`kindOf`): fish, metal (ore, ingots, metal arms and armour), wood (logs, bows, arrows, wooden
  shields), hide (hides, leather, studded and bone armour), cloth (cloth and clothes), food, alchemy (reagents, potions),
  magic (spell scrolls, spellbooks, runes, wands). Work tools, jewellery, maps, keys and deeds have no kind: the same everywhere.
- Every town has a factor per kind (`TOWNS`), between `FMIN` 0.8 and `FMAX` 1.25. Below 1 the town has plenty, above 1 it lacks it.
  A keeper with no town (the Quay, the camps) trades at 1. Brackenwold's fields (`skaraland`) trade as Brackenwold.
- **Buying:** the factor multiplies the living market's curve (`SIM.mktPrice`, the shop item's `tf`), never past the curve's
  top (×1.5 of the list price). A full shelf in a town with plenty sells at list × factor; a bare shelf in a town that lacks the
  good reaches ×1.5. The shelf's target stock stays the list price's.
- **Selling:** the factor goes into the buy-back rate itself (40 % online, the Mynoc weighmaster's own rates offline), before
  the rounding, so cheap raw goods still show it; then the market's curve (`SIM.mktSellMul`) for a good the keeper stocks.
  It applies to every good a keeper buys, stocked or not.
- The shop panel's Buy and Sell tabs say what the town has plenty of and what it wants (`SF_TOWNTRADE.note`).
- `?gaps=off` (offline) and `Market.gaps = false` (server) turn the gaps off; `?mkt=off` turns the whole market off as before.

| Town | Plenty (cheap, paid less) | Wanted (dear, paid more) |
| --- | --- | --- |
| Abeerdoom | cloth 0.9, fish 0.95, food 0.95 | metal 1.05, magic 1.05 |
| Vespar | fish 0.8, cloth 0.9 | metal 1.2, magic 1.15, wood 1.1, hide 1.1, alchemy 1.1 |
| Mynoc | metal 0.8, hide 0.9 | fish 1.2, magic 1.2, alchemy 1.15, cloth 1.1, food 1.1 |
| Brackenwold | wood 0.8, hide 0.9, food 0.95 | metal 1.15, fish 1.1, magic 1.1, alchemy 1.05 |
| Moonglen | magic 0.8, alchemy 0.85 | metal 1.2, fish 1.15, wood 1.1, hide 1.1, food 1.1 |

## Why it cannot print gold

- **No shop-to-shop loop.** The cheapest a counter ever sells a good is the curve's floor × the lowest factor:
  0.85 × 0.8 = 0.68 of the list price. The most any counter pays for a plain shop good is the buy-back rate × the curve's top ×
  the highest factor: 0.4 × 1.1 × 1.25 = 0.55. Buying anywhere and selling anywhere always loses. `tests/server/unit/towntrade.test.ts`
  checks it for every good of every shop against every town. (The Mynoc weighmaster's offline rates, ore 0.6 and bars 0.55, are in
  Mynoc, where metal's factor is 0.8: 0.55 × 1.1 × 0.8 = 0.48.)
- **The purse bounds every haul.** A keeper pays only from its purse (online D-03: 1,000 gold, refilling 150 an hour, filled by
  purchases up to 3,000; offline `SIM.MKT_CFG`), so a thousand ingots carried to Vespar fetch at most what the keeper holds; the rest
  waits for another shop, another town or another hour. D-03's numbers are unchanged (`tools/economy/shop_purses.py` exits 0).
- What hauling pays for is what players gather and make: ore and ingots out of Mynoc, fish out of Vespar, logs and bows out of
  Brackenwold, crafted plate to the port.

## Economy sim

`npm run test:economy` (30 game days, default seed, full play) on this change, 2026-12-13: **0 violations** in 62 hourly audits,
0 world errors; sinks took back **31.6 %** of new gold (recurring without house deeds 26.5 %, last week 28.9 %); shops' share of new
gold **15 %**; purses never short (0 empty at the end). Before (GOLD_SINKS.md, 2026-12-12): 30.4–34.7 %. Inside the audit's bar:
0 violations, recurring sinks 25–40 %, shops' share within D-03's C2 (≤ 35 %). Digest 728fe8c5fa1c7fe6.

## Trade goods: the trader's run (owner yes, 2026-12-14)

The #492 final review found that buying in one town and selling in another never paid: 0 of 290,245 routes in the 30-day sandbox
sim. Asked whether to tune it so a few routes pay a modest profit, like the old trader's life, Asmax answered, word for word:
"Yes make town trades t?profitable". The plain goods above stay loop-free; a separate, small set of **trade goods** carries the trade.

### The rule

One table, `SF_TOWNTRADE.CARGO` in `shared/towntrade.js` (item rows and list prices in `src/rules.js`, category `cargo`), the same
offline (`src/market.js`) and online (`server/src/world/market.ts`, `economy.ts`).

| Good | Made in (one keeper) | List | Weight | Wanted in (× list for the first crate) |
| --- | --- | --- | --- | --- |
| Barrel of salt fish | Vespar (fishmonger) | 60 | 20 kg | Brackenwold 1.55, Mynoc 1.5, Abeerdoom 1.45, Moonglen 1.3 |
| Crate of ironware | Mynoc (smith) | 85 | 30 kg | Moonglen 1.55, Vespar 1.45, Brackenwold 1.45, Abeerdoom 1.35 |
| Bale of furs | Brackenwold (ranger) | 75 | 20 kg | Moonglen 1.6, Vespar 1.5, Mynoc 1.3, Abeerdoom 1.2 |
| Bundle of seasoned oak | Brackenwold (workshop) | 50 | 30 kg | Moonglen 1.6, Vespar 1.5, Mynoc 1.35 |
| Chest of dried herbs | Moonglen (reagents) | 80 | 20 kg | Abeerdoom 1.6, Brackenwold 1.6, Mynoc 1.5, Vespar 1.3 |
| Bolt of fine linen | Abeerdoom (outfitter) | 65 | 20 kg | Moonglen 1.6, Vespar 1.5, Mynoc 1.45, Brackenwold 1.15 |

- **Buying:** only at the good's home keeper, off its shelf like any good: the market's curve × `TRADE.BUY` 0.65, so 0.55 of the list
  off a full shelf up to 0.98 when it is bare. The shelf holds 10 and restocks a quarter of that a game hour (about 30 an hour).
- **Selling where it is wanted:** the town's want × the list × `max(FLOOR 0.25, 1 - n / DEPTH 24)`, where `n` is how many of that good
  the whole town has bought lately; every crate sold raises `n` by one, and `n` falls back by `DRAIN` 2 a game hour (24 an hour). Each
  crate of a sale is priced on its own, and the keeper pays only from its purse (D-03): a short purse takes part of the load.
- **Selling anywhere else** (its home town, a town that does not want it, a keeper with no town): the plain 40 % buy-back, a loss.
- The demand is saved: offline in `life.mktd`, online in the `market` row's `demand` (both additive; an older save starts with every
  town wanting). Heavy on purpose: on foot (about 60 kg free) a character carries two or three crates; a pack horse a whole shelf.
- The shop panel lists a keeper's trade goods with its other stock; the player wiki's Trade page has the table above.

### Targets (owner yes, 2026-12-14) and how they are held

1. **Some routes pay.** Every trade good pays in every town that wants it: 23 good-and-town routes. Plain shop goods still never pay
   (the no-loop rule above, unchanged).
2. **Modestly.** The best run one trader can keep up, a load out and another load back, pays about 2,000 gold an hour; one-way
   runs about 600 (median), at most about 1,000. A hunter makes about 3,300 an online hour (ECONOMY_SIM.md), so trading is a fair
   living, not a better one. Bound: no run above 3,000 gold an hour in the sweep.
3. **Bounded however many trade.** A town's want for a good recovers 2 crates a game hour, each worth at most (want − 0.55) × list,
   and each home shelf restocks about 30 crates an hour: together at most about 12,800 gold an hour for the whole realm, after the
   first loads, whatever the number of traders. Thirty bots that teleport and carry anything take about 4,400 an hour. Every
   counter still pays only from its purse (1,000, refilling 150 an hour), so the shops' share of new gold stays under D-03's 35 %.
4. **No loop.** A trade good is never sold where it is wanted and never bought back at home above its lowest price (0.40 < 0.55 of
   the list); a flooded town pays the floor, 0.25 × want, about the plain buy-back.
5. **Sinks stay inside 25–40 %** of new gold in the 30-day sandbox sim.

Checked by `tests/server/unit/towntrade.test.ts` (rules, counter, save, sweep and bot farm) and by the sweep itself,
`node --import tsx tools/economy/trade_routes.ts` (every route; one trader walking each one-way run and round trip for 3 hours, on foot
and with a pack horse, at road distance 1.3 × straight line and walking pace; the bot farm; exit 1 if a bound breaks).

### Sweep, 2026-12-14

`node --import tsx tools/economy/trade_routes.ts` on this change: 2,932 town-to-town routes of every good every counter sells;
**23 pay, all of them trade goods; 0 plain goods**. One trader walking for 3 hours, 98 runs (46 one-way, 52 round trips, on foot and
with a pack horse): 95 pay. Best round trip **2,134 gold an hour** (pack horse: furs from Brackenwold to Moonglen, herbs back),
best on foot 1,990 (ironware from Mynoc to Brackenwold, furs back); one-way runs at most 1,008, median 577. Thirty bots that
teleport and carry anything: **4,443 gold an hour** for the whole realm, under the bound (12,824 an hour after the first loads,
81,218 over the 6-hour run). Inside every target.

### Economy sim, 2026-12-14

`npm run test:economy -- --sandbox` (30 game days, 30 characters plus the sandbox's crafters, 2 traders, 2 collectors and the outlaw),
seeds 1 and 492, with the sandbox's traders now running the trade-good routes:

| | seed 1 | seed 492 | before (#492 final review, seed 1) |
| --- | --- | --- | --- |
| hourly audits, violations, world errors | 63, **0**, 0 | 63, **0**, 0 | 63, 0, 0 |
| routes checked, paying (plain goods paying) | 1,690,675, 136,500 (**0**) | 1,336,470, 107,940 (**0**) | 290,245, 0 |
| trade runs made, of them at a profit | 648, 642 | 481, 461 | 0 |
| the two traders' profit (an hour of world time each) | 77,576 (646) | 62,772 (523) | 0 |
| recurring sinks' share of new gold (last week) | **33.0 %** (35.9 %) | **31.6 %** (34.2 %) | 30.5 % |
| shops' share of new gold (D-03 C2: at most 35 %) | 20.9 % | 20.9 % | about 18 % |

The sim's traders are simple (a run every half hour of world time, one good, the best margin at that moment), so they make about a
quarter to a third of what the sweep's best run does. Their runs lose only when a short purse sends a load on to another town.

## Not in this row

- Trade goods have no art of their own yet: each borrows an existing backpack icon (fish, iron bar, hide, pine log, marshroot, cloth).
- Ships carry trade goods like anything else; no route is priced for the sea on its own (Moonglen and Vespar are the far ends).
- The travelling merchant still loads his cargo from the list prices (`SIM.traderCargo`); a merchant who buys where it is cheap is a
  later step.
- NPC adventurers already buy and sell at their own town's counters, so they see their town's factors; they do not haul.
