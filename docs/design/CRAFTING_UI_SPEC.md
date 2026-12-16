# Crafting UI specification (CRAFT-14)

Stage CRAFT-14 of the [Crafting Master Plan V2.0](CRAFTING_MASTERPLAN_V2.md), tracked in [CRAFTING_TRACKER.md](CRAFTING_TRACKER.md).
CRAFT-14a (this document and its first build, `src/craft-ui.js`) replaces the station window's list → detail pages with one
crafting window. Later steps are listed in §8.

## 1. Rules the window keeps

1. **No invented numbers.** Odds, outcome, uses and weights come only from the shared rules the server runs: `SF.craftPlan`
   (success, exceptional per attempt, inputs, gates), `SF.craftOutputs` (the item one success makes, normal and exceptional,
   with the maker's mark), `SF.toolUses` / `SF.toolMaxUses`, `EQ.protection` / `EQ.shieldAR`, `SF.itemDamage`, `SF.fedFor`.
   Online the server re-checks and rolls; the window shows the same rules, so its preview matches.
2. **Making is unchanged.** The Make buttons are the game's own `cmake` action: offline `startCraft`, online the server's
   `craft { op: 'make' }`. Batches up to 20, the move / damage / combat stops, the maker's mark switch: as before.
3. **Presentation only.** Favourites and the last recipe made per station live in the interface settings (`SETTINGS.craftFav`,
   `SETTINGS.craftLast`, this device's `shardfall.settings`), never in the character save or on the server.
4. **The HUD stays in view, the world stays playable.** The window never covers the player frame, the minimap or the action
   buttons when there is room beside them; WASD, the left stick and the touch stick keep walking (walking away from the
   station closes the window, as before); typing in the search box never walks.
5. **Our look.** The carved-wood gump of every other window (`#panel`), a parchment card for the outcome; no glows or rarity
   colours (principle 4: exceptional goods are told apart by name and maker's mark).

## 2. Layout

| Screen | Layout |
|---|---|
| Desktop and Steam Deck at the Normal size (room of 700 interface pixels or more between the player frame and the minimap / action buttons, and 540 screen pixels high) | One window, two panes: recipes left (filters, search, categories, rows), the chosen recipe right. Choosing a recipe keeps the list where it was. Fixed height, so the window never jumps. |
| Steam Deck at Handheld size, any phone (landscape or upright), small windows | One pane: the list, then the recipe with **‹ Back**. |

The window is moved by its title bar and remembered like every other window (Options → Interface). A window the player has
moved stays where they put it.

## 3. The list

- **Filters:** All · Ready (what can be made here now: skill, inputs, station and tool all met) · ★ (favourites, from every
  station; the ones made here first).
- **Search:** every word must appear in the recipe's name, its product, skill, station, category or armour family. It covers
  the whole catalogue (every station, Inscription's run-time recipes included), this station's recipes first. A recipe of another
  station is marked "elsewhere" and its page says where it is made. More than 60 results: the first 60 and a note to narrow.
- **Categories** (and the Armor families) as before when not searching.
- **Rows:** the product's icon, name, skill minimum, "any metal / any hide / any wood", status (success %, missing inputs,
  needs skill N, at the anvil, need tongs), ★ when a favourite; the chosen row is marked.
- **Last made:** a button for the last recipe made at this station.

## 4. The recipe

In this order: name, success and exceptional per attempt, ☆/★; where it is made (other stations); material and stud pickers;
Make 1 / Make 5 / Make N; **One success makes** (§5); maker's mark switch; inputs per attempt (have / need); the tool; the
station; the odds table (skill, difficulty, success, exceptional, what a failure loses, time); the batch note.

## 5. The outcome card

Normal beside Exceptional (the Exceptional heading carries its chance per attempt), rows only where they apply:
You make (name), Maker's mark ("by Name" on the exceptional piece when the switch is on and skill is 100; "at skill 100" below
it), Resulting weight, Expected protection or Shield AR, Damage (the weapon's own range with quality and metal), Durability,
Uses (work tools: material × quality), Well fed (food), Required Strength. A value the exceptional piece improves is drawn
darker green. Products without an exceptional grade show one column and say so.

## 6. Tool

The tool you will use, with its material, quality and maker, and its uses left of its maximum (`SF.toolUses` /
`SF.toolMaxUses`); 5 or fewer left is drawn as a warning. A missing tool says where to buy one, as before.

## 7. Input

| Input | Does |
|---|---|
| Mouse / touch | Tap a row, a filter, a button. Panes scroll on their own; the search box keeps focus while results redraw. |
| Keyboard | Tab through controls; Esc leaves the search box, then closes the window. |
| Controller (Steam Deck) | Right stick moves the highlight (it starts on a button, never in the search box), A presses, B closes, left stick walks. |

## 8. Later steps (not in CRAFT-14a)

- 14b: sort (skill, name, value), group by material owned, "make until out", a batch progress strip in the window, Make last
  from the hotbar; an Inscription view by circle.
- Item art per material in rows and the outcome card (CRAFT-15 asset list).
- Online preview check against the server's own roll in a two-client browser run (CRAFT-20).

## 9. Tests

`tests/craft-ui-smoke/run.py` (CI job `craft-ui`): desktop 1440 × 900 (two panes, outcome equals `SF.craftOutputs`, odds equal
`SF.craftPlan`, tool uses, maker's mark, catalogue search incl. Inscription, favourites and reload, Ready, Make and last made,
HUD clear, WASD), phone 844 × 390 and 390 × 844 (one pane, Back, finger-sized Make, search), Steam Deck 1280 × 800 with its
controller (Handheld one pane clear of the HUD, right stick, A on a row and on Make, left stick walks, B closes; Normal size
two panes clear of the HUD). The older suites keep their crafting checks (`equipment-smoke`, `backpack-smoke/panels.py`,
`stability-smoke/audit068.py`, `abeerdoom-smoke`).
