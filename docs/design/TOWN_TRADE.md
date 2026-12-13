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

## Not in this row

- The travelling merchant still loads his cargo from the list prices (`SIM.traderCargo`); a merchant who buys where it is cheap is a
  later step.
- NPC adventurers already buy and sell at their own town's counters, so they see their town's factors; they do not haul.
