#!/usr/bin/env python3
"""Backpack icons for the cloth pieces that no atlas or sheet draws: shirt, tabard, cloth gloves (GM equipment Stage 4b).

shirt, tabard: the Ludo outfit models (common_rigged.glb, tabard_rigged.glb) with only the garment's triangles kept (render_glb_icon.js
`clip=` fractions of the model box), lit from the front, then iconize.py. cloth_gloves: the baked leather gloves tile moved to
undyed linen (hue, saturation and value remapped, shading kept). 0 Ludo credits, no Blender.

    THREE_DIR=/tmp/glbicon/node_modules/three python3 tools/art-pipeline/icons/make_cloth_icons.py [--out assets/backpack-icons/v1.0.6/icons_64]
"""
import colorsys, os, subprocess, sys, tempfile
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); T = os.path.join(ROOT, 'tools/art-pipeline/icons')
JOBS = {'shirt': ('assets/art/ludo/outfits/v1.0.0/model/common_rigged.glb', 'tilt=0&spin=0&exposure=1.3&clip=0.1,0.9,0.15,0.52'),
        'tabard': ('assets/art/ludo/outfits/v1.1.0/model/tabard_rigged.glb', 'tilt=0&spin=0&exposure=1.3&clip=0.33,0.67,0.2,0.72')}
def linen(src, dst):
    im = Image.open(src).convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0: continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s < .12: continue   # outline and rivets keep their grey
            r, g, b = colorsys.hsv_to_rgb(.115, min(.28, s * .38), min(1, .30 + v * .78)); px[x, y] = (int(r * 255), int(g * 255), int(b * 255), a)
    im.save(dst)
def main():
    a = sys.argv[1:]; out = 'assets/backpack-icons/v1.0.6/icons_64'
    if '--out' in a: out = a[a.index('--out') + 1]
    os.makedirs(out, exist_ok=True); tmp = tempfile.mkdtemp()
    for iid, (glb, q) in JOBS.items():
        big = os.path.join(tmp, iid + '.png')
        subprocess.check_call(['node', os.path.join(T, 'render_glb_icon.js'), os.path.join(ROOT, glb), big, q])
        subprocess.check_call([sys.executable, os.path.join(T, 'iconize.py'), big, os.path.join(out, iid + '.png')])
    linen(os.path.join(ROOT, 'assets/backpack-icons/v1.0.5/icons_64/leather_gloves.png'), os.path.join(out, 'cloth_gloves.png'))
main()
