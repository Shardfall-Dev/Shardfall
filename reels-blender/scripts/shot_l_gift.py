"""Shot L, "The game everyone wanted": Christmas night at the old PC. The paper opens on a boxed CD (our own cover); it is pushed onto the pile
of other gifts, and the camera lifts to the screen, where the fight never stopped. --cover FILE picks the cover (default ../art/cover_a.png)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.002, 0.004, 0.010)); random.seed(24)
flick = lambda f: 1 + 0.07 * math.sin(f * 2.1) + 0.05 * math.sin(f * 0.83 + 1)
scr = room(s, flick, keyboard=(.75, -2.0, -2)); back_wall(fairy=False); poster(-2.6, 8.2, 2.4, 3.3, 5, False); poster(1.0, 8.6, 2.2, 3.0, 8, True)
COL = [(1,.10,.05),(1,.55,.10),(.10,.85,.22),(.12,.35,1),(1,.20,.55)]
def bulbs(name, pts, r=.075, k=9, blink=True):       # a string of old coloured lamps; five circuits that breathe out of step
    ms = []
    for c in range(5):
        m, t = new_mat(name + str(c)); v = t.n('ShaderNodeValue'); v.name = 'v'; bake(m.node_tree, 'nodes["v"].outputs[0].default_value', (lambda f, c=c: k * (.55 + .45 * math.sin(f * .16 + c * 1.9))) if blink else (lambda f: k)); e = t.n('ShaderNodeEmission', {0: (*COL[c], 1), 1: v.outputs[0]}); t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]}); ms.append(m)
    for i, p in enumerate(pts): lathe(name, [(0,-r*1.7),(r*.75,-r),(r,-r*.1),(r*.6,r*.9),(0,r)], ms[i % 5], 14, p)
green = painted('wire', (0.004,0.02,0.008), (0.01,0.05,0.02), 0.5)
# along the wall, and draped over the monitor
W_ = [(-5 + i * .42, 5.75, 7.0 - 0.6 * math.sin(math.pi * ((i % 9) / 9))) for i in range(25)]; tube('w', W_, .02, green); bulbs('wl', W_[::1], .10, 11)
G_ = [(-2.36, .30, CZ - .9)] + [(-2.38 + .05*math.sin(i*2), .28, CZ - .9 + i * .55) for i in range(1, 5)] + [(-2.0 + i * .50, .22, CZ + 1.98 - .17 * math.sin(math.pi * i / 8)) for i in range(9)] + [(2.38, .28, CZ + 1.4 - i * .55) for i in range(5)]
tube('g', G_, .02, green); bulbs('gl', G_, .075, 9)
# --- the little tree by the monitor
needle = painted('needle', (0.004,0.025,0.010), (0.02,0.10,0.035), 0.7, 0, 5, .3); TP = Vector((2.42, -.75, 0)); lathe('tpot', [(0,0),(.30,0),(.38,.5),(.34,.5),(.3,.42),(0,.42)], painted('tp', (0.10,0.014,0.01), (0.34,0.05,0.03), .4), 24, TP); V, F = [], []
for i in range(2600):
    h = random.random() ** 1.25; r = (1 - h) * .92 + .04; tier = .72 + .28 * abs(math.sin(h * 17)); a = random.uniform(0, 6.283); L_ = r * tier; z = .5 + h * 2.35; ca, sa = math.cos(a), math.sin(a); w = .035
    base = len(V); V += [(ca*L_*.35 - sa*w, sa*L_*.35 + ca*w, z + .07), (ca*L_*.35 + sa*w, sa*L_*.35 - ca*w, z + .07), (ca*L_, sa*L_, z - .20*L_ + random.uniform(-.05,.05))]; F.append((base, base+1, base+2))
mesh('tree', V, F, needle, False).location = TP; lathe('trunk', [(.07,.4),(.03,2.6)], M['wood'], 10, TP)
pts = [TP + Vector((math.cos(i*.85) * ((1 - i/34) * .84 + .05), math.sin(i*.85) * ((1 - i/34) * .84 + .05), .55 + i/34 * 2.2)) for i in range(34)]; bulbs('tl', pts, .055, 10)
star = lathe('star', [(0,-.17),(.05,-.02),(.17,0),(.05,.02),(0,.17)], emit('star', (1,.72,.22), 10), 5, TP + Vector((0,0,2.98))); star.rotation_euler[0] = 1.57
# --- wrapped gifts, a pile on the left
def wrap(name, a, b, stripes):
    m, t = new_mat(name); c = t.n('ShaderNodeTexCoord').outputs['Object']; sx_ = t.n('ShaderNodeSeparateXYZ', {0: c}); d = t.math('ADD', sx_.outputs[0], t.math('ADD', sx_.outputs[1], sx_.outputs[2]))
    k = t.math('GREATER_THAN', t.math('FRACT', t.math('MULTIPLY', d, stripes)), .62); cr = t.n('ShaderNodeTexNoise', {'Vector': c, 'Scale': 3.5, 'Detail': 4}).outputs[0]
    col = t.n('ShaderNodeMix', {0: k, 6: (*a, 1), 7: (*b, 1)}, data_type='RGBA').outputs[2]; bp = t.n('ShaderNodeBump', {'Height': cr, 'Strength': .35, 'Distance': .1}).outputs[0]
    q = t.n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .28, 'Normal': bp}); t.n('ShaderNodeOutputMaterial', {0: q.outputs[0]}); return m
redp, greenp, bluep = wrap('redp', (.42,.02,.02), (.62,.46,.22), 1.6), wrap('greenp', (.015,.13,.05), (.03,.24,.09), 2.6), wrap('bluep', (.03,.07,.26), (.45,.47,.52), 1.2)
gold = painted('ribbon', (0.45,0.24,0.05), (0.85,0.55,0.16), 0.25, .5, 2, .05)
def gift(at, size, rot, mat):
    w, d, h = size; X = Matrix.Translation(at) @ Matrix.Rotation(math.radians(rot), 4, 'Z'); P = [box('gift', (-w/2,-d/2,0), (w/2,d/2,h), mat, .03), box('rb', (-.09,-d/2-.012,0), (.09,d/2+.012,h+.012), gold, .005), box('rb', (-w/2-.012,-.09,0), (w/2+.012,.09,h+.013), gold, .005)]
    for q in P: q.matrix_world = X
    for sg in (-1, 1): b = tube('bow', [(sg*(.02+.34*math.sin(math.pi*i/12)), .10*math.sin(2*math.pi*i/12), h+.03+.24*math.sin(math.pi*i/12)**.8*(1-.35*i/12)) for i in range(13)], .045, gold); b.matrix_world = X
PX, PY = -1.95, -2.35
gift((PX, PY, 0), (1.9,1.7,.62), 6, greenp); gift((-2.55, -.65, 1.35), (.9,.9,.45), -10, redp)
gift((-2.6, -.6, 0), (1.3,1.2,1.35), 14, bluep)
# --- the present on the desk: paper flaps folding away, the boxed CD inside
CW, CH, AT = 2.05, 1.78, Vector((0.02, -5.15, .05)); RT = Matrix.Rotation(math.radians(-5), 4, 'Z')
img = bpy.data.images.load(os.path.abspath(o.get('cover', os.path.join(HERE, '..', 'art', 'cover_a.png')))); m, t = new_mat('cover'); uvn = t.n('ShaderNodeTexCoord').outputs['UV']; tx = t.n('ShaderNodeTexImage', {'Vector': uvn}); tx.image = img
t.n('ShaderNodeOutputMaterial', {0: t.n('ShaderNodeBsdfPrincipled', {'Base Color': tx.outputs[0], 'Roughness': .35, 'Coat Weight': 1.0, 'Coat Roughness': .05}).outputs[0]})
clear = painted('plastic', (0.012,0.012,0.014), (0.03,0.03,0.035), .18); root = link(bpy.data.objects.new('cd_root', None)); K = [box('case', (-CW/2-.10,-CH/2,0), (CW/2,CH/2,.15), clear, .025)]
cv = mesh('cover', [(-CW/2+.03,-CH/2+.03,.153),(CW/2-.02,-CH/2+.03,.153),(CW/2-.02,CH/2-.03,.153),(-CW/2+.03,CH/2-.03,.153)], [(0,1,2,3)], m); uv = cv.data.uv_layers.new(name='UVMap')
for i, q in enumerate(((0,0),(1,0),(1,1),(0,1))): uv.data[i].uv = q
K.append(cv)
for x in K: x.parent = root
T0 = Matrix.Translation(AT) @ RT; T1 = Matrix.Translation((PX+.05, PY-.02, .665)) @ Matrix.Rotation(math.radians(9), 4, 'Z')
def cd(f):       # lies there; a push; up over the edge of the pile and down on top of it
    u = ease((f - 58) / 26); p = AT.lerp(T1.translation, u); p.z += .95 * math.sin(math.pi * u) ** 1.1; r = math.radians(-5 + 14 * u); lift = .06 * math.sin(math.pi * max(0, min(1, (f - 4) / 18)))
    return Matrix.Translation(p + Vector((0, 0, lift))) @ Matrix.Rotation(r, 4, 'Z') @ Matrix.Rotation(math.radians(16) * math.sin(math.pi * u), 4, 'X')
key_matrix(root, cd)
inside = painted('paperback', (0.42,0.40,0.35), (0.66,0.63,0.56), .7, 0, 1.4, .15)
def flap(side, ln, wd, start, seed):       # a strip of paper hinged at the edge of the case, crumpled, torn at the free end; it opens and falls flat
    n, k = 16, 14; V, F = [], []
    for j in range(k + 1):
        for i in range(n + 1):
            u = i / n; v = j / k * 2 - 1; tear = .16 * noise.noise(Vector((v * 3.1, seed, 0))) + .09 * noise.noise(Vector((v * 9, seed, 3))); q = u * (ln + (tear if i > n * .5 else 0) * (u - .4) / .6)
            V.append((q, v * wd / 2 * (1 + .05 * u), .10 * noise.noise(Vector((u * 3 + seed, v * 3, 1.3))) * min(1, u * 5) + .02))
    for j in range(k):
        for i in range(n): a = j * (n + 1) + i; F.append((a, a + 1, a + n + 2, a + n + 1))
    x = mesh('flap', V, F, inside, True); x.data.materials.append(redp); so = x.modifiers.new('s', 'SOLIDIFY'); so.thickness = .012; so.material_offset = 1
    ang = {'R': 0, 'U': 90, 'L': 180, 'D': 270}[side]; ox = CW/2 + .12 if side in 'RL' else CH/2 + .02; H = T0 @ Matrix.Rotation(math.radians(ang), 4, 'Z') @ Matrix.Translation((ox, 0, -.03))
    def pose(f):
        u = max(0, min(1, (f - start) / 15)); e = 1 - (1 - u) ** 2.2; a = 176 - 171 * e + 7 * math.sin(math.pi * min(1, max(0, (f - start - 13) / 12))); return H @ Matrix.Translation((0, 0, .23 * (1 - e))) @ Matrix.Rotation(math.radians(-a), 4, 'Y')
    key_matrix(x, pose)
flap('L', 1.32, CH + .3, 1, 2.2); flap('R', 1.30, CH + .3, 4, 5.1); flap('U', 1.05, CW + .2, 9, 8.4); flap('D', 1.12, CW + .2, 7, 11.7)
# --- light: the cold window, a warm lamp, the colours of the tree
light('AREA', (-7.5,-8,8), (-0.1,-4,.6), 1150, (0.22,0.32,0.46), 1.4); light('AREA', (5.0,-4.2,5.6), (0.0,-5.0,.2), 620, (1,0.50,0.17), .9); light('POINT', (4.6,4.4,3.0), None, 60, (1,0.38,0.09), .4)
for i, (p, e) in enumerate((((2.0,-2.0,1.6),26),((-2.6,-2.6,2.7),16),((0,-.6,5.6),20))):
    l = light('POINT', p, None, e, COL[i], .5); bake(l.data, 'energy', lambda f, e=e, i=i: e * (.6 + .4 * math.sin(f * .16 + i * 1.9)))
fog('air', (-13,-16,-1), (13,5.9,14), 0.008, (0.95,1,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(30, ((-3,-5,.6),(3,-1,6.5)), (1,.8,.5), 1.2)
go = lambda f: 0.05 * f / 120 + 0.95 * ease((f - 52) / 54)
def pos(f): return lerp(lerp((0.35,-9.9,5.5), (0.10,-9.5,5.2), min(1, f/52)), (0.10,-14.6,4.1), go(f))
cam = camera(s, pos, lambda f: lerp((0.0,-4.85,0.35), (0.10,-0.4,3.05), go(f)), lambda f: lerp((0.0,-5.1,.2), (0,-.2,CZ), ease((f - 62) / 36)), 50, 0.6)
corners(s, o, cam, scr); render(s, o)
