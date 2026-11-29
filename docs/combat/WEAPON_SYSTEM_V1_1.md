# Shardfall weapon system V1.1 — complete implementation brief

Status: proposed tuning, not tested or verified against the existing canonical registry. Supersedes all previous active weapon ability specifications. Classic Renaissance-inspired automatic combat, not a historically exact roster. No clickable weapon abilities, ability hotbars, skill rotations, weapon levels or class restrictions. Preserve stable item IDs, existing skills, crafting, full loot, magic, healing and poison application. Audit the actual 49 weapons first; reconcile discrepancies explicitly rather than adding or deleting items.

## Complete proposed roster (49 entries)

S = Swordsmanship; F = Fencing; M = Mace Fighting; A = Archery. Skill assignments for utility knives are provisional. Damage is base physical damage; speed is seconds; STR is minimum strength; PPM is nominal eligible-event proc frequency before cooldowns, misses and skill adjustments. Innate properties are design targets, not already implemented effects.

| Weapon | Skill | Hands | Damage | Speed | STR | Innate property | Automatic proc | PPM |
|---|---|---|---|---|---|---|---|---|
| Broadsword | S | 1 | 15–21 | 2.8 | 35 | Balanced attack and defence | Precision Hit | 3 |
| Longsword | S | 1 | 16–23 | 3 | 40 | Improved counterattack damage | Riposte | 2.5 |
| Viking Sword | S | 1 | 19–27 | 3.5 | 50 | Improved shield compatibility | Crushing Blow | 2 |
| Katana | S | 1 | 11–17 | 2.2 | 25 | Fast recovery | Double Strike | 2 |
| Scimitar | S | 1 | 13–20 | 2.6 | 30 | Reduced movement attack penalty | Bleeding Wound | 3 |
| Cutlass | S | 1 | 12–18 | 2.4 | 25 | Improved parrying | Riposte | 3 |
| Bone Harvester | S | 1 | 15–22 | 2.9 | 35 | Increased bleeding damage | Deep Wound | 2.5 |
| Crescent Blade | S | 2 | 18–27 | 3.4 | 45 | Wide attack arc | Cleave | 3 |
| Axe | S | 2 | 18–26 | 3.2 | 40 | Balanced chopping | Crushing Blow | 2.5 |
| Battle Axe | S | 2 | 21–30 | 3.8 | 55 | Shield pressure | Shield Disruption | 3 |
| Double Axe | S | 2 | 22–32 | 4 | 60 | Improved secondary target damage | Cleave | 3 |
| Executioner's Axe | S | 2 | 24–35 | 4.3 | 65 | Bonus against wounded enemies | Deep Wound | 2 |
| Large Battle Axe | S | 2 | 25–36 | 4.5 | 70 | High individual hit damage | Crushing Blow | 2.5 |
| Two-Handed Axe | S | 2 | 23–33 | 4.1 | 60 | Improved armour damage | Armour Dent | 3 |
| Hatchet | S | 1 | 10–16 | 2.2 | 20 | Low stamina cost | Bleeding Wound | 3 |
| Pickaxe | S | 2 | 16–24 | 3.3 | 40 | Innate armour penetration | Armour Pierce | 2.5 |
| Bardiche | S | 2 | 24–34 | 4.2 | 65 | Extended reach | Cleave | 3 |
| Halberd | S | 2 | 27–39 | 4.8 | 75 | Strong opening attack | Concussion Blow | 2.5 |
| Scythe | S | 2 | 20–29 | 3.8 | 50 | Wide attack arc | Hamstring | 3 |
| Dagger | F | 1 | 7–12 | 1.7 | 10 | Poison compatibility and low stamina cost | Precision Hit | 3.5 |
| Kryss | F | 1 | 11–17 | 2.2 | 20 | Improved piercing damage | Armour Pierce | 3 |
| War Fork | F | 1 | 13–20 | 2.6 | 35 | Armour gap attacks | Bleeding Wound | 3 |
| Short Spear | F | 2 | 15–22 | 2.8 | 30 | Fast reach attacks | Hamstring | 3 |
| Spear | F | 2 | 19–28 | 3.6 | 45 | Reach and spacing | Paralyzing Blow | 2 |
| Pike | F | 2 | 20–30 | 4 | 50 | Maximum melee reach | Paralyzing Blow | 2.5 |
| Lance | F | 1 | 19–29 | 4 | 55 | Mounted attack bonus if supported | Armour Pierce | 2.5 |
| Double Bladed Staff | F | 2 | 17–25 | 3.2 | 45 | Efficient consecutive attacks | Double Strike | 2.5 |
| Sai | F | 1 | 9–15 | 2 | 15 | Defensive parrying | Riposte | 3 |
| Club | M | 1 | 10–16 | 2.3 | 15 | Low cost and stamina cost | Stamina Drain | 3.5 |
| Mace | M | 1 | 14–21 | 2.8 | 30 | Reliable damage against armour | Crushing Blow | 2.5 |
| Maul | M | 1 | 17–25 | 3.3 | 45 | Heavy armour pressure | Armour Dent | 3 |
| War Mace | M | 1 | 19–27 | 3.5 | 50 | Heavy one-handed impact | Crushing Blow | 3 |
| War Hammer | M | 2 | 25–37 | 4.5 | 75 | Heavy armour penetration | Crushing Blow | 3 |
| War Axe | M | 1 | 17–25 | 3.3 | 45 | Mixed chopping and crushing | Armour Pierce | 2.5 |
| Hammer Pick | M | 1 | 16–24 | 3.2 | 40 | High armour penetration | Armour Dent | 3 |
| Scepter | M | 1 | 12–19 | 2.6 | 25 | Defensive efficiency | Stagger | 2.5 |
| Black Staff | M | 2 | 16–24 | 3.1 | 35 | Offensive staff efficiency | Double Strike | 2.5 |
| Gnarled Staff | M | 2 | 12–19 | 2.7 | 20 | Defensive caster hybrid | Concussion Blow | 2 |
| Quarter Staff | M | 2 | 13–20 | 2.6 | 25 | Parrying without shield | Riposte | 3 |
| Shepherd's Crook | M | 2 | 9–15 | 2.2 | 15 | Defensive spacing | Hamstring | 3 |
| Tetsubo | M | 2 | 24–35 | 4.3 | 70 | Increased stamina damage | Stamina Drain | 3 |
| Bow | A | 2 | 15–23 | 3 | 25 | Short movement recovery | Precision Hit | 3 |
| Composite Bow | A | 2 | 19–28 | 3.6 | 40 | Increased effective range | Armour Pierce | 2.5 |
| Crossbow | A | 2 | 21–30 | 4 | 35 | Improved armour penetration | Armour Pierce | 3 |
| Heavy Crossbow | A | 2 | 30–44 | 5.4 | 65 | Maximum ranged burst | Crushing Blow | 2.5 |
| Repeating Crossbow | A | 2 | 9–14 | 1.9 | 30 | Fast attack interval | Double Strike | 2 |
| Cleaver | S | 1 | 10–17 | 2.4 | 20 | Light armour slashing | Bleeding Wound | 3 |
| Butcher Knife | S | 1 | 8–14 | 2 | 15 | Poison compatibility | Bleeding Wound | 3.5 |
| Skinning Knife | S | 1 | 7–12 | 1.8 | 10 | Bonus against eligible beasts | Precision Hit | 3.5 |

## Proc effects (initial tuning)

| Proc | Effect | Internal cooldown seconds |
|---|---|---|
| Crushing Blow | +50% hit damage | 5 |
| Concussion Blow | -20% maximum mana for 8s; clamp current mana; expiry does not refill | 15 |
| Paralyzing Blow | 1.25s immobilization | 12 |
| Armour Pierce | Ignore 30% effective armour for this hit | 3 |
| Bleeding Wound | Additional 30% resolved hit damage over 6s | 6 |
| Double Strike | Additional 40% resolved hit damage | 5 |
| Stamina Drain | Remove 6% maximum stamina | 5 |
| Armour Dent | -10% armour effectiveness for 6s | 8 |
| Shield Disruption | -25% next block effectiveness; expires after 6s (proposed) | 6 |
| Deep Wound | -25% incoming healing for 5s | 10 |
| Cleave | 35% resolved hit damage budget per up to 3 additional nearby valid targets; apply their own mitigation using pre-mitigation damage instead if necessary to avoid double mitigation | 4 |
| Hamstring | -25% movement speed for 3s | 10 |
| Riposte | Counterattack for 50% normal damage after successful parry | 5 |
| Precision Hit | Roll base damage within upper 25% of range | 3 |
| Stagger | Delay next attack by up to 0.4s | 8 |

## Timing, damage and probability

Proposed swing interval = max(1.25, baseInterval * (1.15 - DEX/400) * (1 + (100 - staminaPercent)/200)). Reference example assumes DEX range 10–125 and staminaPercent 0–100; reconcile with real stat caps and existing combat mechanics. Use actual scheduled interval, not elapsed idle time, for proc normalization: chance = clamp(PPM * scheduledInterval / 60 * clamp(weaponSkill/100,0,1),0,1). Roll only on eligible successful primary hits; actual PPM is lower after misses/cooldowns. No idle banking. Riposte uses successful parry events and separate calibrated probability, with cooldown and event-rate tests. Keep cooldowns per attacker/effect across swaps and reconnects. Server authoritative RNG; deterministic seeded simulation. Do not silently add skill multipliers; preserve Tactics/Anatomy damage and existing Arms Lore, Parrying, Poisoning, Lumberjacking mechanics. Test before adding new bonuses. Rare materials do not increase proc probability by default.

Damage types: slash, pierce, crush, chop. Proposed relative damage multipliers before normal armour mitigation:
| Armour | Slash | Pierce | Crush | Chop |
|---|---|---|---|---|
| Cloth | 115% | 110% | 100% | 115% |
| Leather | 105% | 110% | 95% | 105% |
| Studded | 95% | 105% | 100% | 100% |
| Chainmail | 80% | 110% | 110% | 95% |
| Ringmail | 90% | 100% | 110% | 100% |
| Plate | 75% | 95% | 120% | 100% |

Use hit location if supported, otherwise weighted equipped armour. Assign damage profiles from weapon geometry; halberd example 70% chop/30% pierce. Avoid double-counting armour penetration and cap combined modifiers. Base reach: normal melee 1 tile; spear, short spear, bardiche, halberd and other true polearms 2; pike 3; bow 9, composite 10, crossbow 10, heavy crossbow 12, repeating crossbow 7. Long weapons have point-blank penalties. Reconcile with actual world distance and collision systems. Require line of sight and ammunition for ranged attacks. Normal movement, attack commitment and weapon swap restrictions apply.

## Materials

Initial metal damage/durability bonuses: Iron 0/0%; Dull Copper 0/+15%; Shadow Iron +1/+10%; Copper +2/+5%; Bronze +3/+15%; Gold +3/-10%; Agapite +5/+15%; Verite +7/+20%; Valorite +9/+25%. Preserve existing materials and recipes; use existing wood system for bows/staves. No new item IDs per material. Exceptional iron must remain competitive. Maintain inventory icon, paperdoll, world sprite, animation and material mask references; report missing assets.

## Implementation and safety rules

1. Audit repository and map canonical IDs to all rows; report discrepancies. Preserve saved items via versioned migration. One canonical registry with skill, handedness, damage, interval, STR/DEX requirements, range, damage distribution, stamina cost, innate properties, proc ID/PPM, poison eligibility, crafting, materials, durability, art and sounds. DEX requirements, numerical innate modifiers, exact stamina costs and damage distributions are not yet specified per weapon: derive conservative initial values from existing systems, document them and tune via tests.
2. Build reusable server-authoritative proc registry with event types, cooldowns, magnitude, duration, PvP/PvE modifiers, immunity and stacking rules. No manual weapon activation. If server is incomplete isolate authoritative logic. Resolve primary hit, proc modifications, mitigation and damage once; secondary damage cannot proc or apply poison. Riposte only after valid parry. No offensive procs on misses. No cooldown reset on swaps, target changes or reconnect.
3. No indefinite stacking; shared target crowd-control resistance across attackers; boss immobilization immunity or bounded stagger. Cap mana/stamina drains and burst. Poison only from genuinely loaded eligible weapons, with speed/charge balance. NPCs use same infrastructure. Guards swords/shields/polearms; bandits knives/axes/bows; orcs clubs/mauls; hunters bows/spears. No unsupported mounted mechanics invented for lance.
4. Compact desktop/mobile tooltip: damage, speed, skill, requirements, range, handedness, material, durability, innate property and automatic proc description. Small combat journal/overhead message, sound and impact feedback. No visible proc cooldown bars or active weapon buttons.
5. Seeded simulations: all 49 weapons, representative pairwise matchups, at least 1,000 encounters per selected matchup/scenario. Compare raw and effective DPS, burst, TTK, stamina/durability efficiency, proc frequency, win rate, skill/stat builds, light/heavy armour, shields, poison, movement, ranged/melee, PvE single/multi-target, materials and price. Report confidence intervals, no-niche weapons and dominant strategies. Each weapon must have measurable niche; not every matchup must be 50/50. Test defensive procs separately. Tune and record final numbers.
6. Verify all 49 individually: crafting/acquisition, equip, handedness, repair, poison, loot, persistence, animations, NPCs, PvP, swap exploits and no recursive procs. Produce audit, final balance, simulation results, migration notes and missing art manifest under docs/combat. Work on dedicated implementation branch, commits/tests per phase. Do not merge or deploy. Do not fabricate assets or test results.

Acceptance: 49 canonical weapons, 49 automatic proc assignments, zero clickable weapon abilities, every weapon has competitive niche, all existing player items preserved. This document replaces V1 active ability instructions.
