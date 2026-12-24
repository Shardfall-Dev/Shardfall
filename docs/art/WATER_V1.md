# Moving water (water-v1)

Asmax accepted the sample on 2026-12-23. The drawing is in `src/water.js` (`WTR`); it replaces the shore foam flipbook of the world effects and the painted foam line.

- **What it draws:** surf that runs up and leaves the sand wet, two lines of breakers, shallows, and wind lines on open water. Rivers, moats and ponds get small lapping only: how strong the surf is depends on how open the water is (7 tiles from land) and how sandy the bank is. Drawing only: no rule, tile, save or server message changes.
- **How:** right after the ground, before anything stands on it, one WebGL picture is copied over the view. It is redrawn seven times a second or when the view moves more than 48 px. Two maps of the 112 x 112 tiles round the view steer it (distance to the shore, kind of tile).
- **No hitch:** the maps for the next stretch are made in slices of about 2 ms a frame once the view comes within 14 tiles of the edge. In the sample the same work stopped one frame for 24 to 67 ms.
- **Lighter version:** four pictures a second, a quarter of the pixels, no wind lines. Used with Options > Reduced effects and by itself when frames run long (`VFX.dens` under .6).
- **Without WebGL**, after a lost graphics context, or with `?water=old`: the still painted shore as before.
- **Tests:** `tests/world-smoke/water.py`. Tuning: numbers at the top of `src/water.js` and in the shader.

## Source and licence

The wave maths and the palette are adapted from "Pixel water and 2.5D layers", https://github.com/cayden970207/pixel-water-and-25d-layers, commit d6106a27308fcb06f6b93765408a9f91769f115f. None of its files are in the game.

```
Dual License — pixel-water-and-25d-layers (Pixel Barista)

1. Visual Showcase Samples (`samples/`): CC0 1.0 Universal (Public Domain)
   https://creativecommons.org/publicdomain/zero/1.0/

2. Shaders, Templates, Scripts & Documentation (`shaders/`, `templates/`, `scripts/`, `references/`, `*.md`): MIT License

Copyright (c) 2026 cayden970207

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
