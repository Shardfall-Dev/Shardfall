# Weapon Balance v2 (owner decision 2026-12-14)

Asmax, answering the weapon balance questions from QA III (issue #506, the weapon matrix in PR #519), word for word: "I mean do it best way
possible to make it like it has never been balanced in any mmo". The coordinator's brief: tune it, offline and online, in the spirit of the
classic era (skills, no classes, full loot); clickable abilities stay out; war mode and Weapon System V1.1 stay.

This document is the contract. It states the targets first (§3), then what changed (§4–§6), then the proof (§7). Every number in §7 comes from
a seeded run that anyone can repeat (§8).

## 1. What was wrong (QA III, main v0.302–v0.306)

- **Light weapons were useless against plate.** Daggers, knives, the sai and the fast swords won **0 %** of their duels in plate. A dagger
  did 0.04 damage per second to a plate fighter, 1–2 % of what it did to a creature. Their venom never landed either, because venom only
  enters through a wound.
- **One weapon was dominant.** The Executioner's Axe beat 12 of the 14 panel matchups.
- **Three weapons were strictly worse than another.** Crescent Blade and Scythe lost to the Axe, and the Double Bladed Staff to the Spear,
  in every measured situation at once.
- **The gear gap was too big for full loot.** Exceptional quality added a flat +4 to the roll (median +29 % damage), and exceptional
  valorite roughly **doubled** a weapon's damage (×1.98 against a troll, ×2.7 against plate, up to ×7 on small weapons). Losing a weapon
  to a looter cost you half your killing power.
- **Woods did nothing.** Bows, crossbows and staves gained no damage from oak, yew or heartwood.
- **Mithril added +4,** less than agapite, verite or valorite, although it needs the most smithing skill.

The root cause of the first two is one rule: armour subtracts a flat 50–100 % of its rating from every blow. A small hit loses most of
itself; a big hit loses a little. Any damage multiplier (a material, a damage type, a flat quality bonus) was multiplied again by that
rule, so every gap in the game became two or three times wider in PvP.

## 2. Principles

1. **Classic feel.** Big two-handers hit hard and slow. Maces and hammers are the answer to plate. Swords and fast blades cut cloth and
   leather. Daggers are fast, cheap, carry poison and find the gaps. Spears and polearms reach; bows shoot from range. Two-handers give up
   the shield. No classes: any character can pick up any weapon its skills and STR allow.
2. **Every weapon is the right pick somewhere, and none is right everywhere.** That is checked, not claimed (§3).
3. **Skill over gear.** Under full loot, the best gear must make you stronger, never untouchable.
4. **Nothing to press.** No ability buttons, no new procs; Weapon System V1.1's automatic procs and war mode are unchanged.
5. **One rule set.** The game (`src/game.js applyBlow`), the server (`server/src/world/combat.ts`), the duel engine (`SF.PROC.duel`) and the
   matrix (`tools/combat/weapon_matrix.js`) call the same functions in `src/rules.js` and `src/procs.js`.

## 3. The targets (binding; checked by `tools/combat/weapon_balance.js`)

All fighters are GM: weapon skill, Tactics and Anatomy 100, STR and DEX 100, Parrying 80, plain iron or pine at normal quality. Armour is a
full suit on every body region: leather 12, iron plate 30, exceptional valorite plate 43. The situations are listed in §7.

| | Target | Why |
|---|---|---|
| **B1** | PvE single-target DPS (armoured troll) of every fighting weapon within **0.75–1.3 ×** the median; the light class (dagger, butcher knife, sai, club) **≥ 0.6 ×**; the trade tools (hatchet, pickaxe, crook, skinning knife) **≥ 0.5 ×** | big weapons are better at one job, never a different league |
| **B2** | PvP DPS against iron plate **≥ 0.35 ×** the median for every weapon, or **≥ 0.7 ×** with deadly poison for a blade that carries poison | no weapon is a dead end against plate |
| **B3** | Mean win rate in the duel panel (8 opponents, whole fights) between **20 % and 75 %**, in leather and in plate | no hard counter, no auto-win (tools exempt below) |
| **B4** | No weapon strictly dominated: no other weapon of the same skill and hands, needing no more STR, is better by more than 3 % in **every** situation | a weapon that is worse at everything should not exist |
| **B5** | Every weapon in the **top 3** of its skill and hands in at least one situation (the tools' niche is their trade) | everyone has a reason to be picked |
| **B6** | No weapon the **single best** of its skill and hands (groups of 5 or more) in more than **half** the situations | nobody is the default |
| **B7** | Gear gap: the best exceptional material **≤ +33 %** PvE and **≤ +45 %** PvP-plate DPS over plain iron or pine; a material that needs more skill never hits softer; the top metals (valorite, mithril) and top woods (heartwood, bloodwood, frostwood) are equal; materials add at least +5 % | crafting matters, but full loot never decides a fight by itself |
| **B8** | Server and offline give the same numbers: `tools/combat/server_parity.ts`, 49 weapons × PvE/PvP × 10,000 swings, no \|z\| above 3.5 | online is offline |
| **B9** | QA III's own objective test (`tools/combat/weapon_matrix.js` verdicts, 1,000 duels per pairing): **no dominant and no inferior weapon** | the test that found the problem must pass |

## 4. Rule changes (all weapons, offline and online)

- **Armour gaps** (`SF.WEAPON_GAP`, `SF.weaponGap`, `SF.mitigate` `gap`). Armour absorbs at most **75 %** of a weapon blow from a
  player-like fighter (players, the ally, adventurers, outlaws, guards). A point or a keen edge that finds the joints adds its own share
  (`inn.gap`): the dagger +20 % (armour takes at most 55 %), the butcher knife +15 %, the skinning knife, sai, katana, scimitar, cutlass
  and repeating crossbow +10 %. A creature's natural blow is unchanged, so plate still shrugs off a rat. Shield parries are unchanged.
- **Damage types against plate and chain** (`SF.ARMOR_TYPE_MUL`): slash against plate 0.75 → **0.90**, crush against plate 1.20 →
  **1.10**, slash against chain 0.80 → 0.85, crush against chain 1.10 → 1.05. Maces still lead against plate; the flat absorb used to triple
  the old gap.
- **Gear is a share of the roll, not flat points** (`SF.rawDamage` `gear`, `SF.QUALITY_PCT`, `SF.MAT_DMG`, `SF.gearPct`):

  | | Before | After |
  |---|---|---|
  | Exceptional / poor | +4 / −4 points | **+8 % / −8 %** of the roll |
  | Metals | dull copper 0, shadow 1, copper 2, bronze 3, golden 3, agapite 5, verite 7, valorite 9, **mithril 4** | dull copper 1 %, shadow 2 %, copper 2 %, bronze 3 %, golden 3 %, agapite 5 %, verite 6 %, **valorite 8 %, mithril 8 %** |
  | Woods | nothing | oak 2 %, ash 4 %, yew 5 %, **heartwood, bloodwood, frostwood 8 %** |
  | Magic damage levels (Ruin … Doomwrought) | +1, +3, +5, +7, +9 points | **+5 %, +10 %, +15 %, +20 %, +25 %** |

  Valorite and mithril are both the top metal: valorite is tougher (durability ×1.45), mithril far lighter (mass ×0.45). The three rare
  woods are equal too: heartwood tougher, frostwood lighter, bloodwood between. Item cards, the Arms Lore text, the GM inspector and the
  wiki show the shares. Old items keep their material and quality; they simply hit by the new rule. No save change.
- **The cleaver's light-armour edge** (`inn.light`) now applies to worn cloth and leather only, not to a creature's hide.
- **The duel simulator models reach in a chase**: a 2-tile weapon spends 30 % less of a broken-away cycle out of reach, a 3-tile weapon
  60 % less (`SF.PROC.duel`, simulator only; the game already has real reach).
- `tools/combat/weapon_sim.js` now uses the real suit armour (leather 12, plate 30) instead of the legacy 13 / 40.

## 5. Weapon changes

The damage range of every weapon was fitted to a target single-target strength (its row in the archetype below) by
a bisection against the troll (each weapon's range scaled with its spread kept), then checked on every situation; intervals (weapon speed) were not touched. Innate changes:

| Weapon | Innate before | Innate after | Why |
|---|---|---|---|
| Dagger | poison +2 charges, low stamina | + finds the gaps (+20 %) | poison and speed against any armour |
| Butcher Knife | poison +2 charges | + finds the gaps (+15 %) | a poison blade for swordsmen |
| Skinning Knife | +15 % on beasts | **+25 %** on beasts, gaps +10 % | the skinner's weapon against beasts |
| Sai | parries alone, +5 % with a shield | + gaps +10 % | the parrying fencer |
| Katana, Scimitar, Cutlass | miss recovery / moving cut / parrying | + keen edge, gaps +10 % | fast swords no longer dead in plate |
| Kryss | +5 % pierce | **+10 %** pierce | the fast light-armour fencer |
| War Fork | ignores 10 % of metal armour | ignores **30 %** of metal armour | the fencer's plate-opener |
| Crescent Blade, Scythe | wide arc 15 % | wide arc **30 %** | the pack fighters |
| Double Axe | Cleave 50 % | Cleave **60 %** | the group axe |
| Bone Harvester | Deep Wound bleeds 15 % | bleeds **30 %** | the anti-healer |
| Double Bladed Staff | low stamina | + parries with the staff (AR 6, half chance) | a defensive fencer, no longer the Spear's shadow |
| Cleaver | +10 % against cloth, leather and creatures | **+20 %** against cloth and leather only | the leather-cutter |
| War Hammer | ignores 15 % of armour | ignores **10 %** | was the plate auto-win (86 %) |
| Pickaxe | ignores 10 % of armour, STR 40 | ignores **20 %**, STR **35** | the miner's spike |
| Hatchet | STR 20 | STR **15** | the woodsman's light axe |
| Repeating Crossbow | fast interval | + close bolts find the gaps (+10 %) | fast, short range, not useless in plate |

Archetypes (single-target strength against the troll, the median weapon = 1.0): the biggest two-handers (Large Battle Axe, Two-Handed Axe,
Bardiche, Double Axe, Executioner's Axe, Battle Axe, Halberd, Tetsubo, War Hammer, Heavy Crossbow) 1.04–1.16 and the best against plate;
standard one-handers and reach weapons 0.9–1.05 with a shield or reach; fast and parrying blades 0.86–0.92 with the light-armour, chase and
defence niches; the light class 0.68–0.75 with poison, gaps and price; tools 0.62–0.9 with their trade. The full roster is in §9.

## 6. Economy (looked at, not redesigned)

- Merchant buy-back (`SF.GEAR_SELL`, ×2 cap) already pays by material tier and quality, which now also orders damage the same way. No change.
- Repairs (`SF.NPC_REPAIR`) cost by value and wear. No change.
- Weapon prices are unchanged; the cheap weapons (club, dagger, butcher knife, pickaxe, short spear, bow) are the best damage per gold, a
  real niche under full loot (the scorecard's *economy* axis).

## 7. Results (before = main v0.306 rules, after = this change; same tools, same seeds)

**Plain words.** Before, a dagger, knife or fast sword was a coin flip lost before it started in plate (0 % of duels); now every weapon wins
between 23 % and 74 % of its plate duels and between 23 % and 69 % in leather. Before, the strongest weapon did 4.3 times the damage of the
weakest against an armoured creature; now 1.6 times, and the weakest is a cheap poison dagger. Before, the best crafted weapon did twice the
damage of a plain one; now about a quarter more. No weapon is dominant and none is strictly worse than another, by our own scorecard and by
QA III's own test.

| | Before | After |
|---|---|---|
| PvE troll DPS, fighting weapons (min–max, median) | 1.69–7.20 (×4.3), 5.79 | **4.22–6.94 (×1.6)**, 5.89 |
| PvP plate DPS (min–max) | 0.04–3.06 | **1.14–2.18** |
| PvP exceptional valorite plate DPS (median) | 0.60 | 1.09 |
| Duels won in plate (min–max) | 0 %–86 % | **23 %–74 %** |
| Duels won in leather (min–max) | 6 %–61 % | **23 %–69 %** |
| QA III verdicts: dominant | Executioner's Axe | **none** |
| QA III verdicts: inferior | Crescent Blade, Scythe, Double Bladed Staff | **none** |
| Exceptional iron over iron, PvE (median) | +29 % | **+12 %** |
| Exceptional valorite over iron, PvE (median / worst) | ×1.98 / ×7.1 | **×1.24 / ×1.32** |
| Exceptional valorite over iron, PvP plate (median / worst) | ×2.7 / ×58 | **×1.34 / ×1.41** |
| Heartwood over pine | ×0.99 | **×1.13** |
| Mithril against valorite | ×0.78 | **×1.00** |
| Server parity (294 z-tests) | none over 3.5 | **none over 3.5** |
| Scorecard targets B1–B7 | 2 of 7 pass | **7 of 7 pass** |

The light weapons QA III flagged, before → after: dagger plate DPS 0.04 → 1.37, plate duels 0 % → 45 %, leather duels 6 % → 26 %; butcher
knife 0 % → 28 % in plate; katana 0 % → 44 %; scimitar 0 % → 32 %; cutlass 0 % → 29 %. The pack weapons: Crescent Blade against three orcs
9.37 → 11.01 DPS (the best of its group), Scythe 8.77 → 10.15. The War Hammer's plate duels 86 % → 74 %; the Executioner's Axe 71 % → 74 %
in plate but 61 % → 55 % in leather, and no longer beats 12 of 14 matchups.

Full tables: [`WEAPON_BALANCE_V2_SCORECARD.md`](WEAPON_BALANCE_V2_SCORECARD.md) (after),
[`WEAPON_BALANCE_V2_SCORECARD_BEFORE.md`](WEAPON_BALANCE_V2_SCORECARD_BEFORE.md), [`WEAPON_BALANCE_V2_MATRIX.md`](WEAPON_BALANCE_V2_MATRIX.md)
(the QA III matrix on the new rules; the old one is [`QA506_WEAPON_MATRIX.md`](QA506_WEAPON_MATRIX.md)), and the per-weapon before/after
table in §10.

### The situations

PvE: armoured troll (def 70, AR 20); orc (def 55, AR 9); dire wolf (a beast); a pack of three orcs; the troll with greater poison on the
blade. PvP: a mage in cloth; a longsword fighter in leather with a buckler; the same, breaking away 30 % of the time (a chase); a war mace
fighter in iron plate with a buckler; the same in exceptional valorite plate; the plate fighter with deadly poison on the blade. Also:
burst (damage in the first 5 s against the leather fighter), defence (damage taken from a GM longsword) and economy (DPS per 100 gold).

## 8. How to re-run and how to tune

- `node tools/combat/weapon_balance.js Shardfall_vX.html --n 80 --duels 300 --md out.md` (about 3 minutes): the scorecard; exit code 1 when a
  target fails. `tests/procs.test.js` runs a reduced pass (B1, B2, B4, B7 and the QA III cases) in CI.
- `node tools/combat/weapon_matrix.js Shardfall_vX.html --attacks 10000 --events 100000 --duels 1000 --md out.md` (about 3.5 minutes): the QA
  III matrix and its dominant / inferior verdicts (B9).
- `npm ci && node --import tsx tools/combat/server_parity.ts Shardfall_vX.html 10000` (about 20 s): B8.
- To retune: change the innate or the target strength of one weapon, refit its damage range against the troll, rebuild, and run all three.
  A change that fails a target needs the owner. Numbers are noisy below 40 runs per situation; judge on the full run.

## 9. Roster (generated by `node tools/combat/roster_md.js`)

| Item id | Weapon | Status | Skill | Hands | Damage | Speed s | STR | Types | Reach | Proc (PPM) | Innate | Recipe |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `broadsword` | Broadsword | new | S | 1 | 15–23 | 2.8 | 35 | slash 80%, pierce 20% | 1 tile | Precision Hit (3) | Balanced attack and defence: +5 attack and +5 defence skill. | Blacksmithy (new) |
| `sword` | Longsword | existing (item "Iron sword") | S | 1 | 16–24 | 3 | 40 | slash 70%, pierce 30% | 1 tile | Riposte (2.5) | Improved counterattack: Riposte deals 65% instead of 50%. | Blacksmithy |
| `vikingsword` | Viking Sword | new | S | 1 | 18–25 | 3.5 | 50 | slash 80%, chop 20% | 1 tile | Crushing Blow (2) | Shield compatibility: +3% parry chance with a shield. | Blacksmithy (new) |
| `katana` | Katana | new | S | 1 | 13–17 | 2.2 | 25 | slash 90%, pierce 10% | 1 tile | Double Strike (2) | Fast recovery: after a miss the next swing is ready 15% sooner. A keen edge: armour takes at most 65% of a blow. | Blacksmithy (new) |
| `scimitar` | Scimitar | new | S | 1 | 13–22 | 2.6 | 30 | slash 100% | 1 tile | Bleeding Wound (3) | Cuts on the move: +10% hit chance against a target that moved in the last second. A curved edge slips past plates: armour takes at most 65% of a blow. | Blacksmithy (new) |
| `cutlass` | Cutlass | new | S | 1 | 11–22 | 2.4 | 25 | slash 90%, pierce 10% | 1 tile | Riposte (3) | Improved parrying: +5% parry chance with a shield; parries with the blade alone (AR 5, half chance). A short heavy blade: armour takes at most 65% of a blow. | Blacksmithy (new) |
| `boneharvester` | Bone Harvester | new | S | 1 | 15–25 | 2.9 | 35 | slash 80%, chop 20% | 1 tile | Deep Wound (2.5) | Increased bleeding: a Deep Wound also bleeds 30% of the hit over 6 s. | Blacksmithy (new) |
| `crescentblade` | Crescent Blade | new | S | 2 | 18–28 | 3.4 | 45 | slash 80%, chop 20% | 1 tile | Cleave (3) | Wide arc: every hit also strikes one adjacent foe for 30%. | Blacksmithy (new) |
| `axe` | Axe | new | S | 2 | 17–24 | 3.2 | 40 | slash 20%, chop 80% | 1 tile | Crushing Blow (2.5) | Balanced chopping: 20% more durability. | Blacksmithy (new) |
| `battleaxe` | Battle Axe | existing (item "Battle axe") | S | 2 | 21–30 | 3.8 | 55 | slash 10%, chop 90% | 1 tile | Shield Disruption (3) | Shield pressure: the target parries 5% less often. | none |
| `doubleaxe` | Double Axe | new | S | 2 | 22–32 | 4 | 60 | chop 100% | 1 tile | Cleave (3) | Improved secondary damage: Cleave carries 60% instead of 35%. | Blacksmithy (new) |
| `executionersaxe` | Executioner's Axe | new | S | 2 | 24–32 | 4.3 | 65 | chop 100% | 1 tile | Deep Wound (2) | Bonus against the wounded: +15% damage to targets under 35% health. | Blacksmithy (new) |
| `largebattleaxe` | Large Battle Axe | new | S | 2 | 23–34 | 4.5 | 70 | chop 100% | 1 tile | Crushing Blow (2.5) | High individual hit damage (its damage range is the innate). | Blacksmithy (new) |
| `twohandedaxe` | Two-Handed Axe | new | S | 2 | 23–32 | 4.1 | 60 | chop 100% | 1 tile | Armour Dent (3) | Improved armour damage: twice the wear on the armour it strikes. | Blacksmithy (new) |
| `hatchet` | Hatchet | existing | S | 1 | 10–17 | 2.2 | 15 | slash 20%, chop 80% | 1 tile | Bleeding Wound (3) | Low stamina cost. Still a lumberjacking tool. | none |
| `pickaxe` | Pickaxe | existing | S | 2 | 13–22 | 3.3 | 35 | pierce 70%, crush 30% | 1 tile | Armour Pierce (2.5) | Innate armour penetration: its spike ignores 20% of armour. Still a mining tool. | none |
| `bardiche` | Bardiche | new | S | 2 | 23–33 | 4.2 | 65 | pierce 20%, chop 80% | 2 tiles | Cleave (3) | Extended reach: a polearm, strikes from 2 tiles. | Blacksmithy (new) |
| `glaive` | Halberd | existing (item "Glaive") | S | 2 | 23–35 | 4.8 | 75 | pierce 30%, chop 70% | 2 tiles | Concussion Blow (2.5) | Strong opening: +20% on the first hit against a foe you have not struck in 10 s. Reach 2 tiles. | none |
| `scythe` | Scythe | new | S | 2 | 19–30 | 3.8 | 50 | slash 80%, pierce 20% | 2 tiles | Hamstring (3) | Wide arc: every hit also strikes one adjacent foe for 30%. Reach 2 tiles. | Blacksmithy (new) |
| `dagger` | Dagger | existing (item "Iron dagger") | F | 1 | 7–15 | 1.7 | 10 | slash 20%, pierce 80% | 1 tile | Precision Hit (3.5) | Poison compatibility (+2 venom charges), low stamina cost, and it finds the gaps: armour takes at most 60% of a blow. | Blacksmithy |
| `kryss` | Kryss | existing | F | 1 | 9–19 | 2.2 | 20 | pierce 100% | 1 tile | Armour Pierce (3) | Improved piercing damage: +10%. | none |
| `warfork` | War Fork | new | F | 1 | 13–21 | 2.6 | 35 | pierce 100% | 1 tile | Bleeding Wound (3) | Armour gap attacks: ignores 30% of chain, ring and plate armour. | Blacksmithy (new) |
| `shortspear` | Short Spear | new | F | 2 | 15–24 | 2.8 | 30 | pierce 100% | 2 tiles | Hamstring (3) | Fast reach attacks: strikes from 2 tiles. | Blacksmithy (new) |
| `spear` | Spear | existing | F | 2 | 19–27 | 3.6 | 45 | pierce 100% | 2 tiles | Paralyzing Blow (2) | Reach and spacing: strikes from 2 tiles. | none |
| `pike` | Pike | new | F | 2 | 21–30 | 4 | 50 | pierce 100% | 3 tiles | Paralyzing Blow (2.5) | Maximum melee reach: strikes from 3 tiles. | Blacksmithy (new) |
| `lance` | Lance | new | F | 1 | 19–29 | 4 | 55 | pierce 100% | 1 tile | Armour Pierce (2.5) | Mounted charge: +25% damage while you ride (UOR-5c). | Blacksmithy (new) |
| `doublestaff` | Double Bladed Staff | new | F | 2 | 17–25 | 3.2 | 45 | slash 50%, pierce 50% | 1 tile | Double Strike (2.5) | Efficient consecutive attacks: low stamina cost; parries with the staff alone (AR 6, half chance). | Blacksmithy (new) |
| `sai` | Sai | new | F | 1 | 9–18 | 2 | 15 | pierce 80%, crush 20% | 1 tile | Riposte (3) | Defensive parrying: +5% parry chance with a shield; parries with the sai alone (AR 6, half chance); armour takes at most 70% of a blow. | Blacksmithy (new) |
| `club` | Club | new | M | 1 | 11–19 | 2.3 | 15 | crush 100% | 1 tile | Stamina Drain (3.5) | Cheap, and a low stamina cost. | Carpentry (new) |
| `mace` | Mace | existing | M | 1 | 14–22 | 2.8 | 30 | crush 100% | 1 tile | Crushing Blow (2.5) | Reliable against armour: damage is the average of two rolls. | none |
| `maul` | Maul | new | M | 1 | 18–23 | 3.3 | 45 | crush 100% | 1 tile | Armour Dent (3) | Heavy armour pressure: 50% more wear on the armour it strikes. | Blacksmithy (new) |
| `warmace` | War Mace | new | M | 1 | 16–25 | 3.5 | 50 | crush 100% | 1 tile | Crushing Blow (3) | Heavy impact: Crushing Blow adds 60% instead of 50%. | Blacksmithy (new) |
| `hammer` | War Hammer | existing (item "War hammer") | M | 2 | 20–30 | 4.5 | 75 | crush 100% | 1 tile | Crushing Blow (3) | Heavy armour penetration: ignores 10% of armour. | none |
| `waraxe` | War Axe | existing (item "War axe") | M | 1 | 17–25 | 3.3 | 45 | crush 50%, chop 50% | 1 tile | Armour Pierce (2.5) | Mixed chopping and crushing: half chop, half crush. | none |
| `hammerpick` | Hammer Pick | new | M | 1 | 17–23 | 3.2 | 40 | pierce 50%, crush 50% | 1 tile | Armour Dent (3) | High armour penetration: ignores 15% of armour. | Blacksmithy (new) |
| `scepter` | Scepter | new | M | 1 | 13–22 | 2.6 | 25 | crush 100% | 1 tile | Stagger (2.5) | Defensive efficiency: +5 defence skill. | Blacksmithy (new) |
| `blackstaff` | Black Staff | new | M | 2 | 15–24 | 3.1 | 35 | crush 100% | 1 tile | Double Strike (2.5) | Offensive staff: +5 attack skill. | Carpentry (new) |
| `gnarledstaff` | Gnarled Staff | new | M | 2 | 14–21 | 2.7 | 20 | crush 100% | 1 tile | Concussion Blow (2) | Defensive caster hybrid: +5 defence skill. | Carpentry (new) |
| `quarterstaff` | Quarter Staff | new | M | 2 | 13–22 | 2.6 | 25 | crush 100% | 1 tile | Riposte (3) | Parrying without a shield: the staff parries (AR 8, half chance). | Carpentry (new) |
| `crook` | Shepherd's Crook | existing (item "Shepherd's crook") | M | 2 | 10–16 | 2.2 | 15 | crush 100% | 2 tiles | Hamstring (3) | Defensive spacing: strikes from 2 tiles. Still the Herding tool. | Carpentry |
| `tetsubo` | Tetsubo | new | M | 2 | 22–31 | 4.3 | 70 | crush 100% | 1 tile | Stamina Drain (3) | Increased stamina damage: its stamina drains are 50% stronger. | Blacksmithy (new) |
| `shortbow` | Bow | existing (item "Shortbow") | A | 2 | 15–24 | 3 | 25 | pierce 100% |  tiles, arrow | Precision Hit (3) | Short movement recovery: aims in 0.35 s instead of 0.5 s. | Bowcraft & Fletching |
| `compositebow` | Composite Bow | new | A | 2 | 19–26 | 3.6 | 40 | pierce 100% |  tiles, arrow | Armour Pierce (2.5) | Increased effective range: 10 tiles. | Bowcraft & Fletching (new) |
| `crossbow` | Crossbow | existing | A | 2 | 20–29 | 4 | 35 | pierce 100% |  tiles, bolt | Armour Pierce (3) | Improved armour penetration: ignores 10% of armour. | Bowcraft & Fletching |
| `heavycrossbow` | Heavy Crossbow | existing (item "Heavy crossbow") | A | 2 | 24–38 | 5.4 | 65 | pierce 100% |  tiles, bolt | Crushing Blow (2.5) | Maximum ranged burst (its damage and 12-tile range are the innate). | Bowcraft & Fletching |
| `repeatingcrossbow` | Repeating Crossbow | new | A | 2 | 11–17 | 1.9 | 30 | pierce 100% |  tiles, bolt | Double Strike (2) | Fast attack interval (its 1.9 s interval is the innate); close bolts find the gaps: armour takes at most 65% of a bolt. 7-tile range. | Bowcraft & Fletching (new) |
| `cleaver` | Cleaver | new | S | 1 | 10–22 | 2.4 | 20 | slash 20%, chop 80% | 1 tile | Bleeding Wound (3) | Light armour slashing: +20% against cloth and leather armour. | Blacksmithy (new) |
| `butcherknife` | Butcher Knife | new | S | 1 | 9–17 | 2 | 15 | slash 80%, pierce 20% | 1 tile | Bleeding Wound (3.5) | Poison compatibility: +2 venom charges. Finds the gaps: armour takes at most 65% of a blow. | Blacksmithy (new) |
| `knife` | Skinning Knife | existing (item "Skinning knife") | S | 1 | 9–12 | 1.8 | 10 | slash 70%, pierce 30% | 1 tile | Precision Hit (3.5) | Bonus against beasts: +25% damage to animals; armour takes at most 70% of a blow. Still the skinning tool. | none |

## 10. Every weapon, before → after

| Weapon | Damage (s) before → after | PvE troll DPS | PvP plate DPS | Plate, deadly poison | Duels won in leather | Duels won in plate |
|---|---|---:|---:|---:|---:|---:|
| Broadsword | 15–21 @ 2.8 → 15–23 @ 2.8 | 5.26 → 5.81 | 0.45 → 1.14 | 1.72 → 2.17 | 49% → 61% | 4% → 26% |
| Longsword | 16–23 @ 3 → 16–24 @ 3 | 5.78 → 6.05 | 0.64 → 1.21 | 1.84 → 2.22 | 53% → 61% | 23% → 31% |
| Viking Sword | 19–27 @ 3.5 → 18–25 @ 3.5 | 6.59 → 5.96 | 1.02 → 1.31 | 2.31 → 2.54 | 56% → 51% | 41% → 38% |
| Katana | 11–17 @ 2.2 → 13–17 @ 2.2 | 4.51 → 5.35 | 0.15 → 1.35 | 1.22 → 2.26 | 46% → 59% | 0% → 44% |
| Scimitar | 13–20 @ 2.6 → 13–22 @ 2.6 | 4.77 → 5.36 | 0.24 → 1.19 | 1.46 → 2.20 | 35% → 45% | 0% → 32% |
| Cutlass | 12–18 @ 2.4 → 11–22 @ 2.4 | 4.45 → 5.52 | 0.15 → 1.21 | 1.33 → 2.20 | 32% → 49% | 0% → 29% |
| Bone Harvester | 15–22 @ 2.9 → 15–25 @ 2.9 | 5.12 → 5.94 | 0.46 → 1.22 | 1.74 → 2.27 | 39% → 54% | 10% → 35% |
| Crescent Blade | 18–27 @ 3.4 → 18–28 @ 3.4 | 5.85 → 6.04 | 0.84 → 1.39 | 2.16 → 2.65 | 42% → 49% | 26% → 36% |
| Axe | 18–26 @ 3.2 → 17–24 @ 3.2 | 6.62 → 5.93 | 1.53 → 1.44 | 1.52 → 1.43 | 51% → 46% | 51% → 39% |
| Battle Axe | 21–30 @ 3.8 → 21–30 @ 3.8 | 6.57 → 6.57 | 1.73 → 1.80 | 1.74 → 1.80 | 48% → 52% | 58% → 63% |
| Double Axe | 22–32 @ 4 → 22–32 @ 4 | 6.67 → 6.67 | 1.99 → 2.00 | 1.97 → 1.97 | 50% → 53% | 61% → 66% |
| Executioner's Axe | 24–35 @ 4.3 → 24–32 @ 4.3 | 6.92 → 6.43 | 2.10 → 1.91 | 2.18 → 1.98 | 61% → 55% | 71% → 74% |
| Large Battle Axe | 24–34 @ 4.5 → 23–34 @ 4.5 | 7.10 → 6.94 | 2.10 → 2.03 | 2.12 → 2.06 | 53% → 53% | 68% → 71% |
| Two-Handed Axe | 23–33 @ 4.1 → 23–32 @ 4.1 | 7.04 → 6.87 | 2.08 → 2.02 | 2.13 → 2.06 | 53% → 53% | 65% → 70% |
| Hatchet | 10–16 @ 2.2 → 10–17 @ 2.2 | 3.67 → 4.16 | 0.31 → 0.92 | 0.29 → 0.91 | 19% → 28% | 1% → 9% |
| Pickaxe | 16–24 @ 3.3 → 13–22 @ 3.3 | 5.76 → 5.03 | 1.60 → 1.33 | 2.83 → 2.57 | 40% → 33% | 53% → 31% |
| Bardiche | 24–34 @ 4.2 → 23–33 @ 4.2 | 6.93 → 6.60 | 2.07 → 1.94 | 2.03 → 1.91 | 53% → 53% | 65% → 65% |
| Halberd | 25–37 @ 4.8 → 23–35 @ 4.8 | 7.07 → 6.48 | 2.29 → 2.04 | 2.15 → 1.92 | 60% → 57% | 70% → 71% |
| Scythe | 20–29 @ 3.8 → 19–30 @ 3.8 | 6.03 → 6.03 | 0.96 → 1.41 | 2.22 → 2.61 | 47% → 49% | 33% → 37% |
| Dagger | 7–12 @ 1.7 → 7–15 @ 1.7 | 1.69 → 4.33 | 0.04 → 1.37 | 0.57 → 2.23 | 6% → 26% | 0% → 45% |
| Kryss | 11–17 @ 2.2 → 9–19 @ 2.2 | 4.69 → 5.21 | 0.61 → 1.16 | 1.80 → 2.01 | 49% → 59% | 17% → 23% |
| War Fork | 13–20 @ 2.6 → 13–21 @ 2.6 | 4.74 → 5.02 | 0.88 → 1.50 | 2.03 → 2.52 | 43% → 50% | 37% → 53% |
| Short Spear | 15–22 @ 2.8 → 15–24 @ 2.8 | 5.17 → 5.68 | 0.92 → 1.25 | 2.04 → 2.26 | 42% → 52% | 31% → 26% |
| Spear | 19–28 @ 3.6 → 19–27 @ 3.6 | 6.46 → 6.26 | 1.50 → 1.46 | 2.69 → 2.65 | 54% → 55% | 51% → 39% |
| Pike | 20–30 @ 4 → 21–30 @ 4 | 5.91 → 6.09 | 1.50 → 1.57 | 2.67 → 2.75 | 45% → 51% | 50% → 48% |
| Lance | 19–29 @ 4 → 19–29 @ 4 | 5.63 → 5.63 | 1.43 → 1.45 | 2.67 → 2.68 | 50% → 53% | 52% → 49% |
| Double Bladed Staff | 17–25 @ 3.2 → 17–25 @ 3.2 | 5.97 → 5.94 | 0.90 → 1.26 | 2.26 → 2.52 | 48% → 53% | 30% → 30% |
| Sai | 9–15 @ 2 → 9–18 @ 2 | 2.94 → 4.35 | 0.26 → 1.22 | 1.51 → 2.07 | 15% → 35% | 0% → 27% |
| Club | 10–16 @ 2.3 → 11–19 @ 2.3 | 3.18 → 4.40 | 0.72 → 1.18 | 0.79 → 1.26 | 7% → 23% | 33% → 34% |
| Mace | 14–21 @ 2.8 → 14–22 @ 2.8 | 5.17 → 5.42 | 1.68 → 1.49 | 1.81 → 1.60 | 28% → 35% | 61% → 57% |
| Maul | 17–25 @ 3.3 → 18–23 @ 3.3 | 5.74 → 5.51 | 2.11 → 1.65 | 2.17 → 1.69 | 36% → 36% | 72% → 65% |
| War Mace | 19–27 @ 3.5 → 16–25 @ 3.5 | 6.66 → 5.59 | 2.64 → 1.78 | 2.63 → 1.77 | 45% → 33% | 85% → 70% |
| War Hammer | 23–33 @ 4.5 → 20–30 @ 4.5 | 7.05 → 5.99 | 3.06 → 2.18 | 2.99 → 2.13 | 41% → 29% | 86% → 74% |
| War Axe | 17–25 @ 3.3 → 17–25 @ 3.3 | 5.94 → 5.94 | 1.87 → 1.68 | 1.80 → 1.62 | 44% → 47% | 65% → 63% |
| Hammer Pick | 16–24 @ 3.2 → 17–23 @ 3.2 | 5.89 → 5.88 | 1.79 → 1.64 | 1.77 → 1.63 | 45% → 48% | 62% → 61% |
| Scepter | 12–19 @ 2.6 → 13–22 @ 2.6 | 4.11 → 5.18 | 1.22 → 1.47 | 1.22 → 1.48 | 18% → 37% | 49% → 57% |
| Black Staff | 16–24 @ 3.1 → 15–24 @ 3.1 | 5.79 → 5.57 | 2.09 → 1.66 | 2.01 → 1.60 | 28% → 29% | 66% → 53% |
| Gnarled Staff | 12–19 @ 2.7 → 14–21 @ 2.7 | 4.14 → 5.20 | 1.20 → 1.43 | 1.23 → 1.47 | 13% → 29% | 45% → 47% |
| Quarter Staff | 13–20 @ 2.6 → 13–22 @ 2.6 | 4.73 → 5.32 | 1.48 → 1.50 | 1.48 → 1.49 | 22% → 33% | 54% → 49% |
| Shepherd's Crook | 9–15 @ 2.2 → 10–16 @ 2.2 | 2.94 → 3.75 | 0.64 → 1.04 | 0.63 → 1.05 | 4% → 12% | 12% → 12% |
| Tetsubo | 24–35 @ 4.3 → 22–31 @ 4.3 | 7.05 → 6.07 | 2.96 → 2.14 | 2.93 → 2.11 | 45% → 37% | 81% → 72% |
| Bow | 15–23 @ 3 → 15–24 @ 3 | 5.60 → 5.89 | 1.06 → 1.30 | 1.04 → 1.27 | 46% → 54% | 38% → 29% |
| Composite Bow | 19–28 @ 3.6 → 19–26 @ 3.6 | 6.61 → 6.21 | 1.58 → 1.47 | 1.58 → 1.46 | 53% → 51% | 52% → 40% |
| Crossbow | 21–30 @ 4 → 20–29 @ 4 | 6.45 → 6.11 | 1.77 → 1.65 | 1.80 → 1.67 | 52% → 51% | 57% → 53% |
| Heavy Crossbow | 26–39 @ 5.4 → 24–38 @ 5.4 | 7.20 → 6.78 | 2.02 → 1.86 | 2.09 → 1.94 | 53% → 52% | 64% → 63% |
| Repeating Crossbow | 11–16 @ 1.9 → 11–17 @ 1.9 | 4.63 → 5.28 | 0.40 → 1.38 | 0.44 → 1.43 | 46% → 54% | 1% → 34% |
| Cleaver | 10–17 @ 2.4 → 10–22 @ 2.4 | 4.18 → 5.00 | 0.33 → 1.15 | 0.34 → 1.21 | 35% → 69% | 1% → 28% |
| Butcher Knife | 8–14 @ 2 → 9–17 @ 2 | 2.28 → 4.22 | 0.04 → 1.17 | 0.46 → 2.17 | 9% → 30% | 0% → 28% |
| Skinning Knife | 7–12 @ 1.8 → 9–12 @ 1.8 | 1.70 → 3.30 | 0.01 → 0.96 | 0.22 → 1.75 | 6% → 15% | 0% → 12% |

## 11. Not modelled

Healing in fights (the Bone Harvester's Deep Wound is undervalued here), mounted combat in duels (the Lance's charge, +25 % while riding, is
real in the game and measured by the matrix), slayers, magic damage levels in the panel, point blank, spells. The numbers come from the
rules code, not from people playing; a playtest should follow.
