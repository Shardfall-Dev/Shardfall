# The travelling merchant online (Living World step 7, MP-04-01b)

Tobin, the travelling merchant of the offline game (`src/townlife.js` `traderThink`, `traderUnload`), and Hale, his caravan guard
(`src/ambush.js`), now live in every realm on the server: `server/src/world/merchant.ts`.

| | Online now | Offline |
| --- | --- | --- |
| Route | Mynoc market to Vespar market and back, for ever | the same (`L.route`) |
| At a market | An hour of game time (5 real minutes) at his stand; asleep from 19:00 to 6:00, a meal from 12:00 to 13:00, otherwise trading | the same |
| Setting out | Once his hour is up and it is between 6:00 and 17:00 of the game clock: "On to Vespar!" | the same (he also waits for Hale) |
| Cargo | Loaded for the leg with the game's own `SIM.traderCargo`: up to six of his goods (`SHOPS.trader`) worth about 160 gold. Goods still on the cart from a leg that did not end go out again | the same |
| The road | The game's own cart road, worked out once by `tools/export-world.py` with the search and costs `lifeGo` uses (`server/data/townsfolk.json` `trader.roads`, 641 m and 648 m), every sample checked standable with every door shut | searched live (400,000 nodes) |
| Pace | `SF.WALK` × 0.6, × 1.35 while a creature that would fight a citizen is in sight within 14 m | the same |
| Arriving | "Fresh goods from the road!"; the cargo goes onto the shelves of the town's shops that sell those goods, up to twice a shelf's target (`Market.deliver`, [MARKET.md](MARKET.md)); what no shelf wants is sold off to the world; his purse takes a quarter of the cargo's list value (at most 400) | the same (`mktDeliver`) |
| Hale | A step (1.8 m) behind him on the road, beside his stand at a market; walks there through the realm's collision, and is simply there when far behind | walks beside him, fights for him |

There is one speed, always: where Tobin stands follows from how far along the road he has come, whether or not anyone is near, so a
trip takes as long with nobody online and the cargo reaches the market when it would. Both are townsfolk bodies in the interest grid
(`actor.enter` kind `folk`, prof `trader` with `dest`, and prof `guard`); `folk { nid, act, doing, say?, dest? }` tells those who see
them when they set out, arrive or change what they are doing. The page draws them with the offline wardrobe (Tobin's travelling
cloak on the road) and a tap gets the offline lines ("On the road to Vespar. Find me at the market there.", Hale's warnings).

## Saving

World-owned state (rule 7 of [LIVING_WORLD.md](LIVING_WORLD.md)): the living system `merchant` (`game.world_state`), one row per
realm: phase (`selling` or `travel`), town, destination, metres along the road, when the selling hour ends (world time), trips,
purse and cargo (`{ id, qty }`). Saved every minute and at shutdown. A restart catches up the time away on the road at his pace,
arriving (and unloading) if it was long enough; a selling hour is on the world clock already. A bad row (unknown town or phase, no
road, bad numbers) is rejected and he starts fresh at Mynoc; an unknown good on the cart is dropped.

## Not yet

- Raids on his cargo by Brigand's Rest (`src/ambush.js`, MP-04-04 "raids on merchants"): the bandits' ambush point, the cart
  abandoned on the road, Hale fighting. Online nobody can strike Tobin or Hale yet.
- Trading with him at his stall (offline he is a shopkeeper with `SHOPS.trader` while selling).

## Tests

`tests/server/unit/merchant.test.ts`: the export (both roads walkable with every door shut, joined to the markets, a bad file
refused), a whole trip with nobody online (his hour, the cart, his pace, Hale behind, the cargo onto Vespar's shelves, his purse),
day and night at the market, what someone at the market sees and hears, the living system (saved mid-road, caught up after 60 s and
after an hour, bad rows refused), and hurrying past danger.
