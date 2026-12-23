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

## Tuning

`CMO` in `src/creature-motion.js` is the whole table: `br` share of the height the top rises with a breath, `pw` 1 the whole body or 2
legs planted, `hz` breaths a second, `bob` and `sway` pixels while walking, `lean` pixels of slow sway standing. A kind that is not
in the table is drawn as before.

## Checks

`tests/bestiary-smoke` (section 6): each of the eight is no longer one frozen picture, still shows the stand pose, its legs stay
still when held and play every walk column on the move; a scaled creature is resampled once and kept.

Pictures: the project folder `creatures-look/` (standing, walking, bosses; before above, after below).
