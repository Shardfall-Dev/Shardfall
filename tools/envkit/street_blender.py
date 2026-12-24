"""Shardfall street kit (street-v1): market goods and street furniture for the towns (src/streetlife.js). The wooden pieces are from the
Fantasy Props MegaKit and the Medieval Village MegaKit by Quaternius (CC0 1.0, https://quaternius.com): the first are shared with the
home kit (assets/art/envkit/home-v1/models), the second are in assets/art/envkit/street-v1/models. Food, cloth, nets, flowers and posts
are built here from code. Rendered with the game camera by tools/envkit/kit_blender.py, the same scene, light, scale and pixel treatment
as the other kits. No Ludo.

    python tools/envkit/street_blender.py --out work/envkit/street-v1/raw --samples 48       # a Python with bpy, or blender -b -P ... --
    python3 tools/envkit/kit_pack.py --kit street-v1 --raw work/envkit/street-v1/raw

Coordinates here are the game's: metres, the piece's foot at the origin, +x to the east, +y to the south. The camera sees the south and
east sides. An id ending in _x or _y lies along that axis.
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_blender as KB
import home_blender as HB
from kit_blender import box, cyl, blob, hexcol, mat_color
bpy = KB.bpy
HERE = os.path.dirname(os.path.abspath(__file__))
DIRS = [os.path.join(HERE, '..', '..', 'assets', 'art', 'envkit', k, 'models') for k in ('street-v1', 'home-v1')]


class Piece(HB.Piece):
    def m(s, model, x=0, y=0, z=0, rz=0, k=1, rx=0):
        """a MegaKit model at game (x, y, z); its size in metres comes back"""
        HB.SRC = next(d for d in DIRS if os.path.exists(os.path.join(d, model + '.gltf')))
        return s.put(model, x, -y, z, rz, k, rx)


def C(h, j=0.0, r=None): return hexcol(h, j, r)
def WOOD(): return mat_color('sk_wood', rough=0.9, noise=0.35)
def CLOTH(): return mat_color('sk_cloth', rough=0.97, noise=0.12)
def IRON(): return mat_color('sk_iron', rough=0.5)
def beam(x0, y0, z0, x1, y1, z1, col='#6b4a2e', mat=None): return box(x0, y0, z0, x1, y1, z1, C(col), mat=mat or WOOD(), bevel=0.012)
def ball(x, y, z, r, col, squash=1.0, jit=0.08, rnd=None): return blob(x, y, z, r, C(col, 0.08, rnd), rnd=rnd, sub=2, squash=squash, jitter=jit)


def heap(rnd, x, y, z, rx, ry, n, r, cols, squash=0.85):
    """a heap of round things: fruit, loaves, cabbages"""
    for i in range(n):
        a, d = rnd.random() * math.tau, math.sqrt(rnd.random())
        ball(x + math.cos(a) * rx * d, y + math.sin(a) * ry * d, z + r * .7 + (1 - d) * r * 1.6, r * rnd.uniform(.85, 1.15), cols[i % len(cols)], squash, rnd=rnd)


def trestle(x0, y0, x1, y1, h=0.62, col='#7a5332'):
    beam(x0, y0, h - .07, x1, y1, h, col)
    for x in (x0 + .05, x1 - .12):
        for y in (y0 + .05, y1 - .12): beam(x, y, 0, x + .07, y + .07, h - .07, '#54361f')


def rug(x0, y0, x1, y1, col, edge='#c9a44c'):
    box(x0, y0, 0, x1, y1, .022, C(edge), mat=CLOTH()); box(x0 + .09, y0 + .09, .022, x1 - .09, y1 - .09, .032, C(col), mat=CLOTH())


def basket(rnd, x, y, z, r, cols, what=.07):
    cyl(x, y, z, z + r * .9, r * .8, C('#a9783f'), mat=WOOD(), seg=14, r1=r)
    heap(rnd, x, y, z + r * .9 - what, r * .68, r * .68, int(16 * r / .22), what, cols)


def fish(x, y, z, k=1.0, rz=0, hang=False):
    a = math.radians(rz); dx, dy = math.cos(a), math.sin(a)
    if hang:
        for i, (dz, r) in enumerate(((0, .035), (-.07, .06), (-.15, .055), (-.22, .03))): ball(x, y, z + dz * k, r * k, '#9fb4bd' if i % 2 else '#7f97a4', 1.7, .02)
        ball(x, y, z - .28 * k, .04 * k, '#6c8593', .8, .02)
    else:
        for i, (t, r) in enumerate(((-.11, .032), (-.04, .058), (.04, .055), (.11, .03))): ball(x + dx * t * k, y + dy * t * k, z, r * k, '#a9bfc7' if i % 2 else '#8aa3b0', .6, .02)
        ball(x + dx * .16 * k, y + dy * .16 * k, z, .035 * k, '#6c8593', .3, .02)


def post(x, y, h, r=.055, col='#4a3424'):
    cyl(x, y, 0, h, r, C(col), mat=WOOD(), seg=8); ball(x, y, h + r * .6, r * 1.2, '#3b2a1c')


def rope_line(p0, p1, sag, col='#b79b69', r=.012, n=14):
    pts = [(p0[0] + (p1[0] - p0[0]) * t / n, p0[1] + (p1[1] - p0[1]) * t / n, p0[2] + (p1[2] - p0[2]) * t / n - sag * 4 * (t / n) * (1 - t / n)) for t in range(n + 1)]
    for a, b in zip(pts, pts[1:]): KB.hd_beam(a, b, r * 2, r * 2, C(col), mat=CLOTH())
    return pts


# ---------------------------------------------------------------- market goods
def fruit(p, r):
    p.m('Barrel_Apples', -.5, -.25, 0, 0, .8); h = p.m('FarmCrate_Apple', .2, -.2, 0, 4, .62).z; p.m('FarmCrate_Carrot', .28, .42, 0, -10, .58); p.m('FarmCrate_Apple', .2, -.22, h * .62, 9, .5)
    basket(r, -.42, .42, 0, .22, ['#d98a1f', '#e7a52a', '#c9741a'])


def veg(p, r):
    p.m('FarmCrate_Carrot', -.45, -.15, 0, 8, .62); p.m('FarmCrate_Empty', .3, -.2, 0, -4, .62); heap(r, .3, -.2, .17, .28, .2, 12, .1, ['#6f9a3c', '#8bb34c', '#5d8633'])
    p.m('Bag', -.35, .4, 0, 20, .42); basket(r, .3, .4, 0, .24, ['#b8483a', '#a33a32', '#cf6440'])
    heap(r, .72, .22, 0, .14, .14, 6, .08, ['#c9a86a', '#b98f55'])


def bread(p, r):
    trestle(-.75, -.3, .75, .32); box(-.78, -.33, .62, .78, .35, .645, C('#ded3bb'), mat=CLOTH())
    for i in range(6): x = -.55 + i % 3 * .28; y = -.14 + (i // 3) * .26; ball(x, y, .72, .11, '#b97b35' if i % 2 else '#c88f47', .62, .05, r)
    basket(r, .43, 0, .645, .25, ['#c88f47', '#a96a2c', '#d8a860'])
    p.m('Bag', -.55, .58, 0, -15, .36); basket(r, .25, .6, 0, .2, ['#d7ab5e', '#b97b35'])


def cheese(p, r):
    trestle(-.7, -.3, .7, .3)
    for x, y, n, rr in ((-.42, -.02, 3, .19), (.05, -.08, 2, .17), (.45, .05, 1, .2)):
        for i in range(n): cyl(x, y, .62 + i * .11, .62 + i * .11 + .095, rr - i * .012, C('#dcae45' if (i + n) % 2 else '#e6c160'), mat=CLOTH(), seg=16)
    p.m('Barrel', -.5, .55, 0, 0, .5); p.m('Pot_1', .45, .55, 0, 0, .55); p.m('Bucket_Wooden_1', .05, .6, 0, 40, .55)


def fishstall(p, r):
    trestle(-.75, -.3, .75, .3, .55); box(-.72, -.27, .55, .72, .27, .6, C('#cfe0e6'), mat=CLOTH())
    for i in range(14): fish(-.55 + (i % 5) * .27 + r.uniform(-.02, .02), -.16 + (i // 5) * .16, .66, 1.25, 80 + r.uniform(-12, 12))
    for x in (-.35, .4):
        p.m('FarmCrate_Empty', x, .55, 0, r.uniform(-9, 9), .52)
        for i in range(5): fish(x - .2 + i * .1, .55, .2, 1.1, 90 + r.uniform(-20, 20))
    p.m('Bucket_Metal', -.85, .4, 0, 0, .7)


def pots(p, r):
    rug(-.85, -.6, .85, .6, '#8a3a2c')
    for m, x, y, k, rz in (('Vase_2', -.55, -.25, .62, 0), ('Vase_4', -.15, -.3, .75, 0), ('Pot_1', .32, -.25, .72, 30), ('Vase_4', .65, -.05, .5, 0), ('Pot_1', -.5, .24, .5, 0), ('Mug', -.1, .28, 1.1, 0), ('Mug', .08, .34, 1.1, 60), ('Vase_2', .4, .26, .38, 0), ('Cauldron', .0, .02, .38, 0)):
        p.m(m, x, y, .032, rz, k)


def cloth(p, r):
    trestle(-.8, -.35, .8, .3)
    for i, col in enumerate(['#8e2f37', '#2f4d80', '#3d6b47', '#c39a3f', '#6c3f73', '#d8d0bb']):
        x = -.64 + i * .25; cyl(x, -.03, .72, 1.3, .095, C(col), mat=CLOTH(), seg=14, axis='y'); cyl(x, -.03, .72, 1.4, .03, C('#c29b64'), mat=WOOD(), seg=8, axis='y')
    for x, col in ((-.45, '#2f4d80'), (.3, '#8e2f37')):
        box(x - .14, .2, .63, x + .14, .34, .66, C(col), mat=CLOTH()); box(x - .14, .325, .24, x + .14, .345, .655, C(col), mat=CLOTH())
    p.m('FarmCrate_Empty', .45, .62, 0, 12, .55)
    for i, col in enumerate(['#b7564a', '#4f7ea8', '#d8b35a']): cyl(.3 + i * .15, .42, .42, .72, .065, C(col), mat=CLOTH(), seg=12, axis='y')


def herbs(p, r):
    trestle(-.7, -.28, .7, .28)
    for m, x, k in (('Potion_1', -.52, 1.5), ('Potion_2', -.34, 1.5), ('Potion_4', -.14, 1.4), ('SmallBottles_1', .14, 1.2), ('Pot_1', .45, .42)): p.m(m, x, 0, .62, 0, k)
    post(-.82, -.3, 1.55); post(.82, -.3, 1.55); beam(-.82, -.32, 1.44, .82, -.28, 1.5)
    for i in range(7):
        x = -.6 + i * .2; col = ['#5f7f3a', '#8a9a4a', '#7b5a80', '#6e8b4a'][i % 4]
        for k in range(8): ball(x + r.uniform(-.04, .04), -.3 + r.uniform(-.03, .03), 1.36 - k * .032, .035 + (7 - abs(k - 4)) * .004, col, 1.3, .2, r)
    basket(r, .35, .55, 0, .2, ['#6f9a3c', '#9ab85a']); p.m('Bag', -.35, .55, 0, 30, .34)


def arms(p, r):
    p.m('WeaponStand', 0, -.3, 0, 0, .75); p.m('Sword_Bronze', -.28, -.3, .12, 0, 1.05); p.m('Axe_Bronze', .02, -.3, .12, 0, 1.05); p.m('Sword_Bronze', .3, -.3, .12, 0, 1.05)
    p.m('Crate_Wooden', .55, .35, 0, 14, .48); p.m('Shield_Wooden', .55, .68, 0, 0, .7); p.m('Barrel', -.6, .35, 0, 0, .55)


def smith(p, r):
    h = p.m('Anvil_Log', -.15, 0, 0, 20, .8).z; p.m('Pickaxe_Bronze', .05, .02, h * .96, 100, .7, 90); p.m('Bucket_Metal', .55, .25, 0, 0, .8); p.m('Chain_Coil', .45, -.3, 0, 0, .8)
    heap(r, -.62, .28, 0, .18, .16, 14, .07, ['#2b2826', '#3a3532', '#211f1e'])


def coal(p, r):
    for x, y in ((-.5, -.3), (.02, -.4), (.52, -.25)): p.m('Bag', x, y, 0, r.uniform(-20, 20), .46)
    heap(r, -.1, .28, 0, .45, .28, 46, .085, ['#2b2826', '#3a3532', '#211f1e', '#45403b']); p.m('Pickaxe_Bronze', .55, .25, .05, 40, .8, 78); p.m('Bucket_Metal', .7, .0, 0, 0, .75)


def ore(p, r):
    p.m('FarmCrate_Empty', -.45, -.1, 0, 6, .66); heap(r, -.45, -.1, .12, .24, .2, 18, .09, ['#8a5a3a', '#b06a3a', '#6e5a50'])
    p.m('FarmCrate_Empty', .4, .15, 0, -8, .66); heap(r, .4, .15, .12, .24, .2, 18, .09, ['#8d949c', '#6f767e', '#a7aeb6'])
    p.m('Pickaxe_Bronze', -.05, .45, .05, -30, .8, 78)


def barrels(p, r):
    a = p.m('Barrel', -.42, -.18, 0, 0, .78).z; p.m('Barrel', .38, -.28, 0, 40, .78); p.m('Barrel', -.02, .42, 0, 15, .72); p.m('Barrel', -.02, -.2, a, 70, .68); p.m('Rope_1', .65, .3, 0, 0, .8)


def crates(p, r):
    h = p.m('Crate_Wooden', -.35, -.15, 0, 6, .62).z; p.m('Crate_Wooden', .42, -.05, 0, -14, .55); p.m('Crate_Wooden', -.3, -.14, h, 26, .45); p.m('Bag', .1, .48, 0, 0, .42); p.m('Rope_2', -.55, .45, 0, 0, .9)


def sacks(p, r):
    for x, y, k in ((-.42, -.18, .55), (.05, -.3, .6), (.46, -.12, .52), (-.18, .24, .48), (.3, .3, .42)): p.m('Bag', x, y, 0, r.uniform(-30, 30), k)
    heap(r, -.55, .4, 0, .12, .1, 7, .07, ['#c9a86a', '#d8c088'])


def handcart(p, r):
    p.m('Stall_Cart_Empty', 0, 0, 0, 0, .66)
    b = KB.hd_beam; a, c = HB.box([o for o in p.all if o.type == 'MESH']); w, d = c.x - a.x, c.y - a.y
    zz = .50
    for i, (dx, dy) in enumerate(((-.3, -.05), (.02, .08), (.3, -.04))):
        heap(r, dx * w / 1.6, dy, zz, .14, .13, 11, .085, [['#b8483a', '#cf6440'], ['#6f9a3c', '#8bb34c'], ['#d98a1f', '#e7a52a']][i])


def wagon(p, r):
    p.m('Prop_Wagon', 0, 0, 0, 90, .8)
    for x, y, k in ((-.45, 0, .5), (.05, .06, .55)): p.m('Barrel', x, y, .55, r.uniform(0, 90), k)
    p.m('Bag', .5, -.05, .55, 20, .45); p.m('Crate_Wooden', .55, .15, .55, 10, .34)


def rugwares(p, r):
    rug(-.8, -.55, .8, .55, '#2f4d80')
    p.m('Chest_Wood', -.42, -.18, .032, 0, .55); HB.lid(p)
    for m, x, y, k in (('Chalice', .1, -.25, 1.3), ('CandleStick_Triple', .42, -.2, .9), ('Coin_Pile', .05, .18, 1.4), ('Pouch_Large', .45, .2, 1.1), ('Vase_4', .62, -.02, .45), ('Scroll_1', -.3, .3, 1.2)): p.m(m, x, y, .032, r.uniform(-30, 30), k)
    for i, col in enumerate(['#8e2f37', '#c39a3f', '#3d6b47']): box(-.72 + i * .04, .16 + i * .02, .032 + i * .045, -.4 - i * .02, .46 - i * .02, .077 + i * .045, C(col), mat=CLOTH(), bevel=.01)


# ---------------------------------------------------------------- street furniture
def lamp(p, r):
    cyl(0, 0, 0, .12, .16, C('#6e6c68'), mat=WOOD(), seg=10); cyl(0, 0, .12, 2.35, .045, C('#33353a'), mat=IRON(), seg=8)
    beam(-.02, -.03, 2.2, .42, .03, 2.26, '#33353a', IRON()); KB.hd_beam((.03, 0, 1.92), (.3, 0, 2.2), .03, .03, C('#33353a'), mat=IRON())
    cyl(.4, 0, 2.08, 2.2, .008, C('#33353a'), mat=IRON(), seg=4)
    cyl(.4, 0, 1.78, 2.0, .09, hexcol('#ffc65c'), mat=mat_color('sk_glow', rough=.4, emit=1.3), seg=6, r1=.12)
    cyl(.4, 0, 2.0, 2.1, .15, C('#33353a'), mat=IRON(), seg=6, r1=.03); cyl(.4, 0, 1.74, 1.78, .1, C('#33353a'), mat=IRON(), seg=6)
    ball(0, 0, 2.4, .07, '#33353a')


def flowers(r, x0, y0, x1, y1, z, cols, n):
    for _ in range(n): ball(r.uniform(x0, x1), r.uniform(y0, y1), z + r.uniform(0, .05), r.uniform(.045, .065), r.choice(['#4f7a34', '#5f8c3c', '#6f9a44']), .8, .2, r)
    for _ in range(n): ball(r.uniform(x0, x1), r.uniform(y0, y1), z + .06 + r.uniform(0, .07), r.uniform(.032, .045), r.choice(cols), .8, .1, r)


def flowerbox(cols, ax):
    def f(p, r):
        w, d = (1.1, .24) if ax == 'x' else (.24, 1.1)
        beam(-w / 2, -d / 2, 0, w / 2, d / 2, .24, '#7a5332'); beam(-w / 2 - .02, -d / 2 - .02, .2, w / 2 + .02, d / 2 + .02, .26, '#8f6540')
        flowers(r, -w / 2 + .07, -d / 2 + .06, w / 2 - .07, d / 2 - .06, .27, cols, 34)
    return f


def garden(p, r):
    for a in ((-.8, -.55, .8, -.47), (-.8, .47, .8, .55), (-.8, -.55, -.72, .55), (.72, -.55, .8, .55)): beam(a[0], a[1], 0, a[2], a[3], .2, '#7a5332')
    box(-.72, -.47, 0, .72, .47, .14, C('#4a3526'), mat=WOOD())
    flowers(r, -.66, -.4, -.14, .4, .17, ['#e0b73c', '#c9514a', '#e8e2d0', '#8a6bb8'], 40)
    for i in range(4):
        for j in range(3): ball(.02 + i * .2, -.28 + j * .28, .2, .085, '#7fa84a' if (i + j) % 2 else '#628c38', .8, .25, r)


def washing(ax):
    def f(p, r):
        a, b = ((-1.05, 0), (1.05, 0)) if ax == 'x' else ((0, -1.05), (0, 1.05))
        post(a[0], a[1], 1.7); post(b[0], b[1], 1.7); pts = rope_line((a[0], a[1], 1.62), (b[0], b[1], 1.62), .09, '#d8cba8', n=12)
        for i, (col, wd, ht) in enumerate((('#e8e2d0', 3, .62), ('#8e2f37', 2, .46), ('#4f6f96', 2, .55), ('#d9c18a', 2, .38))):
            j = (0, 4, 7, 10)[i]
            for k in range(j, min(j + wd, 12)):
                (x0, y0, z0), (x1, y1, z1) = pts[k], pts[k + 1]; z = min(z0, z1)
                box(min(x0, x1) - .012, min(y0, y1) - .012, z - ht, max(x0, x1) + .012, max(y0, y1) + .012, z, C(col, .06, r), mat=CLOTH())
        basket(r, .35 if ax == 'x' else .3, .3 if ax == 'x' else .35, 0, .2, ['#e8e2d0', '#4f6f96'])
    return f


def fishrack(ax):
    def f(p, r):
        a, b = ((-.95, 0), (.95, 0)) if ax == 'x' else ((0, -.95), (0, .95))
        for q in (a, b): post(q[0], q[1], 1.6)
        for z in (1.5, 1.05): rope_line((a[0], a[1], z), (b[0], b[1], z), .03, '#8b7350', .014)
        for z, n in ((1.45, 8), (1.0, 7)):
            for i in range(n): t = (i + .7) / (n + .4); fish(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z, 1.15, hang=True)
        p.m('Bucket_Wooden_1', .4 if ax == 'x' else .4, .35 if ax == 'x' else .4, 0, 0, .7)
    return f


def nets(ax):
    def f(p, r):
        q = lambda u, v, z: (u, v, z) if ax == 'x' else (v, u, z)
        for u in (-1.0, 1.0): x, y, _ = q(u, 0, 0); post(x, y, 1.45)
        rope_line(q(-1, 0, 1.38), q(1, 0, 1.38), .06, '#8b7350', .016)
        sag = lambda u: 1.38 - .06 * (1 - u * u)
        for i in range(21):   # the mesh of the net, two ways, hanging from the top rope
            u = -.92 + i * .092; z = sag(u)
            KB.hd_beam(q(u, 0, z), q(u + .16 * math.sin(i), .16, .28), .012, .012, C('#6f8578'), mat=CLOTH())
        for j in range(7): v = j / 7; rope_line(q(-.95, .16 * v, 1.3 - v * 1.0), q(.95, .16 * v, 1.3 - v * 1.0), .08, '#6f8578', .007)
        for i in range(8): ball(*q(-.85 + i * .24, .02, sag(-.85 + i * .24) - .02), .045, '#b8713c', .9)
        p.m('Rope_3', *q(.55, .5, 0)[:2], 0, 0, .9); basket(r, *q(-.5, .45, 0)[:2], 0, .2, ['#b8713c', '#d0a070'])
    return f


def ropes(p, r):
    for x, y, k in ((-.3, -.1, 1.1), (.28, -.18, .9), (.05, .28, 1.0)): p.m('Rope_1', x, y, 0, r.uniform(0, 180), k)
    p.m('Chain_Coil', .5, .3, 0, 0, .8); cyl(-.55, .25, 0, .46, .1, C('#4a3424'), mat=WOOD(), seg=8); ball(-.55, .25, .5, .11, '#33353a', .6)
    for x, y, col in ((-.05, -.45, '#b04a38'), (-.33, -.5, '#d8d0bb')): ball(x, y, .15, .15, col, 1.05, .02); cyl(x, y, .27, .42, .018, C('#4a3424'), mat=WOOD(), seg=5)


def toolrack(p, r):
    post(-.7, -.1, 1.15); post(.7, -.1, 1.15); beam(-.72, -.14, .95, .72, -.08, 1.03)
    for i, x in enumerate((-.45, -.1, .25, .55)): p.m('Pickaxe_Bronze' if i % 3 else 'Axe_Bronze', x, .06, .02, 0, .95, -12)
    p.m('Rope_2', -.55, .4, 0, 0, .9); p.m('Bucket_Metal', .5, .4, 0, 0, .8)


def hides(p, r):
    for x in (-.8, .8): post(x, 0, 1.55)
    beam(-.82, -.03, 1.44, .82, .03, 1.5); beam(-.82, -.03, .28, .82, .03, .33)
    for x, col in ((-.4, '#9c7550'), (.36, '#6f5137')):
        box(x - .28, -.012, .5, x + .28, .012, 1.3, C(col), mat=CLOTH(), bevel=.01)
        for dx in (-.3, .3):
            for z in (.52, 1.28): box(x + dx - .07, -.012, z - .05, x + dx + .07, .012, z + .05, C(col), mat=CLOTH()); KB.hd_beam((x + dx, 0, z), (x + dx * 1.25, 0, 1.47 if z > 1 else .3), .014, .014, C('#d8cba8'), mat=CLOTH())
    basket(r, .65, .42, 0, .2, ['#c9b79a', '#8a6a48'])


def woodpile(p, r):
    for row, n in enumerate((6, 5, 4, 3)):
        for i in range(n):
            x = -.62 + row * .12 + i * .24; z = .11 + row * .19
            cyl(x, 0, z, z + .6, .11, C('#6b4a2e', .1, r), mat=WOOD(), seg=9, axis='y'); cyl(x, .3, z, z + .02, .085, C('#c29b64', .1, r), mat=WOOD(), seg=9, axis='y')
    cyl(.78, .25, 0, .32, .17, C('#7a5332'), mat=WOOD(), seg=12); p.m('Axe_Bronze', .78, .25, .28, 0, .85, 20)


def target(p, r):
    for x in (-.32, .32): KB.hd_beam((x, .1, 0), (x * .4, -.05, 1.15), .06, .06, C('#54361f'), mat=WOOD())
    KB.hd_beam((0, -.45, 0), (0, -.08, 1.1), .06, .06, C('#54361f'), mat=WOOD())
    for i, (rr, col) in enumerate(((.42, '#c9a95a'), (.31, '#e8e2d0'), (.21, '#a33a32'), (.1, '#e0b73c'))): cyl(0, .02 + i * .014, .95, 1.01, rr, C(col), mat=CLOTH(), seg=22, axis='y')
    for x, z in ((.12, 1.05), (-.18, .82)): KB.hd_beam((x, .1, z), (x + .04, .5, z + .03), .016, .016, C('#d8cba8'), mat=WOOD()); ball(x + .04, .52, z + .03, .04, '#e8e2d0', .7)


def banner(model):
    def f(p, r):
        post(0, 0, 2.25, .045, '#54361f'); beam(-.02, -.03, 2.06, .62, .03, 2.12, '#54361f'); cyl(0, 0, 0, .14, .15, C('#6e6c68'), mat=WOOD(), seg=10)
        h = p.m(model, .34, 40, 0, 0, .9).z   # measured well out of the way, then hung under the arm
        for o in p.new: p.all.remove(o); bpy.data.objects.remove(o)
        p.m(model, .34, .05, 2.06 - h, 0, .9)
    return f


def fence(p, r): p.m('Prop_WoodenFence_Single', 0, 0, 0, 0, .7)


P = {'sk_fruit': fruit, 'sk_veg': veg, 'sk_bread': bread, 'sk_cheese': cheese, 'sk_fishstall': fishstall, 'sk_pots': pots, 'sk_cloth': cloth, 'sk_herbs': herbs,
     'sk_arms': arms, 'sk_smith': smith, 'sk_coal': coal, 'sk_ore': ore, 'sk_barrels': barrels, 'sk_crates': crates, 'sk_sacks': sacks, 'sk_handcart': handcart,
     'sk_wagon': wagon, 'sk_rugwares': rugwares, 'sk_lamp': lamp,
     'sk_box_red_x': flowerbox(['#c9514a', '#e07a5a', '#e8e2d0'], 'x'), 'sk_box_red_y': flowerbox(['#c9514a', '#e07a5a', '#e8e2d0'], 'y'),
     'sk_box_blue_x': flowerbox(['#5b7fc4', '#8a6bb8', '#e8e2d0'], 'x'), 'sk_box_blue_y': flowerbox(['#5b7fc4', '#8a6bb8', '#e8e2d0'], 'y'),
     'sk_box_gold_x': flowerbox(['#e0b73c', '#d98a1f', '#e8e2d0'], 'x'), 'sk_box_gold_y': flowerbox(['#e0b73c', '#d98a1f', '#e8e2d0'], 'y'),
     'sk_garden': garden, 'sk_washing_x': washing('x'), 'sk_washing_y': washing('y'), 'sk_fishrack_x': fishrack('x'), 'sk_fishrack_y': fishrack('y'),
     'sk_nets_x': nets('x'), 'sk_nets_y': nets('y'), 'sk_ropes': ropes, 'sk_toolrack': toolrack, 'sk_hides': hides, 'sk_woodpile': woodpile, 'sk_target': target,
     'sk_banner_red': banner('Banner_1'), 'sk_banner_blue': banner('Banner_2'), 'sk_fence': fence}
BIG = {'sk_wagon', 'sk_lamp', 'sk_banner_red', 'sk_banner_blue', 'sk_nets_x', 'sk_nets_y', 'sk_washing_x', 'sk_washing_y'}


def kit_street_v1():
    def make(pid):
        rnd = random.Random(sum(map(ord, pid))); p = Piece(); P[pid](p, rnd)
    return {pid: ((lambda pid=pid: make(pid)), 260, 220, 130, 165, 'prop') for pid in P}


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    KB.KITS['street-v1'] = kit_street_v1; KB.main(['--kit', 'street-v1'] + argv)
