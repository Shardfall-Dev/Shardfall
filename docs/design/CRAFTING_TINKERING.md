# Crafting: Tinkering (CRAFT-08)

Tinkering is the trade that makes the parts other trades use. CRAFT-04 already made the six work tools tinker products.

- **Components** (any metal, metal rides on the stack like rivets): gears (diff 45, 4 per ingot), springs (diff 60, 4 per ingot), hinges (diff 35, 4 per ingot; blacksmiths keep their own pair recipe).
- **Instruments no longer need loot.** Sextant (2 ingots, 2 gears), spyglass (diff 82; 3 gears, 1 spring) and clockwork movement (diff 95; 6 gears, 4 springs) use ordinary iron. The bell-bronze shard stays as a loot item and chest drop, but no recipe requires it (CR-EC-04).
- **Training.** The seeded GM run (`node tools/crafting/registry.js --progress`) falls from about 97k to about 75k gross gold; every window up to 100 is covered by iron recipes.
- **Not built, on purpose:** blank keys (a key is bound to the lock that made it, so a blank does nothing), standalone locks (lockbox untouched, it was just fixed in CR-QA-001) and glass (spyglass lenses). Revisit with CRAFT-16 (prices) and the housing lock work.
- Component prices (gear 2, spring 3) are placeholders under CRAFT-16.
