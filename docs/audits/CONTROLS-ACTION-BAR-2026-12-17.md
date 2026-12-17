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

- Desktop default is one bottom-centred row of 12 absolute slots, keys 1 through 0, minus and equals where free. Preserve custom binds first. Offer a compact paged layout with the same 12 positions. Preserve legacy page access on migration. Keep D-pad left/up/right mapped to the visible group of three, down to self-bandage, with an explicit way to switch groups. Use semantic pad actions independent of keyboard mappings. Keep left stick movement, targeting, cancel and panel navigation.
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
