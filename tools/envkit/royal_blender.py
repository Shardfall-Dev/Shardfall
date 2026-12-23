"""Shardfall royal kit (royal-v1): Lord Scottish's castle in Abeerdoom (src/royalcastle.js). Every piece is modelled here from code, our
own shapes and our own arms (the crown's: a gold stag under a gold crown on royal blue, docs/lore/LORE_BIBLE.md §4.2 and shared/banner.js); no outside models, textures or art. Rendered with the game camera by
tools/envkit/kit_blender.py, the same scene, light and scale as the other kits. No Ludo.

    python tools/envkit/royal_blender.py --out work/envkit/royal-v1/raw --samples 40        # a Python with bpy, or blender -b -P ... --
    python3 tools/envkit/kit_pack.py --kit royal-v1 --raw work/envkit/royal-v1/raw

A piece's anchor is its foot (prop) or, for a piece that hangs on a wall, the floor point under its middle. Pieces face south; _w
pieces face east (they stand against a west wall).
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_blender as KB
from mathutils import Matrix, Vector
bpy, bmesh, G = KB.bpy, KB.bmesh, KB.G

C = lambda h: KB.hexcol(h)
STONE = ['#a9a69d', '#9b988f', '#b4b0a5', '#918e86', '#a39f93']
MORTAR, DARK = '#6d6a63', '#1d1a19'
SLATE = ['#3d5068', '#46597a', '#35475e', '#4b6080']
BLUE, BLUE_D, BLUE_L = '#2a4fa8', '#1a3270', '#3b64c0'
GOLD, GOLD_D = '#d8ad45', '#9c7728'
WHITE, MARBLE, MARBLE_D = '#e9e4d8', '#d9d3c6', '#b7b0a2'
WOOD, IRON = '#5a3c24', '#2f3136'


def stone(): return KB.mat_color(noise=0.55)
def cloth(): return KB.mat_color('cloth', rough=0.97, noise=0.3)
def lit(k=2.5): return KB.mat_color('lit', emit=k)


def gold():
    if 'gold' not in KB.MATS:
        m = KB.mat_color('gold', rough=0.34); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = 0.75; KB.MATS['gold'] = m
    return KB.MATS['gold']


def box(x0, y0, z0, x1, y1, z1, col, mat=None, **kw): return KB.box(x0, y0, z0, x1, y1, z1, C(col), mat=mat or stone(), **kw)
def cyl(x, y, z0, z1, r, col, mat=None, **kw): return KB.cyl(x, y, z0, z1, r, C(col), mat=mat or stone(), **kw)
def gbox(x0, y0, z0, x1, y1, z1): return box(x0, y0, z0, x1, y1, z1, GOLD, gold(), bevel=0.008)


def prism(pts, y0, y1, col, mat=None):
    """a flat shape given in (x, z), as thick as y0..y1: banners, shields, gables, window glass"""
    bm = bmesh.new()
    a = [bm.verts.new(G(x, y0, z)) for x, z in pts]; b = [bm.verts.new(G(x, y1, z)) for x, z in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return KB._obj(bm, 'prism', C(col), mat or cloth())


def beam(p, q, r, col, mat=None, seg=8, r1=None):
    """a round rod from p to q (game coordinates)"""
    a, b = G(*p), G(*q); d = b - a; bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r1 is None else r1, depth=max(d.length, 1e-3))
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts)
    return KB._obj(bm, 'beam', C(col), mat or gold())


def ball(x, y, z, r, col=GOLD, mat=None): return KB.blob(x, y, z, r, C(col), mat=mat or gold(), sub=2, jitter=0.0)


# ------------------------------------------------------------------ the royal arms: a crowned white stag's head
def crown(x, y, z, s):
    prism([(x - .5 * s, z), (x + .5 * s, z), (x + .58 * s, z + .5 * s), (x + .28 * s, z + .24 * s), (x, z + .62 * s), (x - .28 * s, z + .24 * s), (x - .58 * s, z + .5 * s)], y, y + .03, GOLD, gold())
    for dx, dz in ((-.58, .56), (0, .7), (.58, .56)): ball(x + dx * s, y + .015, z + dz * s, .07 * s)


def stag(x, y, z, s, col=GOLD):
    """head and antlers, centred on x with the muzzle at z; y is the face of whatever it is on"""
    m = gold()
    prism([(x - .1 * s, z), (x + .1 * s, z), (x + .2 * s, z + .34 * s), (x + .25 * s, z + .5 * s), (x, z + .58 * s), (x - .25 * s, z + .5 * s), (x - .2 * s, z + .34 * s)], y, y + .04, col, m)
    for side in (-1, 1):
        prism([(x + side * .2 * s, z + .44 * s), (x + side * .44 * s, z + .5 * s), (x + side * .22 * s, z + .57 * s)], y, y + .035, col, m)
        main = [(.1, .55), (.3, .72), (.5, .88), (.55, 1.14), (.46, 1.36)]
        for (ax, az), (bx, bz) in zip(main, main[1:]): beam((x + side * ax * s, y + .03, z + az * s), (x + side * bx * s, y + .03, z + bz * s), .045 * s, col, m)
        for (ax, az), (bx, bz) in (((.3, .72), (.2, 1.02)), ((.5, .88), (.8, 1.02)), ((.55, 1.12), (.8, 1.32))):
            beam((x + side * ax * s, y + .03, z + az * s), (x + side * bx * s, y + .03, z + bz * s), .035 * s, col, m, r1=.012 * s)


def arms(x, y, z, s):
    """the shield: z is its point, s its half width"""
    out = [(x - s, z + 2.3 * s), (x + s, z + 2.3 * s), (x + s, z + 1.15 * s), (x + .62 * s, z + .45 * s), (x, z), (x - .62 * s, z + .45 * s), (x - s, z + 1.15 * s)]
    prism([(x + (px - x) * 1.13, z + 1.2 * s + (pz - z - 1.2 * s) * 1.1) for px, pz in out], y, y + .05, GOLD, gold())
    prism(out, y + .04, y + .08, BLUE)
    stag(x, y + .08, z + .5 * s, s * 1.02)
    crown(x, y + .02, z + 2.45 * s, s * .9)


def banner(x, y, z0, z1, w, emblem=True, col=BLUE):
    """a hanging cloth with a gold edge and a swallow tail, on a gilt rod"""
    h = w / 2; tail = min(.28 * w, (z1 - z0) * .18)
    edge = [(x - h, z1), (x + h, z1), (x + h, z0), (x, z0 + tail), (x - h, z0)]
    prism(edge, y, y + .02, GOLD, gold())
    k = .06 if w > 1 else .045
    prism([(x - h + k, z1 - k), (x + h - k, z1 - k), (x + h - k, z0 + k * 2.4), (x, z0 + tail + k), (x - h + k, z0 + k * 2.4)], y + .015, y + .035, col)
    for i in (-1, 1): prism([(x + i * h * .56 - .012 * w, z1 - k), (x + i * h * .56 + .012 * w, z1 - k), (x + i * h * .56 + .012 * w, z0 + tail * .9), (x + i * h * .56 - .012 * w, z0 + tail * .9)], y + .03, y + .042, BLUE_D)
    beam((x - h - .12, y + .02, z1 + .02), (x + h + .12, y + .02, z1 + .02), .035, GOLD)
    for i in (-1, 1): ball(x + i * (h + .14), y + .02, z1 + .02, .065)
    if emblem:
        s = w * .34; zm = z0 + (z1 - z0) * .46
        stag(x, y + .035, zm - s * .2, s); crown(x, y + .035, zm + s * 1.4, s * .62)


# ------------------------------------------------------------------ towers
def ring(cx, cy, z, r, h, n, rnd, phase=0.0, depth=.22, cols=STONE, gap=.012):
    w = 2 * math.pi * r / n
    for i in range(n):
        a = math.radians(phase) + i * 2 * math.pi / n; px, py = cx + math.cos(a) * (r - depth / 2), cy + math.sin(a) * (r - depth / 2)
        box(px - depth / 2, py - w / 2 + gap, z + gap, px + depth / 2 + rnd.random() * .012, py + w / 2 - gap, z + h - gap, rnd.choice(cols), bevel=.018, rz=math.degrees(a))


def drum(cx, cy, z0, z1, r, n, rnd, course=.34):
    cyl(cx, cy, z0, z1, r - .09, MORTAR, seg=28)
    k = max(1, round((z1 - z0) / course)); h = (z1 - z0) / k
    for i in range(k): ring(cx, cy, z0 + i * h, r, h, n, rnd, phase=(i % 2) * 180 / n)


def pennant(x, y, z, s=1.0, col=BLUE):
    beam((x, y, z), (x, y, z + .95 * s), .028 * s, GOLD_D)
    ball(x, y, z + 1.0 * s, .07 * s)
    d = (.7071, -.7071)   # flying to the right of the screen
    bm = bmesh.new(); p = lambda t, dz: G(x + d[0] * t * s, y + d[1] * t * s, z + dz * s)
    v = [bm.verts.new(q) for q in (p(.02, .93), p(.5, .84), p(.92, .9), p(.72, .72), p(.95, .55), p(.5, .62), p(.02, .52))]
    bm.faces.new(v); KB._obj(bm, 'flag', C(col), cloth())
    bm = bmesh.new(); v = [bm.verts.new(q) for q in (p(.04, .8), p(.6, .74), p(.6, .68), p(.04, .65))]
    for u in v: u.co += Vector((.008, -.008, 0))
    bm.faces.new(v); KB._obj(bm, 'stripe', C(GOLD), gold())


def spire(cx, cy, z, r, h, rnd, flag=1.0):
    """a slate cone in courses, with a flared eave, a gilt tip and a pennant"""
    cyl(cx, cy, z - .08, z + .06, r + .1, WOOD, seg=28)
    n = max(5, round(h / .24))
    for i in range(n):
        a, b = i / n, (i + 1) / n; ra = r * (1 - a) + .02 + (.06 if i == 0 else 0); rb = r * (1 - b) + .02
        cyl(cx, cy, z + h * a, z + h * b + .03, ra + .025, SLATE[(i * 3 + 1) % 4], seg=28, r1=rb, mat=KB.mat_color(noise=0.7))
    ball(cx, cy, z + h + .06, .11 * min(1.2, r))
    if flag: pennant(cx, cy, z + h + .08, flag)


def slit(cx, cy, r, z, ang, h=.55, w=.1, glow=False):
    a = math.radians(ang); px, py = cx + math.cos(a) * (r + .005), cy + math.sin(a) * (r + .005)
    box(px - .03, py - w / 2 - .06, z - .07, px + .03, py + w / 2 + .06, z + h + .09, MARBLE_D, rz=ang, bevel=.012)
    px, py = cx + math.cos(a) * (r + .03), cy + math.sin(a) * (r + .03)
    box(px - .025, py - w / 2, z, px + .025, py + w / 2, z + h, '#ffc25a' if glow else DARK, mat=lit(1.6) if glow else stone(), rz=ang)


def round_tower(cx, cy, r, h, roof_h, rnd, n, flag=1.0, hung=True, base=True):
    if base:
        cyl(cx, cy, 0, .5, r + .12, MORTAR, seg=28); ring(cx, cy, 0, r + .16, .26, n, rnd, cols=STONE[3:4] + STONE[1:2]); ring(cx, cy, .26, r + .1, .22, n, rnd, 180 / n)
    drum(cx, cy, .48 if base else 0, h, r, n, rnd)
    ring(cx, cy, h * .56, r + .05, .14, n, rnd, cols=[MARBLE_D])   # a string course
    for i in range(n):   # corbels under the parapet
        a = i * 2 * math.pi / n; px, py = cx + math.cos(a) * (r + .06), cy + math.sin(a) * (r + .06)
        box(px - .09, py - .07, h - .26, px + .09, py + .07, h, STONE[3], rz=math.degrees(a), bevel=.015)
    R = r + .2
    cyl(cx, cy, h, h + .14, R, MARBLE_D, seg=28); drum(cx, cy, h + .14, h + .48, R - .02, n + 4, rnd, .34)
    m = max(7, n // 2 + 2)
    for i in range(m):
        a = i * 2 * math.pi / m + .2; px, py = cx + math.cos(a) * (R - .13), cy + math.sin(a) * (R - .13); w = math.pi * R / m
        box(px - .11, py - w / 2, h + .48, px + .11, py + w / 2, h + .8, rnd.choice(STONE), rz=math.degrees(a), bevel=.02)
    spire(cx, cy, h + .62, r * .98, roof_h, rnd, flag)
    for ang, z, g in ((62, h * .3, False), (20, h * .68, True), (100, h * .68, False)): slit(cx, cy, r, z, ang, glow=g)
    if hung:
        a = math.radians(52); banner_round(cx, cy, r, h * .68 + .35, 52, min(.8, r * .62))


def banner_round(cx, cy, r, top, ang, w):
    """a long banner hung on a tower's face, turned to look along ang"""
    old = set(bpy.data.objects); banner(0, 0, -1.7 * (w / .8), 0, w)
    R = Matrix.Rotation(math.radians(90 - ang), 4, 'Z'); a = math.radians(ang)
    T = Matrix.Translation(G(cx + math.cos(a) * (r + .1), cy + math.sin(a) * (r + .1), top))
    for o in set(bpy.data.objects) - old:
        o.data.transform(T @ R)


def tower(seed, small=False):
    rnd = random.Random(seed)
    if small: round_tower(0, 0, 1.45, 4.5, 2.6, rnd, 22, flag=.85)   # fatter than the two-tile wall, so it grows out of it on both sides
    else: round_tower(0, 0, 1.85, 5.0, 3.0, rnd, 28, flag=1.1)


def turret(seed):
    rnd = random.Random(seed); round_tower(0, 0, .58, 4.0, 1.9, rnd, 11, flag=.7, hung=False)


# ------------------------------------------------------------------ the gate and the hall's porch
def ashlar(x0, y0, x1, y1, z0, z1, rnd, course=.3, long=.55, cols=STONE):
    """a block of masonry, the joints showing on its faces"""
    box(x0 + .03, y0 + .03, z0, x1 - .03, y1 - .03, z1, MORTAR)
    k = max(1, round((z1 - z0) / course)); h = (z1 - z0) / k; alongx = (x1 - x0) >= (y1 - y0)
    for i in range(k):
        u0, u1 = (x0, x1) if alongx else (y0, y1); u = u0 - (i % 2) * long * .5
        while u < u1 - .03:
            a, b = max(u, u0), min(u + long, u1)
            if b - a > .06:
                col = rnd.choice(cols)
                if alongx: box(a + .012, y0, z0 + i * h + .012, b - .012, y1, z0 + (i + 1) * h - .012, col, bevel=.016)
                else: box(x0, a + .012, z0 + i * h + .012, x1, b - .012, z0 + (i + 1) * h - .012, col, bevel=.016)
            u += long


def arch_ring(cx, y0, y1, zs, rx, rz, rnd, n=13, t=.26):
    """voussoirs over an opening in the x-z plane"""
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        p = [(cx + math.cos(a) * rx, zs + math.sin(a) * rz) for a in (a0, a1)]; q = [(cx + math.cos(a) * (rx + t), zs + math.sin(a) * (rz + t)) for a in (a1, a0)]
        prism(p + q, y0, y1, MARBLE_D if i % 2 else MARBLE, stone())


def gate(seed):
    """spans the castle's four-tile gate along y (built along x, then turned): two piers, an arch, a parapet with the arms"""
    rnd = random.Random(seed); old = set(bpy.data.objects)
    for s in (-1, 1):
        ashlar(s * 2.2 - .3, -.45, s * 2.2 + .3, .45, 0, 3.0, rnd)
        box(s * 2.2 - .38, -.53, 0, s * 2.2 + .38, .53, .3, STONE[3], bevel=.03); box(s * 2.2 - .36, -.51, 2.6, s * 2.2 + .36, .51, 2.75, MARBLE_D, bevel=.02)
    arch_ring(0, -.4, .4, 2.6, 1.9, .9, rnd, 17, .3)
    ashlar(-2.5, -.36, 2.5, .36, 3.78, 4.5, rnd)
    for s in (-1, 1):   # the spandrels between the arch and the walk
        prism([(s * .55, 3.66), (s * 1.75, 3.1), (s * 2.2, 2.75), (s * 2.3, 2.75), (s * 2.3, 3.8), (s * .55, 3.8)], -.34, .34, STONE[1], stone())
    box(-2.5, -.46, 4.48, 2.5, .46, 4.62, MARBLE_D, bevel=.02)
    for i in range(7): x = -2.22 + i * .74; ashlar(x - .2, -.4, x + .2, .4, 4.62, 4.98, rnd, .18, .4)
    for x in [i * .34 for i in range(-4, 5)]:   # the portcullis, drawn up into the arch
        h = 2.6 + .9 * math.sqrt(max(0, 1 - (x / 1.9) ** 2))
        beam((x, 0, 2.95), (x, 0, h), .035, IRON, KB.mat_color(rough=.5)); beam((x, 0, 2.95), (x, 0, 2.8), .035, IRON, KB.mat_color(rough=.5), r1=.004)
    beam((-1.8, 0, 3.12), (1.8, 0, 3.12), .035, IRON, KB.mat_color(rough=.5))
    arms(0, .46, 3.42, .5)
    for s in (-1, 1): banner(s * 2.2, .56, 1.0, 2.5, .56)
    R = Matrix.Rotation(math.radians(90), 4, 'Z')
    for o in set(bpy.data.objects) - old: o.data.transform(R)


def porch(seed):
    """the great hall's door: stone jambs, a pointed gable with the arms, two lamps; the opening stays clear"""
    rnd = random.Random(seed)
    for s in (-1, 1):
        ashlar(s * 1.2 - .24, -.1, s * 1.2 + .24, .42, 0, 2.3, rnd, .29, .5)
        box(s * 1.2 - .3, -.14, 0, s * 1.2 + .3, .48, .24, STONE[3], bevel=.03); box(s * 1.2 - .3, -.14, 2.24, s * 1.2 + .3, .48, 2.42, MARBLE, bevel=.02)
        cyl(s * 1.2, .16, 2.42, 3.3, .14, MARBLE_D, seg=8); spire(s * 1.2, .16, 3.3, .2, .55, rnd, 0)
        beam((s * .86, .44, 1.75), (s * .86, .62, 1.75), .025, IRON); box(s * .86 - .09, .54, 1.5, s * .86 + .09, .72, 1.74, '#ffca6a', mat=lit(3.0))
        box(s * .86 - .11, .52, 1.73, s * .86 + .11, .74, 1.8, IRON)
    arch_ring(0, -.05, .36, 2.1, .96, .7, rnd, 13, .28)
    prism([(-1.45, 2.42), (-1.0, 2.42), (0, 3.06), (1.0, 2.42), (1.45, 2.42), (0, 4.45)], -.08, .2, STONE[2], stone())
    for s in (-1, 1):
        beam((s * 1.52, .14, 2.4), (0, .14, 4.55), .08, MARBLE_D, stone())
    ball(0, .14, 4.66, .12); arms(0, .24, 3.06, .34)


def wallbanner(): banner(0, 0, .3, 2.22, .95)


def standard():
    """a free-standing royal standard on a gilt-capped pole"""
    box(-.24, -.24, 0, .24, .24, .16, STONE[3], bevel=.03); box(-.17, -.17, .16, .17, .17, .3, MARBLE_D, bevel=.02)
    beam((0, 0, .3), (0, 0, 3.15), .045, WOOD, KB.mat_color(rough=.6))
    for z in (.34, 3.0): cyl(0, 0, z, z + .09, .08, GOLD, gold())
    ball(0, 0, 3.22, .09); crown(0, -.01, 3.3, .2)
    banner(0, .07, 1.25, 2.9, .82)


def brazier():
    for a in (30, 150, 270):
        r = math.radians(a); beam((math.cos(r) * .3, math.sin(r) * .3, 0), (math.cos(r) * .1, math.sin(r) * .1, .95), .035, IRON, KB.mat_color(rough=.5))
    cyl(0, 0, .9, 1.12, .2, IRON, KB.mat_color(rough=.5), seg=16, r1=.34); cyl(0, 0, 1.1, 1.14, .35, GOLD, gold(), seg=16)
    rnd = random.Random(5)
    for i in range(9): KB.blob(rnd.uniform(-.18, .18), rnd.uniform(-.18, .18), 1.15 + rnd.uniform(0, .1), .08, C('#ff7a1c'), mat=lit(2.2), sub=1)
    for x, y, h, c in ((0, 0, .55, '#ffb22e'), (-.11, .06, .34, '#ff6a14'), (.12, -.05, .4, '#ff8a1e'), (.03, .11, .26, '#ffd766')):
        cyl(x, y, 1.14, 1.14 + h, .1, c, lit(2.6), seg=7, r1=.006)


def urn():
    """a stone planter with a clipped yew"""
    box(-.3, -.3, 0, .3, .3, .14, STONE[3], bevel=.02); cyl(0, 0, .14, .56, .2, MARBLE_D, seg=12, r1=.34); cyl(0, 0, .54, .62, .37, MARBLE, seg=12)
    rnd = random.Random(9)
    for z, r in ((.82, .28), (1.12, .23), (1.38, .17), (1.6, .11)): KB.clump(0, 0, z, r, ['#2f5130', '#3d6a3a', '#4f8145'], rnd, n=22, squash=.85, small=.4)


def stag_statue():
    """a stag at rest on a plinth, facing south"""
    ashlar(-.55, -.45, .55, .45, 0, .72, random.Random(3), .24, .4); box(-.66, -.56, 0, .66, .56, .14, STONE[3], bevel=.02); box(-.62, -.52, .72, .62, .52, .86, MARBLE, bevel=.02)
    arms(0, .46, .24, .15)
    m, bronze = KB.mat_color('bronze', rough=.42), '#b59a62'
    m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .65
    beam((-.05, -.3, 1.32), (.0, .1, 1.4), .2, bronze, m, seg=12)
    ball(-.05, -.3, 1.32, .21, bronze, m); ball(0, .1, 1.4, .2, bronze, m)
    for s in (-1, 1):
        for p, q in (((s * .12, .12, 1.3), (s * .16, .22, 1.1)), ((s * .16, .22, 1.1), (s * .15, .2, .88)), ((s * .12, -.3, 1.26), (s * .17, -.4, 1.05)), ((s * .17, -.4, 1.05), (s * .14, -.28, .88))):
            beam(p, q, .06, bronze, m, r1=.04)
    beam((0, .14, 1.45), (0, .3, 1.9), .12, bronze, m, r1=.08); beam((0, .28, 1.9), (0, .52, 1.82), .09, bronze, m, r1=.045)
    for s in (-1, 1):
        beam((s * .06, .28, 1.97), (s * .18, .24, 2.06), .03, bronze, m, r1=.006)
        pts = [(s * .05, .26, 1.98), (s * .22, .2, 2.2), (s * .34, .2, 2.42), (s * .28, .24, 2.66)]
        for a, b in zip(pts, pts[1:]): beam(a, b, .028, GOLD)
        for a, b in ((pts[1], (s * .2, .28, 2.45)), (pts[2], (s * .55, .2, 2.55))): beam(a, b, .022, GOLD, r1=.006)


# ------------------------------------------------------------------ the throne room
def throne():
    blue = cloth()
    box(-.72, -.45, 0, .72, .5, .14, MARBLE, bevel=.02)
    for s in (-1, 1):
        box(s * .48 - .07, .2, .14, s * .48 + .07, .34, .62, GOLD, gold(), bevel=.02)      # front legs
        box(s * .52 - .08, -.3, .6, s * .52 + .08, .36, .72, GOLD, gold(), bevel=.03)      # arms
        box(s * .52 - .05, -.24, .55, s * .52 + .05, .3, .6, BLUE_D, blue)
        ball(s * .52, .38, .71, .09)
        box(s * .5 - .08, -.36, .14, s * .5 + .08, -.2, 2.25, GOLD, gold(), bevel=.02)     # back posts
        cyl(s * .5, -.28, 2.25, 2.55, .08, GOLD, gold(), r1=.008); ball(s * .5, -.28, 2.6, .055)
    box(-.48, -.26, .42, .48, .32, .6, GOLD, gold(), bevel=.02); box(-.42, -.2, .6, .42, .3, .72, BLUE, blue, bevel=.05)
    prism([(-.43, .6), (.43, .6), (.43, 2.0), (.24, 2.3), (0, 2.52), (-.24, 2.3), (-.43, 2.0)], -.34, -.24, GOLD_D, gold())
    prism([(-.32, .74), (.32, .74), (.32, 1.9), (0, 2.28), (-.32, 1.9)], -.25, -.2, BLUE, blue)
    stag(0, -.2, 1.32, .42); crown(0, -.24, 2.52, .34)


def canopy():
    """a velvet cloth of estate behind the throne under a gilt-edged valance, on two slim posts"""
    prism([(-1.28, .1), (1.28, .1), (1.28, 3.55), (-1.28, 3.55)], -.34, -.28, BLUE_D)
    for i in range(-5, 6): prism([(i * .22 - .045, .12), (i * .22 + .045, .12), (i * .22 + .045, 3.5), (i * .22 - .045, 3.5)], -.29, -.26, BLUE)
    for s in (-1, 1):
        beam((s * 1.34, -.28, 0), (s * 1.34, -.28, 3.65), .06, GOLD); ball(s * 1.34, -.28, 3.74, .11)
        box(s * 1.34 - .14, -.42, 0, s * 1.34 + .14, -.14, .14, MARBLE_D, bevel=.02)
    box(-1.45, -.4, 3.55, 1.45, .5, 3.68, BLUE, cloth()); gbox(-1.47, .48, 3.64, 1.47, .53, 3.72)
    for i in range(11):
        x = -1.45 + i * .29 + .0
        prism([(x, 3.6), (x + .29, 3.6), (x + .29, 3.38), (x + .145, 3.2), (x, 3.38)], .48, .5, BLUE_L if i % 2 else BLUE)
        ball(x + .145, .5, 3.19, .032)
    crown(0, -.02, 3.74, .5)
    for s in (-1, 1): stag(s * .82, -.26, 1.9, .34, GOLD)


def dais():
    """the low stone platform: two shallow steps, a red carpet down the middle; drawn under whoever stands on it"""
    rnd = random.Random(21)
    for x0, y0, x1, y1, z0, z1 in ((-3.4, -1.9, 3.4, 2.0, 0, .07), (-2.95, -1.9, 2.95, 1.55, .07, .14)):
        box(x0, y0, z0, x1, y1, z1 - .02, '#8f7f63', bevel=.015)
        gbox(x0 - .02, y1 - .06, z1 - .02, x1 + .02, y1 + .02, z1 + .006)
        for s in (-1, 1): gbox(s * x1 - .04, y0, z1 - .02, s * x1 + .04, y1, z1 + .006)
        nx, ny = round((x1 - x0) / .85), round((y1 - y0) / .85); w, d = (x1 - x0) / nx, (y1 - y0) / ny
        for i in range(nx):
            for j in range(ny): box(x0 + i * w + .012, y0 + j * d + .012, z1 - .03, x0 + (i + 1) * w - .012, y0 + (j + 1) * d - .012, z1, rnd.choice(['#bda676', '#b39c6c', '#c7b183']), bevel=.008)
    for y0, y1, z in ((1.55, 2.01, .072), (-1.35, 1.56, .142)):
        box(-.95, y0, z, .95, y1, z + .008, BLUE)
        for s in (-1, 1): box(s * .84 - .035, y0, z + .008, s * .84 + .035, y1, z + .012, GOLD, gold())
    box(-1.6, -1.35, .151, 1.6, .3, .158, BLUE)
    for s in (-1, 1): box(s * 1.5 - .035, -1.35, .158, s * 1.5 + .035, .3, .163, GOLD, gold())
    box(-1.55, .22, .158, 1.55, .27, .163, GOLD, gold())


def pillar():
    """a marble column with a gilt foot and capital"""
    box(-.32, -.32, 0, .32, .32, .16, MARBLE_D, bevel=.025); cyl(0, 0, .16, .3, .27, GOLD, gold(), seg=20)
    cyl(0, 0, .3, 2.55, .19, MARBLE, KB.mat_color(noise=.45, rough=.35), seg=24, r1=.17)
    for i in range(12):
        a = i * math.pi / 6; beam((math.cos(a) * .19, math.sin(a) * .19, .36), (math.cos(a) * .172, math.sin(a) * .172, 2.5), .016, MARBLE_D, stone())
    cyl(0, 0, 2.52, 2.62, .2, GOLD, gold(), seg=20); cyl(0, 0, 2.62, 2.82, .19, GOLD, gold(), seg=8, r1=.3); box(-.32, -.32, 2.82, .32, .32, 2.96, MARBLE, bevel=.025)


def glass(seed):
    """a tall pointed window of coloured glass in a stone frame, on the wall at y = 0"""
    rnd = random.Random(seed); w, zb, zs, zt = .5, .55, 1.65, 2.3
    def inside(x, z):
        return z >= zb and abs(x) <= (w if z <= zs else w * math.sqrt(max(0, 1 - ((z - zs) / (zt - zs)) ** 2)))
    outline = [(-w, zb), (w, zb)] + [(w * math.cos(a), zs + (zt - zs) * math.sin(a)) for a in [i * math.pi / 14 for i in range(15)]]
    prism([(x * 1.2, zs + (z - zs) * 1.13 if z > zs else zb - .1 + (z - zb) * 1.07) for x, z in outline], -.02, .04, MARBLE_D, stone())
    prism(outline, .03, .05, DARK, stone())
    cols = ['#2c58c4', '#b3222c', '#d6a42a', '#2f8f57', '#2c58c4', '#7a3aa0']
    cell = .17; z = zb + cell / 2; row = 0
    while z < zt:
        x = -w + cell / 2 + (row % 2) * cell / 2
        while x < w:
            if inside(x - .05, z + .05) and inside(x + .05, z + .05):
                d = cell * .62; prism([(x, z - d), (x + d * .7, z), (x, z + d), (x - d * .7, z)], .045, .06, cols[(row + rnd.randrange(3)) % 6], lit(.85))
            x += cell
        z += cell; row += 1
    ball(0, .07, zs, .15, '#e8c25a', lit(1.2)); crown(0, .07, zs - .07, .14)
    for x in (-w / 3, w / 3): beam((x, .065, zb), (x, .065, zs), .014, IRON)
    box(-w * 1.25, -.02, zb - .2, w * 1.25, .12, zb - .08, MARBLE, bevel=.02)


def turned(fn, rz):
    def make():
        old = set(bpy.data.objects); fn(); R = Matrix.Rotation(math.radians(rz), 4, 'Z')
        for o in set(bpy.data.objects) - old:
            o.data.transform(R)
    return make


# id: (build, W, H, anchor x, anchor y, kind)
PIECES = {
    'rk_tower_a': (lambda: tower(1), 320, 480, 160, 420, 'hang'),
    'rk_tower_b': (lambda: tower(2), 320, 480, 160, 420, 'hang'),
    'rk_gatetower': (lambda: tower(3, True), 260, 400, 130, 355, 'hang'),
    'rk_turret': (lambda: turret(4), 180, 360, 90, 320, 'hang'),
    'rk_gate': (lambda: gate(5), 360, 400, 180, 290, 'hang'),
    'rk_porch': (lambda: porch(6), 240, 320, 120, 240, 'hang'),
    'rk_wallbanner': (wallbanner, 96, 160, 48, 130, 'hang'),
    'rk_standard': (standard, 140, 200, 70, 165, 'prop'),
    'rk_brazier': (brazier, 110, 130, 55, 100, 'prop'),
    'rk_urn': (urn, 110, 130, 55, 100, 'prop'),
    'rk_stag': (stag_statue, 140, 190, 70, 150, 'prop'),
    'rk_throne': (throne, 150, 200, 75, 160, 'prop'),
    'rk_canopy': (canopy, 260, 280, 130, 215, 'hang'),
    'rk_dais': (dais, 440, 300, 220, 150, 'hang'),
    'rk_pillar': (pillar, 100, 190, 50, 155, 'prop'),
    'rk_glass_n': (lambda: glass(7), 110, 160, 55, 130, 'hang'),
    'rk_glass_w': (turned(lambda: glass(8), 90), 110, 160, 55, 130, 'hang'),
    'rk_tapestry_w': (turned(wallbanner, 90), 110, 160, 55, 130, 'hang'),
}


def kit_royal_v1(): return dict(PIECES)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    KB.KITS['royal-v1'] = kit_royal_v1; KB.main(['--kit', 'royal-v1'] + argv)
