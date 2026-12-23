"""Shardfall dungeon furnishing (kit dungeonfurn-v1): the wall-side pieces, floor pictures and litter of the six dungeons, placed by
src/dungeonfurnish.js. Built here from simple shapes with the helpers of kit_blender.py (same camera, light, scale and pixel treatment as
the other kits), plus a few models of the home kit (Fantasy Props MegaKit by Quaternius, CC0 1.0). No Ludo.

    python tools/envkit/dungeon_props_blender.py --out work/envkit/dungeonfurn-v1/raw [--only dp_bell_organ_n]     # a Python with bpy
    python3 tools/envkit/kit_pack.py --kit dungeonfurn-v1 --raw work/envkit/dungeonfurn-v1/raw

Two sorts of piece. A wall piece (id ends in _n or _w) backs onto a north or a west wall: its pivot is the middle of the wall's foot, x runs
along the wall, y out into the room. It is built once for the north wall and turned for the west one. A floor piece (dp_<d>_f_*) lies flat:
its pivot is its middle and it has no shadow or outline.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_blender as KB
import home_blender as HB
from mathutils import Matrix
from kit_blender import box, cyl, blob, hd_beam, hd_cone, hd_flat, hd_hull, hexcol, mat_color, tri_prism_y
bpy = KB.bpy; TAU = math.tau


def M(name, rough=.9, noise=.4, emit=0.0): return mat_color('dp_' + name, rough=rough, noise=noise, emit=emit)
def C(h, j=.05, rnd=None): return hexcol(h, j, rnd or random.Random(1))
def P2(a, r): return math.cos(a) * r, math.sin(a) * r


def model(name, x=0, y=0, z=0, rz=0, k=1, rx=0, col=None):
    """a home kit model put down in game coordinates; col multiplies its colours"""
    p = HB.Piece(); d = p.put(name, x, -y, z, -rz, k, rx)
    if col: HB.tint(p.new, col)
    return d


def arch(w, z0, spring, top, n=7):
    """the outline of a pointed arch, as (x, z)"""
    r = [(-w, z0), (-w, spring)]
    for i in range(1, n): t = i / n; r.append((-w * math.cos(t * math.pi / 2) ** .8, spring + (top - spring) * math.sin(t * math.pi / 2)))
    r.append((0, top)); return r + [(-x, z) for x, z in reversed(r[:-1])]


def weeds(rnd, w, y, n, z=.5):
    for _ in range(n):
        x = rnd.uniform(-w, w); KB.sb_weed_blade((x, y, .02), (x + rnd.uniform(-.12, .12), y + .03, rnd.uniform(.3, 1) * z), .05, KB.sb_c('weedd' if rnd.random() < .5 else 'weed', .08, rnd), rnd)


def barn(rnd, w, y0, y1, z, n, r=.035):
    for _ in range(n): blob(rnd.uniform(-w, w), rnd.uniform(y0, y1), rnd.uniform(.02, z), rnd.uniform(.015, r), KB.sb_c('barn', .06, rnd), mat=KB.sb_barnm(), rnd=rnd, sub=1, squash=.7, jitter=.25)


def candle(rnd, x, y, z, h, flame, wax='#d8d2b8', r=.03):
    cyl(x, y, z, z + h, r, C(wax, .06, rnd), mat=M('wax', .6, .2), seg=7)
    if flame: blob(x, y, z + h + .045, .026, hexcol(flame), mat=M('flame' + flame[1:], .5, 0, 4.0), rnd=rnd, sub=1, squash=1.9, jitter=0)


# ------------------------------------------------------------------------------------------------ the Sunken Bell: a drowned chapel
def bell_window(rnd):
    st, dk = KB.sb_stone(), hexcol('#1c2628'); o, i = arch(.62, 0, 1.35, 2.25), arch(.46, .5, 1.35, 2.02)
    for a, b, c, d in zip(o, o[1:], i, i[1:]): KB.hd_hull([(p[0], y, p[1]) for p in (a, b, c, d) for y in (.02, .22)], C('#5a6464', .1, rnd), st)
    box(-.64, .0, 0, .64, .26, .5, C('#515b5c', .05, rnd), mat=st, bevel=.02); box(-.7, .02, .44, .7, .3, .54, C('#66706e', .05, rnd), mat=st, bevel=.02)
    tri_prism_y(i, .05, .07, dk, M('void', 1, 0))
    G = ['#2f8f9a', '#3a6fa8', '#b8862e', '#8e3a44', '#3f8a5c', '#6a4a90']; k = 0
    for zz in range(8):
        for xx in range(4):
            x0, z0 = -.44 + xx * .22, .54 + zz * .185; xm, zm = x0 + .11, z0 + .09
            half = .45 if zm < 1.35 else .45 * math.sqrt(max(0, 1 - ((zm - 1.35) / .67) ** 2)); k += 1
            if abs(xm) + .08 > half or rnd.random() < .3: continue
            q = [(x0 + .012, z0 + .012), (x0 + .208, z0 + rnd.uniform(.012, .05)), (x0 + .208, z0 + .173), (x0 + rnd.uniform(.012, .06), z0 + .173)]
            tri_prism_y(q, .09, .1, C(G[(xx * 2 + zz * 3) % 6], .15, rnd), M('glass', .15, .1, .35))
    for x in (-.22, 0, .22): hd_beam((x, .12, .5), (x, .12, 1.95 - abs(x) * 1.2), .035, .05, C('#4a5454'), st)
    for z in (.92, 1.34): hd_beam((-.45, .12, z), (.45, .12, z), .03, .03, C('#33302c'), KB.sb_metal())
    barn(rnd, .6, .24, .28, .5, 16); weeds(rnd, .55, .28, 7, .75)


def bell_organ(rnd):
    w, m = KB.sb_wood(), KB.sb_metal()
    box(-1.0, .05, 0, 1.0, .62, .95, C('#4e3d2d', .05, rnd), mat=w, bevel=.02); box(-1.05, .02, .93, 1.05, .66, 1.02, C('#64503a', .05, rnd), mat=w, bevel=.02)
    for x in (-.66, 0, .66): box(x - .26, .61, .12, x + .26, .65, .55, C('#3a2d21'), mat=w, bevel=.01)
    box(-.55, .6, .66, .55, .95, .74, C('#5a4632', .05, rnd), mat=w, bevel=.01)                                # the keys
    for i in range(16):
        if rnd.random() < .22: continue
        box(-.5 + i * .0625, .7, .74, -.5 + i * .0625 + .05, .92, .765, C('#b9b39c' if i % 7 not in (1, 3, 5) else '#26221e', .1, rnd), mat=w)
    H = [1.0, 1.12, 1.24, 1.02, .9, .8, .9, 1.02, 1.24, 1.12, 1.0]
    for i, h in enumerate(H):
        x = -.85 + i * .17; bent = i in (3, 7); top = h * (.55 if i == 8 else 1)
        a, b = (x, .3, 1.0), (x + (.12 if bent else 0), .3 + (.1 if bent else 0), 1.0 + top); hd_cone(a, (x, .3, 1.14), .02, .07, C('#6f8a7c', .08, rnd), KB.sb_bronze(), seg=8)
        hd_cone((x, .3, 1.14), b, .07, .07, C('#7f9a8a' if i % 2 else '#6d8676', .1, rnd), KB.sb_bronze(), seg=9); box(x - .035, .365, 1.2, x + .035, .38, 1.27, hexcol('#10181a'), mat=M('void', 1, 0))
    for x in (-1.0, 1.0): box(x - .08, .1, 1.0, x + .08, .5, 2.0, C('#54422f', .05, rnd), mat=w, bevel=.02); blob(x, .3, 2.06, .1, C('#64503a'), mat=w, rnd=rnd, sub=1, jitter=.1)
    hd_beam((-1.0, .42, 1.55), (1.0, .42, 1.5), .06, .1, C('#4e3d2d', .05, rnd), w)
    barn(rnd, 1.0, .62, .66, .8, 30); weeds(rnd, .95, .68, 9, .7)
    for x in (-.7, .45, .9): KB.sb_weed_blade((x, .4, 1.9), (x + .06, .45, 1.2), .05, KB.sb_c('weedd', .05, rnd), rnd)


def bell_saint(rnd):
    st = KB.sb_stone(); o, i = arch(.48, 0, 1.4, 2.0), arch(.34, .4, 1.4, 1.84)
    for a, b, c, d in zip(o, o[1:], i, i[1:]): KB.hd_hull([(p[0], y, p[1]) for p in (a, b, c, d) for y in (0, .34)], C('#58625f', .1, rnd), st)
    box(-.52, 0, 0, .52, .44, .4, C('#4e5856', .05, rnd), mat=st, bevel=.02); tri_prism_y(i, .02, .05, hexcol('#1e2829'), st)
    c = '#8b978f'; hd_cone((0, .22, .4), (0, .22, 1.2), .22, .13, C(c, .05, rnd), st, seg=10)
    for k in range(7): a = k / 7 * math.pi; x, y = P2(a, .19); hd_beam((x, .22 + y, .42), (x * .6, .22 + y * .6, 1.1), .03, .03, C('#75817a', .08, rnd), st)
    blob(0, .22, 1.24, .17, C(c), mat=st, rnd=rnd, sub=2, squash=.7, jitter=.08); blob(.0, .26, 1.47, .1, C('#97a39a'), mat=st, rnd=rnd, sub=2, squash=1.2, jitter=.06)
    hd_beam((-.17, .22, 1.2), (-.06, .4, 1.02), .07, .07, C(c), st); hd_beam((.17, .22, 1.2), (.06, .4, 1.02), .07, .07, C(c), st); blob(0, .42, 1.04, .06, C('#97a39a'), mat=st, rnd=rnd, sub=1, jitter=.1)
    barn(rnd, .48, .3, .45, .45, 24); weeds(rnd, .45, .46, 5, .5); KB.sb_weed_blade((.1, .3, 1.5), (.16, .4, .8), .06, KB.sb_c('weed', .05, rnd), rnd); KB.sb_weed_blade((-.3, .3, 1.7), (-.26, .36, 1.1), .06, KB.sb_c('weedd', .05, rnd), rnd)


def bell_votive(rnd):
    m = KB.sb_metal()
    for x in (-.6, .6): hd_beam((x, .1, 0), (x, .1, 1.05), .05, .05, C('#3b3835'), m); hd_beam((x, .1, .3), (x, .55, .02), .04, .04, C('#3b3835'), m)
    for k in range(3):
        z, y = .55 + k * .22, .5 - k * .17; box(-.66, y - .08, z, .66, y + .08, z + .03, C('#5a3d2c', .1, rnd), mat=m)
        for i in range(8):
            x = -.58 + i * .165; candle(rnd, x, y, z + .03, rnd.uniform(.05, .2), '#9affd0' if rnd.random() < .5 else None)
            if rnd.random() < .5: blob(x + .02, y + .07, z - .02, .025, C('#d8d2b8'), mat=M('wax', .6, .2), rnd=rnd, sub=1, squash=2, jitter=.2)
    barn(rnd, .6, .05, .5, .1, 12); weeds(rnd, .6, .2, 5, .5)


def bell_boat(rnd):
    """half a fishing boat thrown against the wall, its side stove in"""
    w = KB.sb_wood(); L = 1.25
    sec = lambda t: (.42 * math.sin(math.pi * min(1, .12 + t * .95)) ** .6, .1 + .3 * abs(t - .5) ** 2 * 2)
    N = 9
    for j in range(5):                                                       # strakes, bottom to gunwale, on both sides
        for s in (-1, 1):
            for i in range(N):
                if s > 0 and 3 <= i <= 5 and j in (1, 2, 3): continue       # the hole
                q = []
                for ii in (i, i + 1):
                    b, lift = sec(ii / N)
                    for jj in (j, j + .96): u = jj / 5; q.append((-L + 2 * L * ii / N, .55 + s * b * math.sin(u * math.pi / 2), lift + .5 * (1 - math.cos(u * math.pi / 2)) + .06 * u))
                hd_hull(q + [(x, y - s * .025, z + .012) for x, y, z in q], C(['#5d4a36', '#54422f', '#665239', '#4d7068', '#456059'][j], .1, rnd), w)
    for i in range(1, N): b, l = sec(i / N); x = -L + 2 * L * i / N; [hd_beam((x, .55 + s * b * .2, l + .04), (x, .55 + s * b * .95, l + .5), .035, .05, C('#3a2e23', .1, rnd), w) for s in (-1, 1)]
    for x in (-.55, .5): box(x - .1, .2, .42, x + .1, .9, .46, C('#6d5840', .05, rnd), mat=w)
    hd_beam((-.2, .5, .12), (.95, 1.05, .1), .05, .04, C('#76614a', .05, rnd), w); KB.hd_hull([(.95, 1.0, .08), (1.25, 1.1, .06), (1.22, 1.22, .06), (.92, 1.1, .08), (1.1, 1.1, .12)], C('#76614a'), w)
    barn(rnd, 1.0, .95, 1.0, .3, 26); weeds(rnd, 1.0, .98, 7, .5)


def bell_hymns(rnd):
    w = KB.sb_wood(); c = '#4a3a2b'
    for x in (-.56, .56): box(x - .04, .03, 0, x + .04, .36, 1.5, C(c, .05, rnd), mat=w, bevel=.01)
    box(-.56, .02, .0, .56, .05, 1.5, C('#2c231b'), mat=w)
    for z, tilt in ((.1, 0), (.5, 0), (.92, 5), (1.46, 0)): box(-.55, .04, z, .55, .36, z + .045, C('#5c4934', .05, rnd), mat=w, ry=tilt)
    B = ['#5a3340', '#31545a', '#6a5a34', '#3c4a38', '#4b3a5c']
    for z in (.145, .545):
        x = -.5
        while x < .42:
            t = rnd.uniform(.05, .1); h = rnd.uniform(.22, .32)
            if rnd.random() < .78: box(x, .1, z, x + t, .32, z + h, C(rnd.choice(B), .12, rnd), mat=KB.kp_cloth(), ry=rnd.choice((0, 0, 0, 9)))
            x += t + .012
    for k in range(3): box(-.3 + k * .02, .1, 1.0 + k * .055, .05 + k * .02, .34, 1.05 + k * .055, C(B[k], .1, rnd), mat=KB.kp_cloth(), rz=k * 9)
    for k in range(4): box(rnd.uniform(-.5, .3), .45 + rnd.uniform(0, .25), .01, rnd.uniform(-.5, .3) * 0 + .0, 0, 0, C('#000000'), mat=w) if False else None
    for k in range(3): x = -.35 + k * .33; box(x, .5, .0, x + .2, .66, .05, C(B[(k + 2) % 5], .1, rnd), mat=KB.kp_cloth(), rz=rnd.uniform(-40, 40))
    barn(rnd, .55, .34, .38, .5, 14); weeds(rnd, .5, .38, 5, .8)


def bell_cargo(rnd):
    w, m = KB.sb_wood(), KB.sb_metal()
    def crate(x, y, z, s, rz):
        box(x - s, y - s, z, x + s, y + s, z + 2 * s, C('#5e4b37', .08, rnd), mat=w, bevel=.01, rz=rz)
        for q in (0, 2 * s - .06): box(x - s - .012, y - s - .012, z + q, x + s + .012, y + s + .012, z + q + .06, C('#443526', .08, rnd), mat=w, rz=rz)
    crate(-.5, .4, 0, .3, 4); crate(-.42, .36, .6, .22, -14); crate(.55, .34, 0, .24, 9)
    cyl(.08, .42, 0, .68, .23, C('#57442f', .06, rnd), mat=w, seg=12)
    for z in (.1, .32, .55): cyl(.08, .42, z, z + .04, .245, C('#7a4528', .08, rnd), mat=m, seg=12)
    for i in range(16): a = i * .8; x, y = P2(a, .13 + (i % 3) * .035); blob(.58 + x, .34 + y, .5 + (i // 6) * .035, .035, C('#8a7a58', .1, rnd), mat=KB.sb_rope(), rnd=rnd, sub=1, squash=.6, jitter=.1)
    barn(rnd, .8, .6, .72, .4, 22); weeds(rnd, .75, .72, 7, .5)


def bell_font(rnd):
    st = KB.sb_stone(); y = .5
    cyl(0, y, 0, .12, .36, C('#4e5856', .05, rnd), mat=st, seg=8); cyl(0, y, .12, .62, .13, C('#5c6663', .05, rnd), mat=st, seg=8, r1=.17); cyl(0, y, .6, .86, .22, C('#66706c', .05, rnd), mat=st, seg=8, r1=.42)
    cyl(0, y, .855, .87, .36, hexcol('#2b6d70'), mat=M('water', .08, .1, .25), seg=16)
    for k in range(8): a = k / 8 * TAU + .39; x0, y0 = P2(a, .4); x1, y1 = P2(a + TAU / 8, .4); hd_beam((x0, y + y0, .87), (x1, y + y1, .87), .07, .06, C('#76807b', .06, rnd), st)
    for k in range(3): x, yy = P2(k * 2.1, .2); blob(x, y + yy, .875, .06, KB.sb_c('weedl', .06, rnd), mat=KB.sb_weedm(), rnd=rnd, sub=1, squash=.12, jitter=.2)
    barn(rnd, .3, y - .3, y + .4, .15, 14); [KB.sb_weed_blade((x, y + .4, .84), (x + .03, y + .44, .4), .05, KB.sb_c('weed', .06, rnd), rnd) for x in (-.12, .1, .2)]


def shards(rnd, cols, n, R, mat, s=.07):
    for _ in range(n):
        a, r = rnd.uniform(0, TAU), R * math.sqrt(rnd.random()); x, y = P2(a, r); b = rnd.uniform(0, TAU); q = [(x + math.cos(b + k * 2.1) * s * rnd.uniform(.5, 1.3), y + math.sin(b + k * 2.1) * s * rnd.uniform(.5, 1.3)) for k in range(3)]
        try: hd_flat(q, .004, C(rnd.choice(cols), .12, rnd), mat)
        except Exception: pass


def bell_f_glass(rnd): shards(rnd, ['#2f8f9a', '#3a6fa8', '#b8862e', '#8e3a44', '#3f8a5c'], 26, .55, M('glass', .15, .1, .3))


def papers(rnd, n, R, cols=('#a9a48c', '#97937e', '#b5b09a'), books=()):
    for _ in range(n):
        x, y = P2(rnd.uniform(0, TAU), R * math.sqrt(rnd.random())); z = rnd.uniform(.002, .012); box(x - .09, y - .065, z, x + .09, y + .065, z + .005, C(rnd.choice(cols), .06, rnd), mat=M('paper', .95, .15), rz=rnd.uniform(0, 180))
    for k, c in enumerate(books): x, y = P2(k * 2.4 + 1, R * .7); box(x - .13, y - .09, 0, x + .13, y + .09, .05, C(c, .08, rnd), mat=KB.kp_cloth(), rz=rnd.uniform(0, 180))


def bell_f_books(rnd): papers(rnd, 12, .6, books=('#5a3340', '#31545a', '#6a5a34'))


def bell_f_boards(rnd):
    for k in range(6):
        x, y, a = rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), rnd.uniform(-25, 25) + (90 if k == 4 else 0); L = rnd.uniform(.35, .75)
        box(x - L, y - .07, .01 * k, x + L, y + .07, .01 * k + .03, C(rnd.choice(['#5a4936', '#4c3d2e', '#66553f']), .1, rnd), mat=KB.sb_wood(), rz=a)
    for _ in range(7): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(.1, .7)); blob(x, y, .03, .025, KB.sb_c('barn', .06, rnd), mat=KB.sb_barnm(), rnd=rnd, sub=1, squash=.6)


def bell_f_star(rnd):
    for cx, cy, r, c in ((-.2, .1, .17, '#9a5a44'), (.28, -.12, .12, '#8a7a4a')):
        t = rnd.uniform(0, 1)
        for k in range(5): x, y = P2(t + k * TAU / 5, r); hd_cone((cx, cy, .02), (cx + x, cy + y, .015), .045, .012, C(c, .08, rnd), KB.sb_barnm(), seg=5)
    for _ in range(9): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(.1, .5)); blob(x, y, .02, rnd.uniform(.03, .06), KB.sb_c('shell' if rnd.random() < .6 else 'shellp', .08, rnd), mat=KB.sb_barnm(), rnd=rnd, sub=1, squash=.4)


def pool(rnd, col, R, mat):
    n = 26; f = [rnd.uniform(.75, 1) for _ in range(6)]
    for k, s in ((0, 1.0), (1, .86)): hd_flat([P2(a, R * s * (.72 + .14 * math.sin(2 * a + f[0] * 6) + .1 * math.sin(3 * a + f[1] * 6) + .05 * math.sin(5 * a + f[2] * 9))) for a in (q / n * TAU for q in range(n))], .001 + k * .002, hexcol(col[k]), mat, t=.002)
    for _ in range(4): a, q = rnd.uniform(0, TAU), rnd.uniform(.1, .5) * R; x, y = P2(a, q); hd_beam((x - .1, y + .1, .006), (x + .1, y - .1, .006), .012, .004, hexcol(col[2]), mat)


def bell_f_pool(rnd): pool(rnd, ('#16292c', '#1f4046', '#5f8f92'), .8, M('pool', .05, .05, .12)); [KB.sb_weed_blade((x, y, .02), (x + .3, y + .1, .02), .05, KB.sb_c('weedd', .06, rnd), rnd) for x, y in ((-.4, .1), (.1, -.3))]


def ring_mosaic(rnd, rings, z=.002, gap=.88, miss=.07):
    """rings of tesserae: (r0, r1, count, [colours])"""
    m = M('tess', .8, .25)
    for r0, r1, n, cols in rings:
        for k in range(n):
            if rnd.random() < miss: continue
            a0, a1 = k / n * TAU, (k + gap) / n * TAU; q = [P2(a0, r0), P2(a1, r0), P2(a1, r1), P2(a0, r1)] if r0 > .02 else [(0, 0), P2(a0, r1), P2(a1, r1)]
            hd_flat(q, z, C(cols[k % len(cols)], .14, rnd), m, t=.004)


def bell_f_mosaic(rnd):
    """the bell on the floor of the bell chamber, 6 m across"""
    ring_mosaic(rnd, [(2.86, 3.0, 96, ['#6d7a70']), (2.58, 2.82, 72, ['#2f5a5c', '#2f5a5c', '#8a7a48']), (2.42, 2.54, 80, ['#6d7a70'])] + [(2.0 - i * .22, 2.2 - i * .22, 60 - i * 6, ['#27474b', '#2b4d52', '#223f45']) for i in range(9)])
    m = M('tess', .8, .25); half = lambda t: .3 + .28 * t + (.42 * max(0, t - .72) / .28 if t > .72 else 0) + .18 * math.sin(min(1, t * 2.2) * math.pi / 2)
    for j in range(15):                                                       # the bell, course by course
        t0, t1 = j / 15, (j + .9) / 15; y0, y1 = -1.35 + 2.4 * t0, -1.35 + 2.4 * t1; h = half(t0); n = max(3, round(h * 2 / .2))
        for i in range(n):
            if rnd.random() < .05: continue
            x0, x1 = -h + 2 * h * i / n, -h + 2 * h * (i + .9) / n; hd_flat([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], .008, C(['#a08c4e', '#8f7c44', '#b09a58'][(i + j) % 3] if j not in (11, 14) else '#5f7a5a', .12, rnd), m, t=.004)
    for k in range(10): x, y = P2(k / 10 * TAU, .2); hd_flat([(x + p[0], y + 1.3 + p[1]) for p in (P2(q * TAU / 5, .08) for q in range(5))], .01, C('#b09a58', .1, rnd), m, t=.004)
    for k in range(12):                                                       # rays of sound
        a = k / 12 * TAU + .13; hd_flat([P2(a, 1.75), P2(a + .06, 2.35), P2(a - .06, 2.35)], .009, C('#7d8a72', .1, rnd), m, t=.004)


def runner(rnd, ground, edge, mark, cols_mark):
    """one metre of a torn carpet, along x"""
    m = M('rug', .97, .3)
    hd_flat([(-.505, -.62), (.505, -.62), (.505, .62), (-.505, .62)], .002, hexcol(ground), m, t=.006)
    for s in (-1, 1): box(-.505, s * .52 - .035, .008, .505, s * .52 + .035, .012, hexcol(edge), mat=m)
    mark(rnd, m)
    for _ in range(3): x, y = rnd.uniform(-.4, .4), rnd.uniform(-.5, .5); blob(x, y, .01, rnd.uniform(.05, .12), hexcol(cols_mark), mat=m, rnd=rnd, sub=1, squash=.05, jitter=.4)


def bell_f_runner(rnd, v=0): runner(rnd, '#28484e', '#7d7448', lambda r, m: hd_flat([(-.16, 0), (0, -.2), (.16, 0), (0, .2)], .009, hexcol('#6f7a5c'), m, t=.003), '#182c30' if v else '#1d3a30')


# ------------------------------------------------------------------------------------------------ helpers of the other five
def bx(rnd, m, h, x0, y0, z0, x1, y1, z1, j=.07, **kw): kw.setdefault('bevel', .012); return box(x0, y0, z0, x1, y1, z1, C(h, j, rnd), mat=m, **kw)
def frame(rnd, x, z, w, h, y=.06, gilt='#9a7a34', art=None, tilt=0, rest=None):
    """a picture frame; its canvas painted by art(px, x, z, w, h, y); rest: how far its foot stands out when it leans on the wall"""
    g = KB.kp_gilt(); before = set(bpy.data.objects); bx(rnd, KB.kp_cloth(), '#2a2620', x - w / 2, y, z, x + w / 2, y + .03, z + h, bevel=0)
    for a in ((x - w / 2 - .05, z - .05, x + w / 2 + .05, z + .03), (x - w / 2 - .05, z + h - .03, x + w / 2 + .05, z + h + .05), (x - w / 2 - .05, z, x - w / 2 + .03, z + h), (x + w / 2 - .03, z, x + w / 2 + .05, z + h)): bx(rnd, g, gilt, a[0], y - .01, a[1], a[2], y + .07, a[3])
    if art: art(rnd, x, z, w, h, y + .033)
    if tilt or rest:
        bpy.context.view_layer.update(); p = KB.G(x, y, z); R = Matrix.Translation(p + KB.G(0, rest or 0, 0)) @ Matrix.Rotation(math.atan2(rest or 0, h), 4, 'X') @ Matrix.Rotation(math.radians(tilt), 4, 'Y') @ Matrix.Translation(-p)
        for o in bpy.data.objects:
            if o not in before: o.matrix_world = R @ o.matrix_world


def portrait(coat, face='#b9a088', scratched=False):
    def art(rnd, x, z, w, h, y):
        m = M('paint', .8, .3); tri_prism_y([(x - w * .36, z + .03), (x + w * .36, z + .03), (x + w * .2, z + h * .5), (x - w * .2, z + h * .5)], y, y + .006, C(coat, .1, rnd), m)
        hd_flat_y([(x + math.cos(a) * w * .15, z + h * .64 + math.sin(a) * h * .15) for a in (k / 10 * TAU for k in range(10))], y + .004, C(face, .06, rnd), m)
        if scratched:
            for k in range(3): hd_beam((x - w * .22 + k * .04, y + .014, z + h * .8), (x + w * .1 + k * .05, y + .014, z + h * .42), .012, .012, hexcol('#0f0d0c'), M('void', 1, 0))
    return art
def hd_flat_y(pts, y, col, mat): return tri_prism_y(pts, y, y + .006, col, mat)
def rail_seal(rnd, cols): ring_mosaic(rnd, [(2.86, 3.0, 96, [cols[0]]), (2.56, 2.8, 64, [cols[1], cols[1], cols[2]]), (2.42, 2.52, 80, [cols[0]])] + [(2.0 - i * .24, 2.22 - i * .24, 56 - i * 6, cols[3:]) for i in range(9)])
def poly(rnd, pts, z, c, m=None): hd_flat(pts, z, C(c, .08, rnd), m or M('tess', .8, .25), t=.004)


# ------------------------------------------------------------------------------------------------ Liar's Keep: a decayed manor
def keep_hearth(rnd):
    s, g = KB.kp_stone(), KB.kp_gilt()
    bx(rnd, s, '#6a645c', -1.05, 0, 0, -.62, .6, 1.25, bevel=.02); bx(rnd, s, '#6a645c', .62, 0, 0, 1.05, .6, 1.25, bevel=.02); bx(rnd, s, '#5d5750', -.7, 0, 1.0, .7, .52, 1.27, bevel=.02); bx(rnd, s, '#7d766b', -1.15, 0, 1.28, 1.15, .7, 1.4, bevel=.02)
    bx(rnd, M('void', 1, 0), '#0d0b0c', -.62, .02, 0, .62, .08, 1.0, bevel=0); bx(rnd, s, '#3f3a36', -1.15, .02, 0, 1.15, .85, .06)
    for x in (-.84, .84): bx(rnd, s, '#7d766b', x - .12, .6, .2, x + .12, .66, .95, bevel=.03); blob(x, .66, 1.05, .1, C('#8a8276'), mat=s, rnd=rnd, sub=1, squash=1.1, jitter=.1)
    for k in range(9): blob(rnd.uniform(-.45, .45), rnd.uniform(.2, .55), .08, rnd.uniform(.04, .1), C('#2b2826', .2, rnd), mat=s, rnd=rnd, sub=1, squash=.6, jitter=.3)
    hd_beam((-.4, .3, .12), (.35, .42, .16), .1, .1, C('#2a201a'), KB.kp_wood()); hd_beam((-.2, .48, .12), (.4, .22, .2), .09, .09, C('#33261c'), KB.kp_wood())
    frame(rnd, 0, 1.5, .8, .78, .02, art=portrait('#4a2432', scratched=True), tilt=5)
    for x, h in ((-.9, .2), (-.75, .12), (.85, .16)): candle(rnd, x, .35, 1.4, h, '#ffc060' if x == -.9 else None)


def keep_clock(rnd):
    w, g = KB.kp_wood(), KB.kp_gilt(); c = '#4a2f20'
    bx(rnd, w, c, -.32, .02, 0, .32, .44, .4, bevel=.02); bx(rnd, w, c, -.22, .06, .4, .22, .38, 1.5, bevel=.01); bx(rnd, w, '#5a3a26', -.32, .02, 1.5, .32, .44, 2.1, bevel=.02)
    hd_hull([(-.36, .02, 2.1), (.36, .02, 2.1), (-.36, .48, 2.1), (.36, .48, 2.1), (0, .02, 2.36), (0, .48, 2.36)], C('#5a3a26'), w)
    cyl(0, .45, 1.8, 1.84, .23, C('#d8cda8'), mat=M('dial', .6, .05), seg=20, axis='y')
    hd_beam((0, .475, 1.8), (.1, .475, 1.92), .02, .02, hexcol('#161210')); hd_beam((0, .475, 1.8), (-.03, .475, 1.64), .025, .02, hexcol('#161210'))
    bx(rnd, M('void', 1, 0), '#120e0c', -.15, .375, .5, .15, .385, 1.42, bevel=0); hd_beam((.02, .4, 1.35), (.1, .4, .8), .015, .015, C('#b08a3a'), g); blob(.1, .41, .76, .07, C('#c9a23c'), mat=g, rnd=rnd, sub=1, squash=1, jitter=0)


def keep_sofa(rnd):
    w, c = KB.kp_wood(), KB.kp_cloth(); r = '#6b2434'
    bx(rnd, c, r, -.95, .22, .22, .95, .85, .48, bevel=.05); bx(rnd, c, '#7a2c3e', -.95, .08, .4, .95, .3, 1.02, bevel=.06)
    for x in (-.95, .95): bx(rnd, c, '#7a2c3e', x - .11, .1, .22, x + .11, .88, .7, bevel=.06)
    for x in (-.9, .9):
        for y in (.2, .8): cyl(x, y, 0, .22, .045, C('#3a2418'), mat=w, seg=6)
    hd_beam((-.92, .15, 1.03), (.92, .15, 1.03), .06, .06, C('#9a7a34'), KB.kp_gilt())
    for _ in range(3): x = rnd.uniform(-.6, .6); blob(x, .56, .49, .1, C('#c9b98e'), mat=c, rnd=rnd, sub=1, squash=.4, jitter=.4)   # the stuffing
    KB.hd_hull([(.15, .3, .52), (.8, .3, .52), (.2, .8, .5), (.85, .82, .5), (.25, .92, .12), (.8, .95, .1), (.5, .3, .7)], C('#8c8576', .05, rnd), c)   # a dust sheet half pulled off


def keep_harpsi(rnd):
    w = KB.kp_wood(); c = '#5a3524'
    hd_hull([(x, y, z) for x, y in ((-.95, .1), (.95, .1), (.95, .4), (.3, .75), (-.5, .85), (-.95, .85)) for z in (.62, .86)], C(c), w)
    for x, y in ((-.85, .2), (.85, .2), (-.8, .78), (.2, .68)): cyl(x, y, 0, .62, .04, C('#3a2418'), mat=w, seg=6, r1=.06)
    hd_hull([(x, y, z) for x, y, z in ((-.95, .1, .87), (.95, .1, .87), (-.95, .02, 1.6), (.8, .02, 1.5), (-.95, .06, 1.6), (.8, .06, 1.5), (-.95, .14, .87), (.95, .14, .87))], C('#7a4a30'), w)   # the lid up against the wall
    for i in range(15):
        if rnd.random() > .15: bx(rnd, w, '#cfc6ab' if i % 7 not in (1, 3, 5) else '#201a16', -.42 + i * .045 - .5, .82, .85, -.42 + i * .045 + .036 - .5, .97, .88, bevel=0)
    bx(rnd, w, c, -.95, .82, .7, -.2, 1.0, .845); bx(rnd, w, '#3a2418', -.85, 1.12, 0, -.3, 1.4, .4, rz=12); bx(rnd, KB.kp_cloth(), '#6b2434', -.86, 1.1, .4, -.29, 1.42, .47, rz=12)
    for x, h in ((.5, .16), (.62, .1)): candle(rnd, x, .3, .86, h, '#ffc060' if h > .12 else None)


def keep_portraits(rnd):
    frame(rnd, -.55, .02, .62, .85, .02, art=portrait('#2e3a4c', scratched=True), rest=.26); frame(rnd, .2, .02, .72, 1.05, .02, art=portrait('#4c4a28'), rest=.3); frame(rnd, .72, .02, .4, .5, .12, art=portrait('#4a2432', scratched=True), rest=.22, tilt=-7)


def keep_sheeted(rnd):
    """an armchair under a dust sheet"""
    m = KB.kp_cloth(); c = '#8f897b'
    hd_hull([(x * k, y, z) for k, z in ((.5, 0), (.44, 1.0), (.36, 1.12)) for x, y in ((-1, .06), (1, .06), (-.95, .4), (.95, .4))], C(c, .04, rnd), m); hd_hull([(-.5, .3, 0), (.5, .3, 0), (-.56, .95, 0), (.56, .95, 0), (-.44, .3, .5), (.44, .3, .5), (-.44, .86, .46), (.44, .86, .46)], C(c, .04, rnd), m)
    for x in (-.43, .43): hd_hull([(x + q, y, z) for q, z in ((-.13, 0), (.13, 0), (-.08, .66), (.08, .66)) for y in (.2, .9)], C('#99927f', .04, rnd), m)
    for k in range(8): x = -.5 + k * .143; hd_beam((x * .82, .87, .44), (x * 1.05, .97, 0), .045, .03, C('#a29b8b' if k % 2 else '#7f796c', .05, rnd), m)


def keep_wardrobe(rnd):
    w = KB.kp_wood(); c = '#54361f'
    bx(rnd, w, c, -.62, .02, 0, .62, .55, .12, bevel=.02); bx(rnd, w, '#3b2616', -.6, .02, .12, .6, .06, 1.85); [bx(rnd, w, c, x - .03, .02, .12, x + .03, .52, 1.85) for x in (-.57, .57)]; bx(rnd, w, '#6a4629', -.68, .02, 1.85, .68, .58, 1.97, bevel=.02)
    bx(rnd, w, c, -.55, .5, .14, 0, .54, 1.83); bx(rnd, w, '#6a4629', -.46, .53, .3, -.09, .555, 1.0); bx(rnd, w, '#6a4629', -.46, .53, 1.1, -.09, .555, 1.7)
    before = set(bpy.data.objects); bx(rnd, w, c, 0, 0, .14, .55, .04, 1.83); bx(rnd, w, '#6a4629', .09, .03, .3, .46, .055, 1.7); bpy.context.view_layer.update()   # the other door hangs open
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation(KB.G(.55, .54, 0)) @ Matrix.Rotation(math.radians(-62), 4, 'Z') @ Matrix.Translation(KB.G(-.55, 0, 0) ) @ o.matrix_world
    for k, h in enumerate(('#4a2a5a', '#6b2434', '#2e3a4c')): hd_hull([(.08 + k * .16, .14, 1.6), (.2 + k * .16, .14, 1.6), (.04 + k * .16, .4, .4 + k * .1), (.22 + k * .16, .4, .4 + k * .1), (.1 + k * .16, .16, .4 + k * .1)], C(h, .08, rnd), KB.kp_cloth())


def keep_f_letters(rnd): papers(rnd, 16, .6, ('#b0a585', '#a3987a', '#bdb294')); [cyl(x, y, .012, .02, .018, hexcol('#7a1a24'), seg=6) for x, y in (P2(rnd.uniform(0, 6), rnd.uniform(.1, .5)) for _ in range(5))]
def keep_f_cards(rnd):
    for _ in range(18):
        x, y = P2(rnd.uniform(0, TAU), .55 * math.sqrt(rnd.random())); a = rnd.uniform(0, 180); up = rnd.random() < .5; bx(rnd, M('paper', .95, .15), '#b9b096' if up else '#5c2030', x - .045, y - .065, .004, x + .045, y + .065, .009, bevel=0, rz=a)
def keep_f_glass(rnd): shards(rnd, ['#8fa4b4', '#b8cbd6', '#74899a'], 26, .5, M('mirror', .1, .05, .1), .08)
def keep_f_rug(rnd):
    """a worn Persian rug, 3 by 2, moth holes and all"""
    m = M('rug', .97, .3); hd_flat([(-1.5, -1), (1.5, -1), (1.5, .72), (1.2, 1), (-1.5, 1)], .001, hexcol('#4c1a26'), m); poly(rnd, [(-1.36, -.86), (1.36, -.86), (1.36, .7), (1.1, .86), (-1.36, .86)], .008, '#8a6c3a', m); poly(rnd, [(-1.3, -.8), (1.3, -.8), (1.3, .66), (1.06, .8), (-1.3, .8)], .013, '#38203e', m)
    for k in range(3): x = -.8 + k * .8; poly(rnd, [(x - .34, 0), (x, -.5), (x + .34, 0), (x, .5)], .018, '#7a2c3e', m); poly(rnd, [(x - .2, 0), (x, -.3), (x + .2, 0), (x, .3)], .023, '#9a7f48', m); poly(rnd, [(x - .08, 0), (x, -.12), (x + .08, 0), (x, .12)], .028, '#2c3a4c', m)
    for _ in range(14): x, y = rnd.uniform(-1.2, 1.2), rnd.choice((-.68, .66)); poly(rnd, [(x + p[0], y + p[1]) for p in (P2(q * TAU / 4, .07) for q in range(4))], .018, '#9a7f48', m)
    for _ in range(6): blob(rnd.uniform(-1.3, 1.3), rnd.uniform(-.8, .7), .025, rnd.uniform(.05, .13), hexcol('#211c22'), mat=m, rnd=rnd, sub=1, squash=.1, jitter=.4)
def keep_f_petals(rnd):
    for _ in range(26): x, y = P2(rnd.uniform(0, TAU), .5 * math.sqrt(rnd.random())); blob(x, y, .006, rnd.uniform(.025, .045), C(rnd.choice(['#5a2030', '#6e3a3c', '#4a3428']), .1, rnd), mat=M('petal', .95, .2), rnd=rnd, sub=1, squash=.2)
def keep_f_mask(rnd):
    """the crowned mask of the False King"""
    rail_seal(rnd, ['#8a7a5a', '#4c1a26', '#9a7f48', '#38323c', '#403a44', '#322c36']); m = M('tess', .8, .25)
    face = [P2(k / 24 * TAU, 1) for k in range(24)]; poly(rnd, [(x * .82, y * 1.12 + .2) for x, y in face], .008, '#b3a27a', m); poly(rnd, [(x * .7, y * .98 + .2) for x, y in face], .013, '#c4b48c', m)
    for s in (-1, 1): poly(rnd, [(s * .13, .02), (s * .3, -.12), (s * .52, 0), (s * .3, .1)], .018, '#1e1a20', m)
    poly(rnd, [(-.34, .72), (0, .86), (.34, .66), (0, .74)], .018, '#4c1a26', m); poly(rnd, [(-.07, .15), (.07, .15), (.1, .48), (-.1, .48)], .018, '#a08f68', m); poly(rnd, [(.24, .16), (.32, .16), (.3, .5), (.26, .5)], .018, '#4c6a8a', m)
    poly(rnd, [(-.8, -.86), (-.95, -1.6), (-.45, -1.22), (0, -1.75), (.45, -1.22), (.95, -1.6), (.8, -.86)], .02, '#b08a3a', m)
    for x in (-.5, 0, .5): poly(rnd, [(x + p[0], -1.0 + p[1]) for p in (P2(q * TAU / 6, .08) for q in range(6))], .025, '#8e2a3c', m)
def keep_f_runner(rnd): runner(rnd, '#4c1a26', '#8a6c3a', lambda r, m: hd_flat([(-.16, 0), (0, -.2), (.16, 0), (0, .2)], .009, hexcol('#8a6c3a'), m, t=.003), '#2a141c')


# ------------------------------------------------------------------------------------------------ Hollowdeep: a mine somebody left in a hurry
def T(): return KB.hd_wood()
def lamp(rnd, x, y, z):
    """a miner's lantern, 28 cm high"""
    i_ = KB.hd_iron(); cyl(x, y, z, z + .04, .085, C('#3a3a3e'), mat=i_, seg=8); cyl(x, y, z + .04, z + .19, .055, hexcol('#ffb24a'), mat=M('lampglow', .5, 0, 3), seg=8); cyl(x, y, z + .19, z + .27, .085, C('#3a3a3e'), mat=i_, seg=8, r1=.02)
    for k in range(4): dx, dy = P2(k * TAU / 4 + .4, .075); hd_beam((x + dx, y + dy, z + .03), (x + dx, y + dy, z + .2), .014, .014, C('#3a3a3e'), i_)


def hollow_shore(rnd):
    c = '#5a4632'
    for x in (-.85, 0, .85): hd_beam((x, .14, 0), (x + rnd.uniform(-.03, .03), .1, 1.55), .16, .16, C(c, .1, rnd), T())
    hd_beam((-1.05, .13, 1.6), (1.05, .13, 1.55), .2, .18, C('#6b543c', .08, rnd), T())
    for z in (.25, .6, .95, 1.28): hd_beam((-.95, .03, z), (.95, .03, z + rnd.uniform(-.06, .06)), .04, .24, C('#4c3b2b', .12, rnd), T())
    hd_beam((.85, .75, 0), (.55, .16, 1.1), .1, .1, C(c, .1, rnd), T()); hd_beam((-.42, .16, 1.42), (-.42, .42, 1.42), .04, .04, C('#2c2b2e'), KB.hd_iron()); hd_beam((-.42, .4, 1.42), (-.42, .4, 1.24), .015, .015, C('#2c2b2e'), KB.hd_iron()); lamp(rnd, -.42, .4, .96)
    for _ in range(7): KB.hd_rock(rnd.uniform(-.9, .9), rnd.uniform(.3, .6), .04, rnd.uniform(.05, .12), rnd)


def hollow_bunk(rnd):
    c = '#5a4632'
    for x in (-.95, .95):
        for y in (.08, .82): hd_beam((x, y, 0), (x, y, 1.45), .09, .09, C(c, .1, rnd), T())
        for z in (.35, 1.0): hd_beam((x, .08, z), (x, .82, z), .06, .08, C(c, .1, rnd), T())
    for z, b in ((.35, '#6a4a34'), (1.0, '#4a5a4c')):
        bx(rnd, T(), '#4c3b2b', -.95, .08, z, .95, .82, z + .06); bx(rnd, KB.kp_cloth(), '#8a8068', -.9, .1, z + .06, .9, .8, z + .15, bevel=.03); bx(rnd, KB.kp_cloth(), b, -.35, .08, z + .13, .92, .86, z + .2, bevel=.03); bx(rnd, KB.kp_cloth(), '#a39a80', -.86, .2, z + .14, -.52, .7, z + .24, bevel=.04)
    hd_beam((.7, .9, 0), (.7, .86, 1.0), .05, .05, C(c), T()); hd_beam((.42, .9, 0), (.42, .86, 1.0), .05, .05, C(c), T()); [hd_beam((.4, .89, z), (.72, .89, z), .04, .04, C(c), T()) for z in (.25, .5, .75)]
    bx(rnd, KB.kp_cloth(), '#3a2c22', -.7, 1.0, 0, -.58, 1.25, .16, bevel=.03, rz=10); bx(rnd, KB.kp_cloth(), '#3a2c22', -.5, .98, 0, -.38, 1.23, .16, bevel=.03, rz=-14)


def hollow_mess(rnd):
    d = model('Table_Large', 0, .45, 0, 0, .66, col=(.8, .8, .8)); z = d.z
    for x, y in ((-.5, .3), (.1, .55), (.55, .3)): model('Mug', x, y, z, rnd.uniform(0, 90))
    model('Table_Plate', -.3, .6, z); model('Table_Plate', .35, .55, z, 0, 1); blob(-.3, .6, z + .04, .06, C('#7a5a34'), rnd=rnd, sub=1, squash=.7); lamp(rnd, 0, .3, z)
    model('Stool', -.5, 1.02, 0, 20, .8); model('Stool', .45, 1.0, 0, 50, .8, 80); papers(rnd, 0, .1)


def hollow_sacks(rnd):
    m = KB.kp_cloth()
    for x, y, z, r, c in ((-.6, .35, 0, .3, '#7a6a4e'), (-.05, .32, 0, .32, '#6e5f46'), (.5, .36, 0, .28, '#7a6a4e'), (-.32, .32, .34, .28, '#84745a'), (.22, .34, .36, .25, '#6e5f46'), (-.1, .75, 0, .24, '#84745a')):
        blob(x, y, z + r * .72, r, C(c, .08, rnd), mat=m, rnd=rnd, sub=2, squash=.82, jitter=.08); blob(x + .02, y, z + r * 1.42, r * .3, C(c, .08, rnd), mat=m, rnd=rnd, sub=1, squash=1.1, jitter=.2)
    for _ in range(16): KB.hd_rock(.55 + rnd.uniform(-.25, .3), .8 + rnd.uniform(-.15, .2), .03, rnd.uniform(.03, .07), rnd, col=C(rnd.choice(['#8e8f8a', '#5a5650', '#a88a5a']), .1, rnd))
    model('Pickaxe_Bronze', .95, .22, 0, 90, .9, 0)


def hollow_kegs(rnd):
    for x, y, z in ((-.5, .32, 0), (0, .3, 0), (.5, .33, 0), (-.25, .31, .56), (.27, .31, .56)):
        cyl(x, y, z, z + .54, .22, C('#6a3428', .08, rnd), mat=T(), seg=12); [cyl(x, y, z + q, z + q + .04, .23, C('#2c2b2e'), mat=KB.hd_iron(), seg=12) for q in (.06, .42)]
        poly_y = [(x + p[0] * .8, z + .27 + p[1]) for p in (P2(q * TAU / 3 + math.pi / 2, .09) for q in range(3))]; tri_prism_y(poly_y, y + .21, y + .235, C('#c9a95a'), M('paint', .8, .3))
    for i in range(20): a = i * .7; x, y = P2(a, .12 + (i % 3) * .03); blob(.75 + x, .72 + y, .03 + (i // 7) * .03, .03, C('#8a7550', .1, rnd), mat=KB.sb_rope(), rnd=rnd, sub=1, squash=.6)


def hollow_board(rnd):
    c = '#5a4632'
    for x in (-.6, .6): hd_beam((x, .12, 0), (x, .1, 1.7), .1, .1, C(c, .08, rnd), T())
    bx(rnd, T(), '#6b543c', -.7, .1, .75, .7, .16, 1.6); bx(rnd, T(), '#4c3b2b', -.76, .08, 1.58, .76, .22, 1.68)
    for x, z, w, h in ((-.5, 1.1, .3, .38), (-.12, 1.0, .26, .3), (.2, 1.15, .34, .3), (-.15, 1.36, .2, .16)): bx(rnd, M('paper', .95, .15), '#b0a585', x, .16, z, x + w, .168, z + h, bevel=0, ry=rnd.uniform(-7, 7)); [bx(rnd, M('ink', 1, 0), '#4a4238', x + .04, .168, z + h * q, x + w - .06, .174, z + h * q + .012, bevel=0) for q in (.3, .5, .7)]
    for x in (-.48, -.16, .16, .48): blob(x, .24, .62, .12, C('#6a6250' if x != .16 else '#8a4a2a', .06, rnd), mat=KB.hd_iron(), rnd=rnd, sub=2, squash=.75, jitter=.04); blob(x, .34, .63, .035, C('#ffe0a0' if x == -.16 else '#4a4a4c'), mat=M('lens', .3, 0, .4), rnd=rnd, sub=1)
    hd_beam((-.62, .16, .72), (.62, .16, .72), .05, .06, C('#4c3b2b'), T())


def hollow_f_tools(rnd):
    for x, y, a in ((-.2, -.1, 25), (.2, .18, 100)): dx, dy = P2(math.radians(a), .42); hd_beam((x - dx, y - dy, .03), (x + dx, y + dy, .03), .035, .03, C('#6b543c', .1, rnd), T()); ex, ey = P2(math.radians(a + 90), .2); hd_beam((x + dx - ex, y + dy - ey, .04), (x + dx + ex, y + dy + ey, .04), .05, .04, C('#5a5c62'), KB.hd_iron())
    for _ in range(8): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(.2, .6)); KB.hd_rock(x, y, .01, rnd.uniform(.02, .05), rnd)
def hollow_f_gravel(rnd):
    for _ in range(46): x, y = P2(rnd.uniform(0, TAU), .75 * rnd.random() ** .6); KB.hd_rock(x, y * .8, .005, rnd.uniform(.02, .07), rnd, squash=.45)
def hollow_f_rope(rnd):
    p = None
    for i in range(60): a = i * .42; r = .12 + i * .006; q = (math.cos(a) * r, math.sin(a) * r, .02 + (i % 15) * .0005); p and hd_beam(p, q, .035, .03, C('#7d6a48', .12, rnd), KB.sb_rope()); p = q
def hollow_f_walk(rnd):
    """duckboards, one metre along x"""
    for s in (-1, 1): bx(rnd, T(), '#3d3024', -.505, s * .36 - .04, .0, .505, s * .36 + .04, .015, bevel=0)
    for k in range(5):
        if rnd.random() < .12: continue
        x = -.4 + k * .2; bx(rnd, T(), rnd.choice(['#5a4632', '#4f3e2e', '#665039']), x - .08, -.5 + rnd.uniform(-.04, .04), .015, x + .08, .5 + rnd.uniform(-.04, .04), .035, bevel=0, rz=rnd.uniform(-4, 4))
def hollow_f_ore(rnd):
    for _ in range(18): x, y = P2(rnd.uniform(0, TAU), .5 * math.sqrt(rnd.random())); KB.hd_rock(x, y, .01, rnd.uniform(.03, .06), rnd, col=C(rnd.choice(['#8e8f8a', '#a8854a', '#6f7a86']), .12, rnd), squash=.6)
def hollow_f_crack(rnd):
    """where the Hollow Mother broke through: a burst of cracks with a cold light at the bottom"""
    m, gl = M('crack', 1, .1), M('crackglow', .6, 0, .9)
    def crack(x, y, a, L, w, d):
        n = 5; p = (x, y)
        for i in range(n):
            a += rnd.uniform(-.35, .35); q = (p[0] + math.cos(a) * L / n, p[1] + math.sin(a) * L / n); w0, w1 = w * (1 - i / n), w * (1 - (i + 1) / n) + .008; nx, ny = -math.sin(a), math.cos(a)
            hd_flat([(p[0] + nx * w0, p[1] + ny * w0), (q[0] + nx * w1, q[1] + ny * w1), (q[0] - nx * w1, q[1] - ny * w1), (p[0] - nx * w0, p[1] - ny * w0)], .002, hexcol('#0e0f10'), m); hd_beam((p[0], p[1], .009), (q[0], q[1], .009), w0 * .5, .004, hexcol('#2b8f78'), gl)
            if d and rnd.random() < .5: crack(q[0], q[1], a + rnd.choice((-.8, .8)), L * .45, w * .5, d - 1)
            p = q
    for k in range(9): a = k / 9 * TAU + rnd.uniform(-.2, .2); x, y = P2(a, .35); crack(x, y, a, rnd.uniform(1.7, 2.6), .1, 2)
    hd_flat([P2(k / 14 * TAU, rnd.uniform(.38, .55)) for k in range(14)], .004, hexcol('#0b0c0d'), m); hd_flat([P2(k / 14 * TAU, rnd.uniform(.18, .32)) for k in range(14)], .011, hexcol('#1f6a5a'), gl)
    for _ in range(60): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(.5, 2.7)); KB.hd_rock(x, y, .01, rnd.uniform(.03, .11), rnd, squash=.5)


# ------------------------------------------------------------------------------------------------ Gilt Maw: treasure halls of the serpent
SAND, SANDL, GOLD = '#8a7048', '#a88a58', '#c9a23c'
def coins(rnd, n, cx, cy, rx, ry, z=.0):
    for _ in range(n): a, q = rnd.uniform(0, TAU), math.sqrt(rnd.random()); KB.kp_coin(cx + math.cos(a) * rx * q, cy + math.sin(a) * ry * q, z + rnd.uniform(0, .02), rnd.uniform(.035, .05), rnd, tilt=False)
def gem(rnd, x, y, z, r=.04): k = rnd.choice(('ruby', 'emerald')); blob(x, y, z, r, KB.kp_c(k), mat=mat_color('kp_gem_' + k, rough=.15, emit=.5), rnd=rnd, sub=1, jitter=.1)


def gilt_shelves(rnd):
    s, g = KB.kp_stone(), KB.kp_goldmat()
    for x in (-.8, 0, .8): bx(rnd, s, SAND, x - .045, .01, .01, x + .045, .42, 1.55, bevel=.005)
    for z in (.02, .52, 1.02, 1.5): bx(rnd, s, SANDL, -.86, 0, z, .86, .45, z + .07, bevel=.015)
    for z in (.09, .59, 1.09):
        for x0 in (-.7, .1):
            k = rnd.randrange(4)
            if k == 0: [cyl(x0 + .1 + i * .2, .22, z, z + rnd.uniform(.08, .26), .07, KB.kp_c('coin', .08, rnd), mat=g, seg=9) for i in range(3)]
            elif k == 1: [bx(rnd, g, GOLD, x0 + .02 + i * .19, .08, z + j * .08, x0 + .17 + i * .19, .36, z + .07 + j * .08) for j in range(2) for i in range(3 - j)]
            elif k == 2: cyl(x0 + .15, .22, z, z + .2, .07, C('#4a7a78'), mat=KB.kp_glass(), seg=10, r1=.13); cyl(x0 + .15, .22, z + .2, z + .34, .13, C('#4a7a78'), mat=KB.kp_glass(), seg=10, r1=.05); cyl(x0 + .42, .22, z, z + .24, .05, C(GOLD), mat=g, seg=9, r1=.1)
            else: blob(x0 + .28, .22, z + .04, .24, KB.kp_c('coind'), mat=g, rnd=rnd, sub=2, squash=.6, jitter=.12); gem(rnd, x0 + .3, .3, z + .19)
    coins(rnd, 26, .3, .62, .55, .22); gem(rnd, .1, .65, .04)


def gilt_spout(rnd):
    """a serpent's head in the wall pouring gold into a basin"""
    s, g = KB.kp_stone(), KB.kp_goldmat()
    bx(rnd, s, SAND, -.62, 0, 0, .62, .22, 1.7, bevel=.03); hd_hull([(-.68, 0, 1.7), (.68, 0, 1.7), (-.68, .26, 1.7), (.68, .26, 1.7), (0, 0, 2.0), (0, .26, 2.0)], C(SANDL), s)
    hd_hull([(-.3, .2, 1.45), (.3, .2, 1.45), (-.34, .2, 1.1), (.34, .2, 1.1), (-.2, .62, 1.3), (.2, .62, 1.3), (-.18, .6, 1.18), (.18, .6, 1.18)], C('#b8963e'), KB.kp_gilt()); hd_hull([(-.26, .2, 1.0), (.26, .2, 1.0), (-.26, .2, .9), (.26, .2, .9), (-.15, .52, .96), (.15, .52, .96)], C('#9a7a30'), KB.kp_gilt())
    for x in (-.2, .2): blob(x, .46, 1.42, .055, KB.kp_c('emerald'), mat=mat_color('kp_gem_emerald', rough=.15, emit=.5), rnd=rnd, sub=1); hd_cone((x * .7, .56, 1.17), (x * .7, .57, 1.0), .03, .002, C('#d8cda8'), KB.kp_stone(), seg=6)
    for _ in range(40): t = rnd.random(); KB.kp_coin(rnd.uniform(-.09, .09), .46 + rnd.uniform(-.03, .06) + .06 * t, 1.02 - t * .62, .045, rnd)
    cyl(0, .55, 0, .34, .5, C(SAND), mat=s, seg=12, r1=.56); cyl(0, .55, .33, .4, .58, C(SANDL), mat=s, seg=12); blob(0, .55, .34, .48, KB.kp_c('coind'), mat=g, rnd=rnd, sub=2, squash=.4, jitter=.1); [KB.kp_coin(math.cos(a) * r, .55 + math.sin(a) * r, .52 - r * .3, .055, rnd) for a, r in ((rnd.uniform(0, 6.3), rnd.uniform(0, .42)) for _ in range(26))]


def gilt_heap(rnd):
    """gold heaped up in the corner of the wall, with what was thrown on it (no chest: only chests that open look like chests)"""
    g = KB.kp_goldmat()
    for x, y, r, q in ((0, .32, .62, .95), (-.6, .36, .42, .7), (.58, .4, .46, .6), (.1, .75, .42, .4)): blob(x, y, 0, r, KB.kp_c('coind', .05, rnd), mat=g, rnd=rnd, sub=3, squash=q, jitter=.05)
    def top(x, y): return max([0] + [q * math.sqrt(max(0, r * r - (x - a) ** 2 - (y - b) ** 2)) for a, b, r, q in ((0, .32, .62, .95), (-.6, .36, .42, .7), (.58, .4, .46, .6), (.1, .75, .42, .4))])
    for _ in range(190): x, y = rnd.uniform(-1.05, 1.05), rnd.uniform(.05, 1.12); KB.kp_coin(x, y, top(x, y) + .012, rnd.uniform(.04, .055), rnd)
    cyl(-.28, .42, .5, .54, .24, C(GOLD), mat=g, seg=16, axis='y'); cyl(.62, .42, .22, .5, .07, C('#d8b450'), mat=g, seg=9, r1=.13); hd_beam((.2, .5, .42), (.34, .3, 1.15), .05, .02, C('#a8adb4'), KB.hd_iron()); hd_beam((.2, .42, .98), (.42, .42, 1.02), .05, .05, C('#d8b450'), g); [gem(rnd, x, y, top(x, y) + .03, .045) for x, y in ((-.55, .6), (.15, .75), (.4, .6), (-.1, .85))]


def gilt_guard(rnd):
    """a suit of golden scale on a sandstone plinth"""
    s, g = KB.kp_stone(), KB.kp_gilt(); y = .4
    bx(rnd, s, SAND, -.4, .02, 0, .4, .78, .22, bevel=.03); bx(rnd, s, SANDL, -.33, .08, .22, .33, .72, .32, bevel=.02)
    for x in (-.12, .12): cyl(x, y, .32, .95, .08, C('#a8842e'), mat=g, seg=8, r1=.1)
    hd_hull([(-.24, y - .12, .9), (.24, y - .12, .9), (-.24, y + .14, .9), (.24, y + .14, .9), (-.3, y - .12, 1.42), (.3, y - .12, 1.42), (-.26, y + .16, 1.4), (.26, y + .16, 1.4)], C(GOLD), g)
    for z in (1.0, 1.12, 1.24, 1.36): [blob(-.2 + i * .1, y + .15, z, .05, C('#d8b450' if (i + int(z * 9)) % 2 else '#a8842e', .06, rnd), mat=g, rnd=rnd, sub=1, squash=.8) for i in range(5)]
    for x in (-.36, .36): blob(x, y, 1.42, .13, C('#d8b450'), mat=g, rnd=rnd, sub=2, squash=.8); hd_beam((x, y, 1.36), (x * .9, y + .2, 1.0), .1, .1, C('#a8842e'), g)
    blob(0, y, 1.64, .14, C(GOLD), mat=g, rnd=rnd, sub=2, squash=1.15, jitter=.03); bx(rnd, M('void', 1, 0), '#15100a', -.09, y + .1, 1.62, .09, y + .15, 1.66, bevel=0); hd_hull([(-.03, y - .1, 1.74), (.03, y - .1, 1.74), (0, y + .14, 1.76), (0, y - .02, 2.0)], C('#8e2a3c'), KB.kp_cloth())
    hd_beam((-.33, y + .24, .3), (-.33, y + .22, 2.1), .04, .04, C('#6a4a2a'), KB.kp_wood()); hd_cone((-.33, y + .22, 2.08), (-.33, y + .22, 2.34), .06, .005, C('#d8b450'), g, seg=4)


def gilt_vases(rnd):
    g = KB.kp_goldmat(); s = KB.kp_stone()
    for x, y, h, c, m in ((-.6, .35, .9, '#a8842e', g), (-.15, .3, .62, '#4a6e74', s), (.28, .34, 1.05, '#7a3a2c', s), (.68, .36, .56, GOLD, g), (.02, .68, .4, '#7a3a2c', s)):
        cyl(x, y, 0, h * .45, h * .13, C(c, .05, rnd), mat=m, seg=12, r1=h * .26); cyl(x, y, h * .45, h * .8, h * .26, C(c, .05, rnd), mat=m, seg=12, r1=h * .11); cyl(x, y, h * .8, h, h * .1, C(c, .05, rnd), mat=m, seg=12, r1=h * .16); cyl(x, y, h * .4, h * .5, h * .262, C('#d8b450'), mat=g, seg=12)
    coins(rnd, 24, .45, .75, .4, .2)


def gilt_relief(rnd):
    s = KB.kp_stone(); bx(rnd, s, SAND, -.95, 0, 0, .95, .16, 1.6, bevel=.03); bx(rnd, s, SANDL, -1.02, 0, 1.58, 1.02, .24, 1.72, bevel=.02); bx(rnd, s, SANDL, -1.02, 0, 0, 1.02, .26, .16, bevel=.02)
    for i in range(84):                                                      # the serpent that eats its own tail
        t = i / 83; a = math.radians(70) + t * math.radians(335); x, z = P2(a, .5); r = .03 + .075 * min(1, t * 2.2); blob(x, .17, .87 + z, r, C('#b8963e' if i % 3 else '#8a6c2a', .06, rnd), mat=KB.kp_gilt(), rnd=rnd, sub=1, jitter=.03)
    a = math.radians(47); at = lambda u, v, y: (math.cos(a) * (.5 + v) - math.sin(a) * u, y, .87 + math.sin(a) * (.5 + v) + math.cos(a) * u)
    hd_hull([at(-.06, -.13, .16), at(-.06, .13, .16), at(-.06, -.1, .32), at(-.06, .1, .32), at(.26, -.05, .18), at(.26, .05, .18), at(.24, 0, .27)], C('#d8b450'), KB.kp_gilt()); gem(rnd, *at(.06, -.06, .31), .03); gem(rnd, *at(.06, .06, .31), .03)
    for x, z in ((-.78, .34), (-.78, 1.4), (.78, .34), (.78, 1.4), (0, .87)): cyl(x, .16, z, z + .05, .1, C(GOLD), mat=KB.kp_gilt(), seg=12, axis='y')


def gilt_f_coins(rnd): coins(rnd, 46, 0, 0, .7, .55); [gem(rnd, *P2(rnd.uniform(0, 6), rnd.uniform(0, .5)), .02, .03) for _ in range(3)]
def gilt_f_trail(rnd):
    for i in range(34): t = i / 33; KB.kp_coin(-.85 + 1.7 * t + rnd.uniform(-.06, .06), math.sin(t * 5) * .22 + rnd.uniform(-.1, .1), .002, .045, rnd, tilt=False)
def gilt_f_skin(rnd):
    m = M('skin', .6, .25)
    for i in range(24): t = i / 23; x, y = -.8 + 1.6 * t, math.sin(t * 7) * .26; blob(x, y, .01, .07 + .05 * math.sin(t * math.pi), C('#8f8a6a' if i % 2 else '#79745a', .08, rnd), mat=m, rnd=rnd, sub=1, squash=.12, jitter=.1)
def gilt_f_plates(rnd):
    for x, y, r in ((-.3, .1, .17), (.15, -.2, .13), (.35, .2, .15)): cyl(x, y, 0, .015, r, C(GOLD, .08, rnd), mat=KB.kp_goldmat(), seg=14); cyl(x, y, .015, .02, r * .65, C('#8a6a22', .08, rnd), mat=KB.kp_goldmat(), seg=14)
    coins(rnd, 10, 0, 0, .6, .4)
def gilt_f_sand(rnd):
    m = M('sand', 1, .5); hd_flat([P2(k / 22 * TAU, .8 * (.75 + .2 * math.sin(k * 1.3))) for k in range(22)], .001, hexcol('#6e5a3a'), m, t=.002); [blob(*P2(rnd.uniform(0, 6.3), rnd.uniform(0, .6)), .004, rnd.uniform(.08, .2), C('#7d6844', .08, rnd), mat=m, rnd=rnd, sub=2, squash=.06) for _ in range(8)]
def gilt_f_serpent(rnd):
    rail_seal(rnd, ['#a08a58', '#6a4a2a', '#c9a23c', '#5c4a30', '#66543a', '#524228']); m = M('tess', .8, .25); N = 90
    for i in range(N):                                                       # a serpent coiled three times round, scale by scale
        t = i / N; a = t * TAU * 2.6; r = 1.95 - 1.45 * t; w = (.05 + .13 * min(1, t * 6)) * (1 - .15 * t); a1 = a + .92 * TAU * 2.6 / N; r1 = 1.95 - 1.45 * (t + .92 / N)
        for s, c in ((1, '#b8963e'), (-1, '#8a6c2a')): hd_flat([P2(a, r), P2(a, r + s * w), P2(a1, r1 + s * w), P2(a1, r1)], .009, C(c if i % 4 else '#4a7a58', .12, rnd), m, t=.004)
    a = 2.6 * TAU; hx, hy = P2(a, .5); d = a + math.pi / 2 + .5; f, n = (math.cos(d), math.sin(d)), (-math.sin(d), math.cos(d)); at = lambda u, v: (hx + f[0] * u + n[0] * v, hy + f[1] * u + n[1] * v)
    poly(rnd, [at(-.08, .16), at(.2, .26), at(.55, .08), at(.55, -.08), at(.2, -.26), at(-.08, -.16)], .015, '#d8b450', m); [poly(rnd, [at(.24, s * .1), at(.34, s * .06), at(.32, s * .15)], .021, '#a01830', m) for s in (-1, 1)]; poly(rnd, [at(.55, .02), at(.85, .08), at(.7, 0), at(.85, -.08), at(.55, -.02)], .012, '#a01830', m)
def gilt_f_runner(rnd): runner(rnd, '#5a3a20', '#b08a3a', lambda r, m: [hd_flat([(x - .1, .0), (x, -.26), (x + .1, 0), (x, .26)], .009, hexcol('#8a6a2e'), m, t=.003) for x in (-.25, .25)], '#3a2716')


# ------------------------------------------------------------------------------------------------ Sorrowstone: crypts
def sorrow_loculi(rnd):
    """burial niches cut in a block of masonry, a sleeper or a skull in each"""
    s = KB.sr_stone(); bx(rnd, s, '#5d6066', -.95, 0, 0, .95, .1, 1.55, bevel=0)
    for x in (-.93, 0, .93): bx(rnd, s, '#7f8389', x - .07, .01, .01, x + .07, .48, 1.55, bevel=.005)
    for z in (0, .5, 1.0, 1.5): bx(rnd, s, '#8d9196', -1.03, 0, z, 1.03, .52, z + .08, bevel=.015)
    for x0 in (-.87, .09):
        for z in (.08, .58, 1.08):
            k = rnd.randrange(4)
            if k == 0: hd_hull([(x0 + .05, .1, z), (x0 + .75, .15, z), (x0 + .05, .4, z), (x0 + .75, .35, z), (x0 + .12, .25, z + .2), (x0 + .5, .25, z + .16), (x0 + .74, .25, z + .13)], C('#a59f8c', .06, rnd), KB.sr_cloth()); [hd_beam((x0 + q, .1, z + .1), (x0 + q + .05, .42, z + .1), .02, .1, C('#7f7a6a'), KB.sr_cloth()) for q in (.2, .4, .6)]
            elif k == 1: [KB.sr_skull(x0 + .12 + i * .2, .3, z, rnd, rz=90 + rnd.uniform(-25, 25)) for i in range(4)]
            elif k == 2: [KB.sr_bone((x0 + rnd.uniform(0, .2), rnd.uniform(.15, .4), z + .03 + i * .03), (x0 + rnd.uniform(.5, .76), rnd.uniform(.15, .4), z + .03 + i * .03), rnd) for i in range(6)]; KB.sr_skull(x0 + .4, .36, z + .12, rnd, rz=80)
            else: [KB.sr_candle(x0 + .1 + i * .15, rnd.uniform(.2, .42), z, rnd.uniform(.05, .2), rnd, rnd.random() < .7) for i in range(5)]


def sorrow_waxwall(rnd):
    s = KB.sr_stone(); [bx(rnd, s, c, -w, 0, z, w, d, h, bevel=.02) for w, d, z, h, c in ((.87, .75, 0, .17, '#6d7177'), (.84, .52, .15, .37, '#7a7e84'), (.81, .28, .35, .58, '#878b90'))]
    for y, z in ((.63, .16), (.4, .36), (.15, .58)):
        for i in range(12): KB.sr_candle(-.78 + i * .142 + rnd.uniform(-.03, .03), y + rnd.uniform(-.05, .05), z, rnd.uniform(.05, .3), rnd, rnd.random() < .6)
        for _ in range(9): blob(rnd.uniform(-.8, .8), y + .11, z - .05, rnd.uniform(.03, .06), C('#e6dfca', .05, rnd), mat=KB.sr_waxm(), rnd=rnd, sub=1, squash=2, jitter=.25)
    for _ in range(8): x = rnd.uniform(-.9, .9); blob(x, .82, .01, rnd.uniform(.05, .1), C('#bfb59a', .05, rnd), mat=KB.sr_waxm(), rnd=rnd, sub=1, squash=.2, jitter=.3)


def sorrow_upright(rnd):
    """a coffin of stone stood on end, its lid slipped and the dead man looking out"""
    s = KB.sr_stone(); shape = lambda k, y0, y1, c, m=None: tri_prism_y([(x * k, .1 + (z - .1) * (k * .5 + .5)) for x, z in ((-.28, .1), (.28, .1), (.46, 1.45), (.28, 1.95), (-.28, 1.95), (-.46, 1.45))], y0, y1, c, m or s)
    bx(rnd, s, '#6d7177', -.55, 0, 0, .55, .6, .12, bevel=.02); shape(1, .05, .42, C('#8d9196')); shape(.8, .42, .43, hexcol('#0f0f13'), M('void', 1, 0))
    KB.sr_skull(0, .42, 1.42, rnd, rz=90, s=1.25); [KB.sr_bone((-.17, .45, 1.28 - i * .09), (.17, .45, 1.28 - i * .09), rnd, .016) for i in range(4)]; KB.sr_bone((0, .45, 1.4), (0, .45, .75), rnd, .024); [KB.sr_bone((x, .46, .74), (x * 1.2, .47, .2), rnd, .024) for x in (-.09, .09)]; KB.sr_bone((-.2, .46, 1.3), (.06, .5, .98), rnd); KB.sr_bone((.2, .46, 1.3), (-.06, .5, 1.0), rnd)
    before = set(bpy.data.objects); shape(1, 0, .1, C('#a3a7ab')); hd_beam((0, .11, .5), (0, .11, 1.6), .08, .03, C('#787c82'), s); hd_beam((-.2, .11, 1.25), (.2, .11, 1.25), .08, .03, C('#787c82'), s); bpy.context.view_layer.update()
    R = Matrix.Translation(KB.G(.62, .62, 0)) @ Matrix.Rotation(math.radians(12), 4, 'Y') @ Matrix.Rotation(math.radians(12), 4, 'X') @ Matrix.Rotation(math.radians(20), 4, 'Z')
    for o in set(bpy.data.objects) - before: o.matrix_world = R @ Matrix.Scale(.86, 4) @ o.matrix_world


def sorrow_urns(rnd):
    s = KB.sr_stone()
    for x in (-.7, .7): bx(rnd, s, '#7f8389', x - .04, .01, .01, x + .04, .39, 1.5, bevel=.005)
    bx(rnd, s, '#565a60', -.7, 0, 0, .7, .06, 1.5, bevel=0); [bx(rnd, s, '#8d9196', -.76, 0, z, .76, .42, z + .06, bevel=.015) for z in (0, .48, .96, 1.46)]
    for z in (.06, .54, 1.02):
        for i in range(4):
            if rnd.random() < .14: continue
            x, h, c = -.48 + i * .32, rnd.uniform(.26, .36), rnd.choice(['#9aa0a4', '#5a5f72', '#7d6f62', '#a59f8c']); cyl(x, .22, z, z + h * .55, h * .2, C(c, .06, rnd), mat=KB.sr_marble(), seg=10, r1=h * .33); cyl(x, .22, z + h * .55, z + h * .85, h * .33, C(c, .06, rnd), mat=KB.sr_marble(), seg=10, r1=h * .15); blob(x, .22, z + h * .92, h * .13, C('#4b4e55'), mat=KB.sr_iron(), rnd=rnd, sub=1)
    for _ in range(9): blob(rnd.uniform(-.5, .5), rnd.uniform(.5, .75), .02, rnd.uniform(.03, .07), C('#9aa0a4', .1, rnd), mat=KB.sr_marble(), rnd=rnd, sub=1, squash=.4, jitter=.35)


def sorrow_drape(rnd):
    """black drapes on an iron rail with a wreath of dead flowers"""
    m = KB.sr_cloth(); i_ = KB.sr_iron(); [hd_beam((x, .16, 0), (x, .16, 1.9), .06, .06, C('#2c2d32'), i_) for x in (-.8, .8)]; hd_beam((-.95, .16, 1.88), (.95, .16, 1.88), .06, .06, C('#3a3b42'), i_); [blob(x, .16, 1.9, .08, C('#55575e'), mat=i_, rnd=rnd, sub=1) for x in (-.97, .97)]
    for k in range(13): x = -.72 + k * .12; z = .06 + .12 * abs(math.sin(k * 2.2)); hd_beam((x, .16 + (k % 2) * .05, 1.85), (x + rnd.uniform(-.03, .03), .17 + (k % 2) * .08, z), .125, .05, C('#34323f' if k % 2 else '#26242f', .08, rnd), m)
    for k in range(20): a = k / 20 * TAU; x, z = P2(a, .27); blob(x, .32, 1.15 + z, rnd.uniform(.05, .08), C(rnd.choice(['#4a4634', '#6a4a4a', '#5a5a44', '#7d7462']), .12, rnd), mat=M('petal', .95, .2), rnd=rnd, sub=1, jitter=.3)
    [KB.sr_candle(x, .55, 0, h, rnd, h > .15, .04) for x, h in ((-.5, .32), (-.36, .14), (.42, .26), (.56, .1))]


def sorrow_mourners(rnd):
    s = KB.sr_marble()
    bx(rnd, KB.sr_stone(), '#6d7177', -.8, .02, 0, .8, .62, .2, bevel=.02)
    for x, h in ((-.42, 1.35), (.4, 1.22)):
        hd_cone((x, .3, .2), (x, .3, .2 + h * .62), .24, .13, C('#a3a7ab', .04, rnd), s, seg=9); blob(x, .34, .2 + h * .68, .16, C('#a3a7ab', .04, rnd), mat=s, rnd=rnd, sub=2, squash=.8, jitter=.06); blob(x, .4, .2 + h * .84, .12, C('#b3b7ba', .04, rnd), mat=s, rnd=rnd, sub=2, squash=1.15, jitter=.05); hd_hull([(x - .13, .27, .2 + h * .7), (x + .13, .27, .2 + h * .7), (x - .1, .44, .2 + h * .96), (x + .1, .44, .2 + h * .96), (x, .3, .2 + h)], C('#8d9196'), s)
        for k in range(6): a = k / 6 * math.pi; dx, dy = P2(a, .22); hd_beam((x + dx, .3 + dy, .22), (x + dx * .5, .3 + dy * .5, .2 + h * .55), .03, .03, C('#888c91', .06, rnd), s)
    [KB.sr_candle(x, .52, .2, h, rnd, True) for x, h in ((-.05, .24), (.06, .14), (-.72, .1))]


def sorrow_f_ledger(rnd):
    """a gravestone let into the floor"""
    s = M('ledger', .85, .4); poly(rnd, [(-.8, -.42), (.8, -.42), (.8, .42), (-.8, .42)], .001, '#5f646b', s); poly(rnd, [(-.72, -.34), (.72, -.34), (.72, .34), (-.72, .34)], .008, '#73787e', s)
    poly(rnd, [(-.1, -.035), (.55, -.035), (.55, .035), (-.1, .035)], .014, '#484c53', s); poly(rnd, [(.3, -.2), (.37, -.2), (.37, .2), (.3, .2)], .014, '#484c53', s)
    for k in range(4): y = -.2 + k * .13; poly(rnd, [(-.62, y), (-.62 + rnd.uniform(.25, .4), y), (-.62 + rnd.uniform(.25, .4), y + .03), (-.62, y + .03)], .014, '#50545b', s)
    hd_beam((-.2, -.36, .016), (.1, .05, .016), .02, .004, hexcol('#2b2d33'), s); hd_beam((.1, .05, .016), (.02, .36, .016), .02, .004, hexcol('#2b2d33'), s)
def sorrow_f_petals(rnd):
    for _ in range(34): x, y = P2(rnd.uniform(0, TAU), .6 * math.sqrt(rnd.random())); blob(x, y, .006, rnd.uniform(.02, .045), C(rnd.choice(['#7d7f8a', '#6a5a6e', '#a59f98', '#4a4c44']), .1, rnd), mat=M('petal', .95, .2), rnd=rnd, sub=1, squash=.2)
def sorrow_f_bones(rnd):
    for _ in range(9): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(0, .5)); a = rnd.uniform(0, TAU); KB.sr_bone((x, y, .02), (x + math.cos(a) * .26, y + math.sin(a) * .26, .02), rnd, .014)
def sorrow_f_wax(rnd):
    for _ in range(6): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(0, .4)); blob(x, y, .003, rnd.uniform(.08, .16), C('#a39b84', .05, rnd), mat=KB.sr_waxm(), rnd=rnd, sub=2, squash=.05, jitter=.2)
def sorrow_f_dust(rnd): m = M('dust', 1, .4); [blob(*P2(rnd.uniform(0, 6.3), rnd.uniform(0, .55)), .002, rnd.uniform(.12, .28), C('#6d7078', .08, rnd), mat=m, rnd=rnd, sub=2, squash=.02) for _ in range(7)]
def sorrow_f_eye(rnd):
    """a weeping eye"""
    rail_seal(rnd, ['#8d9196', '#4b5262', '#a3b4c4', '#4f545e', '#585d67', '#474c56']); m = M('tess', .8, .25); N = 16; up = [(-1.5 + 3 * i / N, -math.sin(i / N * math.pi) * .85) for i in range(N + 1)]
    for g, c, z in ((1, '#a9adb0', .009), (.9, '#c3c4c2', .014)): poly(rnd, [(x * g, y * g) for x, y in up] + [(x * g, -y * g * .85) for x, y in up[1:-1][::-1]], z, c, m)
    for r, c, z in ((.6, '#3a5a78', .02), (.5, '#5a86a8', .025), (.26, '#14161c', .03)): poly(rnd, [P2(k / 20 * TAU, r) for k in range(20)], z, c, m)
    for x, L in ((-.55, .95), (0, 1.3), (.5, .8)): poly(rnd, [(x - .05, .75), (x + .05, .75), (x + .12, .75 + L), (x, .92 + L), (x - .12, .75 + L)], .018, '#7fb0cc', m)
    for i in range(9): t = .1 + i * .1; x, y = -1.5 + 3 * t, -math.sin(t * math.pi) * .92; poly(rnd, [(x - .05, y), (x + .05, y), (x * 1.18, y - .3)], .012, '#8d9196', m)
def sorrow_f_runner(rnd): runner(rnd, '#2a2a36', '#7d828a', lambda r, m: [hd_flat([(-.03, -.2), (.03, -.2), (.03, .2), (-.03, .2)], .009, hexcol('#6d7178'), m, t=.003), hd_flat([(-.12, -.1), (.12, -.1), (.12, -.04), (-.12, -.04)], .009, hexcol('#6d7178'), m, t=.003)], '#1b1b24')


# ------------------------------------------------------------------------------------------------ Wyrmhold: dragon bones and the Crimson Tithe
def B(): return KB.wh_bonem()
def wyrm_skull(rnd):
    """a dragon's skull as long as a man, set against the wall, red candles on its brow"""
    c, d = '#b8ad8d', '#8f8569'
    hd_hull([(-.55, .1, .35), (.55, .1, .35), (-.62, .1, .8), (.62, .1, .8), (-.4, .1, 1.1), (.4, .1, 1.1), (-.4, .75, .4), (.4, .75, .4), (-.42, .7, .92), (.42, .7, .92)], C(c, .04, rnd), B())
    hd_hull([(-.4, .7, .36), (.4, .7, .36), (-.38, .7, .85), (.38, .7, .85), (-.2, 1.55, .3), (.2, 1.55, .3), (-.16, 1.52, .52), (.16, 1.52, .52)], C('#d3c9aa', .04, rnd), B()); hd_hull([(-.42, .3, .02), (.42, .3, .02), (-.44, .3, .2), (.44, .3, .2), (-.18, 1.42, .03), (.18, 1.42, .03), (-.16, 1.4, .14), (.16, 1.4, .14)], C(d, .04, rnd), B())
    for s in (-1, 1):
        blob(s * .33, .7, .78, .12, hexcol('#120d0c'), mat=M('void', 1, 0), rnd=rnd, sub=2, squash=.8, jitter=.05); blob(s * .1, 1.5, .47, .045, hexcol('#120d0c'), mat=M('void', 1, 0), rnd=rnd, sub=1); hd_cone((s * .45, .2, .95), (s * .8, .06, 1.45), .13, .07, C(d, .05, rnd), B(), 8); hd_cone((s * .8, .06, 1.45), (s * .85, .12, 1.95), .07, .008, C('#7d7560', .05, rnd), B(), 8)
        for k in range(6): y = .8 + k * .13; x = s * (.39 - k * .035); hd_cone((x, y, .36), (x, y + .01, .17 + (k % 2) * .05), .035, .004, C('#e2d9bc', .04, rnd), B(), 5); hd_cone((x * .95, y - .06, .14), (x * .95, y - .05, .3), .03, .004, C('#d3c9aa', .04, rnd), B(), 5)
    for x, y, h in ((-.2, .35, .2), (0, .3, .28), (.18, .38, .14)): candle(rnd, x, y, 1.05, h, '#ffb060', '#9a1a1a')


def wyrm_spine(rnd):
    """a dragon's rib cage, the backbone along the wall and the ribs still standing"""
    c = '#b8ad8d'
    for i in range(9):
        t = i / 8; x = -1.15 + 2.3 * t; z = .2 + .03 * math.sin(i * 2); blob(x, .2, z, .14, C(c, .07, rnd), mat=B(), rnd=rnd, sub=1, squash=.9, jitter=.12); hd_cone((x, .18, z), (x - .04, .02, z + .16), .05, .01, C('#968c70', .07, rnd), B(), 5)
        if i in (0, 8): continue
        h = (.85 + .5 * math.sin(t * math.pi)) * (.45 if i == 5 else 1); d = .5 + .45 * math.sin(t * math.pi); n = 7; p = [(x + .06 * math.sin(a), .2 + d * math.sin(a) * .95, z + h * .5 * (1 - math.cos(a))) for a in (q / n * 2.45 * (.55 if i == 5 else 1) for q in range(n + 1))]
        for k, (a, b) in enumerate(zip(p, p[1:])): hd_cone(a, b, .06 - k * .006, .055 - k * .006, C(c, .05, rnd), B(), 6)
    for _ in range(12): blob(rnd.uniform(-1.1, 1.1), rnd.uniform(.5, 1.05), .03, rnd.uniform(.03, .06), C('#968c70', .1, rnd), mat=B(), rnd=rnd, sub=1, squash=.5, jitter=.3)


def wyrm_nest(rnd):
    for i in range(60): a = rnd.uniform(0, TAU); r = rnd.uniform(.55, .85); x, y = P2(a, r); b = a + math.pi / 2 + rnd.uniform(-.5, .5); hd_beam((x - math.cos(b) * .22, .78 + (y - math.sin(b) * .2) * .85, rnd.uniform(.03, .2)), (x + math.cos(b) * .22, .78 + (y + math.sin(b) * .2) * .85, rnd.uniform(.06, .26)), .05, .05, C(rnd.choice(['#3a2a22', '#4a382c', '#2b211d', '#9c9276']), .1, rnd), KB.wh_wood())
    for x, y, r, c in ((-.32, .68, .3, '#6a2622'), (.27, .62, .33, '#4a3a44'), (.0, 1.0, .27, '#6a2622')):
        blob(x, y, .3, r, C(c, .05, rnd), mat=M('egg', .45, .5), rnd=rnd, sub=2, squash=1.3, jitter=.03)
        for _ in range(16): a, e = rnd.uniform(0, TAU), rnd.uniform(-.2, 1.2); blob(x + math.cos(a) * math.cos(e) * r * .96, y + math.sin(a) * math.cos(e) * r * .96, .3 + math.sin(e) * r * 1.27, .035, C('#a0504a' if c[1] == '7' else '#6a5a68', .1, rnd), mat=M('egg', .45, .5), rnd=rnd, sub=1, squash=.6)
    cyl(.55, 1.1, 0, .16, .15, C('#5a2420'), mat=M('egg', .45, .5), seg=9, r1=.21); [hd_cone((.55 + math.cos(k) * .2, 1.1 + math.sin(k) * .2, .14), (.55 + math.cos(k) * .22, 1.1 + math.sin(k) * .22, .14 + rnd.uniform(.05, .16)), .06, .005, C('#7a2a26', .08, rnd), M('egg', .45, .5), 4) for k in range(6)]


def wyrm_reliquary(rnd):
    s, i_ = KB.wh_stone(), KB.wh_iron()
    bx(rnd, s, '#4a4242', -.75, .02, 0, .75, .7, .16, bevel=.02); bx(rnd, s, '#5e5654', -.62, .05, .16, .62, .55, .85, bevel=.02); bx(rnd, KB.wh_cloth(), '#6a1418', -.34, .04, .5, .34, .575, .9, bevel=.01); bx(rnd, s, '#6e6563', -.7, .02, .84, .7, .62, .93, bevel=.02)
    for x in (-.56, .56): hd_beam((x, .14, .93), (x, .14, 1.9), .09, .09, C('#3a3434'), s); hd_cone((x, .14, 1.88), (x, .14, 2.15), .09, .005, C('#2a2a2e'), i_, 4)
    tri_prism_y([(-.62, 1.8), (.62, 1.8), (.4, 1.98), (0, 2.12), (-.4, 1.98)], .08, .2, C('#3a3434'), s); bx(rnd, KB.wh_cloth(), '#7a161c', -.5, .1, 1.0, .5, .13, 1.8, bevel=0)
    tri_prism_y([(0, 1.12), (.2, 1.4), (.08, 1.36), (.12, 1.66), (0, 1.5), (-.12, 1.66), (-.08, 1.36), (-.2, 1.4)], .13, .15, C('#b08a3a'), M('paint', .8, .3))   # the Tithe's flame
    hd_cone((0, .36, .93), (0, .36, 1.0), .16, .1, C('#b08a3a'), KB.kp_gilt(), 8); KB.sr_skull(0, .36, 1.0, rnd, rz=90, s=1.2)
    for x, h in ((-.5, .26), (-.36, .14), (.34, .2), (.5, .3)): candle(rnd, x, .42, .93, h, '#ffb060', '#9a1a1a')


def wyrm_scrolls(rnd):
    w = KB.wh_wood()
    for x in (-.6, .6): bx(rnd, w, '#3a281c', x - .04, .02, 0, x + .04, .4, 1.6)
    bx(rnd, w, '#241812', -.6, .02, 0, .6, .05, 1.6); [bx(rnd, w, '#4a3424', -.62, .02, z, .62, .42, z + .05) for z in (.04, .44, .84, 1.24, 1.56)]; hd_beam((-.6, .4, .08), (.6, .4, 1.6), .03, .03, C('#2a2a2e'), KB.wh_iron())
    for z in (.09, .49, .89, 1.29):
        x = -.5
        while x < .48:
            k = rnd.random()
            if k < .4: [cyl(x + .05 + (j % 2) * .035, .24, z + .045 + j * .07, z + .345 + j * .07, .036, C('#b39a72', .1, rnd), mat=M('paper', .95, .15), seg=7, axis='y') for j in range(rnd.randint(1, 3))]; x += .14
            elif k < .85: h = rnd.uniform(.2, .28); bx(rnd, KB.kp_cloth(), rnd.choice(['#5a1418', '#2a2226', '#4a3424', '#6a1a20']), x, .1, z, x + .07, .36, z + h); x += .085
            else: KB.sr_skull(x + .1, .26, z, rnd, rz=90); x += .22
    bx(rnd, KB.kp_cloth(), '#5a1418', -.3, .6, 0, -.02, .82, .06, rz=25); cyl(.3, .7, .04, .36, .035, C('#b39a72'), mat=M('paper', .95, .15), seg=7, axis='x')


def wyrm_arms(rnd):
    w, i_ = KB.wh_wood(), KB.wh_iron(); [hd_beam((x, .3, 0), (x, .1, 1.35), .08, .08, C('#3a281c'), w) for x in (-.7, .7)]; [hd_beam((-.78, y, z), (.78, y, z), .07, .07, C('#4a3424', .06, rnd), w) for y, z in ((.32, .22), (.15, 1.2))]
    for k, x in enumerate((-.52, -.26, 0, .26, .52)):
        hd_beam((x, .46, .04), (x, .16, 1.62), .035, .035, C('#4a3424', .1, rnd), w)
        if k % 2: hd_cone((x, .16, 1.6), (x, .1, 1.95), .06, .004, C('#6a6c72'), i_, 4)
        else: hd_hull([(x - .02, .17, 1.35), (x - .02, .15, 1.62), (x + .2, .18, 1.28), (x + .22, .15, 1.68), (x, .19, 1.35), (x, .17, 1.62)], C('#5c5e64'), i_)
    cyl(-.2, .5, .3, .36, .3, C('#6a1418'), mat=w, seg=14, axis='y'); cyl(-.2, .54, .3, .35, .08, C('#b08a3a'), mat=KB.kp_gilt(), seg=10, axis='y')


def wyrm_wing(rnd):
    """the bones and torn skin of a dragon's wing nailed up on a frame of stakes"""
    m = M('hide', .8, .4); tip = [(-1.0, .1, 1.75), (-.45, .1, 1.98), (.15, .1, 1.9), (.7, .1, 1.55), (1.05, .1, .95)]; base = (-.75, .12, .35)
    for a, b, c in zip(tip, tip[1:], ('#6a2a24', '#5a221e', '#6a2a24', '#54201c')):
        mid = (a[0] * .45 + b[0] * .45 + base[0] * .1, .1, (a[2] + b[2]) * .45 + base[2] * .1 - .12); hd_hull([(p[0], y, p[2]) for p in (base, a, mid) for y in (.08, .1)], C(c, .06, rnd), m); hd_hull([(p[0], y, p[2]) for p in (base, mid, b) for y in (.08, .1)], C(c, .06, rnd), m)
    for p in tip: hd_cone(base, p, .06, .02, C('#c9bf9f', .05, rnd), B(), 6); hd_cone(p, (p[0] * 1.06, .14, p[2] + .1), .03, .003, C('#7d7560'), B(), 5)
    for x, z in ((-1.02, 1.85), (.72, 1.6), (.1, 1.95)): hd_beam((x, .05, 0), (x, .05, z), .07, .07, C('#33241a'), KB.wh_wood())
    [blob(rnd.uniform(-.6, .9), rnd.uniform(.25, .5), .02, rnd.uniform(.03, .07), C('#6a2a24', .12, rnd), mat=m, rnd=rnd, sub=1, squash=.3, jitter=.3) for _ in range(9)]


def wyrm_f_claw(rnd):
    m = M('scar', 1, .1)
    for k in range(4):
        y = -.36 + k * .24; n = 6; L = .8 - abs(k - 1.5) * .1; top = [(-L + 2 * L * i / n, y + .12 * math.sin(i / n * 2.4) + .035 * math.sin(i / n * math.pi)) for i in range(n + 1)]; bot = [(-L + 2 * L * i / n, y + .12 * math.sin(i / n * 2.4) - .035 * math.sin(i / n * math.pi)) for i in range(1, n)][::-1]; hd_flat(top + bot, .001, hexcol('#0f0b0b'), m, t=.002)
        [KB.hd_rock(-L + 2 * L * rnd.random(), y + rnd.uniform(-.1, .14), .005, rnd.uniform(.015, .04), rnd, squash=.5) for _ in range(5)]
def wyrm_f_scales(rnd):
    for _ in range(18): x, y = P2(rnd.uniform(0, TAU), .55 * math.sqrt(rnd.random())); a = rnd.uniform(0, TAU); q = [(x + math.cos(a + b) * r, y + math.sin(a + b) * r) for b, r in ((0, .1), (1.4, .06), (2.6, .07), (3.7, .07), (4.9, .06))]; hd_flat(q, .004, C(rnd.choice(['#7a2a26', '#5a2220', '#8a4034', '#4a3a40']), .1, rnd), M('scale', .35, .2), t=.008)
def wyrm_f_ash(rnd): m = M('ash', 1, .5); [blob(*P2(rnd.uniform(0, 6.3), rnd.uniform(0, .5)), .002, rnd.uniform(.12, .3), C(c, .08, rnd), mat=m, rnd=rnd, sub=2, squash=.02) for c in ('#1a1616', '#1f1a1a', '#2c2625', '#1a1616', '#37302e', '#241f1e')]; [hd_beam((x, y, .02), (x + .2, y + .08, .02), .04, .03, hexcol('#14100f'), KB.wh_wood()) for x, y in ((-.2, .1), (.05, -.2))]
def wyrm_f_bones(rnd):
    for _ in range(7): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(0, .45)); a = rnd.uniform(0, TAU); L = rnd.uniform(.25, .5); hd_cone((x, y, .03), (x + math.cos(a) * L, y + math.sin(a) * L, .03), .035, .025, C('#b5ab8c', .08, rnd), B(), 6); blob(x, y, .035, .05, C('#c9bf9f', .06, rnd), mat=B(), rnd=rnd, sub=1)
def wyrm_f_wax(rnd):
    for _ in range(7): x, y = P2(rnd.uniform(0, TAU), rnd.uniform(0, .4)); blob(x, y, .003, rnd.uniform(.06, .13), C('#6a1418', .06, rnd), mat=KB.sr_waxm(), rnd=rnd, sub=2, squash=.05, jitter=.2)
    [cyl(x, y, 0, .05, .035, C('#8a1a1c', .06, rnd), mat=KB.sr_waxm(), seg=7) for x, y in ((-.15, .1), (.2, -.05), (.05, .25))]
def wyrm_f_circle(rnd):
    """the summoning circle under the Archdaemon: a dragon's eye in a ring of claws, cut in the rock and inlaid with red stone"""
    m = M('tess', .8, .25); ring_mosaic(rnd, [(2.8, 2.98, 72, ['#4a4242', '#5a504e']), (2.5, 2.74, 48, ['#5a1a1c', '#6a2022', '#4a1618']), (2.36, 2.46, 72, ['#4a4242']), (1.42, 1.52, 48, ['#6a2022'])])
    for k in range(7): a = k / 7 * TAU; poly(rnd, [P2(a - .16, 1.52), P2(a + .16, 1.52), P2(a + .1, 1.95), P2(a + .22, 2.36), P2(a - .02, 2.0)], .009, '#7a2426', m); b = a + TAU / 14; poly(rnd, [P2(b, 1.72), P2(b + .06, 1.9), P2(b, 2.08), P2(b - .06, 1.9)], .009, '#8a7a4e', m)
    N = 16; lens = [(-1.2 + 2.4 * i / N, -math.sin(i / N * math.pi) * .62) for i in range(N + 1)]; poly(rnd, lens + [(x, -y) for x, y in lens[1:-1][::-1]], .009, '#6a2022', m); poly(rnd, [(x * .86, y * .86) for x, y in lens] + [(x * .86, -y * .86) for x, y in lens[1:-1][::-1]], .014, '#a8762e', m); poly(rnd, [(0, -.52), (.12, 0), (0, .52), (-.12, 0)], .02, '#120c0c', m)
def wyrm_f_runner(rnd): runner(rnd, '#4a1216', '#2a2022', lambda r, m: hd_flat([(0, -.24), (.12, .02), (.05, 0), (.06, .2), (0, .1), (-.06, .2), (-.05, 0), (-.12, .02)], .009, hexcol('#8a6a34'), m, t=.003), '#260b0e')


# ------------------------------------------------------------------------------------------------ landmarks: one great piece a dungeon
# Each stands once, on the far wall of the boss's hall (src/dungeonfurnish.js `land`). Wall pieces like the rest, only larger: up to
# 3.6 m across, 1.7 m out from the wall and 3.4 m high.
def niche(rnd, w, spring, top, mat, cols, dark='#090b0d', y1=.3, z0=0.0):
    """a pointed niche in the wall: its stones and the dark inside it. Returns the inner outline"""
    o, i = arch(w, z0, spring, top), arch(w - .28, z0, spring - .08, top - .3)
    for a, b, c, d in zip(o, o[1:], i, i[1:]): hd_hull([(q[0], y, q[1]) for q in (a, b, c, d) for y in (.02, y1)], C(rnd.choice(cols), .06, rnd), mat)
    tri_prism_y(i, .04, .08, hexcol(dark), M('void', 1, 0)); return i


def gilt_maw(rnd):
    """the Maw itself: a serpent's head of gold as big as a cart, thrust through the wall with its jaws wide and the hoard in its throat"""
    s, g, fang = KB.kp_stone(), KB.kp_goldmat(), M('fang', .35, .1)
    for k in range(21):   # the wall it came through
        a = k / 20 * math.pi; x, z = math.cos(a) * 1.6, .15 + math.sin(a) * 2.6; bx(rnd, s, rnd.choice((SAND, SANDL)), x - .25, 0, z - .2, x + .25, rnd.uniform(.16, .32), z + .2, bevel=.03)
    tri_prism_y([(math.cos(k / 16 * math.pi) * 1.45, .1 + math.sin(k / 16 * math.pi) * 2.45) for k in range(17)], .02, .06, hexcol('#0d0a06'), M('void', 1, 0))
    for sg in (-1, 1):   # the hood, flared against the wall, in rows of scales
        hd_hull([(sg * .45, .1, .85), (sg * .45, .24, .85), (sg * 1.42, .08, 1.45), (sg * 1.42, .16, 1.45), (sg * 1.3, .08, 2.35), (sg * 1.3, .16, 2.35), (sg * .45, .12, 2.65), (sg * .45, .28, 2.65)], C('#9a7828', .04, rnd), g)
        for i in range(6):
            for j in range(4): blob(sg * (.62 + j * .2), .2 - j * .02, 1.05 + i * .25 + (j % 2) * .12, .1, C(rnd.choice(('#c9a23c', '#b8922f', '#d8b44a')), .06, rnd), mat=g, rnd=rnd, sub=1, squash=.9, jitter=.08)
    hd_hull([(-.62, .15, 1.8), (.62, .15, 1.8), (-.55, .15, 2.6), (.55, .15, 2.6), (-.5, .9, 1.92), (.5, .9, 1.92), (-.42, .9, 2.5), (.42, .9, 2.5), (-.27, 1.6, 2.0), (.27, 1.6, 2.0), (-.21, 1.56, 2.3), (.21, 1.56, 2.3)], C('#c9a23c', .03, rnd), g)   # the head
    hd_hull([(-.5, .2, 1.76), (.5, .2, 1.76), (-.45, .9, 1.88), (.45, .9, 1.88), (-.23, 1.54, 1.97), (.23, 1.54, 1.97), (-.5, .2, 1.8), (.5, .2, 1.8)], hexcol('#5a1414'), M('gum', .5, .2))
    for k in range(5): hd_hull([(-.12, .3 + k * .25, 2.52 - k * .04), (.12, .3 + k * .25, 2.52 - k * .04), (0, .42 + k * .25, 2.66 - k * .05), (0, .2 + k * .25, 2.56 - k * .04)], C('#8a6a24', .05, rnd), g)   # a crest down the skull
    for sg in (-1, 1):
        hd_hull([(sg * .2, .62, 2.42), (sg * .56, .62, 2.36), (sg * .5, 1.05, 2.4), (sg * .22, 1.1, 2.4), (sg * .42, .82, 2.66)], C('#b08a30'), g)   # brow
        blob(sg * .45, 1.0, 2.26, .11, hexcol('#ff3418'), mat=mat_color('dp_maw_eye', rough=.2, emit=6.0), rnd=rnd, sub=2, squash=.75, jitter=0)   # ruby eyes with a fire in them
        hd_cone((sg * .45, .42, 2.5), (sg * .78, .2, 2.9), .12, .05, C('#8a6a24'), g, 7); hd_cone((sg * .78, .2, 2.9), (sg * .72, .16, 3.3), .05, .008, C('#7a5c1e'), g, 7)
        hd_cone((sg * .19, 1.48, 1.98), (sg * .2, 1.56, 1.22), .08, .006, C('#efe6c8'), fang, 7)   # the great fangs
        for k in range(4): y = .5 + k * .25; x = sg * (.44 - k * .045); hd_cone((x, y, 1.84 + k * .03), (x, y + .02, 1.58 + k * .04), .04, .004, C('#e2d9bc'), fang, 5)
        for k in range(5): y = .45 + k * .23; x = sg * (.43 - k * .05); z = .88 - k * .12; hd_cone((x, y, z), (x, y + .02, z + .22), .035, .004, C('#e2d9bc'), fang, 5)
    hd_hull([(-.55, .15, .6), (.55, .15, .6), (-.55, .15, 1.0), (.55, .15, 1.0), (-.42, .9, .34), (.42, .9, .34), (-.42, .9, .62), (.42, .9, .62), (-.2, 1.5, .1), (.2, 1.5, .1), (-.18, 1.47, .32), (.18, 1.47, .32)], C('#b8922f', .03, rnd), g)   # the jaw, dropped
    blob(0, .3, 1.4, .27, hexcol('#ff9a20'), mat=mat_color('dp_maw_glow', rough=.5, emit=1.5), rnd=rnd, sub=2, squash=.9, jitter=.05)   # the glow in its throat
    for k in range(9): t = k / 8; blob(rnd.uniform(-.1, .1) * (1 + t), .35 + t * .95, 1.0 - t * .5, .26 - t * .08, KB.kp_c('coind', .06, rnd), mat=g, rnd=rnd, sub=2, squash=.55, jitter=.1)   # the hoard, pouring over its tongue
    for _ in range(46): t = rnd.random(); KB.kp_coin(rnd.uniform(-.3, .3), .4 + t * 1.0, 1.14 - t * .5 + rnd.uniform(0, .06), .05, rnd)
    for x, y, r, q in ((-.75, 1.15, .4, .5), (.7, 1.2, .36, .45), (0, 1.62, .3, .3)): blob(x, y, 0, r, KB.kp_c('coind', .05, rnd), mat=g, rnd=rnd, sub=2, squash=q, jitter=.06); coins(rnd, 22, x, y, r * 1.1, r * .8, .02)
    gem(rnd, -.7, 1.2, .22, .06); gem(rnd, .66, 1.3, .18, .05); gem(rnd, .1, 1.1, .62, .05)


def sorrow_weeper(rnd):
    """the Weeper: a hooded figure of pale stone twice a man's height in its niche, its face in its hands, its wings folded, and a cold light running from under the hood into the basin at its feet"""
    st, mb, gh = KB.sr_stone(), KB.sr_marble(), KB.sr_ghost(); W = lambda j=.04: C(rnd.choice(('#aeb4be', '#a4aab4', '#b6bcc6')), j, rnd)
    niche(rnd, 1.55, 2.2, 3.4, st, KB.SPAL['stone'], '#080b12')
    bx(rnd, st, '#7c7f83', -1.35, .05, 0, 1.35, 1.0, .26, bevel=.03); bx(rnd, st, '#8a8c8e', -1.05, .1, .26, 1.05, .82, .48, bevel=.03)
    for sg in (-1, 1):   # the wings, folded down its back
        hd_hull([(sg * .3, .16, 2.75), (sg * .3, .3, 2.75), (sg * 1.02, .1, 3.0), (sg * 1.02, .2, 3.0), (sg * 1.12, .1, 1.3), (sg * 1.12, .2, 1.3), (sg * .55, .12, .55), (sg * .55, .3, .55)], C('#9096a0', .03, rnd), mb)
        for k in range(6): hd_cone((sg * (.42 + k * .12), .26, 2.72 + k * .03), (sg * (.6 + k * .1), .25, .75 + k * .12), .045, .012, C('#7e848e', .04, rnd), mb, 4)
    hd_cone((0, .44, .48), (0, .42, 2.3), .6, .3, W(), mb, 12)   # the robe
    for k in range(9): a = (k / 8 - .5) * 2.7; hd_cone((math.sin(a) * .58, .46 + math.cos(a) * .24, .48), (math.sin(a) * .26, .44 + math.cos(a) * .12, 2.2), .1, .05, W(.06), mb, 5)   # its folds
    blob(0, .46, 2.3, .44, W(), mat=mb, rnd=rnd, sub=2, squash=.65, jitter=.03)   # shoulders
    blob(0, .6, 2.66, .31, W(), mat=mb, rnd=rnd, sub=2, squash=1.08, jitter=.03); hd_cone((0, .5, 2.86), (0, .34, 3.08), .2, .03, W(), mb, 7)   # the hood and its peak
    blob(0, .8, 2.58, .2, hexcol('#06080e'), mat=M('void', 1, 0), rnd=rnd, sub=2, squash=1.1, jitter=0)   # nothing under it
    for sg in (-1, 1):
        hd_cone((sg * .42, .5, 2.22), (sg * .32, .92, 1.98), .14, .1, W(), mb, 7); hd_cone((sg * .32, .92, 1.98), (sg * .1, .96, 2.5), .1, .07, W(), mb, 7); blob(sg * .09, .98, 2.56, .1, W(), mat=mb, rnd=rnd, sub=1, squash=1.2, jitter=.05)   # hands over the face
        q = [(sg * .07, 1.02, 2.44), (sg * .1, 1.03, 1.9), (sg * .17, 1.0, 1.2), (sg * .2, 1.06, .56)]
        for a, b in zip(q, q[1:]): hd_cone(a, b, .024, .02, hexcol('#9cc8ff'), gh, 5)   # what runs from under the hood
    cyl(0, 1.2, .26, .5, .4, C('#8a8c8e'), mat=st, seg=12, r1=.5); cyl(0, 1.2, .5, .52, .44, hexcol('#9cc8ff'), mat=M('tears', .2, 0, 2.2), seg=12)   # the basin it fills
    for x, y, z, h in ((-1.15, .8, .26, .3), (-.95, .9, .26, .2), (1.15, .8, .26, .34), (.92, .92, .26, .22), (-.75, .7, .48, .26), (.78, .7, .48, .2), (-1.2, .55, .26, .16), (1.22, .5, .26, .24)): KB.sr_candle(x, y, z, h, rnd)


def wyrm_furnace(rnd):
    """the Tithe's furnace: a horned idol of black iron against the wall, a fire in its belly behind bars and in its eyes, a bowl of fire in each hand, chained to the rock"""
    ir, stn, gl = KB.wh_iron(), KB.wh_stone(), KB.wh_glow(); I = lambda j=.05: C(rnd.choice(('#2a2628', '#322c2e', '#242022')), j, rnd)
    bx(rnd, stn, '#55504e', -1.55, .05, 0, 1.55, 1.3, .28, bevel=.04); bx(rnd, stn, '#5e5654', -1.2, .1, .28, 1.2, 1.12, .5, bevel=.04)
    cyl(0, .62, .5, 1.8, .8, I(), mat=ir, seg=12, r1=.62); cyl(0, .62, 1.8, 2.15, .62, I(), mat=ir, seg=12, r1=.5)   # the belly and the chest
    mouth = arch(.44, .62, 1.2, 1.62); tri_prism_y(mouth, 1.34, 1.37, hexcol('#ff6a18'), gl)   # the fire door
    for a, b in zip(mouth, mouth[1:]): hd_beam((a[0], 1.4, a[1]), (b[0], 1.4, b[1]), .09, .09, I(), ir)
    for x in (-.26, -.09, .09, .26): hd_beam((x, 1.42, .62), (x, 1.42, 1.6 - abs(x) * .6), .04, .04, hexcol('#161314'), ir)
    for k in range(7): blob(rnd.uniform(-.36, .36), 1.3, .66 + rnd.uniform(0, .16), .1, hexcol(rnd.choice(('#ffb040', '#ff7a20', '#ffd060'))), mat=gl, rnd=rnd, sub=1, jitter=.2)   # coals
    for k in range(4):   # ribs of iron round the chest
        z = 1.72 + k * .12
        for sg in (-1, 1): q = [(sg * .12, 1.22 - k * .04, z), (sg * .45, 1.1 - k * .04, z + .03), (sg * .64, .8, z + .05)]; [hd_cone(a, b, .04, .035, hexcol('#3a3436'), ir, 5) for a, b in zip(q, q[1:])]
    blob(0, .7, 2.5, .42, I(), mat=ir, rnd=rnd, sub=2, squash=.95, jitter=.05)   # the head
    hd_hull([(-.26, .9, 2.3), (.26, .9, 2.3), (-.3, .9, 2.62), (.3, .9, 2.62), (-.14, 1.3, 2.26), (.14, 1.3, 2.26), (-.12, 1.28, 2.44), (.12, 1.28, 2.44)], I(), ir)   # its muzzle
    for x in (-.1, 0, .1): hd_cone((x, 1.24, 2.27), (x, 1.26, 2.12), .03, .004, hexcol('#8a8078'), ir, 5)
    for sg in (-1, 1):
        blob(sg * .2, 1.02, 2.56, .075, hexcol('#ff5a14'), mat=mat_color('dp_idol_eye', rough=.3, emit=7.0), rnd=rnd, sub=1, squash=.7, jitter=0)
        q = [(sg * .3, .62, 2.72), (sg * .78, .5, 2.86), (sg * 1.12, .42, 3.14), (sg * 1.08, .4, 3.42)]; [hd_cone(a, b, .13 - i * .035, .1 - i * .035, I(), ir, 7) for i, (a, b) in enumerate(zip(q, q[1:]))]   # horns
        q = [(sg * .62, .62, 2.0), (sg * 1.12, .7, 1.72), (sg * 1.32, 1.02, 1.42)]; [hd_cone(a, b, .15 - i * .02, .12 - i * .02, I(), ir, 7) for i, (a, b) in enumerate(zip(q, q[1:]))]   # arms
        cyl(sg * 1.34, 1.08, 1.4, 1.56, .2, I(), mat=ir, seg=10, r1=.3); [blob(sg * 1.34 + rnd.uniform(-.1, .1), 1.08 + rnd.uniform(-.1, .1), 1.6 + k * .09, .12 - k * .028, hexcol(('#ff7a20', '#ffa030', '#ffd060')[k]), mat=gl, rnd=rnd, sub=1, squash=1.3, jitter=.15) for k in range(3)]   # a bowl of fire in each hand
        KB.wh_chain((sg * 1.1, .42, 3.12), (sg * 1.6, .06, 2.5), rnd); KB.wh_chain((sg * 1.3, .95, 1.5), (sg * 1.68, .06, 2.1), rnd); KB.wh_chain((sg * .7, .5, 1.3), (sg * 1.5, .06, .9), rnd)
    for x, y, h in ((-1.4, 1.15, .22), (-1.2, 1.2, .3), (1.42, 1.12, .26), (1.22, 1.2, .18), (-.7, 1.0, .2), (.72, 1.0, .26)): KB.wh_candle(x, y, .28 if abs(x) > 1.21 else .5, h, rnd)


def keep_glass(rnd):
    """the Great Glass of the Liar: a cracked mirror three metres high in a gilt frame between red curtains, a crowned mask over it, and pale hands pressed against the glass from the other side"""
    gl, st, cl = KB.kp_gilt(), KB.kp_stone(), KB.kp_cloth(); glass = mat_color('dp_keep_glass', rough=.08, emit=.55); void = M('void', 1, 0)
    bx(rnd, st, '#4d4945', -1.6, .04, 0, 1.6, .7, .22, bevel=.03); bx(rnd, st, '#5b5752', -1.3, .06, .22, 1.3, .52, .38, bevel=.03)
    o, i = arch(1.3, .38, 2.3, 3.3), arch(1.08, .56, 2.24, 3.02)
    for a, b, c, d in zip(o, o[1:], i, i[1:]): hd_hull([(q[0], y, q[1]) for q in (a, b, c, d) for y in (.04, .3)], C(rnd.choice(('#c9a23c', '#b8922f', '#a8842e')), .05, rnd), gl)
    tri_prism_y(i, .1, .13, hexcol('#2c2650'), glass)
    for a in o[1:-1:2]: blob(a[0] * 1.02, .3, a[1], .07, C('#f0cf6a', .05, rnd), mat=gl, rnd=rnd, sub=1, jitter=.05)   # bosses on the frame
    cx, cz = .22, 1.75   # the crack: where something struck it from inside
    for k in range(11):
        a = k / 11 * TAU + rnd.uniform(-.2, .2); p = (cx, cz)
        for j in range(4): L = rnd.uniform(.22, .42); a += rnd.uniform(-.3, .3); q = (max(-1.0, min(1.0, p[0] + math.cos(a) * L)), max(.62, min(2.85 - abs(p[0]) * .5, p[1] + math.sin(a) * L))); hd_beam((p[0], .135, p[1]), (q[0], .135, q[1]), .02 - j * .004, .012, hexcol('#0e0b18'), void); p = q
    blob(cx, .13, cz, .09, hexcol('#0e0b18'), mat=void, rnd=rnd, sub=1, squash=1, jitter=.3)
    for hx, hz, t in ((-.62, 1.3, .3), (-.3, 1.05, -.2), (.7, 1.2, -.35), (-.75, 2.0, .5), (.62, 2.15, -.4)):   # the hands
        pale = mat_color('dp_keep_hand', rough=.5, emit=.9); c = hexcol('#b9aee0')
        blob(hx, .135, hz, .085, c, mat=pale, rnd=rnd, sub=1, squash=1.15, jitter=.05)
        for f in range(5): fa = t + (f - 2) * .32 + math.pi / 2; r0, r1 = .08, .2 if f not in (0, 4) else .16; hd_cone((hx + math.cos(fa) * r0, .14, hz + math.sin(fa) * r0), (hx + math.cos(fa) * r1, .14, hz + math.sin(fa) * r1), .02, .014, c, pale, 4)
    hd_hull([(x, y, z) for x, z in ((-.3, 3.2), (.3, 3.2), (-.34, 3.5), (.34, 3.5), (0, 3.08), (-.2, 3.66), (.2, 3.66)) for y in (.24, .36)], C('#e8e2d6'), M('mask', .4, .1))   # the crowned mask, smiling
    for sg in (-1, 1): hd_beam((sg * .07, .37, 3.44), (sg * .21, .37, 3.5), .05, .035, hexcol('#0e0b18'), void); hd_beam((sg * .14, .37, 3.42), (sg * .15, .37, 3.26), .018, .012, hexcol('#0e0b18'), void)   # slit eyes, and what ran from them
    for k in range(5): x = (k - 2) * .14; hd_cone((x, .3, 3.62), (x, .3, 3.84 - abs(k - 2) * .05), .05, .008, C('#f0cf6a'), gl, 5)
    for sg in (-1, 1):   # the curtains, drawn back
        for k in range(6): x = sg * (1.38 + k * .075); cyl(x, .16 + (k % 2) * .05, .22, 3.05 - k * .05, .075, C(rnd.choice(('#6a1a2a', '#5a1624', '#7a2232')), .05, rnd), mat=cl, seg=7)
        hd_beam((sg * 1.3, .2, 3.1), (sg * 1.9, .2, 3.02), .08, .08, C('#b8922f'), gl); bx(rnd, cl, '#3a0f18', sg * 1.34, .1, 1.5, sg * 1.86, .32, 1.62)
        for x, y, h in ((sg * .9, .44, .3), (sg * 1.1, .4, .2), (sg * 1.45, .55, .26)): candle(rnd, x, y, .38 if abs(x) < 1.3 else .22, h, '#ffb060')


def bell_great(rnd):
    """the Sunken Bell: the great bronze bell itself, green with the sea, hanging cracked in its arch from a rotten yoke, and a sea-light under its lip"""
    st, br, wd = KB.sb_stone(), mat_color('dp_bell_bronze', rough=.42, noise=.55), KB.kp_wood()
    niche(rnd, 1.6, 2.25, 3.4, st, KB.SBPAL['stone'], '#06100f', y1=.34)
    bx(rnd, st, '#454b4e', -1.4, .05, 0, 1.4, 1.5, .16, bevel=.03)
    hd_beam((-1.42, .78, 2.78), (1.42, .78, 2.66), .26, .26, C('#33281c'), wd); hd_beam((-1.3, .4, 2.3), (-1.36, .78, 2.76), .16, .16, C('#2c2218'), wd); hd_beam((1.3, .4, 2.2), (1.34, .78, 2.66), .16, .16, C('#2c2218'), wd)
    prof = [(.3, .9), (.38, .93), (.5, .86), (.72, .76), (1.0, .68), (1.4, .6), (1.8, .53), (2.1, .44), (2.3, .3), (2.4, .12)]   # (height, radius): lip to crown
    for (z0, r0), (z1, r1) in zip(prof, prof[1:]): cyl(0, .82, z0, z1, r0, C('#46705f', .035, rnd), mat=br, seg=18, r1=r1)
    for z, r in ((.52, .87), (1.02, .7), (1.44, .61)): cyl(0, .82, z, z + .05, r + .02, C('#7a6a3c', .05, rnd), mat=br, seg=18)   # its bands
    for sg in (-1, 1): hd_cone((sg * .12, .82, 2.38), (sg * .12, .8, 2.7), .05, .05, C('#3a5c54'), br, 6)
    hd_beam((-.2, .8, 2.7), (.2, .8, 2.7), .1, .1, C('#3a5c54'), br)
    p = (.18, 1.9)   # the crack that ended its voice
    for k in range(9): q = (p[0] + rnd.uniform(-.13, .09), p[1] - rnd.uniform(.14, .2)); r0 = .9 if p[1] < .5 else .5 + (2.0 - p[1]) * .22; r1 = .5 + (2.0 - max(.4, q[1])) * .22; hd_beam((p[0], .82 + r0 + .012, p[1]), (q[0], .82 + r1 + .012, q[1]), .045 - k * .003, .02, hexcol('#06100f'), M('void', 1, 0)); p = q
    hd_cone((0, .82, 1.5), (.1, .9, .34), .03, .04, C('#3a3a34'), KB.kp_metal(), 6); blob(.1, .9, .3, .14, C('#4a5a4c'), mat=br, rnd=rnd, sub=2, jitter=.06)   # the clapper
    hd_flat([(x, .82 + y) for x, y in (P2(k / 18 * TAU, 1.02) for k in range(18))], .165, hexcol('#3cffc0'), M('sealight', .3, 0, 2.4))   # the light under it
    barn(rnd, 1.3, .3, 1.45, .2, 40); weeds(rnd, 1.3, 1.35, 12, .7); weeds(rnd, 1.35, .3, 8, .9)
    for sg in (-1, 1): KB.wh_chain((sg * .9, .8, 2.66), (sg * .62, .82, 1.45), rnd, 16)


# ---- the way down: one piece by each dungeon's stairs down, on every level, that says what waits below ----
def bell_carillon(rnd):
    """the ringers' bells: three drowned bells on a rotten frame by the stairs, their ropes cut, a sea-light under each lip"""
    wd, br, st = KB.kp_wood(), mat_color('dp_bell_bronze', rough=.42, noise=.55), KB.sb_stone()
    bx(rnd, st, '#454b4e', -1.25, .04, 0, 1.25, .95, .14, bevel=.03)
    for sg in (-1, 1): hd_beam((sg * 1.1, .5, .14), (sg * 1.06, .5, 2.5), .2, .2, C('#2e241a', .04, rnd), wd); hd_beam((sg * 1.08, .5, 1.9), (sg * .62, .5, 2.44), .12, .12, C('#33281c', .04, rnd), wd)
    hd_beam((-1.3, .5, 2.52), (1.3, .5, 2.44), .24, .24, C('#33281c'), wd)
    for x, sc, drop in ((-.62, .62, .5), (.08, .82, .72), (.72, .5, .42)):
        top = 2.36 - drop; hd_cone((x, .5, 2.4), (x, .5, top), .03, .03, C('#3a3a34'), KB.kp_metal(), 5)
        prof = [(0, .12), (.1, .3), (.3, .44), (.6, .53), (.9, .6), (1.2, .68), (1.42, .76), (1.6, .9), (1.72, .93), (1.8, .9)]   # (drop from the crown, radius)
        for (d0, r0), (d1, r1) in zip(prof, prof[1:]): cyl(x, .5, top - d1 * sc * .55, top - d0 * sc * .55, r1 * sc * .55, C('#46705f', .04, rnd), mat=br, seg=14, r1=r0 * sc * .55)
        lip = top - 1.8 * sc * .55; cyl(x, .5, lip - .012, lip, .8 * sc * .55, hexcol('#3cffc0'), mat=M('sealight', .3, 0, 2.4), seg=14)
        hd_cone((x, .5, lip + .3 * sc), (x + .05, .52, lip - .22 * sc), .02, .028, C('#3a3a34'), KB.kp_metal(), 5); blob(x + .05, .52, lip - .24 * sc, .07 * sc, C('#4a5a4c'), mat=br, rnd=rnd, sub=1, jitter=.06)
        q = [(x + .16 * sc, .62, lip - .2 * sc), (x + .2 * sc, .66, lip - .7), (x + .12, .7, max(.2, lip - 1.3))]; [hd_cone(a, b, .018, .016, C('#6a5c40', .05, rnd), wd, 4) for a, b in zip(q, q[1:])]   # what is left of its rope
    barn(rnd, 1.1, .2, .9, .16, 26); weeds(rnd, 1.1, .85, 9, .6); weeds(rnd, 1.15, .5, 6, 2.5)


def keep_masks(rnd):
    """the Court: a wall of pale masks by the stairs, laughing and weeping by turns, and a light behind the eyes of every one"""
    wd, gl, void = KB.kp_wood(), KB.kp_gilt(), M('void', 1, 0); eye = mat_color('dp_keep_eye', rough=.4, emit=3.2)
    bx(rnd, KB.kp_stone(), '#4d4945', -1.3, .04, 0, 1.3, .6, .16, bevel=.03); bx(rnd, wd, '#2a1c20', -1.2, .02, .16, 1.2, .16, 2.6, bevel=.02)
    for x0, z0, x1, z1 in ((-1.24, .16, -1.14, 2.66), (1.14, .16, 1.24, 2.66), (-1.24, 2.58, 1.24, 2.68), (-1.24, .16, 1.24, .26)): bx(rnd, gl, '#b8922f', x0, .02, z0, x1, .2, z1, bevel=.015)
    for k, (x, z, sc) in enumerate(((-.78, 2.1, .8), (0, 2.22, 1.0), (.78, 2.1, .8), (-.82, 1.38, .8), (-.02, 1.42, .9), (.8, 1.36, .8), (-.42, .72, .7), (.44, .72, .7))):
        y = .18; hd_hull([(x + dx * sc, y + dy, z + dz * sc) for dx, dz in ((-.24, .22), (.24, .22), (-.27, -.02), (.27, -.02), (-.17, -.3), (.17, -.3), (0, -.38), (-.14, .32), (.14, .32)) for dy in (0, .1)], C(rnd.choice(('#e8e2d6', '#ddd6c8', '#efe9de')), .03, rnd), M('mask', .4, .1))
        for sg in (-1, 1):
            tilt = .05 * sc * (1 if k % 2 else -1); hd_beam((x + sg * .05 * sc, y + .105, z + .08 * sc - tilt), (x + sg * .19 * sc, y + .105, z + .08 * sc + tilt), .055 * sc, .02, hexcol('#c8a0ff'), eye)
            hd_beam((x + sg * .02 * sc, y + .105, z - .16 * sc), (x + sg * .12 * sc, y + .105, z - .16 * sc + (.07 if k % 2 == 0 else -.07) * sc), .028 * sc, .014, hexcol('#0e0b18'), void)   # a smile or its opposite
    hd_hull([(x, y, .17 + (.08 if abs(x) < .1 else 0)) for x, y in ((.55, .75), (.95, .68), (.6, 1.1), (.98, 1.02), (.78, .9))] + [(.55, .75, .16), (.98, 1.02, .16)], C('#ddd6c8'), M('mask', .4, .1))   # one has fallen
    for sg in (-1, 1):
        for x, y, h in ((sg * 1.05, .42, .34), (sg * .85, .5, .22)): candle(rnd, x, y, .16, h, '#ffb060')


def gilt_gilded(rnd):
    """the one who stayed: a robber turned to gold where the hoard closed over him, one arm still reaching for the stairs"""
    g, s = KB.kp_goldmat(), KB.kp_stone(); G = lambda j=.05: C(rnd.choice(('#c9a23c', '#d4ae48', '#b8922f')), j, rnd)
    for k in range(9): a = k / 8 * math.pi; x, z = math.cos(a) * 1.05, .2 + math.sin(a) * 1.9; bx(rnd, s, rnd.choice((SAND, SANDL)), x - .2, 0, z - .16, x + .2, rnd.uniform(.12, .22), z + .16, bevel=.03)
    tri_prism_y([(math.cos(k / 12 * math.pi) * .92, .16 + math.sin(k / 12 * math.pi) * 1.78) for k in range(13)], .02, .05, hexcol('#0d0a06'), M('void', 1, 0))
    for x, y, r, sq in ((0, .55, .95, .5), (-.6, .5, .6, .45), (.65, .45, .55, .5), (.1, 1.0, .6, .3)): blob(x, y, 0, r, G(), mat=g, rnd=rnd, sub=2, squash=sq, jitter=.08)   # the drift that took him
    coins(rnd, 70, 0, .75, 1.15, .7, .02); coins(rnd, 30, 0, .55, .7, .4, .42)
    hd_cone((.05, .62, .34), (.1, .82, 1.3), .3, .2, G(), g, 9)   # his body, leaning out of it
    blob(.12, .9, 1.52, .17, G(), mat=g, rnd=rnd, sub=2, squash=1.1, jitter=.03)   # the head, thrown back
    hd_beam((.02, 1.05, 1.44), (.22, 1.05, 1.44), .12, .05, hexcol('#1a1206'), M('void', 1, 0))   # the mouth, open
    q = [(.3, .84, 1.26), (.62, 1.12, 1.52), (.78, 1.42, 1.9)]; [hd_cone(a, b, .085, .065, G(), g, 6) for a, b in zip(q, q[1:])]   # the arm that reaches
    for f in range(4): fa = (f - 1.5) * .3; hd_cone((.78, 1.42, 1.9), (.78 + math.sin(fa) * .16, 1.5, 1.9 + math.cos(fa) * .16), .022, .014, G(), g, 4)
    q = [(-.2, .84, 1.24), (-.5, 1.0, .9), (-.42, 1.12, .52)]; [hd_cone(a, b, .085, .065, G(), g, 6) for a, b in zip(q, q[1:])]   # the other, sunk to the wrist
    for x, y, z in ((-.7, 1.1, .12), (.5, 1.25, .1), (.9, .8, .2)): gem(rnd, x, y, z, .05)


def sorrow_ossuary(rnd):
    """the Counted: an arch walled up with the skulls of the ones the Sorrow took, and one cold lamp hung before them"""
    st = KB.sr_stone(); i = niche(rnd, 1.25, 1.75, 2.7, st, KB.SPAL['stone'], '#080b12', y1=.34)
    bx(rnd, st, '#7c7f83', -1.2, .05, 0, 1.2, .8, .2, bevel=.03)
    z, row = .22, 0
    while z < 2.4:   # the skulls, course on course to the point of the arch
        hw = max(0, min(.98, (2.56 - z) * .72 if z > 1.7 else .98)); n = int(hw * 2 / .19)
        for k in range(n): KB.sr_skull(-hw + (k + .5 + (row % 2) * .3) * hw * 2 / max(1, n), .2 + rnd.uniform(0, .05), z, rnd, 90 + rnd.uniform(-18, 18), 1.05)
        z += .17; row += 1
    for sg in (-1, 1): KB.sr_bone((sg * .2, .36, .24), (sg * .95, .42, .3), rnd, .03); KB.sr_bone((sg * 1.0, .3, .2), (sg * 1.05, .34, 1.1), rnd, .028)
    hd_beam((0, .1, 2.5), (0, .78, 2.38), .05, .05, C('#3a3c42'), KB.sr_iron()); hd_cone((0, .76, 2.38), (0, .76, 1.86), .012, .012, C('#3a3c42'), KB.sr_iron(), 4)   # the lamp on its arm
    cyl(0, .76, 1.6, 1.86, .11, C('#3a3c42'), mat=KB.sr_iron(), seg=6, r1=.05); blob(0, .76, 1.66, .1, hexcol('#9cc8ff'), mat=KB.sr_ghost(), rnd=rnd, sub=1, squash=1.2, jitter=0)
    for x, y, h in ((-1.05, .62, .3), (-.85, .7, .2), (1.02, .64, .24), (.84, .7, .32), (-.4, .72, .16), (.45, .72, .22)): KB.sr_candle(x, y, .2, h, rnd)


def wyrm_oathstone(rnd):
    """the Oath: a standing stone black as a burnt hearth, chained to the rock, split from point to foot, and the fire of what is kept below showing in the split"""
    stn, ir, gl = KB.wh_stone(), KB.wh_iron(), KB.wh_glow(); B = lambda j=.04: C(rnd.choice(('#1c1819', '#221d1e', '#181415')), j, rnd)
    bx(rnd, stn, '#55504e', -1.15, .05, 0, 1.15, 1.25, .2, bevel=.04); bx(rnd, stn, '#5e5654', -.85, .15, .2, .85, 1.1, .36, bevel=.04)
    w0, w1, zt = .52, .3, 2.7; yc = .62
    hd_hull([(sx * w0, yc + sy * .3, .36) for sx in (-1, 1) for sy in (-1, 1)] + [(sx * w1 + .06, yc + sy * .2, zt) for sx in (-1, 1) for sy in (-1, 1)] + [(.08, yc, zt + .42)], B(), stn)
    p = (.08, zt + .3)   # the split
    for k in range(13):
        q = (max(-.3, min(.3, p[0] + rnd.uniform(-.13, .13))), p[1] - rnd.uniform(.17, .25)); f = lambda z: yc + .2 + (.1 * (zt - min(zt, z)) / (zt - .36)) + .012
        hd_beam((p[0], f(p[1]), p[1]), (q[0], f(q[1]), q[1]), .075 - k * .003, .03, hexcol('#ff5a14'), gl)
        if k % 3 == 1: e = (q[0] + rnd.choice((-1, 1)) * rnd.uniform(.12, .2), q[1] - rnd.uniform(.05, .16)); e = (max(-.4, min(.4, e[0])), e[1]); hd_beam((q[0], f(q[1]), q[1]), (e[0], f(e[1]), e[1]), .03, .02, hexcol('#ff7a20'), gl)
        p = q
        if p[1] < .5: break
    for z in (1.0, 1.9):   # iron bands and the chains that hold it
        t = (zt - z) / (zt - .36); hw, hd = w1 + (w0 - w1) * t + .03, .2 + .1 * t + .03; cx = .06 * (1 - t)
        for a, b in (((-hw, -hd), (hw, -hd)), ((hw, -hd), (hw, hd)), ((hw, hd), (-hw, hd)), ((-hw, hd), (-hw, -hd))): hd_beam((cx + a[0], yc + a[1], z), (cx + b[0], yc + b[1], z), .07, .1, hexcol('#2e2a2c'), ir)
        for sg in (-1, 1): KB.wh_chain((cx + sg * hw, yc, z), (sg * 1.2, .05, z + .55), rnd)
    for k in range(9): a = rnd.uniform(0, TAU); blob(math.cos(a) * rnd.uniform(.5, .8), yc + math.sin(a) * rnd.uniform(.35, .5), .38, rnd.uniform(.04, .07), hexcol(rnd.choice(('#ff7a20', '#ffa030', '#c8361a'))), mat=gl, rnd=rnd, sub=1, jitter=.2)   # embers at its foot
    for x, y, h in ((-1.0, 1.05, .26), (-.8, 1.12, .18), (1.02, 1.0, .2), (.82, 1.12, .3)): KB.wh_candle(x, y, .2, h, rnd)


WALL, FLOOR = {}, {}
def wall(pid, fn, w=170, h=170, ax=85, ay=128): WALL[pid] = (fn, w, h, ax, ay)
def floor(pid, fn, w=130, h=76, turn=0): FLOOR[pid] = (fn, w, h, turn)


# every <dungeon>_<name> above is a wall piece, every <dungeon>_f_<name> a floor piece; the sizes of the big ones
SIZES = {'bell_organ': (190, 200, 95, 146), 'bell_boat': (210, 170, 105, 100), 'keep_hearth': (200, 200, 100, 146), 'keep_clock': (150, 190, 75, 146), 'keep_harpsi': (200, 180, 100, 120), 'hollow_bunk': (190, 180, 95, 120), 'gilt_relief': (180, 170, 90, 128),
         'sorrow_upright': (190, 180, 95, 132), 'wyrm_skull': (210, 200, 105, 124), 'wyrm_spine': (220, 180, 110, 120), 'wyrm_nest': (190, 170, 95, 100), 'wyrm_wing': (200, 180, 100, 134), 'wyrm_reliquary': (170, 190, 85, 146),
         'gilt_maw': (228, 256, 136, 182), 'sorrow_weeper': (228, 256, 136, 182), 'wyrm_furnace': (228, 256, 136, 182), 'keep_glass': (236, 270, 142, 196), 'bell_great': (228, 256, 136, 182),
         'bell_carillon': (200, 216, 116, 160), 'keep_masks': (190, 216, 108, 164), 'gilt_gilded': (200, 200, 116, 142), 'sorrow_ossuary': (196, 216, 112, 162), 'wyrm_oathstone': (200, 236, 116, 178)}
SEALS = ('bell_f_mosaic', 'keep_f_mask', 'hollow_f_crack', 'gilt_f_serpent', 'sorrow_f_eye', 'wyrm_f_circle')   # 6 m across, in the middle of the boss's hall
for name, fn in [(k, v) for k, v in list(globals().items()) if k.split('_')[0] in ('bell', 'keep', 'hollow', 'gilt', 'sorrow', 'wyrm') and callable(v)]:
    if '_f_' not in name: wall('dp_' + name, fn, *SIZES.get(name, ()))
    elif name in SEALS: floor('dp_' + name, fn, 400, 210, 45)
    elif name.endswith(('_runner', '_walk')): d = 'dp_' + name.split('_f_')[0] + '_f_run_'; floor(d + 'x', fn); floor(d + 'y', fn, turn=90)
    elif name == 'keep_f_rug': floor('dp_keep_f_rug', fn, 230, 130)
    else: floor('dp_' + name, fn)


def turned(fn, rz, seed):
    fn(random.Random(seed)); bpy.context.view_layer.update(); R = Matrix.Rotation(math.radians(rz), 4, 'Z')
    for o in bpy.data.objects:
        if o.type in ('MESH', 'ARMATURE', 'EMPTY') and o.parent is None: o.matrix_world = R @ o.matrix_world


def kit():
    K = {}; seed = lambda s: int.from_bytes(__import__('hashlib').md5(s.encode()).digest()[:4], 'little')
    for pid, (fn, w, h, ax, ay) in WALL.items():
        for s, rz in (('_n', 0), ('_w', 90)): K[pid + s] = ((lambda fn=fn, rz=rz, sd=seed(pid): turned(fn, rz, sd)), w, h, ax if s == '_n' else w - ax, ay, 'prop')
    for pid, (fn, w, h, rz) in FLOOR.items(): K[pid] = ((lambda fn=fn, rz=rz, sd=seed(pid): turned(fn, rz, sd)), w, h, w // 2, h // 2, 'wall')
    return K


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if '--only' not in argv or not argv[argv.index('--only') + 1].startswith('hk_'): KB.KITS['dungeonfurn-v1'] = kit; KB.main(['--kit', 'dungeonfurn-v1'] + argv)
