# Weapon System V1.1 — final balance (v0.61)

The numbers here were replaced by **Weapon Balance v2** (owner, 2026-12-14): see [`WEAPON_BALANCE_V2.md`](WEAPON_BALANCE_V2.md) for the current damage ranges, armour gap, gear percentages and the binding targets. The proc, swing and cooldown rules below still apply.

This is what the game runs. The roster table with every weapon's numbers is in [`WEAPON_V1_1_AUDIT.md`](WEAPON_V1_1_AUDIT.md) (generated from the build). The simulation behind the tuning is in [`WEAPON_V1_1_SIMULATION.md`](WEAPON_V1_1_SIMULATION.md). The spec is [`WEAPON_SYSTEM_V1_1.md`](WEAPON_SYSTEM_V1_1.md).

## Principles kept

- **Nothing to press.** Every weapon has one automatic proc and one passive innate. No ability buttons, hotkeys, combos, rotations, cooldown bars, talent trees or weapon levels. Braced Guard, the one manual combat action Shardfall had, is retired.
- **The classic swing timer stays.** Readiness while moving, on retarget, while a spell is held, and the swap reset all behave as before. Only the delay formula changed.
- **One combat path.** Players, the follower ally, adventurers, outlaws, guards and armed creatures all resolve blows through `applyBlow` and roll procs through `SF.PROC`.

## Swing interval

`interval = max(1.25, base × (1.15 − DEX/400) × (1 + (100 − stamina%)/200))`, DEX clamped to 0–125, rounded down to 0.25 s steps (the game's tick), at most 10 s. At DEX 100 and full stamina a 3.0 s weapon swings every 2.5 s; at DEX 25 and half stamina it takes 4.0 s.

## Proc chance

`chance = PPM × interval / 60 × min(1, weapon skill / 100)`, capped at 75%. Only eligible events roll (a landed hit; a successful parry for Riposte). Misses never roll and never bank: there is no "owed" proc after a dry spell. A proc arms its internal cooldown; the cooldown belongs to the character, not to the weapon or the target, so swapping weapons, changing target or logging out does not reset it. Swapping weapons also locks procs for 2 s. Cooldowns are saved (seconds left) and validated on load.

A proc is rolled when the blow lands, before Rebounding Armor: a blow the ward soaks whole deals nothing and applies no proc, but the proc's cooldown stays spent (offline `applyBlow` and online `creatureBlow` / `characterSwing` agree; QA #506 QA-027, `tests/server/unit/qa506-ward-procs.test.ts`, `tests/combat-smoke/wardproc.js`). A bow's proc online is rolled as the arrow leaves; an arrow that never lands (moved, blocked, target fell or archer died in flight) gives its cooldown back, as offline rolls only where the arrow lands.

Because of the cooldown, the measured rate sits below the nominal PPM. The expected rate is `60 / (ICD + interval / chance)`, and the simulation checks every weapon against it.

## Procs as implemented

| Proc | Effect (PvE) | PvP | ICD s | Notes |
|---|---|---|---|---|
| Crushing Blow | +50% damage on the hit | +35% | 5 | raises the main hit |
| Concussion Blow | −20% max mana 8 s, current mana clamped, not refilled on expiry | −15% | 15 | only on a target with mana; never consumes the roll otherwise |
| Paralyzing Blow | root 1.25 s | 1 s | 12 | crowd control; bosses immune |
| Armour Pierce | ignore 30% of armour on the hit | same | 3 | combines with innate penetration and dents, capped at 50% |
| Bleeding Wound | 30% of the resolved hit over 6 s (ticks every 2 s) | 25% | 6 | at most 2 bleeds per target, one per source |
| Double Strike | a second hit for 40% of the resolved hit | 30% | 5 | no proc, no poison, no recursion |
| Stamina Drain | −6% max stamina | −5% | 5 | at most 25% of max stamina per target per 10 s |
| Armour Dent | −10% armour 6 s | same | 8 | refreshes, does not stack |
| Shield Disruption | next block in 6 s absorbs 25% less | same | 6 | refreshes |
| Deep Wound | −25% healing received 5 s (bandages, potions, spells) | same | 10 | refreshes |
| Cleave | up to 3 nearby foes already fighting you take 35% of the hit's raw damage through their own armour | same | 4 | mitigated once, by each target's own armour |
| Hamstring | −25% movement 3 s | 2.5 s | 10 | crowd control; bosses immune |
| Riposte | after a successful parry, a counter for 50% of a normal hit | same | 5 | rolls on parries, not hits |
| Precision Hit | the damage roll lands in the top 25% of the range | same | 3 | raises the main hit |
| Stagger | the target's next swing comes 0.4 s later | 0.3 s | 8 | crowd control; bosses take half |

**Shared rules.** Secondary damage (Double Strike, Riposte, Bleeding, Cleave splash, innate arc) never rolls a proc and never applies poison. Burst from one proc is capped at 60% of the hit that caused it. Crowd control has shared diminishing returns per target across all attackers: within 15 s the second effect lasts half, the third a quarter, and the fourth is resisted. Damage-type and innate damage modifiers together stay between 70% and 135%.

## Damage types and armour

The spec table, used as written. Each weapon has a mix (for example the Halberd is 70% chop, 30% pierce). Shardfall already picks a body region per blow, so the armour class is the class of the piece on the struck region; a bare region takes no type modifier. Creatures have no armour pieces and take no type modifier (their natural armour still absorbs as before).

## Materials

Metal damage bonuses from the spec: iron 0, dull copper 0, shadow iron +1, copper +2, bronze +3, golden +3, agapite +5, verite +7, valorite +9. Mithril (a Shardfall metal) is +4. Durability multipliers stay as they already were in `SF.METALS`, because they are shared with armour and the spec asks to preserve the material system.

## Tuning changes from the spec (after simulation)

The heavy two-handers took turns being dominant: each nerf moved the lead to the next one, so four of them were trimmed by 1–4 points at the top of the range until no weapon was top 3 in most scenarios.


| Weapon | Spec | Now | Why |
|---|---|---|---|
| War Hammer | 25–37 | **23–33** | top 3 in 6 of 9 scenarios at 1,000 encounters each (dominant) |
| Heavy Crossbow | 30–44 | **26–39** | dominant after the War Hammer change, and it also has range |
| Large Battle Axe | 25–36 | **24–34** | dominant after the crossbow change (top 3 in 6 of 9) |
| Halberd | 27–39 | **25–37** | top 3 in 7 of 9 after the axe change; its +20% opening hit stays |
| Repeating Crossbow | 9–14 | **11–16** | flat armour absorb made it the weakest ranged weapon with no fight niche |
| Broadsword | innate +2 attack / +2 defence | **+5 / +5** | +2 skill was not measurable; +5 gives it a clear "balanced" identity |
| Scimitar | "reduced movement attack penalty" | **+10% hit chance against a target that moved in the last second** | Shardfall has no movement attack penalty to reduce, so the innate now rewards fighting moving targets instead |

## Shardfall choices the spec left open

- **Stamina per swing**: 0–3, from the STR requirement (round(STR/25), at most 3); "low stamina cost" weapons pay one less. The spec gives no number.
- **Point-blank penalty**: reach-2+ melee weapons closer than 0.9 m, and bows and crossbows closer than 2 m, hit at ×0.85. This gives spears and bows a reason to keep distance.
- **DEX requirements**: none (the spec lists none).
- **Recipes**: the 33 new weapons are craftable. Metal ones at the anvil (Blacksmithy), wooden ones at the bench (Carpentry), bows and crossbows by Bowcraft. Minimum skill follows the STR requirement. Existing weapons keep their recipes, or the lack of one.
- **Shops and loot**: smiths sell the new metal weapons, the workshop the wooden ones and the new bows, the provisioner the cleaver and butcher knife. Treasure chests can hold any new weapon.
- **Lance**: +25% damage while its wielder rides (mounts, UOR-5c, `docs/design/MOUNTS.md`).
- **Halberd opening**: +20% on the first hit against a foe you have not struck in 10 s.

## Honest weak spots

- **Light weapons against armour.** Armour absorbs a flat amount per hit, so fast, low-damage weapons (dagger, skinning knife, butcher knife, sai, club, crook) lose the most to it. They are viable through roles (poison charges, no stamina cost, cheapness, low STR, reach and slows), not through raw damage. A per-hit armour model change would fix this but is outside V1.1.
- **Seven weapons lead no fight scenario** and rely on a role, economy, stamina or access niche: Cutlass, Hatchet, Dagger, Short Spear, Club, Shepherd's Crook, Skinning Knife (see the simulation's Niches section for the current list).
- **The simulation is a model.** It uses whole-body armour and fixed foes. The game uses the real equipment and creature AI. Playtesting decides the final numbers.
- **The server stack** (open PRs #57–#72) still uses its own combat numbers until its combat PR adopts `SF.PROC` with a seeded server RNG; see the migration notes.
