"""Camp kit (camp-v1): the props of the random camps in the wilds, built from code and rendered by kit_blender.py.

    blender -b -P tools/envkit/kit_blender.py -- --kit camp-v1 --out <abs>/work/envkit/camp-v1/raw
    python tools/envkit/kit_pack.py --kit camp-v1 --raw work/envkit/camp-v1/raw

`_x` pieces run / open toward +x (south-east on screen), `_y` pieces toward +y (south-west). The anchor is the prop's
foot, at the middle of its footprint. No Ludo, no textures.
"""
import math, random

K_ = {}   # kit_blender's globals, filled by kit()


def kit(g):
    K_.update(g)
    global box, cyl, blob, hexcol, mat_color, limb, _obj, G, bmesh
    box, cyl, blob, hexcol, mat_color, limb, _obj, G, bmesh = (g[n] for n in ('box', 'cyl', 'blob', 'hexcol', 'mat_color', 'limb', '_obj', 'G', 'bmesh'))
    K = {}

    def add(pid, fn, W, H, ax, ay):
        K[pid] = (fn, W, H, ax, ay, 'prop')
    for d in 'xy':
        add(f'cp_tent_{d}', lambda d=d: tent(d), 220, 190, 110, 125)
        add(f'cp_leanto_{d}', lambda d=d: leanto(d), 200, 180, 100, 122)
        add(f'cp_bedroll_{d}', lambda d=d: bedroll(d), 120, 90, 60, 48)
        add(f'cp_stakes_{d}', lambda d=d: stakes(d), 150, 130, 75, 86)
    add('cp_fire', lambda: fire(True), 90, 110, 45, 76)
    add('cp_fire_cold', lambda: fire(False), 90, 80, 45, 46)
    add('cp_cookpot', cookpot, 90, 110, 45, 82)
    add('cp_lookout', lookout, 150, 230, 75, 190)
    add('cp_tent_hide', tent_hide, 210, 190, 105, 125)
    add('cp_hut_reed', hut_reed, 200, 180, 100, 120)
    add('cp_totem', totem, 90, 170, 45, 140)
    add('cp_dryrack', dryrack, 150, 140, 75, 96)
    add('cp_logseat', logseat, 100, 70, 50, 38)
    add('cp_tent_fallen', tent_fallen, 200, 120, 100, 62)
    add('cp_crate_broken', crate_broken, 110, 90, 55, 50)
    # the cart robbery: a wreck, a lost wheel, and paint on the ground (kind 'decal': see-through, no outline, no shadow)
    add('cr_wheel_flat', wheel_flat, 90, 70, 45, 36)
    for d in 'xy':
        add(f'cr_cart_wreck_{d}', lambda d=d: cart_wreck(d), 220, 170, 110, 105)
        K[f'cr_ruts_{d}'] = (lambda d=d: ruts(d), 150, 90, 75, 45, 'decal')
        K[f'cr_bootprints_{d}'] = (lambda d=d: bootprints(d), 110, 70, 55, 35, 'decal')
    return K


CANVAS = ['#a8976f', '#97875f', '#b5a47b']
HIDE = ['#8a6038', '#9c7550', '#6f4a2c', '#7d5a3c', '#a88660']
WOOD, WOODD, WOODL = '#6b4a2e', '#4a321f', '#8c653c'
ROPE, IRON, BONE, DARK = '#b09a6e', '#3d3f44', '#d9cfb4', '#17120e'


def col(h, rnd=None, j=0.06):
    return hexcol(h, j, rnd) if rnd else hexcol(h)


def cloth():
    return mat_color(rough=0.95, noise=0.45)


def mesh(verts, faces, c, mat=None, smooth=False):
    bm = bmesh.new()
    vs = [bm.verts.new(G(*v)) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    o = _obj(bm, 'mesh', c, mat or mat_color())
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def sheet(fn, nu, nv, c, mat=None, smooth=False):
    """a surface fn(u, v) -> (x, y, z), u and v in 0..1"""
    vs = [fn(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    fs = []
    for i in range(nu):
        for j in range(nv):
            a = i * (nv + 1) + j
            fs.append((a, a + nv + 1, a + nv + 2, a + 1))
    return mesh(vs, fs, c, mat, smooth)


def axis(d):
    """(along, across, z) -> game (x, y, z) for a piece whose long axis / front is d"""
    return (lambda a, u, z: (a, u, z)) if d == 'x' else (lambda a, u, z: (u, a, z))


def stick(p, q, r, c, r1=None):
    limb(p, q, r, r if r1 is None else r1, c)


def rope(p, q):
    stick(p, q, 0.011, col(ROPE))


def peg(x, y, rnd):
    stick((x, y, 0), (x + rnd.uniform(-.04, .04), y + rnd.uniform(-.04, .04), 0.16), 0.028, col(WOODD, rnd))


def tent(d):
    rnd = random.Random(101 if d == 'x' else 102)
    P = axis(d)
    L, W, H = 2.5, 1.0, 1.4
    for s in (-1, 1):
        def side(u, v, s=s):
            a = -L / 2 + v * L
            sag = math.sin(math.pi * v) * 0.09
            belly = math.sin(math.pi * u) * (0.07 + 0.03 * math.sin(v * 17 + s))
            return P(a, s * (u * W - belly * 0.5), H * (1 - u) - sag * (1 - u) - belly + 0.01)
        sheet(side, 8, 12, col(CANVAS[0 if s > 0 else 1], rnd), cloth())
        # patches
        for _ in range(3):
            u0, v0 = rnd.uniform(0.15, 0.65), rnd.uniform(0.1, 0.75)
            def patch(u, v, u0=u0, v0=v0, side=side, s=s):
                x, y, z = side(u0 + u * 0.18, v0 + v * 0.14)
                return (x + (0 if d == 'x' else s * 0.012), y + (s * 0.012 if d == 'x' else 0), z + 0.014)
            sheet(patch, 3, 3, col(rnd.choice(['#7d6a48', '#8f7a55', '#6d5c40']), rnd), cloth())
        # hem in the dirt
        stick(P(-L / 2, s * W, 0.03), P(L / 2, s * W, 0.03), 0.025, col('#6e5e40'))
    back = -L / 2 + 0.03
    mesh([P(back, -W, 0), P(back, W, 0), P(back, 0, H)], [(0, 1, 2)], col(CANVAS[1], rnd), cloth())
    front = L / 2
    inner = front - 0.42
    mesh([P(inner, -W * 0.75, 0.01), P(inner, W * 0.75, 0.01), P(inner, 0, H * 0.8)], [(0, 1, 2)], col(DARK))
    mesh([P(inner, -W * 0.7, 0.012), P(inner, W * 0.7, 0.012), P(front, W * 0.45, 0.012), P(front, -W * 0.45, 0.012)], [(0, 1, 2, 3)], col('#3a2f22'))
    # flaps tied back
    for s in (-1, 1):
        mesh([P(front, 0, H - 0.06), P(front + 0.02, s * W, 0.02), P(front + 0.22, s * W * 0.82, 0.5)], [(0, 1, 2)], col(CANVAS[2], rnd), cloth())
        rope(P(front + 0.22, s * W * 0.82, 0.5), P(front + 0.05, s * W * 1.02, 0.34))
    for a in (front + 0.03, -L / 2 - 0.02):
        stick(P(a, 0, 0), P(a, 0, H + 0.2), 0.04, col(WOOD, rnd))
    stick(P(-L / 2 - 0.12, 0, H), P(front + 0.14, 0, H), 0.032, col(WOODD))
    for end, a0 in ((1, front), (-1, -L / 2)):
        for s in (-1, 1):
            q = P(a0 + end * 0.45, s * (W + 0.28), 0.1)
            rope(P(a0, 0, H + 0.1), q)
            peg(q[0], q[1], rnd)


def leanto(d):
    rnd = random.Random(111 if d == 'x' else 112)
    P = axis(d)
    W, H = 1.1, 1.38
    front, back = 0.45, -0.85
    low = 0.7     # the back rests on two short posts, so the roof shows to the camera
    for s in (-1, 1):
        stick(P(front, s * W, 0), P(front, s * W, H), 0.065, col(WOOD, rnd))
        stick(P(back, s * W, 0), P(back, s * W, low), 0.055, col(WOODD, rnd))
        for t in (-1, 1):
            stick(P(front, s * W, H - 0.02), P(front + t * 0.1, s * W, H + 0.18), 0.04, col(WOOD, rnd), 0.025)
    stick(P(front, -W - 0.2, H + 0.03), P(front, W + 0.2, H + 0.03), 0.055, col(WOODD, rnd))
    stick(P(back, -W - 0.15, low), P(back, W + 0.15, low), 0.045, col(WOODD, rnd))
    for i in range(9):
        u = -W + i * (2 * W / 8) + rnd.uniform(-.04, .04)
        stick(P(back - rnd.uniform(.02, .16), u, low - 0.03), P(front + rnd.uniform(.05, .2), u, H + rnd.uniform(.05, .14)), 0.033, col(rnd.choice([WOOD, WOODD]), rnd))
    # hides laid over the poles, then branches
    def roof(u, v, lift=0.16):
        return P(back + u * (front - back), -W + v * 2 * W, low + u * (H - low) + lift + 0.03 * math.sin(v * 19 + u * 7))
    for (u0, u1, v0, v1, c) in ((0.02, 0.62, 0.0, 0.55, HIDE[1]), (0.05, 0.72, 0.48, 1.0, HIDE[2]), (0.5, 0.96, 0.08, 0.6, HIDE[0])):
        sheet(lambda u, v, u0=u0, u1=u1, v0=v0, v1=v1: roof(u0 + u * (u1 - u0), v0 + v * (v1 - v0), 0.17 + (0.025 if u0 > 0.4 else 0)), 7, 7, col(c, rnd), cloth())
    for i in range(30):
        u, v = rnd.uniform(0.0, 1.0), rnd.uniform(0, 1)
        if 0.1 < u < 0.75 and rnd.random() < 0.75:
            continue
        p = roof(u, v, 0.2)
        q = roof(max(0, u - rnd.uniform(.15, .28)), v + rnd.uniform(-.1, .1), 0.22)
        stick(p, q, 0.018, col(WOODD, rnd))
        for k in range(4):
            t = rnd.random()
            blob(p[0] + (q[0] - p[0]) * t + rnd.uniform(-.06, .06), p[1] + (q[1] - p[1]) * t + rnd.uniform(-.06, .06), p[2] + (q[2] - p[2]) * t,
                 rnd.uniform(.05, .085), col(rnd.choice(['#55652f', '#6b7336', '#7d6a34', '#46562b']), rnd), rnd=rnd, sub=1, squash=0.45)
    # bedding of dry grass
    for i in range(40):
        p = P(rnd.uniform(back + .25, front - .05), rnd.uniform(-W + .2, W - .2), 0.03)
        a = rnd.uniform(0, math.pi)
        stick(p, (p[0] + math.cos(a) * .22, p[1] + math.sin(a) * .22, 0.04), 0.014, col('#b59a52', rnd))


def stones(rnd, n, r, size, cols):
    for i in range(n):
        a = i / n * math.tau + rnd.uniform(-.1, .1)
        blob(math.cos(a) * r, math.sin(a) * r, size * 0.55, size * rnd.uniform(.85, 1.2), col(rnd.choice(cols), rnd), rnd=rnd, sub=1, squash=0.7, jitter=0.22)


def flame(x, y, z, r, h, c, rnd):
    n = 7
    base = [(x + math.cos(i / n * math.tau) * r, y + math.sin(i / n * math.tau) * r, z) for i in range(n)]
    mid = [(x + math.cos(i / n * math.tau) * r * .7 + rnd.uniform(-.03, .03), y + math.sin(i / n * math.tau) * r * .7 + rnd.uniform(-.03, .03), z + h * .4) for i in range(n)]
    tip = (x + rnd.uniform(-.06, .06), y + rnd.uniform(-.06, .06), z + h)
    vs = base + mid + [tip]
    fs = []
    for i in range(n):
        j = (i + 1) % n
        fs.append((i, j, n + j, n + i))
        fs.append((n + i, n + j, 2 * n))
    mesh(vs, fs, col(c), mat_color(name='flame', emit=1.0))


def fire(lit):
    rnd = random.Random(121 if lit else 122)
    cyl(0, 0, 0, 0.025, 0.43, col('#2b2420' if lit else '#8d8880', rnd), mat=mat_color(noise=0.8), seg=16)
    stones(rnd, 11, 0.47, 0.11, ['#7d7b76', '#6e6c68', '#8a8780', '#5f5d59'])
    if lit:
        for i in range(5):
            a = i / 5 * math.tau + 0.4
            e = (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.07)
            m = (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.13)
            stick(e, m, 0.06, col(WOOD, rnd))
            stick(m, (math.cos(a) * -0.02, math.sin(a) * -0.02, 0.2), 0.055, col('#231a14', rnd))
        for i in range(16):
            blob(rnd.uniform(-.2, .2), rnd.uniform(-.2, .2), 0.06, 0.045, col(rnd.choice(['#ff7a26', '#e8451c', '#ffb23a']), rnd), mat=mat_color(name='ember', emit=0.9), rnd=rnd, sub=1)
        flame(0, 0, 0.1, 0.17, 0.66, '#e8561c', rnd)
        flame(0.1, -0.08, 0.1, 0.09, 0.42, '#ff8a24', rnd)
        flame(-0.11, 0.07, 0.1, 0.085, 0.36, '#ff8a24', rnd)
        flame(0.07, 0.09, 0.14, 0.1, 0.44, '#ffb832', rnd)
        flame(0.03, 0.05, 0.2, 0.06, 0.26, '#ffe37a', rnd)
    else:
        for i in range(4):
            a = i / 4 * math.tau + rnd.uniform(-.4, .4)
            e = (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.07)
            m = (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.07)
            stick(e, m, 0.055, col(WOODD, rnd))
            stick(m, (math.cos(a + .3) * 0.04, math.sin(a + .3) * 0.04, 0.06), 0.05, col('#171310', rnd), 0.02)
        for i in range(30):
            a, r = rnd.uniform(0, math.tau), rnd.uniform(0, .3)
            blob(math.cos(a) * r, math.sin(a) * r, 0.035, rnd.uniform(.025, .055), col(rnd.choice(['#a7a29a', '#5a554f', '#1d1916', '#c3beb5']), rnd), rnd=rnd, sub=1, squash=0.45)


def cookpot():
    rnd = random.Random(131)
    top = (0, 0, 1.22)
    for a in (math.radians(20), math.radians(140), math.radians(260)):
        stick((math.cos(a) * 0.5, math.sin(a) * 0.5, 0), (top[0] - math.cos(a) * .06, top[1] - math.sin(a) * .06, 1.36), 0.035, col(WOOD, rnd))
    blob(0, 0, 1.23, 0.07, col(ROPE), sub=1)
    stick((0, 0, 1.2), (0, 0, 0.86), 0.012, col(IRON))
    iron = mat_color(rough=0.45, noise=0.3)
    blob(0, 0, 0.55, 0.25, col('#34363b'), mat=iron, rnd=rnd, sub=3, squash=0.86, jitter=0.01)
    cyl(0, 0, 0.66, 0.76, 0.205, col('#4a4d53'), mat=iron, seg=18, r1=0.225)
    cyl(0, 0, 0.761, 0.772, 0.19, col('#8a5a2c'), mat=mat_color(rough=0.3, noise=0.6), seg=18)
    pts = [(math.cos(t) * 0.23, 0, 0.75 + math.sin(t) * 0.14) for t in [i / 10 * math.pi for i in range(11)]]
    for p, q in zip(pts, pts[1:]):
        stick(p, q, 0.012, col('#686c73'))
    stick((0.06, 0.04, 0.76), (0.27, 0.16, 1.0), 0.016, col(WOODL))


def bedroll(d):
    rnd = random.Random(141 if d == 'x' else 142)
    P = axis(d)

    def blanket(u, v):
        a = -0.75 + u * 1.45
        w = -0.38 + v * 0.76
        z = 0.035 + 0.07 * math.sin(math.pi * v) ** 0.5 + 0.015 * math.sin(u * 23 + v * 5)
        return P(a, w, z if 0 < v < 1 else 0.015)
    sheet(blanket, 14, 8, col('#7d3f32', rnd), cloth(), True)
    for u0 in (0.18, 0.3):
        sheet(lambda u, v, u0=u0: (lambda p: (p[0], p[1], p[2] + 0.006))(blanket(u0 + u * 0.05, v)), 2, 8, col('#c2a56a'), cloth(), True)
    sheet(lambda u, v: (lambda p: (p[0], p[1], p[2] + 0.02))(blanket(0.72 + u * 0.28, v)), 4, 8, col('#b4a988', rnd), cloth(), True)
    pp, q = P(0.82, -0.36, 0.13), P(0.82, 0.36, 0.13)
    stick(pp, q, 0.13, col(HIDE[0], rnd))
    for w in (-0.2, 0.2):
        stick(P(0.82, w - 0.025, 0.13), P(0.82, w + 0.025, 0.13), 0.14, col(WOODD))
    for w in (-0.37, 0.37):
        blob(*P(0.82, w, 0.13), 0.07, col(HIDE[4]), sub=1, jitter=0.05)


def stakes(d):
    rnd = random.Random(151 if d == 'x' else 152)
    P = axis(d)
    n = 8
    for i in range(n):
        a = -0.92 + i * 1.84 / (n - 1) + rnd.uniform(-.03, .03)
        lean = 0.28 + rnd.uniform(-.06, .08)
        h = rnd.uniform(0.92, 1.18)
        base = P(a, -0.08, 0)
        mid = P(a + rnd.uniform(-.04, .04), -0.08 + lean * 0.75, h * 0.75)
        tip = P(a + rnd.uniform(-.05, .05), -0.08 + lean * 1.05, h)
        stick(base, mid, 0.078, col(rnd.choice([WOOD, WOODD, '#5d4028']), rnd), 0.062)
        stick(mid, tip, 0.062, col('#c49a62', rnd), 0.004)
    stick(P(-1.02, 0.07, 0.42), P(1.02, 0.07, 0.42), 0.045, col(WOODD, rnd))
    for i in range(n):
        a = -0.92 + i * 1.84 / (n - 1)
        blob(*P(a, 0.11, 0.42), 0.05, col(ROPE, rnd), sub=1)
    for i in range(12):
        blob(*P(rnd.uniform(-1, 1), rnd.uniform(-.18, .05), 0.03), rnd.uniform(.06, .11), col('#5a4632', rnd), rnd=rnd, sub=1, squash=0.4)


def lookout():
    rnd = random.Random(161)
    Z = 2.3
    legs = [(-0.5, -0.5), (0.5, -0.5), (-0.5, 0.5), (0.5, 0.5)]
    for x, y in legs:
        stick((x * 1.25, y * 1.25, 0), (x * 0.9, y * 0.9, Z + 0.75), 0.085, col(WOOD, rnd), 0.06)
    for x0, y0, x1, y1 in ((-0.6, 0.6, 0.6, 0.6), (0.6, -0.6, 0.6, 0.6), (-0.6, -0.6, -0.6, 0.6)):
        stick((x0, y0, 0.35), (x1 * .86, y1 * .86, Z - 0.35), 0.035, col(WOODD, rnd))
        stick((x1, y1, 0.35), (x0 * .86, y0 * .86, Z - 0.35), 0.035, col(WOODD, rnd))
    for i in range(7):
        x = -0.62 + i * 0.207
        box(x - 0.095, -0.64 + rnd.uniform(-.05, .03), Z, x + 0.095, 0.64 + rnd.uniform(-.03, .06), Z + 0.07, col(rnd.choice([WOODL, WOOD]), rnd), bevel=0.012)
    for p, q in (((-0.47, -0.47), (0.47, -0.47)), ((-0.47, -0.47), (-0.47, 0.47)), ((0.47, -0.47), (0.47, 0.47)), ((-0.47, 0.47), (-0.1, 0.47))):
        stick((p[0], p[1], Z + 0.6), (q[0], q[1], Z + 0.6), 0.04, col(WOODD, rnd))
    # ladder on the south-west face
    for x in (0.02, 0.4):
        stick((x, 1.02, 0), (x, 0.6, Z + 0.1), 0.035, col(WOOD, rnd))
    for k in range(1, 9):
        t = k / 9
        stick((0.02, 1.02 - 0.42 * t, t * (Z + 0.1)), (0.4, 1.02 - 0.42 * t, t * (Z + 0.1)), 0.026, col(WOODL, rnd))
    stick((-0.47, -0.47, Z + 0.6), (-0.47, -0.47, 3.35), 0.03, col(WOODD))
    mesh([(-0.47, -0.47, 3.33), (-0.47, -0.47, 3.0), (0.02, -0.55, 3.06), (-0.14, -0.53, 3.16), (0.04, -0.55, 3.28)],
         [(0, 1, 2, 3, 4)], col('#7d3f32', rnd), cloth())
    for x, y in legs:
        blob(x * 1.25, y * 1.25, 0.06, 0.13, col('#6e6c68', rnd), rnd=rnd, sub=1, squash=0.6)


def tent_hide():
    rnd = random.Random(171)
    R, H = 1.15, 1.45
    nu, nv = 12, 6

    def dome(a, t, k=1.0):
        r = R * math.cos(t * math.pi / 2) ** 0.75 * k
        return (math.cos(a) * r, math.sin(a) * r, H * math.sin(t * math.pi / 2) * k)
    door = math.radians(72)     # toward the south-west, a little to the front
    for i in range(nu):
        a0, a1 = door + math.tau * i / nu - math.tau / nu / 2, door + math.tau * i / nu + math.tau / nu / 2
        start = 0.55 if i == 0 else 0.0
        for j in range(2):
            t0, t1 = start + (1 - start) * j / 2, start + (1 - start) * (j + 1) / 2
            k = 1.0 + rnd.uniform(-.025, .02)
            sheet(lambda u, v, a0=a0, a1=a1, t0=t0, t1=t1, k=k: dome(a0 + (a1 - a0) * u, t0 + (min(t1, 0.93) - t0) * v, k - 0.04 * math.sin(math.pi * u)),
                  4, 4, col(rnd.choice(HIDE), rnd), cloth())
        # stitches along the seam
        for s in range(1 if i else 4, 9):
            blob(*dome(a0, s / 10, 1.02), 0.022, col(ROPE, rnd), sub=1)
    blob(0, 0, 0.62, 0.62, col(DARK), rnd=rnd, sub=2, squash=0.95, jitter=0)
    for i in range(7):
        a = math.tau * i / 7 + 0.3
        stick(dome(a, 0.78, 1.0), (-math.cos(a) * 0.22, -math.sin(a) * 0.22, H + 0.32), 0.035, col(WOODD, rnd), 0.02)
    # tusks framing the mouth
    for s in (-1, 1):
        a = door + s * 0.36
        pts = [dome(a, 0.0, 1.06), dome(a - s * 0.02, 0.22, 1.18), dome(a - s * 0.1, 0.43, 1.2), dome(a - s * 0.22, 0.6, 1.14)]
        rad = [0.085, 0.07, 0.048, 0.008]
        for k in range(3):
            stick(pts[k], pts[k + 1], rad[k], col(BONE, rnd, 0.03), rad[k + 1])
    stones(rnd, 16, R * 1.04, 0.09, ['#6e6c68', '#5f5d59', '#7a766c'])


def hut_reed():
    rnd = random.Random(181)
    R, H = 1.05, 1.45
    REED = ['#a8924e', '#8f7d42', '#bfa862', '#7d7038', '#988a52']
    door = math.radians(68)

    def cone(a, t, k=1.0):
        r = R * (1 - t ** 1.7) * k + 0.05
        return (math.cos(a) * r, math.sin(a) * r, H * t)

    def off_door(a):
        return abs((a - door + math.pi) % math.tau - math.pi)
    sheet(lambda u, v: cone(door + 0.34 + u * (math.tau - 0.68), v * 0.97, 0.93), 30, 6, col('#6a5c30', rnd), cloth(), True)
    blob(0, 0, 0.3, 0.55, col(DARK), sub=2, squash=1.2, jitter=0)
    for tier, (t0, t1, n, k) in enumerate(((0.0, 0.46, 190, 1.04), (0.32, 0.72, 140, 1.06), (0.6, 0.98, 90, 1.08))):
        for i in range(n):
            a = math.tau * i / n + rnd.uniform(-.02, .02)
            if off_door(a) < 0.36 and tier < 1:
                continue
            stick(cone(a + rnd.uniform(-.04, .04), max(0, t0 + rnd.uniform(-.05, .03)), k), cone(a, t1 + rnd.uniform(-.06, .03), k - 0.05),
                  0.02, col(rnd.choice(REED), rnd), 0.012)
    for t in (0.4, 0.68):
        for i in range(28):
            a, b = math.tau * i / 28, math.tau * (i + 1) / 28
            if t < 0.5 and off_door(a) < 0.3:
                continue
            stick(cone(a, t, 1.09), cone(b, t, 1.09), 0.024, col('#5b412c'))
    for i in range(12):
        a = rnd.uniform(0, math.tau)
        stick(cone(a, 0.9, 1.0), (rnd.uniform(-.14, .14), rnd.uniform(-.14, .14), H + rnd.uniform(.14, .34)), 0.018, col(rnd.choice(REED), rnd), 0.006)
    for s in (-1, 1):
        stick(cone(door + s * 0.34, 0.0, 1.08), cone(door + s * 0.2, 0.46, 1.1), 0.05, col(WOOD, rnd))
    stick(cone(door - 0.24, 0.45, 1.12), cone(door + 0.24, 0.45, 1.12), 0.045, col(WOODD, rnd))


def skull_at(x, y, z, r, rnd):
    bc = col(BONE, rnd, 0.03)
    blob(x, y, z, r, bc, rnd=rnd, sub=2, squash=0.92, jitter=0.03)
    fx, fy = 0.707, 0.707
    blob(x + fx * r * .55, y + fy * r * .55, z - r * .55, r * .62, bc, rnd=rnd, sub=2, jitter=0.02)
    for s in (-1, 1):
        blob(x + fx * r * .86 - fy * r * .4 * s, y + fy * r * .86 + fx * r * .4 * s, z - r * .05, r * .26, col(DARK), sub=1, jitter=0)
    blob(x + fx * r * 1.1, y + fy * r * 1.1, z - r * .42, r * .13, col(DARK), sub=1, jitter=0)


def totem():
    rnd = random.Random(191)
    cyl(0, 0, 0, 1.75, 0.13, col(WOOD, rnd), mat=mat_color(noise=0.7), seg=9, r1=0.11)
    for z, c in ((0.42, '#8a3a2a'), (0.92, '#31302e'), (1.42, '#8a3a2a')):
        cyl(0, 0, z, z + 0.1, 0.142, col(c, rnd), seg=9)
    for z in (0.68, 1.18):     # two carved faces
        for s in (-1, 1):
            blob(0.09 - 0.05 * s, 0.09 + 0.05 * s, z + 0.08, 0.032, col(DARK), sub=1, jitter=0)
        box(0.05, 0.05, z - 0.06, 0.13, 0.13, z - 0.02, col(DARK), rz=45)
        stick((0.14, 0.14, z + 0.02), (0.15, 0.15, z + 0.07), 0.028, col(WOODL))
    for s in (-1, 1):
        a, b, c = (0.08 * s, -0.08 * s, 1.55), (0.34 * s, -0.34 * s, 1.68), (0.4 * s, -0.4 * s, 1.98)
        stick(a, b, 0.055, col(BONE, rnd, 0.03), 0.04)
        stick(b, c, 0.04, col(BONE, rnd, 0.03), 0.006)
        mesh([(0.22 * s, -0.22 * s, 1.62), (0.3 * s, -0.3 * s, 1.63), (0.32 * s, -0.3 * s, 1.1), (0.27 * s, -0.25 * s, 1.22), (0.22 * s, -0.2 * s, 1.04)],
             [(0, 1, 2, 3, 4)], col('#8a3a2a', rnd), cloth())
    skull_at(0, 0, 1.92, 0.17, rnd)
    stones(rnd, 7, 0.25, 0.1, ['#6e6c68', '#5f5d59'])


def hide_at(pts, c, rnd):
    mesh(pts, [tuple(range(len(pts)))], col(c, rnd), cloth())


def dryrack():
    rnd = random.Random(201)
    Z = 1.45
    for x in (-1.0, 1.0):
        for s in (-1, 1):
            stick((x, s * 0.34, 0), (x, -s * 0.05, Z + 0.14), 0.045, col(WOOD, rnd))
        blob(x, 0, Z + 0.02, 0.065, col(ROPE), sub=1)
    stick((-1.14, 0, Z), (1.14, 0, Z), 0.042, col(WOODD, rnd))
    # one stretched hide
    y = 0.04
    hide_at([(-0.86, y, 1.36), (-0.66, y, 1.28), (-0.44, y, 1.3), (-0.22, y, 1.38), (-0.2, y, 1.02), (-0.14, y, 0.86), (-0.28, y, 0.72), (-0.24, y, 0.42),
             (-0.44, y, 0.55), (-0.62, y, 0.5), (-0.84, y, 0.38), (-0.8, y, 0.7), (-0.94, y, 0.86), (-0.86, y, 1.02)], HIDE[4], rnd)
    for x in (-0.82, -0.54, -0.26):
        rope((x, y, 1.32), (x, 0, Z))
    # fish on strings
    for i, x in enumerate((0.1, 0.3, 0.5, 0.7, 0.86)):
        z = 1.08 - 0.1 * (i % 2) - rnd.uniform(0, .05)
        rope((x, 0, Z), (x, 0.02, z + 0.2))
        c = col(rnd.choice(['#9aa3a0', '#8b908a', '#b0a58a']), rnd)
        hide_at([(x, 0.02, z + 0.22), (x - 0.06, 0.03, z + 0.06), (x - 0.045, 0.04, z - 0.14), (x, 0.04, z - 0.2), (x + 0.05, 0.04, z - 0.12), (x + 0.065, 0.03, z + 0.06)], '#8f9792', rnd)
        stick((x, 0.04, z + 0.14), (x, 0.05, z - 0.1), 0.026, c, 0.015)
        hide_at([(x, 0.04, z - 0.18), (x - 0.055, 0.04, z - 0.3), (x + 0.055, 0.04, z - 0.3)], '#6e746f', rnd)


def logseat():
    rnd = random.Random(211)
    L, r = 0.72, 0.2
    stick((-L, 0, r), (L, 0, r), r, col('#5a3f28', rnd))
    for x in (-L, L):
        s = 1 if x > 0 else -1
        for k, (rr, c) in enumerate(((0.175, '#b88c58'), (0.12, '#9c7446'), (0.065, '#b88c58'), (0.025, '#6b4a2e'))):
            stick((x + s * (0.002 + k * 0.004), 0, r), (x + s * (0.012 + k * 0.004), 0, r), rr, col(c, rnd))
    for _ in range(46):
        x, a = rnd.uniform(-L + .06, L - .06), rnd.uniform(-0.3, math.pi + 0.3)
        p = (x, math.cos(a) * r, r + math.sin(a) * r)
        stick(p, (x + rnd.uniform(.08, .2), p[1], p[2]), 0.014, col(rnd.choice([WOODD, WOOD, '#3a2718']), rnd))
    stick((0.2, 0.1, 0.3), (0.34, 0.3, 0.48), 0.05, col(WOODD, rnd), 0.035)
    for i in range(9):
        blob(rnd.uniform(-L, 0), rnd.uniform(-.14, .05), 2 * r - 0.015, rnd.uniform(.04, .07), col('#5a6b32', rnd), rnd=rnd, sub=1, squash=0.35)


def tent_fallen():
    rnd = random.Random(221)
    bumps = [(rnd.uniform(-.8, .8), rnd.uniform(-.6, .6), rnd.uniform(.14, .38), rnd.uniform(.2, .45)) for _ in range(8)]

    def cl(u, v):
        x, y = -1.15 + u * 2.3, -0.85 + v * 1.7
        edge = min(u, 1 - u, v, 1 - v)
        z = 0.02 + sum(h * math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (s * s * 0.5)) for bx, by, h, s in bumps) * min(1, edge * 5)
        z += 0.025 * math.sin(x * 11 + y * 4) * math.sin(y * 9) * min(1, edge * 8)
        x += 0.11 * math.sin(v * 8.3) * (1 if u > 0.5 else -0.6) * (abs(u - 0.5) * 2) ** 3
        y += 0.09 * math.sin(u * 9.7) * (abs(v - 0.5) * 2) ** 3
        return (x, y, max(0.012, z))
    sheet(cl, 34, 26, col(CANVAS[1], rnd), cloth())
    for u0, v0, c in ((0.2, 0.55, '#6d5c40'), (0.62, 0.2, '#8f7a55')):
        sheet(lambda u, v, u0=u0, v0=v0: (lambda p: (p[0], p[1], p[2] + 0.015))(cl(u0 + u * .17, v0 + v * .2)), 5, 5, col(c, rnd), cloth())
    stick((-0.2, 0.1, 0.3), (1.25, 0.75, 0.06), 0.045, col(WOOD, rnd))
    stick((-0.95, -0.75, 0.05), (-0.3, -0.35, 0.42), 0.042, col(WOOD, rnd))
    stick((-0.3, -0.35, 0.42), (-0.18, -0.31, 0.47), 0.04, col('#c49a62'), 0.004)
    for x, y in ((1.3, -0.5), (1.05, -0.9), (-1.35, 0.55), (-0.5, 1.05), (0.55, 1.0)):
        a = rnd.uniform(0, math.tau)
        stick((x, y, 0.03), (x + math.cos(a) * .2, y + math.sin(a) * .2, 0.035), 0.028, col(WOODD, rnd), 0.008)
    rope((1.15, 0.7, 0.05), (1.3, -0.5, 0.03))
    rope((-1.0, 0.6, 0.03), (-1.35, 0.55, 0.03))


def plank(p, q, w, c):
    """a flat board from p to q lying roughly level"""
    dx, dy = q[0] - p[0], q[1] - p[1]
    n = math.hypot(dx, dy) or 1
    ox, oy = -dy / n * w / 2, dx / n * w / 2
    vs = [(p[0] + ox, p[1] + oy, p[2]), (p[0] - ox, p[1] - oy, p[2]), (q[0] - ox, q[1] - oy, q[2]), (q[0] + ox, q[1] + oy, q[2])]
    vs += [(x, y, z + 0.045) for x, y, z in vs]
    mesh(vs, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], c)


def crate_broken():
    rnd = random.Random(231)
    s = 0.34
    box(-s, -s, 0, s, s, 0.06, col(WOODD, rnd), bevel=0.008)
    for i in range(4):     # two sides still standing, jagged
        x = -s + 0.085 + i * 0.17
        for d, h in (('back', [0.62, 0.5, 0.34, 0.22]), ('left', [0.62, 0.55, 0.28, 0.4])):
            top = h[i] + rnd.uniform(-.04, .04)
            vs = [(x - .078, 0.04), (x + .078, 0.04), (x + .078, top - .09), (x + .01, top), (x - .078, top - .03)]
            if d == 'back':
                mesh([(a, -s, z) for a, z in vs], [(0, 1, 2, 3, 4)], col(rnd.choice([WOOD, WOODL]), rnd))
            else:
                mesh([(-s, a, z) for a, z in vs], [(0, 1, 2, 3, 4)], col(rnd.choice([WOOD, WOODL]), rnd))
    stick((-s, -s, 0), (-s, -s, 0.68), 0.035, col(WOODD, rnd))
    stick((-s, s, 0), (-s, s, 0.36), 0.035, col(WOODD, rnd))
    stick((s, -s, 0), (s, -s, 0.22), 0.035, col(WOODD, rnd))
    plank((0.02, 0.3, 0.07), (0.66, 0.52, 0.02), 0.13, col(WOODL, rnd))
    plank((0.22, -0.05, 0.08), (0.62, -0.42, 0.02), 0.13, col(WOOD, rnd))
    plank((-0.3, 0.55, 0.02), (0.28, 0.62, 0.02), 0.12, col(WOOD, rnd))
    plank((-0.05, -0.1, 0.1), (0.42, 0.24, 0.05), 0.12, col(WOODL, rnd))
    for _ in range(16):
        x, y, a = rnd.uniform(-.5, .7), rnd.uniform(-.45, .65), rnd.uniform(0, math.tau)
        stick((x, y, 0.02), (x + math.cos(a) * .1, y + math.sin(a) * .1, 0.025), 0.012, col('#c49a62', rnd))
    for _ in range(22):
        blob(rnd.uniform(-.1, .45), rnd.uniform(0, .45), 0.025, 0.025, col('#b59a52', rnd), rnd=rnd, sub=1, squash=0.6)


def wheel(c, e1, e2, r, rnd, spokes=10, missing=()):
    """a cart wheel about centre c in the plane of the unit vectors e1, e2"""
    def pt(a, k=1.0):
        return tuple(c[i] + (math.cos(a) * e1[i] + math.sin(a) * e2[i]) * r * k for i in range(3))
    n = 16
    for i in range(n):
        if i in missing:
            continue
        a, b = math.tau * i / n, math.tau * (i + 1) / n
        stick(pt(a), pt(b), 0.05, col(WOOD, rnd))
        stick(pt(a, 1.11), pt(b, 1.11), 0.022, col(IRON))
    for i in range(spokes):
        a = math.tau * i / spokes + 0.2
        stick(c, pt(a, 0.96 if int(a / math.tau * n) % n not in missing else 0.6), 0.026, col(WOODL, rnd))
    blob(*c, 0.09, col(WOODD, rnd), sub=2, jitter=0.02)


def wheel_flat():
    rnd = random.Random(241)
    wheel((0, 0, 0.07), (1, 0, 0), (0, 1, 0), 0.43, rnd, missing=(2, 3))
    plank((0.34, 0.38, 0.02), (0.62, 0.22, 0.02), 0.06, col(WOOD, rnd))
    for _ in range(9):
        x, y, a = rnd.uniform(.1, .6), rnd.uniform(.2, .55), rnd.uniform(0, math.tau)
        stick((x, y, 0.02), (x + math.cos(a) * .09, y + math.sin(a) * .09, 0.025), 0.012, col('#c49a62', rnd))


def cart_wreck(d):
    rnd = random.Random(251 if d == 'x' else 252)
    P = axis(d)
    th = math.radians(27)

    def T(a, u, z):
        """the bed rolled about its sound side, so the side that lost its wheel rests on the ground"""
        du, dz = u + 0.45, z - 0.55
        return P(a, -0.45 + du * math.cos(th) + dz * math.sin(th), 0.55 - du * math.sin(th) + dz * math.cos(th))

    def board(a0, a1, u0, u1, z, c):
        vs = [T(a0, u0, z), T(a1, u0, z), T(a1, u1, z), T(a0, u1, z)]
        mesh(vs, [(0, 1, 2, 3)], c)

    for i in range(6):
        u = -0.45 + i * 0.15
        board(-0.82 + rnd.uniform(-.02, .05), 0.82 - (0.35 if i == 5 else 0), u + 0.008, u + 0.142, 0.55, col(rnd.choice([WOOD, WOODL]), rnd))
    for u in (-0.45, 0.45):
        stick(T(-0.84, u, 0.52), T(0.84, u, 0.52), 0.05, col(WOODD, rnd))
    for a in (-0.82, -0.05, 0.8):                      # the sound side and its stakes
        stick(T(a, -0.47, 0.5), T(a, -0.47, 0.93), 0.04, col(WOODD, rnd))
    for z in (0.66, 0.83):
        mesh([T(-0.84, -0.47, z), T(0.82, -0.47, z), T(0.82, -0.47, z + 0.13), T(-0.84, -0.47, z + 0.13)], [(0, 1, 2, 3)], col(rnd.choice([WOOD, WOODL]), rnd))
    mesh([T(-0.83, -0.45, 0.57), T(-0.83, 0.45, 0.57), T(-0.83, 0.45, 0.72), T(-0.83, 0.1, 0.86), T(-0.83, -0.45, 0.9)], [(0, 1, 2, 3, 4)], col(WOOD, rnd))
    stick(T(-0.5, 0.47, 0.5), T(-0.5, 0.47, 0.78), 0.036, col(WOODD, rnd), 0.012)     # snapped stake
    wheel(P(-0.12, -0.6, 0.47), (1, 0, 0) if d == 'x' else (0, 1, 0), (0, 0, 1), 0.42, rnd)
    stick(P(-0.12, -0.66, 0.47), P(-0.12, -0.4, 0.46), 0.045, col(IRON))
    stick(T(-0.12, 0.4, 0.46), T(-0.12, 0.64, 0.46), 0.045, col(IRON))                # the bare axle
    for u in (-0.32, 0.26):                            # shafts dropped to the road
        stick(T(0.78, u, 0.52), P(1.62, u + 0.04, 0.05), 0.045, col(WOOD, rnd), 0.035)
    # what spilled out
    for a, u, r in ((0.05, 0.72, 0.17), (0.38, 0.88, 0.14)):
        blob(*P(a, u, r * 0.6), r, col('#9d8a62', rnd), mat=cloth(), rnd=rnd, sub=2, squash=0.65, jitter=0.1)
        blob(*P(a + r * 0.9, u, r * 0.7), r * 0.3, col(ROPE, rnd), sub=1)
    plank(P(-0.7, 0.78, 0.03), P(0.0, 0.98, 0.02), 0.12, col(WOODL, rnd))
    plank(P(-0.82, 0.55, 0.05), P(-0.38, 0.92, 0.03), 0.11, col(WOOD, rnd))
    for _ in range(30):
        blob(*P(rnd.uniform(0.1, 0.7), rnd.uniform(0.45, 0.85), 0.02), 0.022, col('#c9a95a', rnd), rnd=rnd, sub=1, squash=0.6)


def dab(x, y, rx, ry, ang, c, z=0.004):
    n = 10
    ca, sa = math.cos(ang), math.sin(ang)
    vs = [(x + math.cos(i / n * math.tau) * rx * ca - math.sin(i / n * math.tau) * ry * sa,
           y + math.cos(i / n * math.tau) * rx * sa + math.sin(i / n * math.tau) * ry * ca, z) for i in range(n)]
    mesh(vs, [tuple(range(n))], c)


def ruts(d):
    rnd = random.Random(261 if d == 'x' else 262)
    P = axis(d)
    ang = 0.0 if d == 'x' else math.pi / 2
    for side in (-0.55, 0.55):
        for i in range(44):
            a = -1.0 + i * 2.0 / 43
            if (i < 3 or i > 40) and rnd.random() < 0.4:
                continue
            x, y, _ = P(a, side + rnd.uniform(-.018, .018), 0)
            dab(x, y, rnd.uniform(.07, .11), rnd.uniform(.09, .125), ang, col(rnd.choice(['#4a3620', '#3f2e1b', '#57422a']), rnd))
        for _ in range(16):
            x, y, _z = P(rnd.uniform(-.95, .95), side + rnd.choice([-1, 1]) * rnd.uniform(.12, .19), 0)
            dab(x, y, rnd.uniform(.035, .065), rnd.uniform(.03, .05), rnd.uniform(0, 3), col('#8a6c45', rnd))


def bootprints(d):
    rnd = random.Random(271 if d == 'x' else 272)
    P = axis(d)
    head = 0.0 if d == 'x' else math.pi / 2
    for i, a in enumerate((-0.68, -0.23, 0.22, 0.67)):
        side = -0.13 if i % 2 else 0.13
        turn = head + rnd.uniform(-.12, .12)
        c = col('#35261a', rnd)
        for off, rx, ry in ((0.07, 0.16, 0.105), (-0.15, 0.085, 0.085)):     # sole ahead, heel behind
            x, y, _ = P(a + off, side, 0)
            dab(x, y, rx, ry, turn, c)
