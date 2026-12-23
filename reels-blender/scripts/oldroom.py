"""The old PC room shared by the nostalgic shots G, H and I: monitor, desk, keyboard, speakers, wall. Units: 1 = 10 cm. Same monitor as shot C."""
import json
from common import *
from props import key_matrix, track
from bpy_extras.object_utils import world_to_camera_view
SW, SH, CZ = 3.4, 2.55, 3.15
HERE = os.path.dirname(os.path.abspath(__file__))
M = {}
def room(s, flick, glow=(0.20,0.80,0.78), glow_e=150, keyboard=(-.25,-2.35,4)):
    """builds the set; returns the screen object"""
    global beige, dark
    beige = painted('beige', (0.36,0.25,0.125), (0.62,0.46,0.26), 0.42, 0, 0.5, 0.08)
    dark = painted('dark', (0.008,0.009,0.011), (0.03,0.032,0.038), 0.5, 0, 2, 0.1)
    wood = painted('desk', (0.035,0.016,0.008), (0.15,0.075,0.035), 0.33, 0, 0.55, 0.25, stretch=(0.35,2.6,1))
    # --- monitor: screen centre at z=3.1, front at y=0. The screen plane is 3.4 x 2.55 (4:3)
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
    L = light('AREA', (0, -0.12, CZ), (0, -6, CZ - 1.2), glow_e, glow, 2.6)
    bake(L.data, 'energy', lambda f: glow_e * flick(f))

    # --- desk and things on it
    box('desk', (-9,-6.6,-.4), (9,5.2,0), wood, 0.06)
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
    for k in kb + ks: k.location = (keyboard[0], keyboard[1], 0); k.rotation_euler = (math.radians(3), 0, math.radians(keyboard[2]))
    lathe('mouse', [(0,0),(.3,0),(.33,.1),(.26,.24),(.1,.31),(0,.32)], beige, 32, (2.55,-2.75,0)).scale = (.9,1.4,1)
    for sx_ in (-1, 1):
        box('speaker', (sx_*3.25-.55,.4,0), (sx_*3.25+.55,1.7,2.3), beige, 0.12)
        lathe('cone', [(.42,.0),(.36,.03),(.14,-.10),(0,-.06)], dark, 32, (sx_*3.25,.38,1.0)).rotation_euler[0] = math.pi/2
    tube('cable', [(3.3,1.6,.1),(3.9,.2,.05),(3.7,-1.2,.05),(4.3,-2.4,.05),(4.0,-4.6,.05)], .045, dark)
    M.update(beige=beige, dark=dark, wood=wood); return scr
def mug(at, liquid=True, col=((0.10,0.014,0.01),(0.34,0.05,0.03))):
    mg = painted('mug', *col, 0.22, 0, 1.2, 0.05)
    lathe('mug', [(0,.02),(.36,.0),(.42,.05),(.44,.95),(.42,1.0),(.38,.95),(.37,.75)], mg, 40, at)
    lathe('coffee', [(.375,.76),(0,.76)], painted('coffee', (0.01,0.004,0.002), (0.02,0.008,0.004), 0.08), 40, at)
    tube('ear', [(at[0]+.42+.3*math.sin(a), at[1]-.05, at[2]+.5+.3*math.cos(a)) for a in [math.pi*i/14 for i in range(15)]], .06, mg)
def cds(at, n=7):
    disc = painted('disc', (0.35,0.37,0.4), (0.7,0.72,0.75), 0.13, 1.0, 1, 0.02); k2 = painted('cdc', (0.13,0.12,0.10), (0.24,0.22,0.185), 0.4, 0, 1, 0.03); x, y, z = at
    for i in range(n): a = random.uniform(-.07,.07); box('case', (x-.6+a,y-.6,z+i*.105), (x+.6+a,y+.6,z+i*.105+.095), M['dark'] if i % 3 else k2, 0.015)
    lathe('cd', [(.09,.02),(.58,.025),(.6,.01)], disc, 60, (x,y,z+n*.105))
def poster(x, z, w, h, seed, warm):
    m, t = new_mat('poster'); c = t.n('ShaderNodeTexCoord').outputs['Object']
    nz = t.n('ShaderNodeTexNoise', {'Vector': c, 'Scale': 0.75, 'Detail': 3, 'Distortion': 1.8, 'W': seed}, noise_dimensions='4D').outputs[0]
    cs = [(0.02,0.03,0.05),(0.22,0.07,0.03),(0.55,0.28,0.09)] if warm else [(0.015,0.03,0.05),(0.05,0.17,0.2),(0.35,0.45,0.4)]
    b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': t.ramp(nz, list(zip((0.38,0.52,0.66), cs))), 'Roughness': 0.45}); t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]})
    p = box('poster', (x-w/2,5.93,z-h/2), (x+w/2,5.99,z+h/2), m, 0); return p
def back_wall(col=((0.045,0.065,0.085),(0.10,0.135,0.16)), fairy=True, y=6.0):
    box('wall', (-14,y,-6), (14,y+.4,16), painted('wall', *col, 0.85, 0, 0.35, 0.15), 0); wood = M['wood']; dark = M['dark']
    box('shelf', (2.6,4.6,5.9), (7,6,6.05), wood, 0.03); x = 2.75
    while x < 6.5:
        w = random.uniform(.14,.36); hh = random.uniform(1.0,1.6)
        box('book', (x,4.8,6.05), (x+w,5.9,6.05+hh), painted('bk', (0.02,0.02,0.03), random.choice([(0.22,0.05,0.03),(0.05,0.14,0.16),(0.2,0.13,0.05),(0.1,0.1,0.12)]), 0.6, 0, 2), 0.02); x += w + .02
    if fairy:
        warm = emit('fairy', (1,0.36,0.07), 14)
        pts = [(-5 + i * .5, 5.75, 9.6 - 0.55 * math.sin(math.pi * ((i % 10) / 10)) - .05 * i) for i in range(23)]
        tube('string', pts, .015, dark)
        for i, p in enumerate(pts[1::2]): lathe('bulb', [(0,-.13),(.055,-.08),(.045,0),(0,.03)], warm, 12, p)

def corners(s, o, cam, scr):
    if not o.get('corners'): return
    out = {'size': [1080, 1920], 'fps': 30, 'order': ['top_left','top_right','bottom_right','bottom_left'], 'note': 'pixels, origin at the top left of the frame; the screen is 4:3', 'frames': {}}
    s.render.resolution_percentage = 100
    for f in range(1, 121):
        s.frame_set(f); mw = scr.matrix_world
        out['frames'][f] = [[round(q.x * 1080, 2), round((1 - q.y) * 1920, 2)] for q in (world_to_camera_view(s, cam, mw @ Vector(c)) for c in ((-SW/2,0,SH/2),(SW/2,0,SH/2),(SW/2,0,-SH/2),(-SW/2,0,-SH/2)))]
    json.dump(out, open(o['corners'], 'w'), indent=0); s.render.resolution_percentage = round(o['scale'] * 100); print('NOTE corners', out['frames'][1], out['frames'][120])
def model(name, at, rot=0, height=None, dark=1.0):
    """a CC0 model from Poly Haven (fetch_models.py), stood on the point `at`, turned `rot` degrees, scaled to `height` units"""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, '..', 'models', name, name + '.gltf')); new = [x for x in bpy.data.objects if x not in before]
    bpy.context.view_layer.update(); P = [x.matrix_world @ Vector(c) for x in new if x.type == 'MESH' for c in x.bound_box]
    lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); k = height / (hi.z - lo.z) if height else 10
    e = link(bpy.data.objects.new(name, None)); T = Matrix.Translation(at) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(((lo.x+hi.x)/2, (lo.y+hi.y)/2, lo.z)))
    for x in new:
        if x.parent is None: x.parent = e
    e.matrix_world = T; print('NOTE', name, [round(v * k, 2) for v in hi - lo]); return new
def text(t, font, size, mat, at, rot, extrude=.002):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = size; cu.extrude = extrude; cu.font = bpy.data.fonts.load(os.path.join(HERE, '..', 'fonts', font), check_existing=True); cu.materials.append(mat)
    ob = link(bpy.data.objects.new('t', cu)); ob.location = at; ob.rotation_euler = [math.radians(a) for a in rot]; return ob
def dust(n, box_, col=(0.35,1,0.85), k=1.6):
    m = emit('dust', col, k); (a, b, c), (d, e, f_) = box_
    for i in range(n):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(.003,.009)); d_ = bpy.context.object; d_.data.materials.append(m); p = Vector((random.uniform(a,d), random.uniform(b,e), random.uniform(c,f_)))
        for f, q in ((1, p), (120, p + Vector((random.uniform(-.7,.7), random.uniform(-.4,.4), random.uniform(-.3,.5))))): d_.location = q; d_.keyframe_insert('location', frame=f)
        linear(d_)

def matte(s, keep):
    """a white-on-black pass of what stands in front of the screen, so that the game can be put behind it"""
    k, w = emit('matte_k', (0,0,0), 0), emit('matte_w', (1,1,1), 1); world(s, (0,0,0), 0); s.cycles.use_denoising = False
    for ob in list(bpy.data.objects):
        if ob.type == 'LIGHT' or ob.name.startswith('air'): ob.hide_render = True; continue
        if hasattr(ob.data, 'materials'):
            ob.data.materials.clear(); ob.data.materials.append(w if ob in keep else k)
