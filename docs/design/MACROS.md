# Macros

Owner: 2026-12-26, "Do macros". Page `src/macros.js`, lists `shared/loadout.js` (`canStep`, `clean`), next to `GEAR_SETS.md`.

## The rule

**One press runs one step. The next press runs the next.** There is no loop, timer, pause, condition or repeat, and none may be added
without the owner. Holding a key down is one press (`keyDispatch` swallows repeats).

## What the player gets

- Eight macros per character, twelve steps each, with a name.
- **Record**: the window closes, a strip at the top counts, and what the player does by key, mouse button, bar slot, controller or spell
  sign becomes a step while it also happens. Clicks on the world and items used in the backpack are not recorded: use the target keys.
- **Build**: every action that can be a step in one list; move, remove, add, clear. Replacing and clearing ask once more.
- `act:macro_1` to `act:macro_8` and `ui:macros` are ordinary actions: keys, mouse, bar, controller, phone, Quick Bind. No default keys.
- A slot shows the next step's picture, its count or timer, and M1 to M8.

## Steps

An action id: `act:`, `spell:`, `tgt:` or `eq:` (one exact item). Not allowed (`canStep`): another macro, a bar slot (it could hold a
macro), a window, walking, and releasing a pet for good.

- A step runs through `inputRun`, exactly as its own key. If the game refuses it, it says why and the next press goes on.
- `Target current`, `Last target` and `Target self` pressed while a spell is still being prepared stay the next step.
- A step whose item is gone is named and passed over with that press.
- After the last step comes the first. After 30 seconds without a press, or an edit, it starts at the first.

## Online

The server runs no macro and is never told that a press came from one. It gets the step's one ordinary command and checks it as always.
`kit { sets, stock, macros }` keeps the lists with the character (`game.characters.kit`); unknown or forbidden steps are dropped.
