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

PROPS = {'rm_shrine': shrine, 'rm_monument': monument, 'rm_boundary': boundary_stone, 'rm_ore_bin': ore_bin, 'rm_mugs': mugs, 'rm_scales': scales,
         'rm_map': wall_map, 'rm_tally': tally_board, 'rm_rope': rope_coil, 'rm_hooks': meat_hooks, 'rm_packs': packs}
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for n, (name, fn) in enumerate(PROPS.items()):
    if only and name not in only: continue
    rng = F.begin(name, os.path.join(ROOT, 'work', 'realm', 'glb'), seed=11 + n, max_tex=512)
    fn(rng)
    F.bake('worn')
    F.export(name)
