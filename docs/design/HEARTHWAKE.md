# Hearthwake: the winter launch event

Owner request 2026-12-11 (Asmax, "Do that all" to the launch list, which began: *a winter event: snow in the towns, a festive
quest line and a holiday trinket, live for launch week*). Public launch is advertised around Christmas 2026.

## The lore

Hearthwake is Anniabreen's midwinter feast. On the longest night every hearth burns till dawn, so the restless dead find no
cold house to creep into, and a carved star hangs in the window for the travellers who did not come home. The greeting is
"warm hearth till dawn". Our own names only; nothing from any other game.

## When it runs

- Every year from **18 December to 6 January** (both days included, UTC dates): `SF_HEARTHWAKE.WINDOW` in
  `shared/hearthwake.js`, the one pure file the game and the server share.
- A Game Master can force it **on** or **off** (or back to **auto**, the calendar):
  - offline in the GM menu, Player tab, *Hearthwake (winter event)*: kept in this browser only (`localStorage`
    `shardfall.hearthwake`), never in the save. `?dev&hearthwake=on|off` forces it for testing;
  - online for the whole realm: Game Master in the online menu (moderator role), `POST /api/gm/hearthwake { mode }`,
    audited as `gm.hearthwake`; everyone online hears it at once (`combat { k: 'hearthwake', on, mode }`). The server starts
    in the mode of the `HEARTHWAKE` setting (`auto` by default); a restart goes back to it. The welcome carries
    `hearthwake { on, mode }`; the client works out the calendar itself from the mode, so midnight needs no message.

## What the player sees

- **Snow on the ground** in and around every town: open ground (grass, dirt, sand, and roads a little thinner, as trodden)
  on guarded ground and up to 14 tiles round it, in soft drifts that thin out at the edge. Not in dungeons or upstairs.
- **Falling snow** outdoors (not in dungeons, upstairs or under a roof): a fixed handful of pixels in the world buffer,
  about one per 9,000 screen pixels, at most 220. Dimmer at night.
- Both follow **Menu → Options → Winter snow** (on by default), so a slow phone can turn them off. The lights stay.
- **Decorations**: a lit Hearthwake fir and four lanterns by every town shrine (the outlaws' Ashfen camp keeps no feast),
  two lanterns at the King's Rest door and another fir with lanterns on Crown Green in Abeerdoom. They are drawn in code (no
  art files, no Ludo credits), stand on free open tiles found at run time, block nobody, light the night, and exist only
  while the feast runs: nothing in the world's generation, the server's exported world or the save changes.

## The errands (Maud Ashgrove, innkeeper of the King's Rest, Abeerdoom)

Three quests in order (`GQD` `HW1`–`HW3` in `src/game.js`, season `hearthwake`), on her **Work** tab. A seasonal quest not yet
taken is offered, listed in the journal and marked with "!" only while the feast runs; one already taken can still be finished
and claimed after it ends. Each is once per character.

| Quest | Steps | Reward |
|---|---|---|
| **Logs for the Long Night** | bring her 4 pine logs (a hatchet if you have none) | 15 gold |
| **The Hearthwake Greeting** | speak to Brother Cael, Hal Brightwater and Aldous Penwright | 10 gold, 2 roast meat |
| **Rest for the Restless** | put down 2 of the restless dead (skeleton, zombie, ghoul, skeletal knight) with your own weapon | 25 gold, the **Hearthwake star** |

The **Hearthwake star** (`SF.ITEMS.hearthstar`, category keepsake) is a carved and gilded star, a keepsake with its own drawn
icon and a line of lore in its tooltip. It has no price, so no counter buys it and it is never a gold source; it can be traded.

## Online

The quests are exported with the others (`resources.json quests`, now with `season`), the server's step rules are in
`server/src/world/quests.ts` (`HW2.0`–`HW2.2` count `talk`, `HW3.0` counts `kill`), and `accept` refuses a seasonal quest
while the realm's feast is not running. The logs leave the pack and the purse and items go in through the usual quest claim:
journaled as category `quest` like every other quest. A kill by your own weapon now counts as a quest event for any creature
(practice drills keep their own rule), as offline.

## Left for later

- Repeating the errands each winter (they are once per character now; a yearly key would let them come back).
- Using the star (hang it in a house window once houses have decoration).
- Festive music and sounds; more towns' own errands.
