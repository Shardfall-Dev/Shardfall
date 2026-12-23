"""Shot F, "The other side": two friends between two banners, until one walks. Metres. Needs --heroes DIR."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
from people import *
o = args(); s = setup(o); random.seed(14); D = o['heroes'].rstrip('/') + '/'
GO = 30       # the red one leaves
# --- dusk sky: fire at the horizon, night above
nt = s.world.node_tree; t = NT(s.world); bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); d = t.n('ShaderNodeTexCoord').outputs['Generated']; z = t.n('ShaderNodeSeparateXYZ', {0: d})
mp = t.n('ShaderNodeMapping', {'Vector': d, 'Scale': (1.6, 1.6, 9)}); [(setattr(mp.inputs['Location'], 'default_value', v), mp.inputs['Location'].keyframe_insert('default_value', frame=f)) for f, v in ((1, (0,0,0)), (120, (-.10,0,.05)))]
cl = t.n('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': 2.2, 'Detail': 6, 'Roughness': .58, 'Distortion': .5}).outputs[0]
h = t.math('ADD', z.outputs[2], t.math('MULTIPLY', t.math('SUBTRACT', cl, .5), .30)); side = t.n('ShaderNodeMapRange', {0: t.math('ABSOLUTE', z.outputs[0]), 1: 0, 2: .34, 3: 1, 4: .34}).outputs[0]
col = t.ramp(t.n('ShaderNodeMapRange', {0: h, 1: -.10, 2: .42}).outputs[0], [(.0,(1.0,.30,.05)),(.13,(.85,.17,.03)),(.25,(.17,.050,.045)),(.38,(.028,.050,.078)),(1,(.004,.018,.032))])
nt.links.new(col, bg.inputs[0]); nt.links.new(t.math('MULTIPLY', side, .95), bg.inputs[1])

# --- the hill
gz = lambda x, y: -.012 * x * x - .010 * max(0, y - 5.0) ** 2 * 2.2 - .02 * max(0, -y) + .05 * noise.noise(Vector((x*.7, y*.7, 0))) + .02 * noise.noise(Vector((x*2.5, y*2.5, 3)))
G = 140; V = [(-12 + 24*i/G, -8 + 26*j/G) for j in range(G+1) for i in range(G+1)]
mesh('hill', [(x, y, gz(x, y)) for x, y in V], [(j*(G+1)+i, j*(G+1)+i+1, (j+1)*(G+1)+i+1, (j+1)*(G+1)+i) for j in range(G) for i in range(G)], painted('hill', (0.008,0.009,0.006), (0.045,0.038,0.018), .95, 0, 1.6, 1.0), True)
for k, (y, hgt, c) in enumerate(((60,3.5,(.020,.022,.034)),(95,8.0,(.075,.040,.042)),(150,14.5,(.20,.075,.045)))):     # far ridges, each paler with dusk
    xs = [-90 + i * .9 for i in range(201)]; top = [(x, y, -9 + hgt * (.62 + .55 * noise.noise(Vector((x * .035, k * 9, 0))) + .22 * noise.noise(Vector((x * .13, k * 9, 4))) + .06 * noise.noise(Vector((x * .5, k * 9, 8))))) for x in xs]
    n = len(xs); mesh('ridge', top + [(x, y, -60) for x in xs], [(i, i+1, n+i+1, n+i) for i in range(n-1)], emit('ridge', c, .8))
# grass bending in the wind
base = [tuft(30, i, (0.020,0.020,0.008), (0.115,0.085,0.030)) for i in range(8)]; rest = [[v.co.copy() for v in g.vertices] for g in base]
for i in range(1900):
    x, y = random.uniform(-4.6, 4.6), random.uniform(-3.2, 7.5); g = link(bpy.data.objects.new('g', base[int((x + .5 * y + 40) * 1.3 + random.random() * 1.5) % 8])); g.location = (x, y, gz(x, y) - .02); g.rotation_euler[2] = 0; g.scale = (random.choice((-1, 1)) * random.uniform(.8, 1.2), random.uniform(.8, 1.2), random.uniform(.7, 1.45)); g['m'] = g.scale.x < 0
    if g['m']: g.scale.x *= -1
def grass(f):
    for i, (g, rs) in enumerate(zip(base, rest)):
        w = .55 + .38 * math.sin(f * .21 - i * .785) + .10 * math.sin(f * .53 + i * 2)
        for v, c in zip(g.vertices, rs): v.co = (c.x + w * c.z ** 1.4 * 1.5, c.y, c.z * (1 - .18 * w))
        g.update()

# --- cloth
def cloth_mat(name, dark, light_, trim, tdark):
    m, t = new_mat(name); uv = t.n('ShaderNodeSeparateXYZ', {0: t.n('ShaderNodeAttribute', attribute_name='cuv').outputs['Vector']}); co = t.n('ShaderNodeAttribute', attribute_name='cuv').outputs['Vector']
    nz = t.n('ShaderNodeTexNoise', {'Vector': t.n('ShaderNodeMapping', {'Vector': co, 'Scale': (3, 4, 1)}).outputs[0], 'Scale': 1.6, 'Detail': 6}).outputs[0]
    c1 = t.ramp(nz, [(.3, dark), (.7, light_)]); c2 = t.ramp(nz, [(.3, tdark), (.7, trim)]); k = t.math('GREATER_THAN', t.math('ABSOLUTE', uv.outputs[0]), .80)
    c = t.n('ShaderNodeMix', {0: k, 6: c1, 7: c2}, data_type='RGBA').outputs[2]
    a = t.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .75}); b = t.n('ShaderNodeBsdfTranslucent', {0: c}); t.n('ShaderNodeOutputMaterial', {0: t.n('ShaderNodeMixShader', {0: .45, 1: a.outputs[0], 2: b.outputs[0]}).outputs[0]}); return m
class Cloth:
    def __init__(self, name, nu, nv, mat, fn):
        self.nu, self.nv, self.fn = nu, nv, fn; f = [(j*(nu+1)+i, j*(nu+1)+i+1, (j+1)*(nu+1)+i+1, (j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)]
        self.ob = mesh(name, [(0,0,0)] * ((nu+1)*(nv+1)), f, mat, True); a = self.ob.data.attributes.new('cuv', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', [q for j in range(nv+1) for i in range(nu+1) for q in (-1 + 2*i/nu, 2.5*j/nv, 0)])
        m = self.ob.modifiers.new('s', 'SOLIDIFY'); m.thickness = .012; self.ob.cycles.use_motion_blur = False
    def update(self, f): self.ob.data.vertices.foreach_set('co', [q for j in range(self.nv+1) for p in self.fn(f, j/self.nv) for q in p]); self.ob.data.update()
def banner(px, py, H, W, L, ph):
    def row(f, v):
        # the cloth streams to the right: walk down it, adding up the lean
        n = max(1, int(v * 60)); x = z = 0.0; ds = v * L / n
        for k in range(n):
            q = (k + .5) / n * v; th = 0.08 + .42 * q ** .8 + (.10 + .38 * q) * math.sin(5.2 * q - f * .33 + ph) + .10 * math.sin(11 * q - f * .61 + ph); x += math.sin(th) * ds; z -= math.cos(th) * ds
        out = []
        for i in range(29):
            u = -1 + i / 14; tail = (1 - abs(u)) * .42 * max(0, (v - .80) / .20)
            out.append((px + u * W/2 * (1 - .10 * v) + x * (1 - .0 * u) - tail * .25, py + (.05 + .24 * v) * math.sin(6 * v + u * 1.7 - f * .37 + ph) + .05 * math.sin(14 * v - u * 4 - f * .7), H + z + .07 * u * math.sin(5 * v - f * .33 + ph) * v + tail * .9))
        return out
    return row
BL = ((0.002,0.040,0.170), (0.005,0.085,0.36), (0.75,0.42,0.06), (0.34,0.16,0.02)); RD = ((0.22,0.007,0.005), (0.46,0.016,0.011), (0.018,0.014,0.014), (0.004,0.003,0.003))
wood = painted('pole', (0.012,0.007,0.004), (0.075,0.040,0.020), .6, 0, 4, .4, stretch=(2,2,.3)); brass = painted('brass', (0.12,0.06,0.012), (0.55,0.33,0.08), .3, .95, 10, .2); iron = painted('iron', (0.010,0.010,0.011), (0.07,0.065,0.06), .4, .9, 8, .3)
cl = []; BX, BY, BH = 1.62, 4.0, 4.55
for sx_, c, metal, ph in ((-1, BL, brass, 0.0), (1, RD, iron, 1.7)):
    x = -1.70 if sx_ < 0 else 1.18; tube('arm', [(x, BY, BH), (x, BY + .42, BH)], .024, wood, 12); tube('pole', [(x, BY + .42, gz(x, BY) - .3), (x, BY + .42, 2.4), (x + .02, BY + .42, BH + .25)], [.055,.05,.042], wood, 16); tube('bar', [(x - .72, BY, BH), (x + .72, BY, BH)], .028, wood, 12)
    lathe('finial', [(0,0),(.05,.0),(.03,.06),(.065,.11),(.05,.19),(.0,.36)], metal, 16, (x + .02, BY + .42, BH + .23))
    for e in (-.72, .72): bpy.ops.mesh.primitive_uv_sphere_add(radius=.048, location=(x + e, BY, BH)); bpy.context.object.data.materials.append(metal)
    cl.append(Cloth('banner', 28, 70, cloth_mat('banner', *c), banner(x, BY, BH - .02, 1.28, 2.75, ph)))

# --- the two of them
def add_walk(arm, start, blend, phase):
    with bpy.data.libraries.load(D + 'male_outfit_tabard.blend', link=False) as (src, dst): dst.actions = ['Walk']
    act = dst.actions[0]; st = arm.animation_data.nla_tracks.new().strips.new('walk', start, act)
    if act.slots and hasattr(st, 'action_slot'): st.action_slot = act.slots[0]
    st.action_frame_start, st.action_frame_end = 0, 32; st.repeat = 5; st.frame_start = start - phase; st.extrapolation = 'NOTHING'
    st.use_animated_influence = True      # nothing until start, then eased in
    for f, v in ((start, 0), (start + blend, 1)): st.influence = v; st.keyframe_insert('influence', frame=f)
men = []
for x, c, nm in ((-.40, BL, 'blue'), (.40, RD, 'red')):
    r, a, ms = hero(D + 'male_outfit_tabard.blend', 'Idle', rng=(15, 45), scale=2.6 if x < 0 else 2.9); own(ms); tint(pick(ms, 'chest', 'legs', 'arms'), tuple(q * 1.5 for q in c[1]), .2, .42)
    r.location = (x, 0, gz(x, 0)); r.rotation_euler[2] = math.pi; men.append((r, a, ms, c, nm))
r, a = men[1][:2]; add_walk(a, GO, 11, 9)
def heading(f): return math.pi - math.radians(44 * ease((f - GO + 3) / 16) - 35 * ease((f - GO - 18) / 30))      # turns to his right, then on past the scarlet banner
feet = [next(b for b in a.pose.bones if b.name == n) for n in ('L_Foot', 'R_Foot')]; loc = Vector((.40, 0, 0)); prev = None; path = {}; slide = 0; st = None
for f in range(0, 122):       # the planted foot decides where he is: it never slides
    s.frame_set(f); R = Matrix.Rotation(heading(f), 4, 'Z'); am = r.matrix_world.inverted() @ a.matrix_world; p = [R @ (am @ b.head) for b in feet]
    if prev:
        if st is None or p[1 - st].z < p[st].z - .008: st = 0 if p[0].z < p[1].z else 1
        dl = prev[st] - p[st]; loc = loc + Vector((dl.x, dl.y, 0)) if f > GO - 5 else loc
    path[f] = loc.copy(); prev = p
sp_ = [(path[f+1] - path[f]).length for f in range(0, 121)]
print('NOTE red path', [tuple(round(q, 2) for q in path[f][:2]) for f in (0, 30, 45, 60, 90, 120)], 'metres per frame at 60-110: %.4f (clip %.4f)' % (sum(sp_[60:110]) / 50, WALK), 'before leaving %.4f' % sum(sp_[:25]))
bake(r, 'location', lambda f: Vector((path[f].x, path[f].y, gz(path[f].x, path[f].y)))); bake(r, 'rotation_euler', heading, index=2)
# the blue one looks after him, a little
e = link(bpy.data.objects.new('look', None)); pb = next(b for b in men[0][1].pose.bones if 'head' in b.name.lower()); k = pb.constraints.new('COPY_ROTATION'); k.target = e; k.mix_mode = 'AFTER'; k.owner_space = 'LOCAL'; k.target_space = 'WORLD'
bake(e, 'rotation_euler', lambda f: math.radians(-48 * ease((f - 58) / 26)), index=1)
def cloak(r, a, ph):
    top = next(b for b in a.pose.bones if any(n in b.name.lower() for n in ('spine2', 'spine_2', 'chest', 'spine02', 'neck')))
    ref = {}
    def row(f, v):
        M = r.matrix_world; q = (M.inverted() @ a.matrix_world @ top.head)
        if 'z' not in ref: ref['z'] = (q.x, q.y, 1.47)
        W = M.inverted().to_3x3() @ Vector((1, .25, 0)); out = []; lift = v ** 1.7
        for i in range(37):
            u = -1 + i / 18; an = u * math.radians(104 - 26 * v); rx = .255 + .17 * v ** .8; ry = .165 + .27 * v ** .62; zt = 1.50 - .115 * abs(u) ** 2.2 - .02 * (1 - abs(u))
            p = Vector((rx * math.sin(an), ry * math.cos(an) + .035, zt - v * 1.16)); p.x += q.x; p.y += q.y - .02
            p += W * (lift * (.30 + .10 * math.sin(f * .27 + ph)) + .045 * v * math.sin(7 * v + 3 * u - f * .42 + ph)); p.y += v * (.035 * math.sin(u * 13 + ph) + .05 * math.sin(6 * v - 2.5 * u - f * .39 + ph)); p.z += lift * (.10 + .05 * math.sin(f * .31 + u * 2 + ph))
            out.append(tuple(M @ p))
        return out
    return row
for i, (r_, a_, ms, c, nm) in enumerate(men): cl.append(Cloth('cloak ' + nm, 36, 34, cloth_mat('cloak ' + nm, *c), cloak(r_, a_, i * 2.1)))
print('NOTE bones', [b.name for b in men[0][1].pose.bones][:14])

# --- seed heads and leaves on the wind
lv = [(random.uniform(-6, 6), random.uniform(-3.5, 5), random.uniform(.1, 3.2), random.uniform(.07, .15), random.uniform(0, 6), random.uniform(.006, .016)) for _ in range(70)]
lm = bpy.data.meshes.new('leaves'); lm.materials.append(painted('leaf', (0.03,0.012,0.004), (0.20,0.075,0.02), .8)); link(bpy.data.objects.new('leaves', lm)).cycles.use_motion_blur = False
def leaves(f):
    V, F = [], []
    for x, y, z, sp, ph, r_ in lv:
        c = Vector(((x + 6 + sp * f) % 12 - 6, y + .3 * math.sin(f * .06 + ph), z + .18 * math.sin(f * .13 + ph * 2))); R = Matrix.Rotation(f * .5 + ph, 3, (math.sin(ph), math.cos(ph), .5)); i = len(V)
        V += [tuple(c + R @ Vector(q) * r_) for q in ((-1.6,0,0),(0,-.7,.2),(1.6,0,0),(0,.7,.2))]; F.append((i, i+1, i+2, i+3))
    lm.clear_geometry(); lm.from_pydata(V, [], F); lm.update()

# --- light: the last sun low behind them, night in front
light('AREA', (-.6, 16, 1.7), (0, 0, 1.6), 3600, (1, .33, .09), 3)
light('AREA', (-4.6, 4.5, 3.6), (0, .5, 1.2), 190, (1, .42, .16), 1.0); light('AREA', (4.8, 5.0, 3.8), (.6, 1, 1.3), 210, (1, .34, .13), 1.0)
light('AREA', (-3.0, -6.5, 4.8), (0, 2, 1.8), 900, (0.16, 0.46, 0.80), 3)
light('AREA', (2.6, -4.6, 2.6), (.3, .6, 1.0), 190, (0.36, 0.50, 0.66), 2)
fog('haze', (-11,-6,-1.5), (11,17,8), 0.006, (1,.93,.88), .55, .25, drift=(-1.6,0,0)); fog('low', (-11,2.2,-1.5), (11,16,.9), .11, (1,.92,.86), .45, .55, contrast=(.40,.70), height=(-.1,.75), drift=(-2.2,0,.1))
camera(s, lambda f: lerp((-.10,-8.3,1.05), (.04,-7.5,1.12), f/120), lambda f: lerp((0,0,2.02), (.05,0,1.98), f/120), lambda f: (0, .15, 1.2), 50, 1.4)
def per(f):
    grass(f); leaves(f)
    for c in cl: c.update(f)
render(s, o, per)
