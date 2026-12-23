# pixelfx effects, baked for Anniabreen

`node tools/pixelfx/bake.mjs` runs the effects, draws every frame in our palette and writes `src/pixelfx-art.js`; then rebuild with `build.sh`.
It needs Node and Python with Pillow. `--preview DIR` also writes each sheet as a picture.

- `vendor/`: the part of [pixelfx](https://github.com/patch-gg/pixelfx) we use, copied unchanged from commit `5294518ce7c72e48b6100a744596e0acf57f2826`:
  its core and the effects named in `sheets/`. MIT License, Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez. `vendor/LICENSE` and
  `vendor/NOTICE.md` must stay, and so must the credit in the game's Options window.
- `own/`: effects of our own written against the same painter. `own/magic.js` holds several, one per export (`./own/magic.js#seal`), painted in
  greys: the game tints them with a spell's four colours (`tint: true`, `pal` in `VFX.px`). `own/spells.js` holds the three spell missiles (grey, nose along +x on the origin) and the two great fires.
- `sheets/`: the tables (effect, palette, stretch of time, frame rate). `combat.mjs` makes `src/pixelfx-art.js`; `bake.mjs --set world` reads
  `world.mjs` and makes `src/pixelfx-art-world.js`. `lazy: true` leaves a rare sheet undecoded until it is first asked for.
- `bake.mjs` draws the frames, `pack.py` cuts each sheet to 256 colours.

The game (`src/spellfx.js`, `VFX.px` and `VFX.pxLoop`) only draws the finished pictures. To add an effect: copy its file from the same commit, add a
row to the table, bake, and draw it with `VFX.px('name', x, y, options)`.
Give it a `pri`: what goes first when too much happens at once is ranked in `docs/art/EFFECTS_AUDIT.md`. Leave out what an effect lays on the ground (`front: true`): pixelfx
draws side-on, and our ground is isometric.

The world set is drawn by `src/worldfx.js`: `WFX.play('w_name', x, y, options)`, or one line in its `EV` table to tie a picture to a sound.
