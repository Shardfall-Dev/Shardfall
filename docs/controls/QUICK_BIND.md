# Quick Bind (controls stage C4)

Hover-to-bind, in the manner of ElvUI. Code: `src/quickbind.js` (after `src/actionbar.js` in `build.sh`). Test: `tests/keys-smoke/quickbind.py`
(also run by `tests/keys-smoke/run.py`). Plan: `docs/design/CONTROLS_PROGRAMME.md`.

## Using it

1. Click **Bind keys** on the tab above the left corner of the action bar, or Options > Controls > **Start Quick Bind**.
2. Hover an action and press the key you want (Shift, Ctrl and Alt combinations, the number pad, F keys, arrows, and the middle and side
   mouse buttons all work). The binding shows at once: on the bar's slot label, in the tooltip and in the Actions list.
3. **Delete** or Backspace clears the key under the mouse. **Escape** answers Cancel to a conflict question; with unsaved changes it asks
   once more, then throws them away; with none it simply leaves.
4. **Undo** steps back one change. **Save** writes the keys; **Cancel** puts every key back as it was. Nothing is written until Save.

## What can be bound by hovering

| Where | What the key goes to |
|---|---|
| Action bar slot, **Slots: Position** | `slot:1`..`slot:12` — a *position* binding: the key runs whatever is in the slot |
| Action bar slot, **Slots: Action** | the slot's own spell, skill ability, consumable or command — a *direct* binding |
| Spellbook row | `spell:<id>` (spells not in your book say so and bind nothing) |
| Skills row | the skill's action (`act:…`: ability, craft, gather); a passive skill says there is nothing to press |
| Backpack item | the item's use action (`act:use_<item>`, bandage is Bandage yourself); anything else says so |
| Pet command buttons, ability buttons, window buttons | the same action ids the Controls list uses |
| Controls panel rows, Actions-list rows | the action of the row |
| Actions list (strip button) | every bindable action, grouped by category and searchable by name or key; reached with Tab |
| Equipment | a paper doll slot or a wearable backpack item binds that exact item (`eq:<ref>`, stage C7); registered with `qbHook` in `src/padlayers.js` (C10) |

**Position vs direct.** A position binding follows the slot: moving a spell to another slot moves what the key does. A direct binding
follows the action: with slot 2 on key `2` and Heal directly on `G`, replacing Heal in slot 2 with Animal Taming leaves `G` on Heal
(`kbMap` already keeps direct bindings with their action; the test checks it). **Key: First / Second** picks which of the action's two keys is set.

## While it is on

Nothing in the game runs: key presses (including walking and the bar's keys), left and right clicks, the bar's slots, the middle and side
mouse buttons (they bind instead) and the controller do nothing. What still works is moving around a window: spellbook circle tabs, skill
groups, the backpack view buttons, close buttons, search fields (typing there binds nothing), and the strip's own buttons, which open the
spellbook, skills, backpack, character window, Controls and the Actions list (their keys are held back too). Online it is the same: no
server command is sent, because Quick Bind only edits this device's key table.

## Conflicts

A key somebody else holds is never taken silently: the strip names the holder and offers **Replace** (also Enter) or **Cancel** (also
Escape); the tooltip shows the proposed key and the holder meanwhile. Keys the browser keeps and walking-key rules are explained as in the
Controls panel (`kbAssign`), and a walking direction always keeps one key.

## Keyboard without the mouse

Tab walks through the bar's slots and the Actions list; the focused action is highlighted and the next key pressed binds it. In the Actions
list the arrow keys, Page Up/Down, Home and End move between rows (to bind an arrow key, hover the action). Enter and Space press a button of the strip.
Controller Quick Bind is stage C10.

## Where the keys live

Per character on this device (`shardfall.keys.v1.<character>`, `src/keys.js`), never in the save and never sent to the server. A failed write
shows the usual "would not save" message and the keys work until the page reloads. Quick Bind adds no storage of its own.

## Limits

- Equipment targets wait for C7. Touch: a tap picks the target but a phone has no key to press (use long-press assignment on the bar; Bluetooth keyboards work).
- Hardware: tested in Chrome with Playwright (browser gameplay, offline, and an online stand-in with no server). Not tested on a real Steam Deck or phone.
