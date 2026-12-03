# Equipment material masks (GM equipment Stage 2, GM-003)

Every metal, hide and wood colours the gear art itself: the backpack and paper-doll icons, the worn 3D pieces of the player and
the overlays (helmet, gorget, belt, shield, weapon) of the player and NPCs. Owner request 2026-12-02: "graphics itself should just
change color not just blue square", "armor on char is not changed color", "Not only valorite. All colours."

Code: `src/mattint.js`. Test: `tests/mattint-smoke/run.py`.

## Decision: derived masks, no new sheets

The 3D sheets have no mask channel, and re-rendering every sheet with one would take a long Blender run. The mask is derived from
the pixels instead, at the moment a strip or icon is first recoloured:

| Channel | Pixels it takes | Material that lands there |
| --- | --- | --- |
| metal ("grey") | saturation below about 0.12 (soft edge 0.08 to 0.16), not near-black | the item's metal (`prim: 'metal'`, weapons with a metal); on studded leather the studs' metal (`it.sec`) |
| organic ("warm") | warm hue (R ≥ G ≥ 0.85 B), saturation above 0.05 to 0.10, brightness 20 to 150 | the item's hide (`prim: 'hide'`) or wood (`prim: 'wood'`, bows, wooden shields) |

Skin is saturated and light, so neither channel takes it; outlines and the deepest shade (brightness below about 30) keep their
pixels. Each piece sheet also contains the head, but the head piece (`piece_common_hair`) is drawn last over every piece, so a
tinted head under it never shows.

Recolour: the channel's mean brightness in that strip or icon takes the material colour exactly; lighter pixels move towards
white and darker ones towards black (the same `tone` ramp as the painted paper-doll art in `src/gear-render.js`), so rivets,
edges and highlights survive. Alpha is never changed: the silhouette and the single outline round the figure are untouched.

Colours come only from the material tables through `EQ.matColor` (`SF.METAL`, `EQ.HIDES`, `SF.WOOD`), so crafting, the GM menu
and the art agree. Default materials (iron, regular leather, pine) keep the approved art exactly. Fixed materials (cloth, bone,
dragon scale) are not tinted here; bone and dragon get their own art (helmet remodel / bone / dragon thread).

## Caches and cost

- Sprite strips: one canvas per sheet × clip × direction × material (`MT.strips`), least recently used out above 12 M pixels.
  The player's strips are built when first needed; NPC strips at most two a frame (until then the plain sheet is drawn).
- Icons: one data URL per atlas tile × material (`MT.icons`, at most 400). The atlas is decoded once from `BAG_ICONS.src`.
- Nothing is decoded at start beyond the icon atlas; sheets keep loading lazily. A full tinted suit draws in about 0.4 ms once
  cached (measured by the smoke test).
- A page opened from disk (file://) cannot read sheet pixels: the plain art is drawn (`MT.broken`). `?mattint=0` turns it off.

## Where it applies

| View | How |
| --- | --- |
| Backpack, paper-doll slots, rows, tooltips | `bagIcon` (src/equipment-ui.js): a worn item with a non-default material shows its painted tile recoloured; the old corner badge is gone. Weapons outside the gear families get it too (GM-006). Items with no painted tile keep the slot silhouette, filled in the material colour. |
| Player, per-piece armour | `drawPlayer3D`: each `piece_<leather|chain|plate>_<slot>` takes the material of the item in that slot (feet follow the leggings). |
| Player and NPC overlays | `matOver`: helmet, gorget, belt, shield and weapon sheets take their item's material. NPCs read the materials from the wardrobe (`D.pieces`, `D.shield`, `D.weapon`) or their real equipment. |
| New-art paper doll | already recoloured through its painted masks (`src/gear-render.js`). |

## Not covered yet (later stages)

- Whole-outfit sheets (robe, tabard, cloak, and NPC body outfits) are not material-tinted; the NPC outfit already takes the
  wardrobe cloth colours. Piece sheets for NPCs would let their armour take materials too.
- Quality has no visual tint (the register lists it as optional; materials were the owner's ask).
- Wrong aliases stay as they are until their art lands: studded drawn as leather, ringmail as chain (bone and dragon have piece sets of their own; boots, shoes and cloth gloves draw their own pieces).
- The paper-doll figure (default art) is the Scout portrait, not the worn gear: Stage 4.
