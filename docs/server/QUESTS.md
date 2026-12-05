# Optional quests online (MP-05-10)

Online, Abeerdoom's skill tutorials are the server's, on the offline game's own rules: `src/game.js` (`GQD`, `gqAccept`,
`gqClaim`, `gqMore`, `questEvent`, `stepDone`, `tutTick` / `tutSpawn`, `killMon`). Code: `server/src/world/quests.ts` (the pure
rules), `World.questCounter`, `questHappened` and `drillStep` (`server/src/world/world.ts`), `Population.practiceAt`
(`server/src/world/creatures.ts`). Data: `server/data/resources.json` `quests`, exported by `tools/export-world.py` from the
build (`src/online.js` `onQuestSource`). Tests: `tests/server/unit/quests.test.ts`, `tests/server/quests.test.ts` (over the
gateway and PostgreSQL).

## The quests

| Id | Giver | Needs | Steps | Reward |
| --- | --- | --- | --- | --- |
| FI1 First Iron | Greta Delve, mine foreman | Mining 0 | 3 iron ore from the King's Mine face; smelt 1 iron bar; show a bar (you keep it) | 20 gold and a pickaxe |
| BW1 A Blade for the Watch | Sergeant-at-arms Roderic Hale | Swordsmanship 0 | a melee weapon in hand (Hale lends a practice sword to a recruit with none); 2 barracks rats in the yard by your own blade | 15 gold and 5 bandages |
| CG1 The Cemetery Gate | Hale, after BW1 | Swordsmanship 0 | the restless skeleton at the cemetery gate, by your own blade | 10 gold |
| ED1 An Edge for Hammer & Mail | Tobias Ironhand | Blacksmithy 10 | forge an iron dagger at an Abeerdoom anvil (3 bars, 3 straps and tongs if you have none are handed over); give Tobias that dagger | 20 gold and tongs |

The Quay's guild quests (Dena's A Vein by the Water, Mara's Holdfast) are not online: their givers keep no post online yet.
The giver, minimum, materials, rewards and the number each step needs come from the build; what each step counts is
`STEP_RULES` / `STATE_RULES` in `quests.ts`, and a test fails if the build has a step the server does not know.

## Commands

At the giver (a keeper within reach, the counter's rule), `counter { op: 'quest', at, quest, act }`:

- `accept`: the skill minimum, the quest before it, and the practice materials go into the pack all together or not at all
  ("Your pack is too full…"). The quest becomes active.
- `claim`: every step must hold. Delivered items leave the pack (for ED1 only the dagger made for the quest), the reward goes
  in, and the quest is done. **Unlike offline there is no owed reward**: a reward that does not fit is refused ("Make room,
  then claim it") and nothing changes, so nothing waits to be collected or can be lost.
- `more` (ED1): one top-up of two bars and two straps, when the iron is spent and no dagger came of it.

They are value commands: confirmed with `combat { k: 'saved' }` after the write commits, retried by key, journaled. The
character hears `combat { k: 'quest', ph: 'accepted' | 'done' | 'more' | 'step', id, msg?, i?, n?, need?, done?, ready?, quests }`
and a giver's counter view carries `quests`; the welcome's `character.quests` is the same state.

## Progress

Only what the server resolved for that character counts: an ore stroke on a tile of the King's Mine (`abMineAt`), a bar
smelted, an iron dagger forged where the nearest anvil is one of Abeerdoom's (the piece's id is kept, so a bought dagger or one
made elsewhere is never taken), and a practice creature put down by the character's own melee blow (sword, mace or spear
families; not a bow, a pet, a spell or a bleed).

## Practice drills

Hale's two yard rats (14 health, blows of 2-4) rise beside a character on BW1's rat step within 30 m of the yard south of the
barracks; the restless skeleton (30 health, blows of 4-8) at the cemetery gate for a character on CG1, within 26 m. They stand
on town ground, belong to that character (anyone may fight them, only the owner's blade earns the step), leave empty bodies,
are never saved, and come back after 6 s (rats) or 20 s (skeleton) when lost. When the character leaves the step, goes more
than two and a half times that far, or leaves the world, they go, unless still fighting that character. Each drill has a
spawner that never fills by itself (`tut:yard`, `tut:grave`, max 0) for its species.

## Saving

`game.characters.quests` (migration `20261205170000_character_quests.sql`, additive: every character starts with `{}`). Accept,
claim, more and the forge and mine steps are written in the same transaction as the items (the progress of
`saveInventory`), so a reward is paid once and practice iron never arrives without its quest. A practice kill's count is
written with the character's next progress save (the 30 s window, like combat gains). Rows are read back to the build's
quests and the known shape only (`cleanQuests`).

## Not online yet

The Quay's guild quests; the beacon quest (A Light for the Quay); the creator's quest suggestions, the journal panel and map
pins beyond what the claim adds on the page.
