# Crafting tool system (CRAFT-04 design: material tools, uses, provenance)

Status: **built in CRAFT-04** (sections 1–3, 6, 7; the NPC "Poor" tools of section 5 wait for the owner's economy call). Lute uses are not built. Owner brief: Crafting Master Plan V2.0 section 10. Today: `SF.WORK_TOOLS` (hatchet, pickaxe, rod,
tongs, sewing kit, knife) with `SF.TOOL_USES = 100`; one use per resolved attempt (`SF.spendTool`, server `gather.ts spendTool`);
a tool at 0 uses is removed; a worn tool sells pro rata (`SF.sellPrice`); work orders hand out "fine" tools with 300 uses
(`src/workorders.js`). **None of the six work tools can be crafted** (`docs/audits/CRAFTING_RECIPE_GAPS.md`).

## 1. Item fields

| Field | Meaning | Today | After |
|---|---|---|---|
| `uses` | uses left | yes (absent = 100) | unchanged meaning |
| `maxu` | maximum uses of this tool | — | new; absent = 100, or 300 for a legacy `fine` tool |
| `material` | head metal / wood | — | new; absent = iron (metal tools) / pine (wooden tools) |
| `quality` | normal / exceptional / low | — | new (CRAFT-03 `tool` profile) |
| `creatorId`, `creatorName`, `maker` | provenance | — | as every crafted item (CRAFT-03 section 6) |
| `kgMul` | weight from material | used by gear | applies to tools |

`maxu = round(base × materialMul × qualityMul)`; `qualityMul` = 1.5 exceptional, 1.0 normal, 0.75 low (NPC "Poor" tools, see
the economy architecture). A new tool has `uses = maxu`.

## 2. Material multipliers (owner's initial table, kept)

| Metal | Normal | Exceptional | Mass | | Wood | Normal | Exceptional | Mass |
|---|---:|---:|---:|---|---|---:|---:|---:|
| Iron | 1.00 | 1.50 | 1.00 | | Pine | 1.00 | 1.50 | 1.00 |
| Dull copper | 1.10 | 1.65 | 1.00 | | Oak | 1.15 | 1.725 | 1.08 |
| Shadow iron | 1.25 | 1.875 | 1.08 | | Ash | 1.20 | 1.80 | .88 |
| Copper | 1.15 | 1.725 | .90 | | Yew | 1.30 | 1.95 | .98 |
| Bronze | 1.35 | 2.025 | 1.05 | | Heartwood | 1.60 | 2.40 | 1.08 |
| Golden | 1.00 | 1.50 | .80 | | Bloodwood | 1.50 | 2.25 | .95 |
| Agapite | 1.50 | 2.25 | 1.00 | | Frostwood | 1.40 | 2.10 | .78 |
| Verite | 1.70 | 2.55 | .82 | | | | | |
| Valorite | 2.00 | 3.00 | .95 | | | | | |
| Mithril | 2.25 | 3.375 | .45 | | | | | |

Metal multipliers are the owner's; wood multipliers are the lead's proposal in the same spirit (CRAFT-04 worker tunes them). The
masses are the existing material masses. These multiply **uses only**: no tool material changes gathering yield, rare-ore chance,
crafting success or exceptional chance (section 10 of the brief; CRAFTING_QUALITY_ARCHITECTURE.md section 3).

## 3. Tools, base uses and makers

| Tool | Exists | Base uses | Material | Made by (proposal) | Used for |
|---|---|---:|---|---|---|
| Pickaxe | yes | 100 | metal | Tinkering (tongs, bench) or Blacksmithy | mining strokes |
| Hatchet | yes | 100 | metal | Tinkering / Blacksmithy | felling (also a weapon) |
| Smith tongs | yes | 100 | metal | Tinkering | all anvil work, tinker metal work |
| Skinning knife | yes | 100 | metal | Tinkering / Blacksmithy | skinning, carpentry and bowcraft (the game's wood tool) |
| Sewing kit | yes | 100 | none (fixed) | Tailoring | tailoring |
| Fishing rod | yes | 100 | wood | Carpentry or Bowcraft | fishing |
| Scribe's pen, map pen | yes (crafted) | 100 | none | Tinkering (today) | inscription, cartography |
| Lockpick | yes (crafted, stack) | consumable | none | Tinkering | quality changes break chance only |
| Repair kit | yes (crafted) | single use | none | Tinkering | quality changes the max-durability risk only |
| Musical instrument (lute) | yes | 100 (new) | wood | Carpentry | bard skills |
| Mortar and pestle, saw, scissors, drawknife, shovel | **no** | — | — | — | **Not added at launch**: each would split an existing tool's job and add a purchase without a new activity. Revisit only if CRAFT-02 finds a real gap |

Smithing has no separate hammer: tongs are the smith's tool (CRAFTING_RECIPE_GAPS.md). Keep it.

## 4. Economics (worked example; CRAFT-16 sets real numbers)

Cost per 1,000 uses = tool cost × 1,000 / maxu. Illustration with a pickaxe of 2 ingots + 1 log (Tinkering, chance ~0.9 at GM,
about 35 gold of inputs at list):

| Pickaxe | maxu | Cost if iron ingots trade at 16 | per 1,000 strokes | If the metal trades at 4× iron (64) | per 1,000 strokes |
|---|---:|---:|---:|---:|---:|
| Iron, normal | 100 | 35 | 350 | — | — |
| Iron, exceptional | 150 | 35 | 233 | — | — |
| Valorite, normal | 200 | — | — | 131 | 655 |
| Valorite, exceptional | 300 | — | — | 131 | 437 |
| Mithril, exceptional | 338 | — | — | 131 (if same) | 388, and less than half the weight |

So a valorite tool is cheaper per use only while valorite ingots trade under twice the iron price; rarity should keep them above
that, so **iron stays the economical tool, premium tools sell convenience (fewer replacements, lighter packs) and prestige**,
as the brief asks. Golden tools: prestige only. The CRAFT-21 sim must report the real cost per 1,000 uses from market prices.

## 5. Bootstrap and safety net

- NPCs keep selling the six basic tools as **essentials** (`SIM.mktHave` never lets an essential run out). Proposal: NPC tools are
  iron, quality `low` ("Poor"), `maxu` 75, at a price near their input cost. A new player can always work; a player-made iron
  tool (100 or 150 uses) is better value.
- Starter kits keep giving starter tools (`SF.STARTER_KIT`, `SF.CREATION.kit`), flagged `starter` as today (no resale).

## 6. Migration (no refill, ever)

- A tool with no `maxu`: `maxu = 300` if `fine`, else `100`; `uses` stays exactly as it is (absent = `maxu`).
- No tool's `uses` is ever raised by a load, a trade, a bank move or a migration (test it: CRAFT-20 tool tests).
- `SF.sellPrice` uses `uses / maxu` (fixes CR-QA-005: the fine tool selling at 3×).
- Online: tools live in item `props`; absent fields read as above, so no database migration is needed. Offline saves: the same
  defaults at read; a stored default, if ever wanted, follows the save-format rule (bump, migration, backup, test).

## 7. Tests the build stage must add

Normal and exceptional `maxu` per material; wear per action; breakage at 0; no refill through trade, bank, vendor, death, restart,
migration; `sellPrice` by `uses/maxu`; material gates on making the tool; tool material never changes yields or chances
(a seeded comparison of 10,000 strokes with iron and valorite pickaxes gives identical ore).
