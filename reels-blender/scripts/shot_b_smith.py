"""Shot B, "The smith": a hammer strikes a glowing sword blade (contacts on frames 6, 40 and 75)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np
o = args(); s = setup(o); world(s, (0.004, 0.010, 0.016))
HITS = (6, 40, 75); random.seed(4)

# --- hammer swing: angle in degrees above contact
KEYS = [(0,33),(1,29),(2,24),(3,17.5),(4,10),(5,4),(6,0),(7,0.6),(8,3.5),(10,6),(13,8),(20,20),(27,32),(32,36),(34,35),(36,26),(38,12),(39,5),(40,0),
        (41,0.6),(42,3.5),(44,6),(47,8),(54,19),(62,33),(67,37),(69,35.5),(71,26),(73,12),(74,5),(75,0),(76,0.6),(77,3.5),(79,6),(83,9),(92,20),(102,31),(112,36),(121,37.5)]
def swing(f): return float(np.interp(f, *zip(*KEYS)))
def since(f): return min([f - h for h in HITS if f >= h] or [99])

steel = painted('anvil', (0.03,0.032,0.038), (0.16,0.165,0.18), 0.30, 1.0, 0.8, 0.12, stretch=(0.8,1.1,1.1), edge=(0.5,0.5,0.52))
box('face', (-6,-1.25,-1.05), (6,1.25,-0.13), steel, 0.09)
box('waist', (-2.4,-0.8,-3.4), (2.4,0.8,-1.0), steel, 0.3)
box('foot', (-3.4,-1.6,-4.4), (3.4,1.6,-3.3), steel, 0.2)
wood = painted('wood', (0.018,0.008,0.004), (0.13,0.06,0.025), 0.6, 0, 1.6, 0.5, stretch=(0.25,2.2,2.2))
box('stump', (-5,-3.4,-9), (5,3.4,-4.4), wood, 0.3)

# --- blade
prof = lambda y: 0.40 * math.sin(math.pi / 2 * min(1, max(0, (y + 3.1) / 1.75))) ** 0.72 * (1 + 0.004 * max(0, y))
ys = [-3.1 + 16 * (i / 160) ** 1.25 for i in range(161)]; T = 0.15
v, fa = [], []
for y in ys:
    w = max(0.002, prof(y)); k = min(1, w / 0.36)
    v += [(x * w, y, z * T * k) for x, z in ((-1,.0),(-.93,.22),(-.46,.95),(-.34,1),(-.24,.45),(0,.25),(.24,.45),(.34,1),(.46,.95),(.93,.22),(1,0),(0,-1))]
n = 12
fa = [(i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j) for i in range(160) for j in range(n)]
m, t = new_mat('hot')
co = t.n('ShaderNodeTexCoord').outputs['Object']; sx = t.n('ShaderNodeSeparateXYZ', {0: co})
heat = t.n('ShaderNodeValue'); heat.name = 'heat'; hit = t.n('ShaderNodeValue'); hit.name = 'hit'
along = t.n('ShaderNodeMapRange', {0: t.math('ABSOLUTE', t.math('ADD', sx.outputs[1], 0.3)), 1: 0.3, 2: 4.6, 3: 1, 4: 0.0}).outputs[0]
nz = t.n('ShaderNodeTexNoise', {'Vector': co, 'Scale': 2.6, 'Detail': 7, 'Roughness': 0.65}).outputs[0]
sc = t.n('ShaderNodeTexNoise', {'Vector': co, 'Scale': 9, 'Detail': 5, 'Roughness': 0.7}).outputs[0]
flake = t.n('ShaderNodeMapRange', {0: sc, 1: 0.52, 2: 0.66, 3: 0, 4: 0.42}).outputs[0]
edge = t.math('MULTIPLY', t.math('POWER', t.math('ABSOLUTE', t.math('DIVIDE', sx.outputs[0], 0.42)), 3), 0.16)
r2 = t.math('ADD', t.math('POWER', sx.outputs[0], 2), t.math('POWER', sx.outputs[1], 2))
spot = t.math('MULTIPLY', t.math('EXPONENT', t.math('MULTIPLY', r2, -1.6)), hit.outputs[0])
h = t.math('MULTIPLY', along, heat.outputs[0])
h = t.math('ADD', h, t.math('MULTIPLY', t.math('SUBTRACT', nz, 0.5), 0.34))
h = t.math('SUBTRACT', t.math('SUBTRACT', h, flake), edge)
h = t.math('ADD', h, spot, 0); h = t.math('MINIMUM', t.math('MAXIMUM', h, 0), 1.15)
col = t.ramp(t.math('DIVIDE', h, 1.15), [(0.10,(0.10,0.001,0)),(0.34,(0.7,0.012,0.001)),(0.56,(1,0.06,0.004)),(0.78,(1,0.15,0.012)),(1,(1,0.38,0.07))])
bp = t.n('ShaderNodeBump', {'Height': t.math('ADD', nz, sc), 'Strength': 0.4, 'Distance': 0.05}).outputs[0]
b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': (0.035,0.03,0.03,1), 'Roughness': 0.55, 'Metallic': 0.6, 'Normal': bp,
        'Emission Color': col, 'Emission Strength': t.math('MULTIPLY', t.math('POWER', h, 2.0), 4.6)})
t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]})
bake(m.node_tree, 'nodes["heat"].outputs[0].default_value', lambda f: 1.02 - 0.42 * ease(f / 125) ** 0.9)
bake(m.node_tree, 'nodes["hit"].outputs[0].default_value', lambda f: 0.38 * math.exp(-since(f) / 8))
blade = mesh('blade', v, fa, m, True); blade.rotation_euler[2] = math.radians(-30)

# --- hammer, built at contact, turning about the wrist far off to the right
d = Vector((0.93, -0.36, 0.0)).normalized(); hw = 0.52; hl = 2.0; piv = d * 6.5 + Vector((0, 0, 0.12 + hl * 0.55))
hs = painted('hammer', (0.03,0.032,0.038), (0.17,0.175,0.19), 0.36, 0.95, 1.8, 0.3, edge=(0.6,0.6,0.62))
rot = Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z')
P = []
for z, w in ((0,.40),(.10,.50),(.55,.52),(.72,.40),(1.25,.40),(1.42,.52),(1.86,.50),(2.0,.38)):
    for i in range(8):
        a = math.pi / 8 + i * math.pi / 4; P.append(rot @ Vector((w*1.08*math.cos(a), w*1.08*math.sin(a), z + 0.12)) - piv)
F = [(k*8+i, k*8+(i+1)%8, (k+1)*8+(i+1)%8, (k+1)*8+i) for k in range(7) for i in range(8)] + [tuple(range(7,-1,-1)), tuple(range(56,64))]
head = mesh('head', P, F, hs); add_bevel(head, 0.035)
hz = Vector((0, 0, 0.12 + 1.0)) - piv
grip = tube('grip', [hz + d * x for x in (-0.62,-0.5,0.3,1.5,3,5,6.5)], [.15,.2,.2,.17,.2,.22,.2], wood, 16)
ax = d.cross(Vector((0, 0, 1)))
for ob in (head, grip):
    ob.location = piv; ob.rotation_mode = 'AXIS_ANGLE'; ob.rotation_axis_angle = (0, *ax)
    # the head sits at -d from the pivot: a negative turn about d x z lifts it
    bake(ob, 'rotation_axis_angle', lambda f: -math.radians(swing(f)), index=0)

# --- sparks: ballistic streaks, rebuilt as one mesh per frame
sp = []
for hi, hf in enumerate(HITS):
    for i in range(330):
        a = random.uniform(0, 2 * math.pi); el = abs(random.gauss(0.0, 0.42)) + 0.04; sv = random.lognormvariate(2.35, 0.55)
        dv = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
        sp.append((hf - random.random() * 0.6, Vector((dv.x * 0.42, dv.y * 0.42, 0.16)), dv * min(sv, 34), random.uniform(5, 30) * (1.25 if i % 9 == 0 else 0.8), random.uniform(0.006, 0.015)))
emb = [(Vector((random.uniform(-4, 4), random.uniform(-0.5, 9), random.uniform(-4, 4))), random.uniform(0.5, 1.4), random.uniform(0, 9), random.uniform(0.006, 0.016)) for _ in range(75)]
me = bpy.data.meshes.new('sparks'); so = link(bpy.data.objects.new('sparks', me)); so.cycles.use_motion_blur = False
m, t = new_mat('spark'); at = t.n('ShaderNodeAttribute', attribute_name='heat').outputs['Fac']
e = t.n('ShaderNodeEmission', {0: t.ramp(at, [(0,(0.5,0.02,0)),(0.35,(1,0.14,0.01)),(0.7,(1,0.30,0.04)),(1,(1,0.62,0.2))]), 1: t.math('MULTIPLY', t.math('POWER', at, 1.6), 30)})
t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]}); me.materials.append(m)
K = 2.0; G = 26.0
def spos(p, v0, tt):
    e = (1 - math.exp(-K * tt)) / K
    q = p + v0 * e + Vector((0, 0, -G)) * (tt - e) / K
    if q.z < -0.1 and abs(q.y) < 1.25: q.z = -0.1 + abs(q.z + 0.1) * 0.35   # skips off the anvil face
    return q
def sparks(f):
    V, FF, H = [], [], []
    def streak(a, b, r, h):
        ax = b - a; L = ax.length
        if L < r * 2: ax = Vector((0, 0, 1)) * r * 2; b = a + ax
        u = ax.cross(Vector((0.3, 1, 0.2))).normalized() * r; w = ax.cross(u).normalized() * r; k = len(V); mid = a.lerp(b, 0.75)
        V.extend([a, mid + u, mid + w, mid - u, mid - w, b]); H.extend([h * 0.45, h, h, h, h, h])
        for i in range(4): FF.append((k, k+1+i, k+1+(i+1)%4)); FF.append((k+5, k+1+(i+1)%4, k+1+i))
    for bf, p, v0, life, r in sp:
        t1 = f + 0.25 - bf
        if t1 <= 0 or t1 > life: continue
        t0 = max(0, t1 - 1.15); q = t1 / life
        streak(spos(p, v0, t0 / 30), spos(p, v0, t1 / 30), r * (1 - 0.6 * q), (1 - q) ** 0.7)
    for p, vz, ph, r in emb:
        w = lambda g: p + Vector((0.25 * math.sin(ph + g / 19), 0.2 * math.cos(ph * 2 + g / 23), vz * g / 30))
        streak(w(f - 1.2), w(f + 0.4), r, 0.40 + 0.22 * math.sin(ph * 3 + f / 4))
    me.clear_geometry(); me.from_pydata([tuple(x) for x in V], [], FF)
    a = me.attributes.get('heat') or me.attributes.new('heat', 'FLOAT', 'POINT'); a.data.foreach_set('value', H); me.update()

# --- the room: hearth, coals, hanging tools
brick = painted('brick', (0.012,0.009,0.009), (0.07,0.045,0.035), 0.85, 0, 0.7, 0.6)
for r in range(16):
    for c in range(15):
        x = -13 + c * 2.3 + (r % 2) * 1.15; z = -7 + r * 1.0
        if 0.2 < x + 1 < 7.6 and z < 0.2: continue
        box('br', (x, 13 + random.uniform(-.12,.12), z), (x + 2.18, 14, z + 0.9), brick, 0.08, 2)
m, t = new_mat('coal'); co = t.n('ShaderNodeTexCoord').outputs['Object']
nz = t.n('ShaderNodeTexNoise', {'Vector': co, 'Scale': 1.5, 'Detail': 4}).outputs[0]
e = t.n('ShaderNodeEmission', {0: t.ramp(nz, [(0.35,(0.15,0.005,0)),(0.5,(1,0.06,0.004)),(0.68,(1,0.2,0.02))]), 1: t.n('ShaderNodeMapRange', {0: nz, 1: 0.38, 2: 0.66, 3: 0.05, 4: 3.0}).outputs[0]})
t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]})
for i in range(330):
    r = random.uniform(0.25, 0.6); x = random.uniform(0, 7.4)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=(x, random.uniform(12, 14.5), -5.6 + random.random() * (1.0 + 1.9 * math.exp(-((x - 3.4) / 2.2) ** 2))))
    bpy.context.object.data.materials.append(m)
box('sill', (-1.5,11.3,-9), (9,13.4,-5), brick, 0.1)
iron = painted('iron', (0.01,0.01,0.012), (0.05,0.05,0.055), 0.5, 0.8, 2)
for i, x in enumerate((8.4, 9.3, 10.3, 11.0)):
    tube('tool', [(x, 12.2, 5.2), (x + .1, 12.2, 1.6 - i * .5 % 1), (x + .3, 12.2, 0.4 - i % 2)], [.10,.12,.2], iron)
tube('rail', [(7.6, 12.2, 5.2), (13, 12.2, 5.2)], 0.12, iron)

# --- light
F1 = light('AREA', (1.5, 11, -1.5), (0, 0, 0.5), 2600, (1, 0.33, 0.08), 4)
bake(F1.data, 'energy', lambda f: 2600 * (1 + 0.16 * math.sin(f * 0.61) + 0.1 * math.sin(f * 1.7 + 1)))
light('AREA', (7.0, 4.0, 6.5), (0.3, 0, 1.6), 620, (0.08, 0.36, 0.60), 1.6)
light('AREA', (-6, -7, 0.5), (0, 0, -1.6), 300, (0.07, 0.30, 0.46), 2.0)
fl = light('POINT', (0.1, -0.75, 0.55), None, 0, (1, 0.5, 0.16), 0.2)
bake(fl.data, 'energy', lambda f: 420 * math.exp(-since(f) / 1.6) + 14)
fog('mist', (-14,-7.4,-9), (14,13.5,12), 0.007, (0.9,0.95,1), 0.45, 0.35, drift=(0.6,0,-0.5))

def shake(f, k): n_ = since(f); return 0.045 * math.exp(-n_ / 3.0) * math.sin(n_ * 2.3 + k) if n_ < 20 else 0
camera(s, lambda f: lerp((-2.5,-7.3,4.7), (-2.0,-6.1,3.95), f / 120) + Vector((shake(f, 0.6), 0, shake(f, 2))),
       lambda f: lerp((0.12, 0, 0.72), (0.05, -0.15, 0.5), f / 120) + Vector((0, 0, shake(f, 2) * 0.5)), lambda f: (-0.1, -0.35, 0.15), 50, 0.34)
render(s, o, sparks)
