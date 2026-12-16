# Bowcraft and fletching (CRAFT-10)

Stage CRAFT-10 of the Crafting Master Plan V2.0 (`CRAFTING_MASTERPLAN_V2.md`, tracker `CRAFTING_TRACKER.md`). Gap closed: arrows and bolts were
made straight from a pine log and an iron shard; there were no shafts and no feathers, so fletching had no chain and no trade of its own.

## The chain

| Step | Recipe | Skill | Inputs | Output |
|---|---|---|---|---|
| Cut shafts | `shafts` | Bowcraft 0 (diff 10), bench, knife | 1 log of any wood | 1 bundle of shafts (`shaft`) |
| Fletch arrows | `arrows` | Bowcraft 10 (diff 20), bench, knife | 1 bundle, 10 feathers, 1 iron shard | 40 arrows |
| Fletch bolts | `bolts` | Bowcraft 0 (diff 20), bench, knife | 1 bundle, 10 feathers, 1 iron shard | 40 bolts |

Bows and crossbows are unchanged (wood-primary since CRAFT-03/05a: rarer wood, harder recipe, better bow). Numbers live in `SF.FLETCH`
(`src/skills.js`).

## Feathers

- **Carving harpies**: 10–20 feathers a carve (`MON.harpy.skin`, game and server through `population.json`; stone harpies inherit it).
- **Fletchers' shelves** (the safety net, so a crafter who never fights can fletch): every fletcher sells feathers at 1 gold, always in
  stock (`SIM.MKT_ESSENTIAL`), online through `economy.json`.
- Ash's lesson (BR1, Brackenwold) lends ten feathers with the knife when the player has none, offline and online.

## Economy (CRAFT-16a rules)

- A price is whole gold, so shafts come in bundles: one shaft at a gold would double the price of an arrow.
- At GM forty arrows cost about 17 gold of inputs (0.43 an arrow): the list price stays **1**, and because that is under half a coin a
  shop never buys arrows or bolts back (`SF.npcBuys` false), so fletching cannot mint gold. A shop pays 1 gold for a bundle that costs
  3 to make. `node tools/crafting/registry.js --gate` passes.
- Arrows cost a player more than before (feathers), still well under the 1 gold the shop asks, so a fletcher undercuts the shelf.

## Quality

- Bundles are a commodity: an exceptional bundle is prestige only and never makes a better arrow (no recursive quality).
- Ammunition stays `consumable_combat`: exceptional arrows are prestige only at launch (no harder arrows), with the maker's mark at GM.

## Calls taken (builder's, not owner-confirmed)

1. Harpies are the only feather source in the wild (no bird creatures exist, and a new creature needs art); fletchers sell the rest.
2. One feather fletches four arrows; forty to a batch; shafts as a bundle (whole-gold prices).
3. Any log cuts shafts; the wood gate still applies, so pine is the sensible log.
4. Ash no longer "buys good shafts" (shops pay little for a bundle); his shop line names feathers instead.

## Art needed (owner's PC; stand-ins now)

- Inventory icons: bundle of shafts (stand-in `kindling`), feather (stand-in `scribepen`).
- Optional: a feather pile on the fletcher's counter for the town kit.
