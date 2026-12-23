# Creature motion and scaling (2026-12-23)

Drawing only. Nothing here is read by the rules, the save or the server. No Ludo credits, no new art files.

## The survey

All 75 creatures were drawn at game size from the built game (`__SF.drawBestiary`). Three groups looked or moved worst:

1. **Eight creatures still on the first bestiary sheets** (five poses a facing): marsh hound, mud snapper, mire spider, bog slime,
   gargoyle, stone gargoyle, earth elemental and the Hollow Mother. They stood as one frozen picture and walked three frames on a
   clock, so their feet slid at any speed but one.
2. **Creatures drawn at another size than their art** (`artScale`): the bosses at 1.45 to 2.3 (cyclops, ettin, Sorrow Lich, Gilded
   Wyrm, the four altar bosses, Archdaemon, False King, Hollow Mother) were stretched pixel by pixel on every draw, which leaves
   blocks of uneven size; the shrunk ones (timber wolf .86, pack mule .85, wyrm brood .7) lost pixels.
3. **Bosses painted in one colour** over another creature's art (False King, his reflections, Gilded Wyrm, wyrm brood) read as flat
   cut-outs.

The dragons were left alone: their new model is due on 28 December.

## What changed

- `src/creature-motion.js`: the eight first-pack creatures.
  - Standing: the sprite is drawn in a few horizontal bands, the upper ones a pixel or two higher, so the body rises and settles with
    its breath while the feet stay planted. Whole pixels only, so the art stays crisp. Each kind has its own depth and pace in `CMO`;
    each creature its own beat. The slime squashes and wobbles; the mire spider drums its legs every few seconds once it has stood
    for two.
  - Walking: the steps follow the ground actually covered (as the newer creatures' do), a little longer at a stroll than at a
    charge, and stop when the creature is held. The body dips on each footfall; the heavy ones shift their weight.
  - A fight's own poses (wind-up, strike, recover) and deaths are untouched.
- `src/game.js` `bsScaled` / `bsSrc`: a cell drawn at another size than its art is resampled once (smooth, inner detail sharpened
  again), kept in a cache bounded by memory (40 MB, 16 MB on a phone; oldest out first). On low detail (`src/detail.js`) the
  sharpening, the only read-back, is skipped. Corpses and ridden horses go through the same blit, so a body matches the creature.

- `CMAT` in `src/creature-motion.js` (used by `bsCell` in `src/game.js`): a painted boss's material. `shade` is the colour its shadows
  fall to (gold darkens to bronze, not to grey), `gloss` deepens the contrast as metal does, `a` makes it a little see-through (the
  King's reflections, .86). Only the painted pixels change.

- `cmStride` / `CMP` in `src/creature-motion.js` (used by `bestiaryPose`): a ceiling on how fast a charging creature's legs cycle.
  The newer creatures' walks are locked to the ground with the stride measured from the clip, so feet never slide; but most have
  only a walk, and at a charge a bear's legs cycled 6.5 times a second, a boar's and a rat's over 9. On a 30-frame phone that is
  three or four pictures a cycle (the deer showed 4 of its 8 frames): a flicker, not a run. The ceiling is `6.4 − 1.7 × size`
  cycles a second, kept between 3.2 and 5.6; past it the stride lengthens, as a running animal's does. At a stroll nothing changes,
  nor for the orc and the other two-legged creatures, whose charge is under the ceiling. **A call taken here:** it trades a little
  foot slide at full charge for legs the eye can follow; set `CMP.max` and `CMP.min` to 99 to have the old lock back.

- `cmIdle` / `cmMelt` in `src/creature-motion.js` (used by `bsLayoutPose` and `drawBestiary`): the newer creatures stand in four to
  eight frames held about a third of a second each, a sway in jerks. Each frame now melts into the next over the second half of its
  time (the nearer frame whole, the other over it), so the sway is one movement: an orc standing for 2.4 seconds showed 4 different
  pictures and now shows 16. Not on low detail (it is a second draw) and not for a see-through coat.

- `cmTurn` / `CMT` in `src/creature-motion.js` (wraps `bestiaryPose`): a creature that turned about did so in one frame. Standing
  and walking, its drawn facing now steps through the facings between, the short way round, one every 55 ms (half a turn in under
  a quarter of a second); a facing that flickers back within one step is never shown. An attack, a hit and their recovery keep
  the facing the fight gave them, at once.

## Tuning

`CMO` in `src/creature-motion.js` is the whole table: `br` share of the height the top rises with a breath, `pw` 1 the whole body or 2
legs planted, `hz` breaths a second, `bob` and `sway` pixels while walking, `lean` pixels of slow sway standing. A kind that is not
in the table is drawn as before.

## Cost

One frame with sixty standing creatures of twelve kinds on screen (headless Chromium, 1280 x 720, best of two runs of 200 frames,
twice): 6.6 and 6.9 ms before, 5.4 and 9.7 ms after. The run-to-run spread is larger than any difference. A breath is three or four
draws of bands in place of one; a melt is two draws; a resampled cell is drawn one to one.

## Checks

`tests/bestiary-smoke` (section 6): each of the eight is no longer one frozen picture, still shows the stand pose, its legs stay
still when held and play every walk column on the move; a scaled creature is resampled once and kept; an orc that turns about
passes through the facings between.

Pictures: the project folder `creatures-look/` (standing, walking, bosses; before above, after below).
