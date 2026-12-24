# Mounts (UOR-5c)

Riding a horse, the Renaissance-era way, under Shardfall's own names. Built under the owner's standing "work non-stop, don't ask"
(2026-12-11); the plan row is UOR-5c in `docs/design/UOR_AUDIT_AND_PLAN.md`, and the owner's answer there (§6.4) stands: yes to
mounts, the riding renders on the owner's PC (no Ludo), the horse first. That stage was the rules, offline and online, with
stand-in art; the riding renders (UOR-5d) are in the game since (the `Ride` and `RideRun` sheets, below).

## What players get

- Every stablemaster sells a **riding horse** (550 gold from the backpack), tame and following. A horse you tame yourself (Animal
  Taming 29.1, the official minimum) is ridden the same way. Pack horses and pack mules carry; they are not ridden.
- Walk within 2 m of your horse, tap it and press **Ride**, or press **R** (a key binding like any other, in Options). **R** or the
  **Dismount** button gets you down.
- Mounted, **your walk is a foot run** and **a gallop** (Shift or Sprint) is 1.45 × a foot run, for half the stamina.
- A single blow of **a quarter of your maximum health or more** throws you from the saddle 35 % of the time (Shardfall's reading of
  the plan's "dismount on heavy hits"); you always come down when you die. The horse then waits beside you, told to stay.
- The ridden horse is out of the world: nobody can strike it, and it goes where you go (stairs, recall, gates). It still counts as one
  of your followers. You cannot ride onto a ship ("Dismount before you board a ship."). Casting from the saddle is allowed, as in the era.
- The **lance's mounted charge** is live: +25 % damage while its wielder rides (it was a placeholder until now).

## Rules (one place)

`src/skills.js`: `SK.MOUNTS`, `SK.RIDE` (`reach`, `walk` = `SF.SPRINT / SF.WALK`, `sprint`, `drain`, `heavy`, `throw`),
`SK.rideable`, `SK.rideRefusal`, `SK.rideThrown`, `SK.beastForSale`, `SK.RIDE_LINES`; `SK.TAME_MIN.horse` (so the server knows it).
The pace goes through the one world constant: `shared/movement.js ctxFor` reads `ch.mount` and scales `SF.WALK` / `SF.SPRINT`, then
`step` multiplies by `MOVE_SCALE` as for everyone (owner rule: pace only through `SF.MOVE_SCALE`). The game's `playerMove` uses the
same numbers.

## Offline

`src/mounts.js`. The horse you ride is saved on the character as `char.mount` (`{ id, type, name, hp, loyal, fedAgo, slots, vari }`),
an optional field: older saves load without it, older builds ignore it (no save-version bump, as for `stabled` and a pet's `pack`).
The horse keeps its actor id while ridden (released, then claimed again when it steps back, as the stables do). Events `PetRidden`
and `PetDismounted`.

## Online

`server/src/world/world.ts` `rideOp`, `rideDown`, `rideSet`: `pet { op: 'ride', nid }` and `pet { op: 'dismount' }`. The ridden horse's
row stays in the character's pets column with `rd: 1` (no migration; `pets.ts cleanRows` keeps at most one, of a rideable kind) and
`a.ch.mount` holds its kind (never saved: it is rebuilt from the row). Everyone in view hears `combat { k: 'ride', t, rd }`; the rider's
own copy also has `msg`, `why` and `own`. `playerPayload` and `selfPayload` carry `rd`. A ghost logging in is never in the saddle (the
horse waits beside it). Ships refuse a rider at the plank. Tests: `tests/server/unit/mounts.test.ts`, the mounts part of
`tests/pet-smoke/run.py`.

## Art

The riding renders are in (UOR-5d, #619 and 2026-12-19): a real-size Blender horse (`assets/bestiary/v1.3.0/horse.png` and the `horse_over` sheet for the far
leg), and the rider drawn from the hero3d `Ride` and `RideRun` sheets in a proper riding seat (`rideSeat` in `src/mounts.js`). Every outfit, helmet, neck, belt,
hair and piece layer has the two clips; since 2026-12-19 so do every weapon and shield (both bodies), so a rider keeps the sword in hand and the shield on the arm.
Render: `build_hero3d.py --clips Ride,RideRun --weapons ... --shields ...` (weapon and shield jobs now include the two clips). `RIDE_ART` only matters for a horse type with no rider sheets.

## Later

- UOR-5d riding renders (horse first, then one riding beast with an original name).
- Era details left out on purpose: no mounted-only spells or skills, no stamina cost for the horse itself, no hunger while ridden
  (loyalty pauses in the saddle).
