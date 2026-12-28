# Independent gameplay regression audit — v0.356
Date: 2026-12-27. Baseline: main @ 749215745f969ce45426e918d95f071f18e13115 (The Stolen Letter).
Scope: new-player gameplay, first real quest, controls, reward persistence, retention telemetry. No gameplay source changes, no production deployment or account changes.

## Evidence and limits
- Fresh sparse checkout pinned to the above SHA, reviewed README, AGENTS, changed client/server code and design documents. Compared v0.354..v0.356: 3 commits.
- Ran `node tests/combat.test.js Shardfall_v0.356.html`: 84 ok lines, ALL PASS; `node tests/equipment.test.js Shardfall_v0.356.html`: 160 ok lines, ALL PASS; online-buttons.test.js: 16 passing tests. Initial Node invocation lacked explicit current build filenames; corrected and reran.
- Attempted both `tests/world-smoke/newcomer_play.py` and `tests/world-smoke/stolen_letter.py` against current built HTML; infrastructure failure before game loaded: /usr/bin/chromium points to missing /usr/lib/chromium/chromium. No browser runtime outcome, no real-player simulation, no full server integration claim.
- Ran Node 24 isolated diagnostic using exact selected source functions and real shared item rules, with controlled context. Eight distinct problematic observations below. Fixtures/stubs are explicit in tools/qa/v0356-edge-probes.cjs; they are not browser or websocket E2E proof. Some findings share a control-guidance subsystem; do not inflate as unrelated regressions.
- No actual retention analytics were supplied; no claim about real reason people quit.

## P1 — gameplay / progression
### QA356-01 — Mage directed to an unusable spell
src/newtips.js:20-33, 44-53. tipSpell computes readiness, but newFight ignores it; after newTip falls through for an exhausted, unarmed mage it again advertises the same spell.
Probe: zero mana, known Arcane Arrow on bar, Magery 50 vs weapon skill 0: ready=false; "Press Q to pick one, then 1 for Arcane Arrow, and 1 again to throw it."
Expected: truthful guidance for insufficient mana/reagents; use usable spell, meditate/recover or explicitly switch to damage fallback. No automatic weapon swap or forced action.
Tests: zero mana, missing reagent, another ready direct spell, held spell, recovery and custom bind across keyboard/touch/controller.

### QA356-02 — First-time legacy controller mage instructed to melee
src/newtips.js:12, 24-31; src/gamepad.js:23-30; src/keys.js:200. Legacy tipBtn returns empty fallback for spell/slot; legacy pad actually uses vis:1/2/3 and active hotbar page.
Probe: qualified mage with spell on bar, legacy layout => key="", "Press X and walk up to one: you strike by yourself."
Expected: resolve the currently visible legacy slot and name its real D-pad direction, or explain how to open spellbook/change page. Don't advertise a spell in an off-page slot. Verify touch and mouse still work.

### QA356-03 — Crafting/support controller set or custom unbound controls produce blank instructions
src/newtips.js:12, 26-31; src/padlayers.js:25-43, 317-322. Default support/crafting layouts lack act:arm, and arbitrary imported profiles can omit other actions.
Probe: layered pad with no Attack binding => "Press  and walk up to one: you strike by yourself."
Expected: resolve a usable binding, suggest switching to Combat set or opening Abilities/Controls, handle unbound interact/aid/cycle/target/slot too. Do not silently restore custom bindings. Test all default sets and cleared/rebound profile.

### QA356-04 — Online owed opening rewards do not retry after capacity improves without item-count change
src/online.js:1670-1674. Retry fingerprint is only item count and sum of quantities, ignoring item identity, weight and equipment-derived capacity.
Probe with real SF.fitQty: pending RM1, sword in bag can't fit leather cap; replace with dagger (same count/qty; increment pack.ver), cap now fits. After 3 and 10 seconds, no claim intents. before=0, after=1, sends=[].
Expected: bounded retry based on full ability-to-fit transition / inventory revision plus relevant capacity, not item counts alone. Keep manual Claim working and never duplicate reward. Include server refusal, reload/reconnect, encumbrance/equipment swaps and stale timer behavior. Prefer authoritative server state where practical.

### QA356-05 — Sealed royal letter can be banked and recovered again
src/game.js:4739, 5752-5754; server/src/world/economy.ts:231-234; server/src/world/quests.ts:352-361; src/rules.js:500, 574-590. Both bank deposit paths transfer the item without rejecting quest-bound letter. Recovery checks backpack only.
Probe real shared SF.transfer: pack=0, bank=1; invoked actual extracted server more/currentStep/grantAll functions with active LT1 step 1 fixture => success, pack=1, bank=1.
Impact: violates one-letter invariant; not evidence of duplicate gold payout. Need inspect all storage surfaces (bank, loadout, pack animal, ship, ground, housing, trade, vendor, crafting, migration) for this item. Choose explicit quest-bound storage policy, reject invalid moves client and server, reconcile existing duplicates safely, permit recovery only when no valid letter remains; never remove a properly kept opened letter. Test bank deposit/withdraw, repeated recovery, alternate endings and reconnect.

### QA356-06 — Sell/keep ending invisible to the first-errand retention milestone
server/src/world/world.ts:9190-9204 (quest counter completion branch; locate by `cmd.act === 'claim' && GH.active(a.gh)`). The three endings are successful quest completions, but only claim enters onNewcomer milestone branch.
Probe exact extracted branch with first completed non-auto LT1: claim => [[test,errand]], sell => [], keep => [].
Expected: all valid final endings count once per relevant newcomer; no double counting or reopening; keep the existing day privacy rules. Test sold, kept, returned, rejected/repeated command, and subsequent other quest. Do not infer measured churn from this missing instrumentation.

### QA356-07 — Mage's first target may be a harmless animal instead of own quest foe
src/targeting.js:48-99,112; src/keys.js:209,227; src/game.js:801; src/newtips.js:26-31. Attack preference was improved, but Q uses nearest-first hostile list and every non-owned mon is classified hostile. Mage guidance tells user Q, then spell twice.
Probe: healthy brown hare 1m away, letter thief 3m away, both visible: first Q selects brown hare.
Expected: initial newcomer quest focus prioritises visible relevant foe, or guidance requires explicitly selecting it and confirms it; deliberate cycling should remain useful for other targets. No broad changes to target classes without checking design. Test user selection, multiple hunters, hare nearer than thief, rats, LoS and no visible quest foe.

## P2 — clarity / multiplayer
### QA356-08 — Quest objective can point to another thief corpse or a corpse with no letter
src/game.js:5582, 5001; src/online.js:2596-2608. thiefBody picks nearest named full corpse, no ownership/letter availability. Online remains initially expose only full (not contents); ownership label in isolated probe is diagnostic only.
Probe: two matching full corpses, foreign fixture 1m away, relevant fixture 5m away => nearest foreign fixture chosen. Source also accepts a nonempty corpse containing only ordinary loot. A full multi-client repro is still required.
Expected: use an authoritative per-character quest loot indicator or relevant corpse ID; if letter is no longer available, lead to Hale's recovery option. Do not disclose private contents of someone else's corpse. Test two players, theft, partial loot, decay/restart, recovery, empty letter body with remaining ordinary loot.

## Next real-play / server integration acceptance
1. Clean online guests on desktop, touch and Steam Deck/controller; sword, mage, smith, archer, tamer. No GM shortcuts during end-to-end sessions. Start at character creation and finish first quest, RM2, king, LT1 and trade-specific quest.
2. Test with 2+ recruits simultaneously around LT1; one without quest, one with active quest, one with completed quest. Kill/loot attempts, alternate routes, loss/recovery, multi-client quest UI. Existing design allows shared drill kills; do not presume private instances.
3. Reproduce each issue on isolated local/staging server; add regression tests to appropriate existing suites. Correctness first, then polish. Re-run existing browser scripts using available real Chromium and server quest tests with exported server data; report actual results.
4. Verify first session after all changes. Run scripted path with input only: avoid state setters except isolated test fixtures. Record time to first fight/loot/meaningful decision, refusals, deaths, and visible instructions. Do not claim real player retention from scripts.
5. Keep original sandbox direction, optional quest/choice, no new mandatory tutorials, no free gold inflation, no silent changes to controller layouts, no production deployment in this branch.
6. Assign version at merge queue; follow CLAUDE.md workflow. Fixes on their own branch; stop at green CI. Attach specific tests, reproduction and severity to each issue. Do not rewrite entire systems to fix a local problem.

## Reproduction command
`node tools/qa/v0356-edge-probes.cjs` (Node 24; diagnostic intentionally reports baseline problematic observations, not fixed-behavior assertions).

## What became of each finding (PR of 2026-12-27, not yet merged or deployed when written)
All eight were still in main and were reproduced first. The probe script stays as the record of v0.356; it reads the old source shapes and is not a test.

| Finding | Change | Held by |
| --- | --- | --- |
| QA356-01 | `tipSpell` knows mana, reagents and the book, prefers a ready spell | `tests/world-smoke/guidance.py` |
| QA356-02 | `tipPadBtn` reads the Legacy table; a slot out of the D-pad's reach is said to be | same, presses what the line says |
| QA356-03 | Layered: set in play, held bumpers, other sets named, a missing control named | same, all three sets and cleared bindings |
| QA356-04 | the page asks again when weight or room changed (`owedSig`), and after a lost answer | same, offline and online |
| QA356-05 | `trade: false` things go into no bank or hold; spares set aside at load | same, `tests/server/unit/quests.test.ts`, `tests/server/stolen-letter.test.ts` |
| QA356-06 | every ending counts once | `tests/server/unit/quests.test.ts` |
| QA356-07 | first Next hostile prefers the errand's foe over a harmless animal | `guidance.py` |
| QA356-08 | the server tells only the killer which body holds the letter | unit and gateway tests, `guidance.py` |

Found on the way and fixed: a practice foe vanished in the middle of another player's fight when its owner finished; an archer was told to stay
beside the foe; the line about the cap hid how to talk to the king and to Hale.
Not tried: a real phone, a real controller, browsers other than Chromium.
