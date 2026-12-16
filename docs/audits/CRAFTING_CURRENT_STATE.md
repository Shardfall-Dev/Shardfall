# Crafting: current state (CRAFT-01 runtime inventory)

Part of the Crafting Master Plan V2.0 ([CRAFTING_MASTERPLAN_V2.md](../design/CRAFTING_MASTERPLAN_V2.md)). Written 2026-12-16 by the
plan's lead thread. Every number here comes from a command that was run; how to run it again is in
[tools/crafting/README.md](../../tools/crafting/README.md).

## 1. Baseline

| | |
|---|---|
| Commit | `411859c` on `main` (2026-12-16, "Realm behind Cloudflare …") |
| Game version | v0.311 (`Shardfall_v0.311.html`) |
| Protocol | 8 (`shared/protocol.js` `PROTOCOL_VERSION`) |
| CI on that commit | all jobs green except `smoke (1)` (failure; not investigated here, not crafting-related as far as the job list shows) |
| Open PRs touching crafting | none (open: #565, #548, #507, #454, #422, #413, #377, #369, #115) |

## 2. How the registry was taken

`tools/crafting/registry.js` loads the rules the way the server does (`shared/game-rules-adapter.js`: `rules.js`, `procs.js`,
`skills.js`, `magery.js`, `equipment.js`, `stats.js`, `creation.js`, `dyebooks.js`, `disguise.js`, `boards.js`, `workorders.js`,
`furniture.js`, plus the house deeds and ship deeds) and then runs `SF.SK.addInscription()` as `src/game.js` and `world.ts` do.

**Check against the full game:** the built browser game `Shardfall_v0.311.html` was opened in Chromium and its `SF.RECIPES` and
`SF.ITEMS` read after load (Inscription added). Both lists matched the tool's lists exactly: **240 recipes and 386 items, no id
missing on either side.** No other module registers recipes or items at runtime.

Machine-readable output: [`docs/crafting/manifests/`](../crafting/manifests/) (`recipes.json`, `items.json`, `materials.json`,
`quality_profiles_current.json`, `tool_durability_current.json`, `npc_supply.json`, `progression.json`, `summary.json`).
`node tools/crafting/registry.js --check` says when they are stale.

## 3. The catalogue

240 recipes (237 distinct outputs; `bandage`, `silkband` and the old `ironbar`/`smelt_*` share outputs) and **1,262
recipe-material combinations** (every allowed primary times secondary material). The independent audit's 210 recipes were the four
core modules only; the extra 30 are furniture and home stations (SBX-1, 30) and the rune tome.

| Skill | Recipes | With quality | Material choice | Output also sold by NPCs | Inputs cost more than list price (GM) | Positive NPC buy-back margin | Named in a test |
|---|---:|---:|---:|---:|---:|---:|---:|
| Blacksmithy | 65 | 55 | 56 | 53 | 45 | 1 | 51 |
| Inscription | 65 | 0 | 0 | 41 | 6 | 48 | 15 |
| Tailoring | 32 | 26 | 14 | 21 | 11 | 1 | 32 |
| Carpentry | 29 | 6 | 5 | 9 | 1 | 3 | 27 |
| Tinkering | 13 | 0 | 0 | 8 | 2 | 4 | 10 |
| Mining (smelting) | 9 | 0 | 0 | 0 | 0 | 0 | 4 |
| Alchemy | 8 | 0 | 0 | 5 | 0 | 5 | 7 |
| Cooking | 8 | 0 | 0 | 2 | 0 | 1 | 5 |
| Bowcraft | 7 | 5 | 5 | 7 | 0 | 7 | 7 |
| Cartography | 4 | 0 | 0 | 0 | 0 | 4 | 1 |
| **Total** | **240** | **92** | **80** | **146** | **65** | **74** | **159** |

"Named in a test" means the recipe or output id appears as a string in `tests/`; it is a weak signal, not proof of coverage.

## 4. Existing systems that already meet parts of the plan (do not rebuild)

| Plan requirement | What exists | Where | Gap |
|---|---|---|---|
| Server-authoritative crafting | Every registry recipe is resolved by the server; one command per attempt (all or nothing), journaled, saved at once; batches up to 20 | `server/src/world/craft.ts`, `World.craft*` in `world.ts`, `docs/server/CRAFTING.md` | lockbox key (CR-QA-001); declared pre-commit tell window (section 6) |
| Exceptional quality, maker's mark | Weapons (38), shields (5), armour (41) and clothing (8): `SF.QUALITY_CATS` is `weapon, shield, armor, clothing`;: `quality`, `creatorId`, `creatorName`, `maker` (GM 100 + asked), durability ×1.10 | `SF.craftPlan`, `SF.craftOutputs` (`src/rules.js`), `EQ.QUALITY` | 148 of 240 recipes have no quality at all: tools, potions, food, ammunition, scrolls, maps, furniture, jewellery, bandages, fittings, smelted metal |
| Materials | 10 metals, 7 woods, 8 hides, fixed cloth/bone/dragon scale; gates, durability, mass, protection, value | `SF.METALS`, `SF.WOODS`, `EQ.HIDES`, `EQ.FIXED` | no tool uses a material; coloured ingots and logs price as iron/pine at NPCs |
| Tool wear | 6 work tools with 100 uses, worn tools sell pro rata; work-order "fine" tools with 300 uses | `SF.WORK_TOOLS`, `SF.spendTool`, `src/workorders.js` | no maximum-use field, no material, no maker; none of the 6 work tools can be crafted |
| Salvage | Metal gear remembers its ingot basis (`salvage`) | `SF.craftOutputs` | salvage action itself: not traced here (CRAFT-05 to verify) |
| Repairs (and a gold sink) | Player repairs with kits and skill; keepers mend for gold online and offline | `SF.repair*`, `SF.NPC_REPAIR`, #448, `docs/design/GOLD_SINKS.md` | none for this stage |
| Player vendors | Hired vendors in houses, listings, wages as a sink, security-reviewed | `server/src/world/vendors.ts`, `src/vendors-ui.js`, `docs/design/VENDORS.md` | filters by material/quality/maker, history; offline vendors wait for offline houses |
| Commissions with escrow | Board contracts (deliver, craft, bounty) with gold escrow | `server/src/world/contracts.ts`, `docs/design/CONTRACTS.md` (SBX-4) | no item matching on quality/material/maker/new-tool; no resource purchase orders |
| NPC bulk orders | Work orders from smiths, tailors, carpenters; capped pay from the keeper's purse | `src/workorders.js`, `docs/design/WORK_ORDERS.md` (SBX-3) | bowcraft/tinkering/alchemy orders noted as follow-ups there |
| Finite NPC stock and town gaps | Living market shelves with targets, restock, price band ×0.85–×1.5, sell curve ×0.6–×1.1; town factors; trade goods | `src/market.js`, `server/src/world/market.ts`, `shared/towntrade.js` | shelves restock from "afar" even without a town store; craft goods compete with player goods at prices below input cost |
| Shop purses | 1,000 start, +150/h, cap 3,000, per shop per realm | `server/src/world/purses.ts` (D-03) | caps NPC buy-back arbitrage realm-wide at 53 × 150 = 7,950 gold an hour |
| Furniture and home stations | 30 pieces, placement, turning, nudging; 5 home stations usable by owner/co-owners/friends | `src/furniture.js`, `src/furniture-ui.js` (SBX-1a/1b) | furniture has no quality or wood choice |
| Dyeing | Dye tubs and pots; tub uses | `src/dyebooks.js` (UOR-1c) | none for this stage |
| Economy sims | 30-day full play and `--sandbox` (crafters, work orders, vendors, contracts) with conservation audits | `npm run test:economy`, `tests/server/economy/` | no per-profession market share by value; no population scaling 20–3,000 |
| Weapon balance | 49 weapons tuned with B1–B7 targets | `docs/combat/WEAPON_BALANCE_V2.md`, `tools/combat/weapon_balance.js` | any quality/material change to weapons must re-run it |
| Crafting UI | Offline station windows (`src/game.js` `openCraft`, `src/equipment-ui.js`), online (`src/online.js` `cmake`), Steam Deck module | | search, favourites, previews by quality, cost estimate (CRAFT-14) |

## 5. Verified working (executed 2026-12-16)

- The 10 crafting unit tests (`tests/server/unit/craft.test.ts`) and the work-order tests pass (`node --import tsx --test`, 10/10).
- Every recipe at its default material yields a valid plan at GM (no NaN chances, every input item exists) — `registry.js`
  builds `craftPlan` and a simulated `craftOutputs` piece for all 240.
- Every crafted output has a backpack icon: 237 their own painted icon, 3 borrowed (`gmiBagArt` run in the built game for all 386
  items; 1 non-crafted item has none). Every wearable crafted piece resolves a paper-doll tile (106 own, the crook borrowed).
- The GM progression runs (5 seeds per skill, real `SK.use` gains) reach 100.0 in every crafting skill except Mining, which crafting
  alone cannot train from 0 (its smelts start at 65; Mining rises by gathering).

## 6. Confirmed bugs

| Id | Bug | Evidence | Fix |
|---|---|---|---|
| CR-QA-001 | Online, the lockbox's key is added after the capacity-checked transaction: a pack exactly full with the box goes 0.1 kg over | Reproduced: pack cap 72 kg, after crafting `packKg 72.1` (script on `craft.ts attempt`; now the test in `tests/server/unit/craft.test.ts`, which fails without the fix) | Fixed in this PR: the attempt reserves room for the key before the roll (`craft.ts byproductRoom`, and `game.js` offline); regression test in `tests/server/unit/craft.test.ts` |
| CR-QA-004 | Offline, a crafted trapped box is never armed with its maker's power: the line that does it sits inside a `//` comment in `src/game.js` (finishCraft) | Read in `src/game.js` (the `trapbox` statement follows the lockbox comment); arming later uses the default power 20 | Fixed in this PR |
| CR-QA-005 | A work-order "fine" tool (300 uses) sells as 3× a new tool, because `SF.sellPrice` divides uses by `SF.TOOL_USES` (100) | `SF.sellPrice` in `src/rules.js`; `fine()` in `src/workorders.js` | Fold into CRAFT-04 (max uses per tool) |
| CR-QA-006 | Basic iron smelting is Blacksmithy (`ironbar`, forge) while coloured smelting is Mining | `SF.RECIPES` ironbar vs `smelt_*` | Design call in CRAFT-05 (not a crash; affects who can bootstrap) |

## 7. Declared risk, not a confirmed bug

Online, a crafting attempt is told to the page before its write commits (`docs/server/CRAFTING.md` line 57: it is a world-tick
task, not a client request, so MP-02-03's confirm-after-commit does not cover it). By design a crash in that moment loses that one
attempt (inputs and piece roll back together) and cannot duplicate, because later value commands for the same character wait in
its write queue. **Not tested here.** (CRAFT-19a has since tested it, `tests/server/craft-crash.test.ts`: no duplicate, no lost
property; it also found the attempt was never confirmed, a failed write was silent and the piece could be moved before its write
committed, all fixed there.) CRAFT-19 must prove it with a kill between tell and commit (the conservation harness,
`npm run test:conservation`, already kills the server with SIGKILL and can be pointed at crafting).

## 8. Unverified (needs a later stage)

- Salvage as a player action, and whether `salvage` survives every transfer (CRAFT-05, CRAFT-20).
- World sprites for every material of every crafted weapon and armour piece (the GM inspector needs a live character; QA-434 W1
  listed 5 armour sets clipping on attack frames and the GM programme 17 stand-in weapon models).
- Full merchant transactions for the arbitrage candidates (only `SF.sellPrice`, the rule the server's `economy.ts` calls, was run).
- Offline vs online parity for every recipe (online resolves every registry recipe by design; not exercised per recipe).
