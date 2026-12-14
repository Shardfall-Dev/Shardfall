---
title: One world, many ways to play
voice: editorial
status: [playable-offline, in-testing]
rows: [G1, G2, G9, E3]
sources: [docs/website/FEATURE_STATUS.md, tools/wiki/build_wiki.js, src/gamepad.js, src/keys.js, tests/perf/phone.py, tests/gamepad-smoke/]
checked: v0.309
wiki: [controls]
description: How Anniabreen Online plays on a computer, a phone or tablet, a controller and a Steam Deck, and what has and has not been tested.
---

# One world, many ways to play

Anniabreen Online runs in a web browser. There is nothing to download or install: the same game works on a computer, a phone
and a tablet, and it adapts its controls to what you hold. This page says what each way of playing looks like, and says plainly
which of them have been tested and which are still *intended*.

## At a glance

| Way to play | Status | What has been tested |
| --- | --- | --- |
| Computer, keyboard and mouse | **Playable** | The automated suites run the game in a Chrome-family browser. |
| Phone and tablet, touch | **Playable** | Automated runs on emulated phone screens (portrait and landscape) with the processor slowed to mimic mid-range and older phones. Not yet tried across a wide range of real devices. |
| Controller | **In testing** | Passes its automated checks. Not yet tried on a wide range of real controllers. |
| Steam Deck | **In testing** | The controller layout and a Handheld interface size pass their automated checks. Not yet tried on real Steam Deck hardware. |

*Intended* is not *tested*. Other browsers, such as Safari and Firefox, are expected to work. They are not on the automated
list, and an online test has run once on an emulated iPhone profile.

## Computer

Walk with **WASD** or the arrow keys, or hold the right mouse button to walk toward the pointer. **Shift** runs. Click a person,
creature or object to select it. **Tab** toggles war mode, **Space** attacks a target, **Q** cycles through targets, **E** interacts,
**F** bandages yourself, and a row of letter keys opens the character sheet, backpack, journal, spellbook, skills, map and
options. Every window and action key can be changed in the options. Speech is classic: type a line and it appears over your
head. There is no chat window.

## Phone and tablet

Drag on the ground for a virtual joystick. Tap a person, creature or object to select it, and tap a selected creature again to
attack in war mode. A *Peace / War* button and an *Attack* button sit on screen, and a menu button opens skills, the spellbook and
the backpack. On a phone, use the browser's *Add to Home Screen* for an app icon. Keep the game open in one tab at a time:
offline play saves in your browser, and a second tab would compete with the first.

There is no app-store release today.

## Controller

Any standard controller works in the browser once you press a button with the game open. Each button does what its key does, so
a key you rebind moves its button with it. The left stick walks and the left trigger runs; **A** interacts, **B** goes back,
**X** attacks, **Y** toggles war mode, and the bumpers open the backpack and the character sheet. The right stick moves a
highlight between the buttons of an open window. There are no ability buttons to learn.

## Steam Deck

The Deck is the case we are building for, and the case we cannot yet promise. The game switches its *Window size* option to
**Handheld** the first time it sees the Deck's controller: bigger windows, health bars, log and buttons for the small sharp
screen. You can choose another size at any time. In Desktop Mode, open the game in the browser and press F11 for the whole
screen. For a longer battery, cap the frame rate in the Deck's own performance menu. The game plays the same at a lower rate.
Until someone has played it on real hardware, call it **In testing**.

## Other comforts

- **Reduced gore.** An option turns heads into effigies and blood into dark water, for people who want Wyrmhold's dungeon
  without its gore. It is a client setting.
- **Rebindable keys** on computers (phones use touch controls).
- **Saves.** Offline progress is kept in your browser, old saves keep loading, and if a save cannot be read the game says why and
  offers a copy to restore or export. Offline saves are never authoritative online.

:::aside
**Status.** Computer and touch play are **Playable** (rows G1 and G9). Controller and Steam Deck are **In testing** (row G2).
Online play needs a public realm, and none is open yet; the public release is **Coming December 2026**.
:::
