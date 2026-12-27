# 8x8 gain squares and the keen hour

Owner decision 2026-12-18 (full quotes in `docs/STANDING_DECISIONS.md`): macroing is allowed, as in the old game; skill gain follows the old game's "8x8" rule, with the daily hour of faster gains on top ("Yes, power hour too"). In spirit only: our own names and numbers, no copied text.

## What the old game did (research summary)

- **Limited gains per square (the anti-macro rule, early 2000).** The land was cut into small squares (8×8 tiles in the live game; the RunUO emulator's `AntiMacroCode` uses 5×5, an allowance of 3 and a 5-minute expiry). In one square a character could gain a given skill only a few times before it stopped teaching there for a while. The check came after the gain roll had passed, so it held back gains, not uses. Combat skills were limited only inside houses; crafting skills were exempt; very low skills always gained.
- **The daily hour of faster gains (same publish).** A character's first hour of play each day had a much higher chance of gaining. Players combined it with the squares: gain, move 8 tiles, gain again. A boat was the easiest way to keep moving, which is why "8x8" is remembered as "skill gain on a boat". It was later replaced by a different guaranteed-gain system; we keep the earlier, simpler pair.

Sources read: the publish notes of the time, the Stratics 8x8 training guide and forum thread, a developer comment on the hour, the later guaranteed-gain publish, and RunUO `SkillCheck.cs`.

## Our rule

| | Value | Where |
|---|---|---|
| Square size | 8 m (one world tile is 1 m) | `SF.SK.MACRO.size` |
| Gains allowed per skill per square | 3 | `SF.SK.MACRO.allowance` |
| Window | 300 s (from each gain) | `SF.SK.MACRO.window` |
| Never limited below | 10.0 (100 tenths) | `SF.SK.MACRO.from` |
| Never limited | weapon skills, Tactics, Parrying, the crafts | `SF.SK.MACRO.free` |
| Animal Taming | learns more readily than the rest (`docs/design/TAMING_PACE.md`), before the keen hour's ×3 | `SF.SK.GAIN.ease` |
| Keen hour | first 3,600 s of play per day | `SF.SK.POWER.seconds` |
| Keen hour effect | gain chance ×3 (capped at certain); the gain's size is unchanged | `SF.SK.POWER.mult`, `SF.SK.powerGc` |

- The check sits in `SK.learn` after the gain roll (`src/skills.js`), so both game and server use the same code (`shared/game-rules-adapter.js` loads `src/skills.js`).
- A square is `sect|floor(x/8)|floor(y/8)`: dungeon levels and upper floors are their own squares.
- Only a character the host can place counts: offline the player (`skCtx` passes `at`), online the server's players (`SK.locate`, set by `World`). Creatures, adventurers and townsfolk are never held.
- A ship's deck moves its people's world positions as she sails (`world.ts`, the deck carry), so sailing on is moving on, as in the old game.
- The first refusal for a skill in a square in a while is told to the player ("You feel you have learned all you can of Hiding here for now. Move on a little way."); offline through `SK.onSquare`, online `combat { k: 'square', skill }`. Later refusals are quiet.
- The keen hour begins with the first play of a day and ends after an hour of play; both are told (`SK.POWER_LINES`). Online `combat { k: 'keen', on }`.

## Saves and memory

Nothing is saved: the save format is unchanged and old saves load as they are.

- Gain squares live in a `WeakMap` keyed by the character object. Logging out and back in forgets them, about the same as waiting a few minutes.
- Offline, the keen-hour clock is in `localStorage` `shardfall.keenhour` (`{ name, day, used }`, local day), beside the save, never in it.
- Online it is `World.keen` (per character, realm UTC day), in memory. A server restart gives that day's hour back, which is a small kindness. Only characters in view spend it (`World.keenStep`, once a second).

## Why it stays gentle

- A walking player gains as before. Gathering, crafting and fighting are untouched, and a crafter at a forge never moves.
- Yields are not limited. Resource limits are the ground banks' job (`docs/design/GROUND_BANKS.md`).
- Three gains in five minutes over 10.0 is more than ordinary play makes in one spot. The main effect is on a script left running in one place.

## Tests

- `tests/server/unit/gain-squares.test.ts`: the shared rule (square, window, moving on, free skills, the hint once) and the keen-hour clock; the server's `SK.locate` with a ship's deck carrying a player into new squares; `World.keenStep` (start, end, in view only, next day).
- `tests/world-smoke/gain_squares.py`: the offline game (squares, hint, weapon skills free, the keen hour's clock in localStorage and not in the save, a new day).
- `tests/server/unit/journeys-smith.test.ts` runs outside the keen hour, because its timed rock face assumes ordinary gain speed.
