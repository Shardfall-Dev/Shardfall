# Control profiles (controls stage C11)

Save, switch, export and import a whole controls setup. Code: `src/profiles.js` (after `src/padlayers.js` in `build.sh`).
Test: `tests/keys-smoke/profiles.py` (also run by `tests/keys-smoke/run.py`). Plan: `docs/design/CONTROLS_PROGRAMME.md`.
Examples: `docs/controls/examples/Anniabreen-PvP-Mage.txt` and `.json` (the test reads them).

## Using it

Options > Controls > **Profiles**, or the **Profile:** tab above the right end of the action bar.

- **Save as new profile**: type a name, press it. The setup in play is stored and the profile is now *in play*. A name already taken is
  refused (never overwritten); press **Save** on that profile's row to overwrite it on purpose.
- **Load**, **Save**, **Rename** (uses the name box), **Duplicate** (a separate copy: changing one never changes the other),
  **Delete** (asks first; the setup in play does not change), **TXT** / **JSON** (export that profile).
- **Auto-save**: while a profile is in play, a change you make (a key, a slot, the bar layout, the controller) is written to it about a
  second later. Only a change you make: logging in with another character that also uses it does not overwrite it. Off = only Save writes.
- **Export the setup in play**: Export TXT, Export JSON, Copy as text.
- **Import**: Open a file (.txt or .json), Paste from clipboard, or paste into the box and press Read pasted text. A preview shows the
  profile's name, changed keys, conflicts, bar slots, spells not in your spellbook, equipment to link again, actions this character
  cannot use, and notes about this device (no controller connected, another UI size, left-handed touch). Choose **Replace** (the chosen
  parts become exactly the profile's) or **Merge** (only what the profile sets changes; your other keys, slots and positions stay; on a
  conflict the profile wins and the preview says so), and which **parts**. Then **Apply**, **Save as a profile only** (stored under a free
  name, e.g. "PvP Mage (2)", not in play) or **Cancel**.
- **Restore previous setup**: every Load, Apply and Restore defaults first keeps the setup in play; this puts it back (one step).
- **Restore defaults**: the game's keys, controller layout and dead zones, run settings and bar layout. The bar's slots stay as they are.

## What a profile holds

| Part | From | Notes |
|---|---|---|
| Key bindings | `shardfall.keys.v1.<character>` (`src/keys.js`, `b` first keys, `s` second keys) | only keys changed from the defaults; `null` = deliberately unbound |
| Running and sticks | `SETTINGS.sprintToggle`, `SETTINGS.stickSprint` | |
| Action bar slots | `P.hotbar[0..11]` | `{ k: 'spell' \| 'item' \| 'act', id }` or `{ k: 'eq', item: n }` |
| Action bar layout | `shardfall.abar.v1.<character>` | scale, dx, dy, lock, hideEmpty, compact |
| Controller layout | `shardfall.pad.v1` (`src/padlayers.js`) + `SETTINGS.padDead`, `padDeadR`, `padTrigOn`, `padHud` | layout, set in play, 3 sets × 28 positions with names, face buttons, bumper taps |
| Interface and touch | `SETTINGS.mirror` (left-handed touch), `names`, `ctrlHint`, `winMove`, `winRemember`, `bagStyle`, `uiScale` | |

Never in a profile or an export: passwords, tokens, account or character ids, the character's name, the save, the backpack, item ids
(offline `uid`, online server `sid`), `INPUT.trace`, `EQS.last`, targeting history, positions of anyone. The test scans both exports.

## Equipment

An equipment shortcut (`eq:<ref>` key, `{ k: 'eq', id, ref }` slot, `eq:<ref>` controller position) becomes a numbered portable entry
`items[n-1] = { id, name, mat?, exceptional? }` (from `eqPortable`), referenced as `eq#n` in keys and controller positions and
`{ k: 'eq', item: n }` on the bar. The same item used three times is one entry.

Linking back (`pfLink`):
1. The library keeps, beside a profile's data, the exact refs of the character that saved it (`own: { char, refs }`). Loading it on that
   character uses those refs when the item is still found (worn, in the pack, in the bank or on your remains).
2. Otherwise (another character, another device, a file) the item is linked only when exactly one owned item fits (same definition,
   same metal if named, same exceptional flag; `eqCandidates`).
3. None or several fit: the slot, key or position stays empty and the preview and the message say "needs linking: drag it onto its slot
   again". A shortcut is never pointed at another item of the same kind by guesswork.

## Storage

| Key | Scope | Content |
|---|---|---|
| `shardfall.profiles.v1` | this browser, every character | `{ v: 1, list: [{ name, at, data, own }] }`, at most 40 profiles |
| `shardfall.profiles.char.v1.<character>` | this browser, one character | `{ v: 1, active, auto, prev: { data, own, at } }` |

Nothing is on the server. Online the only thing a profile touches on the server is the 12-slot hotbar, and only through the normal
hotbar sync (`owHotbarSync`, `hotbar { slots }`), which the server validates as before. A failed localStorage write says so and changes
nothing else. A damaged library or character store reads as empty. Old key, bar and controller stores load exactly as before (C11 adds
keys, it changes none).

## File format (version 1)

UTF-8 text. `.json` is the object below, pretty-printed. `.txt` is a readable header ("Action = Key" lines for the keys the profile
changes, the 12 bar slots, the controller sets) followed by the line `--- JSON (the game reads this part; keep it whole) ---` and the same
JSON. Import reads either, or any text holding the JSON block.

```
{ "format": "anniabreen-controls", "v": 1, "name": "PvP Mage", "made": "2026-12-18",
  "items": [ { "id": "sword", "name": "Iron sword", "mat": "iron" } ],
  "keys": { "b": { "act:hide": "h", "eq#1": "alt+1" }, "s": { "ui:bag": "i" } },
  "move": { "sprintToggle": false, "stickSprint": false },
  "bar": { "slots": [ { "k": "spell", "id": "magery.01" }, null, ..., { "k": "eq", "item": 1 } ], "layout": { "scale": 1, "dx": 0, "dy": 0, "lock": false, "hideEmpty": false, "compact": false } },
  "pad": { "layout": "layered", "active": 0, "sets": [ { "name": "Combat", "base": {...}, "lt": {...}, "rt": {...}, "ltrt": {...} }, ... ],
           "face": {...}, "taps": {...}, "padDead": 0.22, "padDeadR": 0.6, "padTrigOn": 0.5, "padHud": true },
  "ui": { "mirror": false } }
```

Validation (`pfParseText`, `pfRead`): 64 KB at most; `format` must be `anniabreen-controls`; `v` must be an integer 1..1 (a newer
version is refused with "made by a newer version"); key ids match `(ui|act|spell|slot|vis|mv|tgt|pad):[\w.-]{1,40}` (spell ids hold a dot)
or `eq#n` naming a valid item; chords pass `kbOkShape` (browser-reserved keys like Ctrl+W are refused); bar entries must be a real
spell (`SF.SPELL`), item (`SF.ITEMS`), `act` id, or a valid `eq` item; controller positions match `PL_ID_RE` (a raw `eq:` ref is refused)
and pass `plSanitize`; numbers are clamped; names lose markup characters. Entries that fail are left out one by one and counted in the
preview; unknown fields are ignored. A malformed, foreign, empty or oversized text changes nothing and says why. Nothing in a file is
ever run: there are no scripts, macros or sequences in the format.

## Tests (what was run)

`tests/keys-smoke/profiles.py`, browser gameplay in the real page, offline: save from the panel, auto-save on and off, load back (exact
sword, its key and controller position), TXT and JSON downloads scanned for ids and secrets, round trip on a reset setup, one fitting
sword linked, two fitting swords left empty, Merge vs Replace, selective parts, restore previous, seven kinds of bad input, a hostile
file (bad chords, unknown ids, raw refs, markup in the name), rename / duplicate independence / delete with confirmation, the paste box
and the file picker, clipboard copy, a damaged library, the example files. Simulated online (stand-in session, no server): an imported bar
is sent once as `hotbar` with all 12 positions and nothing else is sent; panel buttons work on the page. Not run: a real server, a second
real device, real controllers or phones.
