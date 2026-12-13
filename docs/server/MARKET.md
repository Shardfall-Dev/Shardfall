# The living market online (Living World step 2, MP-04-01)

Online shops used to sell any number of anything at the list price. Now they work as the offline game's living market (Living World
phase 7, `src/market.js`), with the same pure rules (`src/world.js` `SIM.mkt*`) run on the server in `server/src/world/market.ts`.

| | Online now | Offline |
| --- | --- | --- |
| Shelf | Every shop counter of a realm keeps so many of each good it sells (`SIM.mktTarget`: cheap stackables many, costly pieces few), shared by everyone in the realm | the same, per keeper |
| Buying | Off the shelf, each unit at its own price (`SIM.mktBuy`); "Sold out. Come back later." or "There are only 2 left." | the same |
| Prices | Follow the shelf within ×0.85 and ×1.5 of the list price (`SIM.mktPrice`), times the town's factor for that kind of good (SBX-5, `shared/towntrade.js`, [TOWN_TRADE.md](../design/TOWN_TRADE.md)), never past ×1.5; what a keeper pays carries the same factor | the same |
| Essentials | Bandages, arrows, bolts, reagents, food, vials and the basic tools never run out: below a few, emergency stock at the top price (`SIM.mktHave`) | the same |
| Selling | A good the keeper sells goes on its shelf and is paid on the same curve, ×0.6 to ×1.1 of the usual buy-back (`SIM.mktSellMul`: a glut pays less, a shortage a little more); anything else at the flat buy-back, untracked | the same |
| The keeper's gold | The D-03 purse ([SHOP_PURSES.md](SHOP_PURSES.md)): 1,000, refilling 150 an hour, buyers' gold up to 3,000 | `SIM.MKT_CFG` purse (600, 120 a game hour) |
| Restock | On the world clock (`SIM.mktTouch`): a quarter of the target a game hour (5 real minutes), at most 48 game hours at once; stock above the target is sold off slowly | the same, on game time |
| Materials | Metal, wood and fish goods are made from their town's stores, a trickle (a fifth) without them; a town that keeps no store of the material is supplied from afar | the same (`mktInputOf`) |
| Stores | Filled by the realm's townsfolk: Vespar's fisher, the woodcutters of Brackenwold and Mynoc, and Mynoc's ore runs (miners to the camp, the carter to the weigh house and on to the forge yard, which is what Mynoc's smith works from). Abeerdoom and the Quay are supplied from afar | `LIFE.stock` |
| Deliveries | `Market.deliver` takes cargo into a town's shelves up to twice the target (`SIM.mktDeliver`), the travelling merchant's cargo on arrival ([MERCHANT.md](MERCHANT.md), MP-04-01b) | the merchant's cargo |

The counter shows each stock row as `{ itemDef, price, stack, have, left? }`: the next unit's price, how many are on the shelf, and
the label the offline shop shows ("3 left", "last stock", "sold out"). `offers` are the keeper's prices on its curve.

## Saving

World-owned state (rule 7 of [LIVING_WORLD.md](LIVING_WORLD.md)): the living system `market` (`game.world_state`), one row per realm
with every shop's shelf as the offline save's own rows (`SIM.mktRows`, without the offline purse) and the towns' stores. Saved every
minute and at shutdown, so a crash can roll a shelf back by at most a minute; a character's goods and gold are written at once with
the purchase, as before. Downtime needs no catch-up of its own: a shelf's clock is world time, so the first touch after a restart
restocks it for the time away (capped at 48 game hours). Every shop is touched every 20 s of world time by the pulse, so the stores
are drawn on as goods are made with nobody online. A shop that no longer exists, a bad row or a store a town does not keep is dropped
at restore; a shop with no row starts full.

## Not yet

- Raids on the travelling merchant's cargo (MP-04-04 "raids on merchants"). The merchant himself walks the roads online since
  MP-04-01b and unloads into `Market.deliver` ([MERCHANT.md](MERCHANT.md)).
- The NPC adventurers buying from and selling into the shelves (step 7).
- Mynoc's weighmaster's own buying rates (`mypSellRate`): online every shop pays the flat buy-back on the curve.

## Tests

`tests/server/unit/market.test.ts`: the shelf and its labels, prices rising as it empties, sold out, emergency stock, a refused
purchase back on the shelf, the curve for what a keeper buys, restock from afar, from the stores and at a trickle, the townsfolk's
stores, the living system (nobody online, save, restore with time away, bad rows). `tests/server/unit/economy.test.ts` and
`living.test.ts` cover the counters and the `market` row with the realm's others.
