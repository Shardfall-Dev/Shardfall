# How hard the dungeon quests are for whoever they are offered to

Measured 2026-12-26 on v0.346 for the bug hunt "from login to finishing all quests". The five proposals at the end were made the same day (the coordinator's pick; the owner can change them). The table's "Tactics named" is what the giver said then.

**How.** `tools/combat/quest_walk.ts` walks swordsmen from the dungeon's stair to what the quest asks for, in the real server world: creatures at full strength, real stairs, real rules. Each has the Tactics the quest names (swords and the rest in step), 60 bandages, and rests between fights. They bandage at 85 % health and back off below half. They use no potions, magic or pets, and never lure a creature away from its fellows, so a clever player does better than this and a careless one worse. Runs stop after 30 minutes.

Runs that finished the quest, of all runs:

| Quest (dungeon) | Tactics named | Shop armour, alone | Iron plate, alone | Plate, alone, more Tactics | Shop armour, two | Plate, two | Plate, three |
|---|---|---|---|---|---|---|---|
| DB1 (Sunken Bell) | 40 | 0 of 8 | 10 of 12 | 55: 10 of 12 | 2 of 6 | 6 of 6 | 6 of 6 |
| WL1 (Sunken Bell) | 40 | 0 of 8 | 9 of 12 | 55: 9 of 12 | 1 of 6 | 6 of 6 | 6 of 6 |
| WL2 (Liar's Keep) | 45 | 0 of 8 | 3 of 12 | 75: 10 of 12 | 0 of 6 | 4 of 6 | 6 of 6 |
| WL3 (Hollowdeep) | 55 | 0 of 8 | 7 of 9 | 70: 9 of 9 | 2 of 6 | 6 of 6 | 6 of 6 |
| WL4 (Gilt Maw) | 65 | 0 of 8 | 2 of 11 | 95: 10 of 12 | 2 of 6 | 5 of 6 | 6 of 6 |
| WL5 (Sorrowstone), asking for 4 as before | 70 | 0 of 8 | 0 of 8 | **100: 0 of 20** | 0 of 6 | **0 of 6** | 6 of 6 |
| WL5 (Sorrowstone), asking for 2 as now | 70 | 0 of 8 | 0 of 12 | 85: 1 of 12, 100: 4 of 12 | 0 of 6 | 2 of 6 | 6 of 6 |
| WL6K (Wyrmhold) | 80 | 0 of 8 | 0 of 12 | 100: 2 of 12 | 0 of 6 | 1 of 6 | 6 of 6 |
| WL6T (Wyrmhold) | 80 | 0 of 8 | 7 of 12 | 100: 11 of 12 | 3 of 6 | 6 of 6 | 6 of 6 |

"Shop armour" is Poor studded leather, a bascinet and a metal shield, the best the shops sell. "Iron plate" is a smith's plain iron plate and a kite shield.

**What it says**

- Shops alone never equip you for a dungeon quest. A player-made suit decides more than 15 points of Tactics do. No giver says so.
- "Made for Tactics N or more, or for company" is right for company of three everywhere, and for one alone only in the Sunken Bell and Hollowdeep, in plate.
- Sorrowstone (WL5) is the wall of the story. A grandmaster in iron plate dies to its skeletal knights and pale wraiths every time, and so do two at the Tactics named.
- Company used to share nothing: only the last blow counted, for one person, so three friends needed three times the kills. The company columns count the company's kills together, which is what the game does now for the Winter Ledger; for DB1 each still needs their own.
- Asking for 2 in Sorrowstone helps but does not make it a chapter for one: it is still a place for three, or for a grandmaster with luck.

**Proposals**

1. **Made.** Company shares the kill: every living party member within 20 m of the one who struck the last blow gets the count, for the Winter Ledger's dungeon steps (`PARTY_KILL`, `server/src/world/quests.ts`; `PARTY.questNear`). The givers already say "or for company".
2. **Made.** Say what to wear: the giver and the journal say to go in a smith's armour, not a shop's, at any skill, for the Winter Ledger's fights and the six dungeon stories (`gqWarnText`, `src/leads.js`).
3. **Made.** The Tactics the story names is what one person needs: WL2 45 to 75, WL4 65 to 95, WL5 70 and WL6K 80 to "for company of three or more" (`band`). It is a warning, never a bar, but the game no longer suggests a chapter below its number.
4. **Made.** Sorrowstone asks for 2 instead of 4 (one grave knight, the Lich, or two wraiths). Not made: thinning the skeletal knights on its first floor, which is what still kills one alone.
5. **Made.** A kill by your own pet or summon, with you alive and within 20 m, counts for the Winter Ledger's dungeon steps, and for your party beside you. Not made: a creature a bard has set on another.

## The Gilt Maw made easier (owner, 2026-12-27: "easier for now")

One person in iron chain, at the Tactics the chapter names, nearly always died in WL4. Two things changed, and nothing else: the Maw and its creatures are the same for everyone.

- Quill gives five antidotes with the work. The giant serpents' poison is what kills there: a bandage used on it heals nothing.
- Two giant serpents are enough instead of three; the Gilded Wyrm still settles it alone. Whoever already had two is done with that step.

24 runs each, alone, same method; "now" drinks the antidotes as soon as poisoned (last argument of `quest_walk.ts`):

| WL4, alone | Before | Two serpents, no antidotes | Now |
|---|---|---|---|
| Iron chain, Tactics 95 | 3 of 24 | 11 of 24 | 20 of 24 |
| Iron chain, Tactics 80 | 0 of 24 | not run | 11 of 24 |
| Iron plate, Tactics 95 | 19 of 24 | 23 of 24 | 24 of 24 |
| Iron plate, Tactics 80 | not run | not run | 21 of 24 |
| Shop armour, Tactics 95 | 1 of 16 | not run | 14 of 24 |

"For now": to make it harder again, change `need` and `grant` of `WL4` in `src/game.js`. The named Tactics stays 95.
