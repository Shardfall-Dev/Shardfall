# Action bar icons v1

78 bar actions (skills, targeting, pet orders, windows, craft and gather) had no picture and showed letters. They now have original emblems, 0 Ludo credits.

- Designs: `tools/art-pipeline/action_icons/glyphs.py`, flat shapes on a -1..1 square, one entry per action id (the bar id, for example `hide`, `tgt_nextfriend`, `ui_bag`).
- Render: `render_glyphs.py` extrudes and bevels each into a small relief in Blender (muted earthy palette, noise-textured metal, leather and parchment materials, soft top-left light).
- Tile: `build_action_icons.py` sets each emblem on the dark pane and bronze frame of the spell signs (`src/magery-art.js`), 64 px, written to `assets/action-icons/v1/act_<id>.png`, plus a contact sheet.
- Embed: `python3 tools/embed_action_icons.py` writes `src/action-icons.js` (`ACT_ICONS` atlas, `actIconId`, `actIconHtml`), included by `build.sh`.
- Game: `src/actionbar.js` and `src/padlayers.js` draw the emblem for an `act` slot with no spell sign or item picture; letters remain the fallback for anything without one.

Render on the owner's PC: `python3 tools/art-pipeline/action_icons/build_action_icons.py --blender <blender.exe>`.
