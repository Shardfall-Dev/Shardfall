# The world map and the quest journal

How the two windows a player opens to find their way are meant to work. Code: `src/worldmap.js` (the map), `src/journal.js` (the
journal), styles in `src/head.html` right after the window skin block. Both use the window skin (parchment, wood, leather, brass) and
change nothing about quests, places or saves: they only show them.

## What each one answers

| Window | Question | How |
| --- | --- | --- |
| Map | Where am I? | A red arrow marked "You"; the line at the top of the sheet says the place in words. The map opens on you. |
| Map | Where do I go? | A dashed line from you to the tracked goal, a cross and a seal on it, an arrow on the edge when it is off the sheet. "My goal" frames you and it together. |
| Map | What is near me? | "Nearby": the closest town, bank, inn, healer, shops, moongates and ships, with metres and direction. A tap goes there and rings the place. |
| Journal | What do I do next? | The "Now" card: the tracked goal, who to go to, how far and which way, and the step you are on. |
| Journal | What else is there? | Work in hand first, then offers with the nearest giver first; everything else folded. |

## The map

- **Hand-drawn chart.** The sheet is painted once from the world's own tiles (`buildMapImgs`): sea with shore rings, washed land in the
  minimap's colours, an inked coast, roads, walls and floors. Guarded ground has a warm wash and a red edge. On top, at every zoom,
  trees, crags, reeds and waves are drawn on a lattice fixed to the ground, so they do not swim when the view moves. The parchment is
  the window skin's own texture, multiplied over the sheet, with a vignette and a double border.
- **Turned like the world.** North is up-right, as on the minimap; every world point goes through `mapPt` (standing decision "Maps").
- **Lettering never collides.** Names are placed in order of weight (towns, dungeons, moongates, banks, shops, landmarks) and a name
  that would cover another is left out, except dungeon mouths, which are always named. Shop badges appear from zoom 1.2, shop names
  from zoom 4. The compass rose, the scale bar and the "where" line keep their own clear space.
- **Two layers.** Everything that does not move is cached on one sheet and redrawn only when the view, the pins or the zoom change.
  The "You" arrow, the goal line, body marks and the selected ring are drawn over it every frame.
- **First view.** Opening the map frames you and your goal when the goal is within 1,500 m, otherwise centres on you. "Fit" shows
  your region and "World" the whole realm, as before.
- **Phone.** The button bar is a single strap; "Nearby" is a sheet over the chart instead of a column beside it.

### What the map must never show

The map shows only what the old map showed. Dungeon levels and the upper floors of buildings are sealed pockets in the sea and are
drawn as sea (`wmHidden`). Nothing unfound is named: no rare-find spots, no camps, no creatures, no other players. A goal inside a
dungeon is marked at its mouth on the surface (`surfaceOf`). Anything new on the map goes through the same rule.
One exception: a warband the criers call out in every town is public news, so its banner and its road are drawn (`docs/design/WARBAND.md`).

## The journal

- **Now card.** One card at the top of every tab, built from `questObjective()`: the quest's name, the line "Tracked: …" (the suites
  read that text), the giver or place with metres and direction, and for a quest in hand a row of pips with "Step 2 of 3". When every
  step is done the seal turns green and the card says what handing it in pays. With nothing tracked it says so and points below.
- **All work.** Counts first ("1 ready to hand in · 2 in hand · 30 on offer"). Then *In hand* with every step, then *On offer*,
  nearest first, the creator's suggestions leading and marked "suggested"; five rows show and the rest are under "More work on
  offer". "Not yet open to you" (wrong skill, a quest before it, online only, a word given elsewhere) and "Done" are folded.
- **Folded rows stay in the page.** A folded section is hidden, not removed, so a search of the journal's text (and the suites'
  `guildJournal().includes(…)`) still finds every quest.
- **Nothing is accepted here.** Track only points the errand line and the map at a quest; the giver's own window accepts it.
- **Online.** The new buttons (`mapme`, `mapgoal`, `mapnear`, `mapgo`, `jfold`) are in the online click filter (`OW_ACTIONS`).

## Art and cost

No new art files and no Ludo credits. The chart is drawn in code; the paper is the window skin's parchment, loaded through
`SF_ART.img`, and the chart draws without it until it arrives.

## Not measured yet

- A real phone. The layouts were checked in an emulated 844 × 390 and 390 × 844 screen only.
- The first opening of the map on a slow phone: the sheet is painted from four million tiles once per visit.
