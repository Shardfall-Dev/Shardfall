"""Builds the realm props with prop-forge and exports them to work/realm/glb (see README.md).
Metres (= tiles), Z up, front toward -Y (the screen's south-west face). Small things are a little over size so they
read at 45 px to the metre."""
import os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.environ['PROP_FORGE'])
import forge as F  # noqa: E402

TEX = os.path.join(ROOT, 'work', 'realm', 'textures')
TAU = math.tau

def stone():  return F.pbr('blocks', tex=os.path.join(TEX, 'medieval_blocks_05'), metres=2.0)
def dressed(): return F.pbr('dressed', tex=os.path.join(TEX, 'white_sandstone_blocks_02'), metres=2.0, flatten=0.6)
def wood(tint=None): return F.pbr('planks', tex=os.path.join(TEX, 'weathered_brown_planks'), metres=1.8, tint=tint)
def linen(tint, name='linen'): return F.pbr(name, tex=os.path.join(TEX, 'rough_linen'), metres=0.27, tint=tint)
def iron():   return F.flat('iron', (0.09, 0.09, 0.095), rough=0.5, metal=0.8)
def bronze(): return F.flat('bronze', (0.28, 0.16, 0.05), rough=0.45, metal=1.0)

def shrine(rng):
    blocks, dr, br = stone(), dressed(), bronze()
    wax = F.flat('wax', (0.75, 0.66, 0.45), rough=0.6)
    F.cyl('step1', 0.82, 0.16, (0, 0, 0.08), blocks, verts=32, bevel=0.02, rng=rng)
    F.cyl('step2', 0.64, 0.15, (0, 0, 0.235), dr, verts=32, bevel=0.015, rng=rng)
    F.cyl('step3', 0.47, 0.14, (0, 0, 0.38), blocks, verts=32, bevel=0.015, rng=rng)
    F.box('foot', (0.52, 0.32, 0.12), (0, 0.08, 0.51), dr, bevel=0.02, rng=rng)
    F.extrude('stele', [(-0.2, 0.0), (0.2, 0.0), (0.14, 0.92), (-0.14, 0.92)], 0.2, (0, 0.08, 0.57), dr, bevel=0.015, rng=rng)
    F.box('cap', (0.38, 0.26, 0.08), (0, 0.08, 1.53), dr, bevel=0.015, rng=rng)
    for i in range(18):
        a = i / 18 * TAU
        F.box('ring%d' % i, (0.105, 0.15, 0.085), (math.cos(a) * 0.24, 0.08, 1.81 + math.sin(a) * 0.24), dr, bevel=0.012, rot=(0, -math.degrees(a) + 90, 0), rng=rng)
    F.lathe('bowl', [(0.0, 0.0), (0.07, 0.0), (0.05, 0.06), (0.035, 0.22), (0.17, 0.30), (0.19, 0.34), (0.15, 0.335), (0.0, 0.31)], (0, -0.24, 0.45), br, segs=32)
    for x, y, z, h in ((-0.34, -0.2, 0.45, .14), (-0.42, -0.08, 0.45, .09), (0.36, -0.18, 0.45, .12), (-0.56, -0.38, 0.31, .11), (0.6, -0.3, 0.31, .08), (0.5, -0.45, 0.31, .13)):
        F.cyl('candle', 0.028, h, (x, y, z + h / 2), wax, verts=10, bevel=0.004)

def monument(rng):
    blocks, dr, br = stone(), dressed(), bronze()
    F.box('base', (1.4, 1.4, 0.2), (0, 0, 0.1), blocks, bevel=0.03, rng=rng)
    F.box('step', (1.1, 1.1, 0.18), (0, 0, 0.29), dr, bevel=0.025, rng=rng)
    F.box('die', (0.76, 0.76, 0.6), (0, 0, 0.68), dr, bevel=0.03, rng=rng)
    F.box('cornice', (0.9, 0.9, 0.12), (0, 0, 1.04), dr, bevel=0.025, rng=rng)
    F.cyl('shaft', 0.3, 1.2, (0, 0, 1.7), blocks, verts=8, bevel=0.02, r_top=0.2, rng=rng)
    F.cyl('neck', 0.27, 0.1, (0, 0, 2.35), dr, verts=8, bevel=0.015, rng=rng)
    F.sphere('orb', 0.17, (0, 0, 2.56), br)
    F.box('plaque', (0.4, 0.04, 0.26), (0, -0.39, 0.7), br, bevel=0.01)
    F.box('plaque_side', (0.04, 0.4, 0.26), (0.39, 0, 0.7), br, bevel=0.01)

def boundary_stone(rng):
    blocks, dr = stone(), dressed()
    F.cyl('footing', 0.3, 0.1, (0, 0, 0.05), blocks, verts=9, bevel=0.03, rng=rng)
    s = F.extrude('stone', [(-0.2, 0.0), (0.2, 0.0), (0.18, 0.62), (0.1, 0.76), (-0.08, 0.78), (-0.18, 0.64)], 0.2, (0, 0, 0.06), dr, bevel=0.035, rng=rng)
    F.jitter(s, rng, move=0.005, turn=3)
    F.box('band', (0.3, 0.03, 0.05), (0, -0.11, 0.52), blocks, bevel=0.008, rng=rng)
    F.cyl('mark', 0.07, 0.03, (0, -0.11, 0.36), blocks, verts=16, bevel=0.006, rot=(90, 0, 0), rng=rng)

def ore_bin(rng):
    w, ir = wood(), iron()
    ore = F.flat('ore', (0.12, 0.085, 0.07), rough=0.7, metal=0.3)
    glint = F.flat('glint', (0.45, 0.38, 0.28), rough=0.35, metal=0.8)
    for x in (-0.43, 0.43):
        for y in (-0.43, 0.43): F.box('post', (0.09, 0.09, 0.52), (x, y, 0.26), w, bevel=0.01, rng=rng)
    for i, z in enumerate((0.1, 0.24, 0.38)):
        for s in (-1, 1):
            F.box('pf%d%d' % (i, s), (0.82, 0.04, 0.12), (0, s * 0.43, z), w, bevel=0.007, rng=rng)
            F.box('ps%d%d' % (i, s), (0.04, 0.82, 0.12), (s * 0.43, 0, z), w, bevel=0.007, rng=rng, grain="long")
    for s in (-1, 1): F.box('band%d' % s, (0.9, 0.02, 0.04), (0, s * 0.46, 0.38), ir, bevel=0.004)
    F.box('floor', (0.8, 0.8, 0.05), (0, 0, 0.06), w, rng=rng)
    for i in range(70):
        r = rng.random() ** 0.6 * 0.36; a = rng.random() * TAU; z = 0.36 + (1 - r / 0.38) * 0.28 + rng.uniform(-0.03, 0.03)
        o = F.sphere('lump%d' % i, rng.uniform(0.055, 0.11), (math.cos(a) * r, math.sin(a) * r, z), glint if i % 9 == 0 else ore, scale=(1, rng.uniform(.8, 1.2), rng.uniform(.6, .9)), segs=7)
        F.lumps(o, 0.02, scale=0.05, seed=i)

def mugs(rng):
    w, ir = wood((0.9, 0.75, 0.6)), iron()
    ale = F.flat('froth', (0.8, 0.68, 0.45), rough=0.8)
    for n, (x, y) in enumerate(((-0.14, 0.04), (0.09, -0.07), (0.2, 0.12))):
        F.lathe('mug%d' % n, [(0.0, 0.0), (0.075, 0.0), (0.085, 0.07), (0.07, 0.16), (0.06, 0.16), (0.06, 0.13), (0.0, 0.13)], (x, y, 0.55), w, segs=20)
        for z in (0.58, 0.68): F.cyl('hoop', 0.083, 0.018, (x, y, z), ir, verts=20, bevel=0.003)
        F.sphere('froth%d' % n, 0.06, (x, y, 0.70), ale, scale=(1, 1, 0.4), segs=14)
        for i, (dx, dz, sx, sz) in enumerate(((0.1, 0.68, 0.05, 0.02), (0.125, 0.635, 0.02, 0.09), (0.1, 0.59, 0.05, 0.02))):
            F.box('handle%d%d' % (n, i), (sx, 0.025, sz), (x + dx, y, dz), w, bevel=0.005, rng=rng)

def scales(rng):
    w, br = wood(), bronze()
    F.box('plinth', (0.3, 0.18, 0.06), (0, 0, 0.58), w, bevel=0.01, rng=rng)
    F.cyl('post', 0.022, 0.42, (0, 0, 0.82), br, verts=12)
    F.sphere('finial', 0.035, (0, 0, 1.06), br)
    F.box('beam', (0.62, 0.025, 0.025), (0, 0, 0.99), br, bevel=0.005, rot=(0, 5, 0))
    for s, z in ((-1, 0.75), (1, 0.69)):
        x, top = s * 0.3, 0.99 + (-s) * 0.026
        F.lathe('pan%d' % s, [(0.0, 0.0), (0.09, 0.012), (0.125, 0.04), (0.11, 0.043), (0.0, 0.018)], (x, 0, z), br, segs=24)
        for dx in (-0.09, 0.09): F.cyl('chain', 0.007, top - z, (x + dx / 2, 0, (top + z) / 2), br, verts=6, rot=(0, -math.degrees(math.atan2(dx, top - z)), 0), bevel=0)
    for i in range(3): F.cyl('weight%d' % i, 0.03 - i * 0.005, 0.05, (-0.34 + i * 0.015, 0, 0.775), br, verts=10)

def wall_board(rng, w, name, z, sx, sz):
    for x in (-sx / 2 + 0.04, sx / 2 - 0.04): F.box(name + 'leg', (0.05, 0.05, z), (x, 0.03, z / 2), w, bevel=0.008, rng=rng)
    F.box(name, (sx, 0.04, sz), (0, 0, z), w, bevel=0.008, rng=rng)

def wall_map(rng):
    w = wood()
    paper = linen((1.0, 0.92, 0.7), 'parchment')
    ink = F.flat('ink', (0.12, 0.05, 0.02), rough=0.9); red = F.flat('red', (0.35, 0.03, 0.02), rough=0.8)
    wall_board(rng, w, 'frame', 1.0, 0.66, 0.5)
    F.box('sheet', (0.56, 0.012, 0.4), (0, -0.027, 1.0), paper, bevel=0.002, rng=rng)
    pts = [(-0.22, -0.1), (-0.12, -0.02), (-0.06, 0.08), (0.05, 0.05), (0.11, 0.13), (0.2, 0.09)]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        F.box('road', (math.hypot(x1 - x0, z1 - z0), 0.008, 0.022), ((x0 + x1) / 2, -0.037, 1.0 + (z0 + z1) / 2), ink, bevel=0, rot=(0, -math.degrees(math.atan2(z1 - z0, x1 - x0)), 0))
    for x, z in ((-0.22, -0.1), (0.2, 0.09)): F.sphere('town', 0.028, (x, -0.036, 1.0 + z), red, scale=(1, 0.4, 1), segs=10)
    for x, z in ((0.1, -0.09), (0.16, -0.11), (-0.16, 0.1)): F.extrude('hill', [(-0.04, 0), (0.04, 0), (0, 0.06)], 0.008, (x, -0.036, 1.0 + z), ink, bevel=0)

def tally_board(rng):
    w = wood()
    slate = F.flat('slate', (0.025, 0.03, 0.035), rough=0.55); chalk = F.flat('chalk', (0.8, 0.8, 0.76), rough=1.0)
    wall_board(rng, w, 'frame', 0.95, 0.6, 0.46)
    F.box('slate', (0.5, 0.012, 0.36), (0, -0.027, 0.95), slate, bevel=0.002)
    for row, n in enumerate((9, 7, 4)):
        for k in range(n):
            x = -0.2 + k * 0.042 + (k // 5) * 0.02
            F.box('t', (0.012, 0.006, 0.075), (x, -0.036, 1.07 - row * 0.11), chalk, bevel=0, rot=(0, 34 if k % 5 == 4 else rng.uniform(-6, 6), 0))
    F.box('ledge', (0.56, 0.07, 0.03), (0, -0.04, 0.72), w, bevel=0.006, rng=rng)
    F.cyl('stick', 0.012, 0.09, (0.14, -0.05, 0.745), chalk, verts=8, rot=(0, 90, 0))

def rope_coil(rng):
    rope = linen((0.85, 0.66, 0.36), 'hemp')
    for k in range(5):
        R = 0.24 - (k % 2) * 0.015 - k * 0.008
        for i in range(34):
            a = (i + k * 0.4) / 34 * TAU
            F.cyl('r', 0.032, R * TAU / 34 * 1.5, (math.cos(a) * R, math.sin(a) * R, 0.035 + k * 0.047), rope, verts=8, bevel=0.008, rot=(90, 0, math.degrees(a)), rng=rng)
    for i in range(10): F.cyl('tail', 0.03, 0.07, (0.25 + i * 0.025, -0.08 - i * 0.022, 0.033), rope, verts=8, rot=(90, 0, 48), rng=rng)

def meat_hooks(rng):
    w, ir = wood(), iron()
    meat = F.flat('meat', (0.26, 0.035, 0.022), rough=0.45); fat = F.flat('fat', (0.75, 0.6, 0.45), rough=0.6)
    for x in (-0.5, 0.5):
        F.box('post', (0.09, 0.09, 1.35), (x, 0, 0.675), w, bevel=0.012, rng=rng)
        F.box('foot', (0.14, 0.4, 0.07), (x, 0, 0.035), w, bevel=0.01, rng=rng)
    F.box('rail', (1.16, 0.08, 0.08), (0, 0, 1.33), w, bevel=0.012, rng=rng)
    for x, s in ((-0.28, 1.0), (0.02, 1.2), (0.3, 0.85)):
        F.cyl('hook', 0.012, 0.16, (x, -0.02, 1.22), ir, verts=8)
        o = F.lathe('ham', [(0.0, 0.0), (0.09, 0.04), (0.12, 0.14), (0.085, 0.27), (0.035, 0.36), (0.02, 0.4), (0.0, 0.41)], (x, -0.02, 1.15 - 0.41 * s), meat, segs=18)
        o.scale = (s, s * 0.75, s)
        F.cyl('bone', 0.022 * s, 0.07, (x, -0.02, 1.16), fat, verts=8)

def packs(rng):
    ir = iron()
    leather = linen((0.42, 0.24, 0.12), 'leather'); canvas = linen((0.8, 0.7, 0.45), 'canvas'); roll = linen((0.45, 0.2, 0.16), 'roll')
    for n, (x, y, mat, turn) in enumerate(((-0.17, 0.05, leather, 12), (0.18, -0.05, canvas, -20))):
        o = F.soft('bag%d' % n, (0.3, 0.22, 0.34), (x, y, 0.17), mat, round=0.08, rot=(0, 0, turn), rng=rng)
        F.lumps(o, 0.012, scale=0.09, seed=n + 3)
        F.soft('flap%d' % n, (0.31, 0.24, 0.1), (x, y, 0.33), mat, round=0.04, rot=(0, 0, turn), rng=rng)
        F.cyl('bedroll%d' % n, 0.062, 0.34, (x, y, 0.43), roll, verts=14, bevel=0.015, rot=(0, 90, turn), rng=rng)
        for s in (-0.08, 0.08):
            c, sn = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            F.box('strap', (0.028, 0.012, 0.24), (x + s * c + sn * 0.125, y + s * sn - c * 0.125, 0.23), ir, bevel=0.002, rot=(0, 0, turn))

def coal(rng):
    black = F.flat('coal', (0.012, 0.011, 0.012), rough=0.35)
    for i in range(90):
        r = rng.random() ** 0.6 * 0.34; a = rng.random() * TAU
        o = F.sphere('c%d' % i, rng.uniform(0.04, 0.085), (math.cos(a) * r, math.sin(a) * r, 0.04 + (1 - r / 0.36) * 0.2 * rng.random() + 0.02), black, scale=(1, rng.uniform(.7, 1.2), rng.uniform(.6, .9)), segs=6)
        F.lumps(o, 0.02, scale=0.04, seed=i)

def bellows(rng):
    w, ir, br = wood(), iron(), bronze()
    leather = linen((0.32, 0.17, 0.09), 'leather')
    for x in (-0.3, 0.2): F.box('leg', (0.07, 0.4, 0.3), (x, 0, 0.15), w, bevel=0.01, rng=rng)
    pear = [(-0.48, -0.06), (-0.1, -0.25), (0.22, -0.26), (0.36, 0.0), (0.22, 0.26), (-0.1, 0.25), (-0.48, 0.06)]
    F.extrude('bottom', pear, 0.05, (0, 0, 0.33), w, plane='XY', bevel=0.012, rng=rng)
    for i, k in enumerate((0.93, 0.82, 0.93, 0.82)):
        F.extrude('fold%d' % i, [(x * k, y * k) for x, y in pear], 0.035, (0.01, 0, 0.375 + i * 0.035), leather, plane='XY', bevel=0.012, rng=rng)
    F.extrude('top', pear, 0.05, (0, 0, 0.53), w, plane='XY', bevel=0.012, rng=rng)
    F.cyl('nozzle', 0.04, 0.3, (-0.6, 0, 0.36), ir, verts=12, rot=(0, 90, 0), r_top=0.06)
    F.box('handle', (0.3, 0.06, 0.04), (0.46, 0, 0.56), w, bevel=0.012, rng=rng)
    F.sphere('knob', 0.04, (0.62, 0, 0.56), br)

def vat(rng):
    w, ir = wood(), iron()
    brew = F.flat('brew', (0.12, 0.05, 0.012), rough=0.15)
    for i in range(18):
        a = i / 18 * TAU
        F.box('stave%d' % i, (0.135, 0.045, 0.56), (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.28), w, bevel=0.008, rot=(0, 0, math.degrees(a) + 90), rng=rng)
    for z in (0.1, 0.45):
        F.lathe('hoop%d' % int(z * 100), [(0.385, 0.0), (0.395, 0.0), (0.395, 0.04), (0.385, 0.04), (0.385, 0.0)], (0, 0, z), ir, segs=32)
    F.cyl('liquid', 0.34, 0.03, (0, 0, 0.47), brew, verts=28)
    F.box('paddle', (0.035, 0.035, 0.6), (0.17, -0.05, 0.62), w, bevel=0.006, rot=(8, 28, 0), rng=rng)

def drafting(rng):
    w = wood(); paper = linen((1.0, 0.93, 0.72), 'parchment'); ink = F.flat('ink', (0.03, 0.04, 0.1), rough=0.9); br = bronze()
    for x in (-0.36, 0.36):
        F.box('legf', (0.06, 0.06, 0.55), (x, -0.24, 0.275), w, bevel=0.008, rng=rng)
        F.box('legb', (0.06, 0.06, 0.78), (x, 0.22, 0.39), w, bevel=0.008, rng=rng)
    F.box('brace', (0.74, 0.04, 0.06), (0, 0.22, 0.25), w, bevel=0.006, rng=rng)
    F.box('top', (0.9, 0.62, 0.05), (0, 0, 0.69), w, bevel=0.01, rot=(24, 0, 0), rng=rng)
    F.box('sheet', (0.7, 0.46, 0.008), (-0.03, -0.012, 0.718), paper, bevel=0.001, rot=(24, 0, 0), rng=rng)
    def on(x, y, name, size, mat, turn=0.0): F.box(name, size, (x, y * 0.914 - 0.015, 0.727 + y * 0.407), mat, bevel=0, rot=(24, 0, turn))
    for y in (-0.12, 0.05, 0.12): on(-0.08, y, 'line', (0.42, 0.012, 0.005), ink)
    for x in (-0.28, -0.05, 0.13): on(x, -0.02, 'line2', (0.012, 0.28, 0.005), ink)
    on(0.22, 0.08, 'rule', (0.34, 0.03, 0.012), br, 35)
    F.cyl('roll', 0.04, 0.6, (0.02, 0.31, 0.83), paper, verts=12, rot=(0, 90, 0), bevel=0.008)

def timber(rng):
    w = wood(); end = F.pbr('endgrain', tex=os.path.join(TEX, 'weathered_brown_planks'), metres=0.5, tint=(1.0, 0.82, 0.6))
    for row, n in enumerate((4, 3, 2)):
        for k in range(n):
            y = (k - (n - 1) / 2) * 0.2; z = 0.1 + row * 0.17; L = rng.uniform(1.05, 1.2); x = rng.uniform(-0.05, 0.05)
            F.cyl('log%d%d' % (row, k), 0.095, L, (x, y, z), w, verts=10, bevel=0.012, rot=(0, 90, 0), rng=rng)
            for s in (-1, 1): F.cyl('end%d%d%d' % (row, k, s + 1), 0.078, 0.012, (x + s * (L / 2 + 0.004), y, z), end, verts=10, bevel=0.002, rot=(0, 90, 0))
    for y in (-0.42, 0.42): F.box('stop', (0.09, 0.07, 0.2), (0, y, 0.1), w, bevel=0.01, rng=rng)

def spoil(rng):
    rock = stone(); dirt = F.flat('dirt', (0.075, 0.05, 0.03), rough=1.0); w, ir = wood(), iron()
    mound = F.sphere('mound', 0.55, (0, 0, -0.06), dirt, scale=(1, 0.85, 0.55), segs=20); F.lumps(mound, 0.06, scale=0.14, seed=2)
    for i in range(34):
        r = rng.random() ** 0.7 * 0.55; a = rng.random() * TAU; z = max(0.04, 0.27 * (1 - (r / 0.56) ** 2))
        o = F.sphere('r%d' % i, rng.uniform(0.045, 0.12), (math.cos(a) * r, math.sin(a) * r * 0.85, z), rock, scale=(1, rng.uniform(.7, 1.2), rng.uniform(.5, .8)), segs=7)
        F.lumps(o, 0.025, scale=0.05, seed=i)
    F.box('haft', (0.04, 0.04, 0.6), (0.2, -0.12, 0.45), w, bevel=0.01, rot=(12, 24, 0), rng=rng)
    F.box('blade', (0.16, 0.025, 0.18), (0.31, -0.18, 0.74), ir, bevel=0.01, rot=(12, 24, 0))

def gear(rng, name, at, R, mat, turn=0.0):
    pts = []; n = 10
    for i in range(n):
        for f, r in ((0.0, 0.8), (0.18, 1.0), (0.42, 1.0), (0.6, 0.8)):
            a = (i + f) / n * TAU + turn; pts.append((math.cos(a) * R * r, math.sin(a) * R * r))
    F.extrude(name, pts, 0.07, at, mat, plane='XZ', bevel=0.008, rng=rng)
    F.cyl(name + 'hub', R * 0.22, 0.11, at, iron(), verts=10, rot=(90, 0, 0))

def gears(rng):
    w, br, ir = wood(), bronze(), iron()
    F.box('board', (0.72, 0.09, 0.07), (0, 0.06, 0.035), w, bevel=0.01, rng=rng)
    for x in (-0.3, 0.3): F.box('post', (0.06, 0.06, 0.7), (x, 0.07, 0.35), w, bevel=0.01, rng=rng)
    F.box('rail', (0.68, 0.05, 0.06), (0, 0.08, 0.5), w, bevel=0.01, rng=rng)
    gear(rng, 'g1', (-0.11, -0.01, 0.5), 0.24, br); gear(rng, 'g2', (0.22, -0.01, 0.34), 0.17, ir, 0.3); gear(rng, 'g3', (0.21, 0.0, 0.67), 0.11, br, 0.15)

def truss(rng):
    w, ir = wood(), iron()
    for y in (-0.14, 0.14):
        F.box('chord', (1.35, 0.08, 0.09), (0, y, 0.2), w, bevel=0.012, rng=rng)
        for s in (-1, 1): F.box('rafter', (0.8, 0.08, 0.08), (s * 0.31, y, 0.49), w, bevel=0.012, rot=(0, s * 40, 0), rng=rng)
        F.box('king', (0.08, 0.08, 0.52), (0, y, 0.48), w, bevel=0.012, rng=rng)
        for s in (-1, 1): F.box('plate', (0.14, 0.012, 0.1), (s * 0.58, y - 0.05, 0.22), ir, bevel=0.003)
    for x in (-0.5, 0.5): F.box('horse', (0.1, 0.5, 0.15), (x, 0, 0.078), w, bevel=0.012, rng=rng)

def stonework(rng):
    dr, blocks = dressed(), stone(); w, ir = wood(), iron()
    F.box('b1', (0.42, 0.3, 0.24), (-0.14, 0.08, 0.12), dr, bevel=0.02, rot=(0, 0, 8), rng=rng)
    F.box('b2', (0.3, 0.3, 0.22), (0.24, -0.08, 0.11), blocks, bevel=0.025, rot=(0, 0, -16), rng=rng)
    F.box('b3', (0.34, 0.24, 0.2), (-0.1, 0.07, 0.34), dr, bevel=0.02, rot=(0, 0, -6), rng=rng)
    for i in range(12):
        o = F.sphere('chip%d' % i, rng.uniform(0.02, 0.045), (rng.uniform(-0.4, 0.45), rng.uniform(-0.34, -0.16), 0.02), dr, scale=(1, 0.8, 0.6), segs=6)
        F.lumps(o, 0.012, scale=0.03, seed=i)
    F.box('mallet_head', (0.14, 0.09, 0.09), (0.26, -0.09, 0.265), w, bevel=0.02, rot=(0, 0, 30), rng=rng)
    F.cyl('mallet_haft', 0.018, 0.22, (0.19, -0.18, 0.24), w, verts=8, rot=(90, 0, 40))

def wall(rng):
    blocks, dr = stone(), dressed()
    F.box('core', (0.9, 0.9, 0.84), (0, 0, 0.42), blocks, bevel=0.0, rng=rng)
    for c, (z, h) in enumerate(((0.13, 0.26), (0.39, 0.24), (0.63, 0.22), (0.84, 0.18))):
        cut = 0.5 + rng.uniform(-0.17, 0.17) - (0.14 if c % 2 else -0.14)
        for x0, x1 in ((0, cut), (cut, 1.0)):
            for y0, y1 in ((0, 1.0 - cut), (1.0 - cut, 1.0)):
                top = h if c < 3 else h + rng.uniform(-0.05, 0.05)
                F.box('s', (x1 - x0 - 0.012, y1 - y0 - 0.012, top - 0.01), (-0.5 + (x0 + x1) / 2, -0.5 + (y0 + y1) / 2, z - h / 2 + top / 2), dr if rng.random() < 0.18 else blocks, bevel=0.028, rng=rng)

def beacon(rng):
    blocks, dr, ir = stone(), dressed(), iron()
    F.box('plinth', (0.82, 0.82, 0.22), (0, 0, 0.11), blocks, bevel=0.03, rng=rng)
    F.cyl('tower', 0.3, 1.05, (0, 0, 0.74), blocks, verts=8, bevel=0.02, r_top=0.21, rng=rng)
    F.cyl('crown', 0.29, 0.12, (0, 0, 1.31), dr, verts=8, bevel=0.02, rng=rng)
    F.box('door', (0.16, 0.05, 0.3), (0, -0.28, 0.37), ir, bevel=0.01)
    for i in range(10):
        a = i / 10 * TAU
        F.box('bar%d' % i, (0.025, 0.025, 0.26), (math.cos(a) * 0.22, math.sin(a) * 0.22, 1.48), ir, bevel=0.004, rot=(-math.sin(a) * 14, math.cos(a) * 14, 0))
    for z, r in ((1.4, 0.2), (1.58, 0.24)):
        F.lathe('ring%d' % int(z * 100), [(r, 0.0), (r + 0.025, 0.0), (r + 0.025, 0.03), (r, 0.03), (r, 0.0)], (0, 0, z), ir, segs=20)

def counter(rng):
    w, br = wood(), bronze()
    for x in (-0.47, 0.47): F.box('post', (0.07, 0.4, 0.5), (x, 0, 0.25), w, bevel=0.012, rng=rng)
    for i in range(6): F.box('plank%d' % i, (0.142, 0.04, 0.42), (-0.365 + i * 0.146, -0.17, 0.25), w, bevel=0.008, rng=rng)
    F.box('back', (0.9, 0.04, 0.42), (0, 0.17, 0.25), w, bevel=0.008, rng=rng)
    F.box('foot', (1.0, 0.44, 0.05), (0, 0, 0.025), w, bevel=0.01, rng=rng)
    F.box('top', (1.02, 0.52, 0.06), (0, -0.01, 0.53), w, bevel=0.016, rng=rng)
    for x in (-0.3, 0.0, 0.3): F.sphere('stud', 0.018, (x, -0.195, 0.4), br, segs=8)

def snare(rng):
    ir, w = iron(), wood(); steel = F.flat('steel', (0.45, 0.46, 0.5), rough=0.35, metal=0.9)
    F.lathe('ring', [(0.2, 0.0), (0.245, 0.0), (0.245, 0.035), (0.2, 0.035), (0.2, 0.0)], (0, 0, 0.01), steel, segs=24)
    for i in range(12):
        a = i / 12 * TAU
        F.cyl('tooth%d' % i, 0.028, 0.11, (math.cos(a) * 0.222, math.sin(a) * 0.222, 0.09), steel, verts=4, r_top=0.002, bevel=0.0)
    F.cyl('pan', 0.075, 0.02, (0, 0, 0.025), ir, verts=12)
    F.box('spring', (0.52, 0.035, 0.025), (0, 0, 0.012), ir, bevel=0.006)
    for i in range(4): F.sphere('link%d' % i, 0.022, (0.28 + i * 0.045, -0.02 * i, 0.02), ir, segs=6)
    F.cyl('stake', 0.028, 0.14, (0.46, -0.08, 0.06), w, verts=8)

def lantern_post(rng):
    w, ir = wood(), iron(); glass = F.flat('glass', (0.16, 0.12, 0.05), rough=0.15)
    F.box('foot', (0.16, 0.16, 0.08), (0, 0, 0.04), stone(), bevel=0.015, rng=rng)
    F.box('post', (0.07, 0.07, 0.68), (0, 0, 0.4), w, bevel=0.01, rng=rng)
    F.box('glass', (0.13, 0.13, 0.16), (0, 0, 0.83), glass, bevel=0.008)
    for x in (-0.072, 0.072):
        for y in (-0.072, 0.072): F.box('bar', (0.022, 0.022, 0.19), (x, y, 0.83), ir, bevel=0.003)
    F.box('base', (0.19, 0.19, 0.03), (0, 0, 0.735), ir, bevel=0.005)
    F.cyl('roof', 0.15, 0.1, (0, 0, 0.975), ir, verts=4, r_top=0.02, bevel=0.006, rot=(0, 0, 45))

def ruin_tower(rng):
    blocks, dr = stone(), dressed(); dark = F.flat('dark', (0.012, 0.01, 0.009), rough=1.0)
    n = 12; R = 0.72
    F.cyl('core', R - 0.1, 2.0, (0, 0, 1.0), blocks, verts=12, bevel=0.0, rng=rng)
    tops = [3.1, 2.95, 2.7, 2.45, 2.2, 2.05, 2.15, 2.5, 2.75, 3.2, 3.3, 3.15]
    for i in range(n):
        a = i / n * TAU; z = 0.0; k = 0
        while z < tops[i] - 0.12:
            h = 0.24
            F.box('s%d_%d' % (i, k), (0.2, R * TAU / n * 1.04, h - 0.012), (math.cos(a) * (R - 0.08), math.sin(a) * (R - 0.08), z + h / 2),
                  dr if rng.random() < 0.1 else blocks, bevel=0.02, rot=(0, 0, math.degrees(a)), rng=rng)
            z += h; k += 1
    for a, z, w, h in ((-1.95, 0.36, 0.34, 0.66), (-1.6, 1.7, 0.17, 0.34), (-0.5, 1.25, 0.17, 0.34)):
        F.box('hole', (0.1, w, h), (math.cos(a) * (R + 0.0), math.sin(a) * (R + 0.0), z), dark, bevel=0.02, rot=(0, 0, math.degrees(a)))
    for i in range(16):
        a = -2.6 + rng.random() * 2.4; r = R + rng.uniform(0.12, 0.42)
        F.box('rubble%d' % i, (rng.uniform(.12, .26), rng.uniform(.1, .2), rng.uniform(.08, .16)), (math.cos(a) * r, math.sin(a) * r, 0.06), blocks, bevel=0.025, rot=(rng.uniform(-15, 15), 0, rng.uniform(0, 180)), rng=rng)

def dome(rng):
    dr, br, ir = dressed(), bronze(), iron(); lead = F.flat('lead', (0.32, 0.36, 0.42), rough=0.35, metal=0.7); dark = F.flat('slit', (0.01, 0.014, 0.03), rough=0.6)
    z0 = 1.69
    F.cyl('drum', 0.82, 0.34, (0, 0, z0 - 0.05), dr, verts=24, bevel=0.02, rng=rng)
    F.lathe('cap', [(0.0, 0.82), (0.2, 0.795), (0.42, 0.71), (0.6, 0.57), (0.72, 0.4), (0.79, 0.2), (0.8, 0.0), (0.0, 0.0)], (0, 0, z0 + 0.12), lead, segs=32)
    for i in range(10):
        a = i / 10 * TAU
        for j, (r, z) in enumerate(((0.8, 0.06), (0.77, 0.27), (0.68, 0.47), (0.54, 0.63), (0.35, 0.75), (0.14, 0.82))):
            F.sphere('rib%d_%d' % (i, j), 0.022, (math.cos(a) * r, math.sin(a) * r, z0 + 0.12 + z), ir, segs=6)
    for j, (r, z, t) in enumerate(((0.79, 0.14, 8), (0.74, 0.36, 26), (0.63, 0.55, 43), (0.47, 0.69, 60))):
        F.box('slit%d' % j, (0.04, 0.15, 0.26), (math.cos(-1.9) * r, math.sin(-1.9) * r, z0 + 0.12 + z), dark, bevel=0.008, rot=(0, -t, math.degrees(-1.9)))
    F.cyl('pin', 0.025, 0.24, (0, 0, z0 + 1.02), br, verts=8); F.sphere('orb', 0.06, (0, 0, z0 + 1.15), br, segs=12)

def adit(rng):
    w, ir, rock = wood(), iron(), stone(); dark = F.flat('dark', (0.008, 0.006, 0.005), rough=1.0)
    F.box('mouth', (3.2, 0.1, 1.2), (0, 0.12, 0.6), dark, bevel=0.0)
    for x in (-1.7, 1.7):
        F.box('post', (0.2, 0.24, 1.34), (x, 0, 0.67), w, bevel=0.02, rng=rng)
        F.box('brace', (0.5, 0.14, 0.11), (x * 0.86, -0.01, 1.12), w, bevel=0.012, rot=(0, 40 if x > 0 else -40, 0), rng=rng)
        F.box('strap', (0.23, 0.27, 0.07), (x, 0, 1.22), ir, bevel=0.005)
    F.box('lintel', (3.9, 0.3, 0.22), (0, 0, 1.43), w, bevel=0.025, rng=rng)
    for i in range(14):
        o = F.sphere('rock%d' % i, rng.uniform(0.1, 0.2), (-2.0 + i * 0.3 + rng.uniform(-.05, .05), 0.12, 1.6 + rng.uniform(-0.04, 0.08)), rock, scale=(1.2, 0.9, 0.7), segs=7)
        F.lumps(o, 0.05, scale=0.1, seed=i)

def crypt(rng):
    blocks, dr, ir = stone(), dressed(), iron(); dark = F.flat('dark', (0.008, 0.007, 0.006), rough=1.0)
    F.box('base', (1.9, 1.7, 0.14), (0, 0, 0.07), dr, bevel=0.025, rng=rng)
    F.box('body', (1.6, 1.4, 1.1), (0, 0, 0.69), blocks, bevel=0.03, rng=rng)
    F.box('cornice', (1.8, 1.6, 0.12), (0, 0, 1.3), dr, bevel=0.02, rng=rng)
    F.extrude('roof', [(-0.9, 0.0), (0.9, 0.0), (0.0, 0.46)], 1.56, (0, 0, 1.36), dr, plane='XZ', bevel=0.02, rng=rng)
    F.box('door', (0.52, 0.06, 0.82), (0, -0.71, 0.55), dark, bevel=0.0)
    for x in (-0.34, 0.34): F.cyl('col', 0.08, 0.9, (x, -0.74, 0.59), dr, verts=10, bevel=0.01, rng=rng)
    F.box('lintel', (0.86, 0.14, 0.14), (0, -0.74, 1.11), dr, bevel=0.015, rng=rng)
    for x in (-0.16, 0.0, 0.16): F.box('bar', (0.028, 0.028, 0.8), (x, -0.75, 0.54), ir, bevel=0.004)
    F.box('step', (0.8, 0.3, 0.08), (0, -0.98, 0.04), dr, bevel=0.015, rng=rng)

def ferry(rng):
    w = wood((1.9, 1.65, 1.3)); dk = wood((1.2, 0.95, 0.75)); ir = iron()
    for i in range(7): F.box('deck%d' % i, (1.9, 0.135, 0.07), (0, -0.43 + i * 0.143, 0.16), w, bevel=0.012, rng=rng)
    for y in (-0.55, 0.55): F.box('gunwale', (1.9, 0.09, 0.19), (0, y, 0.17), dk, bevel=0.018, rng=rng)
    for x in (-1.02, 1.02): F.box('ramp', (0.2, 1.14, 0.06), (x, 0, 0.13), dk, bevel=0.01, rot=(0, 18 if x > 0 else -18, 0), rng=rng)
    for x in (-0.85, -0.28, 0.28, 0.85):
        for y in (-0.55, 0.55): F.box('stanchion', (0.05, 0.05, 0.34), (x, y, 0.39), dk, bevel=0.008, rng=rng)
    for y in (-0.55, 0.55): F.box('rail', (1.78, 0.045, 0.045), (0, y, 0.55), w, bevel=0.008, rng=rng)
    F.cyl('winch', 0.05, 0.62, (0.6, 0.3, 0.46), dk, verts=10, rng=rng); F.cyl('cap', 0.07, 0.05, (0.6, 0.3, 0.8), ir, verts=10)

def bone_pile(rng):
    b = F.flat('bone', (0.62, 0.56, 0.42), rough=0.65); dark = F.flat('dark', (0.01, 0.008, 0.006), rough=1.0)
    def long(x, y, z, L, turn, tilt=90):
        F.cyl('shaft', 0.022, L, (x, y, z), b, verts=8, rot=(0, tilt, turn))
        for s in (-1, 1): F.sphere('knob', 0.037, (x + s * L / 2 * math.cos(math.radians(turn)), y + s * L / 2 * math.sin(math.radians(turn)), z), b, scale=(1, 1.25, .9), segs=8)
    long(-0.16, 0.05, 0.035, 0.34, 20); long(0.02, -0.14, 0.035, 0.3, -35); long(0.12, 0.12, 0.05, 0.26, 75); long(-0.05, -0.02, 0.085, 0.3, 140)
    for i in range(5): F.lathe('rib%d' % i, [(0.11 - i * 0.006, 0.0), (0.128 - i * 0.006, 0.0), (0.128 - i * 0.006, 0.02), (0.11 - i * 0.006, 0.02), (0.11 - i * 0.006, 0.0)], (-0.24 + i * 0.065, 0.16, 0.05), b, segs=14, rot=(0, 72, 15))
    F.sphere('skull', 0.1, (0.24, -0.06, 0.09), b, scale=(1, 0.92, 0.88), segs=16)
    F.box('jaw', (0.09, 0.1, 0.035), (0.24, -0.13, 0.025), b, bevel=0.012)
    for x in (0.208, 0.272): F.sphere('eye', 0.026, (x, -0.145, 0.095), dark, segs=8)

def beam(rng):
    w, ir = wood(), iron()
    F.box('low', (0.11, 0.11, 0.3), (-0.45, 0, 0.15), w, bevel=0.012, rng=rng)
    F.box('high', (0.11, 0.11, 0.56), (0.45, 0, 0.28), w, bevel=0.012, rng=rng)
    F.box('timber', (1.2, 0.14, 0.13), (0, 0, 0.5), w, bevel=0.018, rot=(0, -16, 0), rng=rng)
    for x in (-0.45, 0.45): F.box('band', (0.05, 0.155, 0.145), (x, 0, 0.5 + x * 0.287), ir, bevel=0.004, rot=(0, -16, 0))

def stage(rng):
    w = wood((1.9, 1.65, 1.3)); dk = wood((1.1, 0.9, 0.7))
    for i in range(8): F.box('board%d' % i, (0.99, 0.146, 0.05), (0, -0.52 + i * 0.149, 0.2), w, bevel=0.008, rng=rng)
    for y in (-0.57, 0.57): F.box('skirt', (0.99, 0.05, 0.17), (0, y, 0.09), dk, bevel=0.008, rng=rng)

def heap(rng):
    w, ir = wood(), iron(); sack = linen((0.66, 0.52, 0.32), 'sack'); rope = F.flat('tie', (0.12, 0.08, 0.04), rough=0.9)
    F.box('crate', (0.26, 0.26, 0.22), (-0.13, 0.03, 0.11), w, bevel=0.012, rot=(0, 0, 14), rng=rng)
    for z in (0.03, 0.2): F.box('band', (0.28, 0.28, 0.035), (-0.13, 0.03, z), ir, bevel=0.004, rot=(0, 0, 14))
    o = F.sphere('sack', 0.15, (0.13, -0.04, 0.115), sack, scale=(1, 0.95, 0.85), segs=18); F.lumps(o, 0.02, scale=0.08, seed=4)
    F.cyl('neck', 0.045, 0.08, (0.13, -0.04, 0.27), sack, verts=10, r_top=0.062, rng=rng)
    F.cyl('tie', 0.05, 0.022, (0.13, -0.04, 0.255), rope, verts=10)

PROPS = {'rm_lantern': lantern_post, 'rm_tower': ruin_tower, 'rm_dome': dome, 'rm_adit': adit, 'rm_crypt': crypt, 'rm_ferry': ferry,
         'rm_bones': bone_pile, 'rm_beam': beam, 'rm_stage': stage, 'rm_heap': heap,
         'rm_counter': counter, 'rm_snare': snare, 'rm_coal': coal, 'rm_bellows': bellows, 'rm_vat': vat, 'rm_drafting': drafting, 'rm_timber': timber, 'rm_spoil': spoil,
         'rm_gears': gears, 'rm_truss': truss, 'rm_stonework': stonework, 'rm_wall_a': wall, 'rm_wall_b': wall, 'rm_beacon': beacon,
         'rm_shrine': shrine, 'rm_monument': monument, 'rm_boundary': boundary_stone, 'rm_ore_bin': ore_bin, 'rm_mugs': mugs, 'rm_scales': scales,
         'rm_map': wall_map, 'rm_tally': tally_board, 'rm_rope': rope_coil, 'rm_hooks': meat_hooks, 'rm_packs': packs}
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for n, (name, fn) in enumerate(PROPS.items()):
    if only and name not in only: continue
    rng = F.begin(name, os.path.join(ROOT, 'work', 'realm', 'glb'), seed=11 + n, max_tex=512)
    fn(rng)
    F.bake('worn')
    F.export(name)
