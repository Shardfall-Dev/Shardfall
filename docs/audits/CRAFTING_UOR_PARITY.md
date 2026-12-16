# Crafting: UO Renaissance parity matrix (CRAFT-02 first pass)

Reference only: Anniabreen keeps its own names, art and numbers (CLAUDE.md, STANDING_DECISIONS.md). "The era" means Renaissance,
May 2000, up to the publishes before late 2001, as `docs/design/UOR_AUDIT_AND_PLAN.md` fixed it: **bulk orders (Publish 14,
14 November 2001), runic tools, coloured woods and spined/horned/barbed hides, masonry, glassblowing and player-built ships are
after the era.** Ideas from after the era are allowed under our own names (owner, 2026-12-13).

Status words: **Implemented**, **Partial**, **Missing (required)**, **Excluded** (on purpose), **Later** (optional after launch),
**Ours** (an Anniabreen improvement). Rows marked *verify* rest on the lead's knowledge of the era, not on a source read today; the
CRAFT-02 worker confirms them against uo.com's publish notes and era guides and fills the item-by-item matrix from
`docs/crafting/manifests/recipes.json`.

## 1. By profession

| Profession | In the era | Here (v0.311) | Status | Notes |
|---|---|---|---|---|
| Mining | Ore by skill, coloured ores from dull copper to valorite, smelting at a forge (Mining) | 10 metals incl. mithril (ours), gates, regional and dungeon ore (`SF.DUNGEON_ORE`) | Implemented + Ours | Iron smelting is Blacksmithy here, coloured smelting Mining (CR-QA-006) |
| Blacksmithy | All metal weapons and armour, coloured-metal armour with bonuses, exceptional, mark, repair, smelting gear back (salvage) | 65 recipes, every metal, exceptional, mark, repair | Partial | 7 weapons without recipes; no cheap high-skill products; salvage action to verify |
| Tailoring | Clothing, leather/studded/bone armour, bags, bandages; exceptional and mark on clothing and armour (*verify* clothing) | 32 recipes, quality on clothing and armour | Partial | No bags, pouches, sashes, aprons, hats beyond the cap, bedrolls |
| Textiles | Sheep shearing, flax, cotton; spinning wheel to yarn/thread; loom to cloth and folded cloth | none: cloth is bought | Missing (required) | CRAFT-06 |
| Carpentry | Furniture, chests, crates, staves, shields, instruments, training dummies, some house add-ons | 29 recipes (22 furniture), staves, shields | Partial | No instruments, doors, signs; furniture has no quality or wood |
| Lumberjacking | Logs (one wood type in the era), boards | 7 woods (ours) | Implemented + Ours | Coloured woods are post-era; ours |
| Tinkering | Tools of every trade, keys, lockpicks, gears/springs/hinges, clocks, sextants, jewellery, traps | 13 recipes, no tools | Missing (required) | The industrial heart of the era is missing here (CRAFT-08) |
| Bowcraft/Fletching | Bows, crossbows, heavy crossbows, shafts, arrows, bolts (shafts + feathers) | 7 recipes, arrows from pine + iron shard | Partial | No shafts/feathers chain (CRAFT-10 decides) |
| Alchemy | Refresh, heal, cure, poison, agility, strength, explosion, night sight in 2–4 strengths; empty bottles bought | 8 recipes | Partial | Families incomplete (CRAFT-09) |
| Inscription | Scrolls of 8 circles, blank scrolls bought, spellbooks (*verify* craftable in era) | 64 scrolls + rune tome (ours, post-era) | Implemented | Buy-back arbitrage (CR-EC-02) |
| Cartography | Local, city, sea charts, world maps; treasure maps decoded | 4 maps; treasure maps exist (MP-05-09f) | Partial | Maps lack a use; decoding is in place |
| Cooking | Bread, pies, meats, fish, cakes, simple food | 8 recipes | Partial | CRAFT-12 |
| Fishing | Fish, deep-sea fishing, SOS bottles, special catches | Fishing, deep sea, bottles, wrecks (UOR-6d) | Implemented | Rods have no quality |
| Skinning (via a knife) | Hides, meat, feathers from creatures | Hides by creature, meat, sinew, bone, silk | Implemented + Ours | Hide types are post-era (ours) |
| Musical instruments | Carpentry | NPC only | Missing (required) | CRAFT-07 |
| Boat building | Bought as deeds from shipwrights in the era | Ship deeds from NPCs (UOR-6) | Implemented (era) | Player-built hulls are post-era: Later |
| Masonry, glassblowing | Not in the era | none | Excluded for launch / Later | Use existing skills if ever added |
| Jewellery | Tinkering, gems (*verify*) | Blacksmithy rings, bracelets, necklaces | Partial | No gems, no quality |
| House construction | Deeds bought from architects; add-ons bought | Deeds from Oswin Marl, upkeep, lock downs, home stations (ours) | Implemented | |

## 2. By system

| Feature | In the era | Here | Status | Justification / action |
|---|---|---|---|---|
| Exceptional quality | Weapons, armour, shields; some clothing and tools (*verify*) | weapon, shield, armor, clothing | Partial | Owner rule: every manufactured product (CRAFT-03) — **Ours** beyond the era |
| Maker's mark | GM crafter's name on exceptional items | GM + exceptional + asked; `creatorId` on every quality item | Implemented for quality items | Extend with CRAFT-03 |
| Coloured-metal armour bonuses | Yes | `EQ.METAL_ARMOR` protection/durability/weight | Implemented | Balance vs PvP: keep inside gear-gap targets |
| Material choice for tools | No (tools were plain) | No | **Ours** (planned) | Owner rule 5/6 (CRAFT-04) |
| Tool uses | Tools had limited uses (*verify* numbers) | 100 per tool | Implemented | Per-tool and per-material maximums (CRAFT-04) |
| Repairs | Smith at anvil, tailor and carpenter for their goods; durability loss | Yes, kits + skill; NPC repair for gold | Implemented + Ours | |
| Salvage (smelting gear) | Smith at a forge | `salvage` basis stored; action *to verify* | Partial | CRAFT-05 |
| Player vendors | Hired in houses | Hired in houses, wages as a sink | Implemented | Filters and history (CRAFT-17) |
| Bulk orders | After the era (Publish 14) | Work orders (SBX-3, our name) | Ours | Keep rewards modest; player demand first |
| Runic tools | After the era | none | Excluded | Power creep; no |
| Crafting gump | Category tree + item list + make last | Station windows | Partial | CRAFT-14 |
| Make last / make N | Yes (*verify* "make last") | Batch up to 20 | Partial | CRAFT-14 |
| Specialist crafting skills (e.g. masonry) | No | No | Excluded for launch | |
| Commissions with escrow | None in the game (players used trust) | Contracts with escrow (SBX-4) | Ours | Extend item matching (CRAFT-18) |
| Resource purchase orders | None | none | Ours (planned) | CRAFT-18 |

## 3. Meaningful departures

1. **Exceptional everything** (owner principle 4): in the era most consumables had no quality. Here they will, but the
   combat-relevant ones (potions, bandages, ammunition, scrolls) get small or prestige-only bonuses (CRAFT-03, section 4).
2. **Material tools** (owner principle 5): new. Tools gain uses and prestige, never rare-ore or exceptional-chance power.
3. **Coloured woods and hides**: post-era here already; they stay, with clear uses (CRAFT-04/06/07).
4. **Commissions and purchase orders**: no era counterpart; they replace trust with escrow in a full-loot world.
5. **NPC armour as a Poor-quality safety net** (proposed in `PLAYER_ECONOMY_ARCHITECTURE.md`): in the era NPC smiths sold
   ordinary armour at full quality; here NPC gear would be the floor, not the competitor.
