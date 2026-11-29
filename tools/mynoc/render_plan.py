"""Labelled overhead plan of Mynoc on the real world grid.

usage: python3 tools/mynoc/render_plan.py terrain.json plan.json out.png [--overlay]
  terrain.json  tiles dumped from the built game (tools/mynoc/dump_terrain.py): {box, T, rows} in the local frame
  plan.json     node tools/mynoc/plan_json.js
  --overlay     also draw the planned streets and footprints (for a plan made before the town was built)
North is up (−y). One cell = one tile. Grid labels are local Anniabreen coordinates; global = local + 640 + move.
"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

terrain, plan, out = sys.argv[1:4]; overlay = '--overlay' in sys.argv
D = json.load(open(terrain)); P = json.load(open(plan)); T = D['T']; inv = {v: k for k, v in T.items()}
COL = {'G': (128, 160, 96), 'TR': (70, 112, 62), 'WA': (64, 104, 170), 'SH': (104, 146, 196), 'RK': (140, 138, 128), 'SA': (214, 198, 150), 'RD': (196, 186, 166),
       'FL': (226, 196, 150), 'WL': (90, 70, 60), 'DI': (176, 150, 112), 'FG': (240, 110, 40), 'AN': (60, 60, 70), 'BR': (150, 112, 70), 'AK': (220, 120, 220), 'CL': (104, 96, 90),
       'CF': (70, 64, 60), 'MR': (110, 138, 92), 'FN': (130, 98, 56), 'HB': (128, 110, 80), 'CP': (110, 150, 70), 'DR': (226, 196, 150)}
S = 9; X0, Y0, X1, Y1 = P['box']; X0 -= 4; Y0 -= 2; X1 += 4; Y1 += 4
M = 60; Wd = (X1 - X0) * S + M + 330; Ht = (Y1 - Y0) * S + M + 30
im = Image.new('RGB', (Wd, Ht), (250, 248, 242)); g = ImageDraw.Draw(im)
try:
  F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11); FB = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 12); FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 9)
  FT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
except OSError:
  F = FB = FS = FT = ImageFont.load_default()
bx, by = D['box'][:2]
def px(x, y): return (M + (x - X0) * S, M + (y - Y0) * S)
for j, r in enumerate(D['rows']):
  y = by + j
  if y < Y0 or y >= Y1: continue
  for i, t in enumerate(r):
    x = bx + i
    if x < X0 or x >= X1: continue
    a, b = px(x, y); g.rectangle([a, b, a + S - 1, b + S - 1], fill=COL.get(inv.get(t, '?'), (255, 0, 255)))
def poly(pts, fill, w):
  g.line([px(x + .0, y + .0) for x, y in pts], fill=fill, width=w, joint='curve')
if overlay:
  for a in P['areas']:
    x0, y0, x1, y1 = a['rect']; c = {'RD': (196, 186, 166), 'DI': (176, 150, 112), 'HB': (128, 110, 80), 'CP': (110, 150, 70)}[a['t']]
    g.rectangle([*px(x0, y0), *px(x1 + 1, y1 + 1)], fill=c)
  for st in P['streets']:
    c = (196, 186, 166) if st['t'] == 'RD' else (176, 150, 112); poly([(x, y) for x, y in st['pts']], c, int(st['w'] * 2 * S))
  for x0, y0, x1, y1 in P['bedrock']:
    for y in range(y0, y1 + 1):
      for x in range(x0, x1 + 1):
        if (x * 7 + y * 3) % 5: a, b = px(x, y); g.rectangle([a, b, a + S - 1, b + S - 1], fill=(104, 96, 90))
for a in P['areas']:
  if a.get('fence'):
    x0, y0, x1, y1 = a['fence']; g.rectangle([*px(x0 + .5, y0 + .5), *px(x1 + .5, y1 + .5)], outline=(110, 70, 30), width=2)
# district outlines
for d in P['districts']:
  x0, y0, x1, y1 = d['rect']; g.rectangle([*px(x0, y0), *px(x1, y1)], outline=(150, 60, 160), width=1)
  g.text((px(x0, y0)[0] + 3, px(x0, y0)[1] + 2), d['n'].upper(), fill=(130, 40, 140), font=FS)
# buildings
KC = {'stone': (178, 170, 160), 'timber': (176, 120, 72)}
for b in P['buildings']:
  x, y, w, d = b['x'], b['y'], b['w'], b['d']
  g.rectangle([*px(x, y), *px(x + w, y + d)], fill=KC[b['mat']], outline=(40, 30, 24), width=2)
  if b.get('open'):
    oy = y + d if b['open'] == 'S' else y; g.line([px(x + .6, oy), px(x + w - .6, oy)], fill=(250, 220, 120), width=3)
  dx = x + (w >> 1); dy = y + d if b['door'] == 'S' else y
  a, c = px(dx, dy); g.rectangle([a, c - 3, a + S, c + 3], fill=(200, 30, 30))
  lab = str(b['no']) if b.get('no') else ('H' if b['kind'] == 'home' else '')
  cx, cy = px(x + w / 2, y + d / 2); tw = g.textlength(lab, font=FB); g.text((cx - tw / 2, cy - 7), lab, fill=(20, 10, 5), font=FB)
# anchors
for k, (x, y) in P['anchors'].items():
  a, b = px(x, y); g.ellipse([a - 3, b - 3, a + 3, b + 3], fill=(20, 90, 200))
for k in ['monument', 'well', 'noticeboard', 'mine_mouth', 'gate_south', 'weigh_scale', 'outdoor_anvil', 'arrival_sign', 'cart_pulloff_mine', 'cart_pulloff_forge', 'stable_loading']:
  x, y = P['anchors'][k]; a, b = px(x, y); g.text((a + 5, b - 6), k.replace('_', ' '), fill=(10, 50, 140), font=FS)
sx, sy = P['shrine']; a, b = px(sx, sy); g.rectangle([a, b, a + S, b + S], fill=(220, 120, 220))
for n, x, y, minor in P['labels']:
  a, b = px(x, y); g.text((a, b), n, fill=(30, 30, 30), font=F if minor else FB)
# walks
WC = [(230, 60, 40), (30, 120, 220), (40, 160, 70)]
for i, wk in enumerate(P['walks']):
  pts = [px(x, y) for x, y in wk['pts']]
  for k in range(len(pts) - 1):
    g.line([pts[k], pts[k + 1]], fill=WC[i], width=2)
# grid
for x in range(X0 - X0 % 10 + 10, X1, 10):
  a, _ = px(x, Y0); g.line([a, M, a, Ht - 30], fill=(0, 0, 0, 60), width=1); g.text((a - 8, M - 14), str(x), fill=(60, 60, 60), font=FS)
for y in range(Y0 - Y0 % 10 + 10, Y1, 10):
  _, b = px(X0, y); g.line([M, b, M + (X1 - X0) * S, b], fill=(0, 0, 0), width=1); g.text((M - 26, b - 5), str(y), fill=(60, 60, 60), font=FS)
x0, y0, x1, y1 = P['box']; g.rectangle([*px(x0, y0), *px(x1, y1)], outline=(200, 0, 0), width=1)
g.text((M, 8), 'Mynoc v2 — overhead plan on the world grid (local Anniabreen tiles; global = local + 640 + (%d, %d))' % tuple(P['move']), fill=(0, 0, 0), font=FT)
g.text((M, 32), 'red bar = door · yellow = open front · blue dots = named anchors · coloured lines = the three designed walks · red frame = rigid town block', fill=(60, 60, 60), font=F)
# north arrow
ax, ay = M + (X1 - X0) * S - 30, M + 30; g.polygon([(ax, ay - 22), (ax - 9, ay + 6), (ax + 9, ay + 6)], fill=(20, 20, 20)); g.text((ax - 5, ay + 8), 'N', fill=(0, 0, 0), font=FB)
# legend: the establishments
lx = M + (X1 - X0) * S + 14; ly = M
g.text((lx, ly), 'Establishments', fill=(0, 0, 0), font=FB); ly += 18
for b in sorted([b for b in P['buildings'] if b.get('no')], key=lambda b: b['no']):
  g.text((lx, ly), '%2d  %s' % (b['no'], b['n']), fill=(20, 20, 20), font=F); ly += 15
ly += 8; g.text((lx, ly), 'Homes (H)', fill=(0, 0, 0), font=FB); ly += 18
for b in [b for b in P['buildings'] if not b.get('no')]:
  g.text((lx, ly), '%s  %d×%d, sleeps %d' % (b['n'], b['w'], b['d'], b.get('home', 0)), fill=(20, 20, 20), font=F); ly += 15
ly += 8; g.text((lx, ly), 'Walks', fill=(0, 0, 0), font=FB); ly += 18
for i, wk in enumerate(P['walks']):
  g.rectangle([lx, ly + 4, lx + 14, ly + 7], fill=WC[i]); g.text((lx + 20, ly), wk['n'][:44], fill=(20, 20, 20), font=FS); ly += 14
im.save(out); print('wrote', out, im.size)
