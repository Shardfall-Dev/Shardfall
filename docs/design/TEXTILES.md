# Textiles: wool, flax, spinning and weaving (CRAFT-06)

Stage CRAFT-06 of the Crafting Master Plan V2.0 (`CRAFTING_MASTERPLAN_V2.md`, tracker `CRAFTING_TRACKER.md`). Rules in
`src/textiles.js` (`SF.TEXTILE`), loaded by the game and the server (`shared/game-rules-adapter.js`). Tests:
`tests/server/unit/textiles.test.ts`, and the home-station test in `tests/server/unit/housing.test.ts`.

## 1. What a player gets

Before this stage cloth only came from a tailor's shelf. Now a tailor can run the whole chain:

| Step | Where | Skill | In | Out |
|---|---|---|---|---|
| Wool | carve a sheep's remains (any blade) | none | — | 2–3 wool, beside its hide, meat and sinew |
| Flax | pick a farm crop row (forage, like reeds) | none | — | 1 flax (2 on grade 3+ ground) |
| Spin | spinning wheel | Tailoring 0, diff 15 | 1 wool / 1 flax | 3 balls of yarn / 3 spools of linen thread |
| Weave | loom | Tailoring 10 / 15, diff 35 / 40 | 4 yarn / 4 thread | 6 cloth |
| Bedroll | workbench, sewing kit | Tailoring 20, diff 40 | 6 cloth, 2 straps | 1 bedroll |
| Dye tub | workbench, carpenter's knife | Carpentry 40, diff 60 | 12 pine, 1 iron bar, 4 iron shards | 1 dye tub |
| Spinning wheel | workbench, carpenter's knife | Carpentry 30, diff 50 | 8 logs (any wood), 2 iron shards | home station `spin` |
| Loom | workbench, carpenter's knife | Carpentry 45, diff 65 | 16 logs (any wood), 4 iron shards | home station `loom` |

A sheep makes about 11 cloth; a robe takes 8. Woven cloth is the existing `cloth` item, so every garment, rug, banner and bandage
works unchanged and never cares where its cloth came from.

## 2. Stations

The spinning wheel and the loom are SBX-1b home stations (`src/furniture.js` `SF.FURN`, stations `spin` and `loom`): made by a
carpenter or bought from a tailor (300 and 500 gold, above their materials, so buying is the dearer road), locked down in a house,
used by its owner, co-owners and friends only, never through a wall. Offline they join `STATIONS` when the house is shown
(`src/furniture-ui.js`); online `World.homeStations` reads them from the house's lock downs and `craft.ts stationFor` checks them.
No public wheel or loom stands in a town (see §5).

## 3. Quality

Yarn, thread and cloth are commodities (`SF.QPROFILE.commodity`): exceptional is prestige only, no maker's mark, and never changes
a garment made from it. The bedroll and the dye tub use the tool profile (exceptional, mark at 100; no number changes). The wheel
and loom are placeables (prestige and mark), made of the wood chosen.

## 4. Economy

List prices: wool, flax, yarn and thread 1 gold each (cloth stays 2). The keepers keep selling cloth, bedrolls and dye tubs at their
old prices: whether NPC goods become a plainer safety net is the owner's CRAFT-16 call. Checked by the tests:

- bedroll: inputs 18 gold at list against a 10 gold buy-back and a 25 gold shelf;
- dye tub: inputs 56 gold against a 48 gold buy-back and a 120 gold shelf.

So neither prints gold at a keeper, and a crafter can undercut the shelf. Fibre to cloth is worth about what foraging reeds is
worth to a keeper (purses cap it, D-03).

## 5. Design calls taken in this stage (not owner-confirmed)

1. **Wool comes from carving a sheep**, not shearing a live one. Shearing is a later option.
2. **Flax grows on the existing crop rows** (game tile `T.CP`, 1,285 rows on the farms) as a forage ground. No world tile moved; the
   server's `resources.json` forage table and node layer were re-exported.
3. **Home stations only**: no public wheel or loom in a town yet (placing one changes a town's plan and its smoke tests). A tailor
   without a house buys cloth, as before.
4. **Bags are not in this stage.** A bag that holds items inside the backpack is a nested container: it touches the item model,
   trade, death loot, vendors and the save, which the rules call critical systems (architect design, then security review). It is
   tracked as CRAFT-06b.
5. Spinning and weaving need no hand tool: the wheel and the loom are the tools.

## 6. Art still needed (owner's PC, Blender)

Stand-ins are drawn until then; none of these spent Ludo credits.

- Spinning wheel and loom furniture paintings (two facings each, furniture-v1 kit), replacing the cart wheel and folding screen.
- Backpack icons for wool, flax, ball of yarn and spool of thread (stand-ins: mire silk, kindling, sinew, wick).
- Icons for the spinning wheel and the loom (stand-ins: cart wheel, folding screen).
- Optional: a flax look for the crop rows (they keep their green crop drawing today).
