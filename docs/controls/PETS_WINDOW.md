# The Pets window and the Guard and Stop orders (controls stage C14)

Owner request (Asmax, 2026-12-18): "with controller mode we need pet window if u tamer. with attack guard peace etc. and of course that should be bindable with our ala elvui system", and "not only controller keyboard mouse too".

## What the player gets

- **A Pets window.** You can open it in three ways:
  - the **Pets** button under the minimap, which shows only while you have pets here;
  - **Shift+P** (action `ui:pets`, rebindable);
  - **Pets** in the game menu.
- **What it lists.** Every pet of yours here, with:
  - its health bar and points;
  - its loyalty;
  - its current order (following, staying, attacking, guarding you, stopped).

  Clicking a pet's name selects it.
- **Control slots.** The first line says how many of your five are filled, and each pet's line how many it takes. Followers that fill a slot without standing beside you are listed under it: the horse you ride, a bonded pet's spirit. Online the server sends the count when it changes (`pet` news `ph: 'slots'`, `World.petSlotsStep`).
- **The top row** gives an order to all your pets at once: **Kill**, **Guard**, **Follow**, **Stay**, **Stop**. Each button shows its key, if it has one. The button lights up when every pet has that order.
- **Each pet's row** has the same five buttons for that pet alone, plus **Release**. Release asks once more: the button turns to **Sure?** for 4 s, and a second press lets the pet go for good.
- **Moving the window.**
  - It moves by its title bar and keeps its place in `SETTINGS.winPos.petwin`, like every other window.
  - It uses `winFree` from PR #682 when that is in the build, and the same rule with its own drag code until then.
  - Escape, or B on a controller, closes it when it is the window on top. `WIN.close.petwin` is the hook in `src/ui-shell.js`.

## Bindable actions

| Action id | Window button | Order |
|---|---|---|
| `act:pet_attack` | Kill | attack: your selection |
| `act:pet_guard` | Guard | guard (new) |
| `act:pet_follow` | Follow | follow |
| `act:pet_stay` | Stay | stay |
| `act:pet_stop` | Stop | halt (new; peace) |
| `act:pet_dismiss` | Release | release the selected pet, or the first one |
| `ui:pets` | (the window) | opens or closes it |

`act:pet_attack` and `act:pet_dismiss` keep their C6 ids, so keys, bar slots and pad positions that players already saved keep working. They are the brief's `pet_kill` and `pet_release`.

All of them:
- are in Options > Controls, category **Pets**;
- are in the action bar picker;
- are on the controller position picker.

They run through `inputRun`, offline and online. **Quick Bind** binds a window button by hovering it, because every button carries `data-qbid`. The HUD button binds `ui:pets`, and a per-pet button binds the general action.

On a controller, the window's buttons are reached with the window highlight:
- the right stick, or the D-pad in a window, moves it;
- A presses;
- X binds the highlighted action to a pad position;
- B closes the window.

A press on a pet's row orders that pet alone: `actPet(c, pet)` calls `petCommand(c, pet)` offline and `owPetCmd(c, pet)` online. That is a window-only path; a key always means "the selected pet, else all".

## What the orders mean

The meanings live in `shared/petorders.js`, `SF_PETORDERS`. The game and the server both use it.

- **follow**: a step behind the owner.
- **stay**: stand where it was told.
- **attack**: go for the one creature or character named, then back to follow.
- **guard**:
  - follow the owner;
  - go for whoever attacks the owner within `GUARD.radius` (10 m) of the owner:
    - a creature hunting the owner (online: its target is the owner and it is stalking);
    - or a character who harmed the owner in the last `GUARD.memory` (8) seconds, and only if the PvP law allows it (`petFoe`: Greenhand and the other refusals apply);
  - it looks once a second (`GUARD.look`), and picks the nearest to the owner;
  - it lets go when that one dies, goes or is drawn more than `GUARD.leash` (16 m) from the owner;
  - it then **keeps guarding**: it never drops to plain follow.
- **halt** (the window's Stop):
  - drop the target at once;
  - stand still and passive, fighting nothing, until the next order;
  - it is a "holds" order like stay: it does not follow through stairs, gates, boarding or a recall.

Every order keeps the control roll, once per pet: 80% Animal Taming + 20% Animal Lore against the creature (`SK.controlChance`). A failed roll leaves the old order ("looks at you and winces", online `ph: 'balked'`).

Saving:
- guard, halt and stay are kept through a save (offline save rows; online `game.characters.pets`, `PetRow.order`);
- attack is not: it comes back as follow;
- an older build reads guard or halt as follow, and a pet that was stopped comes back where it stood.

Peacemaking on your own pets:
- attack becomes follow;
- a guard drops its target but stays on guard.

## Online

The page never runs the offline rules online. The buttons and keys send:

- `pet { op: 'guard' | 'halt', nid? }`, which is new in `P.PET_OPS`;
- `pet { op: 'follow' | 'stay', nid? }`;
- `pet { op: 'attack', nid?, at }`;
- `pet { op: 'release', nid }`.

The existing `pet { op: 'stop' }`, which ends taming, vet or revive, is unchanged. That is why the Stop order is `halt` on the wire.

On the server:
- `World.petCommand` rolls the control chance and sets the order;
- `Population.petAct` / `summonAct` and `guardLook` (`server/src/world/creatures.ts`) carry the orders out;
- `World.petGuardFoes` finds the characters who harmed the owner (`Actor.harm`).

## Tests

- **Browser:** `tests/keys-smoke/petwin.py`, called from `tests/keys-smoke/run.py`. It covers:
  - the button showing only with pets;
  - Shift+P, Escape and the menu entry;
  - All and per-pet orders;
  - Guard against a creature hunting you;
  - Stop dropping the target and standing;
  - All Kill;
  - keys bound to Guard and Stop;
  - Quick Bind under the buttons;
  - the controller highlight and A;
  - moving and keeping its place;
  - Release asking once more;
  - online stand-in: the exact `pet` commands sent, with ops and nids.
- **Server:** `tests/server/unit/pet-orders.test.ts`. It covers:
  - the shared meaning and the protocol;
  - guard against a creature, and keeps guarding after the kill;
  - guard against a character who harmed the owner (fresh harm only, the leash);
  - halt standing passive;
  - the control roll on both new orders.
