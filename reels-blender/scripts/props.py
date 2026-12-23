"""Things more than one shot uses: lantern, pine trees, grass, dirt and spark bursts, keyed matrices."""
from common import *
def key_matrix(ob, fn, frames=range(0, 122)):
    """one key per frame from fn(frame) -> world Matrix (parentless object)"""
    ob.rotation_mode = 'QUATERNION'; last = None
    for f in frames:
        l, q, sc = fn(f).decompose()
        if last and last.dot(q) < 0: q.negate()
        last = q; ob.location = l; ob.rotation_quaternion = q; ob.scale = sc
        for p in ('location', 'rotation_quaternion', 'scale'): ob.keyframe_insert(p, frame=f)
    linear(ob)
def track(keys, f, smooth=True):
    """keys: [(frame, (values...))]; eased between keys, or straight when a key has a third item 'L'"""
    for a, b in zip(keys, keys[1:]):
        if f <= b[0]:
            t = max(0, (f - a[0]) / (b[0] - a[0])); t = t if len(b) > 2 or not smooth else ease(t)
            return [x + (y - x) * t for x, y in zip(a[1], b[1])]
    return list(keys[-1][1])
flicker = lambda f: 1 + .13*math.sin(f*.9) + .09*math.sin(f*2.3 + 1) + .06*math.sin(f*.31)
def lantern(mat, energy, size=1.0):
    """mat: world Matrix of its base. size 1 = 33 cm in metres. Returns its point light."""
    iron = painted('iron', (0.012,0.011,0.010), (0.07,0.06,0.05), 0.45, 0.8, 8/size); k = Matrix.Scale(size, 4); root = link(bpy.data.objects.new('lantern', None)); obs = []
    obs.append(lathe('lbase', [(0,.0),(.085,.0),(.09,.02),(.07,.05),(.0,.05)], iron, 24)); obs.append(lathe('lcap', [(.085,.235),(.07,.255),(.03,.30),(.018,.33),(0,.33)], iron, 24))
    for i in range(4): a = math.pi/4 + i*math.pi/2; obs.append(tube('lbar', [(.07*math.cos(a), .07*math.sin(a), z) for z in (.04,.245)], .006, iron, 8))
    obs.append(tube('lring', [(.055*math.cos(a), 0, .345 + .055*math.sin(a)) for a in [math.pi*2*i/20 for i in range(21)]], .005, iron, 8))
    fl = lathe('flame', [(0,.07),(.020,.095),(.024,.12),(.012,.165),(0,.20)], emit('flame', (1,0.40,0.07), 32), 16); gl = lathe('glow', [(.055,.055),(.060,.14),(.055,.235)], emit('g', (1,0.30,0.04), 1.5), 24)
    bake(fl, 'scale', lambda f: Vector((1, 1, .9 + .25*(flicker(f) - .8))))
    L = light('POINT', (0,0,.15), None, energy, (1,0.42,0.11), .05*size); bake(L.data, 'energy', lambda f: energy * flicker(f))
    for o in obs + [fl, gl, L]: o.parent = root
    for o in (obs[0], obs[1], fl, gl): o.visible_shadow = False
    root.matrix_world = mat @ k; return L
_mats = {}
def bark():
    return _mats.setdefault('bark', painted('bark', (0.010,0.009,0.009), (0.06,0.05,0.043), 0.9, 0, 3.0, 1.0, stretch=(2.6,2.6,0.35))) if 'bark' not in _mats else _mats['bark']
_boughs = []
def boughs():
    if _boughs: return _boughs
    needle = painted('needle', (0.004,0.010,0.009), (0.018,0.040,0.032), 0.75, 0, 2, 0)
    for seed in range(4):
        R = random.Random(seed); V, F = [], []
        def twig(a, d, L, w):
            for k in range(int(L * 34)):
                t = k / (L * 34); p = a + d * L * t
                for sd in (-1, 1):
                    q = p + (Vector((-d.y, d.x, 0)) * sd * R.uniform(.6, 1) + d * .55 + Vector((0, 0, R.uniform(-.45, .1)))) * w * (1.05 - t)
                    i = len(V); V.extend([p - d * .008, p + d * .012, q]); F.append((i, i+1, i+2))
        twig(Vector((0,0,0)), Vector((1,0,-.12)), 1.0, .13)
        for k in range(9): t = .15 + k * .085; sd = 1 if k % 2 else -1; twig(Vector((t, 0, -.12*t)), Vector((.72, sd*.62, -.22)).normalized(), .55 * (1.12 - t), .10)
        me = bpy.data.meshes.new('bough'); me.from_pydata([tuple(v) for v in V], [], F); me.materials.append(needle); _boughs.append(me)
    return _boughs
def tree(x, y, h, r, low, reach, dens=1.0, z0=0.0):
    lean = random.uniform(-.02, .02) * h
    tube('trunk', [(x + lean*t*t + .05*math.sin(t*5+x), y, z0 - .3 + h*t) for t in [i/12 for i in range(13)]], [r*(1.35 if i == 0 else 1.08 - i/12*.85) for i in range(13)], bark(), 16)
    z = low
    while z < h:
        k = 1 - (z - low) / (h - low + .01)
        for _ in range(max(3, int(7 * dens))):
            ob = link(bpy.data.objects.new('b', random.choice(boughs()))); a = random.uniform(0, 2*math.pi); L = (reach * k + .25) * random.uniform(.7, 1.15)
            ob.location = (x + lean*(z/h)**2 + math.cos(a)*r*.6, y + math.sin(a)*r*.6, z0 + z + random.uniform(-.15,.15)); ob.rotation_euler = (random.uniform(-.2,.2), .22 + random.uniform(-.1,.2), a); ob.scale = (L, L, L)
        z += .34 + .05 * (z - low) / h
def tuft(n=46, seed=5, dark=(0.012,0.018,0.010), light_=(0.06,0.075,0.035)):
    Vt, Ft = [], []; R = random.Random(seed)
    for k in range(n):
        a = R.uniform(0, 6.28); L = R.uniform(.10,.30); q = R.uniform(0,.05); b = Vector((math.cos(a)*q, math.sin(a)*q, 0)); w = Vector((-math.sin(a), math.cos(a), 0)) * .0045; f = Vector((math.cos(a), math.sin(a), 0)); i = len(Vt)
        Vt += [b - w, b + w, b + f*L*.25 + w*.8 + Vector((0,0,L*.65)), b + f*L*.25 - w*.8 + Vector((0,0,L*.65)), b + f*L*.65 + Vector((0,0,L*.9))]; Ft += [(i,i+1,i+2,i+3), (i+3,i+2,i+4)]
    gm = bpy.data.meshes.new('tuft'); gm.from_pydata([tuple(v) for v in Vt], [], Ft); gm.materials.append(painted('grass', dark, light_, 0.8, 0, 3, 0)); return gm
class Burst:
    """bits of dirt (lumps) or sparks (glowing streaks), one mesh rebuilt per frame. add(frame, position, velocity, size, life); units per second"""
    def __init__(self, mat, g, drag=1.0, streak=False, floor=None):
        self.p = []; self.g, self.k, self.st, self.fl = g, drag, streak, floor
        self.me = bpy.data.meshes.new('burst'); self.me.materials.append(mat); o = link(bpy.data.objects.new('burst', self.me)); o.cycles.use_motion_blur = False
    def add(self, f, p, v, r, life=60): self.p.append((f, Vector(p), Vector(v), r, life, random.uniform(0, 6)))
    def at(self, p, v, t):
        e = (1 - math.exp(-self.k * t)) / self.k; q = p + v * e + Vector((0, 0, -self.g)) * (t - e) / self.k
        if self.fl is not None:
            z = self.fl(q.x, q.y)
            if q.z < z: q.z = z
        return q
    def update(self, f):
        V, F, H = [], [], []
        for bf, p, v, r, life, ph in self.p:
            t1 = f + .25 - bf
            if t1 <= 0 or t1 > life: continue
            b = self.at(p, v, t1 / 30); i = len(V)
            if self.st:
                a = self.at(p, v, max(0, t1 - 1.1) / 30); ax = b - a; h = (1 - t1 / life) ** .7
                if ax.length < r * 2: ax = Vector((0, 0, r * 2)); b = a + ax
                u = ax.cross(Vector((.3, 1, .2))).normalized() * r; w = ax.cross(u).normalized() * r; m = a.lerp(b, .75); V += [a, m+u, m+w, m-u, m-w, b]; H += [h*.45] + [h] * 5
            else:
                still = self.fl is not None and b.z <= self.fl(b.x, b.y) + 1e-4; rot = Matrix.Rotation(ph + (0 if still else t1 * .35), 3, (math.sin(ph), math.cos(ph), .4))
                V += [b + rot @ Vector(c) * r for c in ((-1,0,0),(0,-.8,.2),(.2,0,.75),(0,.9,0),(-.1,0,-.7),(1.1,.1,0))]; H += [0] * 6; i = len(V) - 6
            for j in range(4): F += [(i, i+1+j, i+1+(j+1)%4), (i+5, i+1+(j+1)%4, i+1+j)]
        self.me.clear_geometry(); self.me.from_pydata([tuple(x) for x in V], [], F)
        a = self.me.attributes.get('heat') or self.me.attributes.new('heat', 'FLOAT', 'POINT')
        if H: a.data.foreach_set('value', H)
        self.me.update()
def spark_mat(strength=30):
    m, t = new_mat('spark'); at = t.n('ShaderNodeAttribute', attribute_name='heat').outputs['Fac']
    e = t.n('ShaderNodeEmission', {0: t.ramp(at, [(0,(0.5,0.02,0)),(0.35,(1,0.14,0.01)),(0.7,(1,0.30,0.04)),(1,(1,0.62,0.2))]), 1: t.math('MULTIPLY', t.math('POWER', at, 1.6), strength)})
    t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]}); return m
