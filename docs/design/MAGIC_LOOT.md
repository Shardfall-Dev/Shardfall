# Magic loot breadth (UOR-7a, 7b, 7c)

Stage UOR-7 of `docs/design/UOR_AUDIT_AND_PLAN.md`: more kinds of magic loot, in the spirit of the Renaissance era, under
Shardfall's own names. Offline and online use the same rules: `src/equipment.js` `SF.MAGIC_LOOT` (loaded by the game and by
the server's rules adapter). The server rolls every item on its own seeded stream (`server/src/world/items.ts`, `chests.ts`,
`treasure.ts`).

## What already existed

Before this stage a rare drop, a third-tier dungeon chest or a dug treasure item could carry one hidden property: weapon damage
+1/+3/+5/+7/+9, accuracy +5 … +25 skill, or armour +1 … +5. Item Identification named it with the old game's words. There
were no durability levels, slayers, wands, or magic jewellery and clothing.

## Item shapes (saved as item properties, no save-format change)

- `it.magic = { k, l, a?, d?, s? }`: `k`/`l` the first property and its level 1–5 (`dmg`, `acc` or `def`; older items have
  only these and keep working), `a` an accuracy level beside damage, `d` a durability level, `s` a slayer family id.
- `it.charm = { s, c, p, l }`: a charged item: spell id, charges left, power (the Magery the spell works at, 52–100) and level.
- `it.unid = true` until Item Identification names it.

## Properties and names

| Level | Damage | Accuracy | Armour | Durability |
| --- | --- | --- | --- | --- |
| 1 | honed (+1) | steady (+5) | stout (+1) | sturdy (+20 % condition) |
| 2 | keen (+3) | sure (+10) | warded (+2) | seasoned (+40 %) |
| 3 | rending (+5) | unerring (+15) | bastion (+3) | ironbound (+60 %) |
| 4 | sundering (+7) | hawkeyed (+20) | aegis (+4) | enduring (+80 %) |
| 5 | doomwrought (+9) | fated (+25) | adamant (+5) | everlasting (+100 %) |

A durability level raises the piece's maximum (and current) condition once, when it is made; repairs then work as for any piece.

**Slayers** (weapons, 15 in 100 magic weapons): double damage to one family of creatures, ×1.5 against a boss of it. The family is
the creature's ecology faction (`f`).

| Slayer | Factions |
| --- | --- |
| silvered | undead |
| consecrated | daemons |
| shattering | elementals, constructs |
| brutebane | orcs, giants |
| webcutter | arachnids |
| huntsman's | predators, harpies, lizardfolk |

## Charged items

- **Wands** (`wand`, the sceptre tile tinted by its wood, which shows its level): Arcane Arrow, Inflict Harm, Stumble, Cloud Mind,
  Sap Strength, Lesser Mend; from level 2 Cinderball; from level 3 Drain Mana, Greater Mend, Forked Lightning. Used from the backpack.
- **Charms** on a ring, bracelet, necklace, cloak, robe, boots or belt: Night Sight, Fleet Agility, Fox Cunning, Giant Strength;
  from level 2 Ward of Protection; from level 3 Mirror Ward and Blink Step; from level 4 Veil of Invisibility. Used while worn.
- Charges 5 to 5 + 5 × level (at most 30); power 40 + 12 × level (at most 100).
- A use is the spell's own preparation, then the charge is spent: no reagents, mana, scroll or Magery, never a fizzle, nothing
  learned. A broken preparation costs nothing and keeps the charge. The spell works at the item's power. A worn charm's spell goes
  off on the wearer at once; a wand's (and Blink Step's) is held and aimed like any prepared spell.
- An unidentified charged item cannot be used. An empty one stays (worth the plain price).
- Online: `cast { op: 'prep', spell, wand }` (`shared/protocol.js`); the server journals each charge as `spell.wand` (no gold).

## Drop tables

A creature's tier comes from its difficulty: under 50 none, 50+ tier 1, 60+ 2, 70+ 3, 80+ 4, 90+ 5, 95+ or a boss 6. The
dungeons' deeper levels and their scaled bosses are the hard creatures, so the tier follows the dungeon tiers t1–t6 without a
separate table. Each kill rolls once:

| Tier | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| Chance of one extra magic item | 3 % | 5 % | 8 % | 11 % | 15 % | 50 % |
| Highest level | 1 | 2 | 3 | 4 | 5 | 5 |

The extra item is a weapon (40 %), armour (30 %), a wand (15 %) or charged jewellery or clothing (15 %), always magic and
unidentified. The older rolls stay: a rare drop carries magic one time in three up to level 3 (a boss's always, up to 5); a
third-tier chest's gear half the time up to 3; dug treasure gear 8 in 10 up to the map's level. New: a second-tier chest holds an
extra magic item 5 in 100 (level 1), a third-tier chest 15 in 100 (level 3), and a treasure chest 10 in 100 per map level.

## Merchants

`SF.sellPrice` (`SF.GEAR_SELL`, owner rule 2026-12-03): an identified property adds value steps (0.2 each) to the material and
quality premium, inside the same ×2 cap, then wear reduces it. Damage and armour 0.5 a level, accuracy 0.3, durability 0.2, a
slayer 1; a charged item 0.25 a level plus 0.05 a charge. Unidentified items sell at the plain price. Shop purses (D-03) limit
what any shop can pay online, so the premium cannot make new gold beyond them.

## Not in this stage

Jewellery art (the rings and necklaces keep their slot silhouettes; renders wait on the owner's PC), recharging, crafting magic
items, and magic items in shops.
