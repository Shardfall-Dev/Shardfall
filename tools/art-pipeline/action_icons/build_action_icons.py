#!/usr/bin/env python3
"""Action bar icons for the actions that showed letters: glyph designs (glyphs.py) -> Blender relief renders (render_glyphs.py) ->
64 px tiles on the spell signs' pane and frame -> assets/action-icons/v1/<id>.png, plus a contact sheet.

    python3 tools/art-pipeline/action_icons/build_action_icons.py [--blender PATH] [--work work/action-icons] [--skip-render]
"""
import argparse, base64, io, json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..')); sys.path.insert(0, HERE)
import glyphs
ap = argparse.ArgumentParser(); ap.add_argument('--blender', default=os.environ.get('BLENDER', 'blender')); ap.add_argument('--work', default='work/action-icons'); ap.add_argument('--skip-render', action='store_true')
ap.add_argument('--out', default='assets/action-icons/v1'); o = ap.parse_args()
W = os.path.join(ROOT, o.work); os.makedirs(W, exist_ok=True); OUT = os.path.join(ROOT, o.out); os.makedirs(OUT, exist_ok=True)
if not o.skip_render:
    json.dump(glyphs.G, open(os.path.join(W, 'glyphs.json'), 'w'))
    subprocess.run([o.blender, '-b', '--factory-startup', '--python-exit-code', '1', '-P', os.path.join(HERE, 'render_glyphs.py'), '--', os.path.join(W, 'glyphs.json'), os.path.join(W, 'r')], check=True, stdout=subprocess.DEVNULL)
# the frame: a spell sign tile (src/magery-art.js, 64 px cells) with its picture cut out
src = open(os.path.join(ROOT, 'src', 'magery-art.js'), encoding='utf8').read()
atlas = Image.open(io.BytesIO(base64.b64decode(re.search(r'data:image/jpeg;base64,([A-Za-z0-9+/=]+)', src).group(1)))).convert('RGB')
tile = atlas.crop((0, 0, 64, 64)); RIM = 5
mask = Image.new('L', (64, 64), 0); ImageDraw.Draw(mask).rectangle((RIM, RIM, 63 - RIM, 63 - RIM), fill=255); mask = mask.filter(ImageFilter.GaussianBlur(.6))
def outline(im, col=(28, 20, 14)):
    a = np.array(im); al = a[..., 3] > 40; from scipy import ndimage as ndi
    ring = ndi.binary_dilation(al, iterations=1) & ~al; out = a.copy(); out[ring] = (*col, 255); return Image.fromarray(out)
INNER = 64 - 2 * RIM - 2
def tile_for(gid):
    em = Image.open(os.path.join(W, 'r', gid + '.png')).convert('RGBA')
    em = em.resize((INNER, INNER), Image.LANCZOS); em = outline(em)
    pane = Image.new('RGB', (64, 64), (18, 20, 26)); px = np.array(pane).astype(float)
    yy, xx = np.mgrid[0:64, 0:64]; d = np.hypot(xx - 31.5, yy - 31.5) / 32; col = np.array([int(glyphs.glow(gid)[i:i + 2], 16) for i in (0, 2, 4)])
    px += (np.clip(1 - d * 1.15, 0, 1)[..., None] ** 2) * col * .22; pane = Image.fromarray(np.clip(px, 0, 255).astype('uint8'))
    pane.paste(em, (RIM + 1, RIM + 1), em)
    t = tile.copy(); t.paste(pane, (0, 0), mask); return t.convert('RGBA')
tiles = {}
for gid in glyphs.IDS:
    tiles[gid] = tile_for(gid); tiles[gid].save(os.path.join(OUT, 'act_' + gid + '.png'))
cols = 13; rows = -(-len(tiles) // cols); S = 4; cs = Image.new('RGB', (cols * 72 * S // 2, rows * 84 * S // 2), (60, 52, 44)); dr = ImageDraw.Draw(cs)
for i, gid in enumerate(glyphs.IDS):
    t = tiles[gid].resize((64 * S // 2, 64 * S // 2), Image.NEAREST); x, y = (i % cols) * 72 * S // 2 + 4 * S // 2, (i // cols) * 84 * S // 2 + 2 * S // 2; cs.paste(t, (x, y)); dr.text((x, y + 66 * S // 2), gid[:14], fill=(230, 220, 200))
cs.save(os.path.join(W, 'contact.png')); print('tiles', len(tiles), 'contact', cs.size)
