# Pauses when entering the world (2026-12-24)

The question: on a phone the page stood still for seconds in the first half minute. Measured in Chromium at 844 x 390 (3x), touch,
with the processor slowed 4 times. **Not measured on a real phone, nor in Safari.** The online numbers are
old and new builds in turns on one shared cloud machine; they depend on who stands nearby. The offline ones are single runs.

## What was found

| Where | Cause | Longest pause before |
|---|---|---|
| Online, character list | the world was built in 20 steps, some of them two seconds long | 2.1 s |
| Online, after Play | the feast's snow worked out for the whole map in the first drawn frame; the whole ground drawn at once, and all of it again for every late picture atlas, needed or not | 1.2 s, and about 20 more over 0.2 s in 16 s |
| Online, after Play | everybody in sight dressed the first time they are drawn: each piece of clothing recoloured, several people in one frame | about 0.9 s |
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
- **People** first seen in a new clip are dressed bit by bit: after 30 ms of one drawn frame (`N3F.FRAME_MS`) not even the next piece of clothing is
  recoloured (`FIG.stop`, `FIG_LATER` in `src/figcuts.js`); what is done is kept. Until then they show the plain outfit or their last picture, as before.

## Result

| | Before | After |
|---|---|---|
| Online, character list: longest pause (all runs) | 1.8 to 2.7 s | 0.18 to 0.31 s |
| Online, 16 s after Play in an inn at Mynoc: longest pause | 1.2 to 1.6 s | 0.55 to 0.66 s |
| The same: pauses over 0.3 s (v0.332 against this change, 2 runs each in turns) | 10 and 10 | 5 and 2 |
| The same, after the cover has gone: longest | 0.4 and 0.6 s | 0.34 and 0.27 s |
| The same: loading cover gone after | 8.8 and 8.9 s | 8.5 and 8.8 s |
| Offline single file, Start: longest pause | 12.2 s | 1.0 s |
| Offline single file, next 25 s: pauses over 1 s | 7 | 0 |

How many pauses pass 0.2 s says more about the machine than about the game: the very same build had 4 and 6 in the morning and 11 and 16 after
the test machine had been restarted on slower hardware, where an ordinary frame in a busy inn already takes about 0.2 s. On the faster one none
came after the cover, which lifted a second sooner. So compare builds only in turns, and look at the longest pause.

The whole v0.333 update (with #916, #917 and #918) against v0.332, two runs each in turns, on a slower machine still: character list 0.34 and 0.38 s
against 2.5 and 3.0 s; after Play in the inn 0.76 and 0.97 s against 1.3 and 1.4 s, all behind the cover: none over 0.2 s after it.

A game stepped from outside the frame loop (the tests) searches the bards' roads by count, not by the clock, so the same dice give the same day on any machine.

## Left

- Online, behind the loading cover: one pause of about 0.6 s and a few of 0.2 to 0.35 s (first pictures unpacked, first frame of everything).
- Offline still has about fifteen pauses of 0.2 to 0.5 s, and one of up to 1 s, in the first six seconds: the townsfolk and wildlife are placed and drawn for the first time.
- Start or Continue pressed at once, offline, still waits for the rest of the world in one go.

## How to measure

`/mnt/project-files/perf/` in the project's files: `enter_online.py <label> [profile.json] [secs]` (`AT=x,y` places the character, `ROOT` picks the build; needs the server stack of `server/dev/docker-compose.yml`, migrated, and a
pack in `web/`), `enter_offline.js <url> <label>` (through the character maker), `worldsteps.js` (time of each world step and a hash of everything the world made).
