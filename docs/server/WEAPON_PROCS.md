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

## Not online yet

- The weapons' innate numbers (damage types against armour, the light / wounded / opening / beast bonuses, innate armour
  penetration, metal damage, the katana's miss recovery, the scimitar's moving cut, point blank, the wide arc, mace stamina damage)
  and venom on blades: MP-05-02b.
- Procs between characters wait for PvP (MP-07-00).
