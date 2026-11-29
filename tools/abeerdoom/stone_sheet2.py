#!/usr/bin/env python3
"""Comparison sheet for Abeerdoom stone v2: a castle ring of cw blocks with merlon masks, round and gate towers, a parapet run on a
bridge deck and every mask, beside a Shardfall human.   python3 tools/abeerdoom/stone_sheet2.py [--out DIR] [--zoom 2]"""
import os, sys, json, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import stone_sheet as v1s
ROOT = v1s.ROOT; KIT = os.path.join(ROOT, 'assets', 'art', 'abeerdoom', 'stone-v2')
MAN = json.load(open(os.path.join(KIT, 'manifest.json')))['pieces']; _c = {}
def spr(n):
    if n not in _c: _c[n] = Image.open(os.path.join(KIT, 'pieces', n + '.png')).convert('RGBA')
    return _c[n], MAN[n]['pivot']
def flag_diamond(lift=0):
    t = Image.open(os.path.join(ROOT, 'assets/art/abeerdoom/stone-v1/ludo/tex_flagstone.webp')).convert('RGB').resize((256, 256)); a = np.asarray(t, float) / 255
    out = np.zeros((32, 64, 4), np.uint8)
    for j in range(32):
        for i in range(64):
            X, Y = i + 0.5 - 32, j + 0.5; x = (X / 32 + Y / 16) / 2; y = (Y / 16 - X / 32) / 2
            if 0 <= x < 1 and 0 <= y < 1:
                c = a[int((y / 1.2 % 1) * 256), int((x / 1.2 % 1) * 256)] * 0.95; out[j, i] = (*(np.clip(c, 0, 1) * 255).astype(np.uint8), 255)
    return Image.fromarray(out, 'RGBA')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=KIT); ap.add_argument('--zoom', type=int, default=2); a = ap.parse_args()
    W, Hh = 1400, 1240; S = Image.new('RGBA', (W, Hh), (46, 48, 52, 255)); labels = []
    grass, water = v1s.ground('tile_meadow.webp'), v1s.ground('tile_shallow.webp'); hum, hp = v1s.human(7)
    def sp(o, x, y): return (o[0] + int((x - y) * 32), o[1] + int((x + y) * 16))
    def put(im, piv, p, dz=0): S.alpha_composite(im, (p[0] - piv[0], p[1] - piv[1] - dz))
    # ---- castle ring
    o = (330, 180); X0, Y0, X1, Y1 = 0, 0, 12, 9
    towers = [(0, 0), (9, 0), (0, 6), (9, 6)]; gates = [(3, 7), (7, 7)]
    solid = set(); cover = set()
    for (tx, ty) in towers:
        for i in range(3):
            for j in range(3): solid.add((tx + i, ty + j)); cover.add((tx + i, ty + j))
    for (tx, ty) in gates:
        for i in range(2):
            for j in range(2): solid.add((tx + i, ty + j)); cover.add((tx + i, ty + j))
    for x in range(X0, X1):
        for y in range(Y0, Y1):
            ring = x < 2 or x >= 10 or y < 2 or y >= 7
            if ring and not (y >= 7 and 5 <= x <= 6): solid.add((x, y))
    for x in range(-1, 14):
        for y in range(-1, 11):
            p = sp(o, x, y); S.alpha_composite(grass, (p[0] - 32, p[1]))
    items = []
    for (x, y) in solid:
        if (x, y) in cover: continue
        m = (0 if (x, y - 1) in solid else 1) | (0 if (x + 1, y) in solid else 2) | (0 if (x, y + 1) in solid else 4) | (0 if (x - 1, y) in solid else 8)
        v = (x * 7 + y * 13 + x * y) % 2; items.append((x + y, 0, 'cw_m%d_v%d' % (m, v), (x, y)))
    for k, (tx, ty) in enumerate(towers): items.append((tx + ty + 4, 1, 'tower_v%d' % (k % 2), (tx, ty)))
    for k, (tx, ty) in enumerate(gates): items.append((tx + ty + 2, 1, 'gatetower_v%d' % k, (tx, ty)))
    items.append((5 + 8 + 1, 2, 'human', (5.5, 8.5)))
    for _, _, n, (x, y) in sorted(items, key=lambda t: (t[0], t[1])):
        if n == 'human': put(hum, hp, sp(o, x, y))
        else: im, piv = spr(n); put(im, piv, sp(o, x, y))
    labels.append((20, 8, 'weathered castle: cw_m<mask>_v<0|1> blocks, tower_v0/1 (3x3), gatetower_v0/1 (2x2), human at the gate'))
    # ---- bridge deck with parapets
    ob = (1000, 180); lift = 35; deck = flag_diamond()
    for x in range(0, 5):
        for y in range(0, 4):
            p = sp(ob, x, y); S.alpha_composite(water, (p[0] - 32, p[1]))
    d = ImageDraw.Draw(S)
    for x in range(0, 5):                                                                      # stone skirt under the deck (south and east faces)
        for y in range(0, 4):
            p = sp(ob, x, y)
            if y == 3: d.polygon([(p[0] - 32, p[1] + 16 - lift), (p[0], p[1] + 32 - lift), (p[0], p[1] + 32), (p[0] - 32, p[1] + 16)], fill=(118, 118, 112, 255))
            if x == 4: d.polygon([(p[0], p[1] + 32 - lift), (p[0] + 32, p[1] + 16 - lift), (p[0] + 32, p[1] + 16), (p[0], p[1] + 32)], fill=(92, 92, 88, 255))
    for x in range(0, 5):
        for y in range(0, 4):
            p = sp(ob, x, y); S.alpha_composite(deck, (p[0] - 32, p[1] - lift))
    bi = []
    for x in range(0, 4): bi += [(x + 0, 'parapet_x_v%d' % (x % 3), (x, 0)), (x + 3, 'parapet_x_v%d' % ((x + 1) % 3), (x, 4))]
    for y in range(0, 4): bi += [(y, 'parapet_y_v%d' % (y % 3), (0, y)), (y + 5, 'parapet_y_v%d' % ((y + 2) % 3), (5, y))]
    # x runs along the north (y = 0) and south (y = 4) lines of the deck (4 deep in y), y runs along x = 0 and x = 5
    bi += [(0, 'bridgepost_v0', (0, 0)), (5, 'bridgepost_v0', (5, 0)), (4, 'bridgepost_v0', (0, 4)), (9, 'bridgepost_v0', (5, 4))]
    bi.append((3, 'human', (2.5, 2.0)))
    # draw order by the line's front corner
    def key(t):
        n, (x, y) = t[1], t[2]; w = 1 if n.startswith('parapet_x') else 0; hh = 1 if n.startswith('parapet_y') else 0
        return x + w + y + hh + (0.5 if 'post' in n else 0)
    for t in sorted(bi, key=key):
        n, (x, y) = t[1], t[2]
        if n == 'human': put(hum, hp, sp(ob, x, y), lift)
        else: im, piv = spr(n); put(im, piv, sp(ob, x, y), lift)
    labels.append((880, 8, 'bridge deck: parapet_x/y_v0..2 + bridgepost_v0 (corner-centred)'))
    # ---- every mask, v0 (top) and v1 (bottom)
    for v in (0, 1):
        for m in range(16):
            cx, cy = 50 + m * 84, 800 + v * 200
            S.alpha_composite(grass, (cx - 32, cy)); im, piv = spr('cw_m%d_v%d' % (m, v)); put(im, piv, (cx, cy))
            labels.append((cx - 18, cy + 38, 'm%d v%d' % (m, v)))
    labels.append((20, 742, 'all 16 merlon masks, variant 0 (row 1) and variant 1 with arrow slits (row 2); bit 1 N (y-1), 2 E (x+1), 4 S (y+1), 8 W (x-1)'))
    z = a.zoom; B = S.resize((W * z, Hh * z), Image.NEAREST); dr = ImageDraw.Draw(B)
    try: f = ImageFont.load_default(size=7 * z)
    except Exception: f = ImageFont.load_default()
    for x, y, t in labels: dr.text((x * z, y * z), t, fill=(235, 232, 220, 255), font=f)
    os.makedirs(a.out, exist_ok=True); B.save(os.path.join(a.out, 'stone-v2-sheet.png')); S.save(os.path.join(a.out, 'stone-v2-sheet_1x.png')); print('ok', B.size)
if __name__ == '__main__': main()
