# Gear sets and restocking

Owner: 2026-12-23 (helpers from the audit against the classic assistants: gear sets and restocking), go on 2026-12-26.
Rules `shared/loadout.js` (`SF_LOADOUT`, game and server), window and actions `src/loadout.js`, server `World.itemOp` / `counterOp` / `setKit`.

## What the player gets

- **Gear sets.** Five. "Save what I wear" stores every piece worn now; a set can be named, replaced and cleared (both ask once more).
  One press puts on the pieces that are in the backpack. Slots the set does not mention keep what they wear.
- **Restock.** A list of up to 24 kinds with the amount to carry (1 to 5,000): anything that stacks and can be traded. Beside a banker
  one press tops the backpack up from the bank. It never puts anything away and never buys.
- **Actions** `act:set_1` to `act:set_5`, `act:restock` and the window `ui:kit`: keys, mouse buttons, bar slots, controller positions,
  the phone's bar, Quick Bind. No default keys. The window also opens from the backpack and from the bank.

## Rules

1. A set names each piece by its own id (the server's item id online, the save's uid offline). It never takes another of the same kind.
2. Each piece goes on through `EQ.equipItem`, with every check of dressing by hand, all or nothing by itself. What is banked, with your
   remains, gone, broken, too heavy or not allowed is left out and named; the rest goes on.
3. No set within 10 seconds of a fight (`FIGHT`). A single weapon shortcut (`eq:` in `src/equipslots.js`) still works in a fight.
4. A restock is `SF.transfer` from the bank to the backpack, kind by kind in the order of the list, up to the carrying limit. A stack
   known to be tainted is neither counted nor taken.
5. One press does one of these once. Nothing repeats, waits, attacks, heals or picks a target.

## Online

| Message | What the server does |
|---|---|
| `item { op: 'dress', items: [id…] }` | finds each id in this character's own things, checks the fight rule, ghosts and sworn gear, then dresses |
| `counter { op: 'restock', at, stock: [[kind, amount]…] }` | the checks of any bank move (reach, a bank, no ghost), then restocks; journaled `counter.restock` with every stack moved |
| `kit { sets, stock }` | cleans the lists and keeps them with the character (`game.characters.kit`, written with the position); never acts on them |

Answers: `combat { k: 'kit', op, … }` with what went on or came along and what was left out, then the inventory. A press that changes
nothing writes nothing.

## Saving

Offline `P.kit` in the save; online the column `kit`. `SF_LOADOUT.clean` reads any older, missing or damaged value as empty lists, so
no save version or migration of old saves is needed.
