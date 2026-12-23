"""The harbour's own props (rowboat, rope coil, crab pots, lantern post, draped net), modelled here and rendered with the game camera,
then packed into src/harbour-art.js (the only file the build reads). Original geometry: no outside assets, no Ludo.

    work/bpyenv/bin/python tools/harbour/render_harbour.py [--samples 32]

Scale and camera follow tools/ships/render_ships.py (yaw 45, elevation 30, orthographic, 1 tile = 1 m). HARBOUR_ART[id] =
[dataURL, dx, dy, w, h], (dx, dy) the sprite's top-left from the prop's foot point on screen."""
import bpy, bmesh, math, os, io, json, base64, random, argparse, sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools/ships'))
PPM = 45.254834 * 2
ELEV = math.radians(30.0)
W, H, AX, AY = 220, 220, 110, 160   # 1x canvas and the pixel of the prop's foot

def G(x, y, z=0.0): return Vector((x, -y, z))   # game tiles (x east, y south) -> Blender

def scene(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.50, 0.58, 0.72, 1); bg.inputs[1].default_value = 0.6
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sc.collection.objects.link(sun)
    sun.rotation_euler = G(0.55, -1.0, -1.25).normalized().to_track_quat('-Z', 'Y').to_euler(); sun.data.energy = 3.0; sun.data.color = (1.0, 0.94, 0.84); sun.data.angle = math.radians(3)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = W * 2 / PPM
    sc.render.resolution_x = W * 2; sc.render.resolution_y = H * 2
    fwd = -(G(1, 1).normalized() * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV)))); rot = fwd.to_track_quat('-Z', 'Y')
    cam.location = -fwd * 30 + (rot @ Vector((1, 0, 0))) * ((W - AX * 2) / PPM) + (rot @ Vector((0, 1, 0))) * ((AY * 2 - H) / PPM); cam.rotation_euler = rot.to_euler()
    return sc

MATS = {}
def mat(name, rgb, rough=0.85, grain=0.35, metal=0.0, glow=0.0):
    """A flat colour broken up by noise stretched along x (wood grain, rope twist)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3, 22, 22); nt.links.new(tc.outputs['Object'], mp.inputs[0])
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.0; nt.links.new(mp.outputs[0], n.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[0].color = tuple(c * (1 - grain) for c in rgb) + (1,); ramp.color_ramp.elements[1].color = tuple(min(1, c * (1 + grain)) for c in rgb) + (1,)
    nt.links.new(n.outputs['Fac'], ramp.inputs[0]); nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
    if glow: b.inputs['Emission Color'].default_value = rgb + (1,); b.inputs['Emission Strength'].default_value = glow
    return m

def mesh(verts, faces, m, thick=0.0):
    me = bpy.data.meshes.new('m'); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    if thick:
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
    return o

def tube(pts, r, m, closed=False):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts): p.co = (v[0], v[1], v[2], 1)
    sp.use_cyclic_u = closed
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m); return o

def box(c, size, m):
    x, y, z = c; a, b, d = (s / 2 for s in size)
    v = [(x + i * a, y + j * b, z + k * d) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    return mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m)

def rowboat(along):
    """A clinker rowing boat 2.3 tiles long lying along the game's x or y, floating: the foot point is the waterline amidships."""
    wood, dark, trim, inside = mat('hull', (0.16, 0.075, 0.028)), mat('dark', (0.07, 0.033, 0.015)), mat('trim', (0.33, 0.04, 0.025), grain=0.2), mat('in', (0.27, 0.15, 0.06))
    N, K, L, B = 14, 6, 2.3, 0.95
    def P(x, y, z): return G(x, y, z) if along == 'x' else G(y, x, z)
    def section(i):
        t = i / N; u = t * 2 - 1                        # -1 stern .. 1 bow
        half = B / 2 * (max(0.0, 1 - abs(u) ** (2.2 if u > 0 else 3.2)) ** 0.75 if u > -0.999 else 0.0)
        if u < -0.8: half = max(half, B * 0.24)         # a flat transom
        sheer = 0.30 + 0.16 * u * u + (0.06 if u > 0.8 else 0)
        keel = -0.06 + 0.16 * max(0, u - 0.6) * 2.5
        out = []
        for k in range(K + 1):
            a = k / K * math.pi / 2
            out.append((u * L / 2, half * math.sin(a) ** 0.7, keel + (sheer - keel) * (1 - math.cos(a)) ** 0.9))
        return out
    secs = [section(i) for i in range(N + 1)]
    for s in (-1, 1):
        for k in range(K):
            v = []; f = []
            for i in range(N + 1):
                for kk in (k, k + 1):
                    x, y, z = secs[i][kk]; v.append(P(x, s * y, z))
            for i in range(N): f.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
            mesh(v, f, trim if k == K - 1 else wood if k % 2 else dark, 0.035)
        tube([P(x, s * y, z) for x, y, z in (sec[K] for sec in secs)], 0.032, inside)
    mesh([P(x, -y, z) for x, y, z in secs[0]] + [P(x, y, z) for x, y, z in reversed(secs[0])], [tuple(range((K + 1) * 2))], dark, 0.04)
    v = []; f = []
    for i in range(1, N):
        x, y, z = secs[i][2]; v += [P(x, -y * 0.96, 0.08), P(x, y * 0.96, 0.08)]
    for i in range(len(v) // 2 - 1): f.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    mesh(v, f, inside)
    for x in (-0.62, 0.0, 0.52):                         # thwarts
        i = round((x / (L / 2) + 1) / 2 * N); half = secs[i][K][1]
        p, q = P(x - 0.09, -half * 0.94, 0.25), P(x + 0.09, half * 0.94, 0.29); box(((p + q) / 2), (abs(p.x - q.x), abs(p.y - q.y), 0.04), inside)
    for s in (-1, 1):                                    # oars shipped along the thwarts
        tube([P(-0.75, s * 0.17, 0.33), P(0.68, s * 0.13, 0.33)], 0.022, inside)
        p, q = P(0.66, s * 0.07, 0.31), P(1.0, s * 0.19, 0.34); box(((p + q) / 2), (abs(p.x - q.x), abs(p.y - q.y), 0.02), trim)

def coil():
    rope = mat('rope', (0.30, 0.19, 0.075), grain=0.45)
    pts = []
    for i in range(200):
        t = i / 200; turns = t * 9; r = 0.27 - 0.045 * (turns % 3); z = 0.035 + 0.062 * int(turns // 3)
        pts.append(G(r * math.cos(turns * math.tau), r * math.sin(turns * math.tau), z))
    pts += [G(0.3, 0.02, 0.1), G(0.42, 0.12, 0.03), G(0.5, 0.3, 0.03)]
    tube(pts, 0.032, rope)

def pots():
    wicker, rope, cork = mat('wicker', (0.34, 0.20, 0.07), grain=0.4), mat('rope', (0.45, 0.31, 0.13)), mat('cork', (0.55, 0.07, 0.035), grain=0.15)
    def pot(cx, cy, z, ang):
        ax = Vector((math.cos(ang), math.sin(ang), 0)); side = Vector((-ax.y, ax.x, 0)); c = G(cx, cy, z)
        def at(t, a): return c + ax * t + side * (0.19 * math.cos(a)) + Vector((0, 0, 0.19 * max(-0.2, math.sin(a)) + 0.04))
        for t in (-0.24, -0.08, 0.08, 0.24): tube([at(t, i / 16 * math.tau) for i in range(16)], 0.016, wicker, True)
        for i in range(10): tube([at(-0.24, i / 10 * math.tau), at(0.24, i / 10 * math.tau)], 0.011, wicker)
    pot(-0.12, 0.10, 0.02, 0.5); pot(0.26, -0.14, 0.02, -0.3); pot(0.05, -0.03, 0.34, 0.15)
    tube([G(0.34, 0.14, 0.03), G(0.42, 0.3, 0.02), G(0.3, 0.4, 0.02)], 0.018, rope)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.09, location=G(0.28, 0.42, 0.09)); bpy.context.object.data.materials.append(cork)

def lantern(lit):
    wood, iron, rope = mat('post', (0.12, 0.058, 0.022)), mat('iron', (0.025, 0.027, 0.032), 0.45, 0.1, 0.6), mat('rope', (0.45, 0.31, 0.13))
    glass = mat('glass', (1.0, 0.55, 0.14), 0.2, 0.05, 0.0, 4.0 if lit else 0.0) if lit else mat('glass', (0.42, 0.34, 0.16), 0.15, 0.1)
    box(G(0, 0, 0.75), (0.13, 0.13, 1.5), wood); box(G(0, 0, 1.53), (0.17, 0.17, 0.07), iron)
    tube([G(0, 0, 1.38), G(0.2, -0.2, 1.46), G(0.3, -0.3, 1.40)], 0.022, iron); tube([G(0, 0, 1.12), G(0.18, -0.18, 1.43)], 0.016, iron)
    x, y = 0.3, -0.3
    box(G(x, y, 1.19), (0.15, 0.15, 0.22), glass)
    for dx in (-0.085, 0.085):
        for dy in (-0.085, 0.085): tube([G(x + dx, y + dy, 1.06), G(x + dx, y + dy, 1.31)], 0.014, iron)
    box(G(x, y, 1.05), (0.21, 0.21, 0.04), iron); box(G(x, y, 1.33), (0.23, 0.23, 0.045), iron); box(G(x, y, 1.37), (0.11, 0.11, 0.05), iron)
    for z in (0.30, 0.34, 0.38): tube([G(0.085 * math.cos(i / 12 * math.tau), 0.085 * math.sin(i / 12 * math.tau), z) for i in range(12)], 0.02, rope, True)

def net(face):
    """A fishing net hung over a pier's side, below the deck: face 'e' hangs on the +x side (runs along y), 's' on the +y side."""
    cord, cork = mat('cord', (0.40, 0.31, 0.17), grain=0.3), mat('cork', (0.50, 0.24, 0.07), grain=0.2)
    def P(u, v):
        sag = 0.10 * math.sin((u + 0.8) / 1.6 * math.pi); z = 0.04 - v * (0.34 + sag); out = 0.02 + 0.05 * math.sin(v * 3 + u * 5) ** 2
        return G(out, u, z) if face == 'e' else G(u, out, z)
    U = [i / 13 * 1.6 - 0.8 for i in range(14)]
    for a in range(14): tube([P(U[a] + 0.05 * math.sin(j * 2 + a), j / 6) for j in range(7)], 0.007, cord)
    for j in range(7): tube([P(u, j / 6 + 0.02 * math.sin(u * 9 + j)) for u in U], 0.007, cord)
    tube([P(u, 0) for u in U], 0.02, cord)
    for u in (-0.7, -0.25, 0.2, 0.68):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.055, location=P(u, 0.02)); bpy.context.object.data.materials.append(cork)

PROPS = {'rowboat_x': lambda: rowboat('x'), 'rowboat_y': lambda: rowboat('y'), 'coil': coil, 'pots': pots,
         'lantern': lambda: lantern(False), 'lantern_lit': lambda: lantern(True), 'net_e': lambda: net('e'), 'net_s': lambda: net('s')}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--samples', type=int, default=32); a = ap.parse_args()
    import numpy as np
    from PIL import Image
    from pack_ships import reduce2
    raw = os.path.join(ROOT, 'work/harbour'); os.makedirs(raw, exist_ok=True); art = {}
    for name, build in PROPS.items():
        sc = scene(a.samples); build()
        sc.render.filepath = os.path.join(raw, name + '.png'); bpy.ops.render.render(write_still=True)
        im = reduce2(Image.open(sc.render.filepath)); bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop(bb)
        buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
        art[name] = ['data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), bb[0] - AX, bb[1] - AY, im.width, im.height]
    js = '/* generated by tools/harbour/render_harbour.py: never edit by hand */\nconst HARBOUR_ART = ' + json.dumps(art, separators=(',', ':')) + ';\n'
    open(os.path.join(ROOT, 'src/harbour-art.js'), 'w').write(js); print('wrote src/harbour-art.js', len(js) // 1024, 'KB')

main()
