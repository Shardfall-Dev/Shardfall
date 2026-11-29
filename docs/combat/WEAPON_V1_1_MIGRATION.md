# Weapon System V1.1 — migration notes (save v9 → v10, v0.61)

## Player saves (offline, localStorage)

- `SAVE_VERSION` goes from 9 to 10. `migrateV10` in `src/game.js` runs once on load.
- Before it changes anything it keeps a copy of the untouched v9 save under `<save key>.prev9` (the same `.prevN` pattern as earlier migrations). The recovery screen (restore, export, delete) is unchanged.
- **No item is renamed, deleted or replaced.** Item ids, materials, quality, maker marks, condition and maximum condition stay as they were. The new numbers (damage, speed, STR, procs) come from the registry, so an old Iron sword is simply a V1.1 Longsword.
- **Handedness:** the pickaxe is now two-handed. If a shield was worn beside an equipped pickaxe, the shield moves into the backpack. The same is done for the follower ally. The hatchet became one-handed, which needs no change. `SF.migrateWeaponsV11` is idempotent (tested).
- **Strength:** many STR requirements rose to the spec values. The migration never unequips a weapon for that. A character below the new requirement keeps fighting with what they hold; they only need the STR to equip it again.
- **Proc cooldowns** are now saved as seconds left (`char.procCd`). Loading validates them (known proc ids only, 0–120 s) and drops anything else, so logging out never resets or extends a cooldown and a hand-edited save can't plant one.
- **Braced Guard** is retired. A hotbar slot holding it still loads; pressing it says it is retired.
- Tested in `tests/procs.test.js` (migration helper, cooldown save/load) and in the browser save/reload suites (`tests/stability-smoke`, `tests/combat-smoke/reload.py`).

## Shardfall rules changes a returning player will notice

- Swing speed now depends on DEX as well as stamina (spec formula). The swing readiness rules (ready while moving, kept on retarget, held while a spell is held, weapon swaps restart the timer) did not change.
- Every weapon has one automatic proc. There is still nothing to press.
- Damage type matters against armour type (slash is weak on plate, crush is strong on it).
- Reach is in tiles: polearms and spears hit from 2 tiles, the pike from 3.
- Swinging costs stamina by the weapon's STR requirement (0–3 per swing). Low-stamina weapons (hatchet, club, dagger, double bladed staff) cost one less.

## Server stack (open PRs #57–#72)

The server reads `SF.WEAPONS` through `shared/game-rules-adapter.js`, which now also loads `src/procs.js`. The legacy fields it uses are kept as compatibility values:

- `w.dice` = `[1, hi − lo + 1, lo − 1]` (the same range as `w.dmg`),
- `w.speed` = a UOSA-style speed number that gives the V1.1 interval at full stamina,
- `SF.swingDelay(stam, speedNumber)` still works with a number (the old formula); pass the weapon object for the V1.1 formula.

So the server stack keeps building against this branch, but its combat will use V1.1 numbers only once it calls `SF.swingDelay(stam, w, dex, maxStam)` and `SF.PROC.roll` with a seeded server RNG. That is follow-up work for the server-combat PR; procs are pure functions with an injected RNG for exactly that reason.

## Rollback

The `.prev9` copy stays in browser storage, like the earlier `.prevN` snapshots, so a v9 save can be recovered by hand (or by a later tool). The recovery screen itself still offers the last good save (`.lastgood`), export and delete, as before; it does not list `.prevN` copies. Loading a v9 save in v0.61 runs the migration again.
