"""Shot C, "The old monitor": a CRT lights a dark bedroom, about the year 2000. Units: 1 = 10 cm.
Writes the four screen corners per frame (pixels, 1080x1920, origin top left) to --corners FILE."""
import os, sys, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from bpy_extras.object_utils import world_to_camera_view
o = args(); s = setup(o); world(s, (0.0015, 0.004, 0.009)); random.seed(11)
flick = lambda f: 1 + 0.10 * math.sin(f * 2.1) + 0.07 * math.sin(f * 0.83 + 1) + (0.28 if f in (9, 10, 52, 53, 88) else 0) - (0.35 if f in (12, 55, 56, 91) else 0)

beige = painted('beige', (0.36,0.25,0.125), (0.62,0.46,0.26), 0.42, 0, 0.5, 0.08)
dark = painted('dark', (0.008,0.009,0.011), (0.03,0.032,0.038), 0.5, 0, 2, 0.1)
wood = painted('desk', (0.035,0.016,0.008), (0.15,0.075,0.035), 0.33, 0, 0.55, 0.25, stretch=(0.35,2.6,1))
# --- monitor: screen centre at z=3.1, front at y=0. The screen plane is 3.4 x 2.55 (4:3)
SW, SH, CZ = 3.4, 2.55, 3.15
def frame_ring(w, h, y, r, n=7):
    pts = []
    for cx, cz, a0 in ((w-r, h-r, 0), (-w+r, h-r, 90), (-w+r, -h+r, 180), (w-r, -h+r, 270)):
        for i in range(n): a = math.radians(a0 + 90 * i / (n - 1)); pts.append((cx + r * math.cos(a), y, cz + r * math.sin(a)))
    return pts
rings = [frame_ring(1.0,.9,4.1,.3), frame_ring(1.25,1.1,3.9,.3), frame_ring(1.75,1.5,2.0,.3), frame_ring(2.16,1.78,.75,.22), frame_ring(2.28,1.9,.62,.2),
         frame_ring(2.3,1.92,.10,.2), frame_ring(2.22,1.84,.0,.18), frame_ring(1.86,1.44,-.02,.16), frame_ring(1.80,1.375,.06,.14), frame_ring(1.70,1.275,.20,.06)]
N = 28; V = [p for r in rings for p in r]
F = [(k*N+i, (k+1)*N+i, (k+1)*N+(i+1)%N, k*N+(i+1)%N) for k in range(len(rings)-1) for i in range(N)] + [tuple(range(N))]
mon = mesh('case', V, F, beige, True); mon.location = (0, 0, CZ); mon.data.materials.append(dark)
for i, p in enumerate(mon.data.polygons):
    if i >= 8 * N and i < 9 * N: p.material_index = 1
chin = box('chin', (-2.2,.05,-2.32), (2.2,.8,-1.88), beige, 0.1); chin.location = (0, 0, CZ)
lathe('neck', [(.9,.75),(.7,.5),(1.5,.28),(1.75,.12),(1.75,0)], beige, 40, (0, 1.6, 0.08))
for x in (0.7, 1.0, 1.3): box('btn', (x,-.02,CZ-2.17), (x+.2,.1,CZ-2.05), beige, 0.03)
lathe('led', [(0,.04),(.032,.02),(.036,0)], emit('led', (0.1,1,0.25), 5), 12, (1.75, .04, CZ-2.11)).rotation_euler[0] = math.pi/2
for i in range(9): box('vent', (1.0,1.2+i*.22,CZ+1.55), (1.9,1.28+i*.22,CZ+1.72), dark, 0.02)
# screen: a hazy blue-green picture, never readable; replaced by the edit through the corner file
m, t = new_mat('screen'); uv = t.n('ShaderNodeTexCoord').outputs['Object']; sep = t.n('ShaderNodeSeparateXYZ', {0: uv})
mp = t.n('ShaderNodeMapping', {'Vector': uv, 'Scale': (1, 1, 1)})
for f, v in ((1, (0,0,0)), (120, (0.9,0.6,0.35))): mp.inputs['Location'].default_value = v; mp.inputs['Location'].keyframe_insert('default_value', frame=f)
nz = t.n('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': 1.1, 'Detail': 5, 'Distortion': 0.7}).outputs[0]
col = t.ramp(nz, [(0.34,(0.0,0.018,0.035)),(0.52,(0.0,0.12,0.14)),(0.72,(0.10,0.60,0.46))])
line = t.math('ADD', 0.86, t.math('MULTIPLY', t.math('SINE', t.math('MULTIPLY', sep.outputs[2], 210)), 0.14))
r2 = t.math('ADD', t.math('POWER', t.math('DIVIDE', sep.outputs[0], 1.9), 2), t.math('POWER', t.math('DIVIDE', sep.outputs[2], 1.45), 2))
ph = t.n('ShaderNodeValue'); ph.name = 'roll'; bake(m.node_tree, 'nodes["roll"].outputs[0].default_value', lambda f: f * 0.055)
roll = t.math('POWER', t.math('ADD', 0.5, t.math('MULTIPLY', t.math('SINE', t.math('ADD', t.math('MULTIPLY', sep.outputs[2], 2.2), ph.outputs[0])), 0.5)), 6)
line = t.math('ADD', line, t.math('MULTIPLY', roll, 0.45))   # the slow bright bar of an old tube
fk = t.n('ShaderNodeValue'); fk.name = 'fk'; bake(m.node_tree, 'nodes["fk"].outputs[0].default_value', flick)
e = t.n('ShaderNodeEmission', {0: col, 1: t.math('MULTIPLY', t.math('MULTIPLY', t.math('MULTIPLY', line, t.math('SUBTRACT', 1.1, t.math('MULTIPLY', r2, 0.45))), 1.9), fk.outputs[0])})
t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]})
scr = mesh('screen', [(-SW/2,0,-SH/2),(SW/2,0,-SH/2),(SW/2,0,SH/2),(-SW/2,0,SH/2)], [(0,1,2,3)], m); scr.location = (0, 0.15, CZ)
L = light('AREA', (0, -0.12, CZ), (0, -6, CZ - 1.2), 150, (0.20, 0.80, 0.78), 2.6)
bake(L.data, 'energy', lambda f: 150 * flick(f))

# --- desk and things on it
box('desk', (-9,-4.6,-.4), (9,5.2,0), wood, 0.06)
kb = [box('kb', (-2.35,-1.0,0), (2.35,.62,.2), beige, 0.09)]
key = painted('key', (0.25,0.21,0.145), (0.45,0.39,0.28), 0.4, 0, 1, 0.03); key2 = painted('key2', (0.13,0.12,0.10), (0.24,0.22,0.185), 0.4, 0, 1, 0.03)
ks = []
for r in range(6):
    x = -2.2
    while x < 2.12:
        w = .19
        if r == 0 and -1.2 < x < -1.0: w = 1.25
        elif random.random() < 0.10 or r in (0,): w = .29
        w = min(w, 2.2 - x); y = -.86 + r * .23 + (0.06 if r == 5 else 0)
        k = box('key', (x+.012,y,.19), (x+w-.012,y+.2,.30 + r*.012), key2 if (w > .2 and w < 1) or r == 5 else key, 0.03, 2); ks.append(k); x += w + .008
for k in kb + ks: k.location = (-.25, -2.35, 0); k.rotation_euler = (math.radians(3), 0, math.radians(4))
mug = painted('mug', (0.10,0.014,0.01), (0.34,0.05,0.03), 0.22, 0, 1.2, 0.05)
MUG = (2.12, -.75, 0)
lathe('mug', [(0,.02),(.36,.0),(.42,.05),(.44,.95),(.42,1.0),(.38,.95),(.37,.75)], mug, 40, MUG)
lathe('coffee', [(.375,.76),(0,.76)], painted('coffee', (0.01,0.004,0.002), (0.02,0.008,0.004), 0.08), 40, MUG)
tube('ear', [(MUG[0]+.42+.3*math.sin(a), MUG[1]-.05, .5+.3*math.cos(a)) for a in [math.pi*i/14 for i in range(15)]], .06, mug)
lathe('mouse', [(0,0),(.3,0),(.33,.1),(.26,.24),(.1,.31),(0,.32)], beige, 32, (2.45,-2.75,0)).scale = (.9,1.4,1)
# CD stack, loose discs, notebook, pencil, speakers
disc = painted('disc', (0.35,0.37,0.4), (0.7,0.72,0.75), 0.13, 1.0, 1, 0.02)
for i in range(7): c = box('case', (-3.45+random.uniform(-.07,.07),-1.6,i*.105), (-2.25+random.uniform(-.07,.07),-.4,i*.105+.095), dark if i % 3 else key2, 0.015); 
lathe('cd', [(.09,.76),(.58,.765),(.6,.75)], disc, 60, (-2.86,-1.0,0))
paper = painted('paper', (0.38,0.36,0.30), (0.6,0.57,0.48), 0.8, 0, 1, 0.05)
nb = box('note', (-1.1,-.8,0), (1.1,.8,.09), paper, 0.02); nb.location = (-2.9,-3.1,0); nb.rotation_euler[2] = math.radians(17)
pc = tube('pencil', [(-3.3,-3.3,.15),(-2.2,-2.8,.15)], .045, painted('pencil', (0.4,0.2,0.02), (0.75,0.42,0.05), 0.4))
for sx_ in (-1, 1):
    box('speaker', (sx_*3.25-.55,.4,0), (sx_*3.25+.55,1.7,2.3), beige, 0.12)
    lathe('cone', [(.42,.0),(.36,.03),(.14,-.10),(0,-.06)], dark, 32, (sx_*3.25,.38,1.0)).rotation_euler[0] = math.pi/2
tube('cable', [(3.3,1.6,.1),(3.9,.2,.05),(3.7,-1.2,.05),(4.3,-2.4,.05),(4.0,-4.6,.05)], .045, dark)
# --- the wall: unreadable posters, a shelf, a night window with blinds of moonlight, warm fairy lights
wall = painted('wall', (0.045,0.065,0.085), (0.10,0.135,0.16), 0.85, 0, 0.35, 0.15)
box('wall', (-14,6,-6), (14,6.4,16), wall, 0)
def poster(x, z, w, h, seed, warm):
    m, t = new_mat('poster'); c = t.n('ShaderNodeTexCoord').outputs['Object']
    nz = t.n('ShaderNodeTexNoise', {'Vector': c, 'Scale': 0.75, 'Detail': 3, 'Distortion': 1.8, 'W': seed}, noise_dimensions='4D').outputs[0]
    cs = [(0.02,0.03,0.05),(0.22,0.07,0.03),(0.55,0.28,0.09)] if warm else [(0.015,0.03,0.05),(0.05,0.17,0.2),(0.35,0.45,0.4)]
    b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': t.ramp(nz, list(zip((0.38,0.52,0.66), cs))), 'Roughness': 0.45}); t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]})
    p = box('poster', (x-w/2,5.93,z-h/2), (x+w/2,5.99,z+h/2), m, 0); return p
poster(-2.5, 7.3, 2.7, 3.8, 3, True).rotation_euler[1] = 0.02; poster(1.15, 7.7, 2.3, 3.2, 8, False).rotation_euler[1] = -0.03
box('shelf', (2.6,4.6,5.9), (7,6,6.05), wood, 0.03); x = 2.75
while x < 6.5:
    w = random.uniform(.14,.36); hh = random.uniform(1.0,1.6)
    box('book', (x,4.8,6.05), (x+w,5.9,6.05+hh), painted('bk', (0.02,0.02,0.03), random.choice([(0.22,0.05,0.03),(0.05,0.14,0.16),(0.2,0.13,0.05),(0.1,0.1,0.12)]), 0.6, 0, 2), 0.02); x += w + .02
warm = emit('fairy', (1,0.36,0.07), 14)
pts = [(-5 + i * .5, 5.75, 9.6 - 0.55 * math.sin(math.pi * ((i % 10) / 10)) - .05 * i) for i in range(23)]
tube('string', pts, .015, dark)
for i, p in enumerate(pts[1::2]): lathe('bulb', [(0,-.13),(.055,-.08),(.045,0),(0,.03)], warm, 12, p)
light('AREA', (-7.5,-6,8), (-0.5,1,2.8), 1250, (0.20,0.27,0.36), 1.6)          # moonlight from the window, left
light('AREA', (5.6,1.5,4.6), (1.6,0.2,3.2), 330, (1,0.40,0.10), 1.0); light('POINT', (4.6,4.4,3.0), None, 60, (1,0.38,0.09), .4)             # a warm lamp hidden behind the right speaker
# a chair back in the near dark frames the shot
box('chair', (-4.6,-7.6,-2), (-1.9,-7.2,1.0), dark, 0.3).rotation_euler[2] = 0.1
fog('air', (-13,-13,-1), (13,5.9,14), 0.011, (0.9,1,1), 0.3, 0.3, drift=(0.8,0,0.4))
# dust in the light
dust = emit('dust', (0.35,1,0.85), 1.6); D = []
for i in range(38):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(.003,.009)); d = bpy.context.object; d.data.materials.append(dust)
    p = Vector((random.uniform(-3,3), random.uniform(-4.5,-1), random.uniform(.6,6.5))); q = p + Vector((random.uniform(-.7,.7), random.uniform(-.4,.4), random.uniform(-.3,.5)))
    d.location = p; d.keyframe_insert('location', frame=1); d.location = q; d.keyframe_insert('location', frame=120); linear(d)

go = lambda f: 0.4 * f / 120 + 0.6 * ease(f / 120)     # already moving on frame 1
cam = camera(s, lambda f: lerp((1.7,-13.4,5.3), (0.0,-8.35,3.3), go(f)), lambda f: lerp((0.05,0,3.35), (0,0,CZ+.12), go(f)), lambda f: (0, 0.1, CZ), 50, 0.42)
if o.get('corners'):
    out = {'size': [1080, 1920], 'fps': 30, 'order': ['top_left','top_right','bottom_right','bottom_left'], 'note': 'pixels, origin at the top left of the frame; the screen is 4:3', 'frames': {}}
    s.render.resolution_percentage = 100
    for f in range(1, 121):
        s.frame_set(f); mw = scr.matrix_world
        out['frames'][f] = [[round(q.x * 1080, 2), round((1 - q.y) * 1920, 2)] for q in (world_to_camera_view(s, cam, mw @ Vector(c)) for c in ((-SW/2,0,SH/2),(SW/2,0,SH/2),(SW/2,0,-SH/2),(-SW/2,0,-SH/2)))]
    json.dump(out, open(o['corners'], 'w'), indent=0); s.render.resolution_percentage = round(o['scale'] * 100)
    print('NOTE corners', out['frames'][1], out['frames'][120])
render(s, o)
