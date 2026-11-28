#!/usr/bin/env python3
"""Animated preview of a layout creature at native scale: every animation (rows) in every direction (columns), each cell
playing at its own manifest timing (walk at the creature's speed through strideTiles), on a dark ground.

    python3 tools/art-pipeline/bestiary_gif.py assets/bestiary/v1.2.0 orc docs/art/orc-pilot/orc_preview.gif [--speed 4.0] [--variant ash]
"""
import argparse, json, os
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser(); ap.add_argument('pack'); ap.add_argument('id'); ap.add_argument('out')
ap.add_argument('--speed', type=float, default=4.0, help='walk speed in tiles per second (the orc moves at 4.0)')
ap.add_argument('--seconds', type=float, default=3.0); ap.add_argument('--tick', type=int, default=40); o = ap.parse_args()
man = json.load(open(os.path.join(o.pack, 'manifest.json'))); mob = next(m for m in man['mobs'] if m['id'] == o.id)
FW, FH = man['frame']['width'], man['frame']['height']; PX, PY = man['frame']['pivot']; L = mob['layout']['animations']
sheet = Image.open(os.path.join(o.pack, mob['atlas'])).convert('RGBA')
order = [a for a in ('idle', 'walk', 'attack', 'hit', 'death') if a in L]; dirs = man['rows']


def col_at(an, ms):
    A = L[an]
    if an == 'walk' and A.get('strideTiles'):
        n = len(A['frames']); return A['frames'][int(((ms / 1000 * o.speed / A['strideTiles']) % 1) * n) % n]
    tot = sum(A['durationMs']); t = ms % (tot + (600 if not A.get('loop') else 0))   # one-shots hold their last frame a moment
    for f, d in zip(A['frames'], A['durationMs']):
        if t < d: return f
        t -= d
    return A['frames'][-1]


lab = 46; frames = []
for k in range(int(o.seconds * 1000 / o.tick)):
    im = Image.new('RGBA', (lab + FW * len(dirs), 16 + FH * len(order)), (44, 41, 37, 255)); d = ImageDraw.Draw(im)
    for j, dn in enumerate(dirs): d.text((lab + j * FW + FW // 2 - 6, 2), dn, fill=(200, 190, 170))
    for i, an in enumerate(order):
        d.text((4, 16 + i * FH + FH // 2), an, fill=(200, 190, 170)); c = col_at(an, k * o.tick)
        for j in range(len(dirs)):
            x, y = lab + j * FW, 16 + i * FH; d.ellipse((x + PX - 14, y + PY - 5, x + PX + 14, y + PY + 5), fill=(30, 28, 25))
            im.alpha_composite(sheet.crop((c * FW, j * FH, c * FW + FW, j * FH + FH)), (x, y))
    frames.append(im.convert('RGB').quantize(255, method=Image.Quantize.MEDIANCUT))
frames[0].save(o.out, save_all=True, append_images=frames[1:], duration=o.tick, loop=0, optimize=True)
print('bestiary_gif: %d frames, %dx%d -> %s' % (len(frames), frames[0].width, frames[0].height, o.out))
