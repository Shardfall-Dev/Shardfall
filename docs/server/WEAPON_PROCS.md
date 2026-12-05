# Server weapon procs (MP-05-02)

Weapon System V1.1 (`docs/combat/WEAPON_SYSTEM_V1_1.md`) online. Every one of the 49 weapons names one automatic proc; nothing is
ever pressed. The server rolls it on its own random stream with the game's pure rules (`src/procs.js`, `SF.PROC`), loaded by
`shared/game-rules-adapter.js`, and applies what it does as `game.js applyBlow / applyProcEffects / procCC / procTick` do offline.
Code: `server/src/world/combat.ts` (the roll and the procs that change the hit), `server/src/world/world.ts` (`procHit`,
`procOnCharacter`, `woundCreature`, `procStep`), `server/src/world/creatures.ts` (held and slowed creatures).
Tests: `tests/server/unit/procs.test.ts`.

## The roll

- Only a landed primary blow rolls (`event: 'hit'`); a miss, movement, idling or a target switch rolls nothing.
- Chance: `SF.PROC.chance(weapon, interval, weapon skill)`, the interval being the swing delay the server scheduled for that swing.
- Cooldowns are per character and per proc (`SF.PROC.newCd`), kept by the world by character id: a weapon swap, a target change or a
  reconnect never resets them (a restart does; the longest is 15 s). A weapon change locks procs for `SF.PROC.SWAP_LOCK` (2 s).
- A bow's proc is rolled when the arrow is loosed; an arrow that goes wide or is blocked gives the cooldown back.
- Concussion Blow needs mana: creatures have none, so it never fires on one (as offline).

## What a proc does on a creature

| Proc | Online |
| --- | --- |
| Precision Hit, Crushing Blow, Armour Pierce | change the hit itself (top 25 % of the range, +50 %, 30 % of the armour ignored) |
| Bleeding Wound (and Deep Wound's innate bleed) | bleeds over 6 s, a tick every 2 s, credited to the character (a kill leaves remains) |
| Double Strike | strikes again for 40 % of the resolved hit |
| Cleave | up to 3 creatures already fighting you, near you and the first target, in sight, take 35 % through their own armour; never a bystander |
| Paralyzing Blow | holds the creature in place (1.25 s); bosses are immune |
| Hamstring | the creature moves at three quarters of its pace (3 s); bosses are immune |
| Stagger | a wind-up or recovery in progress runs 0.4 s longer (bosses half) |
| Armour Dent | −10 % armour effectiveness for 6 s, on every later blow |
| Shield Disruption, Deep Wound | set on the creature; it has no shield to block with and no heal to weaken |
| Stamina Drain | told; a creature fights at its natural stamina (offline its drained stamina slows nothing either) |
| Riposte | see below |

Crowd control shares one diminishing-returns state per target across every attacker (1, ½, ¼, then resisted for 15 s).
Secondary damage (bleeds, Double Strike, Cleave, Riposte) meets a boss's ward, never rolls a proc, poison, a gain or wear.

## Creatures with weapons, and Riposte

- `SF.MON_WPN` (moved from `game.js` to `src/rules.js`, shared): orcs and ettins club (Stamina Drain), lizardmen thrust a spear
  (Paralyzing Blow), trolls maul (Armour Dent), smugglers, the drowned captain and the Tithe blades cut (Riposte, which a creature
  never parries with). Their blows roll the weapon's proc at their attack rating on a 2.5 s rhythm; a boss's bolt does not.
- On a character: Stamina Drain takes stamina (capped per `SF.PROC.DRAIN_CAP`), Armour Dent weakens the character's armour against
  the next blows, a Paralyzing Blow holds the character: its movement intents are spent standing still (and acknowledged) until it
  ends, and the client stops sending steps meanwhile.
- A character's weapon parries without a shield at half the chance (`wParry`) and a shield-friendly blade parries better
  (`parryShield`), as offline. After a parried blow has resolved, a Riposte weapon (sword, cutlass, sai, quarterstaff) rolls its
  parry proc; it counterattacks for half a roll of its damage through the creature's armour, only from a living character at a
  living creature within the weapon's reach (SF-QA-031).

## Messages (server → client, no protocol change)

| | |
| --- | --- |
| `combat { k: 'hit', …, proc }` | the swing or blow that fired a proc carries its id |
| `combat { k: 'proc', a, t, id, n, dmg?, dur?, foes?, resisted?, immune? }` | a proc fired: the game's overhead word, journal line and sound (`procFeedback`) |
| `combat { k: 'wound', a?, t, dmg, ward?, hp, max, why }` | secondary damage on a creature (`why`: proc, bleed, cleave, riposte); followed by `death` when it kills |

Older clients ignore the new kinds.

## Innate numbers (MP-05-02b)

Each weapon's innate property (`SF.WEAPONS[id].inn`, Weapon System V1.1) works online as `game.js fighter / swingAt / applyBlow`
apply it offline. Code: `combat.ts` (`playerFighter`, `playerSwing`, `riposteRoll`, `swingDelay`), `world.ts` (`fightStep`,
`resolveSwing`). Tests: `tests/server/unit/innate.test.ts`.

| Innate | Online |
| --- | --- |
| +attack / +defence skill (broadsword, scepter, staves) | in the character's attack and defence rating, so in its hit chance and in a creature's |
| Point blank (long melee weapons under 0.9 m, bows under 2 m) | hit chance × 0.85 (`SF.POINT_BLANK`) |
| Moving cut (scimitar) | +10 % hit chance on a creature that moved in the last second |
| Damage | the weapon's uniform range (`w.dmg`), the mace's reliable roll (two rolls averaged), the metal's points (`SF.METAL_DMG`, also on a Riposte) |
| Damage types and bonuses | `SF.typeMul` × `SF.PROC.innateMul` inside `SF.TYPE_MUL_CAP`: a creature's hide counts as no armour (as offline), so the cleaver's light-armour +10 %, the executioner's axe on the wounded (under 35 %), the halberd's opening (no hit from you on it for 10 s, `SF.PROC.openingHit`) and the skinning knife on animals (`cls: 'animal'` in the exported species) |
| Armour penetration (pickaxe, war hammer, hammer pick, crossbow) | the creature's armour counts less (`SF.PROC.arMul`) |
| Attack interval | the swing timer is V1.1's `SF.swingDelay`: the weapon's own interval (the repeating crossbow's 1.9 s), Dexterity and the stamina share; the legacy T2A speed formula is gone from the server |
| Stamina per swing | `SF.WEAPONS[id].stam` comes off the character's stamina at each swing (one less for the low-stamina weapons) |
| Miss recovery (katana) | after a miss the next swing is ready 15 % of the interval sooner (the client's swing bar follows) |
| Aim time (short bow) | it looses 0.35 s after the archer stops, not 0.5 s |
| Wide arc (crescent blade, scythe) | a melee blow that drew blood strikes one more creature already fighting you for 15 % of the blow through its own armour: `combat { k: 'wound', why: 'arc' }` |
| Improved Riposte, Cleave, Crushing Blow, stamina drains, Deep Wound bleed, parrying, shield pressure | already online with the procs (MP-05-02) |

Without an effect online, as offline: mace stamina damage and the tetsubo's stronger drains on a creature (a creature fights at its
natural stamina), the improved armour wear of the maul and two-handed axe (creatures wear no armour pieces), the lance's mounted
bonus (no mounts). Between characters these wait for PvP (MP-07-00).

## Not online yet

- Venom on blades (Poisoning's charges, the dagger's and butcher knife's +2): MP-05-02c, after poison on creatures (#298).
- Procs between characters wait for PvP (MP-07-00).
