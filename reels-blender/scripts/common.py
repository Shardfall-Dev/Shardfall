"""Shared helpers for the reel shots (Blender 5.3, Cycles on the GPU).
Every shot script:  blender -b --factory-startup -P shot_x.py -- --out DIR [--frames 1,60,120 | 1-120] [--scale 0.5] [--samples 96]
Frames are saved as linear half-float .npy (OpenCV here cannot read EXR); post.py paints and grades them, encode.py makes the mp4."""
import bpy, math, os, random, sys, time
import numpy as np
from mathutils import Matrix, Vector, noise

def args():
    a = sys.argv[sys.argv.index('--') + 1:]
    o = dict(zip([k[2:] for k in a[::2]], a[1::2]))
    fr = o.get('frames', '1-120'); L = []
    for p in fr.split(','):
        if '-' in p: x, y = p.split('-'); L += range(int(x), int(y) + 1)
        else: L.append(int(p))
    o['frames'] = L; o['scale'] = float(o.get('scale', 1)); o['samples'] = int(o.get('samples', 96))
    return o

def setup(o):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    import addon_utils; addon_utils.enable('cycles', default_set=True); addon_utils.enable('io_scene_gltf2')
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c = s.cycles; c.device = 'GPU'; c.samples = o['samples']; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02
    c.use_denoising = True; c.denoiser = 'OPTIX'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 6; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transmission_bounces = 3; c.volume_bounces = 0
    c.transparent_max_bounces = 16; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False
    r = s.render; r.resolution_x, r.resolution_y = 1080, 1920; r.resolution_percentage = round(o['scale'] * 100); r.fps = 30
    s.frame_start, s.frame_end = 1, 120
    r.use_motion_blur = True; r.motion_blur_shutter = 0.5
    r.use_persistent_data = True
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '16'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    return s

def world(s, col, strength=1):
    b = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND')
    b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = strength

def render(s, o, per_frame=None):
    os.makedirs(o['out'], exist_ok=True); t0 = time.time()
    for f in o['frames']:
        out = os.path.join(o['out'], 'f%04d.exr' % f); npy = out[:-3] + 'npy'
        if o.get('resume') and os.path.exists(npy): continue
        s.frame_set(f)
        if per_frame: per_frame(f)
        s.render.filepath = out; t = time.time()
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(out); im.colorspace_settings.name = 'Non-Color'; px = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(px)
        np.save(npy, px.reshape(im.size[1], im.size[0], im.channels)[::-1, :, 2::-1].astype(np.float16)); bpy.data.images.remove(im); os.remove(out)   # BGR, top row first
        print('FRAME %d %.1fs total %.0fs' % (f, time.time() - t, time.time() - t0), flush=True)

# ---- geometry
def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob
def mesh(name, v, f, mat=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v], [], f); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if mat: me.materials.append(mat)
    return link(bpy.data.objects.new(name, me))
def box(name, lo, hi, mat, bevel=0.05, seg=3):
    (a, b, c), (d, e, f) = lo, hi
    v = [(a,b,c),(d,b,c),(d,e,c),(a,e,c),(a,b,f),(d,b,f),(d,e,f),(a,e,f)]
    o = mesh(name, v, [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], mat)
    if bevel: add_bevel(o, bevel, seg)
    return o
def add_bevel(o, w, seg=3):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    m.harden_normals = True
def lathe(name, prof, mat, n=32, loc=(0,0,0)):
    """prof: [(radius, z)] bottom to top"""
    v = [(r*math.cos(2*math.pi*i/n), r*math.sin(2*math.pi*i/n), z) for r, z in prof for i in range(n)]
    f = [(k*n+i, k*n+(i+1)%n, (k+1)*n+(i+1)%n, (k+1)*n+i) for k in range(len(prof)-1) for i in range(n)]
    o = mesh(name, v, f, mat, True); o.location = loc; return o
def tube(name, pts, rad, mat, n=12):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = n // 4; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1); sp.points[i].radius = rad[i] if isinstance(rad, (list, tuple)) else rad
    sp.use_smooth = True
    if mat: cu.materials.append(mat)
    return link(bpy.data.objects.new(name, cu))

# ---- materials
class NT:
    def __init__(self, mat): self.t = mat.node_tree
    def n(self, typ, inp=None, **kw):
        x = self.t.nodes.new(typ)
        for k, v in kw.items(): setattr(x, k, v)
        for k, v in (inp or {}).items():
            if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, x.inputs[k])
            else: x.inputs[k].default_value = v
        return x
    def ramp(self, fac, stops):
        x = self.n('ShaderNodeValToRGB', {0: fac}); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = (*c, 1)
        return x.outputs[0]
    def math(self, op, a, b=0.0, c=None):
        return self.n('ShaderNodeMath', {0: a, 1: b, **({2: c} if c is not None else {})}, operation=op).outputs[0]
def new_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); return m, NT(m)
def painted(name, dark, light, rough=0.6, metal=0.0, scale=2.0, bump=0.3, stretch=(1,1,1), edge=None, tex='NOISE', emis=None):
    """base colour that breaks up in brush-like patches, optional light worn edges"""
    m, t = new_mat(name)
    co = t.n('ShaderNodeTexCoord').outputs['Object']
    mp = t.n('ShaderNodeMapping', {'Vector': co, 'Scale': stretch}).outputs[0]
    nz = t.n('ShaderNodeTexNoise', {'Vector': mp, 'Scale': scale, 'Detail': 6, 'Roughness': 0.62, 'Distortion': 0.8}).outputs[0]
    col = t.ramp(nz, [(0.32, dark), (0.52, tuple((a+b)/2 for a, b in zip(dark, light))), (0.7, light)])
    if edge:
        g = t.n('ShaderNodeNewGeometry').outputs['Pointiness']
        k = t.n('ShaderNodeMapRange', {0: g, 1: 0.52, 2: 0.6}).outputs[0]
        col = t.n('ShaderNodeMix', {0: k, 6: col, 7: (*edge, 1)}, data_type='RGBA').outputs[2]
    rr = t.n('ShaderNodeMapRange', {0: nz, 1: 0.3, 2: 0.7, 3: min(1, rough+0.15), 4: max(0.05, rough-0.15)}).outputs[0]
    fine = t.n('ShaderNodeTexNoise', {'Vector': mp, 'Scale': scale*4, 'Detail': 5}).outputs[0]
    bp = t.n('ShaderNodeBump', {'Height': t.math('ADD', nz, t.math('MULTIPLY', fine, 0.35)), 'Strength': bump, 'Distance': 0.1}).outputs[0]
    b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': rr, 'Metallic': metal, 'Normal': bp})
    t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]}); return m
def emit(name, col, strength):
    m, t = new_mat(name); e = t.n('ShaderNodeEmission', {0: (*col, 1), 1: strength})
    t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]}); return m
def fog(name, lo, hi, density, col=(1,1,1), aniso=0.4, scale=0.3, contrast=(0.35, 0.7), height=None, drift=None):
    """box of mist; height=(z0, z1) fades it out upwards; drift=(x,y,z) moved over the 120 frames"""
    m, t = new_mat(name)
    co = t.n('ShaderNodeTexCoord').outputs['Object']
    mp = t.n('ShaderNodeMapping', {'Vector': co})
    if drift:
        for f, v in ((1, (0,0,0)), (120, drift)):
            mp.inputs['Location'].default_value = v; mp.inputs['Location'].keyframe_insert('default_value', frame=f)
        linear(m.node_tree)
    nz = t.n('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': scale, 'Detail': 3}).outputs[0]
    d = t.n('ShaderNodeMapRange', {0: nz, 1: contrast[0], 2: contrast[1], 3: 0.12, 4: 1}).outputs[0]
    if height:
        z = t.n('ShaderNodeSeparateXYZ', {0: co}).outputs[2]
        d = t.math('MULTIPLY', d, t.n('ShaderNodeMapRange', {0: z, 1: height[0], 2: height[1], 3: 1, 4: 0}, interpolation_type='SMOOTHSTEP').outputs[0])
    v = t.n('ShaderNodeVolumeScatter', {'Color': (*col, 1), 'Density': t.math('MULTIPLY', d, density), 'Anisotropy': aniso})
    t.n('ShaderNodeOutputMaterial', {'Volume': v.outputs[0]})
    return box(name, lo, hi, m, 0)

# ---- light, camera, animation
def fcurves(id_):
    a = id_.animation_data.action
    for l in a.layers:
        for st in l.strips:
            for cb in st.channelbags: yield from cb.fcurves
def linear(id_):
    for fc in fcurves(id_):
        for k in fc.keyframe_points: k.interpolation = 'LINEAR'
def bake(id_, path, fn, frames=range(0, 122), index=-1):
    """one linear key per frame from fn(frame)"""
    head, _, prop = path.rpartition('.')
    tgt = id_.path_resolve(head) if head else id_
    for f in frames:
        v = fn(f)
        if index >= 0: getattr(tgt, prop)[index] = v
        else: setattr(tgt, prop, v)
        tgt.keyframe_insert(prop, frame=f, index=index)
    linear(id_)
def look(o, target): o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(target) - o.location).to_track_quat('-Z', 'Y')
def light(kind, loc, target, energy, col, size=1.0, spot=None):
    l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = col
    if kind == 'AREA': l.size = size
    else: l.shadow_soft_size = size
    if spot: l.spot_size = math.radians(spot); l.spot_blend = 0.6
    o = link(bpy.data.objects.new('l', l)); o.location = loc
    if target is not None: look(o, target)
    return o
def camera(s, pos, target, focus, lens=50, fstop=0.3):
    """pos, target, focus: functions of the frame"""
    cd = bpy.data.cameras.new('cam'); c = link(bpy.data.objects.new('cam', cd)); s.camera = c
    cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 36; cd.lens = lens; cd.clip_start = 0.02; cd.clip_end = 500
    cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.aperture_blades = 7
    c.rotation_mode = 'QUATERNION'
    for f in range(0, 122):
        c.location = pos(f); look(c, target(f)); c.keyframe_insert('location', frame=f); c.keyframe_insert('rotation_quaternion', frame=f)
        cd.dof.focus_distance = (Vector(focus(f)) - c.location).length; cd.dof.keyframe_insert('focus_distance', frame=f)
    linear(c); linear(cd); return c
def ease(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)
def lerp(a, b, t): return Vector(a).lerp(Vector(b), t)
