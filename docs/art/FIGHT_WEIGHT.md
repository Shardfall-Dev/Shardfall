# The weight of a fight (`src/fightfeel.js`, `FEEL`)

Why: fights read as two figures playing clips beside each other. Sparks, blood and sound were there (`src/spellfx.js`), but no body
answered a blow. This adds the answer, as drawing only.

## What moves

| Moment | What is drawn |
| --- | --- |
| A swing | The striker steps 4 to 6 px toward the target in about 40 ms, holds about 80 ms (the beat at contact), comes back by 340 ms. |
| A hit | The one struck is knocked along the blow: 1.5 to 9 px for a creature (less the bigger it is), 1.5 to 5 px for a person. It holds 50 ms, then settles with one small swing back. Creatures also give under it (2 to 10 % shorter and a little wider for 200 ms). The sprite is lit pale for 90 ms. |
| A miss | The striker goes half as far again and takes 550 ms to come back. The one missed sways about 4 px across the weapon's line. |
| A block | The one behind the shield is pushed 2 px. The striker is thrown back off the shield before recovering. |
| A bow | The archer is pushed 3 px back by the release. The arrow knocks its mark along its flight. |
| A spell | The target of a damaging spell is knocked and lit like a blow at 80 % weight. The great fire, lightning and earth spells (the `fire`, `blast`, `pillar`, `chain`, `storm`, `meteor` and `quake` looks in `src/spellfx.js`) shake the camera where they land. |
| A creature's strike | While its telegraph fills it draws back up to 3 px times its size and crouches 5 %, then goes 5 px times its size forward with the strike. |
| A death | The fresh body is knocked and lit by its last blow. A person's fall and any creature of size 1.3 or more shake the camera a little when the body reaches the ground. |
| The camera | Kicks along the blow and rings out in 380 ms: up to 7 px when you are struck (6 when it kills you), 2 to 3 px when your own heavy weapon lands or your blow kills, less with distance for big deaths and great spells within 11 m. |

## Rules it keeps

- Drawing only. No hook reads the game's random stream or changes anything on an actor but its own notes (`_fl`, `_flC`, `_flF`,
  `_flFell`); `tests/combat-smoke/weight.js` checks this, with the hooks called by hand and over a played fight.
- Nobody leaves their shadow: every offset is clamped to `FEEL.MAX` (9 px), people to 5 px. The shadow, the target ring and the
  overhead name stay where they are while the body moves.
- Weight comes from the weapon's mass (`kg` in `SF.WEAPON_ROWS`; by family online, where only the family is known) times the striker's
  size (`MON[type].size`), a third more for a killing blow. Never from the damage rolled, so it tells nobody anything new.
- Offline and online share the hooks: `VFX.hit`, `VFX.swing`, `VFX.shot` and `VFX.land` are called by both.
- Options > Reduced effects, and the system's reduce-motion setting, turn the camera kick and the flash off. The small body moves stay.
- `FEEL.off = true` switches all of it off (used to film today against new).

## Tuning

All numbers are in `src/fightfeel.js`: `MAX`, `FAM` (weight by family), `famW` (weight by mass), `T` (durations in seconds) and the
amplitudes in `blow`, `swing`, `miss`, `release`, `boom`, `fell` and `pose`. Tune there, never per actor.

## Not done

- Not seen on a real phone or on a live server (the online client uses the same hooks, so it should behave the same).
- Online bodies do not carry the last blow (the server's death event draws them).
- No hit-stop of the animation frames themselves: clips still run on the game clock.
- The person "Hit" clip is unchanged; its slide off the shadow was fixed before this (`H3_HIT`).
