# Ship art v1 (Ludo model, rendered in Blender)

Player ships (`src/ships.js`, rules `shared/ships.js`) were a flat drawn deck with one boom. They are now a Ludo-made medieval
cog: one reference image (`create3DModelImage`, 0.5 credits) and one 3D model (`create3DModel`, prop, 4 credits), 4.5 credits for the sloop (`sloop.glb`) and 4.5 more for the two-masted caravel (`caravel.glb`, added 2026-12-12), with Asmax's go-ahead on 2026-12-12. The inputs are `assets/art/ludo/ships/v1/sloop.glb` and `caravel.glb` (Ludo asset URLs expire, so it is committed).

- `tools/ships/render_ships.py` imports the GLB, fits it to the footprint (sloop 7 × 3 tiles, caravel 9 × 3; each kind has its own Ludo model), puts the deck plane at z 0 (where everyone aboard stands), cuts the hull below the waterline and
  renders four facings (0 north, 1 east, 2 south, 3 west, the bow's world direction) with the game camera of `tools/envkit`.
  Two layers per facing: **hull** (hull, deck and rails, under everyone aboard) and **rig** (mast, sail, rigging, over them, see-through
  while you stand aboard).
- `tools/ships/pack_ships.py` halves the 2x renders, trims them, writes the review PNGs next to the GLB and `src/ships-art.js`
  (generated, `SHIP_ART[kind][facing] = { hull, rig }` as `[dataURL, dx, dy, w, h]`, offsets from the ship's centre at sea level).
- Run: `python3 -m venv work/bpyenv && work/bpyenv/bin/pip install bpy==5.3.0 numpy pillow`, then
  `work/bpyenv/bin/python tools/ships/render_ships.py --kind sloop --out work/ships/raw` and `--kind caravel --out work/ships/raw`,
  then `work/bpyenv/bin/python tools/ships/pack_ships.py --raw work/ships/raw`, then `./build.sh <current>`.
- The render paints the Ludo model (a red strake with a pale line, striped sails, warmer wood) and records each facing's waterline,
  bow, stern and mast heads, which `src/harbour.js` uses for the shadow, foam, bow curls, wake, pennants and stern lantern. The canvas
  reaches far enough below the ship's centre that no hull is cut off.
- Pier dressing (lantern posts, rope coils, crab pots, nets, rowing boats, gulls) is picture only, placed by `src/harbour.js` on any
  narrow run of boards with water on both sides and at one end. Its own props are modelled in `tools/harbour/render_harbour.py`
  (`work/bpyenv/bin/python tools/harbour/render_harbour.py`, writes `src/harbour-art.js`). No outside assets.
- Until a sprite has loaded the old polygon hull is drawn. The hatch, the open planks and the tillerman are still drawn by `src/ships.js`.
- The caravel's foremast is in the rules (`SF_SHIPS.parts(...).fore`, about 2.2 tiles ahead of the centre, measured on her sprite): nobody walks through it, offline or online.
