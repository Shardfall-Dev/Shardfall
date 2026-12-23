# Mobile and touch controls (controls stage C12)

Everything below was checked in an **emulated touch device in Chromium** (`tests/keys-smoke/mobile.py`: 667x375 and 844x390 phones, a 568x320 small phone, a 1024x768 tablet and the 1280x800 Steam Deck screen). **No real phone, tablet or Deck was used.** Screenshots: project files `controls-c12/`.

## The bar on a phone or tablet
- A touch screen, or any screen the single row would not fit on, gets **two rows of six** slots, each at least 44 px, with the Bind keys and Profile tabs above. Computers keep the one row, unchanged.
- **A phone held sideways (screen under 520 px tall) folds the bar to one row of six** when that row, the Last / Target / Self strip beside it and a **7–12** button fit at full size (844×390 and wider). The button shows the other six slots; a slot waiting for a target or being picked brings its six forward; keys 7 to = work whichever six show. This keeps the bar, its tabs and the strip about 100 px below the player instead of just under their feet (owner QA 2026-12-18). A 667 or 568 px phone has no room and keeps two rows.
- **The Pets window** first opens clear of the bar, its tabs and the strip: shorter (the pet list scrolls) and, on a phone, in the free place that covers least of the HUD (usually over the player frame on the left). Where you drag it is kept.
- **With a controller on a phone**, the Say button moves off the left diamond to just inside it, above the bar's tabs, and the log ends above it.
- The bar stays between the Say button and the Attack / Sprint / War cluster; when a controller is in use it stays between the two diamonds. It also stays below the player frame and inside the safe-area insets (`env(safe-area-inset-*)`). Dragging the grip or stepping the scale cannot park it over those; scale steps below 100 % do nothing on a phone (slots stay 44 px).
- **Known limit:** on a 568 px wide phone there is no room for 44 px slots between Say and the Attack cluster; slots shrink to about 38 px there.
- The lock setting hides the grip and stops touch drags.
- The log is shortened above the bar (and above a controller's badges) so nothing runs under them.

## Touch actions
| Gesture | Result |
|---|---|
| Tap a slot | runs it once |
| Long press a slot (about half a second) | the searchable picker; the lifted finger fires nothing |
| Drag a slot onto another | swaps them (never also fires); drop outside the bar clears it; locked bar ignores drags |
| Drag a skill square onto a slot | writes the shortcut; the square drags at once, without a hold |
| Hold a spell, skill row, pet command or Actions-list row until the sheet opens, then move | the sheet goes away and the finger carries the action to any slot of any bar |
| Drag a backpack or worn item (hold first in the grid view) onto a slot | a shortcut to it; while anything is carried the bars stand in front of the windows, which turn see-through |
| Long press a spell, skill, backpack item, pet command or Actions-list row | the **Add to bar** sheet: twelve slots of 44 px; choosing one writes a shortcut only |
| **Last / Target / Self** strip above the bar | `tgt:last`, `tgt:current`, `tgt:self` (the same resolver and server checks as keys) |
| Quick Bind: tap an action | picks it. A touch screen has no key to press, so the strip says so and offers **Add to bar**. Attach a keyboard or controller to bind keys |

The older "Slot / Assign to slot" buttons and the spellbook long press now open the same twelve-slot sheet.

## Keyboard on the phone
`--kbd` holds the on-screen keyboard's height (from `visualViewport`). A window with a field shrinks above it, so the Controls search stays in view. An external keyboard runs the bar as usual and typing in the chat never fires a binding.

## Not done here
- Window dragging by touch (`winFree`, PR #682) is not in this branch; check the windows once it lands.
- Real-device checks: iOS Safari keyboard resize, notch safe areas, share-sheet export.
