# Shop gold limits online (owner decision D-03, MP-06-01)

**Decision (2026-12-06).** Asmax handed D-03 over to be settled by the numbers ("Yeah mathematically calculate u are better than
me"). Online, every shop pays for what it buys out of its own purse, as the offline game's shops do:

| | Value | Where |
| --- | --- | --- |
| A fresh or refilled purse | **1,000 gold** per shop | `PURSES.purse`, `server/src/world/purses.ts` |
| Refill | **150 gold an hour** of real time, up to 1,000 (a drained purse is full again in 6 h 40 min) | `PURSES.refillPerHour` |
| Cap | **3,000 gold**: what players pay for goods goes into the purse up to this; the rest leaves the economy | `PURSES.cap` |
| Scope | one purse per shop counter per realm, shared by everyone in that realm (52 shops today) | `World.pursesOf` |
| Buy-back price | 40 % of the price, with the owner's gear premium and wear (`SF.GEAR_SELL`, at most ×2) | `economy.ts sellPrice` |

A shop takes as many as its purse covers ("That is all I can pay for today.") and refuses when it covers not one ("I cannot afford
that. Come back when I have sold some."), the offline keeper's words. The counter shows what the keeper can pay (`counter { purse }`).

The offline game is unchanged: its shops keep `SIM.MKT_CFG` (600 gold, refilling 120 a game hour) and its open-market
fallback, which the owner accepted on 2026-12-04 for a single-player world whose NPC adventurers sell into the same shops.

## Why these numbers

`tools/economy/shop_purses.py` reads the committed exports (`server/data/population.json`, `server/data/economy.json`), prints
the tables below and exits 1 if the committed numbers break a constraint. Its estimates are stated in the script; they are good
to about a factor of two, which is why the refill is chosen at half its upper bound.

### The faucet to close

Before this decision any online shop paid 40 % of the price for anything with no limit. A miner digging and smelting earns more
than a hunter in the first dungeon tiers by selling ingots to shops, and the amount grows with every player who does it: gold inflation with no
ceiling.

```
1. One player, one hour

  hunting ground                                                 kills      gold   loot sold
  wilds (orcs, bandits, skeletons, zombies)                         78      1113         625
  dungeon tiers 1-3 (ghouls, wraiths, gargoyles, trolls)            72      3035         626
  deep dungeon (grave knights, pale wraiths, daemons, liches)       53      7980         314

  a miner selling everything to shops (unlimited today)           2668 ore  ->  4269 gold raw (1.6 each),  5692 smelted (3 ore = 1 ingot at 6.4)
```

A creature's gold is a faucet the world already limits (spawns, respawn times, danger). The shops' gold is not limited by anything
in the world, so it is the one this decision bounds.

### The constraints

```
2. The numbers

  shops online: 52 (busiest town abeerdoom: 26); dearest single piece 520 gold, its best buy-back 416
  C1 purse >= 832      -> purse 1000
  C2 refill <= 379 / h  (realm faucet <= 19713 / h at 10 online)
  C3 refill <= 319 / h  (26 shops x refill <= deep hunter 8294 / h)
  C4 refill >= 120 / h  (10 mid hunters selling 626 / h of loot each)
  upper bounds halved for a factor-of-two error in the estimates, rounded down to 50: 150
  -> refill 150 gold an hour per shop (a drained purse is full again in 6.7 h); purchases top it up to 3000
```

- **C1, a full purse is useful.** It must buy the dearest single piece the game sells at its best buy-back (dragon chest, 520 × 40 %
  × the ×2 gear cap = 416) twice over, and a mid hunter's whole hour of loot. So 1,000.
- **C2, the realm's faucet stays a minority source.** With 10 players online (the alpha), the shops' refills may make at most 35 %
  of new gold: the share the owner accepted offline for the open-market fallback. That bounds the refill at 379 an hour per shop.
- **C3, no shop circuit beats hunting.** One player who walks Abeerdoom (26 shops) selling to every one must earn no more from the
  refills than a deep-dungeon hunter. That bounds it at 319 an hour.
- **C4, honest sellers are served.** The loot that 10 mid hunters sell (not their gold, which never passes a shop) must fit in the
  realm's refills: at least 120 an hour.
- The upper bounds halved for the estimates' error, rounded down to 50: **150**, which meets C4.
- **Cap 3,000 (three purses).** Gold that players pay a shop is moved, not made, so a busy shop may hand it back to sellers; above
  three purses it leaves the economy, so no shop hoards a fortune for one player to drain.

### What it means

```
  realm faucet from refills: 7800 / h, 187200 / day, the same whether 1 or 1,000 play
  online        hunting / h shop refills / h       refill share
  1                    3661             7800                68%
  5                   18305             7800                30%
  10                  36610             7800                18%
  25                  91524             7800                 8%
  50                 183049             7800                 4%
  100                366097             7800                 2%
  200                732194             7800                 1%

  one player emptying every shop of abeerdoom once: 26000 gold, then at most 3900 / h; a miner today: 5692 / h
```

The realm's shops can make at most 7,800 gold an hour, whatever the population. With one player online that is most of their
income (they have the town's shops to themselves, as offline); with 25 it is under a tenth, and it falls as more play. Gold paid
into a purse by buyers is recycled, never created, and `game.econ_journal` still counts every sale as `shop_sell` and every
purchase as `shop_buy` ([ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).

## How it runs

- `server/src/world/purses.ts`: `Purses` keeps each realm's purses by the shop's post key, made full the first time, refilled
  lazily from world time when used or saved.
- `server/src/world/economy.ts`: `buy` adds the price to the purse up to the cap; `sell` pays from it, as many as it covers.
- The living system `purses` (`game.world_state`, [LIVING_WORLD.md](LIVING_WORLD.md)) saves the realm's purses every minute and
  at shutdown; at boot the time the realm was away refills them, a shop that no longer exists is dropped and a bad value is a full
  purse. A crash can give back at most the last minute's drawdown, the same window as the resource nodes
  ([GATHERING.md](GATHERING.md)); no player action is known to cause one.
- The page shows the server's numbers in the shop panel online: the stock's prices, what the keeper pays for each backpack item,
  and the keeper's purse on the Sell tab (`src/online.js owShopNums`).

Since the living market (MP-04-01, [MARKET.md](MARKET.md)) a keeper pays for a good it sells itself on the market's curve, at
most ×1.1 of the buy-back above: the dearest piece's best price is then 457, still under half a fresh purse (C1 holds).

## Tuning

Change the three numbers in `PURSES` and rerun `python3 tools/economy/shop_purses.py`; it must still exit 0. Measure with
`GET /api/gm/economy` and the journal's `shop_sell` rows. Asking the owner first is needed only to make the refill larger than
the script allows.

## Tests

`tests/server/unit/economy.test.ts` (D-03): a partial sale and a refusal when the purse is short, each shop and each realm its own
purse, purchases filling to the cap, refill by the hour and never past the baseline, the living system's save, restore with the
downtime refilled, bad rows and gone shops dropped; MP-06-01: the gear premium and wear online.
`tests/server/unit/living.test.ts` and `tests/server/living.test.ts`: the `purses` row with the realm's others.

## Payouts and carrying weight (launch QA 2026-12-17, finding 3)

A sale's gold is paid through `SF.EQ.payGold` (src/equipment.js): with `SF.PAYOUT_OVERFLOW = 'bank'` (default, the recommended answer
on the owner's card, as the deed buy-back in #596) the coins that fit go to the backpack and the rest to the bank; the purse pays the
same, and the `shop_sell` journal row keeps the whole payout with `detail { pack, bank }`. `'refuse'` refuses a sale whose coins could not
be carried, checked before the purse, market, stock or item move (`SF.EQ.payRefused`). Tests: `tests/server/unit/sell-capacity.test.ts`.

### The other payouts (same finding, stacked on that PR)

Two kinds. Gold from a deal (the architect's and the shipwright's deed buy-backs, offline and online) follows the same switch: `payRefused`
first, then `payGold`. Gold that is found or given (a dungeon hoard, begging, an escort fee, a contract reward, a quest purse) is paid by
`SF.EQ.payFound`: the coins that fit go to the backpack, the rest to the bank, under either policy, and a purse never blocks a claim.
Paths that already refused for weight (the work order's reward goods, a quest's goods) are unchanged; contract rewards and parcels online
already pay into the bank. Tests: `tests/server/unit/payout-capacity.test.ts`, `tests/backpack-smoke/payout-weight.py`.
