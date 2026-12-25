"""Shardfall 3D → sprite renderer (Blender 4.2+), pipeline v1.0.0.

Renders a rigged 3D character into Shardfall sprite frames: every layer (body, each armour piece, weapon ...) on its own
transparent canvas, in 8 directions, for every animation, plus a material mask per frame (R = primary material, G = secondary,
B = fixed). tools/sprites3d/sf_pack.py then packs the frames into sheets, checks them and writes the manifest the game reads.

Run (from the folder that holds your .blend and config):
    blender -b character.blend -P /path/to/tools/sprites3d/sf_render.py -- --config config.json
Options after "--":  --config FILE   (required)
                     --only LAYER[,LAYER]   render only these layers
                     --actions NAME[,NAME]  render only these animations
                     --dirs S,SW,...        render only these directions
                     --no-masks             skip the mask pass
                     --preview              one frame per action and direction (a quick check)
                     --depth                also write <frame>.depth.png: 16-bit view depth (white = near), for depth compositing
                                            and for checking occlusion between layers (tools/art-pipeline/layer_check.py)
                     --combined             also render every layer of the config together, no holdouts, as layer "_combined":
                                            the ground truth a layered composite must reproduce
                     --ground-marker        render only a small disc on the ground at the world origin (layer "_ground"), to
                                            measure where the feet anchor really lands
Config extras (optional): an action with "pose": "rest" renders the armature's rest pose (paper-doll stills);
"look": {"matte": true, "max_specular": 0.15, "min_roughness": 0.7} flattens glossy PBR materials towards a painted look.

How the .blend must be organised (see tools/sprites3d/README.md):
  * One armature (the rig). Every mesh of the character is a child of it (or of a bone, for rigid armour).
  * One top-level collection per layer, named exactly like the layer ids in the config ("body", "plate_chest", ...).
  * Each animation is a Blender action on the armature (Mixamo: one FBX per animation, imported and renamed).
  * Optional per material (or per object) custom property  sf = "primary" | "secondary" | "fixed"  (default primary).

The camera, lights and render settings are created by this script; nothing in your scene is overwritten except the
armature's rotation and action while rendering (restored at the end)."""
import bpy, json, math, os, sys
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
# rotation of the character about Z for each direction, degrees. S = facing the camera (Blender -Y); positive = counter-clockwise
DIR_DEG = {'S': 0, 'SW': -45, 'W': -90, 'NW': -135, 'N': 180, 'NE': 135, 'E': 90, 'SE': 45}


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'config': None, 'only': None, 'actions': None, 'dirs': None, 'masks': True, 'preview': False, 'depth': False, 'combined': False, 'marker': False}
    i = 0
    while i < len(a):
        k = a[i]
        if k == '--config': o['config'] = a[i + 1]; i += 1
        elif k == '--only': o['only'] = a[i + 1].split(','); i += 1
        elif k == '--actions': o['actions'] = a[i + 1].split(','); i += 1
        elif k == '--dirs': o['dirs'] = a[i + 1].split(','); i += 1
        elif k == '--no-masks': o['masks'] = False
        elif k == '--preview': o['preview'] = True
        elif k == '--depth': o['depth'] = True
        elif k == '--combined': o['combined'] = True
        elif k == '--ground-marker': o['marker'] = True
        i += 1
    if not o['config']: raise SystemExit('sf_render: --config FILE is required')
    return o


def load_config(path):
    c = json.load(open(path))
    c.setdefault('cell', [128, 128]); c.setdefault('anchor', [64, 106]); c.setdefault('supersample', 2)
    c.setdefault('elevation_deg', 30.0)          # 30° above the horizon = the game's 2:1 isometric ground
    c.setdefault('figure_height_m', 1.8); c.setdefault('figure_px', 72)
    c.setdefault('facing_offset_deg', 0.0)       # if your rig does not face -Y in rest pose
    c.setdefault('out', 'render_out'); c.setdefault('engine', 'eevee')
    # sun_dir: the direction the sunlight travels in camera-facing world space (x right, y away from the camera, z up);
    # the default comes from the screen's top left and a little in front, like the painted art
    c.setdefault('light', {}); [c['light'].setdefault(k, v) for k, v in (('sun_dir', [1.0, 0.6, -1.2]), ('strength', 3.5), ('fill', 0.6))]
    for L in c['layers']: L.setdefault('holdout', [] if L['id'] == 'body' else ['body'])
    for A in c['actions']: A.setdefault('loop', True)
    base = os.path.dirname(os.path.abspath(path)); c['out'] = os.path.join(base, c['out'])
    return c


def find_layer_collection(lc, name):
    if lc.name == name: return lc
    for ch in lc.children:
        r = find_layer_collection(ch, name)
        if r: return r
    return None


def armature(c):
    if c.get('armature'): return bpy.data.objects[c['armature']]
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    if len(arms) != 1: raise SystemExit('sf_render: set "armature" in the config (found %d armatures)' % len(arms))
    return arms[0]


def set_engine(scene, want):
    items = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    if want != 'eevee':   # the bpy wheel (cloud renders) starts with the Cycles add-on off, and setting the engine then does nothing
        try:
            import addon_utils
            if not addon_utils.check('cycles')[1]: addon_utils.enable('cycles', default_set=True)
            items = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
        except Exception as ex: print('sf_render: could not enable Cycles (%s)' % ex)
    order = ['BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'] if want == 'eevee' else ['CYCLES']
    for e in order:
        if e in items: scene.render.engine = e; return e
        try: scene.render.engine = e   # add-on engines (Cycles) are missing from the static enum list
        except TypeError: continue
        if scene.render.engine == e: return e
    scene.render.engine = items[0]; return items[0]


def frame_box(sc, c, box=None):
    """the frame for one action: the config's cell and anchor, or the action's "box" [width, height, anchor x, anchor y] for a
    clip that does not fit them (a fall, a rider). The scale in pixels per metre stays the same."""
    w, h, ax, ay = box or (*c['cell'], *c['anchor']); k = c['supersample']
    sc.render.resolution_x, sc.render.resolution_y = w * k, h * k
    cd = sc.camera.data; e = math.radians(c['elevation_deg'])
    cd.ortho_scale = w / (c['figure_px'] / (c['figure_height_m'] * math.cos(e))); cd.sensor_fit = 'HORIZONTAL'
    cd.shift_x = (ax - w / 2) / w * -1.0
    cd.shift_y = (ay - h / 2) / w


def setup_scene(c):
    sc = bpy.context.scene
    eng = set_engine(sc, c['engine'])
    r = sc.render; r.resolution_percentage = 100
    r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '8'
    r.filter_size = 0.75; r.dither_intensity = 0.0     # no dither noise: masks must stay pure R/G/B, depth must stay exact
    try: sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    except Exception: pass
    if eng == 'CYCLES':   # "cycles_samples": 16 with the denoiser off is ~8x faster than EEVEE on a CPU-only machine (software Vulkan)
        sc.cycles.samples = int(c.get('cycles_samples', 64)); sc.cycles.use_denoising = False
        # no use_persistent_data: twice as fast, but in long runs it dropped the textures and rendered whole clips black
    elif c.get('taa_samples') or c.get('eevee_samples'): sc.eevee.taa_render_samples = int(c.get('taa_samples') or c['eevee_samples'])   # fewer anti-aliasing samples: software GL without a GPU renders 64 of them in ~30 s a frame
    # camera: orthographic, from the south, looking down at elevation_deg; the world origin (the feet) lands on the anchor
    cam = bpy.data.objects.get('SF_Camera')
    if not cam:
        cam = bpy.data.objects.new('SF_Camera', bpy.data.cameras.new('SF_Camera')); sc.collection.objects.link(cam)
    e = math.radians(c['elevation_deg']); d = 20.0
    cam.location = (0.0, -d * math.cos(e), d * math.sin(e)); cam.rotation_euler = (math.radians(90) - e, 0.0, 0.0)
    cd = cam.data; cd.type = 'ORTHO'; cd.clip_start = 0.1; cd.clip_end = 100
    # a standing figure of figure_height_m projects to height*cos(e) on screen; scale so it is figure_px tall in the cell
    px_per_m = c['figure_px'] / (c['figure_height_m'] * math.cos(e))
    sc.camera = cam; frame_box(sc, c)
    # light: a sun from the screen's top left (fixed to the camera, so every direction is lit the same way), plus a soft fill
    sun = bpy.data.objects.get('SF_Sun')
    if not sun:
        sun = bpy.data.objects.new('SF_Sun', bpy.data.lights.new('SF_Sun', 'SUN')); sc.collection.objects.link(sun)
    L = c['light']
    sun.rotation_euler = Vector(L['sun_dir']).normalized().to_track_quat('-Z', 'Y').to_euler(); sun.data.energy = L['strength']
    # "shadows": false turns cast shadows off. Layers are rendered apart, so a piece can never shadow another piece (a cloak on
    # the tunic, a helmet on the face); with shadows on, the combined look and the stacked layers disagree (layer_check.py)
    sun.data.use_shadow = L.get('shadows', True); sun.data.angle = math.radians(L.get('sun_angle_deg', 0.526))
    fill = bpy.data.objects.get('SF_Fill')
    if not fill:
        fill = bpy.data.objects.new('SF_Fill', bpy.data.lights.new('SF_Fill', 'SUN')); sc.collection.objects.link(fill)
    fill.rotation_euler = Vector((0.3, 1.0, -0.4)).to_track_quat('-Z', 'Y').to_euler(); fill.data.energy = L['fill']; fill.data.use_shadow = L.get('shadows', True)
    return sc


def layer_objects(sc, name):
    col = bpy.data.collections.get(name)
    if not col: raise SystemExit('sf_render: no collection named "%s" (one per layer id)' % name)
    return [o for o in col.all_objects if o.type in ('MESH', 'CURVE', 'SURFACE', 'META', 'FONT')]


def show_only(sc, c, layer):
    """the layer renders; collections in its holdout list render as holdouts (they hide what is behind them); others are off.
    Pseudo layers: "_combined" turns every config layer on with no holdout, "_ground" turns them all off."""
    vl = sc.view_layers[0]
    for L in c['layers']:
        lc = find_layer_collection(vl.layer_collection, L['id'])
        if not lc: raise SystemExit('sf_render: no collection named "%s"' % L['id'])
        if layer['id'] == '_combined': lc.exclude = False; lc.holdout = False; continue
        on = L['id'] == layer['id'] or L['id'] in layer['holdout']
        lc.exclude = not on; lc.holdout = L['id'] in layer['holdout']


def layer_objects_any(sc, c, L):
    if L['id'] == '_combined': return [o for X in c['layers'] for o in layer_objects(sc, X['id'])]
    if L['id'] == '_ground': return []
    return layer_objects(sc, L['id'])


DEPTH_RANGE = 2.5   # metres either side of the camera target (the feet) mapped to 1..0; the camera sits 20 m away


def depth_material():
    m = bpy.data.materials.get('SF_DEPTH')
    if m: return m
    m = bpy.data.materials.new('SF_DEPTH'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    cam = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 20.0 - DEPTH_RANGE; mr.inputs['From Max'].default_value = 20.0 + DEPTH_RANGE
    mr.inputs['To Min'].default_value = 1.0; mr.inputs['To Max'].default_value = 0.0; mr.clamp = True
    em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(cam.outputs['View Z Depth'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def render_depth(sc, path):
    """view depth through a material override, written linearly (Raw view transform) as a 16-bit GREYSCALE PNG (an RGBA
    16-bit PNG is silently cut to 8 bits by Pillow: 2 cm steps). No alpha: 0 = nothing; use the colour frame's alpha."""
    vl = sc.view_layers[0]; vs = sc.view_settings; im = sc.render.image_settings
    keep = (vl.material_override, vs.view_transform, im.color_depth, im.color_mode)
    vl.material_override = depth_material(); im.color_mode = 'BW'; im.color_depth = '16'
    try: vs.view_transform = 'Raw'
    except TypeError: vs.view_transform = 'Standard'
    try: render_to(sc, path)
    finally: vl.material_override, vs.view_transform, im.color_depth, im.color_mode = keep


def ground_marker(sc):
    """a 6 cm emission disc lying on the ground at the world origin, in its own collection"""
    col = bpy.data.collections.get('_sf_ground') or bpy.data.collections.new('_sf_ground')
    if col.name not in sc.collection.children: sc.collection.children.link(col)
    ob = bpy.data.objects.get('SF_GroundMarker')
    if not ob:
        import bmesh
        me = bpy.data.meshes.new('SF_GroundMarker'); bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=0.03); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('SF_GroundMarker', me); col.objects.link(ob)
        me.materials.append(mask_material('fixed'))
    return col


def apply_look(c):
    """optional: flatten glossy PBR materials (Ludo's metallic-roughness maps make skin look wet) towards a painted look"""
    L = c.get('look') or {}
    if not L.get('matte'): return
    ms, mr = L.get('max_specular', 0.15), L.get('min_roughness', 0.7); n = 0
    for m in bpy.data.materials:
        if not m.node_tree or m.name.startswith('SF_'): continue
        for b in [x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED']:
            sp = b.inputs.get('Specular IOR Level')
            if sp: sp.default_value = min(sp.default_value, ms)
            ro = b.inputs['Roughness']
            if ro.is_linked:                           # roughness from a texture: clamp it from below
                src = ro.links[0].from_socket; mx = m.node_tree.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
                mx.inputs[1].default_value = mr; m.node_tree.links.new(src, mx.inputs[0]); m.node_tree.links.new(mx.outputs[0], ro)
            else: ro.default_value = max(ro.default_value, mr)
            if 'max_metallic' in L:                    # optional: a metal creature (the Bellkeeper) has no environment to reflect, so full metal renders black
                me = b.inputs['Metallic']; cap = float(L['max_metallic'])
                if me.is_linked:
                    src = me.links[0].from_socket; mn = m.node_tree.nodes.new('ShaderNodeMath'); mn.operation = 'MINIMUM'
                    mn.inputs[1].default_value = cap; m.node_tree.links.new(src, mn.inputs[0]); m.node_tree.links.new(mn.outputs[0], me)
                else: me.default_value = min(me.default_value, cap)
            n += 1
    print('sf_render: matte look on %d material(s)' % n)


MASK_COL = {'primary': (1, 0, 0, 1), 'secondary': (0, 1, 0, 1), 'fixed': (0, 0, 1, 1)}


def mask_material(kind):
    name = 'SF_MASK_' + kind
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = MASK_COL[kind]; em.inputs['Strength'].default_value = 1.0
    out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def swap_to_masks(objs):
    saved = []
    for o in objs:
        if not hasattr(o.data, 'materials'): continue
        mats = list(o.data.materials); saved.append((o, mats))
        okind = o.get('sf')
        if not mats: o.data.materials.append(mask_material(okind or 'primary')); continue
        for i, m in enumerate(mats):
            kind = okind or (m.get('sf') if m else None) or 'primary'
            o.data.materials[i] = mask_material(kind if kind in MASK_COL else 'primary')
    return saved


def restore(saved):
    # slot by slot: materials.clear() also resets every face's material index to 0, which turned a split creature into one
    # "fixed" material after the first mask (orc run, 2026-11-28: every mask came out blue)
    for o, mats in saved:
        for i, m in enumerate(mats): o.data.materials[i] = m
        while len(o.data.materials) > len(mats): o.data.materials.pop()


def set_action(arm, action_name):
    act = bpy.data.actions.get(action_name)
    if not act: raise SystemExit('sf_render: no action "%s" (rename your imported animations to the config names)' % action_name)
    if not arm.animation_data: arm.animation_data_create()
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and getattr(act, 'slots', None):
        try: arm.animation_data.action_slot = act.slots[0]
        except Exception: pass
    return act


def frame_times(act, A):
    if A.get('range_s'):   # seconds into the take (one clean cycle of a longer mocap take), at the scene's frame rate
        sc = bpy.context.scene; fps = sc.render.fps / (sc.render.fps_base or 1); s, e = A['range_s'][0] * fps, A['range_s'][1] * fps   # absolute: the importer may already have trimmed the action to one detected cycle, so its frame_range is not the take's start
    else: s, e = (A['range'] if A.get('range') else act.frame_range)
    n = A['frames']
    if n == 1: return [s]
    step = (e - s) / n if A['loop'] else (e - s) / (n - 1)   # a loop never repeats its first pose as its last frame
    return [s + i * step for i in range(n)]


def attach_rigid(arm):
    """rigid armour: any object with the custom property sf_bone = "<bone name>" is parented to that bone, in the rest pose,
    keeping exactly where you placed it. Plate, helmets, gauntlets, shields and weapons are rigid; cloth and leather that must
    bend need skin weights instead (README: "Bending pieces")."""
    pp = arm.data.pose_position; arm.data.pose_position = 'REST'; bpy.context.view_layer.update(); n = 0
    try:
        for o in bpy.data.objects:
            b = o.get('sf_bone')
            if not b or (o.parent == arm and o.parent_type == 'BONE' and o.parent_bone == b): continue
            if b not in arm.data.bones: raise SystemExit('sf_render: %s: no bone "%s" in %s' % (o.name, b, arm.name))
            mw = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = b
            bpy.context.view_layer.update(); o.matrix_world = mw; n += 1
    finally:
        arm.data.pose_position = pp; bpy.context.view_layer.update()
    if n: print('sf_render: attached %d rigid piece(s) to bones' % n)


_UPRIGHT = {}


def carry_upright(objs, active):
    """Layer option "upright": [clips]. In those clips a rigid weapon (staff, crook, spear, polearm) is swung about the grip so its
    long axis stays world-vertical, head up, as UO carries them at rest; the grip point still follows the hand bone. Other clips
    keep the hand's own rotation. The grip is where the fist closes on the shaft ("sf_grip", set by make_armor_set), in the
    mesh's coordinates; never a bone's head_local, which is in the armature's own scaled space and put the pivot 0.9 m away. Called after every frame_set; the posed matrix is rebuilt from the original basis each time.
    The mesh is modelled in rest-pose world coordinates (origin at 0)."""
    for o in objs:
        if o.type != 'MESH' or not o.get('sf_bone'): continue
        if o.name not in _UPRIGHT:
            cs = [Vector(v.co) for v in o.data.vertices]; lo = [min(c[i] for c in cs) for i in range(3)]; hi = [max(c[i] for c in cs) for i in range(3)]
            i = max(range(3), key=lambda k: hi[k] - lo[k]); grip = Vector(o['sf_grip']) if 'sf_grip' in o else o.parent.matrix_world @ o.parent.data.bones[o.parent_bone].head_local
            span = lambda sel: (lambda q: (max(c[k] for c in q for k in range(3) if k != i) - min(c[k] for c in q for k in range(3) if k != i)) if q else 0)([c for c in cs if sel(c)])
            L = hi[i] - lo[i]; top = span(lambda c: c[i] > hi[i] - .15 * L); bot = span(lambda c: c[i] < lo[i] + .15 * L)
            sign = (1.0 if o['sf_blade'][i] >= 0 else -1.0) if 'sf_blade' in o else 1.0 if top >= bot else -1.0
            ax = Vector((0, 0, 0)); ax[i] = sign; _UPRIGHT[o.name] = (ax, grip, o.matrix_basis.copy())
        ax, grip, basis = _UPRIGHT[o.name]; o.matrix_basis = basis; bpy.context.view_layer.update()
        if not active: continue
        mw = o.matrix_world.copy(); cur = (mw.to_3x3() @ ax).normalized(); g = mw @ grip
        q = cur.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
        o.matrix_world = Matrix.Translation(g) @ q @ Matrix.Translation(-g) @ mw
        bpy.context.view_layer.update()
        fit_in_cell(o)


def fit_in_cell(o):
    """slide an upright weapon along its own (vertical) shaft, through the fist, so that its head stays inside the sprite
    cell and, where there is room above, its butt too; the head comes first. At most 0.6 m, so the fist stays on the shaft."""
    sc = bpy.context.scene; mw = o.matrix_world.copy()
    view = lambda p: world_to_camera_view(sc, sc.camera, p).y
    ys = [view(mw @ v.co) for v in o.data.vertices]
    per_m = view(mw.translation + Vector((0, 0, 1))) - view(mw.translation)
    up = min(max(0.0, 0.01 - min(ys)), 0.99 - max(ys))   # lift a butt that is cut off, only as far as the head has room; negative: the head is cut off
    if per_m <= 0 or abs(up) < 1e-4: return
    o.matrix_world = Matrix.Translation(Vector((0, 0, max(-0.6, min(0.6, up / per_m))))) @ mw
    bpy.context.view_layer.update()


def ground_centre(objs):
    """Middle of the posed meshes' footprint on the ground (x, y), for "recentre"."""
    deps = bpy.context.evaluated_depsgraph_get(); xs, ys = [], []
    for o in objs:
        if o.type != 'MESH': continue
        e = o.evaluated_get(deps); me = e.to_mesh()
        for v in me.vertices:
            p = e.matrix_world @ v.co; xs.append(p.x); ys.append(p.y)
        e.to_mesh_clear()
    return Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0.0))


def render_to(sc, path):
    os.makedirs(os.path.dirname(path), exist_ok=True); sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    o = args(); c = load_config(o['config']); sc = setup_scene(c); arm = armature(c)
    attach_rigid(arm); apply_look(c)
    # (Turning the armature's own rotation_euler also failed once: the glTF importer leaves it in QUATERNION mode, where
    # rotation_euler is ignored and every direction rendered facing S. The turntable avoids both problems.)
    # Turn the character about the WORLD origin (the feet anchor), not about the armature's own origin: a Ludo orc's
    # armature origin sits ~0.4 m from its feet, so turning the armature itself swung the body round in a circle (orc run,
    # 2026-11-28: the N and NE rows stood 20 px below the pivot). The armature is parented to a turntable empty at the
    # origin for the render and put back afterwards; its own rotation is never touched.
    act0 = arm.animation_data.action if arm.animation_data else None
    table = bpy.data.objects.new('SF_Turntable', None); sc.collection.objects.link(table)
    par0, mw0 = arm.parent, arm.matrix_world.copy(); arm.parent = table; arm.matrix_world = mw0; bpy.context.view_layer.update()
    layers = [L for L in c['layers'] if not o['only'] or L['id'] in o['only']]
    if o['combined']: layers.append({'id': '_combined', 'holdout': [], 'masks': False})
    if o['marker']:
        layers = [{'id': '_ground', 'holdout': [], 'masks': False}]; gcol = ground_marker(sc)
    actions = [A for A in c['actions'] if not o['actions'] or A['name'] in o['actions']]
    dirs = [d for d in DIRS if not o['dirs'] or d in o['dirs']]
    total = 0
    falls = {}   # "recentre": per frame, how far the body's ground centre has left its first place (a side fall throws a horse 1.4 m off its anchor)
    for A in actions:
        if not A.get('recentre'): continue
        body = layer_objects_any(sc, c, c['layers'][0]); act = set_action(arm, A.get('action', A['name']))
        arm.data.pose_position = 'POSE'; table.rotation_euler = (0.0, 0.0, 0.0); table.location = (0.0, 0.0, 0.0)
        mids = []
        for t in frame_times(act, A):
            sc.frame_set(int(math.floor(t)), subframe=t - math.floor(t)); mids.append(ground_centre(body))
        falls[A['name']] = [m - mids[0] for m in mids]
        print('recentre', A['name'], tuple(round(v, 3) for v in falls[A['name']][-1]))
    try:
        for L in layers:
            show_only(sc, c, L); objs = layer_objects_any(sc, c, L); warm = True
            for A in actions:
                frame_box(sc, c, A.get('box'))
                rest = A.get('pose') == 'rest'
                arm.data.pose_position = 'REST' if rest else 'POSE'
                if rest: times = [sc.frame_current]
                else:
                    act = set_action(arm, A.get('action', A['name']))
                    times = frame_times(act, A)
                if o['preview']: times = times[:1]
                for d in dirs:
                    # "turn_deg": a clip that aims off the figure's facing (the crossbow and bow clips shoot along the right arm)
                    table.rotation_euler = (0.0, 0.0, math.radians(DIR_DEG[d] + c['facing_offset_deg'] + A.get('turn_deg', 0.0)))
                    for fi, t in enumerate(times):
                        sc.frame_set(int(math.floor(t)), subframe=t - math.floor(t))
                        if L.get('upright'): carry_upright(objs, A['name'] in L['upright'])
                        # "drift_back_m": a falling body slides away from the camera (up the cell) as it goes down, full by
                        # half way: a 3 m corpse lying towards the camera had only the 23 px below the pivot (orc run 6)
                        u = min(1.0, fi / max(1, (len(times) - 1) * 0.5)); u = u * u * (3 - 2 * u)
                        table.location = (0.0, A.get('drift_back_m', 0.0) * u + A.get('shift_back_m', 0.0), 0.0)
                        if A['name'] in falls:
                            table.location -= Matrix.Rotation(table.rotation_euler.z, 3, 'Z') @ (falls[A['name']][fi] + Vector((*A.get('recentre_nudge', (0.0, 0.0)), 0.0)) * u)
                        base = os.path.join(c['out'], L['id'], A['name'], d, '%02d' % fi)
                        if warm:   # EEVEE's first render after a layer switch can use half-built shaders: the first mask came
                            warm = False   # out with R/G blends on material seams (Blender 5.3). Render once and throw it away.
                            tmp = os.path.join(c['out'], '_warmup_%d.png' % os.getpid()); render_to(sc, tmp)   # one per process: parallel runs share the folder
                            if o['masks'] and L.get('masks', L['id'] != 'body'):
                                saved = swap_to_masks(objs)
                                try: render_to(sc, tmp)
                                finally: restore(saved)
                            try: os.remove(tmp)
                            except OSError: pass   # Windows: still held open by the image writer
                        render_to(sc, base + '.png'); total += 1
                        if o['depth'] and L['id'] != '_ground': render_depth(sc, base + '.depth.png')
                        if o['masks'] and L.get('masks', L['id'] != 'body'):
                            saved = swap_to_masks(objs)
                            try: render_to(sc, base + '.mask.png')
                            finally: restore(saved)
                print('sf_render: %s / %s done' % (L['id'], A['name']), flush=True)
    finally:
        table.rotation_euler = (0.0, 0.0, 0.0); table.location = (0.0, 0.0, 0.0); bpy.context.view_layer.update()
        arm.parent = par0; arm.matrix_world = mw0; bpy.data.objects.remove(table, do_unlink=True); arm.data.pose_position = 'POSE'
        if o['marker']: bpy.data.collections.remove(gcol)
        if arm.animation_data: arm.animation_data.action = act0
    json.dump({'pipeline': '1.0.0', 'config': c, 'frames': total}, open(os.path.join(c['out'], 'render_ground.json' if o['marker'] else 'render.json'), 'w'), indent=1)
    print('sf_render: %d frames in %s. Next: python3 tools/sprites3d/sf_pack.py %s' % (total, c['out'], c['out']))


if __name__ == '__main__':
    main()
