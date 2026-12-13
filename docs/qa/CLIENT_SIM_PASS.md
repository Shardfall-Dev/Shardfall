# Client simulation pass (weak devices), 2026-12-12

Why: after the drawing pass (`docs/qa/CLIENT_PERF_PASS.md`, PR #454) the offline world simulation was the next cost on weak hardware. Each 50 ms step took about 2.1 ms in Abeerdoom at full speed and 15 ms with the CPU slowed 6x, so at 6x it used about a third of every second by itself. Almost none of that was the simulation proper: of ~3,450 actors only ~110 are near enough to run (tiers A and B). The rest are tier C, which costs nothing to simulate, but the update loop still asked every one of them, every step, whether it was still tier C (`simAdopt`, `archetypeOf`, `tierBusy`, the distance, the counts), copied its position for interpolation and re-filed it in the spatial index.

## What changed

1. **Dozing** (`TIER_DOZE`, `tierBegin`, `tierDozes` in `src/tiers.js`; the update loop in `src/game.js`). A calm tier C actor more than `slack` (8 m) beyond radius B dozes: the update loop skips it with one field compare. Every second step (staggered by id) it is asked `tierBusy`, the same question `tierStep` asks, so a fight, a call for help, a wound or poison takes it out of tier C at most one step (50 ms) later than before. The whole world gets a full check (a new epoch) when the player has moved 8 m from where the last full check was made (walking, running, a teleport, stairs, a moongate), when the tier radii change (screen size) and when the spatial index is rebuilt (every 200 steps). A dozing actor does not move, so `simStep` no longer copies its position for interpolation and `ecoGridSync` no longer re-files it. When an actor leaves tier C its interpolation start is reset to where it stands. `?doze=off` checks every actor every step as before; `?tiers=off` (the phase 3 and 4 perf checks) never dozes.
2. **The hireling** (`allyOf`, `src/game.js`) is remembered instead of found by a scan of every actor (Wren sits near the end of the list, and several systems ask each step). It is looked up again only when it is gone or a new actor has been made.
3. **An adventurer's body** (`advBodyOf`, `src/adventurers.js`) is remembered the same way; looked up again only when a body is made or the known one is gone or abandoned. It was a scan of every actor for every adventurer on every step.
4. **One at a time through a doorway** (`doorTaken`, `src/living.js`): the walker looks for another townsperson in the doorway through the spatial index instead of every actor.
5. **Magic upkeep** (`magicTick`, `src/magic.js`) no longer copies the whole actor list every step to clear bindings.
6. **Overhead names** (`npOverlay`, `src/game.js`) skip an actor that was not drawn this frame before building its visibility facts (one object per actor per frame before; the rule is unchanged, `NPL.visible` needs `drawn`).

No gameplay, art, save format or server change. With the player standing still the seeded world runs exactly as before except that a far actor may leave tier C one step later.

## Online

Online the client does not run the world: `update()` hands off to `onlineStep` (`src/online.js`), which predicts the player's own walk and interpolates the actors the server sends inside the interest radius. There is no per-actor simulation there to cut; the drawing pass applies to both.

## Before and after

Same machine and method as the drawing pass: headless Chrome, CPU slowed through DevTools, 1280 x 800. Milliseconds per 50 ms simulation step, the median of three runs of 300 steps (1x) or 120 steps (3x, 6x). "Walking" moves the player 0.22 m a step (about a run), so the full checks every 8 m are included. Before is PR #454's build, after is this branch on top of it.

| Place | CPU | before | after |
|---|---|---|---|
| Abeerdoom, standing | 1x | 2.12 ms | 1.26 ms |
| Abeerdoom, standing | 3x | 6.34 ms | 3.59 ms |
| Abeerdoom, standing | 6x | 15.12 ms | 9.27 ms |
| woods (962, 587), standing | 1x | 2.09 ms | 1.40 ms |
| woods, standing | 3x | 6.83 ms | 4.17 ms |
| woods, standing | 6x | 14.78 ms | 9.68 ms |
| Abeerdoom, walking | 1x | 1.74 ms | 1.21 ms |
| Abeerdoom, walking | 3x | 7.08 ms | 3.67 ms |
| Abeerdoom, walking | 6x | 14.41 ms | 8.01 ms |
| woods, walking | 1x | 2.46 ms | 1.57 ms |
| woods, walking | 3x | 8.37 ms | 3.53 ms |
| woods, walking | 6x | 14.19 ms | 7.14 ms |

Frame rate of the running game (one 5 s run each, so roughly ±15 % at 3x and 6x):

| Place | CPU | fps before | fps after |
|---|---|---|---|
| Abeerdoom | 1x | 60.0 | 60.0 |
| Abeerdoom | 3x | 29.1 | 34.6 |
| Abeerdoom | 6x | 10.3 | 12.3 |
| woods | 1x | 56.6 | 59.2 |
| woods | 3x | 24.7 | 32.4 |
| woods | 6x | 8.3 | 9.5 |

At 6x the frame is still mostly drawing: this machine fills the canvas in software on the game's thread, which a Deck or phone GPU does not. The simulation now takes about 185 ms of every second at 6x instead of about 300.

## What is left

Per step at 1x in Abeerdoom: the controllers of the ~45 actors that run (~0.3 ms), the remaining per-actor loop and the B-tier off-turns (~0.35 ms), `ecoTick` with its own systems (~0.1 ms), the two spatial-index syncs (~0.07 ms) and the path search budget (`navTick`, up to its budget when walkers plan). Next candidates if needed: a list of the awake actors so the loop does not visit dozers at all, and the drawing loops in `render()` that still visit every actor each frame (three passes plus the minimap).

## Reproducing

- `tests/world-smoke/phase6.py` (in CI) checks the dozing: most distant actors doze and all of them are beyond radius B, a dozing creature that starts a fight or is poisoned wakes within two steps, and the player arriving beside one wakes it on the next step.
- The numbers above came from a Playwright script that creates a character in Abeerdoom, places it with `__SF.P`, sets `Emulation.setCPUThrottlingRate` and times `__SF.simStep(0.05)` in a loop; the breakdown came from a scratch build with `performance.now()` timers around each system in `update()`.
