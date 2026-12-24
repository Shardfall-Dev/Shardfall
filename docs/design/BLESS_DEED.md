# The clothing bless deed

Owner, 2026-12-23 (Asmax): "Add tradable clothing bless deed to very rare drops."

One deed blesses one piece of clothing. The deed is used up, and that piece stays with its owner when they die.

## Rules (`SF.BLESS` in `src/furniture.js`, one set for the game and the server)

| | |
|---|---|
| The deed | item `bless_deed`, tier very rare, 0.1 kg, `trade`, `nosell`, price 0, no recipe, no keeper sells it |
| Where it drops | strong creatures without a family of their own, deep chests, dug hoards; bandits and footpads; the Crimson Tithe |
| How often | about 47 a month over the whole realm at the plan's 60 fighters (`node tools/economy/rares_supply.js`; the limit is 60) |
| Greenhands | find none, as with every very rare |
| What it blesses | cloth in a clothing slot: shirts, trousers, robes, cloaks, capes, tabards, cloth caps, cloth gloves; and shoes, boots, belts. Rare colours and named cloaks too |
| What it never blesses | armour (leather caps too), weapons, shields, jewellery, and clothes that hold a spell |
| The blessing | `blessed: true` on the item, for good. The name says "(blessed)" everywhere, trade and vendor windows too |

A blessed piece:

- stays at death, worn or in the backpack (`SF.deathTransaction`), and the body is not drawn in it;
- cannot be stolen: naming it is refused, a blind steal passes over it (`theft.ts`, `TASKS.steal`);
- may still be traded, sold on a vendor, banked, dropped, dyed and mended, and **stays blessed for whoever owns it next**. Dropped on the ground it is anyone's;
- is refused by every keeper, and no quest or work order takes it, so it is never used up by mistake.

**The deed itself is not blessed.** Until it is used it can be looted and stolen like anything else.

Clothes that hold a spell are left out because the owner's rule for rares is prestige, never power: nothing that wins a fight may escape full loot.

## Online

- `item { op: 'bless', item: <deed>, into: <piece> }`; the page hears combat `{ k: 'bless', msg }` and the inventory. Both must be the character's own, the deed in the backpack, the piece carried or worn.
- Deed and piece change in one command: an error half-way puts both back, and one database transaction writes both with the journal row `item.bless` (`items`: the deed, `detail.blessed`: the piece). The player hears "saved" only after the commit.
- The same request sent again after a dropped line, or after a restart, is answered and not applied twice.
- `checkStoredItem` refuses a blessing on anything but clothing, or in any other shape.

## Offline

The same rules through the same button, **Bless clothing…** on the deed. The choice is pressed twice, because the deed is gone for good. Saves need no migration: `blessed` is one more optional field of an item.

## Calls taken, for Asmax to change

1. The blessing stays with the piece when it is traded (not only for the one who used the deed).
2. Thieves cannot take a blessed piece.
3. The deed can be looted and stolen until it is used.
4. Shoes, boots and belts count as clothing.
5. Clothes that hold a spell cannot be blessed.
6. About 47 a month on a full realm: one entry in each of three pools (`src/furniture.js`, the line that pushes `bless_deed`).

## Tests

`tests/server/unit/bless-deed.test.ts`, `tests/server/bless-deed.test.ts` (crash, dropped line, restart, death, trade), `tests/death-smoke/run.py` (offline), `tests/backpack-smoke/icons.py` (its icon, painted by `tools/rares/paint_finds.py`, 0 Ludo).
