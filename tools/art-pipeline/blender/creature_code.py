"""Creatures built from code (no model, no Ludo): the wreck crab, ash wisp, bell sentinel and mimic.

    blender -b --factory-startup -P tools/art-pipeline/blender/creature_code.py -- --id wisp --out <abs>/work/render_out/wisp
    python tools/art-pipeline/bestiary_pack.py work/render_out/wisp --out assets/bestiary/v1.4.0

Every frame is rebuilt from a pose and rendered in the eight directions with the creature camera of
tools/sprites3d/sf_render.py (160 px cell, feet at 80,137, 40 px per metre, 30 degrees, sun from the top left). The
creature faces -Y at direction S. Writes the frame folders and the render.json bestiary_pack.py reads.
"""
import argparse, json, math, os, random, sys
import bpy, bmesh
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'sprites3d'))
import sf_render  # noqa: E402

FRAMES = {'Idle': 6, 'Walk': 8, 'Attack': 8, 'Hit': 4, 'Death': 8}
MATS = {}


def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c]


def mat(col, col2=None, scale=9.0, rough=0.85, spec=0.2, emit=0.0, alpha=1.0):
    """a flat colour, or two colours mottled by noise in object space"""
    key = (col, col2, scale, rough, spec, emit, alpha)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('m'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links
    b = N['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Base Color'].default_value = (*lin(col), 1)
    if col2:
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 4
        rm = N.new('ShaderNodeMapRange'); rm.inputs['From Min'].default_value = 0.42; rm.inputs['From Max'].default_value = 0.58
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*lin(col), 1); mx.inputs[7].default_value = (*lin(col2), 1)
        L.new(tc.outputs['Object'], nz.inputs['Vector']); L.new(nz.outputs['Fac'], rm.inputs['Value']); L.new(rm.outputs['Result'], mx.inputs['Factor']); L.new(mx.outputs[2], b.inputs['Base Color'])
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(col), 1); b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'surface_render_method'): m.surface_render_method = 'BLENDED'
        if hasattr(m, 'use_transparency_overlap'): m.use_transparency_overlap = False
    MATS[key] = m; return m


class Body:
    """the meshes of one posed frame, all children of one turntable"""

    def __init__(self, sc, table):
        self.sc, self.table, self.objs = sc, table, []

    def add(self, bm, m, smooth=True):
        me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(m)
        for p in me.polygons: p.use_smooth = smooth
        o = bpy.data.objects.new('p', me); self.sc.collection.objects.link(o); o.parent = self.table; self.objs.append(o); return o

    def ball(self, c, r, m, scale=(1, 1, 1), rot=None, sub=3, lumpy=0.0, seed=0, smooth=True, floor=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        for v in bm.verts:
            if lumpy: v.co *= 1 + noise.noise(v.co * (3.2 / r) + Vector((seed, 0, 0))) * lumpy
            v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
            if rot: v.co = rot @ v.co
            v.co += Vector(c)
            if floor is not None and v.co.z < floor: v.co.z = floor
        return self.add(bm, m, smooth)

    def limb(self, p, q, r0, r1, m, seg=8):
        a, b = Vector(p), Vector(q); d = b - a
        if d.length < 1e-4: return
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=max(r1, 0.002), depth=d.length)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(a + d / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=bm.verts)
        return self.add(bm, m)

    def clear(self):
        for o in self.objs:
            me = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(me)
        self.objs = []


def knee(a, b, l1, l2, out):
    """the middle joint of a two-bone limb from a to b, bent toward `out`"""
    a, b, out = Vector(a), Vector(b), Vector(out).normalized()
    d = b - a; n = min(d.length, l1 + l2 - 1e-3); u = d.normalized()
    x = (l1 * l1 - l2 * l2 + n * n) / (2 * n); h = math.sqrt(max(l1 * l1 - x * x, 0))
    w = out - u * out.dot(u); w = w.normalized() if w.length > 1e-4 else Vector((0, 0, 1))
    return a + u * x + w * h


def ease(t): return t * t * (3 - 2 * t)


def keys(t, pts):
    """piecewise-linear value of [(t, v), ...] at t"""
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1: return v0 + (v1 - v0) * ease(max(0.0, min(1.0, (t - t0) / ((t1 - t0) or 1))))
    return pts[-1][1]


# ------------------------------------------------------------------ wreck crab
def wreckcrab(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    shell = mat('#b4502c', '#7e3320', 11, rough=0.55, spec=0.35); dark = mat('#7a3020', '#54201a', 16, rough=0.6); pale = mat('#e0b48a', '#c48a66', 18)
    barn = mat('#cfc9b4', '#98947f', 40); weed = mat('#3f6b3a', '#2c4f2c', 30); wood = mat('#6a4a2e', '#46301e', 30); iron = mat('#4a4d52', '#6a4a36', 25, rough=0.5)
    black = mat('#100c0a'); eye = mat('#f2d36a', emit=0.6)
    lift, lunge, snap, over, sprawl = 0.19, 0.0, [0.25, 0.3], 0.0, 0.0
    up = [0.0, 0.0]
    if act == 'Idle': lift += 0.012 * math.sin(ph); snap = [0.2 + 0.2 * max(0, math.sin(ph)), 0.2 + 0.2 * max(0, math.sin(ph + 2.4))]; up = [0.02 * math.sin(ph), 0.02 * math.sin(ph + 1.5)]
    if act == 'Walk': lift += 0.02 * abs(math.sin(ph * 2))
    if act == 'Attack':
        up = [keys(t, [(0, 0), (.3, .26), (.55, -.02), (1, 0)]), keys(t, [(0, 0), (.3, .2), (.6, 0), (1, 0)])]
        lunge = keys(t, [(0, 0), (.3, -.05), (.52, .16), (.72, .12), (1, 0)]); g = keys(t, [(0, .3), (.3, 1.0), (.52, .9), (.62, .02), (1, .25)]); snap = [g, g]
    if act == 'Hit': lunge = keys(t, [(0, -.03), (.4, -.11), (1, 0)]); lift += keys(t, [(0, 0), (.4, -.05), (1, 0)]); up = [0.1, 0.1]
    if act == 'Death':
        over = keys(t, [(0, 0), (.2, 12), (.6, 185), (.8, 176), (1, 180)]); lift = keys(t, [(0, .19), (.3, .36), (.62, .17), (1, .16)])
        sprawl = ease(t); snap = [0.7, 0.5]
    roll = Matrix.Rotation(math.radians(over), 3, 'Y')
    base = Vector((0, -lunge, lift))

    def R(x, y, z):
        p = roll @ Vector((x, y, z)) + base; p.z = max(p.z, 0.012); return p
    B.ball(R(0, 0, 0.02), 0.27, shell, (1.28, 0.95, 0.56), roll, sub=4, lumpy=0.07, floor=0.012)
    B.ball(R(0, 0.0, -0.045), 0.24, pale, (1.15, 0.9, 0.42), roll, floor=0.012)
    for k in range(9):     # the toothed front and sides of the shell
        a = math.radians(-200 + k * 27.5)
        p = (math.cos(a) * 0.335, math.sin(a) * 0.245, 0.02)
        B.limb(R(*p), R(p[0] * 1.2, p[1] * 1.22, 0.035), 0.04, 0.004, dark, 5)
    rnd = random.Random(31)
    for k in range(17):    # barnacles
        x, y = rnd.uniform(-.24, .24), rnd.uniform(-.06, .2)
        z = 0.02 + 0.151 * math.sqrt(max(0.05, 1 - (x / 0.35) ** 2 - (y / 0.26) ** 2))
        r = rnd.uniform(.018, .042)
        B.limb(R(x, y, z - .02), R(x, y, z + r), r, r * .55, barn, 7); B.ball(R(x, y, z + r), r * .34, black, sub=1)
    for k in range(5):     # weed and the wreck it wears: a split plank and a bent iron strap
        x = -0.2 + k * 0.045
        B.limb(R(x, 0.16, 0.12), R(x - 0.08 - k * .01, 0.3 + (k % 2) * .05, -0.02 - k * .012), 0.017, 0.004, weed, 5)
    B.limb(R(-0.06, 0.04, 0.16), R(0.27, 0.22, 0.25), 0.045, 0.036, wood, 4)
    B.limb(R(0.02, 0.19, 0.17), R(0.23, -0.02, 0.19), 0.017, 0.017, iron, 5); B.ball(R(0.23, -0.02, 0.19), 0.024, iron, sub=1)
    for s in (-1, 1):      # eyes on stalks
        a, b = R(s * 0.075, -0.22, 0.07), R(s * 0.095, -0.27, 0.165 - (0.06 if act == 'Hit' else 0))
        B.limb(a, b, 0.024, 0.019, shell); B.ball(b, 0.036, black if (act == 'Death' and t > .5) else eye, sub=2)
        if not (act == 'Death' and t > .5): B.ball(b + Vector((0, -0.027, 0.004)), 0.016, black, sub=1)
    for j, s in enumerate((-1, 1)):      # claws, the right one heavier
        big = 1.22 if s > 0 else 0.95
        sh = R(s * 0.22, -0.17, -0.01)
        tip = R(s * (0.33 - lunge * 0.3), -0.38 - lunge * 0.4, 0.015 + up[j]) if not sprawl else R(s * (0.33 + .08 * sprawl), -0.38, -0.02 - .06 * sprawl)
        el = knee(sh, tip, 0.17, 0.17, (s, 0.1, 0.55))
        B.limb(sh, el, 0.055, 0.047, shell); B.ball(el, 0.054, dark, sub=2); B.limb(el, tip, 0.052, 0.07 * big, shell)
        B.ball(tip + Vector((0, -0.03, 0)), 0.095 * big, shell, (0.85, 1.2, 0.7), sub=3, lumpy=0.06, seed=j, floor=0.012)
        for sign, m in ((1, shell), (-1, pale)):
            open_ = snap[j] * 0.085 * sign + 0.022 * sign
            mid = tip + Vector((-s * 0.01, -0.125 * big, open_ * 1.1)); end = tip + Vector((-s * 0.045 * big, -0.2 * big, open_ * 0.35))
            mid.z = max(mid.z, 0.014); end.z = max(end.z, 0.012)
            B.limb(tip + Vector((0, -0.06 * big, open_ * .5)), mid, 0.047 * big, 0.032 * big, m, 7); B.limb(mid, end, 0.032 * big, 0.003, dark, 7)
    for s in (-1, 1):      # four walking legs a side
        for k in range(4):
            y = -0.07 + k * 0.078
            hip = R(s * 0.25, y, -0.03)
            off = k * math.pi * 0.5 + (0 if s > 0 else math.pi)
            dx = dz = 0.0
            if act == 'Walk': dx = math.cos(ph + off) * 0.055; dz = max(0, math.sin(ph + off)) * 0.085
            foot = Vector((s * (0.52 - k * 0.012) + dx, -lunge * 0.5 - 0.09 + k * 0.125, 0.012 + dz))
            out = (s * 0.3, 0, 1)
            if sprawl:     # on its back the legs fold over the belly
                curl = Vector((s * (0.30 - 0.04 * k), -0.1 + k * 0.1, lift + 0.2 - 0.03 * k))
                foot = foot.lerp(curl, max(0, sprawl * 1.25 - 0.25)); out = (s, 0, 0.4)
            j = knee(hip, foot, 0.2, 0.22, out)
            B.limb(hip, j, 0.042, 0.033, shell); B.ball(j, 0.035, dark, sub=2); B.limb(j, foot, 0.033, 0.006, dark, 7)


# ------------------------------------------------------------------ helpers of the last three
def quad(B, pts, m, smooth=False):
    bm = bmesh.new(); vs = [bm.verts.new(Vector(p)) for p in pts]; bm.faces.new(vs)
    return B.add(bm, m, smooth)


def box(B, c, size, m, rot=None, bevel=0.012):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
    for v in bm.verts:
        if rot: v.co = rot @ v.co
        v.co += Vector(c); v.co.z = max(v.co.z, 0.006)
    return B.add(bm, m, False)


def rock(B, c, r, m, scale=(1, 1, 1), rot=None, seed=0):
    return B.ball(c, r, m, scale, rot, sub=2, lumpy=0.28, seed=seed, smooth=False, floor=0.01)


def rx(deg): return Matrix.Rotation(math.radians(deg), 3, 'X')
def ry(deg): return Matrix.Rotation(math.radians(deg), 3, 'Y')


# ------------------------------------------------------------------ ash wisp
def wisp(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    core = mat('#ffe9a0', emit=1.4); mid = mat('#ff9a2c', emit=1.2); outer = mat('#e0521a', emit=1.0); soot = mat('#4a4440', '#2c2826', 30); ash = mat('#8c847c', '#5e5752', 30); black = mat('#2a0c04'); ember = mat('#ff7a20', emit=1.6)
    h, r, lunge, die, flare = 0.62, 1.0, 0.0, 0.0, 1.0
    if act == 'Idle': h += 0.05 * math.sin(ph)
    if act == 'Walk': h += 0.05 * math.sin(ph); lunge = 0.03
    if act == 'Attack':
        lunge = keys(t, [(0, 0), (.3, -.14), (.55, .38), (.75, .2), (1, 0)]); r = keys(t, [(0, 1), (.3, 1.3), (.55, .85), (1, 1)]); flare = keys(t, [(0, 1), (.3, 1.6), (.55, 1.2), (1, 1)])
    if act == 'Hit': lunge = keys(t, [(0, -.06), (.4, -.2), (1, 0)]); r = keys(t, [(0, .9), (.4, .7), (1, 1)]); flare = 0.6
    if act == 'Death':
        die = t; h = keys(t, [(0, .62), (.2, .74), (.65, .2), (1, .12)]); r = keys(t, [(0, 1), (.2, 1.25), (.65, .5), (1, 0)]); flare = keys(t, [(0, 1.3), (.6, .4), (1, 0)])
    c = Vector((0, -lunge, h))
    back = Vector((0, lunge * 1.5 + (0.12 if act == 'Walk' else 0), 0))
    if r > 0.05:
        B.ball(c, 0.2 * r, outer, (1, 1, 1.05), sub=3, lumpy=0.18, seed=i % 6, floor=0.02)
        B.ball(c + Vector((0, -0.075 * r, 0.015)), 0.155 * r, mid, (1, 1, 1.05), sub=3, lumpy=0.1, seed=(i + 2) % 6)
        B.ball(c + Vector((0, -0.165 * r, -0.03)), 0.08 * r, core, (1, .8, 1.05), sub=2)
        for k in range(7):               # tongues of flame
            a = math.tau * k / 7 + 0.3
            base = c + Vector((math.cos(a) * 0.13 * r, math.sin(a) * 0.1 * r, 0.08 * r))
            lick = (0.16 + 0.09 * math.sin(ph * 1 + k * 2.1)) * flare
            tip = base + Vector((math.cos(a) * 0.05 + 0.03 * math.sin(ph + k), math.sin(a) * 0.04, lick)) + back * (0.6 + k % 3 * .2)
            B.limb(base, tip, 0.075 * r, 0.004, outer if k % 2 else mid, 6)
        B.limb(c + Vector((0, 0.02, 0.14 * r)), c + Vector((0.02 * math.sin(ph), 0.02, 0.14 * r + 0.24 * flare)) + back, 0.1 * r, 0.004, mid, 7)
        if not (act == 'Death' and t > 0.4):
            for q in (-1, 1): B.ball(c + Vector((q * 0.07 * r, -0.2 * r, 0.05 * r)), 0.036 * r, black, (0.85, .6, 1.3), sub=2)
    rnd = random.Random(17)
    for k in range(9):                   # flakes of ash turning around it
        a = math.tau * k / 9 + ph * (1 if k % 2 else -1) / 9 * 2
        d = 0.3 + 0.06 * (k % 3); z = h - 0.1 + rnd.uniform(-.14, .2)
        if die: z = max(0.02, z * (1 - ease(die)) + 0.02); d *= 1 + 0.5 * die
        rock(B, (math.cos(a) * d, math.sin(a) * d * 0.8 - lunge * 0.6, z), rnd.uniform(.022, .04), ash if k % 3 else soot, (1.2, 1, 0.5), rx(k * 40 + i * 20), seed=k)
    for k in range(6):                   # embers and ash sifting down to the ground
        d = ((i / n) + k / 6) % 1.0
        z = (h - 0.17) * (1 - d)
        B.ball((math.sin(k * 2.3 + d * 3) * 0.07, math.cos(k * 1.7) * 0.06 - lunge * (1 - d), max(0.015, z)), 0.03 * (1 - 0.45 * d) * max(0.0, 1 - die), ember if d < .5 else ash, sub=1)
    for k in range(12):                  # the little ring of ash under it, a heap when it dies
        a = math.tau * k / 12; d = rnd.uniform(.05, .2) * (1 + 0.6 * die)
        rock(B, (math.cos(a) * d, math.sin(a) * d, 0.012), 0.025 + 0.05 * ease(die) * rnd.uniform(.6, 1.2), ash if k % 2 else soot, (1.3, 1.3, 0.45), None, seed=30 + k)
    if die:
        rock(B, (0, 0, 0.04), 0.03 + 0.15 * ease(die), soot, (1.25, 1.25, 0.55), None, seed=9)
        for k in range(5):
            a = k * 1.4
            B.ball((math.cos(a) * 0.1, math.sin(a) * 0.09, 0.05 + 0.07 * ease(die)), 0.022 * ease(die), ember, sub=1)


# ------------------------------------------------------------------ bell sentinel
def sentinel(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    bronze = mat('#b08a3e', '#7c602c', 9, rough=0.45, spec=0.5); verd = mat('#5f8a70', '#4a6e58', 18); stone = mat('#8d8a80', '#6a675f', 11); stone_d = mat('#65625a', '#4a4842', 13)
    iron = mat('#54565c', '#3c3e44', 25, rough=0.5); glow = mat('#ffc44a', emit=2.0); black = mat('#15100a')
    bob, lean, step, fall, ring = 0.0, 0.0, 0.0, 0.0, 0.0
    hands = [Vector((-0.56, -0.08, 0.66)), Vector((0.56, -0.08, 0.66))]
    if act == 'Idle': bob = 0.012 * math.sin(ph); ring = 2.5 * math.sin(ph)
    if act == 'Walk': step = 1.0; bob = 0.035 * abs(math.cos(ph)) - 0.018; ring = 6 * math.sin(ph); hands = [hands[0] + Vector((0, .13 * math.cos(ph), 0)), hands[1] + Vector((0, -.13 * math.cos(ph), 0))]
    if act == 'Attack':
        hands[1] = Vector((keys(t, [(0, .56), (.3, .5), (.55, .2), (1, .56)]), keys(t, [(0, -.08), (.3, .12), (.55, -.72), (.75, -.64), (1, -.08)]), keys(t, [(0, .66), (.3, 1.82), (.55, .36), (.75, .4), (1, .66)])))
        lean = keys(t, [(0, 0), (.3, -10), (.55, 24), (.75, 18), (1, 0)]); ring = keys(t, [(0, 0), (.3, -8), (.55, 12), (1, 0)])
    if act == 'Hit': lean = keys(t, [(0, -4), (.4, -15), (1, 0)]); ring = keys(t, [(0, 10), (.3, -12), (.6, 8), (1, 0)])
    if act == 'Death': fall = t
    u = ease(min(1.0, fall / 0.75)); g = min(1.0, fall / 0.7) ** 2

    def W(p):
        p = Vector(p)
        if p.z > 0.62: p = rx(lean) @ (p - Vector((0, 0, 0.62))) + Vector((0, 0, 0.62))
        p.z += bob; return p

    def drop(p, rest):
        p = W(p); r = Vector(rest)
        return Vector((p.x + (r.x - p.x) * u, p.y + (r.y - p.y) * u, p.z + (r.z - p.z) * g))

    # the bell: lathe profile, mouth down; it topples onto its side when the sentinel dies
    centre = drop((0, 0, 1.1), (0.06, -0.12, 0.34))
    rot = ry(96 * u) @ rx(lean + ring) if fall else rx(lean + ring)
    prof = [(0.40, -0.40), (0.415, -0.35), (0.34, -0.27), (0.29, -0.08), (0.265, 0.12), (0.23, 0.26), (0.15, 0.34), (0.02, 0.37)]
    bm = bmesh.new(); vs = []; seg = 28
    for pr, pz in prof:
        vs.append([bm.verts.new(centre + rot @ Vector((math.cos(math.tau * k / seg) * pr, math.sin(math.tau * k / seg) * pr, pz))) for k in range(seg)])
    for a in range(len(prof) - 1):
        for k in range(seg): bm.faces.new((vs[a][k], vs[a][(k + 1) % seg], vs[a + 1][(k + 1) % seg], vs[a + 1][k]))
    for v in bm.verts: v.co.z = max(v.co.z, 0.012)
    B.add(bm, bronze)

    def on(a, pr, pz):
        q = centre + rot @ Vector((math.cos(a) * pr, math.sin(a) * pr, pz)); q.z = max(q.z, 0.02); return q
    for pr, pz, m in ((0.405, -0.365, verd), (0.292, -0.07, verd), (0.25, 0.19, bronze)):
        for k in range(28): B.limb(on(math.tau * k / 28, pr, pz), on(math.tau * (k + 1) / 28, pr, pz), 0.024, 0.024, m, 6)
    B.limb(on(0, 0, 0.36), on(0, 0, 0.47), 0.06, 0.05, iron); B.limb(on(math.pi, 0.11, 0.46), on(0, 0.11, 0.46), 0.032, 0.032, iron)
    a0 = -math.pi / 2                          # the face: a dark slit with two lights
    for k in range(-3, 4): B.ball(on(a0 + k * 0.17, 0.268, 0.08), 0.047, black, sub=2)
    if not (act == 'Death' and t > 0.5):
        for q in (-1, 1): B.ball(on(a0 + q * 0.27, 0.305, 0.08), 0.036, glow, (1.3, 1, 0.8), sub=2)
    if not fall: B.ball(centre + rot @ Vector((0, 0, -0.4)), 0.085, iron, sub=2)
    # stone hips and legs
    for q in (-1, 1):
        sw = math.cos(ph + (0 if q > 0 else math.pi)) * step; lf = max(0, math.sin(ph + (0 if q > 0 else math.pi))) * step
        foot = drop((q * 0.22, -sw * 0.2, 0.1 + lf * 0.12), (q * 0.45, -0.1 + q * .12, 0.09))
        shin = drop((q * 0.2, -sw * 0.11, 0.36 + lf * 0.08), (q * 0.42, 0.25, 0.1))
        hip = drop((q * 0.17, 0, 0.62), (q * 0.2, 0.4, 0.11))
        box(B, foot, (0.25, 0.34, 0.17), stone_d, ry(q * 60 * u)); box(B, shin, (0.17, 0.18, 0.3), stone, rx(85 * u)); box(B, hip, (0.2, 0.2, 0.24), stone_d, ry(40 * u * q))
    box(B, drop((0, 0, 0.68), (-0.3, 0.3, 0.1)), (0.46, 0.3, 0.18), stone, rx(20 * u))
    # shoulders, iron arms, clapper fists
    for j, q in enumerate((-1, 1)):
        sh = W((q * 0.42, 0, 1.3)); hand = W(hands[j])
        el = knee(sh, hand, 0.42, 0.42, (q, 0.5, -0.1))
        sh2 = drop((q * 0.42, 0, 1.3), (q * 0.62, 0.12, 0.13)); el2 = drop(W(hands[j]).lerp(sh, 0.5) if fall else el, (q * 0.75, -0.18, 0.07))
        hand2 = drop(hands[j], (q * 0.55, -0.5, 0.12))
        if fall: el, hand, sh = el2, hand2, sh2
        rock(B, sh, 0.17, stone, (1.15, 1.1, 0.9), None, seed=j + 2)
        B.limb(sh, el, 0.065, 0.055, iron); B.ball(el, 0.07, bronze, sub=2); B.limb(el, hand, 0.06, 0.075, iron)
        B.ball(hand, 0.14, bronze, (1, 1, 1), sub=2, smooth=False, floor=0.012)
        B.ball(hand + Vector((0, 0, -0.08 * (1 - u))), 0.09, iron, sub=2, floor=0.012)


# ------------------------------------------------------------------ mimic
def mimic(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    wood = mat('#8a5a34', '#6a4226', 5, rough=0.8); wood_d = mat('#54341c', '#3e2614', 7); iron = mat('#4a4844', '#34322f', 25, rough=0.45, spec=0.5); gold = mat('#e0b040', '#a87c24', 20, rough=0.35, spec=0.6)
    flesh = mat('#6e1a22', '#4c0e16', 14); tongue = mat('#d0505c', '#a63844', 18, rough=0.4); tooth = mat('#f2ead0', '#cfc4a4', 25); eye = mat('#ffd93c', emit=1.6); black = mat('#160a08')
    gape, hop, lunge, pitch, lolls, die = 0.06, 0.0, 0.0, 0.0, 0.0, 0.0
    if act == 'Idle': gape = 0.04 + 0.2 * max(0, math.sin(ph))
    if act == 'Walk': hop = 0.15 * max(0, math.sin(ph)); pitch = 9 * math.cos(ph); gape = 0.18 + 0.4 * max(0, math.sin(ph + 0.6)); lolls = 0.2
    if act == 'Attack':
        lunge = keys(t, [(0, 0), (.3, -.1), (.55, .34), (.75, .24), (1, 0)]); gape = keys(t, [(0, .1), (.3, 1.0), (.5, 1.0), (.62, .05), (1, .08)]); hop = keys(t, [(0, 0), (.3, 0), (.5, .2), (.65, .03), (1, 0)])
        pitch = keys(t, [(0, 0), (.3, -12), (.55, 18), (1, 0)]); lolls = keys(t, [(0, 0), (.3, 1), (.55, .4), (1, 0)])
    if act == 'Hit': lunge = keys(t, [(0, -.04), (.4, -.16), (1, 0)]); pitch = keys(t, [(0, -6), (.4, -16), (1, 0)]); gape = 0.6; lolls = 0.4
    if act == 'Death':
        die = t; gape = keys(t, [(0, .5), (.25, 1.1), (.6, 1.3), (1, 1.3)]); pitch = keys(t, [(0, 0), (.25, -16), (.7, 3), (1, 0)]); lolls = keys(t, [(0, .3), (.4, .8), (1, 1.0)]); hop = keys(t, [(0, 0), (.2, .14), (.45, 0), (1, 0)])
    P = ry(11 * ease(die)) @ rx(pitch)

    def W(p):
        q = P @ Vector(p); q.y -= lunge; q.z = max(q.z + hop, 0.01); return q
    HW, HD, HB = 0.44, 0.27, 0.36          # half width, half depth, box height
    for k in range(3):                      # planks of the box
        z = 0.05 + 0.1 * k + 0.02
        box(B, W((0, 0, z)), (HW * 2, HD * 2, 0.095), wood if k % 2 == 0 else wood_d, P)
    box(B, W((0, 0, HB - 0.005)), (HW * 1.86, HD * 1.8, 0.02), flesh, P, 0)
    for x in (-HW, -HW * 0.45, HW * 0.45, HW):
        box(B, W((x, 0, HB / 2 + 0.02)), (0.07, HD * 2.06, HB - 0.01), iron, P)
    box(B, W((0, -HD - 0.025, HB - 0.08)), (0.13, 0.035, 0.14), gold, P); box(B, W((0, -HD - 0.046, HB - 0.095)), (0.028, 0.012, 0.055), black, P, 0)
    for x in (-HW, HW):
        for y in (-HD, HD): B.ball(W((x * .95, y * .95, 0.035)), 0.06, wood_d, (1, 1, .8), sub=2, floor=0.008)
    # the lid, hinged at the back
    hinge = Vector((0, HD, HB + 0.015))
    L = rx(-gape * 68)

    off = ease(max(0.0, min(1.0, (die - 0.3) / 0.55)))     # dead, the lid is torn off and lies upside down beside the box
    cs, sn = math.cos(math.radians(35)), math.sin(math.radians(35))

    def lid(x, y, z):
        a = W(hinge + L @ Vector((x, y - HD, z)))
        if not off: return a
        b = Vector((x * cs - y * sn + 0.52, x * sn + y * cs + 0.04, max(0.008, 0.235 - z)))
        q = a.lerp(b, off); q.z += 0.25 * math.sin(math.pi * off); return q
    seg = 10; bm = bmesh.new(); rows = []
    for x in (-HW, HW):
        rows.append([bm.verts.new(lid(x, -math.cos(math.pi * k / seg) * HD, math.sin(math.pi * k / seg) * 0.23)) for k in range(seg + 1)])
    for k in range(seg): bm.faces.new((rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]))
    bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[1])))
    B.add(bm, wood, False)
    quad(B, [lid(-HW * .97, -HD * .97, -0.004), lid(HW * .97, -HD * .97, -0.004), lid(HW * .97, HD * .97, -0.004), lid(-HW * .97, HD * .97, -0.004)], flesh)
    for x in (-HW, -HW * 0.45, HW * 0.45, HW):
        pts = [lid(x, -math.cos(math.pi * k / seg) * (HD + .012), math.sin(math.pi * k / seg) * 0.244) for k in range(seg + 1)]
        for a, b in zip(pts, pts[1:]): B.limb(a, b, 0.034, 0.034, iron, 6)
    B.limb(lid(-HW, -HD - .006, 0.006), lid(HW, -HD - .006, 0.006), 0.024, 0.024, gold, 6)
    open_ = gape > 0.12
    for k in range(9):                      # the two rows of teeth
        x = -HW * 0.84 + k * HW * 0.21
        ln = 0.075 + (0.05 if k in (1, 7) else 0)
        if die > 0.6 and k in (2, 5): continue
        if open_:
            B.limb(W((x, -HD + 0.035, HB - 0.01)), W((x + 0.008, -HD + 0.02, HB + ln)), 0.029, 0.003, tooth, 5)
            B.limb(lid(x + 0.045, -HD + 0.035, 0.0), lid(x + 0.04, -HD + 0.02, -ln), 0.029, 0.003, tooth, 5)
    if open_:
        for q in (-1, 1):
            c = lid(q * 0.17, -HD * 0.35, -0.045)
            B.ball(c, 0.055, black if die > 0.6 else eye, sub=2)
            if die <= 0.6: B.ball(lid(q * 0.165, -HD * 0.57, -0.075), 0.022, black, sub=1)
    if lolls > 0.02:                        # the tongue
        reach = 0.12 + 0.42 * lolls
        pts = [W((0, 0.08, HB - 0.02)), W((0.02, -HD + 0.01, HB + 0.045)), W((0.07 * math.sin(ph) + 0.03 * die, -HD - reach * 0.55, HB - 0.05 - 0.1 * lolls)),
               W((0.1 * die + 0.05 * math.sin(ph), -HD - reach, max(0.03, HB - 0.3 * lolls - 0.04 * die)))]
        for k, (a, b) in enumerate(zip(pts, pts[1:])):
            B.limb(a, b, 0.095 - k * 0.012, 0.083 - k * 0.012, tongue); B.ball(b, 0.083 - k * 0.012, tongue, (1.25, 1, 0.55), sub=2, floor=0.012)
    if die > 0.3:
        rnd = random.Random(2)
        for k in range(14):                 # what it had inside
            a = rnd.uniform(-2.6, -0.5); d = rnd.uniform(0.42, 0.75) * min(1.0, (die - .3) * 2)
            B.ball((math.cos(a) * d, math.sin(a) * d, 0.016), 0.034, gold, (1, 1, 0.3), sub=2, floor=0.006)


CREATURES = {
    'wreckcrab': (wreckcrab, 'Wreck crab', None, 0.55),
    'wisp': (wisp, 'Ash wisp', None, 0.6),
    'sentinel': (sentinel, 'Bell sentinel', None, 0.8),
    'mimic': (mimic, 'Mimic', None, 0.6),
}
SIZE = {'wisp': 1.2}   # drawn a little larger than modelled, to read at game size


def config(cid):
    fn, name, replaces, stride = CREATURES[cid]
    anims = {
        'idle': {'action': 'Idle', 'pick': 'all', 'durationMs': 200, 'loop': True},
        'walk': {'action': 'Walk', 'pick': 'all', 'strideTiles': stride, 'loop': True},
        'attack': {'action': 'Attack', 'pick': 'all', 'durationMs': [100, 110, 100, 70, 130, 110, 110, 130], 'contactIndex': 4, 'loop': False},
        'hit': {'action': 'Hit', 'pick': 'all', 'durationMs': 75, 'loop': False},
        'death': {'action': 'Death', 'pick': 'all', 'durationMs': 100, 'loop': False}}
    B = {'id': cid, 'name': name, 'pack_version': '1.4.0', 'animations': anims, 'weapon_drop_px': 14}
    if replaces: B['replaces'] = replaces
    return {'pack_name': 'Shardfall_%sCode' % cid.title().replace('_', ''), 'version': '0.1.0', 'cell': [160, 160], 'anchor': [80, 137], 'supersample': 2, 'elevation_deg': 30,
            'figure_height_m': 1.0, 'figure_px': 40 * math.cos(math.radians(30)) / math.cos(math.radians(30)), 'outline': '#1c140e', 'alpha_cut': 0, 'engine': 'eevee',
            'foot_lift_px': 6, 'layers': [{'id': 'body'}], 'actions': [{'name': a, 'frames': f} for a, f in FRAMES.items()], 'bestiary': B}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--id', required=True, choices=list(CREATURES)); ap.add_argument('--out', required=True)
    ap.add_argument('--only', default='', help='e.g. Idle:0:S,Death:7:E for a quick look')
    o = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cfg = config(o.id); c = dict(cfg)
    c.update(out=o.out, light={'sun_dir': [1.0, 0.6, -1.2], 'strength': 3.5, 'fill': 0.6})
    c['figure_px'] = 40 * math.cos(math.radians(30))   # so that the camera is 40 px per metre
    sc = sf_render.setup_scene(c)
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.56, 0.68, 1); bg.inputs[1].default_value = 0.45
    table = bpy.data.objects.new('table', None); sc.collection.objects.link(table)
    body = Body(sc, table); fn = CREATURES[o.id][0]
    table.scale = (SIZE.get(o.id, 1.0),) * 3
    only = [x.split(':') for x in o.only.split(',') if x]
    for act, n in FRAMES.items():
        for i in range(n):
            want = [d for d in sf_render.DIRS if not only or any(a == act and int(f) == i and dd == d for a, f, dd in only)]
            if not want: continue
            body.clear(); fn(body, act, i, n)
            for d in want:
                table.rotation_euler = (0, 0, math.radians(sf_render.DIR_DEG[d]))
                sc.render.filepath = os.path.join(o.out, 'body', act, d, '%02d.png' % i)
                bpy.ops.render.render(write_still=True)
    cfg['figure_px'] = c['figure_px']
    os.makedirs(o.out, exist_ok=True)
    json.dump({'config': cfg, 'pipeline': 'creature_code'}, open(os.path.join(o.out, 'render.json'), 'w'), indent=1)
    print('creature_code: done', o.id)


if __name__ == '__main__':
    main()
