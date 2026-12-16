# Crafting material system (CRAFT-04 design, materials part)

Status: **design, not built.** Owner brief: Crafting Master Plan V2.0 principles 5, 10, 11 and section 10. The material tables
exist and stay the single source (`SF.METALS`, `SF.WOODS` in `src/rules.js`; `EQ.HIDES`, `EQ.FIXED`, `EQ.METAL_ARMOR` in
`src/equipment.js`); snapshot in `docs/crafting/manifests/materials.json`. This doc says where each family is used and adds one
table: tool durability by material (in [CRAFTING_TOOL_SYSTEM.md](CRAFTING_TOOL_SYSTEM.md)).

## 1. Families and gates (today, unchanged)

| Family | Members | Gate today | Used by today |
|---|---|---|---|
| Metal | iron, dull copper, shadow iron, copper, bronze, golden, agapite, verite, valorite, mithril | Mining (dig + smelt) 0–100, Blacksmithy (work) 0–98 | 56 smithing recipes, fittings (rivets/nails/hinges carry the metal), studded leather's rivets (secondary) |
| Wood | pine, oak, ash, yew, heartwood, bloodwood, frostwood | Lumberjacking (fell) 0–100, work gate 0–95 | 5 bowcraft, 5 carpentry recipes (staves, shields, bows) |
| Hide | regular, thick, wolf, spined, horned, troll, barbed, dragon | Tailoring 0–95 | 14 leather and studded pieces |
| Fixed | cloth, bone, dragon scale | — | cloth and bone pieces, dragon-scale armour |

Every metal and wood multiplies durability and carried mass; metals and hides change protection and value. These stay balanced by
the gear-gap targets (Weapon Balance v2, B1–B7) and are not touched by this plan except through new uses.

## 2. Where materials apply (rule)

A product takes a material choice only where the material is what the product is mostly made of and a player can see or feel it:

| Product class | Primary | Secondary | Why |
|---|---|---|---|
| Metal weapons, metal armour, metal shields | metal | — | today's rule |
| Bows, crossbows, staves, wooden shields | wood | — | today's rule |
| Leather and studded armour | hide | studded: rivet metal | today's rule |
| **Metal tools** (pickaxe, hatchet, tongs, knife, shovel if added) | metal (the head) | none at launch: the handle is plain wood | principle 5; a handle choice would multiply combinations by 7 for no gameplay (plan: "do not require secondary materials if this adds meaningless micromanagement") |
| **Wooden tools** (fishing rod, instruments, scribe's and map pens' shaft if wooden) | wood | — | principle 5 |
| Furniture and containers | wood (CRAFT-07) | — | look and value; durability for containers |
| Clothing, cloth goods | none (cloth is fixed; colour comes from dyes) | — | colour is the dye system's job |
| Potions, food, scrolls, maps, ammunition | none | — | a material would be nonsense |
| Jewellery | metal (CRAFT-13: gems later) | — | |

No other combinations are added. "Every appropriate product" means these.

## 3. Every material has a job

| Material | Job that keeps it wanted | Owner guard-rail |
|---|---|---|
| Iron | the economical default for gear and tools; cheapest per use | must stay the sensible choice for most players |
| Dull copper, copper, bronze | early premium: a bit more durability, cheap colours for guild kit | |
| Shadow iron, agapite, verite | mid premium; verite and copper are lighter | |
| Golden | prestige: a colour and a name, durability like iron (tools ×1.0) | no power |
| Valorite | top durability | not a must-have: priced by rarity, not by NPCs |
| Mithril | the light one (mass .45) | must not beat valorite on durability for armour (it does not: 1.30 vs 1.45) |
| Woods | weight and durability for bows, staves, rods, furniture; colours for furniture | |
| Hides | protection and small resistances; rare dragon hide | |

## 4. NPC prices of materials

Coloured ores, ingots, logs and hides list at the plain material's price, and NPCs buy them back at 40 % of that (CR-EC-03). That
is a floor, not a market: no NPC sells coloured ingots, so their real price is set by players. Keep it (it stops NPC arbitrage on
rare materials) and show players the floor honestly ("A shop pays the iron price for any ingot"). CRAFT-16 confirms.

## 5. Visual rule

A material colours the part that is made of it: a valorite pickaxe has a valorite head and a plain handle; a yew rod is yew;
studded leather shows the hide and the rivet metal where the art allows. Through the existing recolour masks; see
`docs/audits/CRAFTING_ASSET_GAPS.md`.
