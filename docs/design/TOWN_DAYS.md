# Town days: small talk, rain and evenings

What townspeople say and where they go when it rains. One core for both games, `shared/folktalk.js` (`SF_FOLKTALK`): the offline
game uses it in `src/townlife.js`, the server in `server/src/world/townsfolk.ts`.

## Talk

- A line is chosen from the act (meal, evening, stroll, work), the hour, the sky (`SF_WEATHER`) and the town's news. News is a
  fright or a crime a townsperson witnessed; it is talked about for `NEWS_S` (10 minutes).
- A remark gets an answer from a neighbour about 3 s later. A line is not repeated while it is among the last eight its town said
  (`fresh`). A bubble stays 3 to 6 s by its length (`sayFor`).
- A character passing within 5 m is greeted. A hidden character is never greeted.
- Bubbles are drawn after all names and bars (`src/game.js` `npOverlay`).
- Names in the lines are the game's own.

## Rain

- Rain and storms send in those who are out for pleasure: the blocks in `RAIN_OUT` (`wander`, `stroll`, `eat`, `social`) when
  their spot is in the open. Work blocks are untouched, so nobody at a counter, a trainer or a quest giver leaves a post.
- They leave spread over `SCATTER_S` (15 s) and come out after `DRY_S` (2 minutes) without rain.
- They go to the evening place under a roof, or home when the town has none near. Spots avoid furniture and stalls, and crowds are
  spread by the same spot rules as the evening.
- Offline, with weather turned off in Options there is no rain to run from. Online the realm's sky decides for everyone.
- `townsfolk.json` `people[].out` lists the blocks spent in the open and `people[].rain` where that person goes. Distance to a
  building's centre cannot tell this: Abeerdoom's evening crowd stands outside the inn doors.

## Evenings

Evening blocks run to about 20:30 to 21:15, by person. The working hours did not change. After changing a schedule, re-run
`tools/export-world.py`.

## Cost

200 characters, constant rain, two 90 s runs each: the average server tick was 15.6 to 15.8 ms before and 15.5 to 15.7 ms after.

## Tests

`tests/server/unit/folktalk.test.ts`, `tests/server/unit/townsfolk.test.ts`, `tests/world-smoke/town_days.py` (run with
`?tiers=off`: the simulation tiers freeze people far from the player; `lifeResume` puts them indoors when the player comes back
in the rain).
