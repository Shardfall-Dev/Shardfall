#!/usr/bin/env python3
"""Backpack tiles for armour, helmets, shields and the cloak/robe, baked from the equipment-art atlas (src/equipment-art.js).

Until now these items only showed their picture when the "new equipment art" setting was on; with it off the backpack drew a
generated silhouette square (Asmax, 2026-12-03: plate arms and plate legs were "just nothing"). This bakes each item's piece of the
atlas into a real 64 px tile (iconize.py: 58 px fit, dark outline) so the picture shows with the setting on or off, and
src/mattint.js tints it in any material like every other tile. 0 Ludo credits, no Blender.

    python3 tools/art-pipeline/icons/bake_gear_art_icons.py [--out assets/backpack-icons/v1.0.5/icons_64] [id ...]
"""
import base64, io, json, os, re, subprocess, sys, tempfile
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ea = open(os.path.join(ROOT, 'src/equipment-art.js')).read()
G = json.loads(re.search(r'const GEAR_ART = (\{.*?\});\n', ea, re.S).group(1))
atlas = Image.open(io.BytesIO(base64.b64decode(G['art'].split(',')[1]))).convert('RGBA')
gj = open(os.path.join(ROOT, 'src/gear.js')).read()
MAP = dict(re.findall(r"(\w+): '(\w+)'", re.search(r'GEAR\.ART = (\{[\s\S]*?\});', gj).group(1)))
WEAPONS = {'sword', 'waraxe', 'hammer', 'mace', 'spear', 'shortbow', 'crossbow'}   # these already have painted tiles
DEFAULT = sorted(i for i in MAP if i not in WEAPONS)
def main():
    a = sys.argv[1:]; out = 'assets/backpack-icons/v1.0.5/icons_64'
    if '--out' in a: i = a.index('--out'); out = a[i + 1]; del a[i:i + 2]
    os.makedirs(out, exist_ok=True); tmp = tempfile.mkdtemp()
    for iid in (a or DEFAULT):
        x, y, w, h = G['rect'][MAP[iid]]; src = os.path.join(tmp, iid + '.png')
        atlas.crop((x, y, x + w, y + h)).save(src)
        subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools/art-pipeline/icons/iconize.py'), src, os.path.join(out, iid + '.png')])
        print('baked', iid, '<-', MAP[iid])
main()
