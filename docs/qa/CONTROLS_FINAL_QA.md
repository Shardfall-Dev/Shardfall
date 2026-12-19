# Controls overhaul: final QA (stage C13), 2026-12-18

Plan: `docs/design/CONTROLS_PROGRAMME.md`. Tracker: issue #665. Audit and owner brief: `docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md`
(branch `audit/input-action-bar-20261217`).

**Verdict: ready to merge as one line, with the gaps listed at the end.** Every suite named in the brief passes on the integrated
build, the audit's nine bugs are fixed in both modes, and every acceptance row has evidence. None of the gaps blocks a merge. Three
of them need a real device, and two are layout choices for the owner.

## Simulated, not hardware

Nothing here was tested on a real controller, phone, tablet or Steam Deck, or against a real server with two clients.

- **Browser:** the real built page in headless Chrome, driven by key, mouse, touch and gamepad events (a stand-in `navigator.getGamepads`).
- **Phone and Deck:** Playwright emulation (`is_mobile`, `has_touch`, the screen size).
- **Online:** a stand-in session. The page's socket is replaced, so each test sees which command the page sends but no server answers.
- **Server rules:** the server unit tests below.

## The integrated build

Branch `claude/project-thread-iouyab`. It is the C12 branch (#697), which already holds #666 → #673 → #674 → #675 → #680 → #683 →
#687. Merged into it, in this order:

1. #673's branch, which brings `main` and the los-smoke wording fix;
2. #688 (C14 Pets window);
3. #692 (walk and talk with windows open, QA UX-05/06/10, two keys walking along the tile grid, no harmful spell on a tap at your
   own feet), including its latest commit;
4. #693 (window layout on small screens, which carries #682, every window moves).

Conflicts were where the brief expected:

- the `build.sh` cat line: every new file kept, in stage order (`shared/petorders.js` after `shared/altars.js`; `src/petwin.js` after
  `src/profiles.js`, before `src/touchui.js`);
- the `tests/keys-smoke/run.py` list (the union of all of them);
- the README vNEXT sections (all kept).

`OW_PAGE_ACTS` and `CONTROLS_PROGRAMME.md` merged without conflict. The build was rebuilt under v0.321, the number on `main`.

## 1. Regression run (all on the integrated build, 2026-12-18)

| Suite | Result |
|---|---|
| `tests/check-build.py` | ALL PASS |
| `tests/keys-smoke/run.py` (input, targeting, actionbar, controls, catalog, quickbind, equipslots, profiles, mobile, petwin, windows, grid, integration) | 776 checks, all pass |
| `tests/gamepad-smoke/run.py` (with `layers.py`) | 110, all pass |
| `tests/controls-smoke/run.py` | 26, all pass |
| `tests/ui-shell-smoke/run.py` | 88, all pass after a test fix (below) |
| `tests/layout-smoke/run.py` | 163, all pass |
| `tests/los-smoke/run.py` | 46, all pass after a test fix (below) |
| `tests/stability-smoke/audit068.py` | 44, all pass |
| `tests/magery-smoke/run.py` | ALL PASS |
| `tests/pet-smoke/run.py` | 78, all pass |
| `tests/combat-smoke/playtest.py` | pass |
| `tests/craft-ui-smoke/run.py` | 48, all pass |
| `tests/paperdoll-smoke/run.py` | 68, all pass on the second run; see below |
| `tests/housing-smoke/run.py` | 114, all pass (the known lit-piece flake did not show) |
| `tests/skills-smoke/run.py` | 64, all pass (the stealing check is fixed on `main` by #679) |
| `tests/equipment-smoke/run.py` | 103, all pass |
| Server unit tests: `pet*`, `pvp-pets`, `ai-nav-pets`, `protocol`, `use`, `use-b` (hotbar and `setHotbar`) | 79 tests, 0 fail |

What was found and fixed:

- **Two suites broke on the integrated build.** `ui-shell-smoke` (the phone part) and `los-smoke` (the phone part) tapped the world
  at a spot that C12's two-row phone action bar now covers (the `Profile:` tab and slot 2). Both are test fixes:
  - `ui-shell` taps a free world spot;
  - `los` hides the bar during its phone run, since it tests line of sight, not the HUD.

  Neither suite was run on C12's branch.
- **Paperdoll flaked once.** "female: valorite plate leans blue" failed on the first run, passed on the second, and the same check
  could not be compared on `main` in this container (that run never launched its browser). It is a colour sample, not controls code.

## 2. The audit's nine bugs, rechecked

Probe for each one:

- **Offline:** the real page.
- **Online:** the stand-in session.

Tests:

- **`input.py`:** C1's probes.
- **`integration.py`:** C13's probes for the mode C1 did not cover.

| # | Audit finding | Repro | Offline | Online |
|---|---|---|---|---|
| 1 | G / T / F / Q do nothing online | Bind a spell to G and Animal Taming to T, then press G, T, F and Q | pass: each reaches its action once (`integration.py`) | pass: one `cast prep`, one `pet tame`, one `item use`, and Q selects (`input.py`) |
| 2 | Only 9 of 12 hotbar slots survive online | Fill 12 slots, then sync | pass: 12 positions | pass: the sync carries all 12 |
| 3 | Hold W, press and release Up: walking stops | Hold W and Up, then let Up go | pass | pass: move commands keep going, and stop when both are released |
| 4 | A slot key with a repeat runs twice offline | Key 1 down, four repeats, up | pass: one intent | pass: one intent, at most one command |
| 5 | Space has no repeat guard | Space down, three repeats, up | pass: one arm intent | pass: one arm intent |
| 6 | Shift+G resolves as G | Bind G and Shift+G to different actions | pass | pass (Shift+G is Target self, not G) |
| 7 | Ctrl / Alt chords rejected | Bind Ctrl+Alt+M (Ctrl+Alt+H online) | pass; Ctrl+W (browser) and Shift+W (running) refused | pass |
| 8 | The controller sends pretend key presses | Y, Y, RT, D-pad down on the Legacy layout; count untrusted keydowns | pass: one intent each, 0 synthetic keys | pass: D-pad down sends one `item use`, 0 synthetic keys |
| 9 | Bandage other picks the nearest stranger online | Nobody selected, a stranger 0.6 m away, slot "Bandage other" | pass: no stranger is bandaged | pass: nothing sent |

The audit's other row ("no equipment or smithing shortcut") is covered by C6 and C7. The catalogue has `act:craft_<skill>` and
`act:smelt`, and equipment shortcuts are tested by `catalog.py` and `equipslots.py`.

## 3. Owner brief acceptance matrix

| Stage | Requirement | Evidence (test run on the integrated build unless said) | Result |
|---|---|---|---|
| C1 | One resolver, one press = one intent, 12 positions, online never runs offline rules | `input.py` (29), `integration.py` online sweep: all 163 catalogue actions run online and none changes pack, gold, health, mana, stamina, skills, pets, gear or hiding without the server | pass |
| C2 | Rebindable walking and running, two keys a direction, never stuck (blur, chat, unplug) | `controls.py`, `input.py`, `integration.py` (no walking while typing in the Controls search) | pass |
| C3 | Controls panel: search, first and second key, Replace / Cancel, reset | `controls.py`, screenshot 02 | pass |
| C4 | Quick Bind from bar, spellbook, skills, bag, pets, list; Save / Cancel / Undo; conflicts | `quickbind.py`, `integration.py` (Quick Bind on the Pets window's Guard), screenshot 03 | pass |
| C5 | 12-slot bar, drag / swap / lock / scale / picker; **position binds vs direct binds** | `actionbar.py`, `quickbind.py` ("replacing the spell in the slot leaves U bound to the spell"), screenshot 01 | pass |
| C6 | Every action reachable by key and bar; coverage matrix | `catalog.py`; `docs/controls/ACTION_COVERAGE.md` regenerated on this build: 178 actions, no change | pass |
| C7 | Equipment by exact instance; stale items never swap to another | `equipslots.py`, `profiles.py` (two identical swords leave the entry empty) | pass |
| C8 | Classic targeting, separate histories, cycling never attacks | `targeting.py`, `los.py` (Q wording) | pass |
| C9 | **Last Target precast never retargets** (hidden, out of range, despawned, id reused) | `targeting.py` offline and online (one `cast release` at A, B stays selected), screenshot 04 | pass |
| C10 | **3 sets × 28 pad positions**, layers, bumper chords, Legacy kept | `gamepad-smoke` (`layers.py`), screenshot 05 | pass (emulated pad) |
| C11 | **Profiles never export secrets or ids**; preview first; bad files change nothing | `profiles.py` (scan for ref / uid / sid / char id / password / token), `integration.py` (an export with pet keys carries no name or ids and imports back), screenshot 06 | pass |
| C12 | Phone bar 44 px, long-press picker, touch drag, target strip, search above the keyboard | `mobile.py` (emulated 667×375, 844×390, tablet, 1280×800) | pass (emulated); see gaps 1 and 2 |
| C14 | **Pets window usable by keyboard, mouse and controller**; Guard / Stop offline and on the server | `petwin.py`, `pet-orders.test.ts`, `integration.py` (walk with it open, Quick Bind, profile round trip), screenshot 07 | pass |
| all | **Every action reachable by key, bar, Quick Bind, controller and touch** | catalogue to key list / bar picker / pad picker in `catalog.py` and `petwin.py`; touch Add to bar in `mobile.py` | pass |
| all | **No clickable weapon abilities, no rotations** | `integration.py`: no catalogue, bar or pad entry is a weapon proc, macro, combo or rotation | pass |
| all | **Online always asks the server** | `integration.py` online sweep, and every stage's own online checks | pass (stand-in) |
| all | No two default keys clash | `integration.py` across C1–C14 | pass |
| #692 | Two keys together walk straight along the tile grid (W+D north, S+A south, W+A west, S+D east) | `grid.py` offline (with the West Bank doorway), `integration.py` online (the stand-in walks with the game's own movement and collision) | pass |
| #692 | A held harmful spell never takes a tap at your own feet; a mend still does | `magery-smoke` offline, `integration.py` online (Arcane Arrow: nothing sent, still held, "needs a living target"; Lesser Mend: one release) | pass |
| C5 | Slot art: no lettered disc where an item picture exists | `integration.py`: Bandage other and Bandage yourself show the bandage, Smelt ore and the crafting actions show their item (the bar ignored the catalogue's item pictures; fixed, the controller diamonds already used them) | pass; 78 actions still lettered, gap 7 |

## 4. Screenshots

The project files folder `controls-c13/` holds 21 PNGs: 7 subjects at 3 sizes.

- **Subjects:**
  1. the action bar;
  2. the Controls panel;
  3. a Quick Bind conflict;
  4. a held spell with the Current / Last indicator;
  5. the controller layer HUD with LT held;
  6. the profiles import preview;
  7. the Pets window.
- **Sizes:**
  - `desktop_1920x1080`;
  - `deck_1280x800`;
  - `phone_844x390` (at 2× pixels).

They were made with the throwaway script described in the rerun section.

## 5. Gaps (none blocks a merge)

_Update 2026-12-18 (owner: "do ludo"): gaps 1–3 and the lettered actions (C5, 78 then 80) are closed in the follow-up PR: a folded one-row phone bar, the Pets window's first place, Say beside the diamond, and 46 Ludo paintings plus item icons for every action (`tests/keys-smoke/icons.py`, `mobile.py`)._

1. **The phone bar covers part of the world** (C12, layout call for the owner). On an 844×390 screen, the two-row bar, its `Bind keys`
   / `Profile:` tabs and the Last / Target / Self strip take the lower middle of the screen. A creature 3–6 steps south-east of you
   is under them and cannot be tapped. Two suites had to tap elsewhere. Options:
   - keep it;
   - let the bar fold to one row;
   - make the tabs smaller.
2. **On a phone, the Pets window covers the right half of the bar** (C14 with C12). With two pets it is taller than the 390 px
   screen and sits over the bar and the target strip (screenshot 07, phone). It moves by its title bar, but its first place does not
   avoid the bar the way #693 places the other windows.
3. **On a phone with a controller, the left diamond covers the Say button** (C10 with C12; screenshot 05, phone).
4. **The C5 action bar has no README section and no `docs/controls/` page.** The wiki now describes it (this PR).
5. **Hardware still untried:**
   - a real controller and the Steam Deck in Game Mode;
   - a real phone (safe areas, on-screen keyboard, share sheet for import);
   - a real server with two characters (slots 10–12 after reconnect, the profile on an alt).
6. **Open from earlier stages:**
   - The server sends a food item's `poison` to its holder untasted (C7 note; pre-existing).
7. **78 bar actions still show letters, not pictures:**
   - skills such as Hiding, Tracking, Animal Taming and Stealing;
   - targeting commands;
   - pet orders;
   - windows.

   C13 gave the bandage, crafting and smelting actions their item's icon at no cost. Real icons for the rest need a priced Ludo card
   that the owner approves. `integration.py` prints the list.

## 6. Rerun everything

```sh
./build.sh 0.321    # the number main has now
python3 tests/check-build.py
export CHROME=/usr/bin/google-chrome; G=Shardfall_v0.321.html
python3 tests/keys-smoke/run.py $G             # includes integration.py (C13's own checks)
python3 tests/gamepad-smoke/run.py $G
python3 tests/controls-smoke/run.py $G
python3 tests/ui-shell-smoke/run.py $G
python3 tests/layout-smoke/run.py $G
python3 tests/los-smoke/run.py $G
python3 tests/stability-smoke/audit068.py $G
python3 tests/magery-smoke/run.py $G
python3 tests/pet-smoke/run.py $G
python3 tests/combat-smoke/playtest.py $G
python3 tests/craft-ui-smoke/run.py $G
python3 tests/paperdoll-smoke/run.py $G
python3 tests/housing-smoke/run.py $G
python3 tests/skills-smoke/run.py $G
python3 tests/equipment-smoke/run.py $G
node --import tsx --test tests/server/unit/pet*.test.ts tests/server/unit/pvp-pets.test.ts tests/server/unit/ai-nav-pets.test.ts \
  tests/server/unit/protocol.test.ts tests/server/unit/use.test.ts tests/server/unit/use-b.test.ts
python3 tools/controls/action_coverage.py $G   # the matrix must not change
node tools/wiki/build_wiki.js
```

Suites that read `CHROME` need it set; the Playwright pip package has no browser of its own here.

The screenshots came from a throwaway script that is not in the repository. It opens each size, makes a mage, fills the bar,
opens each window and saves a PNG.

## Owner summary (plain words)

**What changed for players**

- **The action bar:** twelve slots at the bottom on 1 to 0, - and =. Drag anything onto it, including a weapon (that very weapon).
- **Keys:** every key can be changed, with a first and a second key for every action, Shift / Ctrl / Alt combinations and mouse side
  buttons. **Quick Bind** sets keys by hovering an action and pressing the key.
- **Old-school targeting:** Q next target, T release on the selection, G release on your last target (never on someone else),
  Shift+G yourself.
- **The controller:** two diamonds, with LT / RT / both for 84 positions, and the old layout still selectable.
- **Profiles:** save your whole setup, and move it to another device by TXT, JSON or copy and paste.
- **The Pets window:** Shift+P, with Guard and Stop orders.
- **Phones:** a two-row bar, long press to add things to it, and a Last / Target / Self strip.
- **Windows:** every window moves, and you can walk with windows open.

**What to try first**

1. Open Options > Controls and press **Start Quick Bind**. Hover a spell in your spellbook and press a key.
2. Prepare a harmful spell on a creature and select another one. Then press **G**: it goes to the first one only.
3. Save a profile, export it as TXT, and import it on another device.

**What still needs your Deck and phone**

- On the Deck: the controller layers in Game Mode, and the bumper chords.
- On a phone held sideways: whether the bar covers too much of the screen (gap 1), the Pets window over the bar (gap 2), and
  importing a profile from the share sheet.
- On a real server with two characters: slots 10–12 after a reconnect, and a profile on an alt.
