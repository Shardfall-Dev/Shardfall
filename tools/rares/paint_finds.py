#!/usr/bin/env python3
"""Backpack icons for the rare finds (owner 2026-12-19, src/furniture.js SF.RARES.FINDS; docs/design/GROUND_ITEMS.md): each one painted
in code (no Ludo credits), drawn at 4x and brought down to a 64 px cell with a dark outline and a soft shadow, to sit beside the painted
icon pack. Writes assets/backpack-icons/v1.0.13/icons_64/<item id>.png; then run python3 tools/embed_backpack_icons.py to fold them into
src/backpack-icons.js. A ground item is drawn with the same picture. Needs Pillow. Deterministic (fixed seeds).

usage: python3 tools/rares/paint_finds.py [OUT_DIR]
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
S = 4; N = 64 * S
def canvas(): return Image.new('RGBA', (N, N), (0, 0, 0, 0))
def shade(c, k): return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + ((c[3],) if len(c) > 3 else (255,))
def ball(dr, cx, cy, r, col, hi=1.35, lo=.55, steps=14):
    for i in range(steps):   # dark rim to light core, the core offset to the top-left
        t = i / (steps - 1); rr = r * (1 - .75 * t); ox = -r * .32 * t; oy = -r * .36 * t
        k = lo + (hi - lo) * (t ** .8); dr.ellipse([cx + ox - rr, cy + oy - rr, cx + ox + rr, cy + oy + rr], fill=shade(col, k))
    dr.ellipse([cx - r * .5, cy - r * .62, cx - r * .22, cy - r * .36], fill=(255, 250, 235, 200))
def outline(im, col=(30, 18, 10, 255), w=S):
    a = im.split()[3]; grown = a.filter(ImageFilter.MaxFilter(w * 2 + 1))
    base = Image.new('RGBA', im.size, col); base.putalpha(grown); base.alpha_composite(im); return base
def shadow(im, dy=0):
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(sh); d.ellipse([N * .14, N * .78 + dy, N * .86, N * .94 + dy], fill=(0, 0, 0, 90))
    sh = sh.filter(ImageFilter.GaussianBlur(S * 2)); sh.alpha_composite(im); return sh
def finish(im, name, out):
    im = shadow(outline(im)); im = im.resize((64, 64), Image.LANCZOS); im.save(f'{out}/{name}.png'); return im

def fruit_basket():
    im = canvas(); d = ImageDraw.Draw(im); rnd = random.Random(3)
    # the basket's back rim
    d.ellipse([N*.16, N*.40, N*.84, N*.62], fill=(92, 58, 28))
    # fruit heaped inside (back to front)
    fr = [(.30,.44,.11,(70,40,110)),(.40,.40,.12,(196,40,30)),(.55,.38,.12,(170,190,60)),(.68,.45,.11,(200,60,30)),(.36,.52,.12,(210,48,36)),(.52,.50,.13,(225,170,40)),(.66,.54,.11,(190,36,40))]
    for x, y, r, c in fr: ball(d, N*x, N*y, N*r, c)
    for i in range(11):   # a bunch of grapes spilling over the left
        a = i * 2.1; ball(d, N*(.24 + .05*math.cos(a)*(i%3)/2), N*(.52 + i*.012), N*.04, (95, 45, 130), steps=8)
    d.line([N*.55, N*.27, N*.57, N*.22], fill=(90, 60, 30), width=S*2)   # a pear's stalk
    d.ellipse([N*.57, N*.21, N*.65, N*.25], fill=(80, 140, 50))   # its leaf
    # the basket's front: woven body
    body = Image.new('RGBA', (N, N), (0,0,0,0)); bd = ImageDraw.Draw(body)
    bd.pieslice([N*.14, N*.30, N*.86, N*.90], 0, 180, fill=(150, 98, 48))
    for k in range(9):   # weave rows, darker downwards
        y = N*(.62 + k*.03); bd.arc([N*.14, y - N*.30 + N*.0, N*.86, y + N*.0], 20, 160, fill=shade((110, 70, 32), 1 - k*.04), width=S)
    for k in range(-6, 7):   # stakes
        x = N*.5 + k*N*.055; bd.line([x, N*.60, x*0.92 + N*.04, N*.88], fill=(120, 76, 36), width=S)
    m = Image.new('L', (N, N), 0); ImageDraw.Draw(m).pieslice([N*.14, N*.30, N*.86, N*.90], 0, 180, fill=255); ImageDraw.Draw(m).rectangle([0, 0, N, N*.6], fill=0)
    im.alpha_composite(Image.composite(body, Image.new('RGBA', (N, N), (0,0,0,0)), m))
    d = ImageDraw.Draw(im); d.ellipse([N*.14, N*.56, N*.86, N*.66], outline=(196, 140, 74), width=S*2)   # the front rim, lit
    d.arc([N*.30, N*.18, N*.70, N*.70], 200, 340, fill=(140, 92, 44), width=S*3)   # handle
    return im


def cyl(d, x0, x1, y0, y1, col, cap=True):   # a lit vertical cylinder
    w = x1 - x0
    for i in range(int(w)):
        t = i / max(1, w - 1); k = .55 + .8 * math.sin(math.pi * min(1, t * 1.15)) ** 1.5 * (1 - .35 * t)
        d.line([x0 + i, y0, x0 + i, y1], fill=shade(col, k))
    if cap: d.ellipse([x0, y1 - w * .18, x1, y1 + w * .18], fill=shade(col, .5))
def wine_bottles():
    im = canvas(); d = ImageDraw.Draw(im)
    for (cx, h, col, lab) in [(.36, .56, (34, 70, 40), (210, 196, 150)), (.62, .52, (60, 30, 40), (200, 170, 120)), (.49, .62, (40, 80, 50), (220, 205, 160))]:
        x0, x1 = N*(cx - .1), N*(cx + .1); top = N*(.86 - h)
        cyl(d, x0, x1, top + N*.18, N*.86, col)
        d.ellipse([x0, top + N*.12, x1, top + N*.26], fill=shade(col, 1.1))   # shoulder
        cyl(d, N*(cx - .035), N*(cx + .035), top, top + N*.18, col, cap=False)
        d.rectangle([N*(cx - .04), top - N*.03, N*(cx + .04), top + N*.03], fill=(150, 30, 30))   # wax seal
        d.rectangle([x0 + S*2, N*.62, x1 - S*2, N*.74], fill=lab); d.line([x0 + S*3, N*.66, x1 - S*3, N*.66], fill=(120, 90, 60), width=S)
        d.line([x0 + N*.04, top + N*.22, x0 + N*.04, N*.80], fill=(255, 255, 255, 110), width=S*2)   # glint
        for k in range(6): d.ellipse([x0 + (k*37 % 60)/60*(x1-x0), top + N*.2 + (k*53 % 90)/90*N*.3, x0 + (k*37 % 60)/60*(x1-x0) + S*2, top + N*.2 + (k*53 % 90)/90*N*.3 + S*2], fill=(200, 190, 170, 120))   # dust
    return im
def book_stack():
    im = canvas(); d = ImageDraw.Draw(im)
    books = [(.86, .14, (110, 40, 30), 0), (.74, .12, (40, 60, 100), -3), (.63, .11, (70, 90, 40), 4), (.53, .10, (120, 80, 40), -2)]
    for (yb, h, col, off) in books:
        x0, x1 = N*.18 + off*S, N*.82 + off*S; y0 = N*(yb - h)
        d.polygon([(x0, y0 + N*.04), (x0 + N*.06, y0), (x1, y0), (x1 - N*.06, y0 + N*.04)], fill=shade(col, 1.25))   # top cover
        d.rectangle([x0, y0 + N*.04, x1 - N*.06, N*yb], fill=col)   # spine face
        d.polygon([(x1 - N*.06, y0 + N*.04), (x1, y0), (x1, N*yb - N*.04), (x1 - N*.06, N*yb)], fill=(230, 220, 190))   # pages
        for k in range(3): d.line([x1 - N*.055, y0 + N*.05 + k*S*2, x1 - S, y0 + N*.012 + k*S*2], fill=(180, 165, 130), width=1)
        d.line([x0 + N*.06, y0 + N*.06, x0 + N*.06, N*yb - S], fill=(210, 170, 70), width=S)   # gilt bands
        d.line([x1 - N*.14, y0 + N*.06, x1 - N*.14, N*yb - S], fill=(210, 170, 70), width=S)
    d.rectangle([N*.46, N*.30, N*.56, N*.36], fill=(225, 220, 205)); d.ellipse([N*.47, N*.24, N*.55, N*.32], fill=(240, 235, 225)); d.line([N*.51, N*.18, N*.51, N*.25], fill=(40, 30, 20), width=S)   # a candle stub on top
    return im
def frying_pan():
    im = canvas(); d = ImageDraw.Draw(im)
    d.line([N*.52, N*.56, N*.92, N*.30], fill=(40, 34, 30), width=S*6); d.line([N*.54, N*.54, N*.90, N*.30], fill=(90, 80, 72), width=S*2)
    d.ellipse([N*.08, N*.42, N*.66, N*.86], fill=(30, 28, 28)); d.ellipse([N*.12, N*.44, N*.62, N*.78], fill=(62, 58, 56))
    d.ellipse([N*.16, N*.48, N*.58, N*.76], fill=(44, 40, 38))
    for (x, y, r, c) in [(.30, .60, .07, (240, 236, 220)), (.44, .64, .06, (240, 236, 220))]:   # two forgotten eggs
        d.ellipse([N*(x-r), N*(y-r*.7), N*(x+r), N*(y+r*.7)], fill=c); ball(d, N*x, N*y, N*.03, (240, 170, 30), steps=6)
    d.arc([N*.12, N*.44, N*.62, N*.78], 200, 290, fill=(140, 130, 120), width=S)
    return im
def skull_candle():
    im = canvas(); d = ImageDraw.Draw(im)
    bone = (226, 212, 176)
    ball(d, N*.5, N*.56, N*.25, bone, hi=1.12, lo=.6)
    d.rounded_rectangle([N*.34, N*.66, N*.66, N*.86], radius=S*4, fill=shade(bone, .9))
    for x in (.38, .62): d.ellipse([N*(x - .085), N*.53, N*(x + .085), N*.68], fill=(30, 22, 18))
    d.polygon([(N*.5, N*.68), (N*.46, N*.76), (N*.54, N*.76)], fill=(40, 30, 24))
    for k in range(5): d.rectangle([N*(.38 + k*.055), N*.79, N*(.42 + k*.055), N*.86], fill=(250, 246, 230)); d.line([N*(.375 + k*.055), N*.79, N*(.375 + k*.055), N*.86], fill=(80, 60, 40), width=S)
    # melted candle on the crown
    d.rectangle([N*.44, N*.16, N*.56, N*.36], fill=(236, 228, 200)); d.ellipse([N*.38, N*.30, N*.62, N*.40], fill=(236, 228, 200))
    for (x, l) in [(.40, .14), (.58, .22), (.47, .08)]: d.rounded_rectangle([N*(x - .02), N*.34, N*(x + .02), N*(.34 + l)], radius=S*2, fill=(232, 224, 196))
    d.line([N*.5, N*.10, N*.5, N*.16], fill=(30, 20, 10), width=S)
    fl = Image.new('RGBA', (N, N), (0,0,0,0)); fd = ImageDraw.Draw(fl); fd.ellipse([N*.40, N*.0, N*.60, N*.16], fill=(255, 180, 60, 120)); fl = fl.filter(ImageFilter.GaussianBlur(S*3)); im.alpha_composite(fl)
    d = ImageDraw.Draw(im); d.ellipse([N*.47, N*.03, N*.53, N*.12], fill=(255, 220, 120)); d.ellipse([N*.485, N*.07, N*.515, N*.11], fill=(255, 255, 230))
    return im
def dried_flowers():
    im = canvas(); d = ImageDraw.Draw(im); rnd = random.Random(7)
    for k in range(14):   # stems first
        a = -1.2 + k * .17 + rnd.uniform(-.05, .05); L = N*rnd.uniform(.30, .42); x2 = N*.5 + math.sin(a)*L; y2 = N*.48 - math.cos(a)*L
        d.line([N*.5, N*.5, x2, y2], fill=(120, 110, 60), width=S)
        c = rnd.choice([(170, 80, 90), (200, 160, 80), (150, 110, 150), (210, 190, 150)])
        for j in range(5): ball(d, x2 + rnd.uniform(-1, 1)*N*.02, y2 + rnd.uniform(-1, 1)*N*.02, N*.022, c, steps=5)
    clay = (170, 92, 52)
    ball(d, N*.5, N*.70, N*.21, clay, hi=1.15, lo=.55)
    d.rectangle([N*.40, N*.44, N*.60, N*.56], fill=shade(clay, .9)); d.ellipse([N*.37, N*.42, N*.63, N*.48], fill=shade(clay, 1.15)); d.ellipse([N*.41, N*.43, N*.59, N*.47], fill=(60, 34, 20))
    d.arc([N*.30, N*.62, N*.70, N*.80], 20, 160, fill=(230, 200, 150), width=S)   # a painted band
    return im

def bless_deed():
    # a folded parchment tied with a violet ribbon, a gold seal with a small cloak pressed into it
    im = canvas(); d = ImageDraw.Draw(im); paper = (232, 216, 172)
    d.polygon([(N*.16, N*.22), (N*.78, N*.12), (N*.88, N*.78), (N*.26, N*.90)], fill=shade(paper, .72))
    d.polygon([(N*.14, N*.18), (N*.76, N*.08), (N*.86, N*.74), (N*.24, N*.86)], fill=paper)
    d.polygon([(N*.14, N*.18), (N*.76, N*.08), (N*.775, N*.18), (N*.155, N*.28)], fill=shade(paper, 1.12))   # the folded top
    d.line([N*.155, N*.28, N*.775, N*.18], fill=shade(paper, .7), width=S)
    for k in range(5):
        y = .36 + k * .085; d.line([N*(.225 + k*.013), N*y, N*(.70 + k*.013 - (.12 if k == 4 else 0)), N*(y - .077 + (.019 if k == 4 else 0))], fill=(122, 96, 66), width=max(1, S))
    vio = (112, 62, 150)
    d.polygon([(N*.44, N*.132), (N*.53, N*.118), (N*.635, N*.778), (N*.545, N*.794)], fill=vio); d.line([N*.455, N*.135, N*.558, N*.79], fill=shade(vio, 1.4), width=S)   # the ribbon
    for (x0, x1) in ((.50, .40), (.60, .72)): d.polygon([(N*x0, N*.68), (N*(x0 + .08), N*.68), (N*(x1 + .08), N*.95), (N*(x1 + .035), N*.90), (N*(x1 - .01), N*.95)], fill=shade(vio, .85))
    ball(d, N*.585, N*.66, N*.155, (214, 166, 58), hi=1.25, lo=.6)
    d.ellipse([N*.475, N*.55, N*.695, N*.77], outline=(140, 98, 26), width=S)
    d.polygon([(N*.585, N*.575), (N*.625, N*.61), (N*.655, N*.735), (N*.515, N*.735), (N*.545, N*.61)], fill=(140, 98, 26)); d.line([N*.585, N*.61, N*.585, N*.73], fill=(214, 166, 58), width=S)
    return im

PAINT = {'rare_fruit_basket': fruit_basket, 'rare_dusty_wine': wine_bottles, 'rare_book_stack': book_stack, 'rare_forgotten_pan': frying_pan, 'rare_skull_candle': skull_candle, 'rare_dried_flowers': dried_flowers}
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'backpack-icons', 'v1.0.13', 'icons_64')
    os.makedirs(out, exist_ok=True)
    for k, f in PAINT.items(): finish(f(), k, out)
    print('painted %d icons into %s' % (len(PAINT), os.path.normpath(out)))
    if len(sys.argv) <= 1:   # the clothing bless deed, pack v1.0.15
        out = os.path.join(out, '..', '..', 'v1.0.15', 'icons_64'); os.makedirs(out, exist_ok=True); finish(bless_deed(), 'bless_deed', out)
