# Crafting quality architecture and item provenance (CRAFT-03 design)

Status: **built in CRAFT-03** (see section 9 for what the build chose). Owner brief: Crafting Master Plan V2.0 (2026-12-16), principles 4, 7, 8 and section 9/11.
Builds on the current rules, it does not replace them: `SF.craftPlan`, `SF.craftOutputs`, `SF.canStack`, `EQ.QUALITY`
(`src/rules.js`, `src/equipment.js`). Measured baseline: `docs/crafting/manifests/quality_profiles_current.json`.

## 1. Today

- `SF.QUALITY_CATS = { weapon, shield, armor, clothing }`: 92 of 240 recipes can come out exceptional; the other 148 cannot.
- Exceptional chance: `clamp(0, .45, (skill − effMin − 10)/100 + (skill ≥ 100 ? .20 : 0))`, where `effMin` is the recipe minimum
  or the material's gate. Skill and material are the only inputs. This stays.
- An exceptional piece: durability ×1.10 (`omax`), protection ×1.08, value ×1.5 (`EQ.QUALITY.exceptional`), weapon damage by
  `SF.QUALITY_PCT`. `EQ.QUALITY.low` ("Poor": protection .92, durability .85, value .7) exists and is used only by the GM menu.
- Provenance: every quality item records `creatorId`, `creatorName`, `origin: 'crafted'`; `maker` (the visible mark) only when
  exceptional, the player asked, and skill is 100.0.
- Stacks: `SF.canStack` keeps apart different `q`, any `maker`, different `material`, different `poison`. `quality` is not
  compared because no stackable has quality yet.

## 2. The profile table

One data table replaces `SF.QUALITY_CATS`: `SF.QPROFILE` (pure data in `src/rules.js`, read by the game, the server, the UI and the
wiki). A product's profile is chosen by its item category, with a per-item override (`SF.ITEMS[id].qp`). `SF.qualityOf(id)`
returns it; `SF.craftPlan` asks it instead of `QUALITY_CATS`.

```
SF.QPROFILE.<name> = {
  exc: { cap: .45 }            // the existing formula, capped per profile
  effects: { … }               // the only mechanical differences (below); absent = none
  value: 1.5                   // player-facing worth multiplier (tooltips, vendor hints); NPC buy-back: section 5
  mark: true                   // may carry a maker's mark
  stack: 'split'               // stackables: normal and exceptional never merge (and see section 4)
  legacy: false                // true for old one-piece items kept only for saves
}
```

| Profile | Covers (item cats / ids) | Exceptional effect (initial proposal) | Cap | Review before build |
|---|---|---|---:|---|
| `gear` | weapon, shield, armor | unchanged: durability ×1.10, protection ×1.08, weapon quality damage as today | .45 | none (it is today's rule) |
| `garment` | clothing, cloth armour pieces worn as clothing | durability ×1.10, prestige, mark | .45 | — |
| `tool` | work tools, crafting tools, rods, instruments, lockpicks, repair kits | maximum uses ×1.5 (CRAFT-04); lockpick break chance ×0.8; repair kit: max-durability loss risk −0.05 | .45 | tool numbers in CRAFT-04 |
| `consumable_heal` | bandages, heal/cure potions | heal amount +5 %, nothing else | .30 | **PvP review** (CRAFT-09) |
| `consumable_combat` | poisons, explosion/cinder, ammunition | **prestige only at launch** (no stronger poison, no harder arrows) | .30 | PvP review may add a small effect later |
| `consumable_food` | food, drinks | nourishment +25 % (out-of-combat only) | .45 | — |
| `scroll` | spell scrolls, blank scrolls, maps, books | prestige only (no casting reliability at launch: Magery's rules stay as they are) | .30 | Magery review if ever changed |
| `placeable` | furniture, containers, home stations, decorations | prestige and mark; containers and stations: durability where they have it | .45 | — |
| `commodity` | refined materials (ingots, boards, cloth, thread), components (rivets, nails, hinges, gears) | prestige only; **never** changes a product made from it | .15 | — |
| `none` | raw gathered resources (ore, logs, hides, reagents, fish), deeds, rares, notes, keys, quest items | no quality: they keep their resource grade (metal, wood, hide) | 0 | — |
| `legacy` | `clothvest`, `leather`, `chain`, `plate`, `garment`, `journal` | as today | as today | — |

Every number above is a starting proposal for the stage worker and the balance checks, not a final value. Combat-relevant changes
must keep the Weapon Balance v2 targets (`node tools/combat/weapon_balance.js`) and the QA III matrices green.

## 3. No recursive quality

1. Exceptional chance depends on the crafter's skill, the recipe and the material gate only. No input's quality, no tool's quality
   or material, no station enters it.
2. A tool's quality and material change only that tool's own uses, weight and look (CRAFT-04).
3. Components never multiply: a product's effects come from its own quality and material. An exceptional rivet makes nothing better.
4. So an exceptional valorite pickaxe made by an exceptional valorite tongs is exactly as likely to be exceptional as one made by
   worn iron tongs: the loop "better tools make better tools" cannot start.

## 4. Stacking and batch provenance

- `SF.canStack` gains `(a.quality || 'normal') === (b.quality || 'normal')`. Normal and exceptional never merge; mechanically
  different materials already never merge.
- **Unmarked** stackable goods (most potions, arrows, food, bandages) record no creator on the stack: a stack of exceptional
  arrows is just exceptional arrows, from whoever made them. This keeps stacks few.
- **Marked** stackable goods carry `maker` and merge only with the same `maker` (today's rule keeps all marked items apart; it
  relaxes to "same maker" so a fletcher's 2,000 marked arrows are one stack).
- `SF.splitStack` copies `quality`, `maker`, `material` to the new stack (verify every split path: backpack, bank, trade,
  vendor, ground: CRAFT-20).
- `creatorId` is kept on non-stackable items only. A stack's creator is not needed for anything mechanical.

## 5. Value and the NPC

- Player value: `profile.value` drives tooltips and the vendor price hint.
- NPC buy-back: gear keeps `SF.GEAR_SELL` (×2 cap, reduced by wear). For every other profile the NPC pays **the normal price**
  for an exceptional good: prestige is sold to players, not to shops. This avoids a new NPC faucet (CR-EC-02).

## 6. Maker identity and the mark

- `creatorId`: the server's character id online (never the name), the offline character's id offline. Set only by the craft paths
  (`SF.craftOutputs` on the server). Never read from a client.
- `creatorName`: the character's name when the item was made (it does not follow a rename; it is history).
- `maker`: the visible mark. Exceptional, asked for, skill 100.0, on profiles with `mark: true`.
- Display: "Exceptional Valorite Pickaxe", "Crafted by Aldric" (tooltip and vendor line), "Uses 287 / 300" for tools. The mark
  is text plus a small stamp glyph; no glow (principle 20).
- Forgery: items reach a client only from the server; a client cannot set props. The server's load-time item check
  (`checkStoredItem` in `shared/game-rules-adapter.js`, MP-02-05 quarantine) gains shape rules: `quality` in the known set,
  `maker` a well-formed name only if `quality === 'exceptional'` and `creatorId` present, uses within `[0, maxu]`.
- Every path that moves an item already carries its props (trade, bank, vendor, corpse, ground, house): CRAFT-20 proves each one.

## 7. Saves and migration

- Absent `quality` reads as `normal` everywhere; no existing item changes. No save-format bump for quality alone (the fields
  are additive and optional). If a stage needs a stored default, it follows the rule: version bump, migration, backup, test.
- No item id changes.

## 8. What the build stage (CRAFT-03) delivers

`SF.QPROFILE` + `SF.qualityOf`, `craftPlan`/`craftOutputs` using it for every recipe, `canStack` with quality, the tooltip/name
changes, item-shape checks on the server, effects for `gear`, `garment`, `tool` (uses ×1.5, with CRAFT-04), `consumable_food`
and `placeable`; **effects for `consumable_heal` only after the CRAFT-09 PvP review**. Tests: every recipe can come out
exceptional at GM except profile `none`; split/merge never mixes qualities; old saves load unchanged; weapon balance green.

## 9. As built (CRAFT-03)

- `SF.QPROFILE`, `SF.QPROFILE_CAT`, `SF.QPROFILE_ITEM`, `SF.qualityOf` in `src/rules.js`. Caps as in section 2; every value is `1.5`
  except commodity, none and legacy (`1`). `SF.QUALITY_CATS` stays and now means only "wearables whose quality is stored on every piece".
- Category map: weapon/shield/armor `gear`; clothing and **jewellery** `garment` (jewellery was not in the table; taken as worn goods);
  tool `tool`; medic and the heal/cure potions `consumable_heal`; poisons, venom, cinder and ammunition `consumable_combat`; food
  `consumable_food`; scrolls, maps and the **rune tome** (`magic`) `scroll`; furniture `placeable`; ingots, shards, fittings and straps
  `commodity`. Every one of the 240 recipes has a profile other than `none` (test).
- Stackables: `quality: 'exceptional'` only when exceptional (a normal stack carries no field, so old stacks keep merging); no
  creator; a mark only where the profile has `mark: true` (gear, garment, tool, combat consumables, scrolls, placeables; not heal,
  food or commodities, which in UO spirit are sold by the barrel rather than signed). `SF.canStack` compares quality and maker.
- Non-stack non-wearables (furniture, lockbox, trap box, pens, crook, rune tome) record `creatorId`, `creatorName`, `origin`.
- The exceptional roll is only taken when it can succeed (`exc > 0`) for the new profiles; gear rolls exactly as before, so the old
  random streams of gear crafting are unchanged.
- Effects built: gear/garment as before; work tools (`SF.WORK_TOOLS`) get `maxu` = 150 and `uses` 150 when exceptional, and the NPC
  pays in proportion to `uses / maxu` (no recipe makes a work tool yet: CRAFT-04/07); food: `SF.fedFor` (300 s, ×1.25), offline
  `eat` and online `world.ts` use it. Heal effect not built (CRAFT-09); lockpick and repair-kit numbers wait for CRAFT-04.
- NPC buy-back unchanged: `SF.sellPrice` never reads quality for non-gear, gear keeps `SF.GEAR_SELL`.
- Server: `checkStoredItem` reads `props` when given: `quality` must be normal/exceptional/low, `maker` a 1–40 character string,
  a work tool's `uses` within `[0, maxu or 100]`, `maxu` within 1–1000. It does not demand `quality === 'exceptional'` for a maker:
  GM reforging can change quality and keep the mark, and quarantining a player's item for that would be worse than the mark.
- Names and tooltips: any exceptional item is titled "Exceptional …", shows Quality and "Crafted by"; work tools show "Uses n / max".
