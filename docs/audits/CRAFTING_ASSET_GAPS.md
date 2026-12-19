# Crafting: asset gaps (CRAFT-01 first pass; CRAFT-15 owns the full manifest)

Measured 2026-12-16 in the built game `Shardfall_v0.311.html` (Chromium), by calling the GM inspector's own resolvers
(`gmiBagArt`, `gmiDollArt` in `src/gm-inspect.js`) for all 386 items. No art was made and no Ludo credits were spent.

## What is in place

| Surface | Result |
|---|---|
| Backpack icons, crafted outputs | 237 of 240 recipes' outputs have their own painted icon; 3 borrow another (`alias`) |
| Backpack icons, all items | 345 own, 40 borrowed, 1 with none (a category glyph) |
| Paper-doll tiles, wearable items | 106 own, 1 borrowed (the crook) |
| Furniture in houses | every SBX-1 piece names its paintings (`F.LIST` facings); drawn by `src/furniture-ui.js` |

## Known gaps (from earlier programmes, not re-measured here)

- World sprites: 17 weapons draw a stand-in model (GM equipment programme). The old "5 armour sets clip on attack frames" note (QA-434 W1) no longer holds: on the current sheets attack clips never touch the cell edge; only Death and Hit do, for every outfit (QA S6B-2, needs a wider cell).
- World sprites per material: not measured here (the resolver needs a live character). CRAFT-15 runs the inspector in a session.

## Gaps the plan creates (art needed later; nothing to make now)

| Need | Comes from | Notes |
|---|---|---|
| Material tool icons (metal head + wooden handle) for 6 work tools × 10 metals, wooden tools × 7 woods | CRAFT-04 | **Recolour, not new paintings**: one mask per tool (head, handle) through the existing recolour pipeline; 0 credits if the masks are painted on the owner's PC |
| Exceptional marker | CRAFT-03 | A small maker's-stamp glyph in the item tooltip and on the icon corner; no glow (principle 20) |
| Textile chain items (wool, flax, yarn, thread, bolt of cloth), spinning wheel, loom | CRAFT-06 | New icons + 2 furniture paintings; a priced Ludo batch for the owner, or Blender on his PC |
| Instruments, doors, signs | CRAFT-07 | Paintings for placeable items |
| Potion family icons | CRAFT-09 | Recolours of the vial icon |

Blender work waits for the owner's PC (he is away). Any Ludo use needs a priced batch and his yes.
