"""Shot A, "Still standing there": a man left standing in a night forest, and somebody coming. Units: metres.
Needs the built hero blends (tools/art-pipeline): --heroes DIR with male_outfit_work and male_outfit_cloak."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from hero import hero
o = args(); s = setup(o); world(s, (0.0010, 0.0032, 0.0050)); random.seed(21)
D = o['heroes'].rstrip('/') + '/'
c = s.cycles; c.volume_max_steps = 256

def tint(objs, rgb, keep_dark=True):
    """recolour the painted texture, leaving dark leather parts alone"""
    done = set()
    for ob in objs:
        for m in ob.data.materials:
            if m.name in done: continue
            done.add(m.name); b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); t = NT(m); i = b.inputs['Base Color']
            src = i.links[0].from_socket if i.links else None
            if src is None: i.default_value = (*rgb, 1); continue
            lum = t.n('ShaderNodeRGBToBW', {0: src}).outputs[0]
            k = t.n('ShaderNodeMapRange', {0: lum, 1: 0.12, 2: 0.3}).outputs[0] if keep_dark else 1.0
            col = t.n('ShaderNodeVectorMath', {0: t.n('ShaderNodeCombineXYZ', {0: lum, 1: lum, 2: lum}).outputs[0], 1: rgb}, operation='MULTIPLY').outputs[0]
            mx = t.n('ShaderNodeMix', {0: k, 6: src, 7: col}, data_type='RGBA').outputs[2]
            m.node_tree.links.new(mx, i); b.inputs['Roughness'].default_value = 0.7
def own(objs):   # give these parts their own copy of a shared material
    for ob in objs:
        for i, m in enumerate(ob.data.materials): ob.data.materials[i] = m.copy()

# --- the man: nearly still, only breathing
MAN = Vector((0.42, 0, 0))
root, arm, ms = hero(D + 'male_outfit_work.blend', 'Idle', rng=(15, 45), scale=3.2)
face = math.radians(134); root.location = MAN      # back to us, looking off to the right; tipped back a little, the idle stance hunches
root.rotation_mode = 'QUATERNION'; root.rotation_quaternion = (Matrix.Rotation(face, 4, 'Z') @ Matrix.Rotation(math.radians(-9), 4, 'X')).to_quaternion()
shirt = [m for m in ms if 'chest' in m.name or 'arms' in m.name]; own(shirt); tint(shirt, (0.07, 0.24, 0.72))
print('NOTE man', [m.name for m in ms])

# --- the other one: hooded, walking up out of the mist
r3, a3, m3 = hero(D + 'male_outfit_cloak.blend', 'Walk', hide=('geometry_0', 'cloak_hair'), rng=(0, 32))
own(m3); tint([m for m in m3 if 'hands' not in m.name and 'feet' not in m.name], (2.0, 0.07, 0.05), False); tint([m for m in m3 if 'hands' in m.name], (0.10, 0.07, 0.06), False)
bake(r3, 'location', lambda f: lerp((-1.75, 10.4, 0), (-0.78, 5.6, 0), f / 120)); r3.rotation_euler[2] = math.radians(11)
red = painted('hood', (0.05,0.004,0.004), (0.13,0.006,0.005), 0.85, 0, 5, 0.3); black = emit('void', (0,0,0), 0)
bone = next(b.name for b in a3.data.bones if 'head' in b.name.lower()); hb = a3.data.bones[bone]
P, n = [], 28      # hood: rings from the opening back to a drooping point
for y, r, z, h in ((-.150,.120,1.625,1.42),(-.165,.150,1.63,1.36),(-.11,.172,1.64,1.32),(-.02,.186,1.645,1.26),(.07,.176,1.64,1.2),(.14,.140,1.625,1.12),(.20,.085,1.60,1),(.25,.03,1.565,1)):
    P += [(r*math.sin(2*math.pi*i/n), y, z + r*h*math.cos(2*math.pi*i/n)) for i in range(n)]
hood = mesh('hood', P, [(k*n+i, k*n+(i+1)%n, (k+1)*n+(i+1)%n, (k+1)*n+i) for k in range(7) for i in range(n)], red, True)
cape = lathe('cape', [(.36,1.30),(.33,1.42),(.24,1.50),(.15,1.56),(.12,1.62)], red, 40); cape.scale = (1, .78, 1)
void = lathe('void', [(0,1.42),(.11,1.48),(.135,1.62),(.10,1.76),(0,1.80)], black, 20)
a3.data.pose_position = 'REST'; s.frame_set(1); mw = a3.matrix_world.copy()
for ob in (hood, cape, void):
    want = r3.matrix_world @ ob.matrix_basis; ob.parent = a3; ob.parent_type = 'BONE'; ob.parent_bone = bone
    bpy.context.view_layer.update(); ob.matrix_world = want
a3.data.pose_position = 'POSE'

# --- forest
bark = painted('bark', (0.010,0.009,0.009), (0.06,0.05,0.043), 0.9, 0, 3.0, 1.0, stretch=(2.6,2.6,0.35))
needle = painted('needle', (0.004,0.010,0.009), (0.018,0.040,0.032), 0.75, 0, 2, 0)
def bough(seed):
    R = random.Random(seed); V, F = [], []
    def twig(a, d, L, w):
        for k in range(int(L * 34)):
            t = k / (L * 34); p = a + d * L * t
            for sd in (-1, 1):
                sdv = Vector((-d.y, d.x, 0)) * sd; q = p + (sdv * R.uniform(.6, 1) + d * .55 + Vector((0, 0, R.uniform(-.45, .1)))) * w * (1.05 - t)
                i = len(V); V.extend([p - d * .008, p + d * .012, q]); F.append((i, i+1, i+2))
    twig(Vector((0,0,0)), Vector((1,0,-.12)), 1.0, .13)
    for k in range(9):
        t = .15 + k * .085; sd = 1 if k % 2 else -1; twig(Vector((t, 0, -.12*t)), Vector((.72, sd*.62, -.22)).normalized(), .55 * (1.12 - t), .10)
    me = bpy.data.meshes.new('bough'); me.from_pydata([tuple(v) for v in V], [], F); me.materials.append(needle); return me
B = [bough(i) for i in range(4)]
def tree(x, y, h, r, low, reach, dens=1.0):
    lean = random.uniform(-.02, .02) * h
    tube('trunk', [(x + lean*t*t + .05*math.sin(t*5+x), y, -.3 + h*t) for t in [i/12 for i in range(13)]], [r*(1.35 if i == 0 else 1.08 - i/12*.85) for i in range(13)], bark, 16)
    z = low
    while z < h:
        k = 1 - (z - low) / (h - low + .01)
        for _ in range(max(3, int(7 * dens))):
            ob = link(bpy.data.objects.new('b', random.choice(B))); a = random.uniform(0, 2*math.pi); L = (reach * k + .25) * random.uniform(.7, 1.15)
            ob.location = (x + lean*(z/h)**2 + math.cos(a)*r*.6, y + math.sin(a)*r*.6, z + random.uniform(-.15,.15)); ob.rotation_euler = (random.uniform(-.2,.2), .22 + random.uniform(-.1,.2), a); ob.scale = (L, L, L)
        z += .34 + .05 * (z - low) / h
    for _ in range(int(low * 2.2)):    # dead snags below the crown
        a = random.uniform(0, 6.28); z = random.uniform(1.2, max(1.4, low)); L = random.uniform(.25, .8)
        tube('snag', [(x+math.cos(a)*r*.8, y+math.sin(a)*r*.8, z), (x+math.cos(a)*(r+L*.6), y+math.sin(a)*(r+L*.6), z-.04*L), (x+math.cos(a+.2)*(r+L), y+math.sin(a+.2)*(r+L), z-.16*L)], [.03,.017,.004], bark, 8)
for a in ((-1.55,2.6,11,.21,4.6,1.9),(1.95,3.4,12,.26,4.4,2.0),(-2.9,6.0,12,.24,3.8,2.2),(1.05,8.6,13,.23,4.2,2.2),(3.1,8.0,12,.25,3.2,2.3),(-.15,14.5,14,.25,4.4,2.4),(-3.4,11.5,13,.25,3.2,2.4),(2.3,13.0,13,.24,3.4,2.4),
          (-2.5,16.5,14,.27,3.6,2.6),(4.6,14.0,13,.26,2.6,2.6),(-5.2,15.5,13,.26,2.8,2.6),(1.2,19.0,15,.28,3.6,2.8),(-.9,21.5,15,.28,3.4,2.8),(3.4,21,15,.3,2.8,2.9),(-3.9,22,15,.3,2.8,2.9)): tree(*a)
for i in range(16): tree(random.uniform(-11, 11), random.uniform(24, 31), random.uniform(12, 17), .3, 2.0, 2.9, .7)
G = 90; V = []
hgt = lambda x, y: .16 * noise.noise(Vector((x*.5, y*.5, 0))) + .05 * noise.noise(Vector((x*2.1, y*2.1, 3))) - .03
for j in range(G+1):
    for i in range(G+1): x = -14 + 28*i/G; y = -6 + 40*(j/G)**1.7; V.append((x, y, hgt(x, y) * min(1, .25 + math.hypot(x-.42, y) * .5)))
mesh('ground', V, [(j*(G+1)+i, j*(G+1)+i+1, (j+1)*(G+1)+i+1, (j+1)*(G+1)+i) for j in range(G) for i in range(G)], painted('moss', (0.008,0.010,0.008), (0.045,0.050,0.030), 0.95, 0, 1.6, 1.0), True)
Vt, Ft = [], []; R = random.Random(5)
for k in range(46):
    a = R.uniform(0, 6.28); L = R.uniform(.10,.30); q = R.uniform(0,.05); b = Vector((math.cos(a)*q, math.sin(a)*q, 0)); w = Vector((-math.sin(a), math.cos(a), 0)) * .0045; f = Vector((math.cos(a), math.sin(a), 0)); i = len(Vt)
    Vt += [b - w, b + w, b + f*L*.25 + w*.8 + Vector((0,0,L*.65)), b + f*L*.25 - w*.8 + Vector((0,0,L*.65)), b + f*L*.65 + Vector((0,0,L*.9))]; Ft += [(i,i+1,i+2,i+3), (i+3,i+2,i+4)]
gm = bpy.data.meshes.new('tuft'); gm.from_pydata([tuple(v) for v in Vt], [], Ft); gm.materials.append(painted('grass', (0.012,0.018,0.010), (0.06,0.075,0.035), 0.8, 0, 3, 0))
for i in range(620):
    x = random.uniform(-3.4, 3.4); y = random.uniform(-3.2, 7)
    if math.hypot(x - .42, y) < .28 or math.hypot(x + .30, y + .55) < .2: continue
    ob = link(bpy.data.objects.new('g', gm)); ob.location = (x, y, hgt(x, y) * .6 - .02); ob.rotation_euler[2] = random.uniform(0, 6.28); ob.scale = [random.uniform(.6, 1.35)] * 3
# dark boughs and a trunk close to the lens frame the picture
tube('near', [(-1.13,-2.6,-1),(-1.10,-2.6,1.5),(-1.16,-2.6,5)], [.2,.17,.15], bark, 16)
for x, z, a, L in ((-1.1,2.35,-.15,.95),(-1.1,2.62,.05,1.2),(1.35,2.6,3.2,1.0),(1.4,2.4,3.0,.75),(.6,2.95,2.4,.9),(-.4,2.95,.5,.9)):
    ob = link(bpy.data.objects.new('nb', random.choice(B))); ob.location = (x, -2.4, z); ob.rotation_euler = (0, .25, a); ob.scale = (L, L, L)

# --- the lantern on the ground
LP = Vector((-.30, -.55, .0)); iron = painted('iron', (0.012,0.011,0.010), (0.07,0.06,0.05), 0.45, 0.8, 8)
lathe('lbase', [(0,.0),(.085,.0),(.09,.02),(.07,.05),(.0,.05)], iron, 24, LP); lathe('lcap', [(.085,.235),(.07,.255),(.03,.30),(.018,.33),(0,.33)], iron, 24, LP)
for i in range(4): a = math.pi/4 + i*math.pi/2; tube('lbar', [LP + Vector((.07*math.cos(a), .07*math.sin(a), z)) for z in (.04,.245)], .006, iron, 8)
tube('lring', [LP + Vector((.055*math.cos(a), 0, .345 + .055*math.sin(a))) for a in [math.pi*2*i/20 for i in range(21)]], .005, iron, 8)
fl = lathe('flame', [(0,.07),(.020,.095),(.024,.12),(.012,.165),(0,.20)], emit('flame', (1,0.40,0.07), 32), 16, LP)
gl = lathe('glow', [(.055,.055),(.060,.14),(.055,.235)], emit('g', (1,0.30,0.04), 1.5), 24, LP); gl.visible_shadow = False
fk = lambda f: 1 + .13*math.sin(f*.9) + .09*math.sin(f*2.3 + 1) + .06*math.sin(f*.31)
bake(fl, 'scale', lambda f: Vector((1, 1, .9 + .25*(fk(f) - .8))))
LL = light('POINT', LP + Vector((0, 0, .15)), None, 26, (1,0.42,0.11), .05); bake(LL.data, 'energy', lambda f: 26 * fk(f))
for n_ in ('lbase','lcap','flame','glow'): bpy.data.objects[n_].visible_shadow = False

# --- light and mist
light('SPOT', (3.5, 30, 15), (-.4, 6, .5), 120000, (0.15, 0.50, 0.62), 1.0, 46)          # the moon, behind it all
light('AREA', (-2.6, 2.6, 3.0), MAN + Vector((0,0,1.35)), 210, (0.20, 0.62, 0.78), .5)     # rim on the man
light('AREA', (2.6, 1.4, 2.6), MAN + Vector((0,0,1.4)), 34, (0.16, 0.50, 0.70), .5)
light('SPOT', (.9, 3.2, 2.3), (-1.2, 8.0, 1.0), 300, (1, 0.45, 0.32), .4, 40)          # finds the red of the cloak
light('SPOT', (-3.0, 15, 4.5), (-1.2, 8.0, 1.2), 2600, (0.25, 0.70, 0.85), .3, 34)
fog('air', (-15,-4.2,-.5), (15,33,13), 0.017, (0.85,0.97,1), 0.55, 0.22, drift=(-.5,.1,0))
fog('ground mist', (-15,-3.6,-.4), (15,30,1.5), 0.30, (0.85,0.96,1), 0.35, 0.75, contrast=(0.42,0.72), height=(.05,1.25), drift=(-.75,.15,.10))
camera(s, lambda f: lerp((-.12,-5.6,1.18), (-.02,-4.65,1.25), f/120), lambda f: lerp((-.02,0,1.36), (.02,0,1.40), f/120), lambda f: lerp((.42,0,1.3), (.30,.35,1.3), f/120), 50, 1.0)
render(s, o)
