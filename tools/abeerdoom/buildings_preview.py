#!/usr/bin/env python3
"""Preview sheet for buildings-v1: a small hall in abgrey and abtomb beside the Mynoc granite one and a castle wall run, game scale and 2x.
    python3 tools/abeerdoom/buildings_preview.py [out.png]"""
import json, os, sys
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); A = os.path.join(R, 'assets', 'art')
def kit(m, a): return json.load(open(os.path.join(A, m)))['sprites'], Image.open(os.path.join(A, a)).convert('RGBA')
KITS = [kit('envkit/mining-v1/manifest.json', 'envkit/mining-v1/atlas_mining.png'), kit('abeerdoom/buildings-v1/manifest.json', 'abeerdoom/buildings-v1/atlas_abgrey.png')]
def spr(n):
    for S, at in KITS:
        if n in S: c, sx, sy, w, h, px, py = S[n]; return at.crop((sx, sy, sx + w, sy + h)), px, py
    return None
cw = {n: Image.open(os.path.join(A, 'abeerdoom/stone-v2/pieces', n + '.png')).convert('RGBA') for n in ('cw_m5_v0', 'cw_m5_v1')}
cwp = json.load(open(os.path.join(A, 'abeerdoom/stone-v2/manifest.json')))['pieces']
def building(cv, ox, oy, x0, y0, w, d, mat):
    items = []; alt = lambda n, k: n + '_b' if k & 1 and spr(n + '_b') else n
    for i in range(w):
        for ey in (0, d):
            door = ey == d and i == w // 2; win = not door and i % 3 == 1
            items.append((i + .5 + ey, alt('wall_%s%s_x' % (mat, '_doorframe' if door else '_window' if win else ''), i), i, ey))
    for j in range(d):
        for ex in (0, w): items.append((ex + j + .5, alt('wall_%s%s_z' % (mat, '_window' if j % 2 else ''), j), ex, j))
    for cx, cy in ((0, 0), (w, 0), (0, d), (w, d)): items.append((cx + cy + .02, 'corner_' + mat, cx, cy))
    roof = []
    if mat == 'granite' or True:
        far, near = 'roof_slate_far_x', 'roof_slate_near_x'; gf, gn = 'gable_%s_far_x' % mat, 'gable_%s_near_x' % mat
        for z in range(0, d, 2):
            roof += [(gf, 0, z), (gn, 0, z + 1)] + [(alt(far, i), i, z) for i in range(w)] + [(alt(near, i), i, z + 1) for i in range(w)] + [(gf, w, z), (gn, w, z + 1)]
    def put(n, x, y):
        s = spr(n)
        if s: im, px, py = s; cv.alpha_composite(im, (int(ox + (x0 + x - y - y0) * 32 - px + 0), int(oy + (x0 + x + y + y0 * 0) * 16 - px * 0 - py + 0)))
    for _, n, x, y in sorted(items): put(n, x, y)
    for n, x, y in roof: put(n, x, y)
def main():
    out = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/abeerdoom/buildings-v1-preview.png'
    cv = Image.new('RGBA', (860, 400), (86, 112, 64, 255))
    building(cv, 90, 175, 0, 0, 4, 2, 'granite'); building(cv, 370, 175, 0, 0, 4, 2, 'abgrey'); building(cv, 650, 175, 0, 0, 4, 2, 'abtomb')
    # a castle wall run (stone v2 curtain wall, mask 5 = north + south merlons), 1 tile = (32,16)
    for k in range(6):
        im = cw['cw_m5_v%d' % (k & 1)]; px, py = cwp['cw_m5_v%d' % (k & 1)]['pivot']; cv.alpha_composite(im, (int(560 + k * 32 - px), int(300 + k * 16 - py)))
    from PIL import ImageDraw
    d = ImageDraw.Draw(cv)
    for x, t in ((20, 'Mynoc granite (before)'), (300, 'abgrey (town stone)'), (590, 'abtomb (mausoleum)'), (560, 'castle curtain wall (v2)')): d.text((x, 6 if t[0] != 'c' else 230), t, fill=(255, 255, 255, 255))
    big = cv.resize((cv.width * 2, cv.height * 2), Image.NEAREST); sheet = Image.new('RGBA', (cv.width * 2, cv.height * 3 + 10), (20, 20, 24, 255)); sheet.paste(cv, (0, 0)); sheet.paste(big, (0, cv.height + 10))
    sheet = Image.new('RGBA', (big.width, cv.height + big.height + 10), (20, 20, 24, 255)); sheet.paste(cv, (0, 0)); sheet.paste(big, (0, cv.height + 10))
    sheet.convert('RGB').save(out); print('wrote', out)
if __name__ == '__main__': main()
