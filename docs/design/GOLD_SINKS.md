# Gold sinks online (2026-12-12)

The grand QA programme (issue #434, report comment 7653208099) measured online gold sinks at about 6.5 % of the gold coming in
(`npm run test:economy`, seed 434, 30 game days), and raised it as the owner's call. Asmax's answer on 2026-12-12 was a go-ahead to fix it
("smash it"), taken as: strengthen the sinks the old-school way, with what already exists, no new big systems.

## What the 6.5 % was

The economy sim (`tests/server/economy/sim.ts`, [ECONOMY_SIM.md](../server/ECONOMY_SIM.md)) played every hunter as a swordsman who
bought 2-gold bandages and nothing else: no arrows, no reagents, no repairs, no wear, no house. Those are the sinks an old-school
sandbox lives on, and the game already had most of them. So the low number was mostly the sim, not the game. One sink the game did
lack online: a player could only mend kit with their own crafting skill and a repair kit. Offline, Mynoc's armourer mended for gold.

## What changed

**Game (offline and online): paid repairs at every keeper who works a craft.**
- Armourers, smiths and weaponsmiths mend metal; tailors and tanners mend cloth and leather; fletchers, bowyers (workshop) and
  rangers mend bows; carpenters and the workshop mend wooden pieces. A **Repair** tab on their shop window, offline and online.
- Price: the condition missing × 0.5 % of the piece's shop price a point (at least 0.1 gold a point, at least 2 gold). A full repair
  of a ruined piece costs half a new one. Offline Mynoc's armourer charged half of this (0.25 %); he now charges the same as everyone.
- The keeper repairs at skill 95 (`SF.repairRisk`): a repair may cost 3 % of the first maximum, and a piece worn under 40 % of
  its first maximum must be replaced, as with any repair. So wear ends in a new purchase, slowly.
- Rules in `src/equipment.js` (`SF.NPC_REPAIR`, `SF.npcRepairs`, `SF.npcRepairCost`), shared by the game and the server. Online it
  is `counter { op: 'repair', at, item }` (`server/src/world/economy.ts` `repairAt`), journaled as the new `repair` sink
  ([ECONOMY_LEDGER.md](../server/ECONOMY_LEDGER.md)); the price goes into the keeper's purse up to its cap, like a purchase (D-03 unchanged).

**Not changed:** shop purses (D-03), merchant buy-back (`SF.GEAR_SELL`), trainers' prices and cap, loot, house and ship prices and
upkeep, every shop price.

**The sim now plays like players do** (the default; `--simple` keeps the old run):
- Hunters are warriors (45 %), archers (25 %) and mages (30 %). Archers buy and shoot arrows; mages hunt the dungeons and buy and burn
  reagents (Aether Bolt in the first tiers, Flame Pillar deep), one spell a ~25 points of the creature's health.
- Every fight wears kit with the server's own wear numbers (a weapon 25 / its durability a landed blow, the struck region's armour 0.2
  a blow taken). In town every piece under 70 % is mended at a keeper (the new sink); a piece too worn to mend is replaced.
- 40 % of characters buy a house deed once they hold its price and 10,000 more (a one-off sink, reported apart).
- Purchases follow the shelves: at most what a shelf holds and 100 at a time, then one at a time from an essential's emergency stock.

## The numbers (30 game days, 30 characters, about 10 online)

| | before: `main` v0.275, old sim | after, seed 434 | after, seed 1 |
| --- | ---: | ---: | ---: |
| new gold (loot + shop sales) | 1,852,815 | 1,860,895 | 2,234,211 |
| sinks, all | 125,178 (**6.8 %**) | 646,539 (**34.7 %**) | 679,044 (**30.4 %**) |
| sinks without house deeds | 6.8 % | **33.1 %** | **25.0 %** |
| the last week, without deeds | 6.8 % | 38.9 % | 28.3 % |
| of which purchases (reagents, arrows, bandages, kit) | 52,996 | 533,136 | 473,819 |
| of which paid repairs (new) | — | 26,493 | 26,741 |
| house deeds | — | 30,000 (1) | 120,000 (4) |
| supply a game day | +57,588 | +40,479 | +51,839 |
| supply growth, the last week | +4.4 % a day | +3.1 % a day | +3.1 % a day |
| shops' share of new gold (D-03 C2, at most 35 %) | 21 % | 18 % | 14 % |
| audits, violations, world errors | 62, 0, 0 | 62, 0, 0 | 62, 0, 0 |

Commands: `npm run test:economy -- --seed 434 --simple` (before: digest 6876d441217deec7, the QA run's own) and
`npm run test:economy -- --seed 434` / `--seed 1` (after). Seed 1 rolled more archers and fewer warriors than seed 434.

**How to read it.** Most of the jump is the sim counting what players already pay for (purchases, mostly reagents and arrows, are 70–80 %
of the sinks). The new paid repairs add 1.2–1.4 points on their own, and give warriors, who spend almost nothing else, a steady
cost. The target was 25–40 % of new gold taken back by recurring sinks, the band where supply still grows (new players need
gold to come into the world) but slowly enough that prices do not run away; both seeds land in it, and growth at the end falls from
4.4 % to 3.1 % a day.

## Not simulated (each only adds sinks)

House and vendor upkeep (a cottage is 1,200 gold a week), vendor wages, stable fees, ship deeds, potions, scrolls, deaths that lose
kit, crafting, and player trade. A character buys at most one deed and never places it.

## If supply still runs away after launch

Levers, in the order to try them, each an owner call: reagent and arrow prices toward the old-school level; the house upkeep rate
(`H.upkeepRate`, 4 % of the deed a week); the repair price (`SF.NPC_REPAIR.perPoint`). Watch `game.econ_totals` (sources and sinks
per category) on the live realm; the sim's mix of play styles is an estimate.
