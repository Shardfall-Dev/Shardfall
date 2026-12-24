"""Render the Ludo ship model (assets/art/ludo/ships/<v>/<kind>.glb) with the game camera, four facings x two layers.

    work/bpyenv/bin/python tools/ships/render_ships.py --kind sloop --out work/ships/raw [--samples 48] [--bow -y]

The hull layer (hull and deck, below DECK_CUT) lies on the water under everyone aboard; the rig layer (mast, sail, rigging) is drawn
over them at the ship's depth. Both use one canvas per facing with the ship's centre (x, y) at pixel ANCHOR, so the game draws
both at the same spot. Camera, light and scale follow tools/envkit/kit_blender.py (yaw 45, elevation 30, orthographic, 1 tile = 1 m).
Game facing f (0 north, 1 east, 2 south, 3 west) is the bow's direction in world tiles (shared/ships.js DIRS)."""
import bpy, bmesh, math, os, sys, argparse, json
from mathutils import Vector, Matrix

PPM = 45.254834 * 2
ELEV = math.radians(30.0)
SHIPS = {  # footprint L x B tiles; scale of the model to fit it; z scale factor; deck: where the rig layer begins (m above the deck); wl: shift that puts the deck at z 0; cut: the waterline
    'sloop': dict(bow='y', L=7.0, B=3.0, over=0.9, zs=1.0, deck=0.45, wl=1.8, cut=-1.0),
    'caravel': dict(bow='-x', L=9.0, B=3.0, over=1.1, zs=0.8, deck=0.45, wl=1.85, cut=-1.1),
}
W, H, AX, AY = 440, 500, 220, 320   # canvas at 1x and the pixel where the ship's centre (0,0,0) lands

def G(x, y, z=0.0): return Vector((x, -y, z))

def reset_scene(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.cycles.max_bounces = 4; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.50, 0.58, 0.72, 1); bg.inputs[1].default_value = 0.55
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sc.collection.objects.link(sun)
    d = G(0.55, -1.0, -1.25).normalized()
    sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sun.data.energy = 2.75; sun.data.color = (1.0, 0.94, 0.84); sun.data.angle = math.radians(3)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.clip_start = 0.1; cam.data.clip_end = 200
    return sc

def aim_camera(sc):
    sc.render.resolution_x = W * 2; sc.render.resolution_y = H * 2; sc.render.resolution_percentage = 100
    cam = sc.camera; hb = G(1, 1, 0).normalized(); fwd = -(hb * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV))))
    rot = fwd.to_track_quat('-Z', 'Y'); right = rot @ Vector((1, 0, 0)); up = rot @ Vector((0, 1, 0))
    dr = (W - AX * 2) / PPM; du = (AY * 2 - H) / PPM
    cam.location = -fwd * 60 + right * dr + up * du; cam.rotation_euler = rot.to_euler(); cam.data.ortho_scale = W * 2 / PPM

def paint(mat, hull):
    """The Ludo wood is dark and flat against the water: lift it, and on the hull paint a red strake under the rail with a
    pale line above it. Sails (the only pale texels) get broad red stripes, so a ship reads at a glance."""
    mat = mat.copy(); nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); src = bsdf.inputs['Base Color'].links[0].from_socket
    def node(t, **kw):
        n = nt.nodes.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def math_(op, a, b=None):
        n = node('ShaderNodeMath', operation=op)
        for i, v in enumerate([a] if b is None else [a, b]):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: nt.links.new(v, n.inputs[i])
        return n.outputs[0]
    def mix(fac, a, b, blend='MIX'):
        n = node('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, (int, float, tuple)): sock.default_value = v
            else: nt.links.new(v, sock)
        return n.outputs[2]
    hsv = node('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = 1.18; hsv.inputs['Value'].default_value = 1.32
    nt.links.new(src, hsv.inputs['Color']); col = hsv.outputs['Color']
    bw = node('ShaderNodeRGBToBW'); nt.links.new(src, bw.outputs[0].node.inputs[0]); lum = bw.outputs[0]
    pos = node('ShaderNodeNewGeometry').outputs['Position']; sep = node('ShaderNodeSeparateXYZ'); nt.links.new(pos, sep.inputs[0])
    band = lambda v, lo, hi: math_('MULTIPLY', math_('GREATER_THAN', v, lo), math_('LESS_THAN', v, hi))
    shade = math_('ADD', math_('MULTIPLY', lum, 2.2), 0.55)        # keeps the plank lines showing through the paint
    tint = lambda rgb: mix(1.0, rgb, shade, 'MULTIPLY')
    if hull:
        nz = node('ShaderNodeSeparateXYZ'); nt.links.new(node('ShaderNodeNewGeometry').outputs['True Normal'], nz.inputs[0])
        side = math_('LESS_THAN', math_('ABSOLUTE', nz.outputs['Z']), 0.55)     # the planking outside, never the deck
        col = mix(math_('MULTIPLY', side, band(sep.outputs['Z'], -0.50, -0.20)), col, tint((0.33, 0.035, 0.022, 1)))
        col = mix(math_('MULTIPLY', side, band(sep.outputs['Z'], -0.20, -0.11)), col, tint((0.62, 0.45, 0.16, 1)))
    else:
        obj = node('ShaderNodeTexCoord').outputs['Object']; o = node('ShaderNodeSeparateXYZ'); nt.links.new(obj, o.inputs[0])
        stripe = math_('GREATER_THAN', math_('SINE', math_('MULTIPLY', o.outputs['Y'], 2 * math.pi / 0.95)), 0.25)
        sail = math_('GREATER_THAN', lum, 0.22)
        col = mix(math_('MULTIPLY', stripe, sail), col, mix(1.0, (0.45, 0.07, 0.045, 1), math_('MULTIPLY', lum, 1.6), 'MULTIPLY'))
    nt.links.new(col, bsdf.inputs['Base Color']); return mat

def screen(p):   # a point of the scene in 1x sprite pixels from the ship's centre
    hb = G(1, 1, 0).normalized(); fwd = -(hb * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV)))); rot = fwd.to_track_quat('-Z', 'Y')
    return (p.dot(rot @ Vector((1, 0, 0))) * PPM / 2, -p.dot(rot @ Vector((0, 1, 0))) * PPM / 2)

def convex(pts):
    pts = sorted(set(pts))
    def half(ps):
        out = []
        for p in ps:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0: out.pop()
            out.append(p)
        return out[:-1]
    return half(pts) + half(pts[::-1])

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser(); ap.add_argument('--kind', default='sloop'); ap.add_argument('--out', required=True)
    ap.add_argument('--samples', type=int, default=48); ap.add_argument('--bow', default=None, help='model axis the bow points along: y, -y, x or -x (use --bow=-x); default: the kind\'s')
    ap.add_argument('--deck', type=float, default=None); ap.add_argument('--glb', default=None); ap.add_argument('--only', default='')
    a = ap.parse_args(argv); cfg = SHIPS[a.kind]
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    glb = a.glb or os.path.join(root, 'assets/art/ludo/ships/v1', a.kind + '.glb')
    os.makedirs(a.out, exist_ok=True)
    sc = reset_scene(a.samples); aim_camera(sc)
    bpy.ops.import_scene.gltf(filepath=glb)
    ob = [o for o in sc.objects if o.type == 'MESH'][0]
    # parent chain off, rotate so the bow points along +x of the Blender scene (game east), the deck plane at z 0 (where everyone aboard stands), centred
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ang = {'x': 0, '-x': math.pi, 'y': -math.pi / 2, '-y': math.pi / 2}[a.bow or cfg['bow']]
    ob.data.transform(Matrix.Rotation(ang, 4, 'Z')); ob.data.update()
    bb = [v.co.copy() for v in ob.data.vertices]; mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    sx = (cfg['L'] + cfg['over']) / (mx.x - mn.x); sy = cfg['B'] / (mx.y - mn.y); sz = sx * cfg['zs']
    me = ob.data
    for v in me.vertices:
        v.co.x = (v.co.x - (mn.x + mx.x) / 2) * sx + cfg['over'] * 0.35; v.co.y = (v.co.y - (mn.y + mx.y) / 2) * sy; v.co.z = (v.co.z - mn.z) * sz - cfg['wl']
    me.update()
    print('raw bbox', tuple(mn), tuple(mx)); print('model fit: length', (mx.x - mn.x) * sx, 'beam', (mx.y - mn.y) * sy, 'height', (mx.z - mn.z) * sz)
    deck = a.deck if a.deck is not None else cfg['deck']
    # split into the hull layer and the rig layer, a little above the rails (deck is z 0)
    def layer(keep_above):
        o = ob.copy(); o.data = ob.data.copy(); sc.collection.objects.link(o)
        bm = bmesh.new(); bm.from_mesh(o.data)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, deck), plane_no=(0, 0, 1), clear_inner=keep_above, clear_outer=not keep_above)
        bm.to_mesh(o.data); bm.free(); return o
    hull, rig = layer(False), layer(True)
    bm = bmesh.new(); bm.from_mesh(hull.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cfg['cut']), plane_no=(0, 0, 1), clear_inner=True); bm.to_mesh(hull.data); bm.free()   # below the waterline is the sea's
    for o, is_hull in ((hull, True), (rig, False)):
        o.data.materials[0] = paint(o.data.materials[0], is_hull)
    wline = [v.co.copy() for v in hull.data.vertices if v.co.z < cfg['cut'] + 0.04]
    top = sorted((v.co.copy() for v in rig.data.vertices), key=lambda v: -v.z)
    heads = [top[0]]
    heads += [v for v in top if abs(v.x - top[0].x) > 2.0][:1] if a.kind == 'caravel' else []
    meta = {}
    ob.hide_render = True; ob.hide_viewport = True
    # shadow catcher not wanted: the water is the game's. Render facings.
    for f, name in enumerate(['n', 'e', 's', 'w']):
        if a.only and name not in a.only: continue
        # game facing f: bow along game DIRS[f]; Blender scene x is game x, y is -game y. Model bow is +x (east, f=1).
        rot = (f - 1) * -math.pi / 2     # clockwise on the game map (north -> east is +90 deg) is clockwise seen from above
        for o in (hull, rig): o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, rot)
        R = Matrix.Rotation(rot, 3, 'Z')
        outline = convex([tuple(round(c) for c in screen(R @ v)) for v in wline])
        meta[f] = {'water': outline, 'bow': [round(c) for c in screen(R @ Vector((max(v.x for v in wline), 0, cfg['cut'])))],
                   'stern': [round(c) for c in screen(R @ Vector((min(v.x for v in wline), 0, cfg['cut'])))],
                   'heads': [[round(c) for c in screen(R @ v)] for v in heads]}
        for nm, o, other in (('hull', hull, rig), ('rig', rig, hull)):
            o.hide_render = False; other.hide_render = True
            sc.render.filepath = os.path.join(a.out, f'{a.kind}_{name}_{nm}.png'); bpy.ops.render.render(write_still=True)
    json.dump(meta, open(os.path.join(a.out, f'{a.kind}_meta.json'), 'w'))
main()
