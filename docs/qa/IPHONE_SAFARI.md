# The game in Safari's engine (iPhone), 2026-12-24

Main at 0858e814 (v0.332), before and after this change. WebKit 2413 through Playwright 1.66.1 (the `mcr.microsoft.com/playwright`
image) with the iPhone 13 profile, 390×664 upright and 750×342 sideways, 3 pixels per point, touch. A local server with its real
database and sign-in, throwaway accounts; and the offline page.

**No real iPhone took part.** What that leaves open is listed at the end.

## Played

Sign up, confirm by e-mail, sign in, make a character, enter; Bag, Gear, Spells, Skills, Help, Options, map, journal; speak; walk with one
finger and press a button with another; fight, cast (prepare, hold, release), buy; die, be a ghost, come back; lose the connection and
get it back. The online half: sign-up, windows, journal, speech, walking, two fingers, connection. The offline half: map, menu, shop,
fight, cast, death. Fighting, dying and buying were not repeated online in WebKit.

## Found and fixed

| What a player saw | Why | Now |
|---|---|---|
| Tapping the minimap or your own frame did nothing | Safari makes a click only for a button or for something with a click listener of its own; the game listens on the document | Each top-level box has an empty listener, in Safari only (`src/touchui.js`) |
| Slow, uneven drawing | Not the world: its canvas took about 12 ms. The HUD was written again eight times a second with the same words, and the log was measured unfitted six times a second; each time this engine laid out and painted the boxes again | Only what changed is written (`setTxt`, `renderLog` in `src/game.js`), the log is fitted when something it depends on changed (`hfTick` in `src/hudfit.js`) |
| The Realm box on the character list: dark ink on dark grey | Safari's own drop-down face under our ink | Our paper and arrow, in Safari only |
| Pinch, double tap and small text fields could zoom the page | Safari ignores `user-scalable=no`; it zooms into fields under 16 px | `touch-action` on the page, 16 px fields on touch screens, in Safari only |
| Windows can run under Safari's bars | On an iPhone `vh` counts the screen without the bars | `--vh` is `dvh` in Safari (`src/head.html`) |
| Nothing at all on iOS before 16.4 | Five regular expressions used a look-behind, which those versions refuse: the whole script fails | The same test without it (compared on 137,257 strings: no difference) |
| The Say box may stand in the wrong place over the keyboard | Safari opens the keyboard and then moves the view, which only a scroll event tells | Followed too; and the page is put back if Safari leaves it pushed up |
| Silence after a lock or a call | iOS can bring sound back "running" with its clock standing still | A tap that finds the clock still starts it again (`unstick` in `src/audio.js`) |
| Sideways on a phone with a notch, the Skills window was 250 px wide and broke its words | The room beside the figure frame, less the notch on both sides | 330 px there, over the map and buttons, as on narrow phones (`src/ui-shell.js`; seen in Chrome with an iPhone's safe areas set by hand) |

The pinch, `vh`, old iOS, keyboard and stopped-clock rows come from how iPhones are documented and reported to behave. The engine on Linux
cannot show them happen; the tests only show that the remedy is in place and does no harm.

Speed in WebKit, Abeerdoom, sideways, frames a second, old and new in turns on the same machine, two rounds of four samples:

| | Frames a second | Median frame |
|---|---|---|
| Before | 14 to 20, mean 17 | 39 to 66 ms |
| After | 21 to 32, mean 27 | 31 to 41 ms |

This machine draws without a graphics chip: compare the rows, do not read them as an iPhone's speed.

## Looked at and fine

- Sound starts at the first tap, stops when the page is put away, comes back with it.
- A connection that died while the page was away (still "open", nothing arriving) is found and replaced as soon as the page is back.
- Storage that refuses to write: the "not saved" notice shows with Export, and goes when saving works again.
- Scrolling inside windows works. Long press and text selection are switched off in the CSS; the gesture itself was not tried.
- `createImageBitmap` and `OffscreenCanvas` exist. Nothing uses canvas filters, which Safari lacks.
- Phone memory: `PHONE_MEMORY_PASS.md`. In town with the map open: 505 canvases, 158 MB, the biggest 2620×1520, far below Safari's limit for one canvas.
- The notch, in Chrome with safe areas of 47 px left and right and 21 px below: HUD, title, bag, journal and map keep clear of it.
- Freezes on entering (PR #915, not part of this change): this version stands still about 10 s after Start in WebKit. With #915, started
  20 s after New character, it was 0.3 s; the world was ready after about 10 s. A player who presses Start sooner still waits.

## Check

`python3 tests/webkit-smoke/run.py Shardfall_vX.html`, 13 checks, under a minute. It fails on the old build. `tests/e2e/online_flow.py` runs
it when `E2E_WEBKIT` is set, which the server workflow does; WebKit is already installed there. Where it is not:
`WEBKIT_WS=ws://…` points at a Playwright server that has it.

## What this cannot show

- The iPhone's graphics chip, heat and battery saver, so no real frame rate.
- When iOS runs out of memory and reloads the page.
- The real keyboard, Safari's sliding bars, the notch and the home bar.
- Sound by ear, the ring/silent switch (it mutes web games), a real lock or phone call.
- iOS gestures: swipe from the edge to go back, the magnifier, double tap.
- Older iOS versions: this is the newest engine only.
