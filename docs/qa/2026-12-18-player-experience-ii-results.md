# Player experience QA II (PR #690): reproduction and fixes

Report: `docs/qa/2026-12-18-player-experience-ii.md` on branch `qa/player-experience-ii-2026-12-18` (PR #690), findings QA-11 to QA-18.

## How this was checked

- Reproduced in Chrome (Playwright, 1440 x 900) on `main` at v0.321 and on the controls line it is waiting to merge (#701 and #703, which
  rewrite targeting, the action bar and the slot chooser). All eight reproduced on both, except QA-17 on the controls line, which already
  showed each slot's contents and logged "(it was ...)", with no Undo.
- This branch is stacked on #703 (`claude/project-thread-1d3658`), because the fixes touch the same code. It lands after #701 and #703.
- New browser test `tests/keys-smoke/qa690.py` (run by `tests/keys-smoke/run.py`) plays every finding with the player's own input: real key
  presses, mouse clicks, hovers and double clicks, touch taps in an 844 x 390 phone context, and a stand-in standard gamepad. The page's
  state is read only to check results. It passes on this build. On the build before the fixes, 10 checks fail and the slot check stops.
- No real phone, Steam Deck or controller hardware was used. Online play was not run against a server. Online, Escape calls the same
  cancel (`owCancelCast`), and the new targeting filter reads the same `ONW.remotes`.

## Findings

| # | Verdict | Fix |
|---|---|---|
| QA-11 Escape with the backpack open left the spell held | Defect, fixed | Escape lets go of the spell first, as in the classic client. That covers a held spell, a spell still being prepared, and a skill or throw waiting for its target. Then it closes the popup, then the window. A text field keeps Escape. The controller's B goes the same way. On a phone, the Cancel chip still sits above the backpack. Cancel costs the same as before. (`src/hud-ui.js` `escTargeting`) |
| QA-12 Speech bubbles overlapped names and each other | Defect, fixed | The bubble is now part of the label's box in the overhead layout, so bubbles and names step out of each other's way. The step limit went from 6 to 10. (`src/game.js` `npOverlay`) |
| QA-13 Someone's paper doll covered the minimap | Defect, fixed | It opens just below the minimap and menu button when its usual place would cover them. A place the player chose still wins. (`src/paperdoll.js` `pdPlace`) |
| QA-14 "0.0 each" after a split | Defect, fixed | The "each" weight comes from the item itself (`SF.unitWt`), with as many decimals as it needs: bandages read 0.05 for 1, 19, 20 or 100. (`src/equipment-ui.js` `fUnitW`) |
| QA-15 Target card said Pilgrim, paper doll said Villager | Defect, fixed | The doll names and titles a townsperson the same way as the target card: "Rosamund Thorne", "Pilgrim". The clothing family is no longer shown as a title. (`src/paperdoll.js` `pdCharOf`) |
| QA-16 Next target ignored every person | Design call taken | Q stays Next hostile, the classic rule from the controls programme, and is now labelled that way everywhere. New: **Next person** (Shift+E: townsfolk, guards, merchants, adventurers, your hireling and, online, other players), Previous person and Next anyone (unbound). All three can go on keys, the bar and the pad. On the controller, holding LB and pushing the right stick picks the person that way, like RB for hostiles. Q with no hostile near says "Shift+E picks the people near you." |
| QA-17 An occupied slot was overwritten silently | Usability, changed | The slot sheet marks each slot "replace", "already here" or "empty". A filled slot is replaced at once, with no confirmation. The sheet then says what it replaced and offers Undo and Done. Escape closes only the sheet. |
| QA-18 The backpack search stayed after closing | Usability, changed | Closing the backpack clears the search words; the Show filter stays, since its chip is always lit. A narrowed view says "Showing N of M stacks". An empty result says how many stacks are hidden and by what. Both offer **Show everything**. |

## Other suites run on this build

- `tests/gamepad-smoke/run.py`: pass. `tests/keys-smoke/run.py` (every controls suite plus qa690): one online pad check in `integration.py` failed while it ran alongside the gamepad suite on this small machine. Run on its own, `integration.py` passes, on this build and on the build before. `qa690.py` passed twice more on its own after a fizzle-tolerant retry was added to its prepare check.
- `tests/paperdoll-smoke`, `tests/nameplate-smoke`, `tests/equipment-smoke`, `tests/check-build.py`: pass. One nameplate check now leaves the
  bubble's height out when it measures the name's height.
- `tests/ui-smoke`: two phone target-frame checks fail. They fail the same way on the build before these changes.
- `docs/controls/ACTION_COVERAGE.md` regenerated (181 actions).
