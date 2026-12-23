"""Shot K, "It was still light when you sat down": one sitting at the old PC, from a gold afternoon to deep night in four seconds.
The window behind the monitor carries the sky; the sun slides over the desk; the lamp comes on; the hands of the alarm clock run."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.0015, 0.0035, 0.008)); random.seed(47)
# T: hour of the day, 15:30 at frame 1 to 03:00 at the end; it holds for a moment, runs, then settles
def T(f):
    P = [(0,15.5),(14,15.9),(34,17.1),(56,18.4),(72,19.6),(92,23.0),(112,26.6),(122,27.0)]      # slow through the sunset, quick through the night
    for i, ((a, x), (b, y)) in enumerate(zip(P, P[1:])):
        if f <= b:
            sl = lambda j: 0 if j in (0, len(P)-1) else (P[j+1][1]-P[j-1][1])/(P[j+1][0]-P[j-1][0]); u = (f-a)/(b-a); h = b-a; return (2*u**3-3*u*u+1)*x + (u**3-2*u*u+u)*h*sl(i) + (3*u*u-2*u**3)*y + (u**3-u*u)*h*sl(i+1)
    return P[-1][1]
def key(h, stops):
    for (a, x), (b, y) in zip(stops, stops[1:]):
        if h <= b: u = ease((h - a) / (b - a)); return tuple(p + (q - p) * u for p, q in zip(x, y)) if isinstance(x, tuple) else x + (y - x) * u
    return stops[-1][1]
flick = lambda f: 1 + 0.06 * math.sin(f * 2.1) + 0.04 * math.sin(f * 0.83 + 1)
scr = room(s, flick, glow_e=110, keyboard=(-.35, -1.85, 0)); beige, dark, wood = M['beige'], M['dark'], M['wood']
cds((-2.9, -1.0, 0), 6); mug((2.35, -.55, 0))
# --- the wall with a window in it
wall = painted('wall', (0.10,0.125,0.14), (0.20,0.235,0.25), 0.85, 0, 0.35, 0.15); white = painted('frame', (0.30,0.27,0.22), (0.5,0.46,0.38), 0.5, 0, 1.2, 0.12)
x0, x1, z0, z1 = -3.0, 3.2, 5.85, 12.4
for a, b in (((-14,6,-6),(x0,6.5,18)), ((x1,6,-6),(14,6.5,18)), ((x0,6,-6),(x1,6.5,z0)), ((x0,6,z1),(x1,6.5,18))): box('wall', a, b, wall, 0)
for a, b in (((x0-.22,5.85,z0-.05),(x0+.08,6.3,z1+.2)), ((x1-.08,5.85,z0-.05),(x1+.22,6.3,z1+.2)), ((x0-.3,5.5,z0-.2),(x1+.3,6.45,z0)), ((x0,6.05,(z0+z1)/2+.9),(x1,6.25,(z0+z1)/2+1.08)), (((x0+x1)/2-.09,6.05,z0),((x0+x1)/2+.09,6.25,z1))): box('frame', a, b, white, .04)
cloth = painted('cloth', (0.16,0.045,0.025), (0.42,0.14,0.07), 0.9, 0, 1.2, 0.2, stretch=(3,1,.4))
def curtain(xa, xb):
    n = 60; V = []; 
    for j in range(2):
        for i in range(n + 1):
            u = i / n; w = 1 if j else 1.0; V.append((xa + (xb - xa) * u, 5.55 + .13 * math.sin(u * 31 + xa), (z1 + .6) if j else z0 - 1.1))
    return mesh('curtain', V, [(i, i+1, n+2+i, n+1+i) for i in range(n)], cloth, True)
curtain(x0 - 1.7, x0 + .35); curtain(x1 - .35, x1 + 1.7)
# a small plant on the sill, dark against the sky
pot = painted('pot', (0.10,0.03,0.015), (0.32,0.11,0.05), 0.6); leaf = painted('leaf', (0.01,0.03,0.01), (0.04,0.11,0.03), 0.5)
lathe('pot', [(0,0),(.26,0),(.36,.55),(.40,.55),(.40,.66),(.33,.66),(.3,.5),(0,.5)], pot, 32, (2.35, 5.85, z0))
for i in range(13):
    a = random.uniform(0, 6.28); L_ = random.uniform(.5, 1.25); r = random.uniform(.25, .6)
    tube('leaf', [(2.35 + r*math.cos(a)*u**1.4, 5.85 + .3*r*math.sin(a)*u, z0 + .5 + L_*(u - .35*u*u)) for u in [k/8 for k in range(9)]], [.055*math.sin(math.pi*min(1, .12+u*.88)) + .006 for u in [k/8 for k in range(9)]], leaf)
# --- the sky: a painted board far outside, two colours that follow the hour, clouds, stars
HI = [(15.5,(0.16,0.42,0.75)),(17.2,(0.22,0.32,0.55)),(18.4,(0.10,0.09,0.26)),(19.6,(0.012,0.018,0.06)),(21,(0.004,0.008,0.026)),(27,(0.004,0.009,0.03))]
LO = [(15.5,(0.75,0.80,0.72)),(17.2,(1.25,0.62,0.20)),(18.3,(1.35,0.28,0.06)),(19.2,(0.40,0.09,0.10)),(20.4,(0.018,0.026,0.07)),(27,(0.012,0.024,0.06))]
CL = [(15.5,(1.1,1.0,0.85)),(17.2,(1.6,0.75,0.28)),(18.3,(1.2,0.22,0.10)),(19.4,(0.10,0.04,0.08)),(20.6,(0.012,0.016,0.04)),(27,(0.012,0.018,0.045))]
m, t = new_mat('sky'); sep = t.n('ShaderNodeSeparateXYZ', {0: t.n('ShaderNodeTexCoord').outputs['Object']})
def rgb(name, stops):
    c = t.n('ShaderNodeCombineXYZ'); c.name = name
    for i in range(3):
        v = t.n('ShaderNodeValue'); v.name = name + str(i); bake(m.node_tree, 'nodes["%s%d"].outputs[0].default_value' % (name, i), lambda f, i=i: key(T(f), stops)[i]); t.t.links.new(v.outputs[0], c.inputs[i])
    return c.outputs[0]
g_ = t.n('ShaderNodeMapRange', {0: sep.outputs[2], 1: 9.0, 2: 24.0}, interpolation_type='SMOOTHSTEP').outputs[0]
mix = lambda f, a, b: t.n('ShaderNodeMix', {0: f, 4: a, 5: b}, data_type='VECTOR').outputs[1]
base = mix(g_, rgb('lo', LO), rgb('hi', HI))
cp = t.n('ShaderNodeMapping', {'Vector': t.n('ShaderNodeTexCoord').outputs['Object'], 'Scale': (.11, 1, .34)}); bake(m.node_tree, 'nodes["%s"].inputs[1].default_value' % cp.name, lambda f: .13 * (T(f) - 15.5), index=0)
cn = t.n('ShaderNodeTexNoise', {'Vector': cp.outputs[0], 'Scale': 1.15, 'Detail': 6, 'Distortion': .5}).outputs[0]
cf = t.math('MULTIPLY', t.n('ShaderNodeMapRange', {0: cn, 1: .50, 2: .68}).outputs[0], .85)
base = mix(cf, base, rgb('cl', CL))
vo = t.n('ShaderNodeTexVoronoi', {'Vector': t.n('ShaderNodeTexCoord').outputs['Object'], 'Scale': 1.05}); st = t.n('ShaderNodeValue'); st.name = 'star'; bake(m.node_tree, 'nodes["star"].outputs[0].default_value', lambda f: 1.6 * ease((T(f) - 19.3) / 1.6))
star = t.math('MULTIPLY', t.math('MULTIPLY', t.math('LESS_THAN', vo.outputs[0], .06), st.outputs[0]), t.math('SUBTRACT', 1, cf))
em = t.n('ShaderNodeAddShader', {0: t.n('ShaderNodeEmission', {0: base, 1: 1.25}).outputs[0], 1: t.n('ShaderNodeEmission', {0: (0.8,0.9,1,1), 1: star}).outputs[0]}); t.n('ShaderNodeOutputMaterial', {0: em.outputs[0]})
sky = mesh('sky', [(-40,40,-8),(40,40,-8),(40,40,45),(-40,40,45)], [(0,1,2,3)], m)
# roofs and trees across the road, one window that lights up
blk = painted('out', (0.006,0.007,0.010), (0.016,0.016,0.02), 0.95)
def cut(pts, y): mesh('roofs', [(x, y, z) for x, z in pts], [tuple(range(len(pts)))], blk)
cut([(-20,-6),(-20,9.6),(-9,9.6),(-6.5,12.0),(-3.9,9.7),(-3.6,9.7),(-3.6,-6)], 30); cut([(-5,-6),(-5,9.2),(1.4,9.2),(3.9,11.3),(4.3,10.95),(4.3,12.0),(4.8,12.0),(4.8,10.5),(6.6,9.1),(14,9.1),(14,-6)], 28)
lw, lt = new_mat('lit'); v = lt.n('ShaderNodeValue'); v.name = 'v'; bake(lw.node_tree, 'nodes["v"].outputs[0].default_value', lambda f: 3.2 * (ease((T(f) - 18.7) / .25) - ease((T(f) - 23.2) / .2))); lt.n('ShaderNodeOutputMaterial', {0: lt.n('ShaderNodeEmission', {0: (1,.52,.16,1), 1: v.outputs[0]}).outputs[0]})
box('lit', (2.6,27.8,9.3), (3.3,27.9,10.1), lw, 0)
# --- sun and moon: discs on the sky, and the light they throw in
def disc(name, col, k, r, pos):
    d = lathe(name, [(0,.0),(r,.0),(r,.02)], emit(name, col, k), 48); d.rotation_euler[0] = math.pi/2; bake(d, 'location', pos); d.visible_shadow = False; return d
sp = lambda f: Vector((-3.6 + 1.05 * (T(f) - 15.5), 38, 21.5 - 4.4 * (T(f) - 15.5) - .15 * (T(f) - 15.5) ** 2))
disc('sun', (1,.62,.24), 16, 1.15, sp)
mp_ = lambda f: Vector((5.2 - 1.15 * (T(f) - 19.5), 39, 9.0 + 2.5 * (T(f) - 19.5) - .17 * (T(f) - 19.5) ** 2))
disc('moon', (.80,.90,1), 2.6, .95, mp_)
sun = light('SUN', (0,20,20), None, 1, (1,1,1), 0.012); SC = [(15.5,(1,.86,.62)),(17.2,(1,.55,.20)),(18.2,(1,.25,.06))]
sun.data.angle = math.radians(1.6) if hasattr(sun.data, 'angle') else 0; sun.rotation_mode = 'QUATERNION'
def sdir(f):       # from the window over the desk; it sinks and swings
    h = T(f) - 15.5; el = math.radians(max(6, 52 - 15.5 * h)); az = math.radians(-14 + 11 * h); return Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), -math.sin(el)))
bake(sun, 'rotation_quaternion', lambda f: sdir(f).to_track_quat('-Z', 'Y')); bake(sun.data, 'energy', lambda f: 11 * (1 - ease((T(f) - 17.6) / .9)))
for i in range(3): bake(sun.data, 'color', lambda f, i=i: key(T(f), SC)[i], index=i)
day = light('AREA', (0.1, 5.6, 9.2), (0, -6, 1.5), 1, (1,1,1), 6); day.data.shape = 'RECTANGLE'; day.data.size_y = 6; day.visible_camera = False
bake(day.data, 'energy', lambda f: key(T(f), [(15.5,1500.),(17.2,1000.),(18.4,420.),(19.6,70.),(21,45.),(27,60.)]))
fill = light('AREA', (-6,-13,8), (0,0,2.5), 1, (1,1,1), 7); bake(fill.data, 'energy', lambda f: key(T(f), [(15.5,1500.),(17.2,1000.),(18.4,520.),(19.6,230.),(21,170.),(27,170.)]))
FC = [(15.5,(.98,.92,.80)),(17.2,(1,.68,.40)),(18.3,(.95,.42,.30)),(19.6,(.20,.28,.46)),(27,(.18,.30,.48))]
for l in (day, fill):
    for i in range(3): bake(l.data, 'color', lambda f, i=i: key(T(f), FC)[i], index=i)
# --- the lamp that comes on at dusk (behind the right speaker), as in the other shots
on = lambda f: ease((T(f) - 18.55) / .12)
for l, e in ((light('POINT', (4.4,4.2,3.0), None, 1, (1,.40,.10), .4), 70), (light('AREA', (5.6,-1.0,5.2), (0.9,-3.0,.8), 1, (1,.42,.12), 1.0), 170)): bake(l.data, 'energy', lambda f, e=e: e * on(f))
# --- the twin-bell alarm clock on the desk
C = Matrix.Translation((1.62, -3.3, 0)) @ Matrix.Rotation(math.radians(-10), 4, 'Z'); A = []
brass = painted('brass', (0.32,0.16,0.04), (0.75,0.45,0.14), 0.25, 1, 2, 0.05); red = painted('cred', (0.16,0.02,0.012), (0.42,0.06,0.035), 0.3, 0, 1.4, 0.05); face = painted('cface', (0.62,0.57,0.44), (0.78,0.73,0.60), 0.6, 0, 1, 0.02); ink = painted('ink', (0.008,0.007,0.006), (0.02,0.018,0.015), 0.5)
R0 = .74; Z0 = .92
def ylathe(name, prof, mat, at): q = lathe(name, prof, mat, 48); q.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.pi/2, 4, 'X'); A.append(q); return q     # +z of the profile looks at the camera
ylathe('cbody', [(0,-.32),(R0-.06,-.32),(R0,-.24),(R0,.24),(R0-.03,.30),(R0-.09,.30),(R0-.10,.24)], red, (0,0,Z0)); ylathe('cface', [(R0-.09,.225),(0,.225)], face, (0,0,Z0))
for sx in (-1, 1):
    b = lathe('bell', [(0,.24),(.14,.22),(.25,.12),(.29,0),(.27,0),(0,.05)], brass, 32); b.matrix_world = Matrix.Translation((sx*.42,0,Z0+.66)) @ Matrix.Rotation(sx*math.radians(28), 4, 'Y'); A.append(b)
    A.append(tube('foot', [(sx*.42,0,Z0-.55),(sx*.62,0,.03)], [.05,.07], brass))
A.append(tube('handle', [(.42*math.cos(a),0,Z0+.92+.26*math.sin(a)) for a in [math.pi*k/14 for k in range(15)]], .03, brass)); A.append(box('hammer', (-.05,-.05,Z0+.72), (.05,.05,Z0+1.0), brass, .02))
for h in range(12):
    a = h * math.pi / 6; r1 = R0 - .13; r2 = r1 - (.12 if h % 3 == 0 else .07); w = .022 if h % 3 == 0 else .012
    k = box('tick', (-w,-.012,r2), (w,.012,r1), ink, 0); k.matrix_world = Matrix.Translation((0,-.235,Z0)) @ Matrix.Rotation(a, 4, 'Y'); A.append(k)
for q in A: q.matrix_world = C @ q.matrix_world
def hand(L_, w, y, turn, mat=ink):
    e = link(bpy.data.objects.new('hand', None)); e.matrix_world = C @ Matrix.Translation((0, y, Z0)); q = box('hand', (-w,-.012,-.09), (w,.012,L_), mat, .008); p = link(bpy.data.objects.new('spin', None)); p.parent = e; q.parent = p
    bake(p, 'rotation_euler', lambda f: turn(f), index=1)
hand(.34, .032, -.255, lambda f: (T(f) % 24) / 12 * 2 * math.pi if T(f) < 24 else T(f) / 12 * 2 * math.pi); hand(.52, .02, -.28, lambda f: T(f) * 2 * math.pi)
cl = light('AREA', C @ Vector((1.9,-2.6,2.4)), C @ Vector((0,0,Z0)), 1, (1,.55,.24), .7); bake(cl.data, 'energy', lambda f: 26 * on(f))      # the lamp on the clock face
fog('air', (-13,-15,-1), (13,5.4,14), 0.0042, (1,1,1), 0.2, 0.3, drift=(0.8,0,0.4)); dust(34, ((-3,-5,.6),(3,-1,6.5)), (1,.8,.5), 1.0)
go = lambda f: 0.5 * f / 120 + 0.5 * ease(f / 120)
cam = camera(s, lambda f: lerp((0.75,-16.6,4.6), (0.10,-15.0,4.1), go(f)), lambda f: lerp((0.15,0,4.75), (0.08,0,4.35), go(f)), lambda f: (0, 0, CZ), 50, 0.55)
corners(s, o, cam, scr); render(s, o)
