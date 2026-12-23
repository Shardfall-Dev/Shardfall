# Pet balance (launch, 2026-12-23)

Seeded calculations over the game's rules, not played fights. Pets fully trained and bonded, ordinary grade. The warrior is the
best weapon per situation from `WEAPON_BALANCE_V2_SCORECARD.md` with an exceptional top material (about +27 %, +40 % on plate),
Weapon skill, Tactics and Anatomy 100. Damage per second:

| Target | Warrior | Best pack before | Best pack now |
|---|---:|---:|---:|
| Armoured troll | 8.8 | 22.8 (2.6x) | 10.6 (1.2x) |
| Orc | 12.2 | 37.4 (3.1x) | 16.9 (1.4x) |
| Beast | 13.1 | 37.6 (2.9x) | 17.4 (1.3x) |
| Player, mage | 7.3 | 17.9 (2.5x) | 7.0 (1.0x) |
| Player, leather | 4.5 | 11.2 (2.5x) | 4.8 (1.1x) |
| Player, plate | 3.1 | 4.7 (1.6x) | 2.9 (0.9x) |

Before: five alligators (mixed with a dread spider against plate). Now: a dread spider and a cougar; against players the dread
spider's damage, since a pack at one player shares the damage of its hardest hitter. Legendary grade (one animal in 2,000) adds more: 1.65 to 1.85x in
hunting, 1.2 to 1.4x against players.

Not covered: a character who is both a warrior and a tamer adds both (seven skills fit under the 700 cap).

## Played on a local realm (server rules, 15 to 20 fights each)

Pets fully trained and bonded; the warrior GM in full plate with an exceptional valorite large battle axe. Seconds to kill:

| Pack | Ogre | Troll |
|---|---:|---:|
| GM warrior | 16.5 | 16.5 |
| Bear and black bear | 15.5 | 15.5 |
| Grizzly and black bear | 11.5 | 11.5 |
| Dread spider | 10 | 10 |

The dread spider is about 1.65x the warrior here, above the table's figure: real monsters wear armour rating 8 to 10, not the 20 the
calculation used, which helps natural blows more than weapons. Venom made no difference.

Against a plate warrior who goes straight for an unarmoured tamer who only commands (20 fights each): the warrior wins all of them
in about 8 s. The pets hurt the warrior 1.7 a second (bear pack), 2.1 (grizzly pack) and 4.2 (dread spider).

A plate warrior who ignores the pets falls in 56 s (bear and black bear), 41 s (grizzly and black bear), 47.5 s (alligator and
black bear) or 24.5 s (dread spider). The mid-tier figures come from `World.PET_GAP`: against characters, armour takes at most
40 % of a tamed bear's or alligator's blow (before this: 0.5 and 0.9 a second). Monsters are unaffected.

## Dragons (played the same way, 2026-12-23; wild ones switched off, `docs/design/DRAGONS.md`)

One fully trained tame dragon alone, 60 fights each. It fills four slots (drake) or all five. Seconds to kill, and how long a plate
warrior who ignores it lasts:

| Pack | Ogre | Troll | Plate warrior falls in |
|---|---:|---:|---:|
| GM warrior | 16.2 | 16.2 | – |
| Dread spider | 12.4 | 11.6 | 24.5 |
| Moor drake | 13.6 | 13.0 | 40.5 |
| Cinder dragon | 12.4 | 12.5 | 26.75 |
| Rime dragon | 12.6 | 12.6 | 26.75 |

A plate warrior who goes straight for the tamer won 20 of 20 against each. The limits held to: at most 1.65x a warrior in hunting,
at least 24 s to bring down a plate warrior who ignores it. Breath is included.

A mage preparing spells over and over: one cougar breaks 49 % of preparations and five cougars break 49 %; one grizzly breaks
33 % and grizzly plus black bear 33 %. A pack interrupts as one attacker.
