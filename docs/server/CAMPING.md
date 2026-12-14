# Carving, kindling and campfires online (MP-05-04b / MP-05-05b)

The open items left by MP-05-04 (carving) and MP-05-05 (campfires) are online, on the offline game's rules
(`src/game.js` `carveBlade` / `skin` / `finishSkin`, `campUse` / `nearTree` / `lightKindling` / `makeCamp` / `campTick`,
`TASKS.kindling`; `src/skills.js` `SK.CAMP`; `src/rules.js` `SF.GATHER_TIME.carve`). Code: `server/src/world/camping.ts`
(the rules) and `World.beginCarve` / `carveStep` / `campUse` / `lightKindling` / `campStep` (`server/src/world/world.ts`).
Tests: `tests/server/unit/camping.test.ts`.

## Carving

- `item { op: 'carve', from }` (from: the remains' nid). Only a creature's remains carve: never a character's body, a pile or
  a chest's loot, and only a species with something to give (`MON` `skin`, now exported in `server/data/population.json`
  `species.<type>.skin`).
- Any blade, no skill (the Second Age had no Skinning skill): a skinning knife with uses left, a knife or a dagger in the
  pack, or a sword or fencing weapon in hand. Within 2.2 m and in sight to start.
- `SF.GATHER_TIME.carve` (1.4 s) standing still (moving half a tile ends it). Then the remains, the reach, the sight and the
  blade are checked again; each part is rolled in its range on the server's stream and goes into the pack as one command
  (all or nothing), saved at once and journaled (`op 'carve'`, items only, no gold). What the pack cannot hold is left in a
  pile at the carver's feet (as `game.js give` / `dropPile`), journaled with the ground as a `loot` source.
- Once per remains, by anyone: `Remains.carved`, sent in `actor.enter` (`carved: true`) and to everyone in view as
  `combat { k: 'carved', t }`, and kept through a restart (ground row `sk: 1`). A crash between the carve's own write and
  the next world save can leave the remains uncarved; the parts already in the pack are saved, so nothing is lost.
- The carver hears `gather { k: 'start', op: 'carve', x, y, dur, from }`, then `gather { k: 'carved', from, mon, items, left }`
  (`[itemDef, qty]` lists) or `gather { k: 'stop', reason? }`.

## Kindling, campfires, making camp

`gather { op: 'camp' }` is `game.js campUse`, in its order:

1. By your own secure fire with a bedroll: you make camp (`gather { k: 'camp', ph: 'made' }`). Online your place is always
   kept; the position is saved with the next position save. The bedroll is kept, as offline.
2. By your own secure fire without one: `ph: 'secure', bedroll: false`.
3. By your own fire not yet secure: `ph: 'wait', left` (seconds).
4. With kindling: light a fire. Never inside a dungeon level (`resources.json` `pockets`). The fire takes the first of the
   eight tiles around you that does not block, is not water, holds no station, chest or stair and has nobody standing on it.
   Where it is raining (SBX-13, `shared/weather.js` `wet` at the wall clock) the kindling will not catch: the answer is
   `SF_WEATHER.TOO_WET` and nothing is spent.
   One kindling is spent (journaled `camp.light`, a sink), then a Camping check (0-100, it may raise the skill). On a failure
   `ph: 'fail'`; on a success `ph: 'lit', x, y, life, secure`.
5. With a blade by a tree (within 2 tiles): cut kindling, 1.5 s standing still, one kindling (journaled `kindling`;
   `gather { k: 'start', op: 'kindling' }` then `gather { k: 'kindling', qty: 1, left }`).
6. Otherwise: "You need kindling: cut some from a tree with a blade, or buy it from a provisioner."

A fire is the realm's: its fire-pit tile (`resources.json` `devices.FP`) reaches everyone as `tiles`, everyone in view hears
`combat { k: 'campfire', x, y, on, by? }`, and while it burns it is a cooking fire for anyone (`World.stationsOf`, used by
crafting). Its lighter who stays within `SK.CAMP.range` (4) for `SK.CAMP.secureAfter` (30 s) makes it secure (walking off
starts the wait again; `ph: 'secure'` once). After `SK.CAMP.life` (120 s) it dies (`ph: 'out'` to the lighter; after
`DOUSE_S` (20 s) of rain on it, SBX-13, it goes out early with `ph: 'doused'`) and the tile
is the ground's own again. Someone else's fire is only a cooking fire to you: with kindling you light your own. Fires are not
saved: a restart puts them out, as a reload does offline. A realm holds at most 400 burning fires (a bound, not a rule).

Lighting a fire reveals a hidden lighter (`useAbilityReveal('camp')`, MP-05-08a).
