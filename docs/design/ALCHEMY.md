# Alchemy as a trade (CRAFT-09)

Crafting Master Plan V2.0, stage CRAFT-09. Rules: `src/alchemy.js` (`SF.ALCH`), keg panel `src/alchemy-ui.js`, server `World.useItem` and `World.kegOp` (`server/src/world/world.ts`), test `tests/server/unit/alchemy.test.ts`.

## 1. Potion families

Every potion is an `SF.CONSUMABLES` entry on its family's cooldown and the shared `SF.CONSUME_GAP` (1.2 s). Offline (`game.js useConsumable`) and online (`World.useItem`) read the same entry.

| Family | Strengths (id: effect) | Cooldown | Alchemy min | NPC sold |
|---|---|---:|---:|---|
| Healing | `draught_lesser` 12 HP · `draught` 24 · `greater_draught` 40 | 16 s | 0 / 25 / 55 | regular only |
| Cure | `antidote_lesser` (lesser and regular poison) · `antidote` (any) | 10 s | 0 / 15 | regular only |
| Refresh | `stamtonic` 25 · `stamtonic_greater` 60 | 14 s | 10 / 50 | regular only |
| Mana | `manatonic` 20 | 20 s | 30 | yes |
| Strength | `elixir_str` +5 STR 90 s · `elixir_str_greater` +10 STR 120 s | 30 s | 35 / 70 | no |
| Agility | `elixir_agi` +5 DEX 90 s · `elixir_agi_greater` +10 DEX 120 s | 30 s | 35 / 70 | no |
| Night sight | `nightsight` 300 s | 10 s | 20 | no |
| Explosion | `cinder` 15 · `cinder_greater` 24 (+5 × Alchemy/100) | 14 s | 40 / 75 | regular only |
| Poison | lesser, regular, greater, deadly (unchanged, `src/skills.js`) | — | 0 / 15 / 55 / 90 | — |

Not added on purpose: a greater mana potion (mana is a combat resource; one strength keeps casters' sustain where Weapon Balance v2 measured it) and a greater cure (the regular antidote already cures every tier).

## 2. Vials and bottles

The empty vial is the game's one bottle. Alchemy 20 blows four at a forge (public or home) from 2 reed ash and 1 shell dust, both gathered from reed and shell beds, so no potion depends on an NPC shelf. NPC vials stay as a listed essential (safety net). A vial can come out exceptional (commodity profile, prestige only).

## 3. Potion kegs

Carpentry 45 at a bench (8 pine, 4 iron shards). A keg holds up to 100 potions of **one kind, one quality and one maker's mark**, stored on the item (`pot`, `n`, `pq`, `pm`) and checked when loaded (`checkStoredItem`).

- Pouring a stack in moves as many as fit and gives one empty vial back per potion. Drawing out takes one empty vial per potion and gives the potion back with the keg's quality and mark.
- A keg never mixes: a normal potion cannot go into an exceptional keg or the other way, so pouring never improves a potion. Emptied, it forgets its kind.
- It weighs 4 kg plus its contents; pours and draws respect the carrying cap. Nothing is used up, so nothing is journaled as consumed.

## 4. PvP review of exceptional potions

| Product | Exceptional effect | Why |
|---|---|---|
| Healing, refresh, mana potions | +5 % restored | the brief's proposal; on the 40 HP greater draught that is 2 HP, inside one swing's variance |
| Bandages | none | Healing skill decides the heal; bandage spam is the stronger PvP lever |
| Cures | none | a cure works or not |
| Strength and agility elixirs | none | stat buffs are the stacking risk the brief forbids |
| Night sight, explosion, poison | none | prestige only (CRAFT-03 `consumable_combat`) |

Rules that hold for every potion: cooldowns and the shared gap never change with quality; one potion per family per cooldown; the elixirs use the spells' rule `MG.applyStatMod` (one strongest positive per stat), so an elixir never adds on top of Strengthen or Agility and vice versa, and the greater elixir (+10) stays under the +12 a GM caster's spell gives. A lesser antidote on a greater or deadly poison is refused and kept.

## 5. Economy

All new potions are player-made only. Every new list price keeps its 40 % buy-back under the ingredient cost at the reagent shop prices (tested), so no new NPC arbitrage (the manifest's positive buy-back count stays 74). Icons borrow the existing potion tiles (`CRAFTING_ASSET_GAPS.md`: recolours later).
