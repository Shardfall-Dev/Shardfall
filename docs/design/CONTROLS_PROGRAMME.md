# Controls, targeting, action bars and gamepad: programme plan and tracker

Owner brief: Asmax, 2026-12-17 ("Master controls, targeting, action bars and gamepad overhaul"), launch requirement. Owner,
2026-12-17 22:01 Warsaw: the whole scope ships before launch, nothing is cut; launch may slip a week rather than ship without it.
Audit this builds on: `docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md` (branch `audit/input-action-bar-20261217`, commit
024cb7dc). The audit's sections 1–6 are the acceptance text for each stage below; the owner brief adds the 84-position controller
layout, TXT/JSON profiles and the classic targeting commands.

Rules that bind every stage (CLAUDE.md, docs/STANDING_DECISIONS.md): no pressed weapon abilities, cooldown bars for invented
cooldowns or rotations; precast holds about 30 s (`SF.MAGERY.HOLD`) and swings never cancel it; war mode only attacks from the
combat stance; Right mouse walks, Shift runs, `SF.MOVE_SCALE` stays the only pace; chat stays overhead only; the server decides
online (the page never runs an offline rule online); old saves keep loading; original art only (Ludo only after a priced batch is
approved; never draw limbs in code); every PR gets the `hold` label, the version is chosen at merge time, builders open the PR,
trigger CI once and stop.

## Architecture (stage C1, in `src/keys.js`)

- **Chord**: the key without what Shift does to it, after its modifiers in a fixed order: `g`, `shift+g`, `ctrl+alt+1`, `num4`,
  `f3`, `tab`, `' '`. `kbChord(e)` makes it from a key event (digits and punctuation by place, letters by letter).
- **Resolver** `inputResolve(e)`: chord → action id, or nothing (typing, chat, the main menu, house placement, a key being chosen,
  a full screen except the map key and Tab). A chosen binding beats any default. Shift with a chord that has no Shift binding runs
  the plain binding (Shift is the run key); a Shift binding wins alone. Ctrl and Alt chords match exactly.
- **Intent** `inputRun(id, source)`: one deliberate press is one call; repeats of a held key run nothing. Every intent is kept in
  `INPUT.trace` (`{ id, src, online, t }`, last 60) for tests and support.
- **Adapters**: `inputOffline(id)` runs the offline game's own function; `inputOnline(id)` runs only the server's commands from
  `src/online.js` (`owRunEntry` for hotbar-style entries, `owUse`, `owToggleArm`, `owInteractNear`, `castSlot` → `owCast`), and says
  "not available online yet" for anything else. A key, a controller button and a hotbar slot all end here.
- **Action ids**: `ui:<window>`, `act:<action or ability>`, `spell:<spell id>`, `slot:1`..`slot:12` (a hotbar position, whatever is
  in it), `vis:1`..`vis:3` (the slot shown in that place on the round bar now). Later stages add `tgt:*` (targeting), `eq:<ref>`
  (an exact item), `pad:*`. Position bindings (`slot:N`) and direct bindings (`spell:`, `act:`) are separate ids, so replacing the
  spell in slot 2 never moves the spell's own key.
- **Movement** (`src/game.js` `HELD`, `keyMove`): each physical key is tracked by its place (`e.code`); a direction is held while
  any of its keys is. Cleared on blur, hidden tab, a key being chosen, `resetInput`.
- **Hotbar**: 12 positions everywhere (`HOTBAR_SLOTS`, `hotbarFill`), four pages of three on the round bar until stage C5 replaces
  it. Online the page keeps all 12 the server holds (it kept 9 and the next sync cut the server's tail).

## Stages

| # | Stage (brief §) | Model | Depends on | Status |
|---|---|---|---|---|
| C1 | Input resolver, action adapters, the nine audit bugs, 12 hotbar positions (§2) | Opus medium | — | PR open (this thread) |
| C2 | Movement: rebindable directions and sprint, primary + secondary, toggle sprint, pad dead zones, RMB released outside the window, focus loss, controller unplug (§3) | Sonnet medium | C1 | PR open (C2+C3 thread) |
| C3 | Controls panel in Options: searchable categories, primary/secondary, mouse middle/side buttons, Replace/Cancel conflicts, reset category/all, search by key (§4) | Sonnet medium | C1 (with C2 in one thread) | PR open (C2+C3 thread) |
| C4 | Quick Bind (ElvUI hover-to-bind) from bar, spellbook, skills, bag, paper doll, pet commands, action catalogue; Save/Cancel/Undo; keyboard focus (§5) | Sonnet medium | C3, C5 | PR open (hold), `docs/controls/QUICK_BIND.md`, equipment targets wired by C10 (`qbHook`) |
| C5 | Bottom action bar: 12 slots, keys 1..0 - =, drag/drop/swap/lock/scale/position, picker, extra bars, slot states, touch long-press; legacy pages kept (§6) | Sonnet medium (UI) | C1 | PR open (hold), see C5 notes below |
| C6 | Action coverage: every skill, spell, usable item, profession, pet command, window as a registry entry with name, category, icon, target mode, availability reason, online adapter; coverage matrix (§7) | Opus medium (adapters) + Haiku (matrix) | C1 | PR open (thread "Make every action bindable and placeable") |
| C7 | Weapon and item switching by exact instance: hotbar entry for an owned item, server-validated, stale and missing handled, replenishing stacks (§8) | Opus medium + security review (items) | C5, C6 | PR open (hold), see C7 notes below |
| C8 | Classic targeting: next/prev/nearest hostile, friendly, creature, party, pet, self, current, last, last hostile/friendly, previous selection, set last, attack last hostile, cancel, clear; separate histories; legal and visibility checks (§9) | Opus medium | C1 | PR open with C9 (`src/targeting.js`) |
| C9 | Precast with Last Target / Target Current / Target Self, compatible cursors (bandage, taming, pet commands), prepared-spell indicator (§10) | Opus medium | C8 | PR open with C8 |
| C10 | Gamepad: two diamonds, LT / RT / LT+RT layers, 3 sets × 28 = 84 positions, bumper chords, hysteresis, controller quick bind, Legacy profile, controller navigation of every window, 1280×800 (§11–14) | Opus medium (input state) + Sonnet (HUD) | C1, C8, C9 | PR open (hold), `src/padlayers.js`, `docs/controls/GAMEPAD.md`, see C10 notes below |
| C11 | Profiles: create/save as/rename/duplicate/delete/switch/copy to character/restore; TXT and JSON export/import with preview and selective import; clipboard; sanitising; previous-setup recovery (§15–16, audit §5) | Opus medium (format, validation, migration) + Sonnet (manager UI) | C3, C5, C10 | PR open (hold), see C11 notes |
| C12 | Mobile and responsive: compact bar, touch assignment, adjustable position/scale, safe areas, external keyboard and controllers (§17) | Sonnet medium | C5 | PR open (stacked on C11) |
| C13 | Final QA: the seven scenarios in the browser, two-character local multiplayer, screenshots desktop / 1280×800 / phone, wiki and help pages, known limitations (§19, §21) | Opus medium (QA) + Sonnet (docs) | all | done: `docs/qa/CONTROLS_FINAL_QA.md` (integrated build, matrix, gaps); PR open (hold) |
| C14 | Pets window (Asmax 12-18): All Kill / Guard / Follow / Stay / Stop + per-pet rows and Release; act:pet_* bindable on keys, bar, Quick Bind and pad; new Guard and Stop orders offline and on the server (shared/petorders.js); docs/controls/PETS_WINDOW.md | Opus medium | C4, C6, C10 | PR open (hold) |

Code placement to keep parallel PRs apart: C8/C9 in a new `src/targeting.js` (plus the online release paths), C5 in a new
`src/actionbar.js`, C10 in `src/gamepad.js`, C11 in a new `src/profiles.js`; `src/keys.js` stays the resolver and is changed by
C2/C3 only. Add each new file to `build.sh` right after `src/keys.js`.

## NEXT FREE SLOT (start in this order; at most the project's 4 work threads)

1. **C8 + C9 targeting and precast** (Opus medium, one thread, branch stacked on C1).
2. **C5 bottom action bar** (Sonnet medium, stacked on C1). Icons: existing art first; a priced Ludo batch only after the owner
   approves it.
3. **C2 + C3 movement and the Controls panel** (Sonnet medium, stacked on C1).
4. **C6 coverage and adapters** (Opus medium; Haiku for the matrix rows).
5. C7 equipment identity (Opus medium, then security review).
6. C4 Quick Bind (Sonnet medium).
7. C10 gamepad layers (Opus medium, then Sonnet for the HUD).
8. C11 profiles (Opus medium, then Sonnet for the manager).
9. C12 mobile (Sonnet medium).
10. C13 final QA and docs (Opus medium, Sonnet for docs).

## Testing ledger

Say for every result which kind it is: source inspection, automated simulation (page with a stand-in online session),
browser gameplay offline, local multiplayer (real server), real hardware. Hardware is never claimed without a device.

- C1: `tests/keys-smoke/input.py` (run by `tests/keys-smoke/run.py`): 29 checks, all pass. Run against v0.320 main, it fails at
  once on two keys for one direction, repeats, Shift / Ctrl / Alt chords and Shift running a plain key (8 failures before it stops
  on the new label helper); a separate probe on main confirmed online G (spell), T (taming), F (bandage) and Q (next target) sent
  no command and selected nothing. Online checks are automated simulation: the commands the page sends are captured, no server
  answers. Also passing on the C1 build (browser, offline): keys, gamepad, controls, backpack, chat, craft-ui, death, housing,
  magery, pets, skills, stability, stability fixes, ui, ui-shell, gm, loot, combat (all its scenarios; its v0.16 save-migration
  step needs an old build this container did not have). Not yet run: real server, real controller.
- C8 + C9: `tests/keys-smoke/targeting.py` (run by `tests/keys-smoke/run.py`): 41 checks, all pass. Offline (browser, the game's
  own release path, two frozen rats): cycling selects only; commit on A, select B, G releases once at A with B still selected; T
  releases at B; Shift+G mends yourself and keeps Last Hostile; a harmful spell is never put on yourself; Last Target out of range,
  hidden, despawned or replaced under its old id releases nothing and keeps the spell held; an armed swing keeps its target while
  Q moves the selection; Attack last hostile arms through the ordinary attack; the indicator shows. Online (automated simulation:
  commands captured, no server): hostiles exclude innocents, Greenhands and the hidden; cycling sends nothing; T / G / Shift+G
  send exactly one release at the intended nid; an innocent asks twice; a Greenhand is never harmed; a gone or re-used nid sends
  nothing. Also passing on this build: keys (with input.py), magery, controls, gamepad, greenhand, pets, stability, combat (every
  scenario, the v0.16 save migration too). Not run: real server,
  two real clients, real controller. Known gaps: online, Last Target is recorded when the page sends the release or the attack (the
  server's refusal does not undo it); skill cursors (taming, Anatomy ...) take Last / Current / Self offline only, as online they act
  on the selection already; the controller has no default buttons for T / G / Shift+G until stage C10.

- C2 + C3: `tests/keys-smoke/controls.py` (run by `tests/keys-smoke/run.py`): 44 checks, browser with real key / mouse events offline,
  plus a stand-in online session for the key filter. Also passing: keys `run.py`, `input.py`, gamepad, controls, ui-shell suites.
  Screenshots (desktop, 1280x800, phone landscape): project files `controls-c2c3/`. Not run: real controller, phone, a real server,
  Profiles / Equipment / Crafting categories (later stages).

## C5 notes: the bottom action bar (`src/actionbar.js`)

- Twelve slots, bottom centre, default keys `1 2 3 4 5 6 7 8 9 0 - =` (`KB_SLOT_KEYS` in `src/keys.js`; they are the position bindings
  `slot:1`..`slot:12`, rebindable in Options > Controls, category "Action bars"). The old fixed `vis:1..3` keys are gone; the round three-slot
  bar and its page button stay in the page, hidden, because older code and the gamepad (`vis:N`) still address them.
- A slot is `P.hotbar[i]` = `{ k: 'spell' | 'item' | 'act', id }`, the entry the server already holds; pressing one is
  `inputRun('slot:N', 'bar')`, the same intent as its key. Online the page's existing hotbar sync sends all 12 positions.
- Setting a slot: drag a spell sign from the spellbook, drag a usable backpack item onto it (creates a shortcut to the kind; the item
  never moves or is used up; gear is refused until C7), drag slot to slot (swap), drag a slot off the bar (clear), click an empty
  slot or right-click / long-press any slot for the searchable picker (spells in the book, abilities, usable items).
- Slot states: icon (spell signs, backpack icons, a lettered medallion for abilities until art exists), key label, quantity,
  cooldown (only real cooldowns: consumable families and abilities that already have one), not enough mana, missing (no scroll / book,
  none left), active (hidden, meditating, bandage), pending (just used and waiting for a target), prepared and held spell.
  Tooltip on hover and on keyboard focus. Not yet drawn: equipped indicator (C7), controller prompts (C10).
- Layout (gear button): scale (six steps), compact slots, hide empty slots, lock layout (blocks drag and rearranging, not use),
  drag the grip to move, reset. Stored per character on this device (`shardfall.abar.v1.<char>`), not in the save and not synced.
  On a phone held sideways the slots shrink and the bar slides left of the Attack button.
- Not in this PR (later stages): extra bars, Quick Bind (C4), equipped-item slots (C7), profile storage (C11), controller layers (C10).
- Tests: `tests/keys-smoke/actionbar.py` (called from `run.py`), 45 checks: browser gameplay offline plus an online stand-in session
  (commands captured, no server). Screenshots: project files `controls-c5/` (PNGs are gitignored). Not run: real server, real touch device, real controller.
- C6: `tests/keys-smoke/catalog.py` (run by `tests/keys-smoke/run.py`): 53 checks, all pass. Browser gameplay offline in the real page
  (blacksmith: Blacksmithy and Smelt keys at an anvil and a forge, away from them, Mine with and without a pickaxe; tamer: Animal
  Taming asks for a creature, pet stay / follow / attack; mage: a spell key prepares, Cancel lets go, a potion key drinks one;
  hotbar slots for the new actions and a window) and automated simulation online (stand-in session: one command per key, or only
  a window; every catalogue action run online sends at most one command and throws nothing). Coverage matrix
  `docs/controls/ACTION_COVERAGE.md` from `tools/controls/action_coverage.py` (automated simulation, both modes). Not run: a real
  server, a real controller. Found, not fixed here (it is `src/keys.js`, C1/C3): a key bound to a spell is lost on reload, because
  `kbLoad` only keeps ids matching `[\w-]` and spell ids have a dot (`spell:magery.01`).

## C7 notes: weapon and item switching by exact item (`src/equipslots.js`)

- A gear shortcut is `{ k: 'eq', id: <item definition>, ref: <the item> }` in `P.hotbar`; a key bound to one item is the action id
  `eq:<ref>` (category Equipment in Options > Controls). ref offline is the save-wide `uid` (kept in the save, never reused); online it
  is the server's item id (`sid`, a UUID, stable through reconnects and container moves). Made by dragging gear from the backpack or the
  paper doll onto the bar, or from the slot picker's Equipment group.
- `eqRun(ref)`: finds the item by ref only (worn, backpack, bank, your own remains). Already worn: nothing. Bank, remains, broken, ghost,
  gone: refused with the reason, no command. Otherwise offline `equipUid` (SF.EQ.equipItem, weaponChanged), online one
  `item { op: 'equip', item: ref, slot }` straight from the ref (the page changes nothing itself). No fallback to a same-kind item exists.
- Server: `shared/protocol.js` hotbar accepts `{ k: 'eq', id, ref }` (ref a UUID, exact keys); `World.setHotbar` keeps it for wearable
  definitions (own property of SF.ITEMS) and never acts on it. Every use is the existing equip command, which only finds the
  character's own items (a foreign or unknown id answers "That item is gone.", no existence oracle).
- For C11 profiles: `eqPortable(entry)` is what a file may hold (`{ k: 'eq', id, name, mat?, exceptional? }`, never ref, uid or sid);
  `eqCandidates(portable)` lists the owned items that fit, best first, for the player to pick (never linked by itself). Key ids
  `eq:<ref>` in localStorage, `INPUT.trace` and `EQS.last` hold refs too: C11 must convert or leave them out. Note item ids are not
  secret between players (a corpse's contents carry them), so the rule is about files and pastes leaving the device.
- Consumables stay kind shortcuts across every stack; food skips stacks you know are tainted (`poison` and `tasted`).
- Security review (subagent, Fable 5.2, read-only): no critical or high. Fixed: L1 online equip sent by the ref itself; L2 server
  `Object.hasOwn` and UUID check; L3 only your own remains; L4 save export blocked online; M1 the bar no longer reveals an untasted
  coating. Still open (owner call, pre-existing): the server sends `poison` on food to its holder untasted (`server/src/world/items.ts`
  `publicItem`), so a modified page can see it. Info for combat QA: offline a weapon swap restarts a not-ready swing (`swingEquip`),
  the server only locks procs; one-key swaps make a `server_parity.ts` run worthwhile.
- Tests: `tests/keys-smoke/equipslots.py` (43 checks: browser offline through the game's own equip path; online stand-in session,
  commands captured, no server), `tests/server/unit/use-b.test.ts` (protocol, setHotbar). Also passing on this build: keys run.py
  (input, targeting, actionbar, controls), backpack, gamepad, controls-smoke, stability fixes, check-build. Not run: a real server with
  two clients (the DB-backed item tests already cover a foreign item id being refused), real hardware.

## C10 notes: controller layers (`src/padlayers.js`, `docs/controls/GAMEPAD.md`)

- Layered layout is the default; Legacy (the old table in `src/gamepad.js`) stays selectable in Options > Controls > Controller layout.
  `gpPoll` reads the whole pad first, then hands it to `plStep` (layered) or the old edge loop (Legacy). One pad at a time (the last used).
- Stored per device in `localStorage['shardfall.pad.v1']` (`plSanitize` checks every value). Positions hold resolver ids, `slot:N`
  (explicit link to a desktop bar slot) or `eq:<ref>`; nothing is written to the 12-slot server hotbar. For C11: carry the whole object,
  convert `eq:` refs with `eqPortable`.
- Controller Quick Bind: X on a highlighted action in a window (uses C4's `qbOf`), then the position. The C7 equipment entries are wired
  into `qbHook` here (paper doll slot and wearable backpack items give `eq:<ref>`), so keyboard Quick Bind gets them too.
- `src/targeting.js` indicator shows pad buttons (`plGlyphOf`) while the pad is in use. L3 in Legacy now calls `chatOpen` (no pretend Enter).
- Tests: `tests/gamepad-smoke/layers.py` (run by `tests/gamepad-smoke/run.py`; CI unchanged): 84 positions, triggers, chords, disconnects,
  two pads, precast, controller bind, panel, storage, ground aim, Legacy, simulated online. `tests/gamepad-smoke/run.py` and
  `tests/keys-smoke/input.py` switch to Legacy for their old-button checks; `tests/craft-ui-smoke/run.py` uses X for Interact.
  Not run: real controller, real Steam Deck, real server.

## C11 notes: control profiles (`src/profiles.js`, `docs/controls/PROFILES.md`)

- One file, after `src/padlayers.js`; it wraps `kbSave`, `plSave`, `abSavePref`, `abSet`, `abSwap` (auto-save), `keysPanel` (the
  Profiles row), `abBuild` (the Profile tab, right end, beside C4's Bind keys tab) and `closePanel`. Online page-only action: `pf`.
- Library `shardfall.profiles.v1` is device-wide (the owner asked for profiles across characters); per character
  `shardfall.profiles.char.v1.<char>` holds the active name, auto-save switch and the previous setup. Not on the server.
- Exact items: the library keeps the saving character's refs beside the portable data; files never do. Elsewhere an item links only
  when exactly one owned item fits.
- Imported bars online go through `owHotbarSync` (the server validates). Quick Bind is ended without saving when a profile is applied.
- Tests: `tests/keys-smoke/profiles.py` (offline browser + simulated online). Not run: real server, second device, hardware.
