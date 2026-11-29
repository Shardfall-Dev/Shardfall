#!/usr/bin/env python3
"""Calibration sheet for Abeerdoom stone v1: the four pieces (plus an assembled run) at true game scale next to a Shardfall human,
a Mynoc door and a cobbled street tile.   python3 tools/abeerdoom/stone_sheet.py [--out DIR] [--zoom 3]
Reads assets/art/abeerdoom/stone-v1/pieces/*.png, the mining-v1 atlas, the embedded human idle strip in src/assets.js and the
world-v1 Ludo ground tiles. Writes stone-v1-calibration.png (zoomed, nearest) and stone-v1-calibration_1x.png."""
import os, re, io, json, base64, argparse
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
KIT = os.path.join(ROOT, 'assets', 'art', 'abeerdoom', 'stone-v1')
def ground(name):
    im = Image.open(os.path.join(ROOT, 'assets/art/envkit/world-v1/ludo', name)).convert('RGBA').resize((64, 32), Image.LANCZOS); return im
def piece(pid): return Image.open(os.path.join(KIT, 'pieces', pid + '.png')).convert('RGBA'), tuple(json.load(open(os.path.join(KIT, 'manifest.json')))['pieces'][pid]['pivot'])
def atlas(name):
    m = json.load(open(os.path.join(ROOT, 'assets/art/envkit/mining-v1/manifest.json')))['sprites'][name]
    a = Image.open(os.path.join(ROOT, 'assets/art/envkit/mining-v1/atlas_mining.png')).convert('RGBA'); _, sx, sy, w, h, px, py = m
    return a.crop((sx, sy, sx + w, sy + h)), (px, py)
def human(row=7):
    s = open(os.path.join(ROOT, 'src/assets.js')).read()
    m = re.search(r'"Idle": \{"n": 1, "fps": 1, "loop": true, "mk": null, "src": "data:image/png;base64,([A-Za-z0-9+/=]+)"', s)
    im = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA'); return im.crop((0, row * 128, 128, row * 128 + 128)), (64, 106)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=KIT); ap.add_argument('--zoom', type=int, default=3); a = ap.parse_args()
    W, Hh = 880, 470; S = Image.new('RGBA', (W, Hh), (46, 48, 52, 255)); labels = []
    grass, water, setts = ground('tile_meadow.webp'), ground('tile_shallow.webp'), atlas('ground_setts_1')[0]
    def tilepos(o, i, j): return (o[0] + (i - j) * 32, o[1] + (i + j) * 16)       # screen of tile (i,j)'s top vertex
    def put(img, piv, vx, vy): S.alpha_composite(img, (vx - piv[0], vy - piv[1]))
    def gt(img, vx, vy): S.alpha_composite(img, (vx - 32, vy))
    # assembled run: corner at (0,0), walls along +x (a,b) and +y (a,b); drawn back to front
    o = (130, 150); order = []
    for (i, j, pid) in [(0, 0, 'corner_se'), (1, 0, 'wall_x_b'), (2, 0, 'wall_x_a'), (3, 0, 'arch_x'), (4, 0, 'wall_x_b'), (0, 1, 'wall_y_b'), (0, 2, 'wall_y_a'), (0, 3, 'wall_y_b')]: order.append((i, j, pid))
    for i in range(0, 5):
        for j in range(0, 4):
            vx, vy = tilepos(o, i, j); gt(grass, vx, vy)
    for i, j, pid in sorted(order, key=lambda t: (t[0] + t[1], t[1])):
        im, piv = piece(pid); put(im, piv, *tilepos(o, i, j))
    labels.append((20, 8, 'assembled run: corner_se, wall_x_a/b, arch_x, wall_y_a/b'))
    # individual cells
    cells = [('wall_x_a', 480, 'straight'), ('corner_se', 570, 'corner'), ('arch_x', 650, 'arch'), ('bridge_x', 740, 'bridge')]
    for pid, cx, lab in cells:
        vx, vy = cx, 150; gt(water if pid == 'bridge_x' else grass, vx, vy)
        im, piv = piece(pid); put(im, piv, vx, vy); labels.append((cx - 20, 196, lab))
    # references: human beside a wall tile, Mynoc door, cobbled street
    vx, vy = 500, 340; gt(grass, vx, vy); im, piv = piece('wall_x_a'); put(im, piv, vx - 0, vy - 0)
    h, hp = human(); put(h, hp, vx + 48 + 20, vy + 16 + 6); labels.append((vx - 30, 412, 'human'))
    vx = 650; gt(grass, vx, vy); d, dp = atlas('wall_granite_doorframe_x'); put(d, dp, vx, vy); labels.append((vx - 40, 412, 'Mynoc door (granite)'))
    gt(setts, 780, vy); gt(setts, 812, vy + 16); gt(setts, 748, vy + 16); gt(setts, 780, vy + 32)
    labels.append((730, 412, 'street setts'))
    z = a.zoom; B = S.resize((W * z, Hh * z), Image.NEAREST); d = ImageDraw.Draw(B)
    try: f = ImageFont.load_default(size=13 * z // 2)
    except Exception: f = ImageFont.load_default()
    for x, y, t in labels: d.text((x * z, y * z), t, fill=(235, 232, 220, 255), font=f)
    os.makedirs(a.out, exist_ok=True)
    B.save(os.path.join(a.out, 'stone-v1-calibration.png')); S.save(os.path.join(a.out, 'stone-v1-calibration_1x.png')); print('ok', B.size)
if __name__ == '__main__': main()
