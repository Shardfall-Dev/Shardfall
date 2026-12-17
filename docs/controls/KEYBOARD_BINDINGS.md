# Keyboard and mouse bindings (Options > Controls)

Controls overhaul stages C2 (movement) and C3 (the Controls panel). Plan and tracker: `docs/design/CONTROLS_PROGRAMME.md`.
Code: `src/keys.js` (bindings, resolver, panel), `src/game.js` (`keyMove`, the run key), `src/gamepad.js` (dead zones),
`src/online.js` (the online key filter). Tests: `tests/keys-smoke/controls.py`, `input.py`, `run.py`.

## What a binding is

Every action has a stable id (`ui:bag`, `act:firstaid`, `spell:<id>`, `slot:1` .. `slot:12`, `mv:u|d|l|r`, `mv:sprint`) and **two
key boxes**: a first and a second key. A key is a *chord*: the key after its modifiers in a fixed order, `g`, `shift+g`,
`ctrl+alt+1`, `num4`, `f3`, `arrowup`, `pageup`, `mouse3` (middle button), `mouse4` (back), `mouse5` (forward). Letters are read by
letter, digits and punctuation by place (Shift+1 is `shift+1`).

| Allowed | Not allowed |
|---|---|
| letters, digits, punctuation, number pad, F1–F12, arrows, Home/End/Page Up/Page Down/Insert, Shift/Ctrl/Alt combinations, middle and side mouse buttons | keys the browser or system keeps (Ctrl+W, Ctrl+T, F5, F11 ...), a bare Space / Tab / 1 / 2 / 3 (fixed), the left and right mouse buttons, Windows/Cmd key |

Backspace or Delete clears the key being chosen, Escape cancels. A modifier alone is never a binding, except for the run key.

## Walking and running (stage C2)

- Four walking actions, each with two keys: up the screen (W, Up), down (S, Down), left (A, Left), right (D, Right). Walking keys are
  plain keys (no modifiers, no mouse buttons) because Shift is the run key. Each physical key is tracked on its own, so letting go of
  one of two keys held for a direction keeps walking; diagonals and opposing keys work as before.
- A direction always keeps at least one key: clearing or replacing its last key is refused with a message.
- **Run key**: Shift by default; any plain key, or Shift / Ctrl / Alt alone. *Hold* (default) runs while held; *Toggle* switches
  running on and off with each press, exactly like the Sprint button (`P.sprintOn`, same stamina rules). Stick sprint (push the touch
  or controller stick all the way) stays a separate switch.
- Movement speed, collision, reconciliation, stamina and combat balance are untouched: only which key means which direction changed.
- Nothing can stay stuck: losing the window, a hidden tab, opening chat, choosing a key in the panel, a changed binding and a
  controller being unplugged all clear every held walking and run key; the right mouse button stops at the first pointer move without
  the button.
- Controller: Options > Controls > Gamepad has the left-stick dead zone (5–50 %, default 22 %) and the right-stick (menu) threshold
  (30–90 %, default 60 %). Stored on this device with the other settings (`shardfall.settings`: `padDead`, `padDeadR`, `sprintToggle`).

## Conflicts

Giving a key someone else holds never overwrites silently. The panel names the current owner and asks **Replace** or **Cancel**;
a held key's repeat cannot confirm. Shift with a walking key is refused (that is running); Ctrl and Alt chords with them are free.
A key held by a window, spell or ability moves to the new action on Replace and the old one becomes unbound.

## The panel

Options > Controls: a search box (finds actions by name or category, and by the key assigned: `shift+g`, `Num 4`, `middle`),
category chips (only categories that have actions are shown: Movement, Combat, Targeting, Magery, Skills, Equipment, Consumables,
Pets, Mounts, Interaction, Interface, Action bars, plus Gamepad), **Reset category** and **Back to default keys** (everything,
including the run-key mode and dead zones). Crafting, Gathering and the Profiles category appear when those stages land.

## Storage

Per character, on this device only, never in the save: `localStorage['shardfall.keys.v1.<character>']` =
`{ "v": 1, "b": { id: chord|null }, "s": { id: chord|null } }` (`b` first keys, `s` second keys; only what you changed; `null` =
unbound). Stage-1 stores load unchanged. A build older than this stage ignores `s` and drops it the next time it saves.
Unreadable entries (a bad chord, a mouse button on a walking action, a damaged file) are skipped and the default applies. A failed
write (storage full or blocked) is reported in the panel; the change works until a reload.
