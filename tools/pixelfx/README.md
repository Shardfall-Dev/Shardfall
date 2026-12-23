# pixelfx effects, baked for Anniabreen

`node tools/pixelfx/bake.mjs` runs the effects, draws every frame in our palette and writes `src/pixelfx-art.js`; then rebuild with `build.sh`.
It needs Node and Python with Pillow. `--preview DIR` also writes each sheet as a picture.

- `vendor/`: the part of [pixelfx](https://github.com/patch-gg/pixelfx) we use, copied unchanged from commit `5294518ce7c72e48b6100a744596e0acf57f2826`:
  its core and the effects named in `bake.mjs`. MIT License, Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez. `vendor/LICENSE` and
  `vendor/NOTICE.md` must stay, and so must the credit in the game's Options window.
- `own/`: effects of our own written against the same painter (the wound's spray, the dust of a falling body).
- `bake.mjs`: the table of sheets (effect, palette, stretch of time, frame rate). `pack.py` cuts each sheet to 256 colours.

The game (`src/spellfx.js`, `VFX.px` and `VFX.pxLoop`) only draws the finished pictures. To add an effect: copy its file from the same commit, add a
row to the table, bake, and draw it with `VFX.px('name', x, y, options)`. Leave out what an effect lays on the ground (`front: true`): pixelfx
draws side-on, and our ground is isometric.
