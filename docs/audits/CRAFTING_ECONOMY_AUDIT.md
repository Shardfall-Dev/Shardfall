# Crafting economy audit (CRAFT-01 reproduction of CR-QA-002, CR-QA-003 and the progression costs)

Run 2026-12-16 on `main` `411859c` (v0.311) with `node tools/crafting/registry.js --progress` (about 10 seconds). Inputs are
priced at their NPC list price (`SF.PRICES`), as the independent audit did. That is a yardstick, not a market price: a miner who
digs his own ore pays in time, not gold. Expected cost per success at GM = inputs + failure losses × (1 − p) / p, where a failed
roll loses ceil(25 %) of each input (`SF.CRAFT_FAIL_LOSS`). Labour, tool wear, mana, travel and vendor fees are excluded.

## 1. CR-QA-002: production costs more than the NPC price — reproduced exactly

**65 of 240 recipes** cost more to make at GM than the item's list price; the audit's examples come out to the cent:

| Item | Expected cost at GM | List price | NPC shelf band (×0.85–×1.5) | NPC sellers |
|---|---:|---:|---|---|
| Bascinet | 241.31 | 30 | 25–45 | armourer, smith (7 counters) |
| Ringmail gloves | 160.98 | 22 | | armourer, smith |
| Ringmail sleeves | 225.31 | 35 | | armourer, smith |
| Plate chest | 453.93 | 95 | 80–143 | armourer, smith (7 counters) |
| Plate leggings | 344.92 | 70 | | armourer, smith |
| Plate arms | 309.59 | 60 | | armourer, smith |
| Chain tunic | 321.63 | 80 | 68–120 | armourer, smith (7 counters) |
| Dragon leggings | 2,670.82 | 360 | not sold | — |
| Dragon arms | 2,087.18 | 300 | not sold | — |

By skill: Blacksmithy 45, Tailoring 11, Inscription 6, Tinkering 2, Carpentry 1. 30 of the 46 armour and shield recipes are also
sold by NPCs, and for 18 of them the player's expected input cost is above the **top** of the NPC price band.

**Why.** Armour list prices (`src/equipment.js` piece `val`) were set when NPCs were the supply; recipe inputs follow weight (a plate
chest takes 25 ingots, an ingot lists at 16). The two tables were never reconciled.

**What it means.** While NPC counters restock armour (below) at a fraction of the input cost, an armour smith cannot sell an
ordinary normal-quality piece to anyone who can walk to a shop. Player armour has a market only for exceptional or coloured
pieces, and coloured ingots list at the iron price (`src/rules.js`: "NPCs ignore rare-material premiums").

## 2. NPC supply is finite but large

The living market (`server/src/world/market.ts`, `src/world.js` `SIM.mkt*`) keeps a shelf per counter: a target of 1–6 pieces for
gear, 10–120 for stackables (`SIM.mktTarget`), restocked by a quarter of the target each game hour (a game hour is 5 real
minutes: `SIM.CLOCK.dayMinutes` 120). Upper bound per real hour across the realm (all 53 shop counters, full restock):

| Skill | Crafted goods NPCs also sell | Units an hour, realm-wide (max) | Goods where the player's input cost is above the NPC price band |
|---|---:|---:|---:|
| Blacksmithy | 53 | 1,380 | 18 |
| Tailoring | 21 | 17,196 (mostly bandages) | 2 |
| Inscription | 41 | 4,203 | 0 |
| Bowcraft | 7 | 3,996 (arrows, bolts) | 2 |
| Cooking | 2 | 2,844 | 0 |
| Tinkering | 8 | 2,235 | 0 |
| Alchemy | 5 | 624 | 0 |
| Carpentry | 9 | 216 | 0 |

Example: up to 21 plate chests, 21 chain tunics and 42 bascinets an hour. For a launch population of 20–500 that covers all
ordinary armour demand. Shelves of goods made from a raw material draw on their town's store and otherwise come back at a fifth of
the rate; Abeerdoom is "supplied from afar" (full rate). Full numbers per good: `npc_supply.json` `craftedSupply`.

## 3. CR-QA-003: NPC buy-back above cost — reproduced, bounded, still worth fixing

**74 recipes** sell back to a shop (`SF.sellPrice`, 40 % of list, the rule the server's `economy.ts sellPrice` calls) for more
than they cost to make. The audit's examples reproduce: sea chart 4.08 → 24, world map 8.64 → 44, `insc_magery_51` 11.71 → 80,
`insc_magery_59` 22.86 → 104, a bundle of 20 arrows 4.08 → 20.

| Skill | Candidates | Largest margin per craft |
|---|---:|---:|
| Inscription | 48 | 81 (circle 8 scroll) |
| Bowcraft | 7 | 24 (composite bow) |
| Alchemy | 5 | 6.8 (deadly poison) |
| Cartography | 4 | 35 (world map) |
| Tinkering | 4 | 3 |
| Carpentry | 3 | 4.9 |
| Blacksmithy, Tailoring, Cooking | 1 each | under 4 |

**How far it scales online.** Not infinitely. Three limits exist in the code:

1. Every shop pays only from its purse (D-03): 1,000 at start, +150 an hour, cap 3,000. With 53 shop counters the whole realm's
   buy-back is at most about **7,950 gold an hour** plus what the purses hold (`npc_supply.json` `realmBuybackCeilingPerHour`).
2. Selling a good the keeper itself sells raises its shelf and lowers what it pays, down to ×0.6 (`SIM.mktSellMul`).
3. Mana for scrolls (one spell's mana per attempt).

**Why it still matters.** Circle 5–8 scrolls and all four maps are sold by **no** NPC (owner call: circle 5–8 scrolls are loot only),
so limit 2 never applies to them: a cartographer turning NPC blank maps (4 g) into world maps (44 g back) every ~1.75 s, or a scribe
doing the same with high-circle scrolls, can draw the realm's purses down by themselves at low population. That is gold created
from NPC inputs, it competes with the 25–40 % sink target, and it turns Inscription and Cartography into NPC-arbitrage trades
instead of player-market trades. **Not executed here:** the full sell transaction through `World.counter` with real purses and the
glut curve. CRAFT-16 must run it (the sandbox sim already has the hooks).

## 4. Profession progression (gross gold to GM)

Five seeded runs per skill with the real gain rules (`SK.use`, `SK.CRAFT_WINDOW`), choosing at each step the recipe with the best
expected gain per gold of inputs. Output's resale value is not credited (same gross measure as the audit).

| Skill | Attempts to GM (avg) | Gross inputs at list (avg) | Audit (other strategy) |
|---|---:|---:|---:|
| Blacksmithy | 4,995 | 226,650 | 3,733 / 53,320 |
| Tinkering | 4,320 | 96,852 | 4,803 / 150,412 |
| Carpentry | 4,353 | 67,851 | 3,804 / 35,594 |
| Bowcraft | 3,983 | 62,764 | 3,760 / 28,908 |
| Tailoring | 5,155 | 52,633 | 4,156 / 44,667 |
| Alchemy | 4,202 | 45,040 | 4,150 / 44,099 |
| Cooking | 4,247 | 37,158 | 4,286 / 37,086 |
| Inscription | 4,287 | 33,768 | 4,136 / 32,564 |
| Cartography | 4,918 | 23,981 | 5,005 / 24,537 |
| Mining | — | — | crafting cannot train it from 0 (smelts start at 65) |

The attempt counts agree with the audit (about 4,000–5,000 everywhere). The gold depends heavily on which recipes a trainer picks,
so the absolute gold is not a stable finding; two causes are:

- **Tinkering**: the only recipes with difficulty above 80 are the spyglass and the clockwork, and both need bell-bronze shards,
  which are **loot only** (45 each at list). There is no cheap high-skill tinker product.
- **Blacksmithy**: every recipe whose gain window covers 90–100 is a 15–25 ingot piece (helms, plate, great axes). There is no
  cheap high-difficulty smithing product (UO's answer was coloured ingots raising the difficulty of small items; here a coloured
  metal raises difficulty only up to `gate + 15`).

Training is meant to cost something, and much of the output can be sold; but the cost should come from time and from goods other
players want, not from loot-only inputs. CRAFT-08 and CRAFT-05 carry this.

## 5. Sinks and sources (not re-run)

The 30-day sims of 2026-12-12 (#448) put recurring online sinks at 30–35 % of new gold; the trade-goods change of 2026-12-14
(#551) measured 33.0 % and 31.6 % (seeds 1 and 492). This audit did not re-run them (cost). Every economy change in the crafting
plan must re-run `npm run test:economy -- --sandbox` and `node --import tsx tools/economy/trade_routes.ts`.

## 6. Findings to carry

| Id | Finding | Kind | Stage |
|---|---|---|---|
| CR-EC-01 | NPC armour and weapons undercut player production by construction (list prices vs recipe inputs) | Economic design | CRAFT-16 then 05/06 |
| CR-EC-02 | NPC buy-back above input cost for 74 recipes; scalable to the realm purse ceiling for goods no NPC sells (maps, circle 5–8 scrolls) | Economic design / faucet | CRAFT-16 (prices), 11 |
| CR-EC-03 | Coloured ingots, ores, logs and hides price as the plain material at NPCs | Design choice to revisit | CRAFT-16 |
| CR-EC-04 | Tinkering's top windows need loot-only bell shards | Progression design | CRAFT-08 |
| CR-EC-05 | No cheap high-difficulty smithing product | Progression design | CRAFT-05 |
| CR-EC-06 | Market share by profession and by value is not measured by any sim | Missing measurement | CRAFT-21 |
