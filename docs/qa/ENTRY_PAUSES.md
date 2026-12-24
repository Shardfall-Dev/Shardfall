# Pauses when entering the world (2026-12-24)

The question: on a phone the page stood still for seconds in the first half minute. Measured in Chromium at 844 x 390 (3x), touch,
with the processor slowed 4 times. **Not measured on a real phone, nor in Safari.** Numbers are single runs on a shared cloud machine
and swing by 10 to 20 %.

## What was found

| Where | Cause | Longest pause before |
|---|---|---|
| Online, character list | the world was built in 20 steps, some of them two seconds long | 2.1 s |
| Online, after Play | the feast's snow worked out for the whole map in the first drawn frame; the whole ground drawn at once, and all of it again for every late picture atlas, needed or not | 1.0 s, and 17 more over 0.2 s in 15 s |
| Offline, Start | the whole world built in one go | 12 s |
| Offline, first half minute | the bards' road search: 20,000 tiles a step, whatever it cost | 3.1 s |

## What changed

- **World building** (`genWorldSteps`): about 575 small steps. `worldAhead` works 24 ms, then rests. Same order, same dice: tiles, walls,
  props, doors, lights, spawn points and town data hash the same as before (only chest contents, which are rolled at random, and a timing field differ).
- **Offline too**: the world is built while a new character is being made, and at the title when a saved character waits there, as online does it
  at the character list. Pressing Start or Continue within the first seconds still builds the rest at once.
- **The snow mask** is built with the world while the feast is on; a house that appears later only does the tiles round itself.
- **The ground layer** is redrawn for a late atlas only when a painted tile wanted it (`GCACHE.miss`). Behind the loading cover a new layer is
  drawn in five strips, one a frame (`GCACHE.todo`); without the cover it is drawn whole, as before, so no half-drawn ground is ever seen.
- **Entering online**: the tiles and the realm check (`SF_COLLISION.hashSteps`) are ready before Play.
- **Route searches** stop after 12 ms of one drawn frame (`NAV_FRAME_MS`), **the bards' roads** after 3 ms a step (`RL_SLICE`).
- **People** first seen in a new clip are dressed a few frames at a time (`N3F.FRAME_MS`).

## Result

| | Before | After |
|---|---|---|
| Online, character list: longest pause | 2.1 s | 0.18 s |
| Online, 15 s after Play: pauses over 0.2 s | 18, longest 1.0 s | 2, longest 0.3 s, both behind the cover |
| Online: loading cover gone after | 6.9 s | 4.7 s |
| Offline single file, Start: longest pause | 12.2 s | 1.0 s |
| Offline single file, next 25 s: pauses over 1 s | 7 | 0 |

## Left

- Offline still has about fifteen pauses of 0.2 to 0.5 s, and one of up to 1 s, in the first six seconds: the townsfolk and wildlife are placed and drawn for the first time.
- Start or Continue pressed at once, offline, still waits for the rest of the world in one go.

## How to measure

`/mnt/project-files/perf/` in the project's files: `enter_online.py <label> [profile.json]` (needs the server stack of `server/dev/docker-compose.yml`, migrated, and a
pack in `web/`), `enter_offline.js <url> <label>` (through the character maker), `worldsteps.js` (time of each world step and a hash of everything the world made).
