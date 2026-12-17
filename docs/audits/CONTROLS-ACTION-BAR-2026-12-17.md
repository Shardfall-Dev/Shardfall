# Anniabreen Online | Controls audit and Claude Code implementation brief

Base main 7d4042a1d106bb4839646c2b22edd2be7f20fedb · v0.319 · 17 December 2026

## Audit evidence

I ran extracted handlers in Node 24, with stubbed DOM and action endpoints. I registered the online capture listener before the ordinary game handler in event phase order. Results measure dispatch, not successful gameplay. No live server, physical controller or rendered browser was tested. Recheck other listeners in the assembled build.

| Priority | Probe and result | Evidence in this snapshot |
|---|---|---|
| P1 | With a known spell fixture bound to G and tame to T, G/T/F/Q reached spell/ability/self-bandage/cycle offline. All four stopped without an action online with items, magic, pets and combat enabled. B/E/1 worked in both paths. | src/keys.js 9–61, src/game.js 4943–59, src/online.js 1166, 1182–83, 3392–99. The capture listener special-cases C/B/I, ride, interact, 1–3 and combat. Most other keys are swallowed. Test remapped windows and the pad too. |
| P1 | Load a fixture of 12 valid bandage slots. Only 9 survive client hydration. Later edits risk overwriting the tail. | shared/protocol.js 511,843–45 allows 12. src/online.js 1202 slices to 9, 1214 and 2552–56 track/sync the shortened list. Verify actual server storage separately. |
| P2 | Hold W, press Up, release Up. KEYS.u becomes 0 despite W still being down, in both modes. | src/game.js 4915, 4949, 4958–59 share a direction bit across keys. |
| P2 | Send 1 down and one repeat. Offline slot handler runs twice, online once. Space in the offline world also lacks a repeat guard by inspection. | src/game.js 4954–58 vs src/online.js 3398–99. Count invocations independently from cooldowns. |
| P2 | Bind capture ignores modifier identity. Shift+G resolves as G, Ctrl/Alt dispatch is rejected, 1–3 and movement are reserved. | src/keys.js 9–24,56–78. Existing conflict confirmation, unbinding and per-character local v1 overrides are worth retaining. |
| UX | Three round slots, three pages, empty slot opens bag. Slot editing maps over current array. No general equipment or smithing shortcut in the slot executors. | src/head.html 689–92, src/game.js 1120–27,3572–73,3649–56,3785,3859,3870, src/online.js 2564–81. Taming and spells already have online slot paths. |
| Risk | Controller synthesizes keyboard events including F/Q defaults and literal 1–3. Bandage other can pick a nearby stranger without explicit selection online. | src/gamepad.js 17–30, src/online.js 2558–63. Verify in browser. |

## Claude Code task

Implement this on current main in staged, reviewable changes following AGENTS.md, CLAUDE.md and docs/STANDING_DECISIONS.md. Recheck the above against current code. Follow the merge queue and version rules. Keep the existing combat, skill, crafting, movement and server authority rules. No deployment. The following details are proposed defaults.

### 1. Make input reliable before changing the HUD

- Start with failing regression tests for the probes above. Trace build.sh ordering, capture listeners, clickable UI, gamepad, chat, GM, housing placement and modal contexts. Replace competing gameplay key handlers with one resolver and one execution path per action. Never just remove the online filter and let offline mutations run.
- Give actions stable IDs, name, category, icon, allowed contexts, target mode, availability reason and execution adapter. Slot activation resolves the current entry then uses the same adapter as direct binds, skill buttons, item menus, touch and pad. Use existing online commands and capabilities. No offline fallback online. One deliberate press issues at most one gameplay intent. No automatic rotations, retries or new clickable weapon procs.
- Preserve RMB hold toward cursor, dead zone, Shift sprint, screen-relative WASD/arrows, stick, touch, stamina and isometric speed. Make directional keys and sprint rebindable with primary and alternate inputs. Track physical keys independently and derive held directions. Releasing either alias leaves the other active. Preserve current movement source priority and ordinary window movement. Clear held inputs on blur, hidden tab, lost pointer, controller disconnect, entering text or bind mode and character change. Never leave server movement running. Guard repeat on discrete actions.
- Respect focused text, chat, IME, editable content, browser shortcuts, modal UI and active placement tools. Escape cancels the top active interaction once. Match exact chords. Shift remains hold-to-run by default, including while using Shift+slot. A Shift chord must never trigger the bare slot too. In bind mode Shift never runs. Ignore modifier-only presses except when explicitly binding sprint. Handle keyup even after focus changes.

### 2. Bottom action bar and Quick Bind

- Desktop default is one bottom-centred row of 12 absolute slots, keys 1 through 0, minus and equals where free. Preserve custom binds first. Offer a compact paged layout with the same 12 positions. Preserve legacy page access on migration. In the optional Legacy controller preset only, keep D-pad left/up/right mapped to the visible group of three, down to self-bandage, with an explicit way to switch groups. Use semantic pad actions independent of keyboard mappings. Keep left stick movement, targeting, cancel and panel navigation.
- Use original Anniabreen art, dark worn leather, narrow antiqued metal borders and legible high-contrast keycaps. Show icon, key top-right, quantity bottom-right, cooldown sweep and remaining time, equipped marker, pending target outline and unavailable reason in tooltip. Distinguish states without relying on colour. No invented cooldowns. Keep chat, combat controls, joystick and targeting visible. Avoid rebuilding the bar every frame.
- Put a visible **Bind keys** button beside the bar and in Options → Controls. Click it, hover a slot, press a key or supported mouse button. Immediately show the new key and action name. Stay in mode for the next slot. Keyboard focus must work like hover. Support Shift/Ctrl/Alt chords, middle and side buttons where available. Reserve primary click and world RMB. Warn about unavailable browser/OS combinations. Suppress gameplay, click-through and held-key repeats during capture.
- Show a compact instruction strip with current target, previous binding, Delete to clear the binding, Escape to cancel capture, Save and Cancel. Stage changes, offer undo, show the current owner on conflict and require explicit Replace or Cancel. Never silently steal movement, window or direct bindings. Ensure a repeat cannot confirm replacement. Provide searchable Controls with primary/secondary keys and category reset.
- **Slot keys stay with positions. Direct keys stay with actions.** Bind directly from spellbook, skills, item menu or searchable action list even without an occupied slot. Example: bind 2 to slot 2 and G directly to Heal. Replace Heal in slot 2 with Tame. Now 2 starts taming and G still prepares Heal.
- Drag from spellbook, skills, backpack, equipped items or action list. Also offer Add to bar → choose slot and click empty slot → searchable picker. Dragging creates a reference only. Support swap, clear shortcut, lock layout, touch long-press and controller selection. Never consume, drop, trade or unequip on edit. Never start walking through the HUD. Show a short first-use hint.

### 3. Cover actual gameplay

| Player action | Required behaviour |
|---|---|
| Heal or offensive spell | Preserve known spell checks, reagents, mana, precast, held spell, targeting and cancellation. No automatic hostile target or second cast. |
| Bandage self / other | Two distinct commands. Self always means self. For other, require a valid explicit target or ask with a cursor. Never silently choose the nearest player. Respect existing eligibility, range and timers. |
| Animal Taming | Use existing tame flow. Prompt for a creature when needed. Invalid targets explain why. No auto-search or retry loop. |
| Blacksmithing | Open the existing smithing workflow at a valid station, focus the correct recipes and surface missing tool/station requirements. Away from the station explain what is needed. Never auto-craft or bypass checks. Audit other professions the same way. |
| Weapon or shield | Bind the exact owned instance. Use the existing equipment route including owEquip and its UID to SID conversion. Handle duplicates, two-hand rules, full pack, broken, sold, banked, lost and already-equipped states. Never silently choose another item. Wait for authoritative equipment updates. |
| Potions, food, bandages and tools | Count eligible carried stacks, follow replenishment for interchangeable supplies, preserve safety distinctions such as poison and item quality. Resolve tools to the normal use or targeting flow. Keep empty shortcuts visible. |
| Remaining skills | Inventory every skill, spell, usable item class, pet command and utility. Classify as direct, targeted, station/menu, contextual or passive. Expose all meaningful active uses. Explain passive skills in the list without fake Use buttons. Include target cycle, attack, war/peace, interact, ride and windows. |

### 4. Persistence and acceptance

- Preserve all old nine positions, explicit unbinds, custom shortcuts and offline saves. Version migrations, make them idempotent and avoid conflicts with new number defaults. Use stable character identity and isolate profiles. Keep device bindings local unless a supported sync path exists. State clearly what syncs.
- Audit server validation, save, hydration, reconnect and sync before enabling all 12 slots. The existing protocol only accepts null or {k,id} with restricted IDs. Do not pack arbitrary instance IDs into the definition field. For equipment use validated, stable instance references with compatible persistence. Verify ownership again at use. Handle stale IDs safely. Preserve unrecognised data during mixed-version rollout. Test immediate logout after editing and stale reconnects.
- Run repository checks, build and test in the actual browser client offline and against a local multiplayer server with two characters. Record input → resolved action → command count → authoritative outcome. Test all audit probes, G vs Shift+G, movement while bandaging, diagonals and opposing directions, RMB release outside canvas, chat typing, Escape during casting, lost focus, remapping while moving, controller unplug, drag cancellation, death/loot, station range and reconnect with unique slots 10–12. Verify changes on one character do not affect another.
- Show screenshots at desktop, 1280×800 Deck and landscape phone sizes, including Quick Bind conflict and targeting. Check touch and gamepad separately. Report simulated vs hardware results honestly. Deliver PRs, coverage matrix, test commands/results, before/after evidence and unresolved limitations. Stop at green CI following repo rules.

### 5. Required owner addition — reusable settings profiles and text import/export

Ship profiles with the controls overhaul. A player should be able to save a setup once, switch between PvP, Taming and Blacksmithing in game, reuse one on an alt and move it from PC to Steam Deck without rebinding. These names are examples. Implement this before final acceptance.

**Current storage and scope**

- Inspect src/keys.js kbStoreKey/kbSave (character overrides), src/game.js SETTINGS/saveSettings (device preferences including mirror, stickSprint and bagStyle), src/online.js owHotbarSync (character slots) and related modules. Both local writers currently swallow storage errors. Verify persistence and show actionable failure messages. Keep full character exportSave and save restoration completely separate.
- On first use, preserve the current setup as Default without resetting anything. Provide Options → Controls → Profiles and a quick selector beside Bind Keys. Support Save as, Update, Duplicate, Rename, Delete with confirmation, Copy to character, Export, Import and Restore previous. Keep the last active choice per character and device across reloads. Make saved profiles accessible to other characters on the same account on this device. Copy independently by default. Editing an alt must not change the original. Isolate accounts and offline users. No cloud sync assumption.
- Save committed changes automatically to the active working setup. Keep named snapshots stable until explicitly updated. Mark unsaved differences and offer save, discard or cancel on switch. Make switching a saved profile one selection when clean. Do not lose changes if a write fails.
- Include primary/secondary keys, explicit unbinds, direct actions, modifiers, mouse and movement controls, all 12 slots in order including empties, toolbar layout/lock, controller and touch mappings. Offer optional interface and device preferences separately. Inventory other actual user-facing preferences and document scope. Exclude internal flags and migration markers. Preserve device-specific settings by default across devices. Clamp layout to the visible safe area.

**Portable format and reuse**

- Export a human-readable UTF-8 .txt file containing versioned JSON. Accept the identical schema in .json files and via Copy text / Paste text, with manual text selection if clipboard APIs fail. Use a sensible filename such as Anniabreen-PvP-v1.txt. Include a format discriminator, schema version, profile name, sections and stable action IDs. Export resolved settings including explicit nulls so revised defaults do not change the setup. Round-trip through the same serializer and parser for file and clipboard.
- Import opens a preview first. Show changed keys, collisions, missing actions, incompatible controls and affected slots. Allow all, bindings only, bar only, or individually selected sections. Default to Save as new, then Apply. Never overwrite another profile silently. Replacement affects only selected sections. Keep an automatic recoverable previous setup and one-click Undo including server-backed slot edits.
- Preserve exact equipment identity locally for the original character. Portable files must exclude private instance IDs. Export descriptive equipment placeholders using public item definition and useful non-identifying attributes. Prompt to link a specific owned item on the destination. Never silently equip a duplicate or activate anything on import. Keep unavailable actions visible and inactive with a reason until resolved. Never grant spells, skills or items.
- Use explicit data-only allowlists. No account IDs, tokens, credentials, character saves, inventory dumps, chat, arbitrary commands, scripts or macros. Validate file and pasted text identically with bounded size, depth, lengths, types, ranges and keys. Reject unsafe keys, malformed or unsupported future formats without changing state. Migrate supported older versions. Render names as text.
- Apply changes through the shared controls and validated hotbar paths. Release held input on switch. Separate local save status from server confirmation. Handle disconnect, rejection and quota failure with rollback or explicit pending recovery. Never report success for a partial write. Never replay a gameplay action on load.

**Required evidence**

Test save → reload → switch → restore, PC → Deck via .txt, .json and paste round trips, Polish profile names, alternative characters with missing spells and duplicate weapons, bindings-only import preserving slots, slots 10–12 after reconnect, old settings migration, changed defaults, cancellation, invalid files, blocked storage and failed server sync. Assert zero gameplay commands on preview or activation except intended settings/hotbar persistence. Include a sanitized example export, automated tests and screenshots of the selector and import preview. Report simulated and physical device checks separately.

### 6. Required owner addition — classic targeting, precast and layered gamepad controls

This supersedes the earlier default controller mapping. Keep Legacy available for existing players. Ship the new layout as a selectable preset, default for new pad users. Preserve desktop 12 slots, Quick Bind and section 5 profiles.

**Source review.** In src/game.js ACT.cycle currently filters living monsters in sight under 16 tiles. It cannot cover PvP or friendly targeting. src/magic.js castSlot and src/online.js owCast / owReleaseSel already support second-press release. Reuse the explicit target release paths, especially owRelease(t), rather than mutating selection and simulating button presses. Respect docs/STANDING_DECISIONS.md on precasting. src/gamepad.js maps LT to sprint, RT to cycle and bumpers to windows. Replace those conflicts in the new preset. Check the latest branch before editing.

#### Target commands

Expose every command through the shared action list, Quick Bind, controller, toolbar and touch picker. Suggested fresh keyboard defaults only where free.

| Command | Behaviour |
|---|---|
| Next / Previous Hostile (Q / Shift+Q) | Move selection only. Wrap a stable list. No attack, spell release or change to last committed target. |
| Nearest Hostile, Next / Previous Friendly, party member, pet, Next Creature | Separate filters for hunting, PvP, healing and taming. Keep explicit neutral targeting possible under normal law. |
| Target Current (T) | Apply a pending compatible cursor or held spell to the selection explicitly. With no pending action, show the selected target only. |
| Last Target (G) | With a pending compatible action, apply it to the last committed entity even when another is selected. Otherwise select that entity. |
| Target Self (Shift+G) | Apply a compatible pending action to self, otherwise select self. Never redirect incompatible offensive spells. |
| Set Last Target, Last Hostile, Last Friendly, Previous Selection | Allow deliberate marking without casting, separate helpful and hostile histories and a distinct selection swap. |
| Cancel Target / Clear Selection (Escape or B) | Cancel one active layer at a time. Preserve existing cast cancellation and UI priority. Never also clear history on that press. |
| Attack Last Hostile | Explicit attack command through the ordinary attack checks. Cycling and targeting by themselves must never initiate an attack. |

- Maintain independent selection, armed combat target, previous selection, last committed non-self entity, last hostile and last friendly. Audit all readers of P.sel so cycling with an armed swing cannot silently redirect attacks. Update history on an accepted deliberate entity action or explicit Set Last. For multiplayer correlate server outcomes to the intended entity. Hover, UI focus, self-heals, ground clicks, invalid attempts and merely cycling must not overwrite Last Target.
- Use authoritative identity scoped to world and entity lifetime. Invalidate stale records on removal, visibility loss, ID reuse, death where inappropriate, reconnect, zone or character change. Do not retain hidden positions or persist live targets in profiles. Sort eligible visible candidates deterministically, nearest first with stable tie-break, keep order for a short cycle burst and skip invalids. Never include unseen entities or treat every remote player as hostile. Respect PvP law, protected beginners, guild relations, party, pets and explicit crime confirmation.
- Casting → held → explicit release. Preserve the existing roughly 30-second hold, swing timer, movement, expiry, cancellation and second-press shortcut. No autoqueue during preparation. Never start a new cast by pressing Last. Use the same target validation as a deliberate click, including line of sight, range, legal status and spell type. Invalid Last gives a reason and keeps the spell held where existing rules allow. No fallback to current, self or nearest. A pending confirmation must be scoped to that action and entity. Require a second deliberate input where the law requires one. Preserve special handling of runes, fields, ground, chests and summons.
- Support compatible skill cursors including bandaging and taming. Maintain a readable Current / Last indicator with name, held spell, remaining time and live button prompts. Keep the red armed outline distinct from selection. Provide controller aim for ground targets with stick, confirm and cancel.

**Decisive test:** Commit a hit on A, select B, precast a harmful spell, keep moving and swinging under existing rules, then press Last Target. Exactly one release is requested at A. B remains selected. Repeat with Current to hit B instead. Repeat with A hidden, out of range, protected, despawned or replaced by another entity using its old ID. No retargeting. Test self-healing between casts and confirmation on an innocent.

#### Steam Deck and standard gamepads

The requested reference is Forever. The verified layered reference is WoW Forever, Blizzard's “Explore WoW: Forever with a Gamepad” (https://worldofwarcraft.blizzard.com/en-gb/news/24316974). No exact UO Forever preset was verified. The Anniabreen mappings below are proposed adaptations. Use original artwork.

- Render two compact matching diamonds near the bottom, D-pad on the left and Y/X/B/A in physical positions on the right. Show all eight current actions, trigger badges, active set, cooldowns, charges, availability and target hints. Switch instantly on trigger hold and restore on release. No permanent menu overlay. Show appropriate glyphs and support 1280×800.
- Each of three sets has four base D-pad assignments plus eight each on LT, RT and LT+RT. That gives 28 action assignments per set, 84 total. Base face buttons are global contextual controls, also remappable. All eight positions on modified layers are independently assignable. Offer Combat, Support and Trades as editable starter sets.
- Proposed example bindings for Combat, using available game actions only. Leave unavailable entries clearly unassigned or marked for linking.

| Held | D-pad Up / Right / Down / Left | A / B / X / Y |
|---|---|---|
| None | Nearest Hostile / Next Hostile / Bandage Self / Previous Hostile | Target Current or confirm / Cancel / Interact / Last Target |
| LT | Bandage Other / Next Friendly / Cure / Previous Friendly | Heal / Target Self / Bandage Self / Last Friendly |
| RT | Weapon 1 / Weapon 2 / Shield / War-Peace | Offensive spell 1 / Offensive spell 2 / Arm attack / Last Hostile |
| LT+RT | Mount / Taming / Blacksmithing / Mining | Recall / Potion / Spellbook / Backpack |

- Left stick moves. L3 toggles sprint. Right stick aims or navigates UI according to context. RB taps next hostile, LB taps next friendly. Hold RB with right stick for directional enemy selection or D-pad left/right for previous/next. Hold LB with D-pad to select party members. LB+RB then D-pad left/right changes sets, B opens bag, Up journal, Down chat, Y statuses. Start opens menu. Provide a controller-accessible route to every displaced command and to Profiles.
- Process both bumpers before single bumpers. Delay bumper tap until release if unused. Consume all component taps of a chord. Sample the full pad state before dispatch. Trigger hysteresis prevents flicker. Pressing LT or RT alone never acts. A held face button fires once on press, never again on layer change or release. Empty modified slots must never fire the base command. Releasing both triggers in either order must work. Modal UI, text entry, target aiming and bind capture take priority. Preserve accessible escape and focus navigation. Reset safely on disconnect, suspension, focus loss and profile switch.
- In spellbook, skills, bag or action picker, focus an action, press X for Bind in the editing context, then hold the desired triggers and press a D-pad direction or face button. Show conflict and replace/cancel. Suppress gameplay while capturing. Allow editing entirely with the controller. Support optional rear buttons when exposed and Steam Input keyboard mappings otherwise. No dependence on rear buttons or double dispatch from emulation.
- Store all sets, layers, global controls and active set in the controller profile. Reference semantic actions directly or explicitly link to desktop slots. Do not write 84 entries into the 12-slot server hotbar or replace desktop bindings on device switch. Include these settings in TXT/JSON and clipboard round trips.

**Acceptance:** Test all 84 positions and base controls with unique test actions. Cover simultaneous trigger presses, both release orders, jitter, held buttons, bumper chords, menus, reconnect, mixed keyboard/pad, target filters in crowded PvP, aiming, profiles and playing without a mouse. Demonstrate RT+A to prepare a spell, release RT, RB to select B, then Y to release on A while moving. Provide browser traces, local multiplayer evidence and controller HUD screenshots. Label emulation separately from verified hardware tests.
