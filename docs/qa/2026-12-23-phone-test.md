# Phone test of the online game, 2026-12-23

Start: `main` at 89051909 (v0.329), real server, database and sign-in on one machine. Chromium with touch only, at iPhone
(844×390, 390×844, 667×375, 568×320) and Android (915×412, 412×915) sizes. **Emulation, not real phones:** Safari, notches,
the real on-screen keyboard (drawn here as a block that shrinks the visible area) and a phone's graphics chip were not tested.
To reach places quickly the test character was moved in the database, and made stronger to get a kill to loot.

## Played by touch and working

Sign up and confirm, make a character, walk (left stick), shop (buy, sell, errand text), bank window, backpack, paper doll,
spellbook, holding a spell, help, options, world map, chat with the keyboard open, trade between two players, fight, death,
ghost, return to the shrine, loot a body.

## Fixed here

Screenshots are in `2026-12-23-phone-test/`. The ghost picture forces the ghost state on the page, hence its repeated
"restored" lines.

| Problem | Where |
|---|---|
| Online bar's words overlapped and buttons were cut off | 667×375 |
| Online bar lay over the action bar and Attack | 568×320 |
| Online bar cut off "Be restored" for a ghost | all sideways phones |
| A tapped action slot left its tip over the screen and over windows | all touch |
| Held spell showed key names (T, G, Shift+G) and "Esc lets it go" | all touch |
| Held spell's strip covered action slots | upright |
| "Name · Greenhand" cut off in the status panel | all phones |
| Paper doll title pushed into the frame | upright |

## Drawing speed, processor slowed 4×

844×390 at 3 pixels per point. This machine draws without a graphics chip, so the numbers compare parts of the game; they are
not what a phone would show.

| Place | Frames a second | Median frame | 95th percentile |
|---|---|---|---|
| Abeerdoom town | 15–17 | 50 ms | 67 ms after (83 ms before) |
| Liar's Keep dungeon | 15 | 67 ms | 83 ms |

Slowest spots, share of processor time:

1. Drawing images in the world render (`drawImage` in `render`, src/game.js): 36–44 %.
2. The browser's own work outside the game's code (painting and compositing): 40–46 %.
3. Laying out the action bar 8 times a second (`abApplyLayout`): 6 % before, under 3 % now. Fixed here; the average frame rate
   did not move by more than the run-to-run noise.
4. Lighting about 5 %, characters about 5 %, HUD refresh about 4 %.

Items 1 and 2 are not small fixes (fewer pixels or fewer layers on phones would change how the game looks); left alone.

## Seen, not changed

- The "Bind keys" and "Profile" tabs on the action bar are 14–17 px tall, and the spell circle tabs 24–32 px wide.
- At 568×320 and 667×375 the message lines sit under or against the online bar.
- Title and sign-in screens on a sideways phone need scrolling to reach the buttons (owned by the login screens work).
- The journal and skills buttons after the first errand are being fixed separately.
