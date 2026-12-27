# How long taming takes

Owner, 2026-12-27, at 50.3 Animal Taming in the live game: "100x taking to 53 would discourage people."

## What was measured

`tools/progress/taming_pace.ts` puts one tamer into the real server world: the real creatures, spawners, day and night, taming command, control slots and gain squares. The tamer runs the shortest way to the nearest animal that still teaches, tries again after a failure and lets its pets go when no slot is free. It leaves out things in the tamer's favour: it always knows where the nearest animal is, wins every fight (20 s each) and never rests. **Real play is slower than these numbers.** The keen hour is off.

Minutes of play per skill point, with the tries in brackets. Each number is the mean of one or two runs of up to three hours from Abeerdoom.

| Skill | Before (v0.356) | After |
|---|---|---|
| 30–40 | 8 (28) | 2.6 (10) |
| 40–50 | 18 (34) | 3.1 (11) |
| 50–60 | 19 (33) | 4.8 (13) |
| 60–70 | 12 (48) | 3.6 (16) |
| 70–80 | 22 (73) | 9 (30) |
| 80–90 | 63 (107) | 22 (38) |
| 90–100 | over 1,000: 0.1 points in 3 hours | 37 (54) |

So 30 to 80 took about 13 hours without a pause and takes about 4. 80 to 90 took about 10 hours and takes about 4. 90 to 100 takes about 6, and before could hardly be done without a bard's songs.

For comparison, any skill needs about 32–40 uses a point at 50–60 at the reference chance. A sword swings every two to three seconds (about 1.5 minutes a point of steady blows); a bard's song has taming's ten-second wait but no walk to the next animal (about 6 minutes). Those two are worked out from the formula, not played.

## What was wrong

1. **The gain chance was the ordinary one, but the tries are few:** one in ten seconds at best, plus the walk to the next animal.
2. **Quiet animals were far apart** near the towns; the whole world had five timber wolves, three black bears and ten great harts.
3. **From 84 up only beasts that attack on sight still teach** (dire wolves; mud snappers defend their ground), and a beast that was after you was always "too angry". Hounds, boars and cougars were useless to a tamer for the same reason.

## What changed

- **Faster gains** (`SK.GAIN.ease`, `SK.gainEase` in `src/skills.js`): ×3 up to 60.0 real skill, falling evenly to ×1.5 at 100.0. A gain is still 0.1. The keen hour's ×3 comes on top, capped at certain. No other skill changes.
- **Herds** (`HERDS`, `wildsHerds` in `src/wilds.js`): 50 posts of horses, timber wolves, black bears, grey wolves and great harts, 60 to 260 m from each of Abeerdoom's gates and from Mynoc, Vespar, Moonglen and Southwatch, where a townsman can walk to them. Only kinds that never start a fight. Own seeded stream, last, so no older spawner moves. They take no ground from player houses or from wandering camps. Brackenwold's own animals are left as they are (no free wild ground on foot from its shrine), and so is the Quay slice.
- **Beasts that come at you** (`SF.TAME.anger`, `SF.TAME.spurned`; `tameAngry` in `src/game.js` and `server/src/world/world.ts`): they hold still for the attempt. Too angry are only those you or your pet struck in the last 10 s, and those a failed attempt turned on you, for 20 s. A blow by anyone during the attempt ends it, so a tamer cannot hold a beast for others to kill.

## What stays an achievement

Taming minimums, success chances, control slots and the numbers of dire wolves, grizzlies and dread spiders are unchanged. A dire wolf still needs 83.1.

## Tuning

Speed: `SK.GAIN.ease.animaltaming`. Supply: `HERDS.gate` and `HERDS.town`, then `./build.sh` and `tools/export-world.py`. Run the measuring tool after either: `node --import tsx tools/progress/taming_pace.ts --bands 50-60 --hours 3`.

Tests: `tests/server/unit/taming-pace.test.ts`, `tests/world-smoke/wilds.py`.
