# Random camps in the wilds

Asmax, 2026-12-23: "Random camps, random loot, etc", "extend what we started". This is the camps slice of the Living Wilderness work (#784, #790). Online only; the offline game keeps its fixed camps.

**On by default** (Asmax, 2026-12-23: "Yes do camps"). `WILD_CAMPS=off` turns them off. Code: `server/src/world/wildcamps.ts`, `src/wildcamps.js`; every number is in `CFG` and `KINDS` there.

## What a player finds

- Up to 4 camps per realm, each for 45 to 90 minutes, a new one 5 to 15 minutes after the last. About 80 a day with nobody interfering (six seeds, one simulated day each).
- Hostile: brigands, orcs, lizardmen in the marsh, ratmen, ogres (2 to 5). Friendly: two or three travellers round a fire, who tell of a hostile camp within 700 m by its direction alone.
- When the last member falls the camp is cleared: a line in the log, news for the town criers, and the camp stays as it fell for 20 minutes and until nobody looks: the fire out, a tent down, a crate broken. One that packs up leaves only cold ashes and rubbish. Nothing camps within 220 m for two hours.
- A camp nobody clears packs up when no character is within 56 m. Past 30 minutes overtime it goes as soon as it is not fighting.

## Rules it keeps

- **No creature is added.** Members are idle roaming creatures of the same land within 520 m, given the camp as their home (`Population.rehome`). Their spawners still count them, so population, loot and gold do not grow. Named camps, bosses, night creatures, pets, rare coats and the starter grounds are never drawn on. Survivors get their old homes back.
- **No extra loot.** Members drop what their kind drops. A camp's own find is left to the random loot slice.
- **Sites** are looked for once at boot in the housing mask and collision: mid and far band only, no road, town, starter ground, pocket, node or named site in the 11 x 11 footprint, the middle clear, up to 15 % trees or water round it, 230 m from towns, 90 m from named camps and altars, 24 m from other creatures' posts. Nothing may grow within 1.8 m of a tent, lean-to, hut or lookout. No character within 90 m and no house on it at founding. A house built there later breaks the camp up.
- **Nothing pops in view.** Creatures walk there and back, or settle unseen. Clients are told only of camps within 56 m, never a list.
- **Props block nobody**: the server's collision does not know them.

## Restart

Living system `wild_camps`, one row, written in the same transaction as the population: camps, members by actor id, resting ground, timers, its own random stream (`wildcamps:<realm>`, so no older spawner moves). A row that cannot be read is set aside like any other. With the switch off the members go home and the row stays empty: to retire the feature, boot once with it off.

## Cost

In process, 200 characters, 1,200 ticks each way, no sockets or database: 11.77 ms a tick off and 11.50 on with the players spread over the wilds; 1.81 off and 1.94 on with all 200 standing in the four camps. The camps' own step is about 0.3 ms once a second. The hosted 200-client gate (p99 40 ms) was already missed before this and was not run again.

## Art

The camp kit `cp_*` (#810). Until it is in the build the older props stand in.

## Still open

- The rare find (#813): roll `SF.RARES.DROPS.offer('camp', ...)` once in `make()`, save it with the camp, `take` it once when the camp is cleared. Not wired; random loot stays off.
- The 200-client load gate on staging.
- A playtest by people: how often camps are met, and whether 2 to 5 members feel right in the mid band.
