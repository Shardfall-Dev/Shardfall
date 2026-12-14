#!/usr/bin/env python3
"""Atlas map of Anniabreen for the website (task S4-2, STAGE1_PLAN 9.3).
python3 tools/site/atlas.py [--data /tmp/atlas] [--out site/media/atlas] [--with-quay] [--master 3000]
Input (written by `node tools/site/capture/atlas_data.js DIR` from the real built game): world_map.png, the game's own map image (its minimap
palette, every tile of the one world) and atlas_data.json (towns, labels, dungeon mouths, camps, shrines, banner strongholds).
The map is turned 45 degrees like the in-game map (MAPROT, north up-right). Sealed pockets (dungeon levels, upper storeys, the training island
unless --with-quay) are painted out. Geography is never invented or moved; the cartouche, compass and lettering are layered on top.
Output: atlas-3000.png master, atlas-1600.webp, atlas-800.webp and atlas-hotspots.json (positions as fractions of the image, for the clickable atlas page)."""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
a = sys.argv[1:]; arg = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d
DATA = arg('data', '/tmp/atlas'); OUT = arg('out', os.path.join(os.path.dirname(__file__), '../../site/media/atlas')); MASTER = int(arg('master', 3000)); QUAY = '--with-quay' in a
os.makedirs(OUT, exist_ok=True)
d = json.load(open(os.path.join(DATA, 'atlas_data.json'))); im = Image.open(os.path.join(DATA, 'world_map.png')).convert('RGB'); W, H = im.size
SEA = (30, 90, 150)
# sealed pockets in empty sea: the 20 dungeon levels, the upper-storey sea (STOREY_SEA), the training island's neighbourhood unless asked for
pockets = [(0, 0, 70, 60), (480, 0, 620, 60), (0, 480, 70, 600), (0, 1380, 620, 1520), (2300, 1100, 2620, 1520), (2080, 0, 2620, 140)]
if not QUAY: pockets.append((0, 0, 620, 600))
dr = ImageDraw.Draw(im)
for p in pockets: dr.rectangle(p, fill=SEA)
# turn 45 degrees: the game draws g.rotate(+pi/4) (clockwise on screen, y down) so north runs up and to the right
ang = math.pi / 4; ca, sa = math.cos(ang), math.sin(ang); cx, cy = W / 2, H / 2
R = int(math.ceil((W + H) / math.sqrt(2))); big = Image.new('RGB', (R, R), SEA)
rot = im.rotate(-45, resample=Image.BICUBIC, expand=True, fillcolor=SEA); ox, oy = (R - rot.width) // 2, (R - rot.height) // 2; big.paste(rot, (ox, oy))
def pt(x, y):
    dx, dy = x - cx, y - cy; return (dx * ca - dy * sa + R / 2, dx * sa + dy * ca + R / 2)
# crop to the land that is left (not the sea): bounding box of non-sea pixels, with a margin of sea for the cartouche
px = big.load(); bb = Image.eval(big.convert('L'), lambda v: 255).getbbox()
mask = Image.new('L', big.size, 0); mp = mask.load()
sm = big.resize((R // 4, R // 4)); sp = sm.load()
xs = [x for x in range(sm.width) for y in range(sm.height) if abs(sp[x, y][2] - 150) > 40 or abs(sp[x, y][0] - 30) > 40]
ys = [y for x in range(sm.width) for y in range(sm.height) if abs(sp[x, y][2] - 150) > 40 or abs(sp[x, y][0] - 30) > 40]
m = 60; box = (max(0, min(xs) * 4 - m), max(0, min(ys) * 4 - m), min(R, max(xs) * 4 + m), min(R, max(ys) * 4 + m + 120))
img = big.crop(box); bw, bh = img.size; sc = MASTER / bw; img = img.resize((MASTER, round(bh * sc)), Image.LANCZOS)
def P(x, y): X, Y = pt(x, y); return ((X - box[0]) * sc, (Y - box[1]) * sc)
FONT = lambda n, s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/' + n, s)
try: fT, fR, fS = FONT('DejaVuSerif-Bold.ttf', 34), FONT('DejaVuSerif-Italic.ttf', 24), FONT('DejaVuSerif.ttf', 19)
except Exception: fT = fR = fS = ImageFont.load_default()
g = ImageDraw.Draw(img, 'RGBA'); hot = []
def text(xy, s, f, fill=(250, 240, 210), halo=(30, 22, 10, 230), anchor='mm', spacing=0):
    x, y = xy
    for ddx in (-2, 0, 2):
        for ddy in (-2, 0, 2): g.text((x + ddx, y + ddy), s, font=f, fill=halo, anchor=anchor)
    g.text((x, y), s, font=f, fill=fill, anchor=anchor)
def inside(x, y): X, Y = P(x, y); return 0 <= X < img.width and 0 <= Y < img.height
def visible(x, y): return not any(p[0] <= x <= p[2] and p[1] <= y <= p[3] for p in pockets)
REGIONS = {'Northern Ridge', 'Westwood', 'Southern Reach', 'Mirefen', 'Greyspine', 'The Crownlands', 'The Long Causeway'}
for l in d['labels']:
    if l['n'] in REGIONS and visible(l['x'], l['y']): text(P(l['x'], l['y']), l['n'].upper(), fR, (235, 225, 190), (20, 40, 20, 200))
for s in d['sites']:
    if not visible(s['x'], s['y']): continue
    X, Y = P(s['x'], s['y']); k = s['k']
    if k == 'dungeon': g.polygon([(X, Y - 13), (X + 11, Y), (X, Y + 13), (X - 11, Y)], fill=(150, 30, 30, 255), outline=(250, 235, 200, 255)); text((X, Y + 28), s['n'], fR, (255, 214, 190))
    elif k == 'camp': g.ellipse((X - 6, Y - 6, X + 6, Y + 6), fill=(60, 36, 20, 255), outline=(250, 235, 200, 255)); text((X, Y + 22), s['n'], fS)
    else: g.rectangle((X - 7, Y - 7, X + 7, Y + 7), fill=(60, 60, 90, 255), outline=(250, 235, 200, 255)); text((X, Y + 24), s['n'], fR)
    hot.append({'id': s['id'], 'kind': 'dungeon' if k == 'dungeon' else k, 'name': s['n'], 'x': round(X / img.width, 4), 'y': round(Y / img.height, 4)})
for t in d['towns']:
    if not visible(t['x'], t['y']): continue
    X, Y = P(t['x'], t['y']); g.ellipse((X - 11, Y - 11, X + 11, Y + 11), fill=(255, 205, 90, 255), outline=(60, 30, 10, 255), width=3); text((X, Y - 34), t['n'], fT)
    hot.append({'id': t['id'], 'kind': 'town', 'name': t['n'], 'x': round(X / img.width, 4), 'y': round(Y / img.height, 4)})
for l in d['labels']:
    if l['n'] in ('Oathwatch', 'Scarlet Spire'):
        X, Y = P(l['x'], l['y']); col = (70, 110, 200, 255) if l['n'] == 'Oathwatch' else (180, 40, 50, 255)
        g.polygon([(X, Y - 14), (X + 12, Y + 10), (X - 12, Y + 10)], fill=col, outline=(250, 235, 200, 255)); text((X, Y + 30), l['n'], fR)
        hot.append({'id': l['n'].lower().replace(' ', '-'), 'kind': 'stronghold', 'name': l['n'], 'x': round(X / img.width, 4), 'y': round(Y / img.height, 4)})
# cartouche and compass (decoration only)
bx, by = 40, 40; g.rounded_rectangle((bx, by, bx + 620, by + 150), 14, fill=(40, 28, 14, 215), outline=(214, 180, 110, 255), width=4)
text((bx + 310, by + 62), 'ANNIABREEN', FONT('DejaVuSerif-Bold.ttf', 62), (240, 205, 120)); text((bx + 310, by + 118), 'the realm of Lord Scottish', fR, (235, 225, 190), (0, 0, 0, 0))
cxn, cyn, r = img.width - 150, 170, 80; nx, ny = math.cos(math.radians(-45)), math.sin(math.radians(-45))   # north points up and to the right
g.ellipse((cxn - r, cyn - r, cxn + r, cyn + r), fill=(40, 28, 14, 200), outline=(214, 180, 110, 255), width=4)
g.polygon([(cxn + nx * (r - 8), cyn + ny * (r - 8)), (cxn - ny * 12, cyn + nx * 12), (cxn + ny * 12, cyn - nx * 12)], fill=(240, 205, 120, 255)); text((cxn + nx * (r + 24), cyn + ny * (r + 24)), 'N', fT, (240, 205, 120))
img.save(os.path.join(OUT, f'atlas-{MASTER}.png'))
for w in (1600, 800): img.resize((w, round(img.height * w / img.width)), Image.LANCZOS).save(os.path.join(OUT, f'atlas-{w}.webp'), 'WEBP', quality=82, method=4)
json.dump({'image': 'atlas-1600.webp', 'w': img.width, 'h': img.height, 'rotated_deg': 45, 'quay_shown': QUAY, 'source_build': arg('build', ''), 'hotspots': hot}, open(os.path.join(OUT, 'atlas-hotspots.json'), 'w'), indent=1)
print('atlas', img.size, len(hot), 'hotspots')
