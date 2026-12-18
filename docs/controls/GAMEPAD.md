# Controller (gamepad and Steam Deck) bindings

Controls programme stage C10 (owner brief 2026-12-17 §11–14, audit section 6). Code: `src/padlayers.js` (layers, HUD, controller
Quick Bind, layout panel), `src/gamepad.js` (polling, sticks, window highlight, the Legacy table). Test: `tests/gamepad-smoke/layers.py`
(run by `tests/gamepad-smoke/run.py`, which CI runs).

The layout follows the interaction ideas of WoW Forever's gamepad play (two action diamonds, trigger layers); the art, the names and
every rule are our own. No real controller or Steam Deck has been tested yet: every result below is a browser test with a fake
`navigator.getGamepads`.

## Layered layout (default)

Two diamonds sit in the bottom corners while the controller is the last thing used (a key or a click hands the screen back to the
mouse layout): the D-pad on the left, the face buttons on the right in their places on the pad (Y top, B right, A bottom, X left).
Above them: the LT and RT badges (lit while held), the set in play and the layer shown.

| Held | D-pad up / right / down / left | Y / B / A / X |
|---|---|---|
| Nothing | 4 positions of the set in play | the 4 global buttons (same in every set) |
| LT | 4 positions | 4 positions |
| RT | 4 positions | 4 positions |
| LT + RT | 4 positions | 4 positions |

A set is 4 + 8 + 8 + 8 = 28 positions; three sets make 84. Every position holds one action id of the one resolver (`src/keys.js`
`inputRun`: the same adapter as a key and a bar slot, offline and online), `slot:N` (a link to the desktop bar's slot N: it runs
whatever is in that slot), `eq:<ref>` (one exact item, stage C7) or nothing.

### Defaults (the brief §12)

| Set 1 Combat | Up | Right | Down | Left | A | B | X | Y |
|---|---|---|---|---|---|---|---|---|
| No trigger | Nearest hostile | Next hostile | Bandage yourself | Previous hostile | Target current | Cancel | Interact | Last target |
| LT (support) | Bandage other | Next friendly | Cure Venom | Previous friendly | Lesser Mend | Target self | Bandage yourself | Last friendly |
| RT (combat) | *Weapon 1 (empty)* | *Weapon 2 (empty)* | *Shield (empty)* | War / Peace | Arcane Arrow | Cinderball | Attack (arm) | Last hostile |
| LT + RT (utility) | Mount / dismount | Animal Taming | Blacksmithy | Mine | Rune Recall | Healing draught | Spellbook | Backpack |

Set 2 Healing and support: D-pad party / next friend / bandage / previous friend; LT Greater Mend, target self, bandage, last friendly,
bandage other, Circle of Cure, Cure Venom, Ward of Protection; RT Threefold Blessing, Rebounding Armor, Veterinary, your pet, pets
follow / attack / stay, feed; LT + RT Restore Life, healing draught, antidote, mana tonic, Meditation, Hiding, stamina tonic, Detect
Hidden. Set 3 Crafting and utility: D-pad mine / chop / bandage / fish; LT the seven crafts and smelting; RT taming, Animal Lore,
camping, tracking, forage, Arms Lore, Item Identification, dig; LT + RT recall, Mark Rune, spellbook, backpack, mount, skills, journal,
map. The weapon and shield places are left empty on purpose: highlight your own weapon on the paper doll or in the backpack, press X,
hold RT and press the D-pad direction (it binds that very item, never another of the same kind). A spell not in your book shows greyed
and says so when pressed.

### Fixed buttons (not stored)

| Button | Action |
|---|---|
| Left stick | Walk (dead zone in Options > Controls > Gamepad) |
| L3 | Run on / off (the Sprint button's own toggle; stamina rules unchanged) |
| R3 | Set last target to the selection |
| RB tap / LB tap | Next hostile / next friend (stored, changeable; acts on release, only if nothing else was pressed while held) |
| RB + D-pad | previous (left), next (right), nearest (up), last hostile (down) |
| RB + right stick | the hostile in that direction on the screen (selection only) |
| LB + D-pad | party member (up), your pet (down), previous / next friend |
| LB + right stick | the person in that direction on the screen: townsfolk, other players, your hireling (selection only; QA PR #690) |
| LB + RB + D-pad left / right | previous / next set |
| LB + RB + B / Y / A / X / up / down | backpack / character / skills / spellbook / journal / say something |
| Right stick | window highlight; with a ground cursor (thrown flask, ground spell, herding) moves the aim circle, A places it |
| View / Start | world map / Options (also cancel a controller bind) |
| In a window | A presses the highlight, B goes back, X binds the highlighted action (in a loot window: Take all), D-pad moves the highlight |

### Input rules

- The whole pad is read before anything runs. Bumpers first (both together are a chord), then the face buttons and the D-pad.
- Triggers: held from the press point (Options > Controls > Controller layout, default 50 %), released only 20 points lower
  (hysteresis: no flicker from a resting finger or a worn trigger). A trigger alone, or letting it go, never acts. LT + RT works in
  either order and either release order.
- A press acts once, on the press, in the layer held at that moment. Changing triggers while a button is held runs nothing more.
- An empty position on a held layer does nothing; it never falls back to the plain button's action.
- One controller at a time: the one last used. A Steam Deck that shows its own pad and Steam Input's virtual pad acts once.
- After a controller appears, the page loses focus or is hidden (sleep), or the layout changes, buttons still held are ignored
  until let go. Unplugging lets go of everything (triggers, bumpers, walking, a half-finished bind).
- Typing a line: only B (Escape) works. Keyboard Quick Bind on: the resolver refuses everything as for keys.
- Targeting commands only select (stage C8); releases follow stage C9 (Last target never redirects, an innocent asks first).

## Controller Quick Bind (§14)

1. Open the spellbook (LB + RB + X), skills (LB + RB + A), the backpack (LB + RB + B), the paper doll (LB + RB + Y), the Actions list
   (Options > Controls).
2. Move the highlight onto an action with the right stick or the D-pad.
3. Press X. A box says what is being bound and how.
4. Hold LT, RT or both and press a D-pad direction or a face button (or the D-pad alone for the four plain positions).
5. A position already in use asks: A replace, B cancel (then choose another place or press B to stop). Start or View stops.

What can be bound: everything Quick Bind (stage C4, `qbOf`) can, plus the exact item on the paper doll or a wearable item in the
backpack (`eq:<ref>`, registered with `qbHook` here). To link a position to a slot of the desktop bar (`slot:N`), choose it under "Action bar" in the
layout panel. Each change is saved at once and can be undone in the layout panel.

## Options > Controls > Controller layout

Panel `padlayout` (`PANELS.padlayout`, button action `padl`, page-only online): Layered or Legacy; the three sets (pick which one is
in play, rename); every position of the set (A on it opens a list by category, a search box for keyboards, the 12 bar slots under
"Action bar", owned items under "Equipment", and Empty); the four global buttons and the two bumper taps; the trigger press point;
Undo, reset this set, reset the whole controller; show or hide the diamonds. Every part works with the controller alone.

## Storage

`localStorage['shardfall.pad.v1']` on this device only (not on the server): `{ v: 1, layout, active, sets: [{ name, base, lt, rt,
ltrt }], face, taps }`. On load every value is checked: an unknown layout, a set index out of range, an id that is not
`(act|ui|tgt|spell|slot|eq|vis):…` or a position that does not exist is dropped for the default; names lose `< > & "` and are cut to
24 characters. The 12-slot server hotbar is never written by the controller. Settings that live in `shardfall.settings`: `padTrigOn`
(trigger press point), `padHud` (diamonds shown), plus the older `padDead` / `padDeadR`. Profiles (stage C11) should carry the whole
`shardfall.pad.v1` object; `eq:<ref>` values must be converted with `eqPortable` before leaving the device, as for keys.

## Legacy layout

The layout before this stage, unchanged: LT runs, RT next target, LB / RB backpack and character, D-pad hotbar 1 / 2 / 3 and bandage,
A interact, B back, X attack, Y War / Peace, View map, Menu options, L3 say (now opens the speech line directly instead of a pretend
Enter key), R3 journal. Chosen in the layout panel. New and existing players start on the layered layout: the game kept no record of
who had used a controller before, so it cannot tell them apart; the first-use log line says where Legacy is.

## What was tested (browser, fake gamepad; no hardware)

`tests/gamepad-smoke/layers.py`: all 84 positions with 84 different actions, one run each; the defaults; triggers alone, both
orders, both release orders, hysteresis; a held face button across a layer change; an empty layered position; bumper taps, RB / LB
with the D-pad, LB + RB set changes and windows; D-pad and A / B in the backpack; precast (RT+A prepares, RB picks B, the stick walks,
Y releases once at A, A releases at B); controller bind from the spellbook with Replace and Cancel and from the paper doll (exact
item), then running it; the layout panel by pad (pick, set, undo); storage and junk refusal; unplug with LT held, replug with A held,
focus loss mid-press, two pads with the same buttons; ground aim with a cinder flask; Legacy and back; a simulated online session
(RB selects and sends nothing, triggers send nothing, A releases once, RT+X sends one command). `tests/gamepad-smoke/run.py` keeps
checking the Legacy layout, and `tests/craft-ui-smoke/run.py` the Deck crafting window with X as Interact.

Not tested: a real controller, a real Steam Deck (Steam Input layouts, sleep and wake), a real server with two clients.
Screenshots: project files `controls-c10/` (desktop and 1280 × 800, phone landscape).

## Known limitations

- On a phone held sideways with a controller, the event log can run under the left diamond.
- Rear buttons (L4/L5/R4/R5) are not exposed by browsers; they work only through Steam Input keyboard mappings.
- The controller bind does not yet place actions on the desktop bar (bar slots are filled with the mouse, keyboard or touch picker).
- Typing a set name needs a keyboard (the Deck's on-screen keyboard: Steam + X).
