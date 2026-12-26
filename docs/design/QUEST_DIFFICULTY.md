# How hard the dungeon quests are for whoever they are offered to

Measured 2026-12-26 on v0.346 for the bug hunt "from login to finishing all quests". Nothing was tuned: the changes at the end are proposals for the owner.

**How.** `tools/combat/quest_walk.ts` walks swordsmen from the dungeon's stair to what the quest asks for, in the real server world: creatures at full strength, real stairs, real rules. Each has the Tactics the quest names (swords and the rest in step), 60 bandages, and rests between fights. They bandage at 85 % health and back off below half. They use no potions, magic or pets, and never lure a creature away from its fellows, so a clever player does better than this and a careless one worse. Runs stop after 30 minutes.

Runs that finished the quest, of all runs:

| Quest (dungeon) | Tactics named | Shop armour, alone | Iron plate, alone | Plate, alone, more Tactics | Shop armour, two | Plate, two | Plate, three |
|---|---|---|---|---|---|---|---|
| DB1 (Sunken Bell) | 40 | 0 of 8 | 10 of 12 | 55: 10 of 12 | 2 of 6 | 6 of 6 | 6 of 6 |
| WL1 (Sunken Bell) | 40 | 0 of 8 | 9 of 12 | 55: 9 of 12 | 1 of 6 | 6 of 6 | 6 of 6 |
| WL2 (Liar's Keep) | 45 | 0 of 8 | 3 of 12 | 75: 10 of 12 | 0 of 6 | 4 of 6 | 6 of 6 |
| WL3 (Hollowdeep) | 55 | 0 of 8 | 7 of 9 | 70: 9 of 9 | 2 of 6 | 6 of 6 | 6 of 6 |
| WL4 (Gilt Maw) | 65 | 0 of 8 | 2 of 11 | 95: 10 of 12 | 2 of 6 | 5 of 6 | 6 of 6 |
| WL5 (Sorrowstone) | 70 | 0 of 8 | 0 of 8 | **100: 0 of 20** | 0 of 6 | **0 of 6** | 6 of 6 |
| WL6K (Wyrmhold) | 80 | 0 of 8 | 0 of 12 | 100: 2 of 12 | 0 of 6 | 1 of 6 | 6 of 6 |
| WL6T (Wyrmhold) | 80 | 0 of 8 | 7 of 12 | 100: 11 of 12 | 3 of 6 | 6 of 6 | 6 of 6 |

"Shop armour" is Poor studded leather, a bascinet and a metal shield, the best the shops sell. "Iron plate" is a smith's plain iron plate and a kite shield.

**What it says**

- Shops alone never equip you for a dungeon quest. A player-made suit decides more than 15 points of Tactics do. No giver says so.
- "Made for Tactics N or more, or for company" is right for company of three everywhere, and for one alone only in the Sunken Bell and Hollowdeep, in plate.
- Sorrowstone (WL5) is the wall of the story. A grandmaster in iron plate dies to its skeletal knights and pale wraiths every time, and so do two at the Tactics named.
- In company only the last blow counts, for one person. Three friends need three times the kills, and nobody is told so until the count does not move.

**Proposals for the owner (none made)**

1. Company shares the kill: every party member near the creature gets the count, for the Winter Ledger's dungeon steps. The givers already say "or for company".
2. Say what to wear: the giver's warning adds "in a smith's armour, not a shop's".
3. Raise the Tactics the story names to what one person needs: WL2 45 to 75, WL4 65 to 95, WL6K 80 to "for company". It is a warning, never a bar.
4. Sorrowstone: ask for 2 instead of 4 (one grave knight, or two wraiths), or thin the skeletal knights on its first floor.
5. A tamer's or bard's kill by pet counts for the Winter Ledger, which is offered to every trade.
