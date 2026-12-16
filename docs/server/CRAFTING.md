# Crafting online (MP-05-05 smelting, every registry recipe, quality, maker's mark, failures, repairs)

Online, the server keeps the crafting stations and resolves every attempt. The rules are the offline game's
(`src/rules.js` `SF.craftPlan`, `SF.craftAttempt`, `SF.craftOutputs`, `SF.repairPlan`, `SF.repair`; `src/equipment.js` and
`src/skills.js` for the rest of the registry and the Inscription recipes; `src/game.js` `craftStation`, `toolState`,
`startCraft`, `finishCraft` and the repair task). Code: `server/src/world/craft.ts` (stations, checks, one attempt, one repair),
`server/src/world/world.ts` (the `craft` command and the batch in the tick), `src/online.js` (the page).

## Stations

`tools/export-world.py` exports them from the game build into `server/data/resources.json` `stations` (`src/online.js
onResourceSource`): every forge, anvil, workbench, alchemy still and cooking fire of `game.js STATIONS` as `[kind, x, y]`
(20 today).
A campfire a player lights (Camping) is a cooking fire for anyone while it burns (MP-05-05b, [CAMPING.md](CAMPING.md): `World.stationsOf`). `--check` fails when the build's stations differ from the committed file.

A recipe needs its station within 2.2 tiles (0.35 more for latency); an anvil works only with a forge within 2 tiles of it;
Cartography and Inscription (station `any`) are made where the character stands.

## An attempt

`craft { op: 'make', rid, n, mat?, sec?, mark? }` names a recipe of the registry (`SF.RECIPES`, all of them, Inscription's
included), the metal, wood or hide the recipe lets you choose (`mat`), its second material (`sec`, studded leather), how many
attempts (1 to 20) and whether exceptional pieces carry your mark. The server checks what `game.js startCraft` checks: alive, not
in combat (6 s), the station in reach, the tool (tongs, sewing kit, knife, pens; in the pack or the hand), the skill minimum and
the material's gate, every input, and for Inscription the spell in your spellbook and its mana. Then each attempt runs for
`SF.craftTime` seconds and is checked again and resolved as one command (MP-01-04: all or nothing):

- success (`SF.craftPlan` chance): the inputs go and the piece comes; weapons, shields and armour have a quality (exceptional
  with `plan.exc`), their maker (`creatorName`), the material's durability and weight, and at 100 skill the maker's mark if asked;
  a tinker's lockbox and trap box are as hard as their maker's Tinkering;
- failure: a quarter of each input (rounded up) is lost;
- either way the tool loses a use (a held one that breaks leaves the hand, and others see it), the skill learns inside the
  recipe's window (`SK.CRAFT_WINDOW`), and Inscription spends the spell's mana;
- a piece that would not fit the backpack's carrying limit stops the batch and costs nothing.

The change is saved at once with one economy journal row (`op 'craft.<skill>'`: the inputs from the character, the piece to it,
a broken tool). The next attempt starts by itself 0.25 s later while the character stays; moving half a tile, a blow (given or
taken), death, a stairway, running short or `craft { op: 'stop' }` ends the batch. Starting to gather ends a batch, and a batch
ends a gathering stroke.

## Repairs

`craft { op: 'repair', item }` names a worn weapon, shield or piece of armour in the backpack or worn. Metal is mended at an anvil
or a forge, wood and leather at a workbench (`SF.repairSkill`); it needs a repair kit and a piece that `SF.repairPlan` allows
(not at full condition, not too worn). After `SF.CRAFT_TIME` the kit is used up and the skill is checked against how worn the
piece is (`SK.repairDiff`); on success the piece is mended to its maximum, which may drop (`SF.repairRisk`). One journal row,
`op 'craft.repair'`.

Messages: `shared/protocol.js` (MP-05-05 paragraph). The page uses the game's own crafting panel (Interact at a station: category,
recipe, metal, odds, inputs, Make 1 / 5 / n, the maker's mark) and the item panel's Repair button; the task bar, log lines and
sounds follow what the server says.

## Not done here

- Quest hooks: the Quay tutorial's loaned tongs (Mara's anvil) and the smelt / make quest steps; quests are not online.
- Campfires as cooking stations (Camping is not online).

## Confirmed after commit (CRAFT-19a)

An attempt (or repair) is a change the world tick makes, not a client request, but it is held to MP-02-03 all the same
(Gateway `taskValue` through `World.valueTask`): it runs only when the character has no change in flight (otherwise it waits a
tick); while its write is in flight the character's item and counter commands wait; it is confirmed with
`combat { k: 'saved', what: 'craft' }` once the write commits, or told `'unsaved'` at once and confirmed late after the retry. A
crash before the commit loses that one attempt: the database still holds the inputs, the tool's use and the skill as they were,
and neither the piece nor a lockbox's key. Every recipe's outputs (the piece, a lockbox's key, a stack of ammunition or ingots)
are one write with one journal row. Kill tests: `tests/server/craft-crash.test.ts`.

## Tests

`tests/server/unit/craft.test.ts`: the stations, the protocol, smelting at the Quay forge with journal rows, the anvil (tongs,
gates, material, exceptional work and the mark), failure losses and tool wear, what stops a batch, the lockbox and Inscription,
repairs, one task at a time, and every recipe of the registry made once.
