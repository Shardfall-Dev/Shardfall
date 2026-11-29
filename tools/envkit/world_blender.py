"""Shardfall world kit (world-v1): trees, stumps and cliff rock for the whole map, built with bpy and rendered with the
game camera by tools/envkit/kit_blender.py (same scene, light, scale and pixel treatment as the Mynoc kit).

    work/bpyenv/bin/python tools/envkit/world_blender.py --out work/envkit/world-v1/raw --samples 32 [--only id,id]
    python3 tools/envkit/kit_pack.py --kit world-v1 --raw work/envkit/world-v1/raw

Trees are anchored at the trunk foot; cliffs at the tile's top vertex (like ground), one piece per neighbour mask:
cliff_w_<m>_<v>, m = 4 bits (1 N, 2 E, 4 S, 8 W) set where the neighbour is cliff too, so shared faces are left out and
the rock surface meets its neighbour without a seam. Ludo textures, when present, replace the procedural rock
(assets/art/envkit/world-v1/ludo/tex_cliff.webp) and paint-overs replace tree renders (kit_pack OVERRIDES).
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_blender as KB
import bmesh
from mathutils import Matrix, Vector, noise

hexcol, cyl, blob, clump, box = KB.hexcol, KB.cyl, KB.blob, KB.clump, KB.box

# ---------------------------------------------------------------- trees
def roots(rnd, r, col, n=5):
    for k in range(n):
        a = k / n * math.tau + rnd.uniform(-.3, .3); cyl(math.cos(a) * r * .8, math.sin(a) * r * .8, 0, .18, r * .55, col, seg=6, r1=r * .2)

def limb(x, y, z, l, a, tilt, r, col):
    rx, ry = math.sin(a) * tilt, math.cos(a) * tilt
    box(x - r, y - r, z, x + r, y + r, z + l, col, rx=rx, ry=ry, pivot=(x, y, z))
    R = Matrix.Rotation(math.radians(rx), 3, 'X') @ Matrix.Rotation(math.radians(-ry), 3, 'Y'); e = R @ Vector((0, 0, l))   # same rotation as box()
    return x + e.x, y - e.y, z + e.z

def tree_pine(seed, H=6.2):
    """Scots pine: tall straight trunk, orange-brown above, a few flat umbrella clumps high up"""
    rnd = random.Random(seed); bark, up = hexcol('#5a3f2c'), hexcol('#9a5a34')
    cyl(0, 0, 0, H * .55, .17, bark, seg=10, r1=.12); cyl(0, 0, H * .55, H * .92, .12, up, seg=8, r1=.05); roots(rnd, .17, bark)
    cols = ['#2c4a2c', '#3b5e34', '#4e7440', '#668a4c']
    for i in range(rnd.randint(4, 6)):
        a = rnd.random() * math.tau; z0 = H * rnd.uniform(.55, .85); l = rnd.uniform(.7, 1.3)
        ex, ey, ez = limb(0, 0, z0, l, a, rnd.uniform(55, 75), .045, up)
        clump(ex, ey, ez + .1, rnd.uniform(.45, .65), cols, rnd, n=12, squash=.45, small=.4)
    clump(0, 0, H * .95, .7, cols, rnd, n=14, squash=.5, small=.4)

def tree_oak(seed, H=4.6, R=1.9):
    """broad oak: short thick trunk forking low, a wide domed crown of many clumps"""
    rnd = random.Random(seed); bark = hexcol('#5e5040')
    cyl(0, 0, 0, 1.6, .32, bark, seg=12, r1=.24); roots(rnd, .32, bark, 6)
    cols = ['#2e4a24', '#3e6230', '#527a3a', '#6c9448']
    for i in range(5):
        a = i / 5 * math.tau + rnd.uniform(-.3, .3); ex, ey, ez = limb(0, 0, 1.4, rnd.uniform(1.2, 1.8), a, rnd.uniform(35, 55), .1, bark)
        clump(ex, ey, ez + .2, rnd.uniform(.75, 1.0), cols, rnd, n=16, squash=.75, small=.38)
    clump(0, 0, H - .2, 1.15, cols, rnd, n=20, squash=.7, small=.36)

def tree_birch(seed, autumn=False, H=5.4):
    """silver birch: slender white trunk with dark marks, a light narrow crown"""
    rnd = random.Random(seed); white, dark = hexcol('#d8d4c8'), hexcol('#2e2a26')
    cyl(0, 0, 0, H * .9, .1, white, seg=8, r1=.04)
    for i in range(9): z = .3 + i * H * .085; box(-.105, -.105, z, .105, .105, z + .05, dark)
    cols = ['#a8642a', '#c8862e', '#e0a43c', '#f0c45a'] if autumn else ['#3a5e2a', '#4e7834', '#6a9442', '#8ab456']
    for i in range(7):
        a = rnd.random() * math.tau; z0 = H * rnd.uniform(.4, .8); ex, ey, ez = limb(0, 0, z0, rnd.uniform(.5, .9), a, rnd.uniform(30, 50), .03, white)
        clump(ex, ey, ez, rnd.uniform(.35, .5), cols, rnd, n=10, squash=.9, small=.4)
    clump(0, 0, H * .92, .5, cols, rnd, n=10, squash=1.0, small=.4)

def tree_beech(seed, H=5.0):
    """beech: smooth grey trunk, tall dense oval crown"""
    rnd = random.Random(seed); bark = hexcol('#8a8780')
    cyl(0, 0, 0, 2.2, .24, bark, seg=12, r1=.17); roots(rnd, .24, bark)
    cols = ['#2a4a26', '#3a6430', '#4e8038', '#6a9c46']
    for k in range(9):
        a = k / 9 * math.tau * 2; z = 2.4 + k * .3; d = 1.0 - abs(k - 4) * .13
        clump(math.cos(a) * d, math.sin(a) * d, z, .8, cols, rnd, n=14, squash=.85, small=.38)
    clump(0, 0, H, .8, cols, rnd, n=12)

def tree_spruce(seed, H=6.8):
    """Norway spruce: dark narrow cone of drooping tiers, a spire on top"""
    rnd = random.Random(seed); bark = hexcol('#4a3828')
    cyl(0, 0, 0, H * .88, .16, bark, seg=8, r1=.03)
    cols = ['#1e3424', '#284430', '#34563a', '#466a46']
    tiers = 9
    for i in range(tiers):
        z = .8 + i * (H - 1.0) / tiers; rr = 1.35 * (1 - i / (tiers + .5)) + .12; n = max(3, int(7 * rr))
        for j in range(n):
            a = j / n * math.tau + i * .5 + rnd.uniform(-.2, .2); d = rr * rnd.uniform(.45, .8)
            clump(math.cos(a) * d, math.sin(a) * d, z - d * .3, rnd.uniform(.28, .38) * (.7 + rr * .3), cols, rnd, n=8, squash=.5)
        clump(0, 0, z + .05, .3 * (.6 + rr * .4), cols, rnd, n=6, squash=.6)
    clump(0, 0, H + .1, .14, cols, rnd, n=5)

def tree_willow(seed, H=4.2):
    """crack willow: leaning thick trunk, a ragged crown with drooping hanging curtains"""
    rnd = random.Random(seed); bark = hexcol('#5a5444')
    cyl(0, 0, 0, 1.4, .3, bark, seg=10, r1=.22); roots(rnd, .3, bark, 6)
    cols = ['#4a5a30', '#5e7038', '#748844', '#94a45a']
    for i in range(6):
        a = i / 6 * math.tau + rnd.uniform(-.3, .3); ex, ey, ez = limb(0, 0, 1.2, rnd.uniform(1.4, 2.0), a, rnd.uniform(30, 50), .07, bark)
        clump(ex, ey, ez, rnd.uniform(.6, .8), cols, rnd, n=12, squash=.6, small=.38)
        for k in range(4):   # hanging curtains
            hx, hy = ex + rnd.uniform(-.5, .5), ey + rnd.uniform(-.5, .5)
            blob(hx, hy, ez - .7, .32, hexcol(rnd.choice(cols[1:]), .06, rnd), rnd=rnd, sub=1, squash=2.2, jitter=.2)
    clump(0, 0, H, .8, cols, rnd, n=12, squash=.6)

def tree_alder(seed, H=4.8):
    """alder: a straight dark trunk, a dark green rounded crown in loose lumps, catkins"""
    rnd = random.Random(seed); bark = hexcol('#3e3a34')
    cyl(0, 0, 0, H * .85, .15, bark, seg=8, r1=.05)
    cols = ['#223a22', '#2e4c2a', '#3e6034', '#527442']
    for i in range(8):
        a = rnd.random() * math.tau; z = H * rnd.uniform(.45, .9); d = rnd.uniform(.4, .9)
        clump(math.cos(a) * d, math.sin(a) * d, z, rnd.uniform(.45, .6), cols, rnd, n=11, squash=.8, small=.4)

def tree_snag(seed, H=4.4):
    """dead snag: grey broken trunk, a few bare crooked limbs"""
    rnd = random.Random(seed); bark = hexcol('#77706a')
    cyl(0, 0, 0, H, .2, bark, seg=8, r1=.07); roots(rnd, .2, bark)
    for i in range(5):
        a = rnd.random() * math.tau; z = H * rnd.uniform(.35, .85)
        ex, ey, ez = limb(0, 0, z, rnd.uniform(.6, 1.3), a, rnd.uniform(40, 70), .05, bark)
        limb(ex, ey, ez, rnd.uniform(.3, .6), a + rnd.uniform(-1, 1), rnd.uniform(20, 50), .03, bark)

def stump(seed):
    rnd = random.Random(seed); bark = hexcol('#5e4a38')
    cyl(0, 0, 0, .42, .28, bark, seg=12, r1=.25); roots(rnd, .28, bark, 5)
    cyl(0, 0, .42, .44, .24, hexcol('#c8a878'), seg=12)

# ---------------------------------------------------------------- cliffs
CLIFF_H = 1.35
def cliff(mask, v):
    CH = CLIFF_H if v == 1 else CLIFF_H + .3      # variant 2 stands a little taller so a mass of tiles has a ragged skyline and faces
    """one tile of cliff rock: a block subdivided and displaced by 3D noise on its exposed faces; edges shared with
    another cliff tile stay flat and full height so neighbours join; strata ledges in the face"""
    seed = Vector((v * 17.3, mask * 3.1, 0)); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
    nb = [(mask >> i) & 1 for i in range(4)]   # N E S W
    for vt in bm.verts:
        x, y, z = vt.co.x + .5, -vt.co.y + .5, (vt.co.z + .5) * CH        # game coordinates in the tile
        # exposed sides: push in/out by noise, tapered to 0 at a side shared with a cliff neighbour
        p = Vector((x * 2.6, y * 2.6, z * 2.2)) + seed; n = noise.noise(p) * .5 + noise.noise(p * 2.7) * .3 + noise.noise(p * 6.1) * .12
        strata = math.sin(z * 9.0 + noise.noise(p * .7) * 2) * .035
        dx = dy = 0.0
        if x < .01 and not nb[3]: dx = -(n + strata) * .3 - .03
        if x > .99 and not nb[1]: dx = (n + strata) * .3 + .03
        if y < .01 and not nb[0]: dy = -(n + strata) * .3 - .03
        if y > .99 and not nb[2]: dy = (n + strata) * .3 + .03
        # keep the corners of shared sides on the grid line
        if (x < .01 and nb[3]) or (x > .99 and nb[1]): dy *= 0
        if (y < .01 and nb[0]) or (y > .99 and nb[2]): dx *= 0
        dz = 0.0
        if z > CH - .01:
            edge = min(x if not nb[3] else 1, 1 - x if not nb[1] else 1, y if not nb[0] else 1, 1 - y if not nb[2] else 1)
            inner = min(x, 1 - x, y, 1 - y)
            dz = noise.noise(p * 1.4) * .05 * min(1, edge * 4) - max(0, .25 - edge) * .5   # flat where it meets a neighbour
            # relief on the rock top so a mass of cliff tiles reads as raised rock, not a flat plateau: a low bump that is zero on
            # every tile edge (neighbours join level) and a little taller where the noise is high
            dz += (noise.noise(p * .9 + Vector((5, 5, 5))) * .5 + .55) * .24 * min(1, inner * 4.5) * min(1, inner * 4.5)
        if z < .01: dx *= .3; dy *= .3
        vt.co.x = (x + dx) - .5; vt.co.y = -((y + dy) - .5); vt.co.z = z + dz
    bmesh.ops.translate(bm, vec=Vector((.5, -.5, 0)), verts=bm.verts)
    tex = KB.has_tex('cliff')
    o = KB._obj(bm, 'cliff', (1, 1, 1, 1) if tex else hexcol('#7c7468'), KB.mat_tex('cliff', rough=.95, bump=.8, period=1.0) if tex else KB.mat_color(rough=.95, noise=.35))
    # scree at the foot of exposed faces
    rnd = random.Random(mask * 31 + v)
    for side, (fx, fy) in enumerate([(None, -.05), (1.05, None), (None, 1.05), (-.05, None)]):
        if nb[side]: continue
        for k in range(3):
            t = rnd.uniform(.15, .85); x = fx if fx is not None else t; y = fy if fy is not None else t
            blob(x, y, .05, rnd.uniform(.06, .12), hexcol(rnd.choice(['#8a8276', '#6e675e', '#7c7468'])), rnd=rnd, sub=1, squash=.6, jitter=.3)
    return o

# ---------------------------------------------------------------- the kit
TREES = {   # id: (builder, canvas W, H, anchor x, y)
    'tree_wpine_a': (lambda: tree_pine(101), 150, 330, 75, 306), 'tree_wpine_b': (lambda: tree_pine(102, 5.4), 150, 300, 75, 276),
    'tree_woak_a': (lambda: tree_oak(111), 220, 270, 110, 244), 'tree_woak_b': (lambda: tree_oak(112, 4.2, 1.7), 220, 260, 110, 234),
    'tree_wbirch_a': (lambda: tree_birch(121), 130, 280, 65, 256), 'tree_wbirch_b': (lambda: tree_birch(122, True), 130, 280, 65, 256),
    'tree_wbeech': (lambda: tree_beech(131), 190, 300, 95, 274), 'tree_wspruce': (lambda: tree_spruce(141), 150, 360, 75, 334),
    'tree_wwillow': (lambda: tree_willow(151), 230, 250, 115, 222), 'tree_walder': (lambda: tree_alder(161), 150, 280, 75, 256),
    'tree_wsnag': (lambda: tree_snag(171), 140, 250, 70, 228), 'stump_w': (lambda: stump(181), 56, 48, 28, 32),
}

TREE_SCALE = 0.74   # trees read at about 2.5x a person's height, like the Saltmarsh kit
def scaled(fn, k=TREE_SCALE):
    def run():
        fn()
        for o in KB.bpy.context.scene.objects:
            if o.type == 'MESH': o.scale = o.scale * k; o.location = o.location * k
    return run

def kit_world_v1():
    KB.TEXTURES['cliff'] = os.path.join(KB.TEXDIR, 'world-v1', 'ludo', 'tex_cliff.webp')
    K = {pid: (fn, W, H, ax, ay, 'stump' if pid.startswith('stump') else 'tree') for pid, (fn, W, H, ax, ay) in TREES.items()}
    for pid in K: fn, W, H, ax, ay, _ = K[pid]; K[pid] = (scaled(fn), W + 300, H + 20, ax, ay, 'tree')   # room on the right for the cast shadow
    for m in range(16):
        for v in (1, 2): K[f'cliff_w_{m}_{v}'] = (lambda m=m, v=v: cliff(m, v), 84, 130, 42, 80, 'wall')
    return K

KB.KITS['world-v1'] = kit_world_v1
if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if '--kit' not in argv: argv = ['--kit', 'world-v1'] + argv
    KB.main(argv)
