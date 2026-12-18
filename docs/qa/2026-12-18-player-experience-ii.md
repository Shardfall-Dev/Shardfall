# Player experience QA — second independent pass (2026-12-18)

## Scope and evidence
Baseline main ab752e27ebd4cd649a3b30eecf5bf376a3194f87, generated browser build v0.321. Local offline Chromium 1440x900; fresh Tamer, Mage and Blacksmith characters via normal creation. Real mouse/keyboard input; read-only game-state inspection used to corroborate results, no GM commands or game-state injection. This is a player-style automated interactive pass, not human testing or live multiplayer. External audio/some sprite sheets unavailable locally; don't infer asset faults from that. Excludes ten already reported findings in first pass.

## Findings (new)
### QA-11 — High — Escape fails to cancel held spell when backpack open
Mage: press 2 (default Lesser Mend), wait until held (log says "Esc lets it go"), B to open backpack, Escape once. Backpack closes but P.held.sp.id remains magery.04; screenshot shows 27.7 s remaining and Cancel. Escape again clears held spell and logs "You let Lesser Mend go unreleased." Reproduced on two fresh runs. Risk: player who intended to cancel may release on next world click. Explicit cancel button is available. Decide priority: when held spell/target cursor active Escape should cancel it first, or make stacked Escape behavior explicit. Test with other windows, popups, ground-target and harmful spells. Do not waive resource consumption rules. 
### QA-12 — Medium — Overlapping NPC speech/nameplates
At fresh Abeerdoom spawn among Rosamund, Rowan, Nessa, Gwendal and others, multiple speech bubbles overlap each other and several names. Observed visually, not just inferred. Stagger/offset collision-aware bubbles; prioritize selected NPC and keep text readable at differently zoomed viewports.
### QA-13 — Medium — NPC paperdoll covers minimap
Double-click nearby NPC Rosamund Thorne, pilgrim. NPC portrait panel begins at y72 to ~577; minimap occupies y8–99 at 1440×900. Its bottom portion is visibly covered. This is NPC inspect panel, not the previously reported personal paperdoll issue. Enforce safe areas and sensible movable windows.
### QA-14 — Medium — Unit weight changes after stack split
Tamer backpack, click 20 bandages; tooltip shows "1.0 (0.1 each)". Split 1, inspect remaining 19: "1.0 (0.0 each)". Quantities 19+1 and merge back to 20 verified. Generated build tipLines/f1w uses rounded stack-weight division. Display unit weight directly from authoritative definition at suitable precision, not rounded stack totals. Regression: identical unit weight for 1, 2, 19, 20, 100; gold/reagents too. No actual weight or item-loss exploit proven.
### QA-15 — Medium — NPC identity inconsistent
Select Rosamund Thorne: target card Pilgrim (2 m). Double-click: title Rosamund Thorne, pilgrim, portrait subtitle Villager. If Villager is generic class and Pilgrim occupation, label these as such; otherwise unify role identity. Evidence same screen, no asset assumptions.
### QA-16 — Medium / design decision — Next target ignores all NPCs
Fresh Tamer at spawn, press Q among nearby humans. No selection, journal "No creatures in sight." E successfully selected/interacted with nearby NPC. ACT.cycle explicitly only filters kind==='mon'. If deliberately monster-only, relabel as Next creature/enemy and add independent next NPC/friendly/all-target commands. Allow configurable targeting filters and controllers. Verify PvP player targeting on online build; not tested here.
### QA-17 — Low / usability — Silent occupied hotbar overwrite
Mage spellbook P, assign Lesser Mend to slot 3 previously assigned Arcane Arrow. Single click replaces existing spell; no overwrite preview/confirmation. A duplicate Lesser Mend in slots 2 and 3 is valid state. Show existing binding/icon and allow explicit replacement/undo/clear without needless confirmation loops. The assignment persisted on reload (PASS).
### QA-18 — Low / usability — Persistent backpack search
Enter "nothinggg" in backpack search: Nothing matches. Close and reopen backpack: search persists and inventory appears empty. Search itself works. Provide obvious reset/clear filter and distinguish empty inventory from filtered inventory; consider intended persistence.

## Positive controls
- Bandage split 20 -> 19+1 and merge back to 20.
- Mage Lesser Mend transitions into held state; second Escape cancels.
- Hotbar edits survived ordinary reload + Continue as Spelltaster, including latest immediate assignment.
- Dropping one split garlic reagent created a ground pile; E opened loot with Take/Take all. Actual recovery not tested.
- Blacksmith walked from spawn toward Exchange Hall using right-mouse input; blocked at building wall and E returned Nothing to interact with here. No wall interaction bypass verified. Did not complete purchase or crafting; do not imply those are passed.

## Handoff
Reproduce each from a fresh normal character against latest main and fix only confirmed behavior; make QA-16–18 explicit product decisions. Add real browser input regression tests, no debug-only direct state mutations. Check keyboard, touch and gamepad, especially spell cursor cancellation and overlapping windows. No gameplay code changed by QA. Live multiplayer, remote assets, full shop/crafting and PvP were not validated.
