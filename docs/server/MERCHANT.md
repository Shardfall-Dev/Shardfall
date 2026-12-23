# The travelling merchant online (Living World step 7, MP-04-01b, raids MP-04-01c)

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

## Raids (MP-04-01c)

The offline game's merchant ambushes (`src/ambush.js`; the pure rules `SIM.AMB_CFG`, `raidReady`, `raidWithdraw`, `cargoDrop`,
`shareLoot` in `src/world.js`) run in every realm: `server/src/world/raids.ts`, with Tobin and Hale as fighters in `merchant.ts`.

| | Online now | Offline |
| --- | --- | --- |
| Who | Brigand's Rest's own bandits (the camp's creatures, `creatures.ts`): 2–3 healthy ones at the camp, never from a cleared camp | the same (`AMB_CAMP`) |
| When | Tobin sets out with a full cart and the camp's next raid is due (15–25 min apart, the first 5–10 min after a start): `SIM.raidReady` | the same |
| Where | The exported ambush point beside his road, about 80 m out of both towns (`townsfolk.json` `trader.raid`: `spot`, `SIM.ambushSpot` over the map's cart road, and `path`, the walkable way down from the camp, 39 m, checked with every door shut) | worked out live |
| Waiting | They walk down and hide (hidden creatures, MP-04-04c); after 10 minutes without him they go home | the same |
| The strike | When he comes within 6 m of the point or of one of them, in sight: "Bandits burst from cover on the cart road and fall on Tobin!" to everyone within 40 m; he stands frozen 1.5 s, then hurries on; they go for him, Hale for them | the same |
| Tobin | A fighter with the offline `NPC_FIGHT.trader` numbers (75 health, a dagger); badly hurt with raiders on him he may abandon the cart (`SIM.cargoDrop`): the cargo lies on the road as real items ("Tobin's cargo"), and once nobody hostile is near he walks back up to 40 m for what is left | the same |
| Hale | `NPC_FIGHT.guard` (glaive, 90 swordsmanship, chain); defends 24 m around the cart against whatever attacks either of them, creature or character (only those the law lets him: grey or red with an aggression on them) | the same |
| Plunder | They take what lies there, dearest first in turn (`SIM.shareLoot`, at most 40 items each), and carry it home along the same way; the party calls it off when he gets away, too many are hurt or down, they have the goods, or he never comes (`SIM.raidWithdraw`) | the same |
| Nobody near | The walk goes waypoint to waypoint at the same pace and the fight is settled at once by `SIM.resolveEncounter` from everyone's own numbers, as the camps' trips (MP-04-04b) | stepped |

**Players.** Anyone may fight the bandits, ignore them or pick over the aftermath. What a raider carries falls where it is killed
("stolen goods"). Tobin and Hale can be chosen and struck from war mode (the page asks once, with the law's confirm line): both are
innocent, so a blow is a crime (grey, Hale and the town watch answer it) and a kill is a murder count, reported for him as the
offline game does (`lawReport` for an NPC victim). There is no Greenhand refusal, as offline.

**Death and return.** A body with what he wore and carried (Tobin: the cargo and his purse, `SIM.npcdPurse`), owned by him, so
taking from it in its first 90 s is a crime. Ten minutes later (`NPCD_CFG.back`, out of sight if that can be had for two minutes
more) Tobin is back at Mynoc's market with an empty cart and Hale beside him; with Hale dead Tobin waits for him at most 150 s
before the road. Health comes back slowly out of a fight.

**The economy.** The cargo was the merchant's, outside the gold supply; what raiders take goes into the journal as `plunder` (a
sink) and comes back as `loot` (a source) when a raider falls with it or leaves it at the camp.

**Saving.** The living system `raids` (`game.world_state`): when the next raid may go, the counters, and what each raider carries.
A raid in progress is called off by a restart (the members walk home with what they have), as offline (`ambLoad`); a carrier no
longer in the world leaves its goods at the camp. The `merchant` row gains (additively, same version) Tobin's and Hale's health,
when they died, and where his abandoned cargo lies.

## His stall (MP-04-01d)

| | Offline (src/townlife.js lifeTalk, src/market.js) | Online (merchant.ts `stall`, world.ts `keeperAt`) |
| --- | --- | --- |
| When | while he sells at a market (`phase` 'selling'), at any hour | the same; on the road the line "On the road to Vespar. Find me at the market there."; dead, "There is no one at that counter." |
| What | `SHOPS.trader` (the goods his cart carries) | the same list (`economy.json` `shops.trader`) |
| Shelf | his own market shelf (`mktShop`, keyed by him), the town his stall stands in | the post `trader\|Tobin, travelling merchant` (kind 'shop'), its town the market he is at: the living market keeps his shelf and restocks it from that town's stores |
| Purse | the shop's purse | owner decision D-03: one purse per shop counter per realm, his too (1,000 gold, refill 150 an hour, filled by purchases to 3,000) |
| Rules | the counter (`atCounter`: 4 tiles), `ACT.buy` / `ACT.sell` | every counter rule (economy.ts), murderers refused, one journal row per transaction (`counter.buy` / `counter.sell`, keeper = his post key) |

His counter is his body: the client sends `counter { op, at }` with his nid, and the server checks on every command that he is
there, alive, at a market and within reach. His shelf and purse are in the realm's `market` and `purses` rows with the others
(`World.shopPostsOf`). His cargo still goes to the town's keepers on arrival (Market.deliver), not onto his own shelf.

## Not yet

- An arrow at Tobin or Hale lands at once (no flight is tracked for them); wild creatures other than the raiders do not pick them
  as prey. Spells and pets are not for them, as offline (`magic.js` `isLiving` and `petCommand` take creatures and people, never
  townsfolk): a release at either is refused with the spell still held, a pet attack order is refused (`raids.test.ts`).
- Adventurers answering his cry for help (`AMB_CFG.help`, offline adventurers are Living World step 7, still offline).

## Tests

`tests/server/unit/merchant.test.ts`: the export (both roads walkable with every door shut, joined to the markets, a bad file
refused), a whole trip with nobody online (his hour, the cart, his pace, Hale behind, the cargo onto Vespar's shelves, his purse),
day and night at the market, what someone at the market sees and hears, the living system (saved mid-road, caught up after 60 s and
after an hour, bad rows refused), and hurrying past danger.

`tests/server/unit/stall.test.ts` (MP-04-01d): buying off his shelf into his purse and selling to him at Mynoc, reach, Hale keeps no
counter, refused on the road, open again at Vespar with Vespar's stores, refused dead and to murderers, shelf and purse saved and
restored.

`tests/server/unit/raids.test.ts`: the export (the camp, the point beside his road out of both towns, the way down walkable), his
and Hale's health, whole raids with nobody online (three seeds: sent, hidden in wait, risen, settled, everything taken carried or
fallen), a raid stepped blow by blow beside a character, a character striking Tobin (crime, murder count, his body with cargo, purse
and dagger, Hale on the criminal, back at Mynoc), the cart abandoned and taken back, and the living system (saved carry, a carrier
gone, one killed dropping it).

What a raid leaves on the road afterwards (off by default): [ROAD_AFTERMATH.md](ROAD_AFTERMATH.md).
