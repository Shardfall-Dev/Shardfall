#!/usr/bin/env python3
"""Backpack icons for the furniture (SBX-1a): each piece's own painting from the environment kits (src/envkit-art*.js), facing 0,
scaled down to fit a 64 px cell (never up), centred. Writes assets/backpack-icons/v1.0.8/icons_64/<item id>.png (SBX-1b: the home
crafting stations, SF.FURN.STATIONS, go to the next pack, assets/backpack-icons/v1.0.9/icons_64; SBX-9: the rares, SF.RARES, to
assets/backpack-icons/v1.0.10/icons_64; the finds for the tiered roll, SF.RARES.MORE, to
assets/backpack-icons/v1.0.14/icons_64; CRAFT-07: every piece added after those, assets/backpack-icons/v1.0.11/icons_64); then run
python3 tools/embed_backpack_icons.py to fold them into src/backpack-icons.js. Needs node and Pillow.

usage: python3 tools/furniture/make_icons.py
"""
import base64, io, json, os, subprocess, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'backpack-icons', 'v1.0.8', 'icons_64')
OUT_ST = os.path.join(ROOT, 'assets', 'backpack-icons', 'v1.0.9', 'icons_64')   # SBX-1b
OUT_RARE = os.path.join(ROOT, 'assets', 'backpack-icons', 'v1.0.10', 'icons_64')   # SBX-9
OUT_MORE = os.path.join(ROOT, 'assets', 'backpack-icons', 'v1.0.14', 'icons_64')   # SF.RARES.MORE
OUT_C7 = os.path.join(ROOT, 'assets', 'backpack-icons', 'v1.0.11', 'icons_64')   # CRAFT-07: the housing-goods catalogue
OLD = {f for d in (OUT, OUT_ST, OUT_RARE) for f in (os.listdir(d) if os.path.isdir(d) else [])}   # packs already shipped keep their icons
JS = r"""
const fs = require('fs'), path = require('path'), vm = require('vm'), root = process.argv[1];
const ctx = { ENV_ATLAS: {}, ENV_SPR: {}, ENV_COL: {} }; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(root, 'src')).filter(f => /^envkit-art.*\.js$/.test(f))) vm.runInContext(fs.readFileSync(path.join(root, 'src', f), 'utf8'), ctx);
const SF = require(path.join(root, 'shared', 'game-rules-adapter.js')).load().SF, out = {};
for (const [id] of SF.FURN.LIST) { const a = SF.FURN.art(id, 0), s = ctx.ENV_SPR[a[0]]; out[id] = { s, atlas: ctx.ENV_ATLAS[s[0]], st: !!SF.FURN.stationOf(id) }; }
for (const [id] of SF.RARES.LIST) { const a = SF.FURN.art(id, 0), s = ctx.ENV_SPR[a[0]]; out[id] = { s, atlas: ctx.ENV_ATLAS[s[0]], rare: true }; }
for (const [id] of SF.RARES.MORE) { const a = SF.FURN.art(id, 0), s = ctx.ENV_SPR[a[0]]; out[id] = { s, atlas: ctx.ENV_ATLAS[s[0]], more: true }; }
process.stdout.write(JSON.stringify(out));
"""
data = json.loads(subprocess.check_output(['node', '-e', JS, ROOT]))
atlases = {}
os.makedirs(OUT, exist_ok=True); os.makedirs(OUT_ST, exist_ok=True); os.makedirs(OUT_RARE, exist_ok=True); os.makedirs(OUT_C7, exist_ok=True); os.makedirs(OUT_MORE, exist_ok=True)
for iid, v in data.items():
    s = v['s']
    if s[0] not in atlases:
        atlases[s[0]] = Image.open(io.BytesIO(base64.b64decode(v['atlas'].split(',', 1)[1]))).convert('RGBA')
    im = atlases[s[0]].crop((s[1], s[2], s[1] + s[3], s[2] + s[4]))
    bb = im.getbbox()
    if bb: im = im.crop(bb)
    k = min(1.0, 58 / max(im.width, im.height))
    if k < 1: im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    cell = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
    cell.paste(im, ((64 - im.width) // 2, (64 - im.height) // 2), im)
    d = OUT_MORE if v.get('more') else OUT_RARE if v.get('rare') else OUT_ST if v.get('st') else OUT if iid + '.png' in OLD else OUT_C7
    cell.save(os.path.join(d, iid + '.png'))
print('wrote %d icons to %s, %s, %s and %s' % (len(data), os.path.relpath(OUT_MORE, ROOT), os.path.relpath(OUT, ROOT), os.path.relpath(OUT_ST, ROOT), os.path.relpath(OUT_RARE, ROOT)))
