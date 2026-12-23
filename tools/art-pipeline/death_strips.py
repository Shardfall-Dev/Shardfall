"""Death strips for creatures that keep their older standing art: the fall and the body are made from that art itself, so
colour, detail, size and outline match and nothing jumps at the moment of death.

    python tools/art-pipeline/death_strips.py [--out assets/bestiary/v1.4.0]

For each creature, facing by facing, the standing cell is turned into 8 frames (the last one stays as the body):
a hound, snapper or spider goes over onto its back; the slime sags into a puddle; the gargoyle topples; the earth elemental
breaks into its rocks and lies as a heap with the fists on top. Writes <id>.death.png (1280x1280: 8 frames x 8 facings, the
sheet's facing order) and the "deaths" list of the pack manifest. Deterministic.
"""
import argparse, io, json, math, os, random, zipfile
from PIL import Image, ImageChops, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
C, PX, PY, K = 160, 80, 137, 4                         # cell, pivot, working upscale
ROWS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
SIGN = [1, -1, -1, -1, -1, 1, 1, 1]                    # which way it goes over on screen, per facing
DUR = [80, 90, 90, 100, 100, 110, 120, 120]


def old_sheet(cid):
    loose = os.path.join(ROOT, 'assets/bestiary/v1.1.0', cid + '.png')
    if os.path.exists(loose): return Image.open(loose).convert('RGBA')
    clean = os.path.join(ROOT, 'assets/bestiary/v1.4.0', cid + '.clean.png')            # defringe.py's copy
    if os.path.exists(clean): return Image.open(clean).convert('RGBA')
    with zipfile.ZipFile(os.path.join(ROOT, 'assets/bestiary/Shardfall_Bestiary_v1.0.0.zip')) as z:
        return Image.open(io.BytesIO(z.read('assets/bestiary/v1/%s.png' % cid))).convert('RGBA')


def figure(cell):
    """the figure cropped to its box, upscaled, with the box"""
    box = cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    im = cell.crop(box)
    return im.resize((im.width * K, im.height * K), Image.NEAREST), box


def place(canvas, im, cx, bottom):
    """paste an upscaled piece with its middle at cx and its lowest row at bottom (cell pixels)"""
    canvas.alpha_composite(im, (int(round(cx * K - im.width / 2)), int(round(bottom * K - im.height))))


def blank(): return Image.new('RGBA', (C * K, C * K))


def done(canvas): return canvas.resize((C, C), Image.NEAREST)


def over(cell, r, t, final, turn, narrow=1.0):
    """onto its back: the picture passes through flat and comes out upside down, with a small hop"""
    sy = [1, .72, .34, -.34, -final - .08, -final + .03, -final, -final][t]
    hop = [0, -5, -9, -8, -3, 0, 0, 0][t]
    a = turn * SIGN[r] * [0, .1, .3, .6, .9, 1, 1, 1][t]
    im, box = figure(cell)
    w = 1 - (1 - narrow) * min(1, t / 4)
    im = im.resize((max(1, int(im.width * w)), max(1, int(im.height * abs(sy)))), Image.NEAREST)
    if sy < 0: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    if a: im = im.rotate(a, Image.NEAREST, expand=True); im = im.crop(im.getbbox())
    cv = blank(); place(cv, im, (box[0] + box[2]) / 2, box[3] + hop); return done(cv)


def puddle(cell, r, t):
    sy = [1, 1.12, .8, .56, .42, .34, .3, .29][t]; sx = [1, .93, 1.1, 1.22, 1.32, 1.4, 1.44, 1.46][t]
    im, box = figure(cell); cx, bot = (box[0] + box[2]) / 2, box[3]
    cv = blank()
    rnd = random.Random(40 + r)
    if t >= 3:                                          # drops thrown off, small copies of itself
        grow = min(1, (t - 2) / 3)
        for k in range(7):
            a = rnd.uniform(0, math.tau); d = (box[2] - box[0]) * (.55 + .28 * rnd.random()) * (.6 + .4 * grow)
            s = rnd.uniform(.07, .14)
            drop = im.resize((max(K, int(im.width * s)), max(K, int(im.height * s * .6))), Image.LANCZOS)
            place(cv, drop, cx + math.cos(a) * d, min(C - 2, bot - 6 + math.sin(a) * d * .4))
    body = im.resize((int(im.width * sx), max(K, int(im.height * sy))), Image.NEAREST)
    place(cv, body, cx, bot + [0, 0, 0, 1, 2, 3, 3, 3][t]); return done(cv)


def topple(cell, r, t):
    ang = [0, 7, 20, 42, 68, 94, 87, 90][t] * SIGN[r]; sy = [1, 1, .98, .9, .78, .66, .64, .65][t]
    im, box = figure(cell); cx = (box[0] + box[2]) / 2
    if ang:
        im = im.rotate(-ang, Image.NEAREST, expand=True); im = im.crop(im.getbbox())
    im = im.resize((im.width, max(K, int(im.height * sy))), Image.NEAREST)
    cv = blank(); place(cv, im, cx + (PX - cx) * min(1, t / 5), box[3] + [0, 0, 0, 1, 3, 6, 5, 6][t]); return done(cv)


def orange(p): return p[3] > 128 and p[0] > 140 and 70 < p[1] < 175 and p[2] < 100 and p[0] > p[1] * 1.3


def outline(piece, col=(42, 20, 16, 255)):
    a = piece.getchannel('A').point(lambda v: 255 if v > 90 else 0)
    ring = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(3)), a)
    out = Image.new('RGBA', piece.size); out.paste(col, (0, 0), ring); out.alpha_composite(piece); return out


def rocks(cell, r):
    """the figure cut into its rocks: two fists (the orange pixels) and a scatter of boulders"""
    px = cell.load()
    pts = [(x, y) for y in range(C) for x in range(C) if px[x, y][3] > 90]
    # the fists are the two biggest solid patches of orange, grown a little to take their dark seams with them
    glow = Image.new('L', (C, C))
    for p in pts:
        if orange(px[p]): glow.putpixel(p, 255)
    solid = glow.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).load()
    left = {p for p in pts if solid[p]}; blobs = []
    while left:
        blob = [left.pop()]
        for x, y in blob:
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in left: left.remove(q); blob.append(q)
        blobs.append(blob)
    groups = []
    for blob in sorted(blobs, key=len, reverse=True)[:2]:
        if len(blob) < 60: continue
        near = Image.new('L', (C, C))
        for p in blob: near.putpixel(p, 255)
        near = near.filter(ImageFilter.MaxFilter(5)).load()
        groups.append(([p for p in pts if near[p] and not any(p in g for g, _ in groups)], True))
    taken = {p for g, _ in groups for p in g}
    rest = [p for p in pts if p not in taken]
    rnd = random.Random(7 + r)
    seeds = [rnd.choice(rest)]
    while len(seeds) < 15:
        seeds.append(max(rnd.sample(rest, min(500, len(rest))), key=lambda p: min((p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 for s in seeds)))
    cells = [[] for _ in seeds]
    for p in rest:
        cells[min(range(len(seeds)), key=lambda i: (p[0] - seeds[i][0]) ** 2 + (p[1] - seeds[i][1]) ** 2)].append(p)
    groups += [(c, False) for c in cells if len(c) > 12]
    out = []
    for g, is_fist in groups:
        x0, y0 = min(p[0] for p in g) - 1, min(p[1] for p in g) - 1
        x1, y1 = max(p[0] for p in g) + 2, max(p[1] for p in g) + 2
        im = Image.new('RGBA', (x1 - x0, y1 - y0))
        for p in g: im.putpixel((p[0] - x0, p[1] - y0), px[p])
        out.append({'im': outline(im), 'x': (x0 + x1) / 2, 'y': (y0 + y1) / 2, 'fist': is_fist})
    return out


def heap_plan(pieces, r):
    """where every rock comes to rest: the low ones first, each on what already lies under it; the fists last, at the front"""
    rnd = random.Random(90 + r); height = {}
    for p in sorted(pieces, key=lambda p: (p['fist'], -p['y'])):
        a = rnd.uniform(-85, 85) if not p['fist'] else rnd.uniform(-16, 16)
        im = p['im'].resize((p['im'].width * K, p['im'].height * K), Image.NEAREST).rotate(a, Image.NEAREST, expand=True)
        box = im.getbbox(); im = im.crop(box); w, h = im.width / K, im.height / K
        if p['fist']:
            tx = PX + (-25 if p['x'] < PX else 25) + rnd.uniform(-3, 3); bottom = PY + 13
        else:
            tx = PX + max(-30, min(30, (p['x'] - PX) * .8 + rnd.uniform(-15, 15)))
            span = range(int(tx - w * .3), int(tx + w * .3) + 1)
            under = max((height.get(i, 0) for i in span), default=0)
            bottom = PY + 11 + rnd.uniform(-4, 4) - min(under, 17)
            for i in span: height[i] = under + h * .3
        p.update(angle=a, rest=im, tx=tx, tb=bottom, h=p['im'].height)


def rubble(cell, r, t, pieces):
    cv = blank(); now = []
    for p in pieces:
        start_bottom = p['y'] + p['h'] / 2
        delay = max(0, (start_bottom - 60) / 90) * .0 + max(0, (p['y'] - 55) / 100) * .28   # the top goes first
        u = max(0, min(1, (t / 6 - (.28 - delay)) / .72))
        fall = u * u
        cx = p['x'] + (p['tx'] - p['x']) * u
        bottom = start_bottom + (p['tb'] - start_bottom) * fall
        if t == 6: bottom = p['tb'] - 1
        if u <= 0.02: im = p['im'].resize((p['im'].width * K, p['im'].height * K), Image.NEAREST)
        elif u >= .98: im = p['rest']
        else:
            im = p['im'].resize((p['im'].width * K, p['im'].height * K), Image.NEAREST).rotate(p['angle'] * u, Image.NEAREST, expand=True); im = im.crop(im.getbbox())
        now.append((p['fist'] and t >= 4, bottom, cx, im))
    for _, bottom, cx, im in sorted(now, key=lambda q: (q[0], q[1])): place(cv, im, cx, bottom)
    return done(cv)


KINDS = {
    'hound': lambda cell, r, t, x: over(cell, r, t, .62, 9),
    'snapper': lambda cell, r, t, x: over(cell, r, t, .8, 5),
    'spider': lambda cell, r, t, x: over(cell, r, t, .72, 7, .92),
    'slime': lambda cell, r, t, x: puddle(cell, r, t),
    'gargoyle': lambda cell, r, t, x: topple(cell, r, t),
    'earth_elemental': lambda cell, r, t, x: cell if t == 0 else rubble(cell, r, t, x),
}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=os.path.join(ROOT, 'assets/bestiary/v1.4.0'))
    o = ap.parse_args(); deaths, problems = [], []
    for cid, make in KINDS.items():
        src = old_sheet(cid); sheet = Image.new('RGBA', (C * 8, C * 8))
        for r, d in enumerate(ROWS):
            cell = src.crop((0, r * C, C, r * C + C))
            extra = None
            if cid == 'earth_elemental': extra = rocks(cell, r); heap_plan(extra, r)
            for t in range(8):
                im = make(cell, r, t, extra)
                bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
                if not bb or bb[0] <= 0 or bb[1] <= 0 or bb[2] >= C or bb[3] >= C: problems.append(f'{cid} {d} {t}: empty or touches the border {bb}')
                sheet.alpha_composite(im, (t * C, r * C))
        sheet.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(os.path.join(o.out, cid + '.death.png'), optimize=True)
        deaths.append({'id': cid, 'atlas': cid + '.death.png', 'durationMs': DUR})
    mp = os.path.join(o.out, 'manifest.json'); man = json.load(open(mp)); man['deaths'] = deaths
    json.dump(man, open(mp, 'w', newline='\n'), indent=1)
    print('\n'.join(problems) if problems else 'death_strips: all checks pass')


if __name__ == '__main__':
    main()
