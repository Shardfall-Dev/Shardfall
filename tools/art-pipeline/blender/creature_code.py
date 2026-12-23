"""Creatures built from code (no model, no Ludo): the mud snapper, the bog slime and the wreck crab.

    blender -b --factory-startup -P tools/art-pipeline/blender/creature_code.py -- --id snapper --out <abs>/work/render_out/snapper
    python tools/art-pipeline/bestiary_pack.py work/render_out/snapper --out assets/bestiary/v1.4.0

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


def mat(col, col2=None, scale=9.0, rough=0.85, spec=0.2, emit=0.0, alpha=1.0, glass=None):
    """a flat colour, or two colours mottled by noise in object space; glass = (rim colour, top colour) gives jelly: darker
    at the foot, lighter at the top, with a bright edge where the surface turns away"""
    key = (col, col2, scale, rough, spec, emit, alpha, glass)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('m'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links
    b = N['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Base Color'].default_value = (*lin(col), 1)
    if col2:
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 4
        rm = N.new('ShaderNodeMapRange'); rm.inputs['From Min'].default_value = 0.42; rm.inputs['From Max'].default_value = 0.58
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*lin(col), 1); mx.inputs[7].default_value = (*lin(col2), 1)
        L.new(tc.outputs['Object'], nz.inputs['Vector']); L.new(nz.outputs['Fac'], rm.inputs['Value']); L.new(rm.outputs['Result'], mx.inputs['Factor']); L.new(mx.outputs[2], b.inputs['Base Color'])
    if glass:
        tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sp.inputs['Vector'])
        hr = N.new('ShaderNodeMapRange'); hr.inputs['From Max'].default_value = 0.55; L.new(sp.outputs['Z'], hr.inputs['Value'])
        g = N.new('ShaderNodeMix'); g.data_type = 'RGBA'; g.inputs[6].default_value = (*lin(col), 1); g.inputs[7].default_value = (*lin(glass[1]), 1); L.new(hr.outputs['Result'], g.inputs['Factor'])
        lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
        rim = N.new('ShaderNodeMix'); rim.data_type = 'RGBA'; rim.inputs[7].default_value = (*lin(glass[0]), 1); L.new(lw.outputs['Facing'], rim.inputs['Factor']); L.new(g.outputs[2], rim.inputs[6])
        L.new(rim.outputs[2], b.inputs['Base Color']); L.new(rim.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 0.16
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


# ------------------------------------------------------------------ mud snapper
def snapper(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    skin = mat('#6f6b45', '#4a4a30', 14); skin_d = mat('#545034', '#3a3826', 18); belly = mat('#a39468', '#857650', 10)
    shell = mat('#4c4a2c', '#2f3020', 8, rough=0.7); plate = mat('#6a6434', '#48492a', 16, rough=0.65); moss = mat('#5f7a34', '#44602a', 30)
    claw = mat('#d8ceac'); eye = mat('#f0b93a', emit=0.7); black = mat('#120e0a'); mouth = mat('#8a3b33', '#6a2a26', 20); beak = mat('#b4a472', '#8d7c50', 25)
    lift, reach, gape, sink, flip = 0.20, 0.0, 0.12, 0.0, 0.0
    if act == 'Idle': lift += math.sin(ph) * 0.012; gape = 0.08 + 0.08 * max(0, math.sin(ph))
    if act == 'Walk': lift += abs(math.sin(ph)) * 0.02
    if act == 'Attack':
        reach = keys(t, [(0, 0), (0.28, -0.14), (0.5, 0.34), (0.7, 0.28), (1, 0)]); gape = keys(t, [(0, .1), (.28, .8), (.45, .9), (.55, .06), (1, .1)])
        lift += keys(t, [(0, 0), (.28, .05), (.5, .0), (1, 0)])
    if act == 'Hit': reach = keys(t, [(0, -0.05), (.4, -0.17), (1, -0.02)]); lift += keys(t, [(0, 0), (.4, -.05), (1, 0)]); gape = 0.35
    if act == 'Death':
        flip = keys(t, [(0, 0), (.25, 8), (.55, 26), (1, 24)]); lift = keys(t, [(0, .2), (.2, .23), (.6, .09), (1, .075)])
        sink = keys(t, [(0, 0), (.3, .2), (1, 1)]); gape = keys(t, [(0, .2), (.3, .8), (1, .4)]); reach = keys(t, [(0, 0), (.4, .08), (1, .12)])
    roll = Matrix.Rotation(math.radians(flip), 3, 'Y')

    def R(p): q = roll @ (Vector(p) - Vector((0, 0, lift))) + Vector((0, 0, lift)); q.z = max(q.z, 0.015); return q
    # plastron, carapace, plates and the ridged back
    B.ball(R((0, 0.02, lift - 0.02)), 0.30, belly, (0.95, 1.2, 0.38), roll, floor=0.01)
    B.ball(R((0, 0.04, lift + 0.07)), 0.36, shell, (1.0, 1.22, 0.62), roll, sub=4, lumpy=0.04, floor=0.015)
    for row, (x, zz) in enumerate(((0.0, 0.29), (0.17, 0.235), (-0.17, 0.235))):
        for k, y in enumerate((-0.22, -0.03, 0.16, 0.31)):
            if row and k == 3: y = 0.27
            h = 1.0 - abs(y - 0.04) * 0.9
            B.ball(R((x, y + 0.02, lift + zz * h + 0.03)), 0.095, plate, (0.95, 1.0, 0.55), roll, sub=2, smooth=False, lumpy=0.08, seed=k + row * 7)
            if row == 0: B.limb(R((x, y + 0.02, lift + zz * h + 0.05)), R((x, y + 0.09, lift + zz * h + 0.125)), 0.045, 0.004, plate, 5)
    for k in range(14):
        a = math.tau * k / 14 + 0.2
        p = (math.cos(a) * 0.345, 0.04 + math.sin(a) * 0.42, lift + 0.055)
        B.limb(R(p), R((p[0] * 1.15, 0.04 + (p[1] - 0.04) * 1.13, lift + 0.035)), 0.045, 0.004, shell, 5)
    for k, (x, y, z) in enumerate(((-0.12, 0.2, 0.27), (0.2, -0.08, 0.22), (-0.22, -0.1, 0.19), (0.08, 0.34, 0.2))):
        B.ball(R((x, y, lift + z + 0.02)), 0.06, moss, (1.2, 1.4, 0.45), roll, sub=3, lumpy=0.45, seed=20 + k)
    # neck and head
    hy = -0.52 - reach; hz = lift + 0.05 - sink * 0.12
    B.limb(R((0, -0.34, lift + 0.01)), R((0, hy + 0.07, hz)), 0.115, 0.085, skin)
    B.ball(R((0, hy, hz + 0.02)), 0.12, skin, (0.95, 1.12, 0.78), roll, lumpy=0.05, floor=0.02)
    B.limb(R((0, hy - 0.06, hz + 0.03)), R((0, hy - 0.19, hz - 0.005)), 0.082, 0.028, beak, 7)
    B.limb(R((0, hy - 0.18, hz)), R((0, hy - 0.195, hz - 0.055)), 0.026, 0.004, beak, 6)
    B.ball(R((0, hy - 0.04, hz - 0.035 - gape * 0.025)), 0.075, mouth, (0.85, 1.25, 0.18 + gape * 0.35), roll, floor=0.012)
    jaw = Matrix.Rotation(math.radians(gape * 34), 3, 'X')
    hinge = Vector((0, hy + 0.03, hz - 0.045))
    B.limb(R(hinge), R(hinge + jaw @ Vector((0, -0.19, -0.012))), 0.07, 0.022, beak, 7)
    for s in (-1, 1):
        B.ball(R((s * 0.085, hy - 0.045, hz + 0.075)), 0.04, skin_d, sub=2)
        closed = act == 'Death' and t > 0.45
        B.ball(R((s * 0.102, hy - 0.072, hz + 0.082)), 0.022, black if closed else eye, sub=2)
        if not closed: B.ball(R((s * 0.113, hy - 0.088, hz + 0.084)), 0.009, black, sub=1)
    for k in range(5): B.ball(R((random.Random(k).uniform(-.08, .08), hy + 0.12 + k * 0.035, lift + 0.1)), 0.022, skin_d, sub=1)
    # legs: thick, scaly, three claws; a dead one's sprawl
    for s in (-1, 1):
        for front in (True, False):
            y = -0.24 if front else 0.33
            hip = R((s * 0.25, y, lift - 0.02))
            off = 0.0 if (s > 0) == front else math.pi
            dy, up = 0.0, 0.0
            if act == 'Walk': dy = math.cos(ph + off) * 0.11; up = max(0, math.sin(ph + off)) * 0.09
            if act == 'Attack' and front: dy = -reach * 0.25
            fx, fy = s * (0.40 + 0.11 * sink), y + (-0.09 if front else 0.09) + dy + (-0.04 * sink if front else 0.08 * sink)
            foot = Vector((fx, fy, 0.04 + up))
            k = knee(hip, foot, 0.19, 0.18, (s * 0.8, -0.2 if front else 0.4, 0.9 - sink * 0.6))
            B.limb(hip, k, 0.095, 0.072, skin); B.ball(k, 0.072, skin, sub=2, lumpy=0.12, seed=3)
            B.limb(k, foot, 0.074, 0.06, skin_d); B.ball(foot, 0.07, skin_d, (1.05, 1.2, 0.6), sub=2, floor=0.008)
            for c in (-1, 0, 1):
                toe = foot + Vector((c * 0.04 + s * 0.015, -0.085 if front else -0.05, -0.012))
                toe.z = max(toe.z, 0.012)
                B.limb(toe + Vector((0, 0.03, 0.01)), toe + Vector((c * 0.012, -0.04, -0.01)), 0.018, 0.003, claw, 5)
    # tail with its saw of spikes
    wag = math.sin(ph) * 0.05 if act in ('Idle', 'Walk') else 0
    pts = [R((0, 0.42, lift + 0.0)), R((wag * .5, 0.6, lift - 0.07)), R((wag, 0.75, 0.055)), R((wag * 1.8, 0.88, 0.025))]
    rad = [0.085, 0.056, 0.032, 0.006]
    for k in range(3):
        B.limb(pts[k], pts[k + 1], rad[k], rad[k + 1], skin)
        m = (pts[k] + pts[k + 1]) / 2
        B.limb(m + Vector((0, 0, rad[k] * 0.6)), m + Vector((0, 0.04, rad[k] + 0.055)), 0.028, 0.003, plate, 5)


# ------------------------------------------------------------------ bog slime
def slime(B, act, i, n):
    t = i / max(1, n - 1); ph = i / n * math.tau
    goo = mat('#2f6d24', rough=0.12, spec=0.9, alpha=0.84, glass=('#c9f58a', '#86d44a')); deep = mat('#2f5f24', '#1f4a1c', 7, rough=0.3)
    skin = mat('#8fd456', '#66b53c', 9, rough=0.12, spec=0.8); shine = mat('#e8ffc8', emit=0.9); eye = mat('#f4ffb0', emit=1.2); black = mat('#0d1a08')
    bone = mat('#d9d4b4', '#b0ab8c', 20); rust = mat('#8a5a2e', '#5f3a20', 30)
    sx = sz = 1.0; lean = 0.0; hop = 0.0; melt = 0.0
    if act == 'Idle': sz = 1 + 0.06 * math.sin(ph); sx = 1 - 0.035 * math.sin(ph)
    if act == 'Walk':
        sz = 1 + 0.2 * math.sin(ph); sx = 1 - 0.1 * math.sin(ph); lean = 0.09 * math.cos(ph); hop = max(0, math.sin(ph)) * 0.05
    if act == 'Attack':
        sz = keys(t, [(0, 1), (.3, .66), (.52, 1.45), (.72, 1.05), (1, 1)]); sx = keys(t, [(0, 1), (.3, 1.22), (.52, .82), (.72, 1.04), (1, 1)])
        lean = keys(t, [(0, 0), (.3, -.08), (.52, .36), (.72, .2), (1, 0)])
    if act == 'Hit': sz = keys(t, [(0, .9), (.4, .72), (1, .97)]); sx = keys(t, [(0, 1.06), (.4, 1.2), (1, 1.02)]); lean = keys(t, [(0, -.02), (.4, -.14), (1, 0)])
    if act == 'Death':
        melt = ease(t); sz = keys(t, [(0, 1), (.2, 1.18), (.55, .4), (1, .13)]); sx = keys(t, [(0, 1), (.2, .92), (.55, 1.3), (1, 1.55)])
    ws = Vector((sx, sx, sz))

    def at(x, y, z): return (x * sx, y * sx - lean * (z / 0.55), max(0.006, z * sz + hop))
    # the dome: rings of vertices with drips, fuller at the foot
    rings, seg = 16, 40; bm = bmesh.new(); vs = []
    for r in range(rings + 1):
        v = r / rings; z = 0.58 * v
        rad = 0.36 * (1 - v ** 2.3) ** 0.52 + 0.015
        row = []
        for s in range(seg):
            a = math.tau * s / seg
            flare = max(0, 1 - v * 4) * (0.10 + 0.09 * max(0, math.sin(a * 5 + 1.3)) ** 2 + 0.05 * max(0, math.sin(a * 3 - .6)))
            wob = noise.noise(Vector((math.cos(a) * 2.1, math.sin(a) * 2.1, v * 3 + (i * 0.35 if act in ('Idle', 'Walk') else 0)))) * 0.05 * (1 - v * .4)
            rr = rad + flare * (1 + melt * 0.6) + wob
            row.append(bm.verts.new(at(math.cos(a) * rr, math.sin(a) * rr, z + wob * .5)))
        vs.append(row)
    for r in range(rings):
        for s in range(seg):
            bm.faces.new((vs[r][s], vs[r][(s + 1) % seg], vs[r + 1][(s + 1) % seg], vs[r + 1][s]))
    bm.faces.new(vs[rings]); B.add(bm, goo)
    # a darker heart, and what it has swallowed
    B.ball(at(0.02, 0.03, 0.2), 0.17, deep, (ws.x, ws.y, ws.z * 0.9), sub=3, lumpy=0.25, seed=4, floor=0.01)
    for p, q in (((-0.22, -0.12, 0.2), (-0.34, -0.2, 0.33)), ((0.14, -0.24, 0.14), (0.27, -0.33, 0.1))):
        B.limb(at(*p), at(*q), 0.022, 0.022, bone, 6); B.ball(at(*q), 0.034, bone, sub=2)
    B.limb(at(0.18, 0.1, 0.3), at(0.33, 0.14, 0.52), 0.016, 0.016, rust, 6); B.limb(at(0.27, 0.07, 0.47), at(0.33, 0.21, 0.42), 0.014, 0.014, rust, 6)
    # drips on the flanks, bubbles, wet shine
    rnd = random.Random(9)
    for k in range(11):
        a = rnd.uniform(0, math.tau); v = rnd.uniform(0.15, 0.8); rr = 0.36 * (1 - v ** 2.3) ** 0.52
        d = (i / n + rnd.random()) % 1.0 if act in ('Idle', 'Walk') else 0.5
        B.ball(at(math.cos(a) * rr, math.sin(a) * rr, 0.58 * v * (1 - d * 0.18)), rnd.uniform(.025, .048), skin, (1, 1, 1.45), sub=2, floor=0.008)
    for x, y, z, r in ((-0.15, -0.17, 0.47, 0.036), (-0.21, -0.19, 0.39, 0.017), (0.09, 0.02, 0.585, 0.022)):
        B.ball(at(x, y, z), r, shine, (1, 1, ws.z), sub=2)
    for s in (-1, 1):
        if act == 'Death' and t > 0.55: B.ball(at(s * 0.12, -0.33, 0.3), 0.03, black, (1, .7, .4), sub=2)
        else:
            squint = 0.45 if act in ('Hit', 'Attack') else 0.9
            B.ball(at(s * 0.115, -0.315, 0.33), 0.052, eye, (1, .75, squint), sub=2)
            B.ball(at(s * 0.11, -0.36, 0.328), 0.024, black, (1, .6, squint), sub=2)
    if act == 'Attack' and 0.3 < t < 0.8: B.ball(at(0, -0.34, 0.2), 0.085, black, (1.2, .5, 0.8), sub=2)
    if melt > 0:
        for k in range(9):
            a = rnd.uniform(0, math.tau); d = 0.42 + rnd.uniform(0, 0.26) * melt
            B.ball((math.cos(a) * d, math.sin(a) * d, 0.012), rnd.uniform(.03, .07) * melt + .005, skin, (1.2, 1.2, .28), sub=2)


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


CREATURES = {
    'snapper': (snapper, 'Mud snapper', '1.1.0-draft01', 0.6),
    'slime': (slime, 'Bog slime', '1.0.0', 0.75),
    'wreckcrab': (wreckcrab, 'Wreck crab', None, 0.55),
}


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
    if cid == 'slime': B['alpha_floor'] = 8
    return {'pack_name': 'Shardfall_%sCode' % cid.title(), 'version': '0.1.0', 'cell': [160, 160], 'anchor': [80, 137], 'supersample': 2, 'elevation_deg': 30,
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
