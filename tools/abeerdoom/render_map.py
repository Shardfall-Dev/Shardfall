"""Labelled overhead map of Abeerdoom from the real world grid of a built game.

usage: python3 tools/abeerdoom/render_map.py Shardfall_vX.Y.html out.png [/path/to/chrome] [--wide]
North is up (−y), one cell = one tile, grid labels are global world coordinates. Draws the tiles the game generated, every
building of AB_PLAN with its name, the bridges with their names, the districts, the anchors used by the walks, the river
flow and a compass. --wide draws the Crownlands and the road to the old mainland instead of the city.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

f = os.path.abspath(sys.argv[1]); out = sys.argv[2]
chrome = next((a for a in sys.argv[3:] if not a.startswith('--')), '/usr/bin/google-chrome'); wide = '--wide' in sys.argv
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Mapper', 'template': 'swordsman', 'town': 'quay'}); pg.wait_for_timeout(1200)
  D = pg.evaluate("""wide => { const S = window.__SF, M = S.AB_PLAN, AB = S.AB, box = wide ? [20, 620, 980, 1320] : [M.box[0] - 6, M.box[1] - 4, M.box[2] + 6, M.box[3] + 2], rows = [], st = wide ? 2 : 1;
    for (let y = box[1]; y <= box[3]; y += st) { const r = []; for (let x = box[0]; x <= box[2]; x += st) r.push(S.tAt(x, y)); rows.push(r); }
    const T = {}; for (const k in S.T) T[k] = S.T[k];
    const bs = Object.values(AB.b).map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h, n: b.n, kind: b.kind, id: b.id, door: b.door }));
    return { box, st, rows, T, plan: M, bs, npcs: S.ents.filter(e => e.kind === 'npc' && e.town === 'abeerdoom').map(e => [e.x, e.y, e.role, e.name]) }; }""", wide)
  b.close()

T = D['T']; inv = {v: k for k, v in T.items()}; M = D['plan']; box = D['box']; st = D['st']
COL = {'G': (138, 168, 104), 'TR': (78, 118, 66), 'WA': (64, 104, 170), 'SH': (110, 150, 196), 'RK': (140, 138, 128), 'SA': (214, 198, 150), 'RD': (178, 176, 170), 'FL': (226, 206, 168),
       'WL': (120, 112, 104), 'CW': (96, 94, 92), 'DI': (176, 150, 112), 'FG': (240, 110, 40), 'AN': (60, 60, 70), 'BR': (150, 112, 70), 'SBR': (150, 150, 150), 'AK': (220, 120, 220), 'CL': (104, 96, 90),
       'MR': (110, 138, 92), 'FN': (130, 98, 56), 'HB': (150, 170, 100), 'CP': (110, 150, 70), 'GV': (110, 110, 118), 'LP': (250, 220, 120), 'BN': (120, 80, 50)}
S = 3 if wide else 4; Mg = 70
Wd = len(D['rows'][0]) * S + Mg * 2 + (0 if wide else 390); Ht = len(D['rows']) * S + Mg + 40
im = Image.new('RGB', (Wd, Ht), (248, 246, 240)); g = ImageDraw.Draw(im)
def font(sz, bold=False):
  try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), sz)
  except OSError: return ImageFont.load_default()
F, FB, FS, FT, FD = font(10), font(11, True), font(9), font(22, True), font(13, True)
def px(x, y): return (Mg + (x - box[0]) / st * S, Mg + (y - box[1]) / st * S)
for j, r in enumerate(D['rows']):
  for i, t in enumerate(r):
    c = COL.get(inv.get(t, ''), (200, 190, 180)); x0, y0 = Mg + i * S, Mg + j * S; g.rectangle([x0, y0, x0 + S - 1, y0 + S - 1], fill=c)
def text(x, y, s, f, fill=(20, 20, 20), anchor='mm'):
  for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]: g.text((x + dx, y + dy), s, font=f, fill=(255, 255, 255), anchor=anchor)
  g.text((x, y), s, font=f, fill=fill, anchor=anchor)
if not wide:
  for b in D['bs']:
    a = px(b['x'], b['y']); c = px(b['x'] + b['w'], b['y'] + b['h']); g.rectangle([a[0], a[1], c[0], c[1]], outline=(60, 40, 30), width=1)
    d = b['door']; dx, dy = px(d['x'] + .5, d['y']); g.ellipse([dx - 2, dy - 2, dx + 2, dy + 2], fill=(200, 40, 40))
  for b in D['bs']:
    if b['kind'] == 'home': continue
    cx, cy = px(b['x'] + b['w'] / 2, b['y'] + b['h'] / 2); text(cx, cy, b['n'], FS)
  for br in M['bridges']:
    x0, y0, x1, y1 = br['rect']; a = px(x0, y0); c = px(x1 + 1, y1 + 1); g.rectangle([a[0], a[1], c[0], c[1]], outline=(30, 30, 30), width=2)
  for n, x, y, minor in M['labels']:
    x0, y0 = px(x, y)
    if Mg <= x0 <= Wd - 390 - Mg and Mg <= y0 <= Ht - 40: text(x0, y0, n, F if minor else FD, fill=(90, 20, 30) if not minor else (30, 30, 60))
  for dd in M['districts']:
    x0, y0, x1, y1 = dd['rect']; a = px(x0, y0); c = px(x1, y1); g.rectangle([a[0], a[1], c[0], c[1]], outline=(160, 60, 160), width=1); g.text((a[0] + 3, a[1] + 2), dd['n'], font=FS, fill=(140, 40, 140))
  for x, y, role, name in D['npcs']:
    a = px(x, y); g.ellipse([a[0] - 2, a[1] - 2, a[0] + 2, a[1] + 2], fill=(255, 220, 0) if role == 'king' else (40, 40, 200) if role == 'guard' else (0, 140, 60))
  # river flow arrows
  for (x0, y0), (x1, y1) in zip(M['river'][1:-1], M['river'][2:]):
    a = px(x0, y0); c = px(x1, y1); g.line([a, c], fill=(230, 240, 255), width=1); g.polygon([(c[0], c[1]), (c[0] - 4, c[1] - 7), (c[0] + 4, c[1] - 7)], fill=(230, 240, 255))
  # legend
  lx = Wd - 380; ly = Mg
  text(lx + 130, ly - 30, 'ABEERDOOM', FT, fill=(90, 20, 30))
  rows = [('West Bank / East Bank', 'banks on both sides of the river (one shared ledger)'), ('Royal Castle', 'moat → drawbridge → gatehouse → courtyard → great hall → throne'),
          ('River Abbe', 'flows north → south into the Royal Docks harbour'), ('Bridges (outlined)', 'North, Crown, Exchange (principal), Dock, West; two drawbridges'),
          ('Red dots', 'doors'), ('Green / blue / gold dots', 'keepers / guards / Lord Scottish'), ('Cemetery (NW)', 'unguarded: skeletons, zombies, ghouls, a skeletal knight, a rare lich'),
          ('West Gate', 'the way out west over West Bridge, beside the King’s Mews'), ('East Gate', 'the East Road to the Brackenwold landing and the mainland')]
  for i, (k, v) in enumerate(rows):
    g.text((lx, ly + i * 34), k, font=FB, fill=(20, 20, 20)); g.text((lx, ly + i * 34 + 14), v, font=FS, fill=(60, 60, 60))
# grid and compass
for x in range((box[0] // 50 + 1) * 50, box[2], 50):
  a = px(x, box[1]); g.line([(a[0], Mg - 6), (a[0], Mg)], fill=(0, 0, 0)); g.text((a[0], Mg - 16), str(x), font=FS, fill=(0, 0, 0), anchor='mm')
for y in range((box[1] // 50 + 1) * 50, box[3], 50):
  a = px(box[0], y); g.line([(Mg - 6, a[1]), (Mg, a[1])], fill=(0, 0, 0)); g.text((Mg - 24, a[1]), str(y), font=FS, fill=(0, 0, 0), anchor='mm')
cx, cy = Mg + 30, Ht - 60 if not wide else Mg + 40
g.polygon([(cx, cy - 26), (cx - 9, cy), (cx + 9, cy)], fill=(160, 30, 30)); g.polygon([(cx, cy + 26), (cx - 9, cy), (cx + 9, cy)], fill=(80, 80, 80)); text(cx, cy - 36, 'N', FD)
im.save(out); print('wrote', out, im.size)
