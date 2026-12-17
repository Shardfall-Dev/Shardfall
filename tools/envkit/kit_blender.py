"""Shardfall environment kit renderer (Blender 5.x, bpy).

Builds every 3D piece of an environment kit from code, renders it with the game's camera and writes one PNG per piece
plus raw.json (anchor, kind) into the work folder. kit_pack.py turns those into the shipped atlas.

    python tools/envkit/kit_blender.py --kit mining-v1 --out work/envkit/mining-v1/raw [--only id,id] [--samples 48]
    blender --background --python tools/envkit/kit_blender.py -- --kit mining-v1 --out ...

The game's camera (src/game.js): yaw 45°, elevation 30°, orthographic. One world metre = one tile edge.
Screen X = (x - y) * 32, screen Y = (x + y) * 16 - z * 39.19, so one metre is 45.2548 px across the view.
Pieces are rendered at 2x and reduced by kit_pack.py. Game axes map to Blender as (x, y, z) -> (x, -y, z).
Nothing here touches the shipped game; .blend files are never written unless --save-blend is given (into work/).
"""
import bpy, bmesh, math, random, json, os, sys, argparse
from mathutils import Vector, Matrix

PPM = 45.254834 * 2          # px per metre at render scale (2x)
ELEV = math.radians(30.0)
WALL_H, WALL_T, EAVE_H, RIDGE_H, OVER = 2.35, 0.15, 2.30, 3.25, 0.16
VERGE = 0.16              # slates run this far past each gable

def G(x, y, z=0.0): return Vector((x, -y, z))

# ---------------------------------------------------------------- scene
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
    sc.render.resolution_percentage = 100
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.50, 0.58, 0.72, 1); bg.inputs[1].default_value = 0.42
    # sun from the screen's left and a little in front: lights the +y (south-west) faces, leaves the +x faces in shade
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sc.collection.objects.link(sun)
    d = G(0.55, -1.0, -1.25).normalized()
    sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sun.data.energy = 2.75; sun.data.color = (1.0, 0.94, 0.84); sun.data.angle = math.radians(3)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.clip_start = 0.1; cam.data.clip_end = 200
    return sc

def aim_camera(sc, W, H, ax, ay):
    """W×H canvas at 1x; the game point (0,0,0) lands exactly on pixel corner (ax, ay) at 1x."""
    W2, H2 = W * 2, H * 2; sc.render.resolution_x = W2; sc.render.resolution_y = H2
    cam = sc.camera; hb = G(1, 1, 0).normalized(); fwd = -(hb * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV))))
    rot = fwd.to_track_quat('-Z', 'Y'); right = rot @ Vector((1, 0, 0)); up = rot @ Vector((0, 1, 0))
    dr = (W2 / 2 - ax * 2) / PPM; du = (ay * 2 - H2 / 2) / PPM
    cam.location = -fwd * 60 + right * dr + up * du; cam.rotation_euler = rot.to_euler(); cam.data.ortho_scale = W2 / PPM

# ---------------------------------------------------------------- materials
MATS = {}
def mat_color(name='col', rough=0.88, noise=0.0, emit=0.0):
    key = (name, rough, noise, emit)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = rough
    oi = N.new('ShaderNodeObjectInfo')
    if noise:
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9.0; nz.inputs['Detail'].default_value = 3
        mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = noise
        mr = N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.72; mr.inputs['To Max'].default_value = 1.18
        L.new(nz.outputs['Fac'], mr.inputs['Value']); cr = N.new('ShaderNodeCombineColor')
        for i in range(3): L.new(mr.outputs['Result'], cr.inputs[i])
        L.new(oi.outputs['Color'], mix.inputs['A']); L.new(cr.outputs['Color'], mix.inputs['B']); L.new(mix.outputs['Result'], bs.inputs['Base Color'])
    else: L.new(oi.outputs['Color'], bs.inputs['Base Color'])
    if emit:
        L.new(oi.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = emit
    MATS[key] = m; return m

# ---------------------------------------------------------------- Ludo textures (seamless, square): mapped in world space with
# a 2 m period, so pieces on odd grid positions are rendered as "_b" variants offset by half a period and neighbours join.
TEXDIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'art', 'envkit')
TEXTURES = {}            # filled per kit: name -> path
CUR_OFF = [0.0, 0.0]     # texture offset (in periods) along game x and game y for the piece being built
PERIOD = 2.0
def has_tex(name): return name in TEXTURES and os.path.exists(TEXTURES[name])
def mat_tex(name, rough=0.85, bump=0.45, period=PERIOD, tint=1.0):
    key = ('tex', name, tuple(CUR_OFF), period, bump, tint)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('tex_' + name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = rough
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / period, 1 / period, 1 / period)
    mp.inputs['Location'].default_value = (CUR_OFF[0], -CUR_OFF[1], 0)
    im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(TEXTURES[name], check_existing=True); im.projection = 'BOX'; im.projection_blend = 0.12; im.interpolation = 'Cubic'
    L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], im.inputs['Vector'])
    oi = N.new('ShaderNodeObjectInfo'); mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    L.new(im.outputs['Color'], mix.inputs['A']); L.new(oi.outputs['Color'], mix.inputs['B']); L.new(mix.outputs['Result'], bs.inputs['Base Color'])
    if bump:
        bw = N.new('ShaderNodeRGBToBW'); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
        L.new(im.outputs['Color'], bw.inputs['Color']); L.new(bw.outputs['Val'], bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    MATS[key] = m; return m
def mat_uv(name, rough=0.55, bump=0.7, dark=False):
    """image texture read through the mesh's own UVs (for slopes, where box projection smears the courses)"""
    key = ('uv', name, bump, dark)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('uv_' + name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = rough
    tc = N.new('ShaderNodeTexCoord'); im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(TEXTURES[name], check_existing=True); im.interpolation = 'Cubic'
    L.new(tc.outputs['UV'], im.inputs['Vector'])
    if dark:   # cool charcoal slate: desaturate, darken, and break the stamp with a low-frequency tone noise
        hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 0.35; hs.inputs['Value'].default_value = 0.55
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 2
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 0.45
        L.new(im.outputs['Color'], hs.inputs['Color']); L.new(hs.outputs['Color'], mx.inputs['A']); L.new(nz.outputs['Color'], mx.inputs['B'])
        L.new(mx.outputs['Result'], bs.inputs['Base Color'])
    else: L.new(im.outputs['Color'], bs.inputs['Base Color'])
    if bump:
        bw = N.new('ShaderNodeRGBToBW'); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
        L.new(im.outputs['Color'], bw.inputs['Color']); L.new(bw.outputs['Val'], bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    MATS[key] = m; return m
WHITE = (1, 1, 1, 1)

def tex_slab(a0, a1, z0, z1, t, along, name, tint=WHITE, period=PERIOD):
    if along == 'x': return box(a0, -t / 2, z0, a1, t / 2, z1, tint, mat=mat_tex(name, period=period))
    return box(-t / 2, a0, z0, t / 2, a1, z1, tint, mat=mat_tex(name, period=period))

def tex_holed(L, z0, H, t, along, name, opening, tint=WHITE, period=PERIOD):
    if not opening: return tex_slab(0, L, z0, H, t, along, name, tint, period)
    o0, o1, zl, zh = opening
    if o0 > 0.001: tex_slab(0, o0, z0, H, t, along, name, tint, period)
    if o1 < L - 0.001: tex_slab(o1, L, z0, H, t, along, name, tint, period)
    if zl > z0 + 0.001: tex_slab(o0, o1, z0, zl, t, along, name, tint, period)
    if zh < H - 0.001: tex_slab(o0, o1, max(z0, zh), H, t, along, name, tint, period)

DARK_OAK = (0.42, 0.36, 0.33, 1)   # tint for dark-timber board infill (multiplies the Ludo oak texture)
def dark_tex(rnd, L, H, t, along, opening, z_plinth=0.42):
    """dark timber: granite plinth, dark oak boards, lighter oak posts and top plate"""
    if along == 'x': H = min(H, EAVE_H - 0.08)
    tex_slab(0, L, 0, z_plinth, t + 0.03, along, 'granite')
    tex_holed(L, z_plinth, H - 0.01, t * 0.9, along, 'oak', opening, DARK_OAK, 1.0)
    d = t * .5 + 0.012
    def B(a0, a1, z0, z1, **kw):
        if along == 'x': return oak_box(a0, -d, z0, a1, d, z1, **kw)
        return oak_box(-d, a0, z0, d, a1, z1, **kw)
    B(0, L, z_plinth, z_plinth + 0.1); B(0, L, H - 0.12, H); B(0, 0.1, z_plinth + 0.1, H - 0.12); B(L - 0.1, L, z_plinth + 0.1, H - 0.12)
    if not opening:   # board-and-batten: thin battens every quarter metre break the infill into planks
        for k in (1, 2, 3): B(k * 0.25 - 0.012, k * 0.25 + 0.012, z_plinth + 0.1, H - 0.12)

def oak_box(*a, **kw):
    kw.setdefault('mat', mat_tex('oak', bump=0.3, period=1.0) if has_tex('oak') else None)
    return box(*a, hexcol(PAL['oak']) if not has_tex('oak') else (0.62, 0.55, 0.5, 1), **kw)

def shadow_catcher(size=6):
    me = bpy.data.meshes.new('sc'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('ShadowCatcher', me); bpy.context.scene.collection.objects.link(o); o.is_shadow_catcher = True
    o.data.materials.append(mat_color()); o.location = (0, 0, -0.001); return o

# ---------------------------------------------------------------- primitives (game coordinates, metres)
def hexcol(h, j=0.0, rnd=None):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    if j and rnd: k = 1 + (rnd.random() * 2 - 1) * j; c = [min(1, max(0, v * k)) for v in c]
    # sRGB -> linear for the shader
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1.0,)

def _obj(bm, name, col, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o); o.color = col; me.materials.append(mat)
    for p in me.polygons: p.use_smooth = False
    return o

def box(x0, y0, z0, x1, y1, z1, col, mat=None, bevel=0.0, rz=0.0, rx=0.0, ry=0.0, pivot=None):
    """axis-aligned box in game coordinates, optionally rotated about its centre (or pivot) in game degrees"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)
    bmesh.ops.scale(bm, vec=(max(sx, 1e-4), max(sy, 1e-4), max(sz, 1e-4)), verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(bevel, sx / 2.2, sy / 2.2, sz / 2.2), segments=1, affect='EDGES')
    c = G((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    R = Matrix.Rotation(math.radians(-rz), 4, 'Z') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(-ry), 4, 'Y')
    bmesh.ops.transform(bm, matrix=R, verts=bm.verts)
    if pivot is not None:
        pv = G(*pivot); off = c - pv; off = R.to_3x3() @ off; c = pv + off
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return _obj(bm, 'box', col, mat or mat_color())

def cyl(x, y, z0, z1, r, col, mat=None, seg=10, r1=None, axis='z', rz=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r1 is None else r1, depth=abs(z1 - z0))
    if axis == 'x': bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'), verts=bm.verts)
    if axis == 'y': bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    if rz: bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-rz), 3, 'Z'), verts=bm.verts)
    if axis == 'z': bmesh.ops.translate(bm, vec=G(x, y, (z0 + z1) / 2), verts=bm.verts)
    else: bmesh.ops.translate(bm, vec=G(x, y, z0), verts=bm.verts)
    return _obj(bm, 'cyl', col, mat or mat_color())

def blob(x, y, z, r, col, mat=None, rnd=None, sub=2, squash=1.0, jitter=0.18):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    rnd = rnd or random.Random(1)
    for v in bm.verts: v.co *= 1 + (rnd.random() * 2 - 1) * jitter; v.co.z *= squash
    bmesh.ops.translate(bm, vec=G(x, y, z), verts=bm.verts)
    o = _obj(bm, 'blob', col, mat or mat_color(rough=0.95))
    for p in o.data.polygons: p.use_smooth = True
    return o

def clump(x, y, z, r, cols, rnd, n=14, squash=0.8, small=0.42):
    """a cauliflower clump of foliage: small smooth spheres on the upper shell of a sphere, lighter on top"""
    blob(x, y, z, r * 0.82, hexcol(cols[0], 0.04, rnd), rnd=rnd, sub=2, squash=squash, jitter=0.12)
    for i in range(n):
        u = rnd.random(); th = rnd.random() * math.tau; ph = math.acos(1 - u * 1.4)          # mostly upper half
        dx, dy, dz = math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph)
        top = 1 if dz > 0.45 else (2 if dz > -0.1 else 0)
        c = cols[min(len(cols) - 1, top + (1 if rnd.random() < 0.3 else 0))]
        blob(x + dx * r * 0.8, y + dy * r * 0.8, z + dz * r * 0.8 * squash, r * small * rnd.uniform(0.8, 1.2), hexcol(c, 0.05, rnd), rnd=rnd, sub=1, squash=squash, jitter=0.15)

def tri_prism(pts_yz, x0, x1, col, mat=None):
    """a prism along game x whose cross-section is the polygon pts_yz [(y, z), ...]"""
    bm = bmesh.new(); a = [bm.verts.new(G(x0, y, z)) for y, z in pts_yz]; b = [bm.verts.new(G(x1, y, z)) for y, z in pts_yz]
    bm.faces.new(a[::-1]); bm.faces.new(b); n = len(a)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(bm, 'prism', col, mat or mat_color())

def tri_prism_y(pts_xz, y0, y1, col, mat=None):
    bm = bmesh.new(); a = [bm.verts.new(G(x, y0, z)) for x, z in pts_xz]; b = [bm.verts.new(G(x, y1, z)) for x, z in pts_xz]
    bm.faces.new(a); bm.faces.new(b[::-1]); n = len(a)
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(bm, 'prism', col, mat or mat_color())

# ---------------------------------------------------------------- palette (Mynoc: granite, slate, whitewash, dark oak, rust)
PAL = dict(
    granite=['#7d7b76', '#6e6c68', '#8a8780', '#76736d', '#64625f', '#918d84', '#7a766c'], lichen='#8a8558', mortar='#5e5952',
    slate=['#434b55', '#4c555f', '#3b434c', '#535b64', '#363d45'], ridge='#34393f',
    plaster=['#d6cfbd', '#cdc5b1', '#dcd5c4'], oak='#4a3424', oak2='#5b412c', oakd='#35251a',
    iron='#3d3f44', ironl='#686c73', rust='#8a4a2a', copper='#b06a3a', water='#3f6b7a', coal='#262322', ember='#ff7a26',
    straw='#c9a95a', hide='#9c7550', rope='#a68b5b', canvas='#cdbf9c')

# ---------------------------------------------------------------- wall builders
def rubble_run(rnd, L, H, t, along='x', z0=0.0, opening=None, base_band=True):
    """rough granite courses filling a wall face along game x (or y) from 0..L, height z0..H, thickness t (centred).
    opening = (a0, a1, z_lo, z_hi) leaves a hole."""
    mortar = box(*( (0, -t * .42, z0, L, t * .42, H) if along == 'x' else (-t * .42, 0, z0, t * .42, L, H)), hexcol(PAL['mortar']))
    if opening:
        pass  # mortar core is hidden behind stones; openings are cut by not placing stones and adding reveal pieces
    z = z0; row = 0
    while z < H - 0.01:
        ch = min(H - z, rnd.uniform(0.17, 0.26) if z > z0 + 0.01 or not base_band else 0.28)
        a = -rnd.uniform(0, 0.18) if row % 2 else 0.0
        while a < L - 0.01:
            w = rnd.uniform(0.2, 0.36) if z > z0 + 0.01 or not base_band else rnd.uniform(0.32, 0.5)
            a0, a1 = max(0, a), min(L, a + w)
            if a1 - a0 > 0.03:
                skip = opening and a1 > opening[0] + 0.005 and a0 < opening[1] - 0.005 and z + ch > opening[2] + 0.005 and z < opening[3] - 0.005
                if not skip:
                    g = 0.012; dep = t / 2 + rnd.uniform(0.0, 0.025)
                    c = rnd.choice(PAL['granite']); col = hexcol(PAL['lichen'], 0.1, rnd) if rnd.random() < 0.06 else hexcol(c, 0.07, rnd)
                    if along == 'x': box(a0 + g, -dep, z + g, a1 - g, dep, z + ch - g, col, bevel=0.022)
                    else: box(-dep, a0 + g, z + g, dep, a1 - g, z + ch - g, col, bevel=0.022)
            a += w
        z += ch; row += 1

def frame_run(rnd, L, H, t, along='x', opening=None, z_plinth=0.42):
    """half-timbered: granite plinth, whitewashed panels, dark oak sill, posts, rail and braces"""
    rubble_run(rnd, L, z_plinth, t + 0.02, along, 0.0, None, base_band=True)
    pl = hexcol(rnd.choice(PAL['plaster']), 0.03, rnd); ok = hexcol(PAL['oak']); ok2 = hexcol(PAL['oak2'])
    def B(a0, a1, z0, z1, d, col, **kw):
        if along == 'x': return box(a0, -d, z0, a1, d, z1, col, **kw)
        return box(-d, a0, z0, d, a1, z1, col, **kw)
    # plaster infill, with the opening cut out as up to four panels
    if opening:
        o0, o1, zl, zh = opening
        if o0 > 0.001: B(0, o0, z_plinth, H, t * .45, pl)
        if o1 < L - 0.001: B(o1, L, z_plinth, H, t * .45, pl)
        if zl > z_plinth + 0.001: B(o0, o1, z_plinth, zl, t * .45, pl)
        if zh < H - 0.001: B(o0, o1, zh, H, t * .45, pl)
    else: B(0, L, z_plinth, H, t * .45, pl)
    d = t * .5 + 0.012
    B(0, L, z_plinth, z_plinth + 0.1, d, ok2, bevel=0.01)                 # sill beam
    B(0, L, H - 0.12, H, d, ok2, bevel=0.01)                              # top plate
    B(0, 0.1, z_plinth, H, d, ok, bevel=0.01); B(L - 0.1, L, z_plinth, H, d, ok, bevel=0.01)   # posts at both ends
    if not opening:
        B(0, L, 1.42, 1.5, d, ok, bevel=0.008)                            # mid rail
        # one brace, alternating direction by seed
        s = 1 if rnd.random() < 0.5 else -1; zc = (z_plinth + 1.42) / 2; ang = math.degrees(math.atan2(1.42 - z_plinth - 0.1, L - 0.25))
        bc = (L / 2, 0, zc)
        if along == 'x': box(L / 2 - 0.5, -d, zc - 0.035, L / 2 + 0.5, d, zc + 0.035, ok, ry=s * 38)
        else: box(-d, L / 2 - 0.5, zc - 0.035, d, L / 2 + 0.5, zc + 0.035, ok, rx=s * 38)

def frame_tex(rnd, L, H, t, along, opening, z_plinth=0.42):
    if along == 'x': H = min(H, EAVE_H - 0.08)   # eave walls stop under the fascia: near walls draw over the roof, so a taller top pokes above the eave line
    tex_slab(0, L, 0, z_plinth, t + 0.03, along, 'granite') if has_tex('granite') else rubble_run(rnd, L, z_plinth, t + 0.02, along)
    tex_holed(L, z_plinth, H - 0.01, t * 0.9, along, 'limewash', opening)   # stops under the top plate: coincident faces shade each other black
    d = t * .5 + 0.012
    def B(a0, a1, z0, z1, **kw):
        if along == 'x': return oak_box(a0, -d, z0, a1, d, z1, **kw)
        return oak_box(-d, a0, z0, d, a1, z1, **kw)
    B(0, L, z_plinth, z_plinth + 0.1); B(0, L, H - 0.12, H); B(0, 0.1, z_plinth + 0.1, H - 0.12); B(L - 0.1, L, z_plinth + 0.1, H - 0.12)
    if not opening:
        B(0.1, L - 0.1, 1.42, 1.5); s_ = 1 if rnd.random() < 0.5 else -1; zc = (z_plinth + 1.42) / 2
        if along == 'x': B(L / 2 - 0.5, L / 2 + 0.5, zc - 0.035, zc + 0.035, ry=s_ * 38)
        else: B(L / 2 - 0.5, L / 2 + 0.5, zc - 0.035, zc + 0.035, rx=s_ * 38)

def window_dressing(rnd, along, o0, o1, zl, zh, t, kind):
    """frame, sill, mullion, dark glazing and a pair of open shutters"""
    ok = hexcol(PAL['oak']); dk = hexcol('#1f2328'); sh = hexcol('#5a6a4a', 0.05, rnd)
    def B(a0, a1, z0, z1, d0, d1, col, **kw):
        if along == 'x': return box(a0, d0, z0, a1, d1, z1, col, **kw)
        return box(d0, a0, z0, d1, a1, z1, col, **kw)
    B(o0, o1, zl, zh, -0.03, 0.03, dk)                                    # glazing set back
    gl = hexcol('#e7c27a') if kind == 'lit' else hexcol('#5b6f7c')
    B(o0 + 0.04, o1 - 0.04, zl + 0.04, zh - 0.04, 0.03, 0.035, gl, mat=mat_color(rough=0.3))
    fr = t / 2 + 0.03
    B(o0 - 0.05, o0, zl - 0.04, zh + 0.05, -fr, fr, ok); B(o1, o1 + 0.05, zl - 0.04, zh + 0.05, -fr, fr, ok)
    B(o0 - 0.06, o1 + 0.06, zh, zh + 0.07, -fr, fr, ok)                    # lintel
    B(o0 - 0.07, o1 + 0.07, zl - 0.07, zl, -fr - 0.04, fr, hexcol('#9b968a'))   # stone sill
    m = (o0 + o1) / 2; B(m - 0.02, m + 0.02, zl, zh, 0.0, 0.05, ok); B(o0, o1, (zl + zh) / 2 - 0.015, (zl + zh) / 2 + 0.015, 0.0, 0.05, ok)
    # shutters, opened flat against the face (outside = +y for x walls, +x for z walls)
    w = (o1 - o0) / 2
    B(o0 - 0.05 - w, o0 - 0.05, zl, zh, fr, fr + 0.03, sh); B(o1 + 0.05, o1 + 0.05 + w, zl, zh, fr, fr + 0.03, sh)

def door_reveal(along, o0, o1, zh, t):
    ok = hexcol(PAL['oakd']); st = hexcol('#9b968a')
    def B(a0, a1, z0, z1, d0, d1, col, **kw):
        if along == 'x': return box(a0, d0, z0, a1, d1, z1, col, **kw)
        return box(d0, a0, z0, d1, a1, z1, col, **kw)
    fr = t / 2 + 0.035
    B(o0 - 0.06, o0, 0, zh, -fr, fr, ok); B(o1, o1 + 0.06, 0, zh, -fr, fr, ok); B(o0 - 0.09, o1 + 0.09, zh, zh + 0.12, -fr - 0.01, fr + 0.01, st, bevel=0.01)
    B(o0, o1, 0, 0.02, -t / 2, t / 2, hexcol('#3a3532'))                  # threshold shadow

def wall_piece(mat, along, kind, seed):
    rnd = random.Random(seed); L, H, t = 1.0, WALL_H, WALL_T
    opening = None
    if kind == 'window': opening = (0.3, 0.7, 1.0, 1.58)
    if kind == 'door': opening = (0.16, 0.84, 0.0, 2.0)
    if mat == 'granite' and has_tex('granite'): tex_holed(L, 0.0, H, t, along, 'granite', opening)
    elif mat == 'whitewash' and has_tex('limewash'): frame_tex(rnd, L, H, t, along, opening)
    elif mat == 'darktimber': dark_tex(rnd, L, H, t, along, opening)
    elif mat == 'granite': rubble_run(rnd, L, H, t, along, 0.0, opening)
    else: frame_run(rnd, L, H, t, along, opening)
    if kind == 'window': window_dressing(rnd, along, *opening, t, 'dark')
    if kind == 'door': door_reveal(along, opening[0], opening[1], opening[3], t)

def corner_piece(mat, seed):
    rnd = random.Random(seed); s = 0.105
    if mat == 'granite' and has_tex('granite'):
        box(-s - 0.02, -s - 0.02, 0, s + 0.02, s + 0.02, WALL_H + 0.06, WHITE, mat=mat_tex('granite', period=1.0), bevel=0.015); return
    if mat in ('whitewash', 'darktimber') and has_tex('oak'):
        box(-s - .03, -s - .03, 0, s + .03, s + .03, 0.42, WHITE, mat=mat_tex('granite', period=1.0)); oak_box(-s, -s, 0.42, s, s, WALL_H); return
    if mat == 'granite':
        z = 0.0; i = 0
        while z < WALL_H + 0.08:
            h = min(WALL_H + 0.1 - z, rnd.uniform(0.2, 0.28)); w = s + 0.03 + (0.03 if i % 2 else 0)
            box(-w, -s - 0.02, z + 0.01, s + 0.02, w, z + h - 0.01, hexcol(rnd.choice(PAL['granite'][2:]), 0.05, rnd), bevel=0.025); z += h; i += 1
    else:
        rubble_run(rnd, 0.01, 0.0, 0.0)  # no-op keeps the seed stream aligned
        box(-s - .03, -s - .03, 0, s + .03, s + .03, 0.42, hexcol(PAL['granite'][1]), bevel=0.03)
        box(-s, -s, 0.42, s, s, WALL_H + 0.06, hexcol(PAL['oak']), bevel=0.012)

ROOF_STYLE = os.environ.get('SF_ROOF', 'uv')    # 'uv': Ludo slate texture on UVs (in use); 'geo': modelled slates; 'tex': darker, smaller texture
SLATE_PAL = ['#2f353d', '#363d46', '#3c444e', '#2a3037', '#434b55', '#323a43', '#3a4048', '#465059']
SLATE_MOSS = ['#4d5340', '#555a42', '#4a5045']

def roof_geo(side, x_len=1.0):
    """thin staggered slates, modelled one by one. The pattern repeats every 1 m along the eave (slates crossing the tile
    edge are split and coloured from the same seed), so neighbouring tiles meet without a seam."""
    run = 1.0 + OVER; rise = RIDGE_H - EAVE_H; L = math.hypot(run, rise)
    rows = 12; cl = L / rows; lap = 1.55                       # course length along the slope; each slate covers 1.55 courses
    def P(f, a, lift): dist = f * run; return G(a, (1.0 + OVER - dist) if side == 'near' else (dist - OVER), EAVE_H + f * rise + lift)
    deck = hexcol('#1d2126')
    bm = bmesh.new(); vv = [bm.verts.new(P(f, a, 0.0)) for f, a in [(0, -.02), (0, x_len + .02), (1, x_len + .02), (1, -.02)]]
    bm.faces.new(vv if side == 'far' else vv[::-1]); _obj(bm, 'deck', deck, mat_color())
    rr = random.Random(7)                                       # same layout on every tile and side
    for r in range(rows):
        f0 = r / rows; f1 = min(1.0, (r + lap) / rows)
        # widths that sum to exactly 1 m, then a per-row stagger
        ws = []; tot = 0.0
        while tot < 0.999:
            w = rr.uniform(0.14, 0.22); w = min(w, 1.0 - tot) if 1.0 - tot - w > 0.08 else 1.0 - tot; ws.append(w); tot += w
        sh = (0.5 * ws[0] if r % 2 else 0.0) + rr.uniform(0, 0.04)
        a = -sh
        for i, w in enumerate(ws):
            q = random.Random(r * 101 + i)
            if q.random() < 0.10: c = hexcol(q.choice(SLATE_MOSS), 0.05, q)
            else: c = hexcol(q.choice(SLATE_PAL), 0.06, q)
            if r == 0: c = tuple(v * 0.8 for v in c[:3]) + (1,)
            for k in (0, 1, -1):                                # wrap pieces across the tile edge
                a0, a1 = a + k + 0.006, a + w + k - 0.006
                a0, a1 = max(a0, -0.02), min(a1, x_len + 0.02)
                if a1 - a0 < 0.01: continue
                tilt = q.uniform(-0.006, 0.006)
                vs = [P(f0, a0, 0.03 + tilt), P(f0, a1, 0.03 - tilt), P(f1, a1, 0.004), P(f1, a0, 0.004)]
                b2 = bmesh.new(); v2 = [b2.verts.new(v) for v in vs]; b2.faces.new(v2 if side == 'far' else v2[::-1])
                bmesh.ops.solidify(b2, geom=b2.faces[:], thickness=0.018)
                _obj(b2, 'slate', c, mat_color(rough=0.7, noise=0.25))
            a += w
    ey = (1.0 + OVER) if side == 'near' else -OVER
    box(-0.02, ey - 0.035, EAVE_H - 0.14, x_len + 0.02, ey + 0.035, EAVE_H + 0.03, hexcol('#2a1d14'))
    if side == 'near':                                          # capped ridge: a rolled lead-grey cap with a shadowed seat
        box(-0.02, -0.09, RIDGE_H - 0.02, x_len + 0.02, 0.09, RIDGE_H + 0.04, hexcol('#1c2025'))
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.07, radius2=0.07, depth=x_len + 0.04)
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
        bmesh.ops.translate(bm, vec=G(x_len / 2, 0.0, RIDGE_H + 0.05), verts=bm.verts)
        _obj(bm, 'ridgecap', hexcol('#3b4148'), mat_color(rough=0.5, noise=0.2))

def roof_panel(side, seed, x_len=1.0):
    """one tile of slate roof along game x. side 'far': eave at y=0 rising to the ridge at y=1; 'near': ridge at y=0 down to y=1."""
    rnd = random.Random(seed); run = 1.0 + OVER; rise = RIDGE_H - EAVE_H
    if ROOF_STYLE == 'geo': return roof_geo(side, x_len)
    if has_tex('slate'):
        # one deck with explicit UVs: u runs along the eave in world metres (period 2 m, CUR_OFF carries the tile parity),
        # v runs up the slope, so slate courses lie parallel to the eave on every panel. Overlaps its neighbours by 2 cm.
        TP = 1.0 if ROOF_STYLE == 'tex' else 2.0; ov = 0.02; L = math.hypot(run, rise)
        def P2(f, a, lift=0.0): dist = f * run; return G(a, (1.0 + OVER - dist) if side == 'near' else (dist - OVER), EAVE_H + f * rise + lift)
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
        corners = [(0, -ov), (0, x_len + ov), (1, x_len + ov), (1, -ov)]
        vv = [bm.verts.new(P2(f, a, .04)) for f, a in corners]
        face = bm.faces.new(vv if side == 'far' else vv[::-1])
        for lp in face.loops:
            f, a = corners[vv.index(lp.vert)]; lp[uvl].uv = (a / TP + CUR_OFF[0], f * L / TP)
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.05)
        _obj(bm, 'slates', WHITE, mat_uv('slate', dark=ROOF_STYLE == 'tex'))
        ey = (1.0 + OVER) if side == 'near' else -OVER
        box(-0.02, ey - 0.03, EAVE_H - 0.12, x_len + 0.02, ey + 0.03, EAVE_H + 0.02, hexcol(PAL['oakd']))
        if side == 'near':
            c = 0.0
            while c < x_len - 0.01:
                box(c + 0.005, -0.07, RIDGE_H + 0.03, min(c + 0.245, x_len), 0.07, RIDGE_H + 0.11, hexcol(PAL['ridge'], 0.06, rnd), bevel=0.02); c += 0.25
        return
    slope = math.atan2(rise, run); L = math.hypot(run, rise); rows = 7; rl = L / rows
    deck = hexcol('#2c3036')
    for r in range(rows):
        f0 = r / rows                                                     # 0 at eave, 1 at ridge
        for c in range(5):
            a0 = c * 0.2 - (0.1 if r % 2 else 0); a1 = a0 + 0.2; a0 = max(-0.005, a0); a1 = min(x_len + 0.005, a1)
            if a1 - a0 < 0.02: continue
            col = hexcol(rnd.choice(PAL['slate']), 0.07, rnd)
            # slate as a thin tilted board: lower edge at f0, upper edge at f0 + 1.35/rows (overlapping the next row)
            f1 = min(1.0, f0 + 1.35 / rows)
            def P(f, a, lift):
                dist = f * run; z = EAVE_H + f * rise + lift
                y = (1.0 + OVER - dist) if side == 'near' else (dist - OVER)
                return (a, y, z)
            lift0 = 0.03 + r * 0.0
            vs = [P(f0, a0 + .008, 0.035), P(f0, a1 - .008, 0.035), P(f1, a1 - .008, 0.005), P(f1, a0 + .008, 0.005)]
            bm = bmesh.new(); vv = [bm.verts.new(G(*v)) for v in vs]; bm.faces.new(vv if side == 'far' else vv[::-1])
            bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.028)
            _obj(bm, 'slate', col, mat_color(rough=0.6))
    # under-deck so the gaps read dark, plus a ridge cap on the near panel
    def P2(f, a): dist = f * run; return G(a, (1.0 + OVER - dist) if side == 'near' else (dist - OVER), EAVE_H + f * rise)
    bm = bmesh.new(); vv = [bm.verts.new(P2(0, 0)), bm.verts.new(P2(0, x_len)), bm.verts.new(P2(1, x_len)), bm.verts.new(P2(1, 0))]; bm.faces.new(vv if side == 'far' else vv[::-1]); _obj(bm, 'deck', deck, mat_color())
    # fascia board under the eave
    ey = (1.0 + OVER) if side == 'near' else -OVER
    box(0, ey - 0.03, EAVE_H - 0.12, x_len, ey + 0.03, EAVE_H + 0.02, hexcol(PAL['oakd']))
    if side == 'near':
        for c in range(4):
            box(c * 0.25 + 0.005, -0.07, RIDGE_H + 0.01, c * 0.25 + 0.245, 0.07, RIDGE_H + 0.09, hexcol(PAL['ridge'], 0.06, rnd), bevel=0.02)

def roof_cut(side, cut, seed, lead='none'):
    """Building shapes Stage 3 (L-shaped buildings): one tile of slate roof clipped along a diagonal, where a wing's roof meets the
    main roof in a valley. Tile-local u along game x, v along game y. side 'near': the main roof's near panel (ridge at v = 0);
    side 'far': a far panel. cut: 'a' keeps u + v <= 1, 'b' keeps u >= v (near panels), 'c' keeps u + v >= 1 (far panel).
    With equal pitch and span the two roofs meet exactly on that diagonal; the game draws the wing's half mirrored (kitMirror),
    so one set of pieces serves both orientations. lead: 'none' (the main roof's halves), 'own' (a thin lead valley strip on this
    plane along the cut) or 'other' (the strip on the neighbouring plane: the wing's far half is never seen, so it carries the line)."""
    run = 1.0 + OVER; rise = RIDGE_H - EAVE_H
    hN = lambda q: EAVE_H + rise * (run - q) / run          # near plane, falling from the ridge at q = 0
    hF = lambda q: EAVE_H + rise * (q + OVER) / run         # far plane, rising to the ridge at q = 1
    if cut == 'a': own, oth, d0, d1, n = lambda u, v: hN(v), lambda u, v: hF(u), (0, 1), (1, 0), (-.7071, -.7071)
    elif cut == 'b': own, oth, d0, d1, n = lambda u, v: hN(v), lambda u, v: hN(u), (0, 0), (1, 1), (.7071, -.7071)
    else: own, oth, d0, d1, n = lambda u, v: hF(v), lambda u, v: hN(u), (0, 1), (1, 0), (.7071, .7071)
    # the plain tile itself (same deck, texture, fascia and ridge cap, so it shades exactly like its neighbours), cut by a vertical plane
    roof_panel(side, seed)
    co, no, keep_neg = {'a': ((1, 0), (1, 1), True), 'b': ((0, 0), (1, -1), False), 'c': ((1, 0), (1, 1), False)}[cut]
    pc, pn = G(co[0], co[1], 0), G(no[0], no[1], 0).normalized()
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=pc, plane_no=pn, clear_outer=keep_neg, clear_inner=not keep_neg)
        bm.to_mesh(o.data); bm.free()
    # lead valley: a thin dark strip along the cut, just proud of the slates (the wing's halves carry it; they are drawn last)
    w = 0.06; col = hexcol('#262a2f')
    for sgn, hf in (((1, own),) if lead == 'own' else ((-1, oth),) if lead == 'other' else ()):
        e0 = (d0[0] + (d1[0] - d0[0]) * .02, d0[1] + (d1[1] - d0[1]) * .02); e1 = (d0[0] + (d1[0] - d0[0]) * .98, d0[1] + (d1[1] - d0[1]) * .98)
        q = [e0, e1, (e1[0] + n[0] * w * sgn, e1[1] + n[1] * w * sgn), (e0[0] + n[0] * w * sgn, e0[1] + n[1] * w * sgn)]
        bm = bmesh.new(); vv = [bm.verts.new(G(u, v, hf(u, v) + .095)) for u, v in q]; f = bm.faces.new(vv); f.normal_update()
        if f.normal.z < 0: f.normal_flip()
        _obj(bm, 'lead', col, mat_color(rough=0.5, noise=0.2))

def gable_piece(mat, side, seed):
    """the triangle of end wall under one roof panel, on the plane x = 0 (game). far: y 0..1 rising; near: y 0..1 falling."""
    rnd = random.Random(seed); t = WALL_T
    pts = [(0, WALL_H), (1, WALL_H), (1, RIDGE_H)] if side == 'far' else [(0, WALL_H), (1, WALL_H), (0, RIDGE_H)]
    tn = 'granite' if mat == 'granite' else 'oak' if mat == 'darktimber' else 'limewash'
    if has_tex(tn):
        bm = bmesh.new(); a = [bm.verts.new(G(-t * .45, y, z)) for y, z in pts]; b = [bm.verts.new(G(t * .45, y, z)) for y, z in pts]
        bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i])) for i in range(3)]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _obj(bm, 'gable', DARK_OAK if mat == 'darktimber' else WHITE, mat_tex(tn, period=1.0 if mat == 'darktimber' else PERIOD))
        if mat != 'granite':
            d = t / 2 + 0.012; yk = 1 if side == 'far' else 0
            oak_box(-d, yk - 0.05, WALL_H, d, yk + 0.05, RIDGE_H); oak_box(-d, 0.45, WALL_H, d, 0.55, WALL_H + (RIDGE_H - WALL_H) * 0.5)
    elif mat == 'granite':
        # rubble courses clipped to the triangle
        z = WALL_H
        while z < RIDGE_H - 0.02:
            ch = rnd.uniform(0.17, 0.24); a = -rnd.uniform(0, 0.15)
            while a < 1:
                w = rnd.uniform(0.2, 0.34); a0, a1 = max(0, a), min(1, a + w)
                # height of the gable line at a0..a1
                lim = lambda y: WALL_H + (y if side == 'far' else 1 - y) * (RIDGE_H - WALL_H)
                top = min(z + ch, min(lim(a0), lim(a1)) if True else 0)
                if top - z > 0.05 and a1 - a0 > 0.04:
                    box(-t / 2 - rnd.uniform(0, .02), a0 + .012, z + .012, t / 2 + rnd.uniform(0, .02), a1 - .012, top - .012, hexcol(rnd.choice(PAL['granite']), 0.07, rnd), bevel=0.02)
                a += w
            z += ch
        tri_prism_y([(-t * .4, 0), (t * .4, 0), (t * .4, 0), (-t * .4, 0)], 0, 0.001, hexcol(PAL['mortar'])) if False else None
        bm = bmesh.new(); q = [(y, z) for y, z in pts]
        a = [bm.verts.new(G(-t * .4, y, z)) for y, z in q]; b = [bm.verts.new(G(t * .4, y, z)) for y, z in q]
        bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i])) for i in range(3)]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _obj(bm, 'gcore', hexcol(PAL['mortar']), mat_color())
    else:
        bm = bmesh.new(); a = [bm.verts.new(G(-t * .45, y, z)) for y, z in pts]; b = [bm.verts.new(G(t * .45, y, z)) for y, z in pts]
        bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i])) for i in range(3)]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _obj(bm, 'gpl', hexcol(rnd.choice(PAL['plaster'])), mat_color())
        d = t / 2 + 0.012; ok = hexcol(PAL['oak'])
        yk = 1 if side == 'far' else 0
        box(-d, yk - 0.05, WALL_H, d, yk + 0.05, RIDGE_H, ok)              # king post at the ridge end
        box(-d, 0.45, WALL_H, d, 0.55, WALL_H + (RIDGE_H - WALL_H) * 0.5, ok)
    # verge board along the slope
    ang = math.degrees(math.atan2(RIDGE_H - WALL_H, 1.0)); mid = (0.5, WALL_H + (RIDGE_H - WALL_H) / 2 + 0.06)
    box(-t / 2 - 0.04, mid[0] - 0.62, mid[1] - 0.05, t / 2 + 0.04, mid[0] + 0.62, mid[1] + 0.05, hexcol(PAL['oakd']), rx=(-ang if side == 'far' else ang))

def chimney(kind, seed):
    rnd = random.Random(seed)
    if has_tex('granite'):
        w, d, h0, h1 = (0.62, 0.5, 1.6, RIDGE_H + 1.25) if kind == 'forge' else (0.24, 0.24, 1.8, RIDGE_H + 0.7)
        box(-w, -d, h0, w, d, h1, (0.85, 0.85, 0.85, 1), mat=mat_tex('granite', period=1.0 if kind == 'forge' else 0.6), bevel=0.02)
        box(-w - .06, -d - .06, h1, w + .06, d + .06, h1 + 0.12, hexcol('#5f5b55'), bevel=0.02)
        box(-w + .08, -d + .08, h1 + 0.05, w - .08, d - .08, h1 + 0.125, hexcol('#151312'))
        if kind != 'forge': cyl(0, 0, h1 + .12, h1 + .24, 0.08, hexcol('#8a4a2a'))
        return
    if kind == 'forge':      # broad granite stack with a corbelled cap, a little soot
        w, d, h0, h1 = 0.62, 0.5, 1.6, RIDGE_H + 1.25
        z = h0
        while z < h1:
            ch = rnd.uniform(0.17, 0.24)
            for a0, a1 in ((-w, -w / 3), (-w / 3, w / 3), (w / 3, w)):
                box(a0 + .01, -d, z + .01, a1 - .01, d, min(h1, z + ch) - .01, hexcol(rnd.choice(PAL['granite']), 0.06, rnd), bevel=0.02)
            z += ch
        box(-w - .06, -d - .06, h1, w + .06, d + .06, h1 + 0.12, hexcol('#6f6b64'), bevel=0.02)
        box(-w + .12, -d + .12, h1 + 0.05, w - .12, d - .12, h1 + 0.125, hexcol('#151312'))
    else:                    # cottage stack
        w, d, h1 = 0.24, 0.24, RIDGE_H + 0.7; z = 1.8
        while z < h1:
            ch = rnd.uniform(0.17, 0.22); box(-w, -d, z, w, d, min(h1, z + ch) - .012, hexcol(rnd.choice(PAL['granite']), 0.06, rnd), bevel=0.02); z += ch
        box(-w - .04, -d - .04, h1, w + .04, d + .04, h1 + .08, hexcol('#6f6b64')); cyl(0, 0, h1 + .08, h1 + .2, 0.08, hexcol('#8a4a2a'))

# ---------------------------------------------------------------- props
def forge_hearth(seed):
    """the smith's hearth against the back wall: granite block, firepit with coals, leather bellows, iron hood"""
    rnd = random.Random(seed); x0, x1, y0, y1, h = -0.8, 0.8, -0.45, 0.45, 0.78
    z = 0
    while z < h:
        ch = min(h - z, rnd.uniform(0.18, 0.24)); a = x0 - rnd.uniform(0, .1)
        while a < x1:
            w = rnd.uniform(0.25, 0.4); b0, b1 = max(x0, a), min(x1, a + w)
            if b1 - b0 > 0.04: box(b0 + .01, y0, z + .01, b1 - .01, y1, z + ch - .01, hexcol(rnd.choice(PAL['granite']), 0.06, rnd), bevel=0.02)
            a += w
        z += ch
    box(x0 + .02, y0 + .02, h, x1 - .02, y1 - .02, h + 0.06, hexcol('#5e5a54'), bevel=0.02)             # top slab
    box(-0.42, -0.25, h + 0.02, 0.42, 0.25, h + 0.07, hexcol(PAL['coal']))                               # pit
    em = mat_color(emit=1.1, rough=1)
    for i in range(18):
        bx, by = rnd.uniform(-0.36, 0.36), rnd.uniform(-0.2, 0.2); s = rnd.uniform(0.04, 0.08)
        hot = abs(bx) < 0.22 and abs(by) < 0.14
        box(bx - s, by - s, h + 0.06, bx + s, by + s, h + 0.06 + s * 1.2, hexcol('#ff5a0a' if hot else '#b02a0c', 0.1, rnd) if hot or rnd.random() < .5 else hexcol(PAL['coal'], 0.2, rnd), mat=em if hot or rnd.random() < .3 else None, bevel=0.01)
    # hood: an iron cowl over the pit that leads up into the stack
    hood = hexcol('#3a3a3d'); box(-0.6, -0.42, 1.55, 0.6, 0.38, 1.62, hood); 
    bm = bmesh.new(); top = [(-0.36, -0.36, 2.25), (0.36, -0.36, 2.25), (0.36, 0.12, 2.25), (-0.36, 0.12, 2.25)]; bot = [(-0.6, -0.42, 1.62), (0.6, -0.42, 1.62), (0.6, 0.38, 1.62), (-0.6, 0.38, 1.62)]
    vt = [bm.verts.new(G(*p)) for p in top]; vb = [bm.verts.new(G(*p)) for p in bot]
    for i in range(4): bm.faces.new((vb[i], vb[(i + 1) % 4], vt[(i + 1) % 4], vt[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _obj(bm, 'hood', hood, mat_color(rough=0.5))
    for sx in (-0.58, 0.58): box(sx - .03, 0.32, h, sx + .03, 0.38, 1.6, hexcol(PAL['iron']))
    # bellows on the right (+x) side, with its lever
    box(0.82, -0.3, 0.45, 1.3, 0.25, 0.62, hexcol(PAL['hide'], 0.05, rnd), bevel=0.05); box(0.82, -0.32, 0.62, 1.34, 0.27, 0.66, hexcol(PAL['oak2']))
    box(1.3, -0.04, 0.5, 1.5, 0.04, 0.56, hexcol(PAL['iron'])); cyl(1.36, 0.0, 0.0, 0.45, 0.04, hexcol(PAL['oak']))
    box(0.7, -0.03, 0.95, 1.6, 0.03, 1.0, hexcol(PAL['oak']), ry=-14)

def anvil_stump(seed):
    rnd = random.Random(seed); cyl(0, 0, 0, 0.5, 0.26, hexcol('#6a4a30'), seg=12, r1=0.23)
    cyl(0, 0, 0.5, 0.52, 0.23, hexcol('#b08a5a'), seg=12)
    ir = hexcol('#3b3d42'); hi = mat_color(rough=0.35)
    box(-0.13, -0.09, 0.52, 0.13, 0.09, 0.6, ir, mat=hi)                    # foot
    box(-0.07, -0.06, 0.6, 0.07, 0.06, 0.72, ir, mat=hi)                    # waist
    box(-0.22, -0.09, 0.72, 0.2, 0.09, 0.83, ir, mat=hi, bevel=0.01)       # face
    bm = bmesh.new(); pts = [(0.2, -0.07, 0.73), (0.2, 0.07, 0.73), (0.2, 0.07, 0.83), (0.2, -0.07, 0.83), (0.42, 0, 0.8)]
    v = [bm.verts.new(G(*p)) for p in pts]; bm.faces.new(v[:4][::-1]); [bm.faces.new((v[i], v[(i + 1) % 4], v[4])) for i in range(4)]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _obj(bm, 'horn', ir, hi)
    box(-0.2, -0.085, 0.831, 0.18, 0.085, 0.835, hexcol('#8f949b'), mat=hi)   # bright worn face
    box(-0.3, 0.15, 0.52, -0.05, 0.2, 0.54, hexcol(PAL['iron']), rz=20)       # tongs on the stump

def slack_tub(seed):
    rnd = random.Random(seed); n = 14
    for i in range(n):
        a = i / n * math.tau; x, y = math.cos(a) * 0.3, math.sin(a) * 0.3
        box(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 0.5 + rnd.uniform(-.015, .015), hexcol(PAL['oak2'], 0.08, rnd), rz=-math.degrees(a))
    cyl(0, 0, 0.0, 0.46, 0.28, hexcol('#2e2a26'))
    cyl(0, 0, 0.12, 0.16, 0.335, hexcol(PAL['iron'])); cyl(0, 0, 0.38, 0.42, 0.335, hexcol(PAL['iron']))
    cyl(0, 0, 0.44, 0.45, 0.27, hexcol(PAL['water']), mat=mat_color(rough=0.15))
    box(-0.05, -0.22, 0.45, 0.02, 0.1, 0.62, hexcol('#4a4c51'), rx=30)       # a bar left in the tub

def stock_rack(seed):
    rnd = random.Random(seed); ok = hexcol(PAL['oak2'])
    for x in (-0.45, 0.45): box(x - .04, -0.04, 0, x + .04, 0.04, 1.1, ok); box(x - .04, -0.25, 0, x + .04, 0.25, 0.06, ok)
    box(-0.5, -0.05, 0.55, 0.5, 0.05, 0.6, ok); box(-0.5, -0.05, 1.0, 0.5, 0.05, 1.05, ok)
    for i in range(9):
        x = -0.4 + i * 0.1 + rnd.uniform(-.01, .01)
        box(x - 0.018, -0.02, 0.06, x + 0.018, 0.02, rnd.uniform(0.95, 1.3), hexcol(rnd.choice(['#4a4c51', '#5a5d63', '#6a4a32', '#3d3f44'])), ry=rnd.uniform(-8, 8))

def coal_heap(seed):
    rnd = random.Random(seed)
    for i in range(70):
        r = rnd.random() ** 0.6 * 0.5; a = rnd.random() * math.tau; x, y = math.cos(a) * r, math.sin(a) * r * 0.8
        z = (0.5 - r) * 0.55; s = rnd.uniform(0.035, 0.07)
        box(x - s, y - s, z, x + s, y + s, z + s * 1.4, hexcol(rnd.choice(['#232120', '#2c2a28', '#383430', '#1b1a19']), 0.1, rnd), bevel=0.012, rz=rnd.uniform(0, 90))
    box(0.35, 0.25, 0, 0.75, 0.3, 0.04, hexcol(PAL['oak']), rz=25); box(0.55, 0.2, 0, 0.75, 0.38, 0.03, hexcol('#5a5d63'), rz=25)  # shovel

def timber_post(seed):
    rnd = random.Random(seed); box(-0.11, -0.11, 0, 0.11, 0.11, 0.18, hexcol(PAL['granite'][2]), bevel=0.02)
    box(-0.075, -0.075, 0.18, 0.075, 0.075, EAVE_H, hexcol(PAL['oak']), bevel=0.01)
    box(-0.09, -0.09, EAVE_H - 0.1, 0.09, 0.09, EAVE_H, hexcol(PAL['oakd']))

def beam_x(seed):
    box(0, -0.08, EAVE_H - 0.22, 1.0, 0.08, EAVE_H, hexcol(PAL['oak']), bevel=0.01)

def bench(seed):
    rnd = random.Random(seed); ok = hexcol(PAL['oak2'])
    box(-0.6, -0.15, 0.4, 0.6, 0.15, 0.46, ok, bevel=0.01)
    for x in (-0.48, 0.48): box(x - .05, -0.12, 0, x + .05, 0.12, 0.4, hexcol(PAL['oak']))


# ---------------------------------------------------------------- interior props (drawn in place of the canvas art)
def _oak(): return hexcol(PAL['oak2'])
def _top(): return hexcol('#8c5a30')
def i_stool(seed):
    cyl(0, 0, 0.3, 0.36, 0.2, _top(), seg=10)
    for a in (0.5, 2.6, 4.7): cyl(math.cos(a) * 0.12, math.sin(a) * 0.12, 0, 0.3, 0.03, _oak(), seg=5)
def i_chest(seed):
    box(-0.4, -0.25, 0, 0.4, 0.25, 0.3, hexcol('#6a4c32'), bevel=0.015); box(-0.41, -0.26, 0.3, 0.41, 0.26, 0.4, hexcol('#5b412c'), bevel=0.03)
    for x in (-0.28, 0.28): box(x - .03, -0.27, 0, x + .03, 0.27, 0.4, hexcol(PAL['iron']))
    box(-0.04, -0.27, 0.22, 0.04, -0.24, 0.34, hexcol(PAL['ironl']))
def i_strongbox(seed):
    box(-0.35, -0.25, 0, 0.35, 0.25, 0.5, hexcol('#4b4e54'), mat=mat_color(rough=.4), bevel=0.02)
    for z in (0.12, 0.38): box(-0.36, -0.26, z, 0.36, 0.26, z + .03, hexcol(PAL['iron']))
    cyl(0.0, -0.26, 0.25, 0.26, 0.05, hexcol('#b08a3a'), axis='y')
def i_grindstone(seed):
    for x in (-0.38, 0.38): box(x - .05, -0.22, 0, x + .05, 0.22, 0.55, _oak()); 
    box(-0.4, -0.04, 0.0, 0.4, 0.04, 0.06, _oak())
    cyl(-0.18, 0, 0.5, 0.36, 0.3, hexcol('#8f8a80'), axis='x', seg=16)
    box(-0.5, -0.02, 0.48, 0.5, 0.02, 0.52, hexcol(PAL['iron'])); box(0.4, -0.02, 0.5, 0.6, 0.02, 0.62, hexcol(PAL['oak']), ry=-35)
def i_dummy(seed):
    box(-0.06, -0.06, 0, 0.06, 0.06, 1.5, _oak()); box(-0.45, -0.045, 1.0, 0.45, 0.045, 1.08, _oak())
    box(-0.2, -0.16, 0.7, 0.2, 0.16, 1.25, hexcol('#c9a95a'), bevel=0.06); blob(0, 0, 1.45, 0.17, hexcol('#c9b27a'), sub=1)
    box(-0.3, -0.3, 0, 0.3, 0.3, 0.05, hexcol(PAL['oakd']), bevel=0.01)
    box(-0.21, -0.17, 0.95, 0.21, 0.17, 1.0, hexcol(PAL['rope']))
def i_herbs(seed):
    rnd = random.Random(seed); box(-0.6, -0.3, 0, 0.6, 0.3, 0.45, hexcol('#7a5a3a'), bevel=0.02); box(-0.54, -0.24, 0.4, 0.54, 0.24, 0.5, hexcol('#3a2c20'))
    for i in range(16):
        x, y = rnd.uniform(-0.5, 0.5), rnd.uniform(-0.2, 0.2); blob(x, y, 0.55, rnd.uniform(0.07, 0.12), hexcol(rnd.choice(['#6f8f4a', '#9aa86a', '#5d7a3c', '#8c4a6a']), 0.06, rnd), rnd=rnd, sub=1, squash=0.9)
def i_desk(seed):
    box(-0.6, -0.3, 0.68, 0.6, 0.3, 0.76, _top(), bevel=0.012)
    for x in (-0.54, 0.54):
        for y in (-0.24, 0.24): box(x - .03, y - .03, 0, x + .03, y + .03, 0.68, _oak())
    box(0.3, -0.25, 0.3, 0.57, 0.25, 0.68, hexcol('#5b412c'), bevel=0.01)
    box(-0.4, -0.15, 0.76, -0.1, 0.1, 0.775, hexcol('#efe7cf'), rz=8); box(-0.05, -0.05, 0.76, 0.12, 0.12, 0.8, hexcol('#9a2e22'))
def i_table(seed, long=False):
    L = 1.2 if long else 0.5; ok = _oak()
    box(-L, -0.35, 0.68, L, 0.35, 0.76, _top(), bevel=0.012)
    for x in (-L + 0.07, L - 0.07):
        for y in (-0.28, 0.28): box(x - .035, y - .035, 0, x + .035, y + .035, 0.68, ok)
def i_table_long(seed): i_table(seed, True)
def i_bed(seed):
    ok = _oak(); box(-0.45, -0.65, 0.12, 0.45, 0.65, 0.22, ok, bevel=0.01)
    for x in (-0.44, 0.44): box(x - .03, -0.66, 0, x + .03, -0.6, 0.45, ok); box(x - .03, 0.6, 0, x + .03, 0.66, 0.34, ok)
    box(-0.41, -0.6, 0.22, 0.41, 0.6, 0.32, hexcol('#d8d0bc'), bevel=0.04); box(-0.34, -0.58, 0.32, 0.34, -0.25, 0.4, hexcol('#efe9dc'), bevel=0.04)
    box(-0.42, -0.1, 0.32, 0.42, 0.6, 0.37, hexcol('#7a4a3a'), bevel=0.03)
def i_workbench(seed):
    ok = _oak(); box(-0.7, -0.3, 0.8, 0.7, 0.3, 0.88, _top(), bevel=0.012)
    for x in (-0.64, 0.64):
        for y in (-0.24, 0.24): box(x - .04, y - .04, 0, x + .04, y + .04, 0.8, ok)
    box(-0.6, -0.26, 0.28, 0.6, 0.26, 0.32, ok)
    box(0.3, -0.1, 0.88, 0.58, 0.12, 0.98, hexcol(PAL['iron'])); box(-0.5, -0.08, 0.88, -0.2, 0.0, 0.9, hexcol(PAL['ironl']), rz=20)
def i_shelf(seed):
    rnd = random.Random(seed); ok = _oak()
    box(-0.5, 0.0, 0, 0.5, 0.05, 1.7, hexcol(PAL['oakd']))
    for x in (-0.5, 0.47): box(x, 0.0, 0, x + 0.03, 0.4, 1.7, ok)
    for z in (0.05, 0.5, 0.95, 1.4, 1.68): box(-0.5, -0.02, z, 0.5, 0.4, z + 0.04, ok)
    for z0 in (0.09, 0.54, 0.99, 1.44):
        x = -0.44
        while x < 0.4:
            w = rnd.uniform(0.07, 0.15); h = rnd.uniform(0.22, 0.4); box(x, 0.06, z0, x + w, 0.3, z0 + h, hexcol(rnd.choice(['#a07a4a', '#7a8a6a', '#b98a5a', '#6a6a7a', '#8a3a2a', '#c9b78a']), 0.06, rnd), bevel=0.01); x += w + rnd.uniform(0.01, 0.05)
def i_signpost(seed):
    ok = _oak(); box(-0.3, -0.3, 0, 0.3, 0.3, 0.1, hexcol(PAL['granite'][1]), bevel=0.03)
    box(-0.06, -0.06, 0.1, 0.06, 0.06, 1.75, hexcol('#5a3e22'), bevel=0.012); box(-0.09, -0.09, 1.72, 0.09, 0.09, 1.78, ok, bevel=0.01)
    for z, rz, c in ((1.45, 20, '#a07444'), (1.12, -30, '#8a6038')):
        box(-0.5, -0.04, z, 0.5, 0.04, z + 0.24, hexcol(c, 0.04, random.Random(int(z * 100))), bevel=0.015, rz=rz)
        for sx in (-0.4, 0.4):
            a = math.radians(rz); box(sx * math.cos(a) - .02, -sx * math.sin(a) * -1 - .02, z + 0.1, sx * math.cos(a) + .02, sx * math.sin(a) + .02, z + 0.14, hexcol(PAL['iron']))
def i_counter(seed):
    ok = _oak(); box(0, -0.2, 0, 1.0, 0.2, 0.82, hexcol('#5c3a20'), bevel=0.01); box(-0.005, -0.24, 0.82, 1.005, 0.24, 0.9, hexcol('#8c5a30'), bevel=0.012)
    for x in (0.0, 0.5): box(x + 0.03, -0.205, 0.07, x + 0.47, -0.19, 0.76, hexcol('#7c4e2c'), bevel=0.008)   # two panels per tile
    box(0, -0.22, 0.0, 1.0, -0.2, 0.07, hexcol(PAL['oakd'])); box(0, -0.22, 0.76, 1.0, -0.2, 0.82, hexcol(PAL['oakd']))

# ---------------------------------------------------------------- trees
def tree_larch(seed):
    """a ridge larch: straight tapering trunk, tiers of drooping clumps, yellow-green, a few dead twigs"""
    rnd = random.Random(seed); H = 5.0
    cyl(0, 0, 0, H * 0.95, 0.14, hexcol('#5c4130'), seg=10, r1=0.03)
    for k in range(4):
        a = k / 4 * math.tau + 0.4; cyl(math.cos(a) * 0.12, math.sin(a) * 0.12, 0, 0.16, 0.08, hexcol('#4b3424'), seg=6, r1=0.03)
    cols = ['#46602a', '#5d7a33', '#7a9a42', '#9ab855']
    tiers = 7
    for i in range(tiers):
        z = 1.25 + i * (H - 1.5) / tiers; rr = 1.05 * (1 - i / (tiers + 0.8)) + 0.15
        n = max(3, int(6 * rr) + 1)
        for j in range(n):
            a = j / n * math.tau + i * 0.7 + rnd.uniform(-.25, .25); d = rr * rnd.uniform(0.35, 0.75)
            clump(math.cos(a) * d, math.sin(a) * d, z - d * 0.18, rnd.uniform(0.26, 0.36) * (0.7 + rr * 0.3), cols, rnd, n=9, squash=0.6)
        clump(0, 0, z + 0.1, 0.28 * (0.6 + rr * 0.4), cols, rnd, n=8, squash=0.7)
    clump(0, 0, H + 0.05, 0.16, cols, rnd, n=6)

def tree_rowan(seed):
    """mountain ash: short forked grey trunk, a rounded open crown of clumps with red berry bunches"""
    rnd = random.Random(seed); bark = hexcol('#6d665c')
    cyl(0, 0, 0, 1.15, 0.15, bark, seg=10, r1=0.11)
    limbs = [(0.5, 1.25, 30), (2.5, 1.1, 34), (4.3, 1.0, 28)]
    for a, l, tilt in limbs:
        box(-0.055, -0.055, 1.05, 0.055, 0.055, 1.05 + l, bark, rx=math.sin(a) * tilt, ry=math.cos(a) * tilt, pivot=(0, 0, 1.05))
    cols = ['#36552a', '#467034', '#5b8a3e', '#79a64e']
    spots = [(0, 0, 2.55, 0.62)] + [(math.cos(a) * 0.72, math.sin(a) * 0.72, 2.25 + rnd.uniform(-.1, .25), 0.5) for a in [0.3, 1.5, 2.6, 3.7, 4.8, 5.8]]
    for x, y, z, r in spots: clump(x, y, z, r, cols, rnd, n=16, squash=0.78, small=0.36)
    em = mat_color(rough=0.5)
    for i in range(11):
        a = rnd.random() * math.tau; d = rnd.uniform(0.75, 1.15); x, y = math.cos(a) * d, math.sin(a) * d; z = 2.15 + rnd.uniform(-0.3, 0.55)
        for k in range(5): blob(x + rnd.uniform(-.07, .07), y + rnd.uniform(-.07, .07), z + rnd.uniform(-.06, .04), 0.045, hexcol('#b8301c', 0.08, rnd), mat=em, rnd=rnd, sub=1)

def shrub_heather(seed):
    rnd = random.Random(seed)
    for i in range(14):
        a = rnd.random() * math.tau; d = rnd.random() * 0.35
        blob(math.cos(a) * d, math.sin(a) * d, 0.12 + rnd.random() * 0.12, rnd.uniform(0.12, 0.2), hexcol(rnd.choice(['#6b5a72', '#7d6585', '#5a6a3c', '#4e5d33', '#8a6e8f']), 0.06, rnd), rnd=rnd, sub=1, squash=0.7)

def boulder_granite(seed):
    rnd = random.Random(seed)
    blob(0, 0, 0.18, 0.42, hexcol('#8a867d'), rnd=rnd, sub=2, squash=0.65, jitter=0.25)
    blob(0.3, 0.2, 0.1, 0.22, hexcol('#7b776f'), rnd=rnd, sub=1, squash=0.7, jitter=0.25)
    blob(-0.1, 0.05, 0.36, 0.16, hexcol('#7d7a5c'), rnd=rnd, sub=1, squash=0.3)

# ---------------------------------------------------------------- Hollowdeep kit (hollowdeep-v1): the flooded dwarven mine deep
# Wet dark rock, ore seams, carts and rails, mine timbers, iron cages, bones and glowing cave fungus. Self-contained block:
# helpers are prefixed hd_ and the kit registers itself in EXTRA_KITS, so other kits can be added beside it without touching it.
# Ore seams (and the ore in carts and piles) are painted as plain iron and listed in HD_MASK; main() renders a second pass
# from them, the R recolour mask (white = ore), which kit_pack.py ships per piece so the game can tint ore to any metal.
HPAL = dict(rock=['#46433f', '#3d3a37', '#504c46', '#433f39', '#393633'], rockd='#2b2927', moss='#3f4a32',
            ore='#8e8f8a', timber='#4f3e2e', timberd='#352a20', timberl='#66523d', iron='#2e2f33', ironl='#56585e', rust='#6b3c24',
            bone='#cfc5a8', boned='#a69c82', fungus='#46e8b8', fungusd='#1c8a70', stem='#a9bfae', lamp='#ffb24a', glass='#ffd27a',
            coal='#1f1d1c', ember='#ff6a1a', water='#22404a', rope='#8a7550')
HD_MASK = []          # objects of the piece being built that make its R mask

def hd_wet(rough=0.4): return mat_color('hd_wet', rough=rough, noise=0.55)
def hd_iron(): return mat_color('hd_iron', rough=0.55)
def hd_ore_mat(): return mat_color('hd_ore', rough=0.32)
def hd_wood(): return mat_color('hd_wood', rough=0.9, noise=0.35)

def hd_hull(pts, col, mat=None, smooth=False):
    """convex hull of game points"""
    bm = bmesh.new(); vs = [bm.verts.new(G(*p)) for p in pts]; bmesh.ops.convex_hull(bm, input=vs)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = _obj(bm, 'hull', col, mat or mat_color())
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    return o

def hd_beam(p0, p1, w, h, col, mat=None, twist=0.0):
    """a square timber between two game points, w across and h up"""
    a, b = Vector(p0), Vector(p1); d = (b - a).normalized(); up = Vector((0, 0, 1))
    side = d.cross(up); side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0)); top = side.cross(d).normalized()
    if twist: side, top = side * math.cos(twist) + top * math.sin(twist), top * math.cos(twist) - side * math.sin(twist)
    pts = [tuple(c + side * sx * w / 2 + top * sz * h / 2) for c in (a, b) for sx in (-1, 1) for sz in (-1, 1)]
    return hd_hull(pts, col, mat or hd_wood())

def hd_cone(p0, p1, r0, r1, col, mat=None, seg=6):
    a, b = G(*p0), G(*p1); d = b - a; L = max(d.length, 1e-4)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=L)
    bmesh.ops.translate(bm, vec=Vector((0, 0, L / 2)), verts=bm.verts)
    q = d.normalized().to_track_quat('Z', 'Y'); bmesh.ops.transform(bm, matrix=q.to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=a, verts=bm.verts); return _obj(bm, 'cone', col, mat or mat_color())

def hd_flat(pts, z, col, mat=None, t=0.006):
    """a thin flat plate from a polygon of game (x, y) points"""
    bm = bmesh.new(); vs = [bm.verts.new(G(x, y, z)) for x, y in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); top = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, 0, t)), verts=top); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj(bm, 'flat', col, mat or mat_color())

def hd_rock(x, y, z, r, rnd, squash=0.7, col=None, jitter=0.24, sub=2):
    return blob(x, y, z, r, col or hexcol(rnd.choice(HPAL['rock']), 0.07, rnd), mat=hd_wet(), rnd=rnd, sub=sub, squash=squash, jitter=jitter)

def hd_surface(x, y, z, dx, dy, dz=0.0):
    """first rock surface hit from game point (x, y, z) looking along (dx, dy, dz): (point, normal) in game coords, or None"""
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    hit, loc, nor, *_ = bpy.context.scene.ray_cast(dg, G(x, y, z), G(dx, dy, dz).normalized())
    if not hit: return None
    return Vector((loc.x, -loc.y, loc.z)), Vector((nor.x, -nor.y, nor.z))

def hd_crystals(p, n, rnd, k=5, size=1.0, mask=True):
    """a cluster of ore crystals growing out of a rock surface at p with normal n (painted as iron, listed in the mask)"""
    m = hd_ore_mat()
    for i in range(k):
        d = (n + Vector((rnd.uniform(-.7, .7), rnd.uniform(-.7, .7), rnd.uniform(-.2, .8)))).normalized()
        b = p - n * 0.03 + Vector((rnd.uniform(-.05, .05), rnd.uniform(-.05, .05), rnd.uniform(-.04, .04)))
        L = rnd.uniform(0.13, 0.28) * size; r = rnd.uniform(0.04, 0.065) * size
        o = hd_cone(tuple(b), tuple(b + d * L), r, r * 0.12, hexcol(HPAL['ore'], 0.12, rnd), mat=m, seg=rnd.choice((5, 6)))
        if mask: HD_MASK.append(o)

def hd_xform(before, M, lift=True):
    """apply game-space matrix M (about the origin) to every object made since `before`, then rest the group on the ground"""
    new = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in before]
    F = Matrix.Scale(-1, 4, Vector((0, 1, 0)))       # game <-> Blender (y flip)
    B = F @ M @ F
    for o in new: o.matrix_world = B @ o.matrix_world
    if lift:
        bpy.context.view_layer.update(); zmin = min((o.matrix_world @ v.co).z for o in new for v in o.data.vertices)
        for o in new: o.location.z -= zmin
    return new

# ---------------- rock faces with ore seams
def hd_vein_rock(rnd, h=1.2, wide=1.0):
    """a lumpy wet rock face filling most of a tile, highest at the back so the front faces (+x, +y) carry the seam"""
    parts = [(-0.16, -0.16, 0.52, 0.42, h / 0.95), (0.18 * wide, -0.2, 0.4, 0.34, 1.05), (-0.22, 0.16 * wide, 0.36, 0.33, 1.0),
             (0.12 * wide, 0.12 * wide, 0.2, 0.3, 0.72), (0.02, -0.04, h * 0.7, 0.26, 0.9), (-0.3, -0.3, 0.3, 0.3, 1.1)]
    for x, y, z, r, sq in parts: hd_rock(x, y, z, r, rnd, squash=sq)
    for i in range(6):   # loose stones at the foot
        a = rnd.uniform(-0.6, 2.2); d = rnd.uniform(0.42, 0.52); hd_rock(math.cos(a) * d, math.sin(a) * d, 0.03, rnd.uniform(0.05, 0.09), rnd, squash=0.6, sub=1)

def hd_seam_points(style, rnd, h):
    """where the seam meets the front of the rock: (angle in game degrees around the face, height)"""
    if style == 'band':     return [(t, 0.32 + 0.5 * (t + 20) / 130 * h / 1.2 + rnd.uniform(-.05, .05)) for t in range(-20, 111, 13)]
    if style == 'clusters': return [(t + rnd.uniform(-6, 6), z) for t, z in ((-5, 0.55), (10, 0.42), (25, 0.62), (70, 0.35), (85, 0.5), (100, 0.4))]
    return [(t, 0.75 + 0.2 * math.sin(t / 30.0)) for t in range(0, 91, 15)] + [(t, 0.3 + 0.08 * math.cos(t / 20.0)) for t in range(10, 101, 30)]

def hd_vein(seed, style, h=1.2, wide=1.0, spent=False):
    rnd = random.Random(seed); hd_vein_rock(rnd, h, wide)
    for t, z in hd_seam_points(style, rnd, h):
        a = math.radians(t); dx, dy = math.cos(a), math.sin(a)
        s = hd_surface(dx * 2, dy * 2, z, -dx, -dy, 0)
        if not s: continue
        p, n = s
        if spent:   # chipped-out pockets where the ore was: dark notches, a few dull crumbs
            hd_hull([tuple(p + n * 0.01 + Vector((rnd.uniform(-.08, .08), rnd.uniform(-.08, .08), rnd.uniform(-.06, .06)))) for _ in range(7)],
                    hexcol(HPAL['rockd'], 0.05, rnd), mat=mat_color(rough=0.95))
        else: hd_crystals(p, n, rnd, k=rnd.randint(4, 7), size=rnd.uniform(0.85, 1.25))
    if spent:
        for i in range(10):
            a = rnd.uniform(-0.3, 1.9); d = rnd.uniform(0.35, 0.55)
            box(math.cos(a) * d - .03, math.sin(a) * d - .03, 0, math.cos(a) * d + .03, math.sin(a) * d + .03, 0.04, hexcol(rnd.choice(HPAL['rock']), 0.1, rnd), bevel=0.01, rz=rnd.uniform(0, 90))

# ---------------- carts and rails
def hd_panel(q, c, t, col, mat):
    """a plank panel on quad q (4 game points) thickened toward the point c"""
    q = [Vector(p) for p in q]; inner = [p + (Vector(c) - p).normalized() * t for p in q]
    return hd_hull([tuple(p) for p in q + inner], col, mat)

def hd_cart_build(rnd, load=1.0):
    wd = hexcol(HPAL['timber']); ir = hexcol(HPAL['iron']); im = hd_iron(); wm = hd_wood()
    for x in (-0.3, 0.3):
        cyl(x, -0.32, 0.15, 0.2, 0.15, ir, mat=im, seg=16, axis='y'); cyl(x, 0.27, 0.15, 0.32, 0.15, ir, mat=im, seg=16, axis='y')   # wheels
        cyl(x, -0.3, 0.15, 0.3, 0.03, ir, mat=im, seg=6, axis='y')                                                                 # axle
    zb, zt = 0.24, 0.74; b = (0.42, 0.24); t = (0.52, 0.33); c = (0, 0, (zb + zt) / 2)
    B = [(-b[0], -b[1], zb), (b[0], -b[1], zb), (b[0], b[1], zb), (-b[0], b[1], zb)]; T = [(-t[0], -t[1], zt), (t[0], -t[1], zt), (t[0], t[1], zt), (-t[0], t[1], zt)]
    hd_panel(B, c, 0.05, wd, wm)
    for i in range(4):
        hd_panel([B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]], c, 0.045, hexcol(HPAL['timber'], 0.06, rnd), wm)
        for u in (0.18, 0.82):   # iron straps
            bl, br, tr, tl = Vector(B[i]), Vector(B[(i + 1) % 4]), Vector(T[(i + 1) % 4]), Vector(T[i])
            o0, o1 = bl.lerp(br, u - 0.04), bl.lerp(br, u + 0.04); p0, p1 = tl.lerp(tr, u - 0.04), tl.lerp(tr, u + 0.04)
            out = (o0 + p1) / 2 - Vector(c); out.z = 0; out = out.normalized() * 0.012
            hd_hull([tuple(v + out) for v in (o0, o1, p0, p1)] + [tuple(v - out) for v in (o0, o1, p0, p1)], ir, im)
    for z in (zt - 0.02,):   # top rim
        for i in range(4):
            p, q = Vector(T[i]), Vector(T[(i + 1) % 4]); hd_beam(tuple(p), tuple(q), 0.05, 0.04, ir, im)
    cyl(-0.58, 0, 0.5, 0.56, 0.035, ir, mat=im, seg=8, axis='x')                     # draw hook
    if load:
        m = hd_wet(0.6)
        blob(0, 0, zt - 0.08, 0.42, hexcol(HPAL['rock'][2]), mat=m, rnd=rnd, sub=2, squash=0.42 * load, jitter=0.2)
        for i in range(int(16 * load)):
            x, y = rnd.uniform(-0.4, 0.4), rnd.uniform(-0.24, 0.24); z = zt - 0.02 + (1 - (abs(x) / 0.45) ** 2) * 0.16 * load
            if rnd.random() < 0.45:
                o = blob(x, y, z, rnd.uniform(0.05, 0.08), hexcol(HPAL['ore'], 0.1, rnd), mat=hd_ore_mat(), rnd=rnd, sub=1, jitter=0.3); HD_MASK.append(o)
            else: hd_rock(x, y, z, rnd.uniform(0.05, 0.09), rnd, squash=0.8, sub=1)

def hd_cart(seed): hd_cart_build(random.Random(seed), 1.0)

def hd_cart_tipped(seed):
    rnd = random.Random(seed); before = {o.name for o in bpy.data.objects}
    hd_cart_build(rnd, 0.35)
    hd_xform(before, Matrix.Translation(Vector((0.0, 0.0, 0.0))) @ Matrix.Rotation(math.radians(-100), 4, 'X') @ Matrix.Rotation(math.radians(18), 4, 'Z'))
    for i in range(22):   # ore spilled out of the mouth, toward the viewer
        x, y = rnd.uniform(-0.45, 0.4), rnd.uniform(0.25, 0.62); s = rnd.uniform(0.04, 0.08)
        if rnd.random() < 0.4: o = blob(x, y, s * 0.5, s, hexcol(HPAL['ore'], 0.1, rnd), mat=hd_ore_mat(), rnd=rnd, sub=1, jitter=0.3); HD_MASK.append(o)
        else: hd_rock(x, y, s * 0.5, s, rnd, squash=0.7, sub=1)
    ir = hexcol(HPAL['iron']); cyl(0.52, -0.42, 0.0, 0.05, 0.15, ir, mat=hd_iron(), seg=16)   # a wheel come off

def hd_rails(along, seed):
    """one tile of narrow-gauge track centred on the tile: four sleepers, two rails running the full tile so segments join"""
    rnd = random.Random(seed); P = (lambda u, v: (u, v)) if along == 'x' else (lambda u, v: (v, u))
    wm = hd_wood(); ir = hexcol(HPAL['iron']); im = mat_color('hd_rail', rough=0.42)
    for k in range(4):
        u = -0.375 + k * 0.25 + rnd.uniform(-.015, .015); (x0, y0), (x1, y1) = P(u - 0.055, -0.36), P(u + 0.055, 0.36)
        box(min(x0, x1), min(y0, y1), 0, max(x0, x1), max(y0, y1), 0.05, hexcol(HPAL['timberd'], 0.1, rnd), mat=wm, bevel=0.008, rz=rnd.uniform(-3, 3))
    for v in (-0.24, 0.24):
        (x0, y0), (x1, y1) = P(-0.5, v - 0.022), P(0.5, v + 0.022); box(min(x0, x1), min(y0, y1), 0.05, max(x0, x1), max(y0, y1), 0.1, ir, mat=im)
        (x0, y0), (x1, y1) = P(-0.5, v - 0.014), P(0.5, v + 0.014); box(min(x0, x1), min(y0, y1), 0.1, max(x0, x1), max(y0, y1), 0.104, hexcol(HPAL['ironl']), mat=im)
    for i in range(26):   # ballast between the sleepers
        u, v = rnd.uniform(-0.48, 0.48), rnd.uniform(-0.32, 0.32); x, y = P(u, v); s = rnd.uniform(0.018, 0.032)
        box(x - s, y - s, 0, x + s, y + s, s * 1.1, hexcol(rnd.choice(HPAL['rock']), 0.1, rnd), bevel=0.006, rz=rnd.uniform(0, 90))

# ---------------- mine timbers
def hd_timber_set(along, seed):
    """a mine frame across a gallery: two posts on stone pads, a lintel, knee braces and packing wedges"""
    rnd = random.Random(seed); P = (lambda u, v, z: (u, v, z)) if along == 'x' else (lambda u, v, z: (v, u, z))
    wd = hexcol(HPAL['timber']); H = 2.05
    for u in (-0.44, 0.44):
        lean = rnd.uniform(-0.03, 0.03); hd_rock(*P(u, 0, 0.04)[:2], 0.04, 0.12, rnd, squash=0.45, sub=1)
        hd_beam(P(u, 0, 0.0), P(u + lean, 0, H), 0.16, 0.15, hexcol(HPAL['timber'], 0.06, rnd))
        s = -1 if u < 0 else 1
        hd_beam(P(u - s * 0.02, 0, H - 0.42), P(u - s * 0.36, 0, H - 0.04), 0.08, 0.09, hexcol(HPAL['timberd'], 0.05, rnd))      # knee brace
    hd_beam(P(-0.62, 0, H + 0.08), P(0.62, 0, H + 0.08), 0.17, 0.18, hexcol(HPAL['timberl'], 0.04, rnd), twist=0.04)            # lintel
    for u in (-0.3, 0.05, 0.38): hd_beam(P(u - 0.08, 0, H + 0.2), P(u + 0.08, 0, H + 0.24), 0.12, 0.05, hexcol(HPAL['timberd'], 0.08, rnd))   # wedges
    cyl(*P(0.22, 0.1, 0)[:2], H - 0.05, H - 0.02, 0.01, hexcol(HPAL['iron']))
    hd_cone(P(0.22, 0.1, H - 0.02), P(0.22, 0.1, H - 0.3), 0.006, 0.006, hexcol(HPAL['rope']))       # a frayed rope end

def hd_beam_fallen(seed):
    rnd = random.Random(seed); m = hd_wood()
    hd_rock(-0.42, -0.25, 0.08, 0.2, rnd, squash=0.6); hd_rock(-0.3, -0.42, 0.06, 0.15, rnd, squash=0.6); hd_rock(-0.55, -0.05, 0.05, 0.12, rnd, squash=0.6)
    hd_beam((-0.55, -0.3, 0.34), (0.5, 0.32, 0.08), 0.17, 0.16, hexcol(HPAL['timber']), m, twist=0.2)
    for i in range(5):   # splintered end
        a = rnd.uniform(-0.06, 0.06); b = rnd.uniform(-0.06, 0.06)
        hd_cone((0.48 + a * 0.5, 0.31 + b * 0.5, 0.09 + a), (0.62 + rnd.uniform(0, .08), 0.4 + rnd.uniform(0, .06), 0.07 + b), 0.03, 0.004, hexcol(HPAL['timberl'], 0.1, rnd), mat=m, seg=4)
    hd_beam((0.35, -0.38, 0.0), (0.36, -0.37, 0.55), 0.15, 0.15, hexcol(HPAL['timberd']), m)          # snapped post stub
    for i in range(4): hd_cone((0.36 + rnd.uniform(-.05, .05), -0.37 + rnd.uniform(-.05, .05), 0.5), (0.36 + rnd.uniform(-.05, .05), -0.37 + rnd.uniform(-.05, .05), 0.62 + rnd.uniform(0, .1)), 0.035, 0.003, hexcol(HPAL['timberl'], 0.1, rnd), mat=m, seg=4)
    for i in range(14):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.1, 0.55); hd_rock(math.cos(a) * d, math.sin(a) * d * 0.8, 0.02, rnd.uniform(0.03, 0.07), rnd, squash=0.6, sub=1)

# ---------------- tools, ore, rubble
def hd_pick(base, top, rnd, kind='pick'):
    wm = hd_wood(); im = hd_iron(); hd_cone(base, top, 0.022, 0.02, hexcol(HPAL['timberl'], 0.08, rnd), mat=wm, seg=6)
    t = Vector(top); d = (t - Vector(base)).normalized(); s = d.cross(Vector((0, 0, 1))).normalized() if abs(d.z) < .99 else Vector((1, 0, 0))
    if kind == 'pick':
        hd_cone(tuple(t - d * 0.02), tuple(t - d * 0.02 + s * 0.24 - d * 0.05), 0.026, 0.006, hexcol(HPAL['ironl']), mat=im, seg=5)
        hd_cone(tuple(t - d * 0.02), tuple(t - d * 0.02 - s * 0.24 - d * 0.05), 0.026, 0.006, hexcol(HPAL['ironl']), mat=im, seg=5)
    else:   # shovel blade at the low end
        b = Vector(base); hd_hull([tuple(b + s * sx * 0.11 + d * dz) for sx in (-1, 1) for dz in (-0.02, 0.0)] + [tuple(b - d * 0.26 + s * sx * 0.09) for sx in (-1, 1)], hexcol(HPAL['ironl']), im)

def hd_pick_rack(seed):
    rnd = random.Random(seed); wd = hexcol(HPAL['timberd'])
    for x in (-0.42, 0.42): hd_beam((x, 0, 0), (x, 0, 1.15), 0.08, 0.08, wd); hd_beam((x, -0.2, 0.03), (x, 0.2, 0.03), 0.08, 0.06, wd)
    hd_beam((-0.5, 0, 1.0), (0.5, 0, 1.0), 0.07, 0.07, hexcol(HPAL['timber'])); hd_beam((-0.46, 0.04, 0.35), (0.46, 0.04, 0.35), 0.06, 0.06, hexcol(HPAL['timber']))
    for i, x in enumerate((-0.3, -0.12, 0.08, 0.27)):   # tools leaning on the top bar, heads up
        hd_pick((x + rnd.uniform(-.03, .03), 0.26, 0.0), (x + rnd.uniform(-.06, .06), 0.03, 1.12), rnd, 'pick' if i != 2 else 'shovel')
    hd_pick((0.36, 0.3, 0.32), (0.3, 0.12, 0.98), rnd, 'shovel')
    box(-0.25, 0.14, 0, 0.05, 0.36, 0.16, hexcol(HPAL['timber']), mat=hd_wood(), bevel=0.01)      # a box of wedges
    for i in range(5): box(-0.22 + i * 0.05, 0.18, 0.16, -0.19 + i * 0.05, 0.32, 0.21, hexcol(HPAL['timberl'], 0.1, rnd))

def hd_ore_pile(seed):
    rnd = random.Random(seed)
    for i in range(70):
        r = rnd.random() ** 0.6 * 0.48; a = rnd.random() * math.tau; x, y = math.cos(a) * r, math.sin(a) * r * 0.85
        z = (0.48 - r) * 0.75; s = rnd.uniform(0.045, 0.085)
        if rnd.random() < 0.38: o = blob(x, y, z, s, hexcol(HPAL['ore'], 0.1, rnd), mat=hd_ore_mat(), rnd=rnd, sub=1, jitter=0.3); HD_MASK.append(o)
        else: hd_rock(x, y, z, s * 1.1, rnd, squash=0.8, sub=1)

def hd_spoil(seed):
    rnd = random.Random(seed)
    blob(0, 0, 0.05, 0.5, hexcol('#3e3b37'), mat=hd_wet(0.7), rnd=rnd, sub=2, squash=0.85, jitter=0.18)
    for i in range(55):
        r = rnd.random() ** 0.7 * 0.55; a = rnd.random() * math.tau; x, y = math.cos(a) * r, math.sin(a) * r * 0.85
        z = max(0.0, (0.55 - r) * 0.85); hd_rock(x, y, z, rnd.uniform(0.04, 0.12), rnd, squash=0.7, sub=1, col=hexcol(rnd.choice(HPAL['rock'] + ['#5a5650', '#625d55']), 0.08, rnd))
    hd_beam((-0.3, 0.38, 0.06), (0.25, 0.48, 0.03), 0.06, 0.05, hexcol(HPAL['timberd']))

# ---------------- light, cages, remains, fungus
def hd_lantern(seed):
    rnd = random.Random(seed); wd = hexcol(HPAL['timberd']); ir = hexcol(HPAL['iron']); im = hd_iron()
    hd_rock(0, 0, 0.05, 0.16, rnd, squash=0.5)
    hd_beam((0, 0, 0), (0.0, 0.0, 2.0), 0.11, 0.11, wd); hd_beam((0, -0.02, 1.9), (0.36, 0.36, 1.9), 0.07, 0.07, wd)      # post and arm (toward the viewer)
    hd_beam((0.0, 0.0, 1.55), (0.22, 0.22, 1.88), 0.05, 0.05, wd)
    hx, hy = 0.32, 0.32; cyl(hx, hy, 1.62, 1.9, 0.006, ir, mat=im)                                                    # chain
    cyl(hx, hy, 1.34, 1.36, 0.075, ir, mat=im, seg=8); cyl(hx, hy, 1.54, 1.6, 0.085, ir, mat=im, seg=8, r1=0.02)      # base and cap
    cyl(hx, hy, 1.36, 1.54, 0.058, hexcol(HPAL['glass']), mat=mat_color('hd_glow', rough=0.5, emit=2.2), seg=8)         # glowing glass
    for a in range(4): cyl(hx + math.cos(a * math.pi / 2 + .4) * 0.066, hy + math.sin(a * math.pi / 2 + .4) * 0.066, 1.35, 1.56, 0.008, ir, mat=im, seg=4)

def hd_cage(seed):
    rnd = random.Random(seed); ir = hexcol(HPAL['iron']); im = hd_iron(); rs = hexcol(HPAL['rust']); S, H = 0.42, 1.3
    box(-S, -S, 0, S, S, 0.06, ir, mat=im); box(-S, -S, H - 0.05, S, S, H, ir, mat=im)
    for x in (-S, S):
        for y in (-S, S): box(x - .03, y - .03, 0, x + .03, y + .03, H, rs if rnd.random() < .5 else ir, mat=im)
    n = 6
    for i in range(1, n):
        u = -S + i * 2 * S / n
        for side in ('-x', '+x', '-y'):
            x, y = {'-x': (-S, u), '+x': (S, u), '-y': (u, -S)}[side]; cyl(x, y, 0.06, H - 0.05, 0.012, ir, mat=im, seg=5)
    for i in range(1, 3): cyl(-S + i * 2 * S / 3, S, 0.06, H - 0.05, 0.012, ir, mat=im, seg=5)          # +y side: the door hangs open
    for i in range(4):
        a = math.radians(62); u = 0.1 + i * 0.1
        hx, hy = S - math.cos(a) * u, S + math.sin(a) * u; cyl(hx, hy, 0.1, H - 0.12, 0.012, ir, mat=im, seg=5)
    hd_beam((S, S, 0.12), (S - math.cos(math.radians(62)) * 0.42, S + math.sin(math.radians(62)) * 0.42, 0.12), 0.03, 0.03, ir, im)
    hd_beam((S, S, H - 0.14), (S - math.cos(math.radians(62)) * 0.42, S + math.sin(math.radians(62)) * 0.42, H - 0.14), 0.03, 0.03, ir, im)
    cyl(0, 0, H, H + 0.12, 0.012, ir, mat=im); cyl(0, 0, H + 0.12, H + 0.14, 0.05, ir, mat=im, seg=10)           # ring
    hd_skull(-0.12, -0.08, 0.06, rnd, rz=30); hd_bone((0.05, -0.2, 0.08), (0.3, 0.05, 0.08), rnd)

def hd_bone(p0, p1, rnd, r=0.022):
    c = hexcol(HPAL['bone'], 0.05, rnd); m = mat_color('hd_bone', rough=0.7)
    hd_cone(p0, p1, r, r * 0.85, c, mat=m, seg=6)
    for p in (p0, p1): blob(p[0], p[1], p[2], r * 1.7, c, mat=m, rnd=rnd, sub=1, jitter=0.15)

def hd_skull(x, y, z, rnd, rz=0.0):
    c = hexcol(HPAL['bone'], 0.04, rnd); m = mat_color('hd_bone', rough=0.7)
    blob(x, y, z + 0.08, 0.085, c, mat=m, rnd=rnd, sub=2, squash=0.95, jitter=0.04)
    a = math.radians(rz); fx, fy = math.cos(a), math.sin(a)
    blob(x + fx * 0.05, y + fy * 0.05, z + 0.035, 0.055, c, mat=m, rnd=rnd, sub=1, squash=0.7, jitter=0.05)
    for s in (-1, 1):   # eye sockets
        blob(x + fx * 0.075 - fy * s * 0.03, y + fy * 0.075 + fx * s * 0.03, z + 0.085, 0.022, hexcol('#1b1715'), mat=mat_color(rough=1), rnd=rnd, sub=1, jitter=0)

def hd_bones(seed):
    rnd = random.Random(seed)
    hd_skull(0.1, 0.05, 0.0, rnd, rz=60)
    for i in range(5):
        a = rnd.uniform(0, math.tau); x, y = rnd.uniform(-0.3, 0.25), rnd.uniform(-0.25, 0.25); L = rnd.uniform(0.22, 0.36)
        hd_bone((x, y, 0.02), (x + math.cos(a) * L, y + math.sin(a) * L, 0.02), rnd, r=rnd.uniform(0.016, 0.024))
    m = mat_color('hd_bone', rough=0.7)
    for i in range(5):   # a rib cage, half sunk
        x = -0.2 + i * 0.055; hd_cone((x, -0.18, 0.0), (x + 0.02, -0.08, 0.1), 0.012, 0.01, hexcol(HPAL['boned'], 0.05, rnd), mat=m, seg=5)
        hd_cone((x + 0.02, -0.08, 0.1), (x + 0.03, 0.02, 0.0), 0.01, 0.009, hexcol(HPAL['boned'], 0.05, rnd), mat=m, seg=5)

def hd_mushroom(x, y, h, r, rnd, emit=1.6):
    st = hexcol(HPAL['stem'], 0.06, rnd); cap = hexcol(HPAL['fungus'], 0.08, rnd)
    lean = (rnd.uniform(-.06, .06), rnd.uniform(-.06, .06)); tx, ty = x + lean[0] * h * 3, y + lean[1] * h * 3
    hd_cone((x, y, 0), (tx, ty, h), r * 0.32, r * 0.24, st, mat=mat_color('hd_stem', rough=0.8, emit=0.25), seg=7)
    o = blob(tx, ty, h, r, cap, mat=mat_color('hd_fungus', rough=0.6, emit=emit), rnd=rnd, sub=2, squash=0.45, jitter=0.08)
    for p in o.data.polygons: p.use_smooth = True
    blob(tx, ty, h - r * 0.18, r * 0.92, hexcol(HPAL['fungusd'], 0.05, rnd), mat=mat_color('hd_gills', rough=0.9, emit=0.6), rnd=rnd, sub=1, squash=0.2, jitter=0.05)

def hd_fungus_a(seed):
    """a tall cluster: a few stalked caps glowing teal, smaller ones around them"""
    rnd = random.Random(seed); hd_rock(-0.12, -0.1, 0.06, 0.2, rnd, squash=0.5)
    for x, y, h, r in ((-0.02, 0.0, 0.62, 0.14), (0.14, -0.08, 0.44, 0.11), (-0.15, 0.1, 0.38, 0.1), (0.1, 0.14, 0.26, 0.08), (-0.2, -0.12, 0.3, 0.08)):
        hd_mushroom(x, y, h, r, rnd)
    for i in range(12):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.15, 0.4); hd_mushroom(math.cos(a) * d, math.sin(a) * d * 0.8, rnd.uniform(0.06, 0.14), rnd.uniform(0.03, 0.05), rnd, emit=1.2)

def hd_fungus_b(seed):
    """a low spread: bracket shelves on a boulder and a carpet of glowing buttons"""
    rnd = random.Random(seed); hd_rock(-0.05, -0.08, 0.2, 0.32, rnd, squash=0.8); hd_rock(0.2, -0.2, 0.08, 0.16, rnd, squash=0.6)
    for t, z in ((-10, 0.3), (20, 0.42), (55, 0.25), (80, 0.38), (35, 0.15)):
        a = math.radians(t); s = hd_surface(math.cos(a) * 2 - .05, math.sin(a) * 2 - .08, z, -math.cos(a), -math.sin(a), 0)
        if not s: continue
        p, n = s; n.z = 0; n = n.normalized()
        o = blob(*(p + n * 0.04), 0.09, hexcol(HPAL['fungus'], 0.08, rnd), mat=mat_color('hd_fungus', rough=0.6, emit=1.6), rnd=rnd, sub=2, squash=0.28, jitter=0.1)
        for pp in o.data.polygons: pp.use_smooth = True
    for i in range(26):
        a = rnd.uniform(-0.8, 2.4); d = rnd.uniform(0.3, 0.55); hd_mushroom(math.cos(a) * d, math.sin(a) * d * 0.85, rnd.uniform(0.03, 0.09), rnd.uniform(0.025, 0.045), rnd, emit=1.3)

def hd_puddle(seed):
    """standing water decal: a dark, glassy, irregular pool lying flat on the floor"""
    rnd = random.Random(seed); n = 18; pts = []
    for i in range(n):
        a = i / n * math.tau; r = 0.42 * (1 + 0.18 * math.sin(a * 3 + 1) + rnd.uniform(-.08, .08)); pts.append((math.cos(a) * r, math.sin(a) * r * 0.8))
    hd_flat(pts, 0.0, hexcol(HPAL['water']), mat=mat_color('hd_water', rough=0.2), t=0.004)
    inner = [(x * 0.62 + 0.04, y * 0.55 - 0.02) for x, y in pts]
    hd_flat(inner, 0.004, hexcol('#13262d'), mat=mat_color('hd_water', rough=0.2), t=0.002)

def hd_forge(seed):
    """a rough camp smelter: a dry-stone furnace with a glowing mouth toward the viewer, a short stack, bellows and slag"""
    rnd = random.Random(seed); R = 0.4
    for ring in range(5):
        z = ring * 0.14; r = R - ring * 0.035; n = 11
        for i in range(n):
            a = (i + ring * 0.5) / n * math.tau
            if ring < 2 and abs(((a - math.radians(45)) + math.pi) % math.tau - math.pi) < 0.38: continue   # the mouth, facing +x+y
            x, y = math.cos(a) * r, math.sin(a) * r
            hd_rock(x, y, z + 0.07, 0.1, rnd, squash=0.65, sub=1)
    em = mat_color('hd_ember', rough=1, emit=2.4)
    cyl(0, 0, 0.0, 0.62, 0.27, hexcol(HPAL['coal']))
    for i in range(14):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.22); s = rnd.uniform(0.04, 0.07)
        box(math.cos(a) * d - s, math.sin(a) * d - s, 0.58, math.cos(a) * d + s, math.sin(a) * d + s, 0.58 + s, hexcol(HPAL['ember'], 0.1, rnd) if rnd.random() < .6 else hexcol(HPAL['coal']), mat=em if rnd.random() < .6 else None, bevel=0.01)
    for i in range(6):   # glow in the mouth
        a = math.radians(45) + rnd.uniform(-.25, .25); d = rnd.uniform(0.2, 0.36); s = rnd.uniform(0.04, 0.06)
        box(math.cos(a) * d - s, math.sin(a) * d - s, 0.02, math.cos(a) * d + s, math.sin(a) * d + s, 0.02 + s, hexcol(HPAL['ember'], 0.1, rnd), mat=em, bevel=0.01)
    for k in range(6):   # stack at the back
        z = 0.7 + k * 0.13; hd_rock(-0.12 + rnd.uniform(-.02, .02), -0.12, z, 0.15 - k * 0.006, rnd, squash=0.55, sub=1)
    cyl(-0.12, -0.12, 1.3, 1.46, 0.08, hexcol('#151312'))
    box(0.42, -0.42, 0.18, 0.78, -0.12, 0.3, hexcol('#7a5a3c'), bevel=0.04); hd_beam((0.42, -0.27, 0.24), (0.3, -0.18, 0.2), 0.04, 0.04, hexcol(HPAL['iron']), hd_iron())   # bellows
    for i in range(6):
        a = rnd.uniform(1.0, 2.4); d = rnd.uniform(0.5, 0.65); blob(math.cos(a) * d, math.sin(a) * d, 0.03, rnd.uniform(0.04, 0.07), hexcol('#2a2420', 0.1, rnd), mat=mat_color(rough=0.3), rnd=rnd, sub=1)
    cyl(0.5, 0.25, 0, 0.16, 0.09, hexcol('#5a3f30'), seg=10, r1=0.11)       # crucible

def hd_crate(x, y, z, s, rnd, rz=0.0):
    c = hexcol(HPAL['timber'], 0.08, rnd); e = hexcol(HPAL['timberd'], 0.05, rnd); m = hd_wood()
    box(x - s, y - s, z, x + s, y + s, z + 2 * s, c, mat=m, rz=rz, bevel=0.01)
    t = 0.035; P = (x, y, z + s)
    for dx in (-1, 1):
        for dy in (-1, 1): box(x + dx * s - t, y + dy * s - t, z, x + dx * s + t, y + dy * s + t, z + 2 * s, e, mat=m, rz=rz, pivot=P)
    for zz in (z, z + 2 * s - 2 * t):
        box(x - s - .005, y - s - .005, zz, x + s + .005, y + s + .005, zz + 2 * t, e, mat=m, rz=rz, pivot=P)

def hd_crates(seed):
    rnd = random.Random(seed)
    hd_crate(-0.18, -0.12, 0, 0.24, rnd, rz=6); hd_crate(0.28, 0.12, 0, 0.18, rnd, rz=-12); hd_crate(-0.16, -0.1, 0.48, 0.18, rnd, rz=20)
    cyl(0.18, -0.3, 0, 0.42, 0.13, hexcol(HPAL['timber']), mat=hd_wood(), seg=12)          # a small keg
    for z in (0.06, 0.36): cyl(0.18, -0.3, z, z + 0.03, 0.135, hexcol(HPAL['iron']), mat=hd_iron(), seg=12)
    hd_beam((-0.45, 0.32, 0.03), (0.0, 0.42, 0.03), 0.08, 0.04, hexcol(HPAL['timberl']))     # a loose plank

def hd_mask_pass(sc, path):
    """the R recolour mask: HD_MASK objects white, everything else black, same camera and canvas"""
    white = bpy.data.materials.new('hd_mask_w'); black = bpy.data.materials.new('hd_mask_k')
    for m, c in ((white, (1, 1, 1, 1)), (black, (0, 0, 0, 1))):
        m.use_nodes = True; N = m.node_tree.nodes; N.clear(); em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = c; em.inputs['Strength'].default_value = 1.0
        out = N.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(em.outputs['Emission'], out.inputs['Surface'])
    ids = {o.name for o in HD_MASK}
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        if o.name == 'ShadowCatcher': o.hide_render = True; continue
        o.data.materials.clear(); o.data.materials.append(white if o.name in ids else black)
    sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

def kit_hollowdeep_v1():
    K = {}
    # rock faces: about one tile, ~1.2 m tall; anchor = the tile centre at the foot
    K['hd_vein_a'] = (lambda: hd_vein(301, 'band'), 132, 104, 44, 78, 'prop')
    K['hd_vein_b'] = (lambda: hd_vein(302, 'clusters', h=1.05, wide=1.1), 132, 104, 44, 78, 'prop')
    K['hd_vein_c'] = (lambda: hd_vein(303, 'veins', h=1.25), 132, 104, 44, 78, 'prop')
    K['hd_vein_spent'] = (lambda: hd_vein(301, 'band', spent=True), 132, 104, 44, 78, 'prop')
    K['hd_cart'] = (lambda: hd_cart(311), 124, 92, 48, 62, 'prop')
    K['hd_cart_tipped'] = (lambda: hd_cart_tipped(312), 128, 88, 50, 56, 'prop')
    K['hd_rails_x'] = (lambda: hd_rails('x', 313), 76, 48, 38, 24, 'wall')     # flat track: no outline, so segments join
    K['hd_rails_y'] = (lambda: hd_rails('y', 314), 76, 48, 38, 24, 'wall')
    K['hd_timber_set'] = (lambda: hd_timber_set('x', 315), 168, 144, 40, 122, 'prop')
    K['hd_timber_set_y'] = (lambda: hd_timber_set('y', 316), 168, 144, 40, 122, 'prop')
    K['hd_beam_fallen'] = (lambda: hd_beam_fallen(317), 120, 72, 48, 44, 'prop')
    K['hd_pick_rack'] = (lambda: hd_pick_rack(318), 128, 96, 42, 72, 'prop')
    K['hd_ore_pile'] = (lambda: hd_ore_pile(319), 84, 64, 42, 42, 'prop')
    K['hd_spoil'] = (lambda: hd_spoil(320), 112, 72, 48, 48, 'prop')
    K['hd_lantern'] = (lambda: hd_lantern(321), 148, 128, 30, 108, 'prop')
    K['hd_cage'] = (lambda: hd_cage(322), 136, 120, 42, 92, 'prop')
    K['hd_bones'] = (lambda: hd_bones(323), 72, 48, 36, 26, 'prop')
    K['hd_fungus_a'] = (lambda: hd_fungus_a(324), 72, 72, 36, 50, 'prop')
    K['hd_fungus_b'] = (lambda: hd_fungus_b(325), 84, 64, 42, 44, 'prop')
    K['hd_puddle'] = (lambda: hd_puddle(326), 80, 44, 40, 22, 'wall')         # flat decal: no outline, no ground shadow
    K['hd_forge'] = (lambda: hd_forge(327), 156, 140, 52, 108, 'prop')
    K['hd_crates'] = (lambda: hd_crates(328), 112, 100, 46, 70, 'prop')
    return K

# ---------------------------------------------------------------- Keep kit (keep-v1): Liar's Keep and Gilt Maw props
# Liar's Keep: gilt-framed cracked mirrors, theatre masks, drapes, banners, candelabra, the throne, levers, a banquet table, statues,
# columns, armour stands, bookcases. Gilt Maw: hoard heaps, coin spills and stacks, counting tables, round vault doors, serpent bones,
# gilded urns, braziers, columns and the golden idol. Self-contained like hollowdeep-v1 (helpers prefixed kp_), no Ludo, no masks.
KPAL = dict(stone=['#5b5752', '#4d4945', '#625d57'], stoned='#3a3734', gilt='#c9a23c', giltd='#8a6a22', giltl='#f0cf6a', crimson='#6a1a2a', crimsonl='#8e2a3c',
            purple='#4a2a5a', wood='#5a4128', woodd='#3b2a1a', woodl='#7a5a38', glass='#9fb4c4', glassl='#cfe0ea', iron='#34353a', ironl='#5b5d63',
            bone='#cfc5a8', boned='#a69c82', wax='#e8e0c8', flame='#ffc060', paper='#cbb98e', leather='#4a2c1c', steel='#8d9096', coin='#e2b830', coind='#a97c1a',
            snake='#6b6a3c', ruby='#a01830', emerald='#2f8a52')
def kp_stone(): return mat_color('kp_stone', rough=0.85, noise=0.5)
def kp_gilt(): return mat_color('kp_gilt', rough=0.32, noise=0.15)
def kp_wood(): return mat_color('kp_wood', rough=0.85, noise=0.35)
def kp_cloth(): return mat_color('kp_cloth', rough=0.95, noise=0.2)
def kp_metal(): return mat_color('kp_metal', rough=0.45, noise=0.2)
def kp_glass(): return mat_color('kp_glass', rough=0.12, emit=0.18)
def kp_glow(): return mat_color('kp_glow', rough=0.5, emit=3.0)
def kp_c(k, j=0.0, rnd=None): return hexcol(KPAL[k] if isinstance(KPAL[k], str) else KPAL[k][0], j, rnd)

def kp_plinth(w, d, h, rnd, col='stone'):
    box(-w, -d, 0, w, d, h * 0.7, hexcol(rnd.choice(KPAL['stone']), 0.05, rnd), mat=kp_stone(), bevel=0.02)
    box(-w * 0.85, -d * 0.85, h * 0.7, w * 0.85, d * 0.85, h, hexcol(KPAL['stone'][2], 0.05, rnd), mat=kp_stone(), bevel=0.02)

def kp_column(seed, h=2.1, broken=False, gilded=False):
    rnd = random.Random(seed); mat = kp_gilt() if gilded else kp_stone(); col = kp_c('gilt') if gilded else hexcol(KPAL['stone'][0], 0.05, rnd)
    box(-0.3, -0.3, 0, 0.3, 0.3, 0.14, col, mat=mat, bevel=0.02); cyl(0, 0, 0.14, h if not broken else h * 0.55, 0.2, col, mat=mat, seg=12, r1=0.17)
    for i in range(6): a = i / 6 * math.tau; cyl(math.cos(a) * 0.18, math.sin(a) * 0.18, 0.2, (h if not broken else h * 0.52) - 0.05, 0.02, hexcol(KPAL['stoned']) if not gilded else kp_c('giltd'), mat=mat, seg=5)
    if not broken:
        box(-0.28, -0.28, h, 0.28, 0.28, h + 0.12, col, mat=mat, bevel=0.02); box(-0.22, -0.22, h - 0.1, 0.22, 0.22, h, col, mat=mat, bevel=0.02)
    else:
        for i in range(5):
            a = rnd.uniform(0, math.tau); d = rnd.uniform(0.28, 0.5); blob(math.cos(a) * d, math.sin(a) * d, 0.08, rnd.uniform(0.07, 0.13), hexcol(KPAL['stone'][1], 0.08, rnd), mat=kp_stone(), rnd=rnd, sub=1, squash=0.6, jitter=0.25)
        cyl(0.5, 0.2, 0.14, 0.34, 0.18, col, mat=mat, seg=12, rz=0, axis='z')

def kp_mirror(seed):
    rnd = random.Random(seed); W, H = 0.42, 1.75
    box(-W, -0.07, 0, W, 0.07, 0.08, kp_c('woodd'), mat=kp_wood(), bevel=0.01)
    for s in (-1, 1): box(s * W * 0.82 - 0.03, -0.15, 0, s * W * 0.82 + 0.03, 0.15, 0.1, kp_c('woodd'), mat=kp_wood())
    box(-W, -0.04, 0.18, W, 0.04, H, kp_c('gilt'), mat=kp_gilt(), bevel=0.03)
    box(-W + 0.07, 0.04, 0.25, W - 0.07, 0.065, H - 0.08, kp_c('glass'), mat=kp_glass())
    for x0 in (-0.2, 0.1):
        box(x0, 0.066, 0.45, x0 + 0.08, 0.07, H - 0.2, kp_c('glassl'), mat=kp_glass(), rz=0)
    for i in range(6):   # the cracks: thin dark wedges from one impact point
        a = math.radians(i * 60 + rnd.uniform(-12, 12)); L = rnd.uniform(0.25, 0.5); cx, cz = 0.04, 1.0
        box(cx - 0.006, 0.07, cz - 0.006, cx + math.cos(a) * L, 0.075, cz + math.sin(a) * L, kp_c('iron'), mat=kp_metal(), ry=0) if False else None
        bm = bmesh.new(); p0 = G(cx, 0.07, cz); p1 = G(cx + math.cos(a) * L, 0.07, cz + math.sin(a) * L)
        vs = [bm.verts.new(p0 + Vector((0, 0, 0.006))), bm.verts.new(p0 - Vector((0, 0, 0.006))), bm.verts.new(p1)]; bm.faces.new(vs); _obj(bm, 'crack', kp_c('iron'), mat_color('kp_crack', rough=0.9))
    for x in (-W, W): blob(x, 0, H + 0.02, 0.05, kp_c('giltl'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.05)
    blob(0, 0, H + 0.08, 0.07, kp_c('giltl'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.05)
    for i in range(4): box(rnd.uniform(-0.5, 0.5), rnd.uniform(0.15, 0.4), 0.0, 0, 0, 0, kp_c('glass'), mat=kp_glass()) if False else blob(rnd.uniform(-0.45, 0.45), rnd.uniform(0.15, 0.4), 0.015, rnd.uniform(0.03, 0.06), kp_c('glassl'), mat=kp_glass(), rnd=rnd, sub=0, squash=0.3, jitter=0.4)

def kp_masks(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('wood')
    for s in (-1, 1): box(s * 0.4 - 0.04, -0.06, 0, s * 0.4 + 0.04, 0.06, 1.7, wc, mat=wm, bevel=0.01)
    box(-0.44, -0.06, 1.62, 0.44, 0.06, 1.7, wc, mat=wm); box(-0.44, -0.06, 0.1, 0.44, 0.06, 0.16, wc, mat=wm)
    for x, z, c, smile in ((-0.2, 1.2, '#e8e0cc', 1), (0.2, 0.8, '#2a2228', 0), (-0.15, 0.55, '#8a1a2a', 1)):
        blob(x, 0.07, z, 0.16, hexcol(c, 0.03, rnd), mat=mat_color('kp_mask_' + c, rough=0.5), rnd=rnd, sub=2, squash=0.3, jitter=0.03).scale.y = 0.45
        for ex in (-0.06, 0.06): blob(x + ex, 0.1, z + 0.04, 0.025, hexcol('#14101a'), mat=mat_color(rough=1), rnd=rnd, sub=1, jitter=0)
        box(x - 0.06, 0.1, z - 0.08 + (0 if smile else -0.02), x + 0.06, 0.11, z - 0.06 + (0.03 if smile else 0), hexcol('#14101a'), mat=mat_color(rough=1))
        box(x - 0.01, 0.05, z + 0.12, x + 0.01, 0.08, 1.62, kp_c('giltd'), mat=kp_gilt())

def kp_curtain(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('woodd')
    for s in (-1, 1): box(s * 0.62 - 0.04, -0.06, 0, s * 0.62 + 0.04, 0.06, 2.0, wc, mat=wm, bevel=0.01)
    box(-0.66, -0.06, 1.94, 0.66, 0.06, 2.02, kp_c('gilt'), mat=kp_gilt())
    cm = kp_cloth()
    for s in (-1, 1):
        for i in range(5):
            x = s * (0.55 - i * 0.075); w = 0.07; sway = math.sin(i * 1.3 + s) * 0.03
            c = hexcol(KPAL['crimson'] if i % 2 else KPAL['crimsonl'], 0.04, rnd)
            hd_hull([(x - w / 2, 0.0 + sway, 1.92), (x + w / 2, 0.0 + sway, 1.92), (x - w / 2 + s * 0.05, 0.06, 0.0), (x + w / 2 + s * 0.05, 0.06, 0.0), (x - w / 2 + s * 0.05, 0.11 + sway, 0.0), (x + w / 2 + s * 0.05, 0.11 + sway, 0.0)], c, mat=cm)
        box(s * 0.62 - 0.07, -0.02, 0.9, s * 0.62 + 0.07, 0.08, 0.96, kp_c('gilt'), mat=kp_gilt())      # tie-back
    for i in range(8): box(-0.6 + i * 0.16, -0.05, 1.84, -0.52 + i * 0.16, 0.05, 1.94, kp_c('giltd'), mat=kp_gilt()) if i % 2 == 0 else None

def kp_banner(seed):
    rnd = random.Random(seed)
    cyl(0, 0, 0, 2.0, 0.035, kp_c('woodd'), mat=kp_wood(), seg=6); box(-0.42, -0.03, 1.86, 0.42, 0.03, 1.91, kp_c('woodd'), mat=kp_wood())
    for s in (-1, 1): blob(s * 0.44, 0, 1.88, 0.04, kp_c('gilt'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.05)
    blob(0, 0, 2.04, 0.06, kp_c('gilt'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.05)
    cm = kp_cloth()
    hd_hull([(-0.38, 0.03, 1.86), (0.38, 0.03, 1.86), (-0.36, 0.1, 0.95), (0.4, 0.07, 1.05), (-0.36, 0.04, 0.95), (0.36, 0.03, 1.05)], kp_c('purple'), mat=cm)
    for i, (x, z) in enumerate(((-0.3, 0.95), (-0.12, 0.8), (0.04, 1.0), (0.2, 0.85), (0.34, 1.0))):
        hd_hull([(x - 0.06, 0.09, z + 0.12), (x + 0.06, 0.09, z + 0.12), (x, 0.1, z - 0.1 - 0.1 * (i % 2)), (x, 0.06, z + 0.1)], kp_c('purple'), mat=cm)
    blob(0, 0.11, 1.5, 0.15, kp_c('gilt'), mat=kp_gilt(), rnd=rnd, sub=2, squash=0.9, jitter=0.02).scale.y = 0.25
    box(-0.05, 0.1, 1.38, 0.05, 0.12, 1.42, kp_c('purple'), mat=cm); box(-0.38, 0.09, 1.78, 0.38, 0.1, 1.82, kp_c('gilt'), mat=kp_gilt())

def kp_candelabra(seed):
    rnd = random.Random(seed); im = kp_metal(); ic = kp_c('iron'); gm = kp_gilt()
    cyl(0, 0, 0, 0.06, 0.2, ic, mat=im, seg=10, r1=0.14); cyl(0, 0, 0.06, 1.2, 0.03, ic, mat=im, seg=8)
    for z in (0.5, 1.2): blob(0, 0, z, 0.06, kp_c('gilt'), mat=gm, rnd=rnd, sub=1, jitter=0.03)
    box(-0.35, -0.025, 1.2, 0.35, 0.025, 1.24, ic, mat=im)
    for x, z in ((-0.34, 1.24), (0.0, 1.32), (0.34, 1.24)):
        cyl(x, 0, z - 0.04, z + 0.02, 0.05, ic, mat=im, seg=8)
        cyl(x, 0, z + 0.02, z + 0.22, 0.022, hexcol(KPAL['wax'], 0.04, rnd), mat=mat_color('kp_wax', rough=0.7), seg=6)
        blob(x, 0, z + 0.27, 0.035, hexcol(KPAL['flame']), mat=kp_glow(), rnd=rnd, sub=1, squash=1.7, jitter=0.0)
    blob(-0.18, 0.18, 0.02, 0.07, hexcol(KPAL['wax']), mat=mat_color('kp_wax', rough=0.7), rnd=rnd, sub=1, squash=0.3, jitter=0.3)

def kp_throne(seed):
    rnd = random.Random(seed); sm = kp_stone(); sc = hexcol(KPAL['stoned'])
    box(-0.8, -0.65, 0, 0.8, 0.65, 0.18, hexcol(KPAL['stone'][0]), mat=sm, bevel=0.03); box(-0.65, -0.52, 0.18, 0.65, 0.52, 0.34, hexcol(KPAL['stone'][2]), mat=sm, bevel=0.03)
    box(-0.45, -0.35, 0.34, 0.45, 0.4, 0.62, sc, mat=sm, bevel=0.03); box(-0.4, -0.3, 0.62, 0.4, 0.35, 0.7, kp_c('crimson'), mat=kp_cloth(), bevel=0.04)
    box(-0.5, -0.42, 0.62, 0.5, -0.2, 2.2, sc, mat=sm, bevel=0.03); box(-0.4, -0.23, 0.72, 0.4, -0.17, 2.0, kp_c('crimsonl'), mat=kp_cloth(), bevel=0.03)
    for s in (-1, 1):
        box(s * 0.52 - 0.1, -0.4, 0.34, s * 0.52 + 0.1, 0.35, 0.95, sc, mat=sm, bevel=0.03); box(s * 0.52 - 0.12, -0.2, 0.95, s * 0.52 + 0.12, 0.38, 1.02, kp_c('gilt'), mat=kp_gilt(), bevel=0.02)
        blob(s * 0.52, 0.38, 0.98, 0.07, kp_c('giltl'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.03)
        for k in range(3): cyl(s * 0.5 + 0.0, 0.22, 2.2 + k * 0.0, 2.2 + 0.28 + (0.1 if k == 1 else 0), 0.06 - k * 0.0, kp_c('gilt'), mat=kp_gilt(), seg=4, r1=0.0) if False else None
    for i, (x, h) in enumerate(((-0.4, 0.22), (-0.2, 0.34), (0.0, 0.44), (0.2, 0.34), (0.4, 0.22))):
        cyl(x, -0.3, 2.2, 2.2 + h, 0.07, kp_c('gilt'), mat=kp_gilt(), seg=4, r1=0.0)
    box(-0.5, -0.42, 2.2, 0.5, -0.2, 2.26, kp_c('gilt'), mat=kp_gilt())
    for z in (1.3, 1.6): box(-0.28, -0.17, z, 0.28, -0.14, z + 0.03, kp_c('gilt'), mat=kp_gilt())
    for x, z in ((-0.7, 0.18), (0.7, 0.18)): box(x - 0.04, 0.57, z, x + 0.04, 0.6, z + 0.04, kp_c('giltd'), mat=kp_gilt())

def kp_lever(seed, on):
    rnd = random.Random(seed); sm = kp_stone(); sc = hexcol(KPAL['stone'][1])
    box(-0.3, -0.2, 0, 0.3, 0.2, 0.5, sc, mat=sm, bevel=0.03); box(-0.34, -0.24, 0.5, 0.34, 0.24, 0.58, hexcol(KPAL['stoned']), mat=sm, bevel=0.02)
    box(-0.18, -0.01, 0.58, 0.18, 0.12, 0.64, kp_c('iron'), mat=kp_metal())
    a = math.radians(32 if on else -32); L = 0.78; px, pz = 0.0, 0.64
    hd_beam((px, 0.0, pz), (px + math.sin(a) * L, 0.0, pz + math.cos(a) * L), 0.05, 0.05, kp_c('woodl'), kp_wood())
    blob(px + math.sin(a) * L, 0, pz + math.cos(a) * L + 0.02, 0.07, kp_c('gilt') if on else kp_c('ruby'), mat=kp_gilt() if on else mat_color('kp_ruby', rough=0.3, emit=0.5), rnd=rnd, sub=1, jitter=0.02)
    blob(0, 0, 0.64, 0.045, kp_c('ironl'), mat=kp_metal(), rnd=rnd, sub=1, jitter=0.02)
    for i in range(5): blob(rnd.uniform(-0.4, 0.4), rnd.uniform(0.25, 0.45), 0.02, rnd.uniform(0.04, 0.08), sc, mat=sm, rnd=rnd, sub=1, squash=0.5, jitter=0.3)

def kp_statue(seed, headless=True):
    rnd = random.Random(seed); sm = kp_stone(); sc = hexcol(KPAL['stone'][2])
    kp_plinth(0.38, 0.38, 0.55, rnd)
    hd_hull([(-0.22, -0.12, 0.55), (0.22, -0.12, 0.55), (-0.2, 0.12, 0.55), (0.2, 0.12, 0.55), (-0.17, -0.09, 1.5), (0.17, -0.09, 1.5), (-0.17, 0.09, 1.5), (0.17, 0.09, 1.5)], sc, mat=sm)     # robe
    hd_hull([(-0.3, -0.1, 1.4), (0.3, -0.1, 1.4), (-0.3, 0.1, 1.4), (0.3, 0.1, 1.4), (-0.17, -0.09, 1.52), (0.17, -0.09, 1.52), (-0.17, 0.09, 1.52), (0.17, 0.09, 1.52)], sc, mat=sm)       # shoulders
    hd_beam((0.28, 0, 1.35), (0.34, -0.25, 1.0), 0.09, 0.09, sc, sm); hd_beam((-0.28, 0, 1.35), (-0.3, -0.1, 0.9), 0.09, 0.09, sc, sm)
    cyl(0, 0, 1.52, 1.62, 0.07, sc, mat=sm, seg=8)
    if headless:
        blob(0.4, -0.45, 0.1, 0.12, sc, mat=sm, rnd=rnd, sub=2, squash=1.0, jitter=0.1)
        for i in range(4): blob(rnd.uniform(0.2, 0.6), rnd.uniform(-0.6, -0.25), 0.03, rnd.uniform(0.03, 0.07), sc, mat=sm, rnd=rnd, sub=1, squash=0.5, jitter=0.3)
    else: blob(0, 0, 1.72, 0.12, sc, mat=sm, rnd=rnd, sub=2, squash=1.1, jitter=0.03)

def kp_armour(seed):
    rnd = random.Random(seed); sm = kp_metal(); sc = kp_c('steel', 0.05, rnd)
    box(-0.25, -0.25, 0, 0.25, 0.25, 0.08, kp_c('woodd'), mat=kp_wood(), bevel=0.01)
    for s in (-1, 1): hd_beam((s * 0.09, 0, 0.08), (s * 0.1, 0, 0.85), 0.1, 0.1, sc, sm); blob(s * 0.1, 0, 0.18, 0.08, sc, mat=sm, rnd=rnd, sub=1, jitter=0.03)
    hd_hull([(-0.2, -0.12, 0.85), (0.2, -0.12, 0.85), (-0.2, 0.12, 0.85), (0.2, 0.12, 0.85), (-0.24, -0.15, 1.35), (0.24, -0.15, 1.35), (-0.24, 0.15, 1.35), (0.24, 0.15, 1.35)], sc, mat=sm)
    for s in (-1, 1): blob(s * 0.3, 0, 1.38, 0.12, sc, mat=sm, rnd=rnd, sub=1, jitter=0.03); hd_beam((s * 0.3, 0, 1.3), (s * 0.34, -0.12, 0.95), 0.09, 0.09, sc, sm)
    blob(0, 0, 1.58, 0.14, sc, mat=sm, rnd=rnd, sub=2, squash=1.15, jitter=0.02); box(-0.1, -0.16, 1.55, 0.1, -0.12, 1.58, kp_c('iron'), mat=sm)
    cyl(0, 0, 1.7, 1.84, 0.015, kp_c('crimson'), mat=kp_cloth(), seg=4, r1=0.04)
    hd_beam((0.34, -0.12, 0.3), (0.34, -0.12, 1.6), 0.04, 0.04, kp_c('woodl'), kp_wood()); hd_cone((0.34, -0.12, 1.6), (0.34, -0.12, 1.85), 0.05, 0.0, sc, mat=sm, seg=4)

def kp_banquet(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('wood', 0.04, rnd)
    for sx in (-0.62, 0.62):
        for sy in (-0.28, 0.28): box(sx - 0.05, sy - 0.05, 0, sx + 0.05, sy + 0.05, 0.7, kp_c('woodd'), mat=wm)
    box(-0.78, -0.4, 0.7, 0.78, 0.4, 0.76, wc, mat=wm, bevel=0.015)
    box(-0.74, -0.37, 0.76, 0.74, 0.37, 0.765, kp_c('crimsonl'), mat=kp_cloth())
    for x in (-0.5, -0.1, 0.35):
        cyl(x, -0.12, 0.765, 0.775, 0.1, hexcol('#d8d2c0'), mat=mat_color('kp_plate', rough=0.4), seg=10)
        cyl(x + 0.14, 0.18, 0.765, 0.84, 0.03, kp_c('gilt'), mat=kp_gilt(), seg=8, r1=0.02)
    for i in range(4): blob(-0.3 + i * 0.2, 0.0, 0.8, 0.045, hexcol(rnd.choice(['#a03a2a', '#c8a030', '#5a8a3a'])), mat=mat_color('kp_fruit', rough=0.5), rnd=rnd, sub=1, jitter=0.05)
    box(-0.12, 0.04, 0.765, 0.22, 0.08, 0.8, kp_c('steel'), mat=kp_metal())
    cyl(0.6, 0.0, 0.765, 1.0, 0.025, hexcol(KPAL['wax']), mat=mat_color('kp_wax', rough=0.7), seg=6); blob(0.6, 0, 1.03, 0.03, hexcol(KPAL['flame']), mat=kp_glow(), rnd=rnd, sub=1, squash=1.7, jitter=0)
    for sx in (-0.9, 0.9):   # an overturned chair at one end
        pass
    box(0.95, 0.35, 0.0, 1.35, 0.7, 0.05, wc, mat=wm, rx=0, rz=30); box(0.95, 0.35, 0.05, 1.0, 0.7, 0.5, wc, mat=wm, rz=30)

def kp_bookcase(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('woodd')
    box(-0.55, -0.12, 0, 0.55, 0.16, 1.9, wc, mat=wm, bevel=0.02); box(-0.5, -0.04, 0.06, 0.5, 0.17, 1.84, kp_c('wood'), mat=wm)
    for z in (0.5, 0.95, 1.4): box(-0.5, -0.04, z, 0.5, 0.17, z + 0.04, wc, mat=wm)
    for z0 in (0.1, 0.54, 0.99, 1.44):
        x = -0.46
        while x < 0.38:
            w = rnd.uniform(0.04, 0.09); h = rnd.uniform(0.26, 0.38)
            if rnd.random() < 0.12: x += 0.1; continue
            box(x, 0.0, z0, x + w, 0.15, z0 + h, hexcol(rnd.choice(['#6a2a2a', '#2a3a5a', '#4a3a22', '#3a4a2a', '#5a2a5a', '#8a7a4a']), 0.08, rnd), mat=kp_cloth()); x += w + 0.005
    box(0.2, 0.0, 0.54, 0.44, 0.15, 0.58, kp_c('paper'), mat=kp_cloth(), rz=12)
    for i in range(4): box(rnd.uniform(-0.6, 0.5), rnd.uniform(0.2, 0.5), 0.0, 0, 0, 0, kp_c('paper'), mat=kp_cloth()) if False else box(rnd.uniform(-0.5, 0.4), rnd.uniform(0.25, 0.5), 0.0, 0.0, 0.0, 0.0, kp_c('paper'), mat=kp_cloth()) if False else None
    box(0.2, 0.22, 0.0, 0.5, 0.45, 0.012, kp_c('paper'), mat=kp_cloth(), rz=20); box(-0.5, 0.25, 0.0, -0.2, 0.5, 0.012, kp_c('paper'), mat=kp_cloth(), rz=-15)

def kp_shards(seed):
    rnd = random.Random(seed)
    for i in range(14):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.42); w = rnd.uniform(0.05, 0.14)
        pts = [(math.cos(a) * d + rnd.uniform(-w, w), math.sin(a) * d * 0.8 + rnd.uniform(-w, w)) for _ in range(3)]
        hd_flat(pts, rnd.uniform(0.0, 0.01), kp_c('glassl' if i % 2 else 'glass'), mat=kp_glass(), t=0.01)
    box(-0.3, -0.05, 0, 0.3, 0.05, 0.05, kp_c('gilt'), mat=kp_gilt(), rz=25)

# ---- Gilt Maw
def kp_goldmat(): return mat_color('kp_gold', rough=0.28, noise=0.22)
def kp_coin(x, y, z, r, rnd, tilt=True, col=None):
    o = cyl(x, y, z, z + 0.012, r, hexcol(col or rnd.choice([KPAL['coin'], KPAL['coin'], KPAL['coind'], KPAL['giltl']]), 0.06, rnd), mat=kp_goldmat(), seg=9)
    if tilt: o.rotation_euler = (rnd.uniform(-0.5, 0.5), rnd.uniform(-0.5, 0.5), 0.0)
    return o

def kp_hoard(seed, r=0.62, h=0.55, gems=True):
    rnd = random.Random(seed); gm = kp_goldmat()
    blob(0, 0, 0.05, r, hexcol(KPAL['coind']), mat=gm, rnd=rnd, sub=2, squash=h / r * 0.9, jitter=0.12)
    for i in range(int(46 * r / 0.62) + 8):
        a = rnd.uniform(0, math.tau); d = abs(rnd.gauss(0, r * 0.5)); d = min(d, r * 0.95); z = (h * 0.95) * (1 - (d / r) ** 1.6) + 0.02
        kp_coin(math.cos(a) * d, math.sin(a) * d * 0.9, z, rnd.uniform(0.05, 0.075), rnd)
    for i in range(int(7 * r / 0.62) + 1):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.1, r * 0.7); z = h * (1 - (d / r) ** 1.6) + 0.04
        hd_cone((math.cos(a) * d, math.sin(a) * d, z - 0.02), (math.cos(a) * d + rnd.uniform(-0.08, 0.08), math.sin(a) * d + rnd.uniform(-0.08, 0.08), z + rnd.uniform(0.1, 0.2)), 0.025, 0.012, kp_c('gilt'), mat=gm, seg=5)
    if gems:
        for col, em in (('ruby', 0.6), ('emerald', 0.5), ('ruby', 0.5)):
            a = rnd.uniform(0, math.tau); d = rnd.uniform(0.05, r * 0.6); z = h * (1 - (d / r) ** 1.6) + 0.06
            blob(math.cos(a) * d, math.sin(a) * d, z, 0.04, kp_c(col), mat=mat_color('kp_gem_' + col, rough=0.15, emit=em), rnd=rnd, sub=1, jitter=0.1)
    cyl(r * 0.5, -r * 0.3, 0.05, 0.3, 0.05, kp_c('giltl'), mat=gm, seg=8, r1=0.035)                                    # a chalice
    cyl(r * 0.5, -r * 0.3, 0.3, 0.35, 0.075, kp_c('giltl'), mat=gm, seg=10, r1=0.05)
    box(-r * 0.6, r * 0.2, 0.0, -r * 0.2, r * 0.55, 0.2, kp_c('wood'), mat=kp_wood(), rz=30)                          # a spilled chest corner

def kp_coins(seed):
    rnd = random.Random(seed)
    for i in range(34):
        a = rnd.uniform(0, math.tau); d = abs(rnd.gauss(0, 0.2)); kp_coin(math.cos(a) * d, math.sin(a) * d * 0.85, 0.0 + rnd.uniform(0, 0.012) + (0.02 if d < 0.1 else 0), rnd.uniform(0.045, 0.065), rnd, tilt=d < 0.15)
    for i in range(10): kp_coin(rnd.uniform(-0.5, 0.5), rnd.uniform(-0.4, 0.4), 0.0, 0.05, rnd, tilt=False)
    for k in range(3):
        for j in range(4 + k * 2): kp_coin(0.3 + k * 0.01, 0.12 - k * 0.1, j * 0.014, 0.06, rnd, tilt=False)

def kp_coinstacks(seed):
    rnd = random.Random(seed)
    for sx, sy, n in ((-0.25, -0.12, 14), (0.0, 0.1, 9), (0.28, -0.1, 18), (-0.1, 0.3, 6), (0.35, 0.28, 11)):
        for j in range(n): kp_coin(sx + rnd.uniform(-0.006, 0.006), sy + rnd.uniform(-0.006, 0.006), j * 0.0145, 0.075, rnd, tilt=False)
    kp_coin(-0.3, 0.2, 0.0, 0.075, rnd, tilt=False); kp_coin(0.1, -0.3, 0.0, 0.075, rnd, tilt=False)

def kp_counting(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('wood', 0.04, rnd)
    for sx in (-0.68, 0.68):
        for sy in (-0.3, 0.3): box(sx - 0.05, sy - 0.05, 0, sx + 0.05, sy + 0.05, 0.75, kp_c('woodd'), mat=wm)
    box(-0.82, -0.42, 0.75, 0.82, 0.42, 0.82, wc, mat=wm, bevel=0.015); box(-0.7, -0.3, 0.3, 0.7, 0.3, 0.34, kp_c('woodd'), mat=wm)
    box(-0.7, -0.22, 0.82, -0.3, 0.05, 0.86, kp_c('leather'), mat=kp_cloth(), rz=8); box(-0.66, -0.2, 0.86, -0.34, 0.03, 0.9, kp_c('paper'), mat=kp_cloth(), rz=8)
    cyl(0.0, 0.2, 0.82, 0.86, 0.04, kp_c('iron'), mat=kp_metal(), seg=8)      # a pair of scales
    cyl(0.0, 0.2, 0.86, 1.15, 0.012, kp_c('iron'), mat=kp_metal(), seg=5); box(-0.2, 0.19, 1.13, 0.2, 0.21, 1.15, kp_c('iron'), mat=kp_metal())
    for s in (-1, 1): cyl(s * 0.2, 0.2, 0.97, 1.13, 0.003, kp_c('ironl'), mat=kp_metal(), seg=3); cyl(s * 0.2, 0.2, 0.93, 0.97, 0.07, kp_c('gilt'), mat=kp_gilt(), seg=10, r1=0.05)
    for j in range(8): kp_coin(0.52, -0.12, 0.82 + j * 0.0145, 0.06, rnd, tilt=False)
    for j in range(5): kp_coin(0.42, 0.12, 0.82 + j * 0.0145, 0.06, rnd, tilt=False)
    for i in range(6): kp_coin(rnd.uniform(0.25, 0.7), rnd.uniform(-0.3, 0.3), 0.83, 0.05, rnd)
    cyl(0.28, -0.15, 0.82, 0.88, 0.014, hexcol(KPAL['wax']), mat=mat_color('kp_wax', rough=0.7), seg=6); blob(0.28, -0.15, 0.91, 0.028, hexcol(KPAL['flame']), mat=kp_glow(), rnd=rnd, sub=1, squash=1.7, jitter=0)
    box(-0.55, 0.38, 0.0, -0.25, 0.65, 0.35, wc, mat=wm, rz=10); box(-0.54, 0.4, 0.35, -0.28, 0.64, 0.4, kp_c('woodd'), mat=wm, rz=10)       # a stool

def kp_vaultdoor(seed):
    rnd = random.Random(seed); sm = kp_stone(); sc = hexcol(KPAL['stone'][0])
    for s in (-1, 1): box(s * 0.8 - 0.15, -0.14, 0, s * 0.8 + 0.15, 0.14, 2.1, sc, mat=sm, bevel=0.02)
    box(-0.95, -0.14, 1.95, 0.95, 0.14, 2.2, sc, mat=sm, bevel=0.02)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.78, radius2=0.78, depth=0.14); bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=G(0.1, 0.06, 1.0), verts=bm.verts); _obj(bm, 'door', kp_c('iron'), kp_metal())
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.62, radius2=0.62, depth=0.08); bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=G(0.1, 0.12, 1.0), verts=bm.verts); _obj(bm, 'doorin', kp_c('ironl'), kp_metal())
    for i in range(12): a = i / 12 * math.tau; blob(0.1 + math.cos(a) * 0.7, 0.12, 1.0 + math.sin(a) * 0.7, 0.04, kp_c('gilt'), mat=kp_gilt(), rnd=rnd, sub=1, jitter=0.03)
    for i in range(8):
        a = i / 8 * math.tau; hd_beam((0.1, 0.17, 1.0), (0.1 + math.cos(a) * 0.5, 0.17, 1.0 + math.sin(a) * 0.5), 0.045, 0.03, kp_c('giltd'), kp_metal())
    cyl(0.1, 0.2, 0.98, 1.02, 0.14, kp_c('gilt'), mat=kp_gilt(), seg=14, axis='y') if False else blob(0.1, 0.2, 1.0, 0.13, kp_c('gilt'), mat=kp_gilt(), rnd=rnd, sub=2, squash=0.6, jitter=0.02)
    hd_beam((0.1 - 0.5, 0.18, 1.0 + 0.4), (0.1 + 0.3, 0.19, 1.0 - 0.45), 0.02, 0.02, kp_c('iron'), kp_metal())                 # the crack
    for i in range(4): blob(rnd.uniform(-1.0, 1.1), rnd.uniform(0.25, 0.55), 0.03, rnd.uniform(0.04, 0.09), sc, mat=sm, rnd=rnd, sub=1, squash=0.5, jitter=0.3)
    for i in range(6): kp_coin(rnd.uniform(-0.5, 0.7), rnd.uniform(0.25, 0.5), 0.0, 0.05, rnd)

def kp_serpent_bones(seed):
    rnd = random.Random(seed); m = mat_color('kp_bone', rough=0.7); n = 15
    pts = [(-0.9 + i * 0.12, math.sin(i * 0.8) * 0.18, 0) for i in range(n)]
    for i, (x, y, _) in enumerate(pts):
        sc = 1.0 - abs(i - 6) * 0.04; c = hexcol(KPAL['bone'], 0.06, rnd)
        blob(x, y, 0.06, 0.045 * sc, c, mat=m, rnd=rnd, sub=1, squash=0.9, jitter=0.1)
        for s in (-1, 1):
            hd_cone((x, y, 0.07), (x + 0.02, y + s * 0.14 * sc, 0.0), 0.014, 0.01, hexcol(KPAL['boned'], 0.05, rnd), mat=m, seg=5)
            hd_cone((x, y, 0.07), (x, y + s * 0.08 * sc, 0.2 * sc), 0.012, 0.008, c, mat=m, seg=5)
    x, y = pts[-1][0] + 0.12, pts[-1][1]
    blob(x + 0.08, y, 0.09, 0.1, hexcol(KPAL['bone']), mat=m, rnd=rnd, sub=2, squash=0.6, jitter=0.05)
    blob(x + 0.2, y, 0.07, 0.07, hexcol(KPAL['bone']), mat=m, rnd=rnd, sub=2, squash=0.55, jitter=0.05)
    for s in (-1, 1):
        hd_cone((x + 0.22, y + s * 0.03, 0.04), (x + 0.24, y + s * 0.03, -0.02), 0.012, 0.0, hexcol(KPAL['wax']), mat=m, seg=4)
        blob(x + 0.1, y + s * 0.05, 0.14, 0.022, hexcol('#14101a'), mat=mat_color(rough=1), rnd=rnd, sub=1, jitter=0)
    kp_coin(0.1, -0.3, 0.0, 0.06, rnd); kp_coin(-0.5, 0.25, 0.0, 0.06, rnd); kp_coin(0.4, 0.2, 0.0, 0.06, rnd)

def kp_urn(seed):
    rnd = random.Random(seed); gm = kp_gilt()
    cyl(0, 0, 0, 0.08, 0.2, kp_c('giltd'), mat=gm, seg=12, r1=0.15)
    prof = [(0.08, 0.14), (0.24, 0.23), (0.44, 0.28), (0.62, 0.24), (0.78, 0.15), (0.86, 0.12), (0.92, 0.17)]
    for (z0, r0), (z1, r1) in zip(prof, prof[1:]): cyl(0, 0, z0, z1, r0, kp_c('gilt'), mat=gm, seg=14, r1=r1)
    for s in (-1, 1):
        for z in (0.7, 0.45): hd_beam((s * 0.15, 0, z + 0.1), (s * 0.3, 0, z - 0.02), 0.035, 0.03, kp_c('giltl'), gm)
        hd_beam((s * 0.3, 0, 0.7), (s * 0.3, 0, 0.45), 0.035, 0.03, kp_c('giltl'), gm)
    for i in range(7): a = i / 7 * math.tau; blob(math.cos(a) * 0.27, math.sin(a) * 0.27, 0.46, 0.03, kp_c('ruby' if i % 2 else 'emerald'), mat=mat_color('kp_gem_' + str(i % 2), rough=0.15, emit=0.4), rnd=rnd, sub=1, jitter=0.05)
    for i in range(5): kp_coin(rnd.uniform(0.3, 0.5), rnd.uniform(-0.3, 0.3), 0.0, 0.05, rnd)

def kp_brazier(seed):
    rnd = random.Random(seed); im = kp_metal(); ic = kp_c('iron')
    for i in range(3):
        a = math.radians(i * 120 + 30); hd_beam((math.cos(a) * 0.3, math.sin(a) * 0.3, 0.0), (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.78), 0.05, 0.05, ic, im)
    cyl(0, 0, 0.78, 0.9, 0.34, kp_c('giltd'), mat=kp_gilt(), seg=12, r1=0.2); cyl(0, 0, 0.9, 0.93, 0.34, kp_c('gilt'), mat=kp_gilt(), seg=12)
    cyl(0, 0, 0.9, 0.92, 0.3, hexcol('#2a1a14'), mat=mat_color('kp_coal', rough=1), seg=12)
    for i in range(5): hd_cone((rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), 0.9), (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 1.15 + rnd.uniform(0, 0.2)), 0.1 - i * 0.012, 0.0, hexcol(KPAL['flame']), mat=kp_glow(), seg=6)
    for i in range(5): blob(math.cos(i * 1.3) * 0.2, math.sin(i * 1.3) * 0.2, 0.95, 0.035, hexcol('#ff7a2a'), mat=kp_glow(), rnd=rnd, sub=1, jitter=0.2)
    for i in range(3): kp_coin(rnd.uniform(0.3, 0.5), rnd.uniform(-0.3, 0.3), 0.0, 0.05, rnd)

def kp_idol(seed):
    rnd = random.Random(seed); gm = kp_goldmat(); sm = kp_stone(); sc = hexcol(KPAL['stone'][0])
    kp_plinth(0.5, 0.5, 0.6, rnd)
    n = 26; pts = []
    for i in range(n):
        t = i / (n - 1); a = t * 4.4 + 0.3; r = 0.3 * (1 - t * 0.55); z = 0.62 + t * 1.35 * (1 - 0.2 * t) + (0.08 if t > 0.82 else 0)
        pts.append((math.cos(a) * r, math.sin(a) * r, z, 0.15 * (1 - t * 0.6) + 0.035))
    for (x, y, z, rr) in pts: blob(x, y, z, rr, kp_c('gilt', 0.05, rnd), mat=gm, rnd=rnd, sub=2, squash=0.95, jitter=0.03)
    x, y, z, rr = pts[-1]; blob(x - 0.05, y, z + 0.1, 0.11, kp_c('giltl'), mat=gm, rnd=rnd, sub=2, squash=0.75, jitter=0.03)
    for s in (-1, 1): blob(x - 0.1, y + s * 0.06, z + 0.15, 0.025, kp_c('ruby'), mat=mat_color('kp_gem_ruby', rough=0.1, emit=1.2), rnd=rnd, sub=1, jitter=0)
    hd_cone((x - 0.12, y, z + 0.05), (x - 0.22, y, z - 0.02), 0.02, 0.0, kp_c('wax'), mat=mat_color('kp_bone', rough=0.7), seg=4)
    for i in range(14): kp_coin(rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), 0.0, 0.055, rnd)

def kp_chest_broken(seed):
    rnd = random.Random(seed); wm = kp_wood(); wc = kp_c('wood', 0.05, rnd)
    box(-0.4, -0.25, 0, 0.4, 0.25, 0.34, wc, mat=wm, bevel=0.015, rz=-8)
    for x in (-0.28, 0.24): box(x, -0.27, 0, x + 0.07, 0.27, 0.35, kp_c('iron'), mat=kp_metal(), rz=-8)
    box(-0.38, 0.05, 0.34, 0.38, 0.3, 0.4, wc, mat=wm, rx=-55, pivot=(0, 0.25, 0.34)) if False else box(-0.4, -0.7, 0.0, 0.4, -0.48, 0.34, wc, mat=wm, rz=-8, rx=0, ry=0)
    blob(0, 0, 0.3, 0.3, kp_c('coind'), mat=kp_goldmat(), rnd=rnd, sub=2, squash=0.35, jitter=0.1)
    for i in range(20): a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.3); kp_coin(math.cos(a) * d * 0.9, math.sin(a) * d * 0.6, 0.34 + rnd.uniform(0, 0.03), 0.055, rnd)
    for i in range(10): kp_coin(rnd.uniform(-0.6, 0.6), rnd.uniform(-0.7, 0.5), 0.0, 0.05, rnd)

def kp_shed_skin(seed):
    rnd = random.Random(seed); pts = []
    n = 16
    for i in range(n):
        t = i / (n - 1); x = -0.7 + t * 1.4; y = math.sin(t * 6.0) * 0.18; w = 0.12 * (1 - abs(t - 0.4) * 1.1) + 0.02; pts.append((x, y, w))
    L = [(x, y + w) for x, y, w in pts]; Rr = [(x, y - w) for x, y, w in reversed(pts)]
    hd_flat(L + Rr, 0.0, hexcol('#7d7a52'), mat=mat_color('kp_skin', rough=0.8), t=0.006)
    for x, y, w in pts[1::2]: hd_flat([(x - 0.02, y + w * 0.8), (x + 0.02, y + w * 0.8), (x + 0.02, y - w * 0.8), (x - 0.02, y - w * 0.8)], 0.006, hexcol('#5e5c3c'), mat=mat_color('kp_skin2', rough=0.8), t=0.004)

def kp_rubble(seed):
    rnd = random.Random(seed)
    for i in range(9):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.35); blob(math.cos(a) * d, math.sin(a) * d * 0.8, 0.06 + rnd.uniform(0, 0.08), rnd.uniform(0.07, 0.16), hexcol(rnd.choice(KPAL['stone']), 0.08, rnd), mat=kp_stone(), rnd=rnd, sub=1, squash=0.7, jitter=0.28)
    box(-0.3, -0.2, 0, 0.15, 0.1, 0.1, hexcol(KPAL['stone'][2]), mat=kp_stone(), rz=22, bevel=0.02)

def kp_cobweb_urns(seed): kp_urn(seed)

def kit_keep_v1():
    K = {}
    K['kp_mirror'] = (lambda: kp_mirror(401), 140, 190, 70, 150, 'prop')
    K['kp_masks'] = (lambda: kp_masks(402), 130, 180, 65, 140, 'prop')
    K['kp_curtain'] = (lambda: kp_curtain(403), 150, 200, 75, 150, 'prop')
    K['kp_banner'] = (lambda: kp_banner(404), 110, 200, 55, 150, 'prop')
    K['kp_candelabra'] = (lambda: kp_candelabra(405), 110, 150, 55, 110, 'prop')
    K['kp_throne'] = (lambda: kp_throne(406), 190, 230, 95, 170, 'prop')
    K['kp_lever_off'] = (lambda: kp_lever(407, False), 100, 120, 50, 85, 'prop')
    K['kp_lever_on'] = (lambda: kp_lever(407, True), 100, 120, 50, 85, 'prop')
    K['kp_statue'] = (lambda: kp_statue(408), 140, 200, 70, 150, 'prop')
    K['kp_armour'] = (lambda: kp_armour(409), 120, 190, 60, 150, 'prop')
    K['kp_banquet'] = (lambda: kp_banquet(410), 190, 150, 90, 100, 'prop')
    K['kp_bookcase'] = (lambda: kp_bookcase(411), 150, 190, 75, 150, 'prop')
    K['kp_shards'] = (lambda: kp_shards(412), 90, 60, 45, 34, 'wall')
    K['kp_pillar'] = (lambda: kp_column(413), 100, 190, 50, 150, 'prop')
    K['kp_pillar_broken'] = (lambda: kp_column(414, broken=True), 110, 130, 55, 95, 'prop')
    K['kp_rubble'] = (lambda: kp_rubble(415), 90, 60, 45, 38, 'prop')
    K['gm_hoard'] = (lambda: kp_hoard(421), 130, 110, 65, 74, 'prop')
    K['gm_hoard_small'] = (lambda: kp_hoard(422, r=0.38, h=0.34, gems=False), 90, 80, 45, 56, 'prop')
    K['gm_coins'] = (lambda: kp_coins(423), 100, 60, 50, 36, 'prop')
    K['gm_coinstacks'] = (lambda: kp_coinstacks(424), 100, 80, 50, 50, 'prop')
    K['gm_counting'] = (lambda: kp_counting(425), 180, 160, 90, 112, 'prop')
    K['gm_vaultdoor'] = (lambda: kp_vaultdoor(426), 170, 190, 85, 135, 'prop')
    K['gm_serpent_bones'] = (lambda: kp_serpent_bones(427), 170, 80, 85, 52, 'prop')
    K['gm_urn'] = (lambda: kp_urn(428), 100, 130, 50, 90, 'prop')
    K['gm_brazier'] = (lambda: kp_brazier(429), 100, 130, 50, 90, 'prop')
    K['gm_idol'] = (lambda: kp_idol(430), 150, 210, 75, 150, 'prop')
    K['gm_chest_broken'] = (lambda: kp_chest_broken(431), 130, 100, 65, 62, 'prop')
    K['gm_shed_skin'] = (lambda: kp_shed_skin(432), 110, 60, 55, 34, 'wall')
    K['gm_pillar'] = (lambda: kp_column(433, gilded=True), 100, 190, 50, 150, 'prop')
    return K

# ---------------------------------------------------------------- Crypt kit (crypt-v1): Sorrowstone, the tier-5 crypt city
# Grief rather than gore: sarcophagi with carved effigies (one opened), mourning shrines with candles (lit and spent), veiled weeping
# statues, a kneeling winged mourner, ossuary niches full of skulls, bone heaps and a skull pyramid, a bone arch, pale cracked columns,
# a cold-fire brazier, coffins, funeral urns, floor candles, carved floor slabs and the Weeping Throne. Helpers prefixed sr_, no Ludo, no masks.
SPAL = dict(stone=['#8a8c8e', '#7c7f83', '#95979a'], stoned='#55585d', stonel='#a9abad', marble='#c3c4c2', marbled='#9fa1a2', bone='#d6cdb2', boned='#ab9f84',
            wax='#e6dfca', waxd='#bfb59a', flame='#ffcf70', ghost='#8fe0ff', ghostd='#3aa0d0', iron='#2c2d32', ironl='#55575e', wood='#4a3a2c', woodd='#2f251c',
            cloth='#3c3a48', clothd='#2a2834', moss='#5a6448', gem='#5ab8e0')
def sr_stone(): return mat_color('sr_stone', rough=0.88, noise=0.5)
def sr_marble(): return mat_color('sr_marble', rough=0.6, noise=0.25)
def sr_bonem(): return mat_color('sr_bone', rough=0.72, noise=0.2)
def sr_waxm(): return mat_color('sr_wax', rough=0.65)
def sr_glow(): return mat_color('sr_glow', rough=0.5, emit=3.0)
def sr_ghost(): return mat_color('sr_ghost', rough=0.4, emit=4.0)
def sr_iron(): return mat_color('sr_iron', rough=0.5, noise=0.2)
def sr_wood(): return mat_color('sr_wood', rough=0.9, noise=0.35)
def sr_cloth(): return mat_color('sr_cloth', rough=0.95, noise=0.15)
def sr_c(k, j=0.0, rnd=None): return hexcol(SPAL[k] if isinstance(SPAL[k], str) else SPAL[k][0], j, rnd)
def sr_s(rnd, j=0.05): return hexcol(rnd.choice(SPAL['stone']), j, rnd)

def sr_skull(x, y, z, rnd, rz=0.0, s=1.0):
    c = hexcol(SPAL['bone'], 0.05, rnd); m = sr_bonem()
    blob(x, y, z + 0.08 * s, 0.085 * s, c, mat=m, rnd=rnd, sub=2, squash=0.95, jitter=0.04)
    a = math.radians(rz); fx, fy = math.cos(a), math.sin(a)
    blob(x + fx * 0.05 * s, y + fy * 0.05 * s, z + 0.035 * s, 0.055 * s, c, mat=m, rnd=rnd, sub=1, squash=0.7, jitter=0.05)
    for k in (-1, 1): blob(x + fx * 0.075 * s - fy * k * 0.03 * s, y + fy * 0.075 * s + fx * k * 0.03 * s, z + 0.085 * s, 0.022 * s, hexcol('#1a1716'), mat=mat_color(rough=1), rnd=rnd, sub=1, jitter=0)

def sr_bone(p0, p1, rnd, r=0.02):
    c = hexcol(SPAL['bone'], 0.06, rnd); m = sr_bonem(); hd_cone(p0, p1, r, r * 0.85, c, mat=m, seg=6)
    for p in (p0, p1): blob(p[0], p[1], p[2], r * 1.7, c, mat=m, rnd=rnd, sub=1, jitter=0.15)

def sr_candle(x, y, z, h, rnd, lit=True, r=0.03):
    cyl(x, y, z, z + h, r, hexcol(SPAL['wax'], 0.05, rnd), mat=sr_waxm(), seg=7)
    blob(x, y, z + 0.01, r * 1.6, hexcol(SPAL['waxd'], 0.04, rnd), mat=sr_waxm(), rnd=rnd, sub=1, squash=0.35, jitter=0.3)
    if lit: blob(x, y, z + h + 0.045, r * 0.95, hexcol(SPAL['flame']), mat=sr_glow(), rnd=rnd, sub=1, squash=1.8, jitter=0.0)
    else: cyl(x, y, z + h, z + h + 0.025, 0.004, hexcol('#1a1a1a'), seg=4)

def sr_effigy(z, rnd, L=1.5):
    """a recumbent figure carved on a lid along x: robed body, folded hands, a head on a cushion"""
    m = sr_marble(); c = sr_c('marble', 0.03, rnd); h = L / 2
    box(-h + 0.12, -0.24, z, -h + 0.34, 0.24, z + 0.06, sr_c('marbled'), mat=m, bevel=0.02)                      # cushion
    blob(-h + 0.26, 0, z + 0.14, 0.1, c, mat=m, rnd=rnd, sub=2, squash=0.9, jitter=0.02)                          # head
    hd_hull([(-h + 0.36, -0.2, z), (h - 0.12, -0.13, z), (-h + 0.36, 0.2, z), (h - 0.12, 0.13, z),
             (-h + 0.4, -0.16, z + 0.16), (h - 0.2, -0.08, z + 0.08), (-h + 0.4, 0.16, z + 0.16), (h - 0.2, 0.08, z + 0.08)], c, mat=m)   # robe
    blob(-0.05, 0, z + 0.18, 0.06, c, mat=m, rnd=rnd, sub=1, squash=0.8, jitter=0.03)                             # folded hands
    for s in (-1, 1): blob(h - 0.12, s * 0.07, z + 0.05, 0.05, c, mat=m, rnd=rnd, sub=1, squash=0.8, jitter=0.03)  # feet

def sr_sarcophagus(seed, opened=False):
    rnd = random.Random(seed); sm = sr_stone(); L, Wd = 1.9, 0.8
    box(-L / 2 - 0.08, -Wd / 2 - 0.08, 0, L / 2 + 0.08, Wd / 2 + 0.08, 0.12, sr_c('stoned'), mat=sm, bevel=0.02)
    box(-L / 2, -Wd / 2, 0.12, L / 2, Wd / 2, 0.72, sr_s(rnd), mat=sm, bevel=0.02)
    for i in range(4):   # carved panels on the long (+y) side and the end (+x)
        x = -L / 2 + 0.2 + i * 0.42; box(x, Wd / 2 - 0.01, 0.24, x + 0.32, Wd / 2 + 0.012, 0.6, sr_c('stoned'), mat=sm)
        if i % 2 == 0: sr_skull(x + 0.16, Wd / 2 + 0.02, 0.34, rnd, rz=90, s=0.8)
    box(L / 2 - 0.01, -0.25, 0.24, L / 2 + 0.012, 0.25, 0.6, sr_c('stoned'), mat=sm)
    if not opened:
        box(-L / 2 - 0.05, -Wd / 2 - 0.05, 0.72, L / 2 + 0.05, Wd / 2 + 0.05, 0.84, sr_c('stonel', 0.03, rnd), mat=sm, bevel=0.025)
        sr_effigy(0.84, rnd, L)
    else:
        box(-L / 2 + 0.06, -Wd / 2 + 0.06, 0.66, L / 2 - 0.06, Wd / 2 - 0.06, 0.72, hexcol('#141316'), mat=mat_color(rough=1))       # the dark inside
        for i in range(3): sr_bone((-0.5 + i * 0.3, -0.1, 0.73), (-0.3 + i * 0.3, 0.1, 0.73), rnd, r=0.018)
        sr_skull(-0.65, 0.0, 0.7, rnd, rz=40)
        box(-L / 2 - 0.05, -Wd / 2 - 0.05, 0.0, L / 2 + 0.05, Wd / 2 + 0.05, 0.12, sr_c('stonel', 0.03, rnd), mat=sm, bevel=0.025, rz=14, rx=-24, pivot=(0, Wd / 2 + 0.45, 0.06))   # the lid, pushed off
        for i in range(5): blob(rnd.uniform(-0.8, 0.8), rnd.uniform(0.5, 0.8), 0.03, rnd.uniform(0.04, 0.08), sr_s(rnd), mat=sm, rnd=rnd, sub=1, squash=0.6, jitter=0.3)

def sr_shrine(seed, lit=True):
    """a mourning shrine: a stone altar under a carved stele, tiers of candles; lit, or burnt down and cold"""
    rnd = random.Random(seed); sm = sr_stone()
    box(-0.6, -0.36, 0, 0.6, 0.36, 0.14, sr_c('stoned'), mat=sm, bevel=0.02); box(-0.5, -0.28, 0.14, 0.5, 0.28, 0.78, sr_s(rnd), mat=sm, bevel=0.02)
    box(-0.56, -0.33, 0.78, 0.56, 0.33, 0.86, sr_c('stonel'), mat=sm, bevel=0.02)
    box(-0.4, -0.3, 0.86, 0.4, -0.12, 1.75, sr_s(rnd), mat=sm, bevel=0.02)                                         # the stele at the back
    hd_hull([(-0.44, -0.32, 1.75), (0.44, -0.32, 1.75), (-0.44, -0.1, 1.75), (0.44, -0.1, 1.75), (0, -0.32, 2.0), (0, -0.1, 2.0)], sr_c('stonel'), mat=sm)
    box(-0.26, -0.115, 1.0, 0.26, -0.105, 1.55, sr_c('stoned'), mat=sm)                                            # the carved plaque
    blob(0, -0.1, 1.3, 0.12, sr_c('marble'), mat=sr_marble(), rnd=rnd, sub=2, squash=1.2, jitter=0.03).scale.y = 0.35   # a veiled face in relief
    for k in (-1, 1): box(k * 0.12 - 0.012, -0.1, 1.06, k * 0.12 + 0.012, -0.09, 1.22, sr_c('stoned'), mat=sm)
    pts = [(-0.4, 0.2), (-0.25, 0.05), (-0.1, 0.22), (0.05, 0.02), (0.2, 0.18), (0.36, 0.06), (-0.33, -0.02), (0.3, 0.24), (0.0, 0.14), (0.42, 0.22)]
    for i, (x, y) in enumerate(pts): sr_candle(x, y, 0.86, rnd.uniform(0.08, 0.26) if lit else rnd.uniform(0.03, 0.08), rnd, lit)
    for i in range(6): blob(rnd.uniform(-0.5, 0.5), rnd.choice((0.3, -0.05)), rnd.uniform(0.5, 0.82), 0.03, hexcol(SPAL['wax'], 0.05, rnd), mat=sr_waxm(), rnd=rnd, sub=1, squash=1.8, jitter=0.2)   # wax runs
    for x, y in ((-0.5, 0.5), (0.45, 0.55), (0.62, 0.3)): sr_candle(x, y, 0.0, rnd.uniform(0.1, 0.22) if lit else 0.04, rnd, lit, r=0.035)
    if not lit:
        for i in range(4): blob(rnd.uniform(-0.6, 0.6), rnd.uniform(0.4, 0.7), 0.01, rnd.uniform(0.03, 0.06), hexcol(SPAL['waxd'], 0.05, rnd), mat=sr_waxm(), rnd=rnd, sub=1, squash=0.3, jitter=0.3)

def sr_mourner(seed):
    """a weeping statue: a veiled woman on a plinth, head bowed into her hands"""
    rnd = random.Random(seed); m = sr_marble(); c = sr_c('marble', 0.03, rnd)
    box(-0.4, -0.4, 0, 0.4, 0.4, 0.36, sr_s(rnd), mat=sr_stone(), bevel=0.02); box(-0.34, -0.34, 0.36, 0.34, 0.34, 0.46, sr_c('stonel'), mat=sr_stone(), bevel=0.02)
    hd_hull([(-0.28, -0.24, 0.46), (0.28, -0.24, 0.46), (-0.28, 0.24, 0.46), (0.28, 0.24, 0.46), (-0.16, -0.12, 1.5), (0.16, -0.12, 1.5), (-0.14, 0.1, 1.45), (0.14, 0.1, 1.45)], c, mat=m, smooth=True)   # robe
    for i in range(5): x = -0.2 + i * 0.1; hd_beam((x, 0.24, 0.47), (x * 0.6, 0.12, 1.3), 0.035, 0.035, sr_c('marbled'), m)   # folds
    blob(0.0, 0.08, 1.58, 0.13, c, mat=m, rnd=rnd, sub=2, squash=1.05, jitter=0.02)                                  # bowed, veiled head
    hd_hull([(-0.16, -0.1, 1.72), (0.16, -0.1, 1.72), (-0.2, -0.16, 1.3), (0.2, -0.16, 1.3), (-0.17, 0.16, 1.4), (0.17, 0.16, 1.4), (0, 0.0, 1.78)], sr_c('marbled', 0.02, rnd), mat=m, smooth=True)   # the veil
    for s in (-1, 1):
        hd_beam((s * 0.2, 0.0, 1.42), (s * 0.13, 0.2, 1.22), 0.08, 0.08, c, m); hd_beam((s * 0.13, 0.2, 1.22), (s * 0.05, 0.2, 1.52), 0.07, 0.07, c, m)   # arms up to the face
        blob(s * 0.05, 0.19, 1.55, 0.055, c, mat=m, rnd=rnd, sub=1, squash=1.1, jitter=0.03)
    for i in range(3): blob(rnd.uniform(-0.3, 0.3), 0.36, 0.38, 0.03, sr_c('moss'), rnd=rnd, sub=1, squash=0.6, jitter=0.3)

def sr_angel(seed):
    """a kneeling winged mourner, wings folded, head bowed"""
    rnd = random.Random(seed); m = sr_marble(); c = sr_c('marble', 0.03, rnd); dk = sr_c('marbled', 0.02, rnd)
    box(-0.5, -0.4, 0, 0.5, 0.4, 0.3, sr_s(rnd), mat=sr_stone(), bevel=0.02)
    hd_hull([(-0.25, -0.2, 0.3), (0.25, -0.2, 0.3), (-0.3, 0.32, 0.3), (0.3, 0.32, 0.3), (-0.2, -0.12, 0.62), (0.2, -0.12, 0.62), (-0.24, 0.3, 0.42), (0.24, 0.3, 0.42)], c, mat=m, smooth=True)   # kneeling legs
    hd_hull([(-0.2, -0.15, 0.55), (0.2, -0.15, 0.55), (-0.2, 0.08, 0.55), (0.2, 0.08, 0.55), (-0.16, -0.08, 1.22), (0.16, -0.08, 1.22), (-0.15, 0.08, 1.2), (0.15, 0.08, 1.2)], c, mat=m, smooth=True)   # body
    blob(0, 0.08, 1.3, 0.11, c, mat=m, rnd=rnd, sub=2, squash=1.05, jitter=0.02)
    for s in (-1, 1):
        hd_hull([(s * 0.12, -0.12, 1.2), (s * 0.18, -0.16, 1.15), (s * 0.5, -0.3, 1.5), (s * 0.55, -0.28, 1.25), (s * 0.4, -0.25, 0.55), (s * 0.3, -0.2, 0.32), (s * 0.15, -0.2, 0.5)], dk, mat=m)   # wings
        for k in range(4): hd_beam((s * (0.2 + k * 0.08), -0.24, 1.2 - k * 0.05), (s * (0.28 + k * 0.05), -0.27, 0.45 + k * 0.1), 0.025, 0.025, c, m)
        hd_beam((s * 0.17, 0.0, 1.12), (s * 0.06, 0.14, 0.95), 0.07, 0.07, c, m)
    blob(0, 0.16, 0.95, 0.06, c, mat=m, rnd=rnd, sub=1, jitter=0.03)                                                 # clasped hands

def sr_ossuary(seed):
    """an ossuary wall: a stone frame of niches stacked with skulls and long bones, facing +y"""
    rnd = random.Random(seed); sm = sr_stone(); W, H, D = 0.95, 2.0, 0.34
    box(-W, -D, 0, W, 0.0, H, sr_s(rnd), mat=sm, bevel=0.02); box(-W - 0.06, -D - 0.02, H, W + 0.06, 0.06, H + 0.12, sr_c('stonel'), mat=sm, bevel=0.02)
    for row in range(4):
        z0 = 0.18 + row * 0.44
        for col in range(3):
            x0 = -W + 0.12 + col * 0.6; box(x0, -0.2, z0, x0 + 0.5, 0.005, z0 + 0.34, hexcol('#1a181a'), mat=mat_color(rough=1))   # the niche
            if row % 2 == 0:
                for k in range(3): sr_skull(x0 + 0.1 + k * 0.15, -0.05, z0, rnd, rz=90 + rnd.uniform(-20, 20), s=0.95)
            else:
                for k in range(4): sr_bone((x0 + 0.04, -0.1 + k * 0.01, z0 + 0.04 + k * 0.06), (x0 + 0.46, -0.1 + k * 0.01, z0 + 0.04 + k * 0.06), rnd, r=0.022)
                sr_skull(x0 + 0.25, -0.02, z0 + 0.22, rnd, rz=90, s=0.7) if col == 1 else None
    for i in range(4): sr_bone((rnd.uniform(-0.8, 0.8), 0.2, 0.02), (rnd.uniform(-0.8, 0.8), 0.4, 0.02), rnd)
    sr_skull(0.4, 0.3, 0.0, rnd, rz=70)

def sr_bonepile(seed):
    rnd = random.Random(seed); m = sr_bonem()
    blob(0, 0, 0.0, 0.42, sr_c('boned'), mat=m, rnd=rnd, sub=2, squash=0.45, jitter=0.15)
    for i in range(16):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.4); z = 0.04 + (0.42 - d) * 0.35; L = rnd.uniform(0.2, 0.36); b = rnd.uniform(0, math.tau)
        sr_bone((math.cos(a) * d, math.sin(a) * d, z), (math.cos(a) * d + math.cos(b) * L, math.sin(a) * d + math.sin(b) * L, z + rnd.uniform(-0.05, 0.05)), rnd, r=rnd.uniform(0.016, 0.024))
    for (x, y, z) in ((0.05, 0.05, 0.16), (0.25, 0.1, 0.05), (-0.2, 0.22, 0.04), (-0.12, -0.15, 0.1)): sr_skull(x, y, z, rnd, rz=rnd.uniform(30, 150))

def sr_skull_pyramid(seed):
    rnd = random.Random(seed)
    box(-0.42, -0.42, 0, 0.42, 0.42, 0.08, sr_c('stoned'), mat=sr_stone(), bevel=0.02)
    for lvl, n in enumerate((4, 3, 2, 1)):
        for i in range(n):
            for j in range(n):
                if 0 < i < n - 1 and 0 < j < n - 1: continue
                x = (i - (n - 1) / 2) * 0.18; y = (j - (n - 1) / 2) * 0.18; sr_skull(x, y, 0.08 + lvl * 0.15, rnd, rz=45 + rnd.uniform(-25, 25), s=1.0)
    sr_candle(0.0, 0.0, 0.08 + 4 * 0.15 + 0.02, 0.12, rnd, True)

def sr_column(seed, broken=False):
    rnd = random.Random(seed); sm = sr_stone(); c = sr_c('stonel', 0.04, rnd); h = 2.15
    box(-0.32, -0.32, 0, 0.32, 0.32, 0.16, sr_c('stoned'), mat=sm, bevel=0.02)
    for i in range(6):
        a = i / 6 * math.tau + 0.3; sr_skull(math.cos(a) * 0.27, math.sin(a) * 0.27, 0.12, rnd, rz=math.degrees(a), s=0.8)
    top = h * (0.5 if broken else 1.0)
    cyl(0, 0, 0.16, top, 0.2, c, mat=sm, seg=12, r1=0.18)
    for i in range(8): a = i / 8 * math.tau; cyl(math.cos(a) * 0.19, math.sin(a) * 0.19, 0.3, top - 0.05, 0.018, sr_c('stoned'), mat=sm, seg=5)
    if not broken:
        box(-0.3, -0.3, h, 0.3, 0.3, h + 0.13, c, mat=sm, bevel=0.02); box(-0.24, -0.24, h - 0.1, 0.24, 0.24, h, c, mat=sm, bevel=0.02)
        hd_cone((0.05, 0.19, 1.6), (-0.03, 0.2, 0.8), 0.012, 0.004, hexcol('#2a2a2c'), seg=4)      # a crack
    else:
        for i in range(6): a = rnd.uniform(0, math.tau); d = rnd.uniform(0.3, 0.55); blob(math.cos(a) * d, math.sin(a) * d, 0.07, rnd.uniform(0.06, 0.12), sr_s(rnd), mat=sm, rnd=rnd, sub=1, squash=0.6, jitter=0.25)
        cyl(0.55, 0.25, 0.0, 0.36, 0.19, c, mat=sm, seg=12, axis='x', rz=30)

def sr_bone_arch(seed):
    """an arch of stacked bones and skulls over a passage along x, two piers and a lintel"""
    rnd = random.Random(seed); sm = sr_stone()
    for s in (-1, 1):
        x = s * 0.9; box(x - 0.2, -0.2, 0, x + 0.2, 0.2, 0.2, sr_c('stoned'), mat=sm, bevel=0.02)
        for k in range(9):
            z = 0.2 + k * 0.22
            if k % 2 == 0:
                for d in (-0.08, 0.08): sr_skull(x + d, 0.1, z, rnd, rz=90, s=0.85)
                for d in (-0.08, 0.08): sr_skull(x + d, -0.08, z, rnd, rz=270, s=0.85)
            else:
                for d in (-0.1, 0.0, 0.1): sr_bone((x - 0.16, d, z + 0.05), (x + 0.16, d, z + 0.05), rnd, r=0.022)
    pts = [(math.cos(t) * 0.9, 2.2 + math.sin(t) * 0.45) for t in [i / 10 * math.pi for i in range(11)]]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        for d in (-0.1, 0.0, 0.1): sr_bone((x0, d, z0), (x1, d, z1), rnd, r=0.03)
    sr_skull(0, 0.12, 2.56, rnd, rz=90, s=1.5)
    for s in (-1, 1): sr_candle(s * 0.9, 0.0, 2.2, 0.12, rnd, True)

def sr_throne(seed):
    """the Weeping Throne: a high seat of dark stone and bone, crowned with skulls, cold gems in the arms"""
    rnd = random.Random(seed); sm = sr_stone(); dk = sr_c('stoned')
    box(-0.9, -0.75, 0, 0.9, 0.75, 0.2, sr_c('stone'), mat=sm, bevel=0.03); box(-0.75, -0.6, 0.2, 0.75, 0.6, 0.38, sr_c('stonel'), mat=sm, bevel=0.03)
    box(-0.5, -0.4, 0.38, 0.5, 0.42, 0.68, dk, mat=sm, bevel=0.03); box(-0.44, -0.34, 0.68, 0.44, 0.38, 0.75, sr_c('cloth'), mat=sr_cloth(), bevel=0.03)
    box(-0.55, -0.48, 0.68, 0.55, -0.25, 2.4, dk, mat=sm, bevel=0.03)
    for k in range(5):   # bones laid up the back
        x = -0.36 + k * 0.18; sr_bone((x, -0.24, 0.8), (x, -0.24, 2.2), rnd, r=0.03)
    for k, (x, z) in enumerate(((-0.42, 2.45), (-0.2, 2.62), (0.0, 2.7), (0.2, 2.62), (0.42, 2.45))): sr_skull(x, -0.36, z, rnd, rz=90, s=1.15)
    for s in (-1, 1):
        box(s * 0.58 - 0.1, -0.45, 0.38, s * 0.58 + 0.1, 0.4, 1.02, dk, mat=sm, bevel=0.03)
        sr_skull(s * 0.58, 0.36, 1.0, rnd, rz=90, s=1.0)
        blob(s * 0.58, 0.2, 1.08, 0.06, sr_c('gem'), mat=mat_color('sr_gem', rough=0.1, emit=1.6), rnd=rnd, sub=1, jitter=0.02)
    for x, y in ((-0.8, 0.6), (0.8, 0.62), (-0.6, 0.72)): sr_candle(x, y, 0.2, rnd.uniform(0.12, 0.24), rnd, True)

def sr_brazier(seed):
    """an iron brazier burning with cold, pale-blue grave fire"""
    rnd = random.Random(seed); im = sr_iron(); ic = sr_c('iron')
    for i in range(3):
        a = math.radians(i * 120 + 30); hd_beam((math.cos(a) * 0.3, math.sin(a) * 0.3, 0.0), (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.8), 0.05, 0.05, ic, im)
        sr_skull(math.cos(a) * 0.24, math.sin(a) * 0.24, 0.42, rnd, rz=math.degrees(a), s=0.6)
    cyl(0, 0, 0.8, 0.92, 0.32, ic, mat=im, seg=12, r1=0.2); cyl(0, 0, 0.92, 0.95, 0.32, sr_c('ironl'), mat=im, seg=12)
    cyl(0, 0, 0.92, 0.94, 0.28, hexcol('#16181c'), mat=mat_color('sr_ash', rough=1), seg=12)
    for i in range(6): hd_cone((rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), 0.92), (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 1.2 + rnd.uniform(0, 0.22)), 0.1 - i * 0.01, 0.0, hexcol(SPAL['ghost'] if i % 2 else SPAL['ghostd']), mat=sr_ghost(), seg=6)
    for i in range(3): sr_bone((rnd.uniform(-0.5, 0.5), rnd.uniform(0.3, 0.5), 0.02), (rnd.uniform(-0.5, 0.5), rnd.uniform(0.3, 0.6), 0.02), rnd)

def sr_coffin(seed):
    """a plain wooden coffin on the floor, lid ajar"""
    rnd = random.Random(seed); wm = sr_wood(); wc = sr_c('wood', 0.05, rnd)
    sh = [(-0.85, -0.18), (-0.45, -0.3), (0.85, -0.22), (0.85, 0.22), (-0.45, 0.3), (-0.85, 0.18)]
    hd_hull([(x, y, 0) for x, y in sh] + [(x, y, 0.36) for x, y in sh], wc, mat=wm)
    hd_flat([(x * 0.94, y * 0.9) for x, y in sh], 0.361, hexcol('#151313'), mat=mat_color(rough=1))
    lid = [(x, y, 0.36) for x, y in sh] + [(x, y, 0.42) for x, y in sh]; o = hd_hull(lid, sr_c('woodd', 0.05, rnd), mat=wm)
    o.rotation_euler = (math.radians(-6), 0, math.radians(-14)); o.location = (0.05, -0.12, 0.03)

def sr_urn(seed):
    rnd = random.Random(seed); sm = sr_marble(); c = sr_c('marbled', 0.04, rnd)
    box(-0.2, -0.2, 0, 0.2, 0.2, 0.12, sr_c('stoned'), mat=sr_stone(), bevel=0.01)
    prof = [(0.12, 0.1), (0.2, 0.2), (0.4, 0.25), (0.6, 0.22), (0.72, 0.12), (0.8, 0.1), (0.84, 0.15)]
    for (z0, r0), (z1, r1) in zip(prof, prof[1:]): cyl(0, 0, z0, z1, r0, c, mat=sm, seg=14, r1=r1)
    cyl(0, 0, 0.84, 0.9, 0.16, sr_c('marble'), mat=sm, seg=14, r1=0.08); blob(0, 0, 0.93, 0.04, sr_c('marble'), mat=sm, rnd=rnd, sub=1, jitter=0.02)
    for s in (-1, 1): hd_beam((s * 0.22, 0, 0.64), (s * 0.3, 0, 0.5), 0.03, 0.03, c, sm)
    hd_cone((0.1, 0.24, 0.6), (0.06, 0.25, 0.3), 0.01, 0.004, hexcol('#3a3a3c'), seg=4)

def sr_candles(seed):
    rnd = random.Random(seed)
    for i in range(9): a = rnd.uniform(0, math.tau); d = rnd.uniform(0.05, 0.35); sr_candle(math.cos(a) * d, math.sin(a) * d, 0.0, rnd.uniform(0.06, 0.3), rnd, True, r=rnd.uniform(0.022, 0.04))
    blob(0, 0, 0.0, 0.32, hexcol(SPAL['waxd']), mat=sr_waxm(), rnd=rnd, sub=2, squash=0.06, jitter=0.25)

def sr_slab(seed):
    """a carved tomb slab set in the floor (flat)"""
    rnd = random.Random(seed); sm = sr_stone()
    box(-0.9, -0.45, 0, 0.9, 0.45, 0.03, sr_c('stonel', 0.04, rnd), mat=sm, bevel=0.01)
    box(-0.78, -0.34, 0.03, 0.78, 0.34, 0.036, sr_c('stoned'), mat=sm)
    box(-0.72, -0.28, 0.036, 0.72, 0.28, 0.04, sr_c('stone'), mat=sm)
    box(-0.04, -0.2, 0.04, 0.04, 0.2, 0.046, sr_c('stoned'), mat=sm); box(-0.4, -0.04, 0.04, 0.2, 0.04, 0.046, sr_c('stoned'), mat=sm)   # a cross
    for k in range(5): box(0.35, -0.22 + k * 0.1, 0.04, 0.62, -0.2 + k * 0.1, 0.044, sr_c('stoned'), mat=sm)                            # lines of an epitaph
    hd_cone((-0.6, -0.3, 0.045), (0.2, 0.32, 0.045), 0.01, 0.004, hexcol('#2c2c2e'), seg=4)

def kit_crypt_v1():
    K = {}
    K['sr_sarcophagus'] = (lambda: sr_sarcophagus(501), 180, 140, 90, 90, 'prop')
    K['sr_sarcophagus_open'] = (lambda: sr_sarcophagus(502, opened=True), 190, 140, 95, 90, 'prop')
    K['sr_shrine_lit'] = (lambda: sr_shrine(503, True), 140, 170, 70, 115, 'prop')
    K['sr_shrine_out'] = (lambda: sr_shrine(503, False), 140, 170, 70, 115, 'prop')
    K['sr_mourner'] = (lambda: sr_mourner(504), 120, 190, 60, 140, 'prop')
    K['sr_angel'] = (lambda: sr_angel(505), 140, 170, 70, 115, 'prop')
    K['sr_ossuary'] = (lambda: sr_ossuary(506), 150, 190, 75, 130, 'prop')
    K['sr_bonepile'] = (lambda: sr_bonepile(507), 100, 70, 50, 42, 'prop')
    K['sr_skull_pyramid'] = (lambda: sr_skull_pyramid(508), 100, 110, 50, 75, 'prop')
    K['sr_pillar'] = (lambda: sr_column(509), 100, 190, 50, 150, 'prop')
    K['sr_pillar_broken'] = (lambda: sr_column(510, broken=True), 120, 130, 55, 95, 'prop')
    K['sr_bone_arch'] = (lambda: sr_bone_arch(511), 180, 220, 90, 155, 'prop')
    K['sr_throne'] = (lambda: sr_throne(512), 190, 240, 95, 175, 'prop')
    K['sr_brazier'] = (lambda: sr_brazier(513), 100, 130, 50, 90, 'prop')
    K['sr_coffin'] = (lambda: sr_coffin(514), 130, 80, 65, 48, 'prop')
    K['sr_urn'] = (lambda: sr_urn(515), 80, 100, 40, 72, 'prop')
    K['sr_candles'] = (lambda: sr_candles(516), 80, 60, 40, 36, 'prop')
    K['sr_slab'] = (lambda: sr_slab(517), 130, 70, 65, 36, 'wall')
    return K

# ---------------------------------------------------------------- Tithe kit (tithe-v1): Wyrmhold, the tier-6 dungeon of the Crimson Tithe
# The one brutal dungeon: severed heads on chains and spikes, blood channels and pools, butcher tables, meat hooks, gibbets, cages for the
# cult's captives, red-candle altars, bone chandeliers, an inverted bell, red braziers and the Tithe's banners. Every gory piece has a
# "reduced gore" twin built from the same frame (heads become carved wooden effigies, blood becomes dark water, carcasses become sacks):
# the game swaps one for the other (WH_GORE in src/wyrmhold.js). Helpers prefixed wh_, no Ludo, no masks.
WPAL = dict(stone=['#5e5654', '#55504e', '#696160'], stoned='#3a3434', stonel='#7a706c', iron='#2a2a2e', ironl='#4f5056', rust='#6e3a24',
            wood='#4a3424', woodd='#2e2018', woodl='#6a4a30', blood='#7a0e10', bloodd='#4a0608', bloodl='#a01818', water='#1e2a30', waterl='#2e3e46',
            skin=['#b89a86', '#a68a74', '#c4a690', '#8e7464'], skind='#6e5848', hair=['#2a201a', '#4a3424', '#6e5a3a', '#1a1614', '#8a7a6a'],
            effigy='#9a7a4e', effigyd='#6e5434', twine='#c8b078', straw='#c9a95a', cloth='#6a1418', clothd='#3e0a0e', gold='#b08a3a',
            wax='#9a1a1a', waxd='#6a1010', flame='#ffb060', fire='#ff4a20', bone='#d6cdb2', boned='#ab9f84', meat='#8a2a2a', meatl='#b05a4e',
            sack='#a08a62', sackd='#7a6646', captive='#8a7a62')
def wh_stone(): return mat_color('wh_stone', rough=0.9, noise=0.55)
def wh_iron(): return mat_color('wh_iron', rough=0.5, noise=0.25)
def wh_wood(): return mat_color('wh_wood', rough=0.9, noise=0.35)
def wh_skinm(): return mat_color('wh_skin', rough=0.7, noise=0.15)
def wh_hairm(): return mat_color('wh_hair', rough=0.95, noise=0.3)
def wh_wet(): return mat_color('wh_wet', rough=0.12, noise=0.1)
def wh_cloth(): return mat_color('wh_cloth', rough=0.95, noise=0.2)
def wh_glow(): return mat_color('wh_glow', rough=0.5, emit=3.5)
def wh_bonem(): return mat_color('wh_bone', rough=0.72, noise=0.2)
def wh_c(k, j=0.0, rnd=None): return hexcol(WPAL[k] if isinstance(WPAL[k], str) else WPAL[k][0], j, rnd)
def wh_s(rnd, j=0.05): return hexcol(rnd.choice(WPAL['stone']), j, rnd)

def wh_chain(p0, p1, rnd, links=None):
    """an iron chain between two game points: alternating small links"""
    a, b = Vector(p0), Vector(p1); n = links or max(3, int((b - a).length / 0.07)); im = wh_iron()
    for i in range(n):
        t0, t1 = i / n, (i + 0.85) / n; q0 = a.lerp(b, t0); q1 = a.lerp(b, t1)
        hd_beam(tuple(q0), tuple(q1), 0.022, 0.012, wh_c('iron', 0.08, rnd), im, twist=(math.pi / 2 if i % 2 else 0.0))

def wh_head(x, y, z, rnd, rz=0.0, s=1.0, gore=True, helm=False):
    """a severed head hanging or set on a point (z = the neck): skin, hair or a helmet, shut eyes, a dark wound and drips of blood;
    gore=False makes it a carved wooden effigy (the same size and place) bound with twine"""
    a = math.radians(rz); fx, fy = math.cos(a), math.sin(a)
    if not gore:
        c = wh_c('effigy', 0.06, rnd); m = wh_wood()
        blob(x, y, z + 0.13 * s, 0.11 * s, c, mat=m, rnd=rnd, sub=2, squash=1.15, jitter=0.03)
        cyl(x, y, z + 0.13 * s - 0.012, z + 0.13 * s + 0.012, 0.113 * s, wh_c('twine'), mat=wh_cloth(), seg=12)     # twine band
        for k in (-1, 1): box(x + fx * 0.1 * s - fy * k * 0.04 * s - 0.01, y + fy * 0.1 * s + fx * k * 0.04 * s - 0.01, z + 0.16 * s, x + fx * 0.1 * s - fy * k * 0.04 * s + 0.01, y + fy * 0.1 * s + fx * k * 0.04 * s + 0.01, z + 0.18 * s, wh_c('effigyd'), mat=m)   # carved eyes
        for i in range(5): hd_cone((x, y, z + 0.22 * s), (x + rnd.uniform(-0.1, 0.1) * s, y + rnd.uniform(-0.1, 0.1) * s, z + 0.32 * s), 0.012 * s, 0.002, wh_c('straw', 0.08, rnd), mat=wh_cloth(), seg=4)   # straw tuft
        return
    sk = hexcol(rnd.choice(WPAL['skin']), 0.05, rnd); m = wh_skinm()
    blob(x, y, z + 0.13 * s, 0.105 * s, sk, mat=m, rnd=rnd, sub=2, squash=1.18, jitter=0.03)                           # skull and face
    blob(x + fx * 0.07 * s, y + fy * 0.07 * s, z + 0.08 * s, 0.05 * s, sk, mat=m, rnd=rnd, sub=1, squash=0.9, jitter=0.04)   # jaw
    blob(x + fx * 0.1 * s, y + fy * 0.1 * s, z + 0.14 * s, 0.022 * s, wh_c('skind'), mat=m, rnd=rnd, sub=1, jitter=0.05)  # nose
    for k in (-1, 1): box(x + fx * 0.095 * s - fy * k * 0.04 * s - 0.012, y + fy * 0.095 * s + fx * k * 0.04 * s - 0.012, z + 0.175 * s, x + fx * 0.095 * s - fy * k * 0.04 * s + 0.012, y + fy * 0.095 * s + fx * k * 0.04 * s + 0.012, z + 0.185 * s, hexcol('#2a1a18'), mat=mat_color(rough=1))   # shut eyes
    if helm: cyl(x, y, z + 0.17 * s, z + 0.28 * s, 0.118 * s, wh_c('ironl', 0.06, rnd), mat=wh_iron(), seg=12, r1=0.07 * s)
    else:
        hc = hexcol(rnd.choice(WPAL['hair']), 0.06, rnd); hm = wh_hairm()
        blob(x - fx * 0.02 * s, y - fy * 0.02 * s, z + 0.19 * s, 0.1 * s, hc, mat=hm, rnd=rnd, sub=2, squash=0.8, jitter=0.12)
        if rnd.random() < 0.5:
            for i in range(4): hd_cone((x - fx * 0.06 * s, y - fy * 0.06 * s, z + 0.17 * s), (x - fx * 0.09 * s + rnd.uniform(-0.04, 0.04), y - fy * 0.09 * s + rnd.uniform(-0.04, 0.04), z + rnd.uniform(-0.02, 0.06) * s), 0.03 * s, 0.006, hc, mat=hm, seg=5)   # long hair hanging
    blob(x, y, z + 0.03 * s, 0.07 * s, wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=1, squash=0.45, jitter=0.15)          # the wound
    for i in range(rnd.randint(1, 3)): hd_cone((x + rnd.uniform(-0.04, 0.04) * s, y + rnd.uniform(-0.04, 0.04) * s, z + 0.02 * s), (x, y, z - rnd.uniform(0.05, 0.16) * s), 0.014 * s, 0.002, wh_c('blood'), mat=wh_wet(), seg=5)   # drips

def wh_pool(seed, gore=True, big=False):
    """a flat pool on the floor: blood (dark red, wet, a few splashes) or, reduced, dark still water"""
    rnd = random.Random(seed); R = 0.95 if big else 0.55
    col = wh_c('blood') if gore else wh_c('water'); edge = wh_c('bloodd') if gore else wh_c('waterl')
    pts = [(math.cos(t) * R * rnd.uniform(0.75, 1.05), math.sin(t) * R * 0.85 * rnd.uniform(0.75, 1.05)) for t in [i / 14 * math.tau for i in range(14)]]
    hd_flat([(x * 1.06, y * 1.06) for x, y in pts], 0.0, edge, mat=wh_wet(), t=0.006)
    hd_flat(pts, 0.006, col, mat=wh_wet(), t=0.006)
    for i in range(6 if big else 4):
        a = rnd.uniform(0, math.tau); d = R * rnd.uniform(1.1, 1.5); r = rnd.uniform(0.05, 0.12)
        hd_flat([(math.cos(a) * d + math.cos(t) * r, math.sin(a) * d * 0.85 + math.sin(t) * r) for t in [k / 7 * math.tau for k in range(7)]], 0.0, edge, mat=wh_wet(), t=0.005)

def wh_channel(seed, gore=True):
    """a stone gutter cut into the floor along x, running with blood (or dark water)"""
    rnd = random.Random(seed); sm = wh_stone(); L = 1.0
    for s in (-1, 1): box(-L, s * 0.16 - 0.05, 0, L, s * 0.16 + 0.05, 0.05, wh_s(rnd), mat=sm, bevel=0.01)
    box(-L, -0.11, 0, L, 0.11, 0.012, wh_c('stoned'), mat=sm)
    box(-L, -0.11, 0.012, L, 0.11, 0.03, wh_c('blood') if gore else wh_c('water'), mat=wh_wet())
    for i in range(3): blob(rnd.uniform(-0.8, 0.8), rnd.uniform(-0.06, 0.06), 0.03, 0.04, wh_c('bloodl') if gore else wh_c('waterl'), mat=wh_wet(), rnd=rnd, sub=1, squash=0.2, jitter=0.2)

def wh_heads_chain(seed, gore=True):
    """a gallows beam on two posts hung with heads on chains (the Trophy Halls' rows of hanging heads)"""
    rnd = random.Random(seed); wm = wh_wood(); L = 1.0
    for s in (-1, 1): box(s * L - 0.07, -0.07, 0, s * L + 0.07, 0.07, 2.3, wh_c('woodd', 0.05, rnd), mat=wm, bevel=0.01)
    box(-L - 0.12, -0.08, 2.3, L + 0.12, 0.08, 2.44, wh_c('wood', 0.05, rnd), mat=wm, bevel=0.01)
    for s in (-1, 1): hd_beam((s * L, 0, 1.9), (s * (L - 0.35), 0, 2.3), 0.08, 0.08, wh_c('woodd'), wm)
    for s in (-1, 1): box(s * L - 0.16, -0.16, 0, s * L + 0.16, 0.16, 0.1, wh_s(rnd), mat=wh_stone(), bevel=0.01)
    for i in range(4):
        x = -0.68 + i * 0.45 + rnd.uniform(-0.05, 0.05); z = rnd.uniform(1.1, 1.6)
        wh_chain((x, 0, 2.3), (x, 0, z + 0.3), rnd); wh_head(x, 0, z, rnd, rz=rnd.uniform(60, 120), s=1.0, gore=gore, helm=(i == 2))
    if gore:
        for i in range(3): blob(rnd.uniform(-0.8, 0.8), rnd.uniform(-0.1, 0.2), 0.0, rnd.uniform(0.06, 0.12), wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=1, squash=0.08, jitter=0.3)

def wh_head_spikes(seed, gore=True):
    """three iron-shod pikes in a stone socket, a head on each"""
    rnd = random.Random(seed)
    box(-0.5, -0.22, 0, 0.5, 0.22, 0.22, wh_s(rnd), mat=wh_stone(), bevel=0.02)
    for i, x in enumerate((-0.32, 0.0, 0.32)):
        h = 1.55 + (0.18 if i == 1 else 0) + rnd.uniform(-0.05, 0.05); tx = x + rnd.uniform(-0.05, 0.05)
        hd_beam((x, 0, 0.2), (tx, 0, h), 0.05, 0.05, wh_c('woodd', 0.06, rnd), wh_wood())
        hd_cone((tx, 0, h), (tx, 0, h + 0.2), 0.03, 0.0, wh_c('ironl'), mat=wh_iron(), seg=4)
        wh_head(tx, 0, h - 0.1, rnd, rz=rnd.uniform(70, 110), gore=gore, helm=(i == 0 and rnd.random() < 0.7))
    for i in range(3): blob(rnd.uniform(-0.4, 0.4), 0.3, 0.0, 0.06, wh_c('blood') if gore else wh_c('water'), mat=wh_wet(), rnd=rnd, sub=1, squash=0.08, jitter=0.3)

def wh_butcher(seed, gore=True):
    """a butcher's block table with a cleaver driven in; gore: a joint of red meat and blood down the side, reduced: bare wood and a sack"""
    rnd = random.Random(seed); wm = wh_wood(); L, Wd = 0.8, 0.42
    for sx in (-1, 1):
        for sy in (-1, 1): box(sx * (L - 0.08) - 0.05, sy * (Wd - 0.08) - 0.05, 0, sx * (L - 0.08) + 0.05, sy * (Wd - 0.08) + 0.05, 0.72, wh_c('woodd'), mat=wm)
    box(-L, -Wd, 0.72, L, Wd, 0.88, wh_c('woodl', 0.06, rnd), mat=wm, bevel=0.015)
    box(-L + 0.1, -Wd + 0.06, 0.2, L - 0.1, Wd - 0.06, 0.24, wh_c('wood'), mat=wm)   # low shelf
    box(0.25, -0.02, 0.88, 0.5, 0.0, 1.04, wh_c('ironl'), mat=wh_iron()); box(0.33, -0.03, 1.04, 0.42, 0.01, 1.2, wh_c('woodd'), mat=wm)   # the cleaver, blade down
    box(-0.7, 0.18, 0.88, -0.2, 0.2, 0.9, wh_c('ironl'), mat=wh_iron())   # a long knife
    if gore:
        blob(-0.15, -0.05, 0.98, 0.17, wh_c('meat', 0.05, rnd), mat=wh_wet(), rnd=rnd, sub=2, squash=0.55, jitter=0.18)
        blob(-0.05, -0.08, 1.0, 0.07, wh_c('meatl'), mat=wh_wet(), rnd=rnd, sub=1, squash=0.6, jitter=0.2)
        hd_flat([(-0.5, -0.3), (0.2, -0.35), (0.3, 0.1), (-0.4, 0.2)], 0.881, wh_c('blood'), mat=wh_wet(), t=0.004)
        for i in range(4): hd_cone((rnd.uniform(-0.6, 0.6), Wd + 0.005, 0.86), (rnd.uniform(-0.6, 0.6), Wd + 0.005, rnd.uniform(0.4, 0.7)), 0.018, 0.004, wh_c('blood'), mat=wh_wet(), seg=4)
        blob(0.0, 0.62, 0.0, 0.3, wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=2, squash=0.03, jitter=0.25)   # blood on the floor
    else:
        blob(-0.3, 0.0, 0.98, 0.16, wh_c('sack', 0.05, rnd), mat=wh_cloth(), rnd=rnd, sub=2, squash=0.7, jitter=0.15)
        box(-0.05, -0.2, 0.88, 0.12, 0.0, 0.96, wh_c('woodd'), mat=wm)   # a whetstone block

def wh_hooks(seed, gore=True):
    """a rack of meat hooks under a beam; gore: flayed carcasses, reduced: hanging sacks and ropes"""
    rnd = random.Random(seed); wm = wh_wood(); L = 1.0
    for s in (-1, 1): box(s * L - 0.07, -0.07, 0, s * L + 0.07, 0.07, 2.2, wh_c('woodd', 0.05, rnd), mat=wm, bevel=0.01)
    box(-L - 0.1, -0.06, 2.2, L + 0.1, 0.06, 2.32, wh_c('wood'), mat=wm)
    for i in range(3):
        x = -0.6 + i * 0.6; z = 2.2
        hd_beam((x, 0, z), (x, 0, z - 0.25), 0.02, 0.02, wh_c('ironl'), wh_iron()); hd_beam((x, 0, z - 0.25), (x + 0.06, 0, z - 0.35), 0.02, 0.02, wh_c('ironl'), wh_iron())
        if gore:
            c = wh_c('meat', 0.06, rnd)
            hd_hull([(x - 0.15, -0.1, 1.85), (x + 0.15, -0.1, 1.85), (x - 0.15, 0.1, 1.85), (x + 0.15, 0.1, 1.85), (x - 0.22, -0.13, 1.3), (x + 0.22, -0.13, 1.3), (x - 0.2, 0.13, 1.3), (x + 0.2, 0.13, 1.3), (x, 0, 0.95)], c, mat=wh_wet(), smooth=True)
            for k in range(4): box(x - 0.18, 0.12, 1.75 - k * 0.12, x + 0.18, 0.14, 1.72 - k * 0.12, wh_c('bone'), mat=wh_bonem())   # ribs
            hd_cone((x, 0.05, 0.98), (x, 0.05, 0.6), 0.015, 0.003, wh_c('blood'), mat=wh_wet(), seg=4)
            blob(x, 0.1, 0.0, 0.18, wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=2, squash=0.03, jitter=0.25)
        else:
            blob(x + 0.03, 0, 1.55, 0.2, wh_c('sack', 0.06, rnd), mat=wh_cloth(), rnd=rnd, sub=2, squash=1.5, jitter=0.12)
            cyl(x + 0.03, 0, 1.82, 1.88, 0.06, wh_c('twine'), mat=wh_cloth(), seg=8)

def wh_gibbet(seed, gore=True):
    """a gibbet: a tall post and arm with an iron cage hung from it; gore: a slumped body in rags, reduced: a straw effigy"""
    rnd = random.Random(seed); wm = wh_wood(); im = wh_iron()
    box(-0.5, -0.1, 0, -0.3, 0.1, 2.9, wh_c('woodd', 0.05, rnd), mat=wm, bevel=0.01); box(-0.65, -0.25, 0, -0.15, 0.25, 0.15, wh_s(rnd), mat=wh_stone(), bevel=0.01)
    box(-0.5, -0.07, 2.75, 0.45, 0.07, 2.88, wh_c('wood'), mat=wm); hd_beam((-0.4, 0, 2.2), (-0.05, 0, 2.75), 0.07, 0.07, wh_c('woodd'), wm)
    wh_chain((0.3, 0, 2.75), (0.3, 0, 2.38), rnd)
    z0, z1, r = 0.9, 2.3, 0.26
    for i in range(8): a = i / 8 * math.tau; hd_beam((0.3 + math.cos(a) * r, math.sin(a) * r, z0), (0.3 + math.cos(a) * r * 0.85, math.sin(a) * r * 0.85, z1), 0.022, 0.022, wh_c('iron', 0.06, rnd), im)
    for z in (z0, (z0 + z1) / 2, z1): cyl(0.3, 0, z - 0.015, z + 0.015, r * (1 if z == z0 else 0.92), wh_c('ironl'), mat=im, seg=14)
    cyl(0.3, 0, z0 - 0.04, z0, r, wh_c('iron'), mat=im, seg=14)
    if gore:
        blob(0.3, 0, 1.25, 0.18, wh_c('clothd', 0.05, rnd), mat=wh_cloth(), rnd=rnd, sub=2, squash=1.6, jitter=0.15)   # slumped body in rags
        wh_head(0.32, 0.05, 1.62, rnd, rz=80, s=0.95, gore=True)
        for s in (-1, 1): hd_beam((0.3 + s * 0.1, 0.05, 1.5), (0.3 + s * 0.17, 0.1, 1.05), 0.05, 0.05, hexcol(rnd.choice(WPAL['skin'])), wh_skinm())   # dangling arms
        hd_cone((0.3, 0.0, 0.9), (0.3, 0.0, 0.55), 0.015, 0.002, wh_c('blood'), mat=wh_wet(), seg=4)
        blob(0.3, 0.05, 0.0, 0.22, wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=2, squash=0.03, jitter=0.25)
    else:
        blob(0.3, 0, 1.3, 0.17, wh_c('straw', 0.05, rnd), mat=wh_cloth(), rnd=rnd, sub=2, squash=1.6, jitter=0.2)
        wh_head(0.3, 0.0, 1.62, rnd, rz=80, s=0.9, gore=False)

def wh_cage(seed, state='captive'):
    """a floor cage of iron bars on a stone base; 'captive': a prisoner kneels inside, 'open': its door swung open and empty"""
    rnd = random.Random(seed); im = wh_iron(); s = 0.5; H = 1.7
    box(-s - 0.06, -s - 0.06, 0, s + 0.06, s + 0.06, 0.12, wh_s(rnd), mat=wh_stone(), bevel=0.02)
    for i in range(7):
        t = -s + i * (2 * s / 6)
        for (x, y) in ((t, -s), (-s, t), (s, t)): cyl(x, y, 0.12, H, 0.018, wh_c('iron', 0.06, rnd), mat=im, seg=6)
        if state != 'open': cyl(t, s, 0.12, H, 0.018, wh_c('iron', 0.06, rnd), mat=im, seg=6)
    for z in (0.14, H / 2 + 0.1, H):
        for (a, b) in (((-s, -s), (s, -s)), ((-s, -s), (-s, s)), ((s, -s), (s, s))): hd_beam((a[0], a[1], z), (b[0], b[1], z), 0.04, 0.035, wh_c('ironl'), im)
        if state != 'open': hd_beam((-s, s, z), (s, s, z), 0.04, 0.035, wh_c('ironl'), im)
    box(-s - 0.04, -s - 0.04, H, s + 0.04, s + 0.04, H + 0.06, wh_c('iron'), mat=im)
    wh_chain((0, 0, H + 0.06), (0, 0, H + 0.6), rnd)
    if state == 'open':
        for i in range(6): cyl(-s + 0.05 + i * 0.17, s + 0.35 + i * 0.04, 0.0, H - 0.1, 0.018, wh_c('iron'), mat=im, seg=6)   # the door, swung out
        hd_beam((-s, s, H / 2), (s - 0.05, s + 0.6, H / 2), 0.04, 0.035, wh_c('ironl'), im)
        blob(0.15, -0.1, 0.12, 0.12, wh_c('sack'), mat=wh_cloth(), rnd=rnd, sub=1, squash=0.5)   # a dropped blanket
    else:
        c = wh_c('captive', 0.05, rnd); m = wh_cloth(); sk = hexcol(WPAL['skin'][1]); hm = wh_hairm()
        hd_hull([(-0.18, -0.15, 0.12), (0.18, -0.15, 0.12), (-0.2, 0.25, 0.12), (0.2, 0.25, 0.12), (-0.15, -0.05, 0.75), (0.15, -0.05, 0.75), (-0.13, 0.08, 0.7), (0.13, 0.08, 0.7)], c, mat=m, smooth=True)   # kneeling body in a shift
        blob(0, 0.04, 0.85, 0.095, sk, mat=wh_skinm(), rnd=rnd, sub=2, squash=1.15, jitter=0.03)
        blob(-0.02, 0.0, 0.9, 0.095, hexcol(WPAL['hair'][2]), mat=hm, rnd=rnd, sub=2, squash=0.85, jitter=0.12)
        for k in (-1, 1): hd_beam((k * 0.14, 0.0, 0.68), (k * 0.06, 0.22, 0.5), 0.05, 0.05, sk, wh_skinm())   # bound hands in front
        box(-0.06, 0.2, 0.45, 0.06, 0.26, 0.52, wh_c('twine'), mat=m)
        wh_chain((0.0, 0.24, 0.48), (s * 0.9, s * 0.2, 0.15), rnd)

def wh_candle(x, y, z, h, rnd, r=0.03, lit=True):
    cyl(x, y, z, z + h, r, wh_c('wax', 0.06, rnd), mat=mat_color('wh_wax', rough=0.6), seg=7)
    blob(x, y, z + 0.01, r * 1.6, wh_c('waxd', 0.05, rnd), mat=mat_color('wh_wax', rough=0.6), rnd=rnd, sub=1, squash=0.35, jitter=0.3)
    if lit: blob(x, y, z + h + 0.045, r * 0.95, wh_c('flame'), mat=wh_glow(), rnd=rnd, sub=1, squash=1.8, jitter=0.0)

def wh_altar(seed, gore=True):
    """the Red Altar: a stepped black stone block under a red cloth, the Tithe's iron sigil behind it, a basin of blood (or dark water)
    and a forest of red candles"""
    rnd = random.Random(seed); sm = wh_stone()
    box(-1.2, -0.85, 0, 1.2, 0.85, 0.16, wh_c('stoned'), mat=sm, bevel=0.03); box(-1.0, -0.7, 0.16, 1.0, 0.7, 0.3, wh_s(rnd), mat=sm, bevel=0.03)
    box(-0.8, -0.42, 0.3, 0.8, 0.42, 0.98, wh_c('stoned', 0.04, rnd), mat=sm, bevel=0.03)
    box(-0.82, -0.44, 0.98, 0.82, 0.44, 1.04, wh_c('cloth', 0.04, rnd), mat=wh_cloth(), bevel=0.01)
    box(-0.82, 0.43, 0.6, 0.82, 0.45, 1.0, wh_c('cloth'), mat=wh_cloth())   # the cloth hanging down the front
    for k in range(5): box(-0.7 + k * 0.35, 0.445, 0.62, -0.62 + k * 0.35, 0.452, 0.98, wh_c('gold'), mat=mat_color('wh_gold', rough=0.3))   # gold trim
    box(-0.1, -0.7, 0.3, 0.1, -0.5, 2.6, wh_c('iron'), mat=wh_iron())   # the sigil post
    r = 0.55
    for i in range(16): a = i / 16 * math.tau; a2 = (i + 1) / 16 * math.tau; hd_beam((math.cos(a) * r, -0.6, 2.05 + math.sin(a) * r), (math.cos(a2) * r, -0.6, 2.05 + math.sin(a2) * r), 0.05, 0.05, wh_c('ironl'), wh_iron())   # a ring
    for a in (0.5, 2.6, 4.7): hd_beam((0, -0.6, 2.05), (math.cos(a) * r, -0.6, 2.05 + math.sin(a) * r), 0.045, 0.045, wh_c('iron'), wh_iron())   # three spokes: the tithe sign
    hd_cone((0, -0.6, 2.6), (0, -0.6, 2.9), 0.06, 0.0, wh_c('ironl'), mat=wh_iron(), seg=4)
    cyl(0, 0.05, 1.04, 1.2, 0.26, wh_c('ironl'), mat=wh_iron(), seg=14, r1=0.3); cyl(0, 0.05, 1.18, 1.2, 0.27, wh_c('blood') if gore else wh_c('water'), mat=wh_wet(), seg=14)   # the basin
    if gore:
        for i in range(5): hd_cone((rnd.uniform(-0.7, 0.7), 0.452, 0.99), (rnd.uniform(-0.7, 0.7), 0.452, rnd.uniform(0.35, 0.7)), 0.02, 0.004, wh_c('blood'), mat=wh_wet(), seg=4)
        blob(0.0, 1.0, 0.16, 0.5, wh_c('blood'), mat=wh_wet(), rnd=rnd, sub=2, squash=0.02, jitter=0.25)
        wh_head(-0.55, -0.1, 1.04, rnd, rz=60, gore=True); wh_head(0.55, -0.15, 1.04, rnd, rz=110, gore=True)
    else:
        blob(0.0, 1.0, 0.16, 0.5, wh_c('water'), mat=wh_wet(), rnd=rnd, sub=2, squash=0.02, jitter=0.25)
        wh_head(-0.55, -0.1, 1.04, rnd, rz=60, gore=False); wh_head(0.55, -0.15, 1.04, rnd, rz=110, gore=False)
    for i in range(14):
        x = rnd.uniform(-1.1, 1.1); y = rnd.choice((rnd.uniform(0.5, 0.8), rnd.uniform(-0.8, -0.5)))
        wh_candle(x, y, 0.3 if abs(x) < 1.0 and abs(y) < 0.7 else 0.16, rnd.uniform(0.08, 0.3), rnd)

def wh_chandelier(seed):
    """a standing bone chandelier: an iron tree whose arms are hung with bones and skulls and set with red candles"""
    rnd = random.Random(seed); im = wh_iron()
    for i in range(3): a = math.radians(i * 120); hd_beam((math.cos(a) * 0.35, math.sin(a) * 0.35, 0), (0, 0, 0.5), 0.05, 0.05, wh_c('iron'), im)
    cyl(0, 0, 0.4, 2.2, 0.04, wh_c('iron'), mat=im, seg=8)
    for lvl, (z, r) in enumerate(((1.4, 0.55), (1.95, 0.38))):
        cyl(0, 0, z - 0.02, z + 0.02, r, wh_c('ironl'), mat=im, seg=16)
        for i in range(6 if lvl == 0 else 4):
            a = i / (6 if lvl == 0 else 4) * math.tau + lvl * 0.4; x, y = math.cos(a) * r, math.sin(a) * r
            wh_candle(x, y, z + 0.02, rnd.uniform(0.1, 0.18), rnd, r=0.025)
            if i % 2 == 0: sr_skull(x * 0.9, y * 0.9, z - 0.25, rnd, rz=math.degrees(a), s=0.7); wh_chain((x * 0.9, y * 0.9, z), (x * 0.9, y * 0.9, z - 0.1), rnd, links=3)
            else: sr_bone((x, y, z - 0.05), (x * 0.95, y * 0.95, z - 0.42), rnd, r=0.018)
    sr_skull(0, 0, 2.2, rnd, rz=45, s=1.1)

def wh_bell(seed):
    """an inverted bell: a great bronze bell hung mouth-up in an iron cradle, filled with red wax and candles (a nod to the Sunken Bell)"""
    rnd = random.Random(seed); im = wh_iron(); bz = mat_color('wh_bronze', rough=0.35, noise=0.3); bc = hexcol('#6e5a30', 0.05, rnd)
    for s in (-1, 1): box(s * 0.75 - 0.08, -0.08, 0, s * 0.75 + 0.08, 0.08, 1.7, wh_c('iron'), mat=im, bevel=0.01); box(s * 0.75 - 0.2, -0.25, 0, s * 0.75 + 0.2, 0.25, 0.1, wh_s(rnd), mat=wh_stone())
    box(-0.85, -0.06, 1.62, 0.85, 0.06, 1.72, wh_c('ironl'), mat=im)
    prof = [(1.55, 0.08), (1.45, 0.25), (1.2, 0.33), (0.95, 0.4), (0.8, 0.55)]   # crown at the bottom, mouth at the top
    for (z0, r0), (z1, r1) in zip(prof, prof[1:]): cyl(0, 0, min(z0, z1), max(z0, z1), r0 if z0 < z1 else r1, bc, mat=bz, seg=18, r1=r1 if z0 < z1 else r0)
    cyl(0, 0, 0.8, 0.84, 0.56, hexcol('#8a7038'), mat=bz, seg=18)
    for s in (-1, 1): hd_beam((s * 0.67, 0, 1.62), (s * 0.4, 0, 1.25), 0.04, 0.04, wh_c('iron'), im)
    cyl(0, 0, 0.82, 0.86, 0.48, wh_c('waxd'), mat=mat_color('wh_wax', rough=0.6), seg=16)
    for i in range(7): a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.35); wh_candle(math.cos(a) * d, math.sin(a) * d, 0.86, rnd.uniform(0.06, 0.2), rnd, r=0.025)

def wh_banner(seed):
    """a tall iron standard with the Tithe's red banner: the three-spoked ring stitched in black"""
    rnd = random.Random(seed); im = wh_iron(); cm = wh_cloth()
    box(-0.2, -0.2, 0, 0.2, 0.2, 0.12, wh_s(rnd), mat=wh_stone(), bevel=0.01); cyl(0, 0, 0.12, 2.7, 0.03, wh_c('iron'), mat=im, seg=8)
    hd_beam((-0.5, 0, 2.5), (0.5, 0, 2.5), 0.04, 0.04, wh_c('ironl'), im); hd_cone((0, 0, 2.7), (0, 0, 2.95), 0.04, 0.0, wh_c('ironl'), mat=im, seg=4)
    pts = [(-0.45, 2.48), (0.45, 2.48), (0.45, 1.15), (0.0, 0.9), (-0.45, 1.15)]
    tri_prism_y([(x, z) for x, z in pts], 0.03, 0.05, wh_c('cloth', 0.04, rnd), cm)
    r = 0.22; cz = 1.85
    for i in range(12): a = i / 12 * math.tau; a2 = (i + 1) / 12 * math.tau; hd_beam((math.cos(a) * r, 0.056, cz + math.sin(a) * r), (math.cos(a2) * r, 0.056, cz + math.sin(a2) * r), 0.035, 0.008, hexcol('#14100e'), cm)
    for a in (0.5, 2.6, 4.7): hd_beam((0, 0.056, cz), (math.cos(a) * r, 0.056, cz + math.sin(a) * r), 0.03, 0.008, hexcol('#14100e'), cm)
    for x in (-0.3, 0.0, 0.3): box(x - 0.02, 0.03, 0.75, x + 0.02, 0.05, 0.95, wh_c('gold'), mat=mat_color('wh_gold', rough=0.3))   # tassels

def wh_brazier(seed):
    """an iron brazier of blood-red fire on clawed legs"""
    rnd = random.Random(seed); im = wh_iron()
    for i in range(4):
        a = math.radians(i * 90 + 45); hd_beam((math.cos(a) * 0.32, math.sin(a) * 0.32, 0.0), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.75), 0.05, 0.05, wh_c('iron'), im)
        hd_cone((math.cos(a) * 0.32, math.sin(a) * 0.32, 0.0), (math.cos(a) * 0.42, math.sin(a) * 0.42, 0.0), 0.03, 0.005, wh_c('iron'), mat=im, seg=4)
    cyl(0, 0, 0.75, 0.9, 0.34, wh_c('iron'), mat=im, seg=12, r1=0.22); cyl(0, 0, 0.9, 0.93, 0.34, wh_c('ironl'), mat=im, seg=12)
    cyl(0, 0, 0.9, 0.92, 0.3, hexcol('#2a0c08'), mat=mat_color('wh_coal', rough=1), seg=12)
    for i in range(7): hd_cone((rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), 0.9), (rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), 1.2 + rnd.uniform(0, 0.25)), 0.11 - i * 0.01, 0.0, wh_c('fire') if i % 2 else wh_c('flame'), mat=wh_glow(), seg=6)
    for i in range(3): sr_skull(math.cos(i * 2.1) * 0.3, math.sin(i * 2.1) * 0.3, 0.55, rnd, rz=math.degrees(i * 2.1), s=0.6)

def wh_pillar(seed, broken=False):
    """a black stone pillar banded with red-painted iron and hung with a chain of skulls"""
    rnd = random.Random(seed); sm = wh_stone(); c = wh_c('stonel', 0.04, rnd); h = 2.3
    box(-0.34, -0.34, 0, 0.34, 0.34, 0.18, wh_c('stoned'), mat=sm, bevel=0.02)
    top = h * (0.55 if broken else 1.0); box(-0.24, -0.24, 0.18, 0.24, 0.24, top, wh_s(rnd), mat=sm, bevel=0.02)
    for z in (0.5, 1.3) if broken else (0.5, 1.3, 2.0): box(-0.26, -0.26, z, 0.26, 0.26, z + 0.08, wh_c('cloth'), mat=wh_iron())
    if not broken:
        box(-0.32, -0.32, h, 0.32, 0.32, h + 0.14, c, mat=sm, bevel=0.02)
        for i in range(3): sr_skull(-0.12 + i * 0.12, 0.26, 1.6 - abs(i - 1) * 0.08, rnd, rz=90, s=0.6)
        wh_chain((-0.2, 0.26, 1.75), (0.2, 0.26, 1.75), rnd, links=7)
    else:
        for i in range(6): a = rnd.uniform(0, math.tau); d = rnd.uniform(0.3, 0.55); blob(math.cos(a) * d, math.sin(a) * d, 0.07, rnd.uniform(0.06, 0.12), wh_s(rnd), mat=sm, rnd=rnd, sub=1, squash=0.6, jitter=0.25)

def wh_candles(seed):
    rnd = random.Random(seed)
    for i in range(10): a = rnd.uniform(0, math.tau); d = rnd.uniform(0.05, 0.36); wh_candle(math.cos(a) * d, math.sin(a) * d, 0.0, rnd.uniform(0.06, 0.32), rnd, r=rnd.uniform(0.022, 0.04))
    blob(0, 0, 0.0, 0.34, wh_c('waxd'), mat=mat_color('wh_wax', rough=0.6), rnd=rnd, sub=2, squash=0.06, jitter=0.25)

def wh_tithe_bowl(seed):
    """an offering bowl on a pedestal, heaped with coin and rings: the tithe"""
    rnd = random.Random(seed); sm = wh_stone(); gm = mat_color('wh_gold', rough=0.3)
    box(-0.25, -0.25, 0, 0.25, 0.25, 0.1, wh_c('stoned'), mat=sm, bevel=0.01); cyl(0, 0, 0.1, 0.8, 0.12, wh_s(rnd), mat=sm, seg=10, r1=0.09)
    cyl(0, 0, 0.8, 0.95, 0.12, wh_c('iron'), mat=wh_iron(), seg=14, r1=0.32)
    blob(0, 0, 0.92, 0.27, wh_c('gold', 0.05, rnd), mat=gm, rnd=rnd, sub=2, squash=0.35, jitter=0.12)
    for i in range(8): a = rnd.uniform(0, math.tau); d = rnd.uniform(0, 0.22); cyl(math.cos(a) * d, math.sin(a) * d, 0.97 + rnd.uniform(0, 0.04), 0.985 + rnd.uniform(0, 0.04), 0.035, hexcol('#d8b048', 0.08, rnd), mat=gm, seg=8)
    for i in range(5): a = rnd.uniform(0, math.tau); cyl(math.cos(a) * 0.35, math.sin(a) * 0.35, 0.0, 0.01, 0.03, hexcol('#c8a040'), mat=gm, seg=8)

def wh_grate(seed):
    """an iron grate over a slaughter pit, set flush in the floor (flat)"""
    rnd = random.Random(seed); im = wh_iron(); s = 0.8
    box(-s - 0.12, -s - 0.12, 0, s + 0.12, s + 0.12, 0.03, wh_c('stonel', 0.04, rnd), mat=wh_stone(), bevel=0.01)
    box(-s, -s, 0.0, s, s, 0.031, hexcol('#0c0808'), mat=mat_color(rough=1))
    for i in range(9): t = -s + i * (2 * s / 8); box(t - 0.02, -s, 0.03, t + 0.02, s, 0.05, wh_c('iron', 0.06, rnd), mat=im); box(-s, t - 0.02, 0.03, s, t + 0.02, 0.05, wh_c('ironl'), mat=im)

def wh_rack(seed):
    """a weapon rack of cleavers, flaying knives and hooks"""
    rnd = random.Random(seed); wm = wh_wood(); im = wh_iron()
    for s in (-1, 1): box(s * 0.55 - 0.05, -0.05, 0, s * 0.55 + 0.05, 0.05, 1.5, wh_c('woodd'), mat=wm)
    for z in (0.35, 1.3): box(-0.62, -0.05, z, 0.62, 0.05, z + 0.08, wh_c('wood', 0.05, rnd), mat=wm)
    for i in range(5):
        x = -0.4 + i * 0.2
        if i % 2 == 0: box(x - 0.02, 0.06, 0.6, x + 0.02, 0.09, 1.3, wh_c('woodd'), mat=wm); box(x - 0.1, 0.05, 1.05, x + 0.04, 0.07, 1.25, wh_c('ironl'), mat=im)   # cleaver
        else: box(x - 0.015, 0.06, 0.5, x + 0.015, 0.08, 1.3, wh_c('ironl'), mat=im); box(x - 0.03, 0.055, 0.42, x + 0.03, 0.085, 0.58, wh_c('woodd'), mat=wm)   # a long knife

def kit_tithe_v1():
    K = {}
    for g in (True, False):
        sfx = '' if g else '_rg'   # _rg: the reduced-gore twin of the same piece (same canvas and anchor)
        K['wh_heads_chain' + sfx] = ((lambda g=g: wh_heads_chain(601, g)), 180, 190, 90, 150, 'prop')
        K['wh_head_spikes' + sfx] = ((lambda g=g: wh_head_spikes(602, g)), 110, 150, 55, 110, 'prop')
        K['wh_pool' + sfx] = ((lambda g=g: wh_pool(603, g)), 110, 70, 55, 35, 'wall')
        K['wh_pool_big' + sfx] = ((lambda g=g: wh_pool(604, g, big=True)), 170, 100, 85, 50, 'wall')
        K['wh_channel' + sfx] = ((lambda g=g: wh_channel(605, g)), 110, 70, 55, 35, 'wall')
        K['wh_butcher' + sfx] = ((lambda g=g: wh_butcher(606, g)), 130, 110, 65, 70, 'prop')
        K['wh_hooks' + sfx] = ((lambda g=g: wh_hooks(607, g)), 180, 180, 90, 140, 'prop')
        K['wh_gibbet' + sfx] = ((lambda g=g: wh_gibbet(608, g)), 110, 200, 50, 165, 'prop')
        K['wh_altar' + sfx] = ((lambda g=g: wh_altar(609, g)), 200, 220, 100, 160, 'prop')
    K['wh_cage_captive'] = (lambda: wh_cage(610, 'captive'), 110, 150, 55, 105, 'prop')
    K['wh_cage_open'] = (lambda: wh_cage(610, 'open'), 120, 150, 55, 105, 'prop')
    K['wh_chandelier'] = (lambda: wh_chandelier(611), 110, 170, 55, 130, 'prop')
    K['wh_bell'] = (lambda: wh_bell(612), 130, 140, 65, 100, 'prop')
    K['wh_banner'] = (lambda: wh_banner(613), 100, 190, 50, 150, 'prop')
    K['wh_brazier'] = (lambda: wh_brazier(614), 100, 130, 50, 90, 'prop')
    K['wh_pillar'] = (lambda: wh_pillar(615), 100, 190, 50, 150, 'prop')
    K['wh_pillar_broken'] = (lambda: wh_pillar(616, broken=True), 120, 130, 55, 95, 'prop')
    K['wh_candles'] = (lambda: wh_candles(617), 80, 60, 40, 36, 'prop')
    K['wh_tithe_bowl'] = (lambda: wh_tithe_bowl(618), 80, 100, 40, 70, 'prop')
    K['wh_grate'] = (lambda: wh_grate(619), 130, 80, 65, 40, 'wall')
    K['wh_rack'] = (lambda: wh_rack(620), 100, 120, 50, 85, 'prop')
    return K

# ---------------------------------------------------------------- Inn kit (inn-v1): hanging chandeliers for the common rooms
# Hung from the ceiling beams (the kit's WALL_H, 2.35 m): the sprite's anchor is the floor point under the light, so the game places it
# like any prop and the light hangs over the tables. Kind 'hang': outlined like a prop, but no ground shadow (nothing stands on the floor).
# Helpers prefixed ic_; candle flames are emissive. No Ludo, no masks.
IC_TOP = 2.35   # the ceiling: every chain starts here
ICPAL = dict(oak='#6a4a2c', oakd='#45301c', oakl='#8a6440', iron='#2c2a2a', ironl='#4c4844', brass='#a8843e', brassd='#7a5c28',
             wax='#e8dcc0', waxd='#cbb994', flame='#ffc46a', glass='#e8b060', soot='#1e1a18')
def ic_c(k, j=0.0, rnd=None): return hexcol(ICPAL[k], j, rnd)
def ic_iron(): return mat_color('ic_iron', rough=0.55, noise=0.25)
def ic_oak(): return mat_color('ic_oak', rough=0.85, noise=0.4)
def ic_brass(): return mat_color('ic_brass', rough=0.35, noise=0.2)
def ic_glow(): return mat_color('ic_glow', rough=0.5, emit=4.0)

def ic_chain(p0, p1, rnd, links=None):
    a, b = Vector(p0), Vector(p1); n = links or max(3, int((b - a).length / 0.06)); im = ic_iron()
    for i in range(n):
        q0 = a.lerp(b, i / n); q1 = a.lerp(b, (i + 0.85) / n)
        hd_beam(tuple(q0), tuple(q1), 0.02, 0.011, ic_c('iron', 0.08, rnd), im, twist=(math.pi / 2 if i % 2 else 0.0))

def ic_candle(x, y, z, h, rnd, r=0.022):
    """a tallow candle in an iron drip cup, lit"""
    cyl(x, y, z - 0.012, z + 0.012, r * 1.9, ic_c('ironl'), mat=ic_iron(), seg=8)
    cyl(x, y, z + 0.012, z + h, r, ic_c('wax', 0.05, rnd), mat=mat_color('ic_wax', rough=0.6), seg=7)
    blob(x, y, z + 0.016, r * 1.4, ic_c('waxd', 0.05, rnd), mat=mat_color('ic_wax', rough=0.6), rnd=rnd, sub=1, squash=0.4, jitter=0.3)
    blob(x, y, z + h + 0.04, r * 0.95, ic_c('flame'), mat=ic_glow(), rnd=rnd, sub=1, squash=1.9, jitter=0.0)

def ic_ring(r, z, w, col, mat, seg=20):
    """a flat ring (a wheel rim or an iron hoop) of square section w"""
    for i in range(seg):
        a0, a1 = i / seg * math.tau, (i + 1) / seg * math.tau
        hd_beam((math.cos(a0) * r, math.sin(a0) * r, z), (math.cos(a1) * r, math.sin(a1) * r, z), w, w * 0.8, col, mat)

def ic_wheel(seed):
    """the cartwheel chandelier: an old oak wagon wheel hung flat on four chains, eight candles round the rim (the common room's light)"""
    rnd = random.Random(seed); om = ic_oak(); im = ic_iron(); z = 1.95; R = 0.56
    ic_ring(R, z, 0.07, ic_c('oak', 0.04, rnd), om, seg=24); ic_ring(R + 0.03, z - 0.01, 0.025, ic_c('iron'), im, seg=24)   # the felloe and its iron tyre
    cyl(0, 0, z - 0.06, z + 0.06, 0.09, ic_c('oakd'), mat=om, seg=10); cyl(0, 0, z - 0.075, z + 0.075, 0.035, ic_c('iron'), mat=im, seg=8)   # the hub
    for i in range(8): a = i / 8 * math.tau + 0.2; hd_beam((math.cos(a) * 0.08, math.sin(a) * 0.08, z), (math.cos(a) * (R - 0.02), math.sin(a) * (R - 0.02), z), 0.04, 0.03, ic_c('oakl', 0.06, rnd), om)
    for i in range(8):
        a = i / 8 * math.tau + 0.2 + math.pi / 8; ic_candle(math.cos(a) * R, math.sin(a) * R, z + 0.035, rnd.uniform(0.09, 0.17), rnd)
    hz = 2.2   # four chains to a ring, one chain to the beam
    for i in range(4): a = i / 4 * math.tau + 0.2; ic_chain((math.cos(a) * (R - 0.04), math.sin(a) * (R - 0.04), z + 0.03), (0, 0, hz), rnd)
    cyl(0, 0, hz - 0.01, hz + 0.01, 0.04, ic_c('ironl'), mat=im, seg=8); ic_chain((0, 0, hz), (0, 0, IC_TOP), rnd)
    box(-0.06, -0.06, IC_TOP - 0.02, 0.06, 0.06, IC_TOP, ic_c('iron'), mat=im)

def ic_iron_crown(seed):
    """the wrought-iron crown: two tiers of scrolled arms on a central rod, ten candles, a brass finial (the better inns)"""
    rnd = random.Random(seed); im = ic_iron(); bm = ic_brass()
    cyl(0, 0, 1.78, 2.2, 0.022, ic_c('iron'), mat=im, seg=8)
    blob(0, 0, 1.8, 0.065, ic_c('brass', 0.04, rnd), mat=bm, rnd=rnd, sub=2, squash=1.2, jitter=0.02); hd_cone((0, 0, 1.75), (0, 0, 1.64), 0.03, 0.0, ic_c('brassd'), mat=bm, seg=8)
    for tier, (z, R, n) in enumerate(((1.88, 0.5, 6), (2.08, 0.28, 4))):
        ic_ring(R, z, 0.022, ic_c('iron'), im, seg=18)
        for i in range(n):
            a = i / n * math.tau + tier * 0.4; x, y = math.cos(a) * R, math.sin(a) * R
            hd_beam((0, 0, z - 0.06), (x * 0.55, y * 0.55, z - 0.1), 0.02, 0.02, ic_c('iron'), im); hd_beam((x * 0.55, y * 0.55, z - 0.1), (x, y, z), 0.02, 0.02, ic_c('iron'), im)   # the arm, dipped and rising
            blob(x * 0.55, y * 0.55, z - 0.13, 0.022, ic_c('iron'), mat=im, rnd=rnd, sub=1, squash=1.0, jitter=0.0)   # a scroll drop
            ic_candle(x, y, z + 0.015, rnd.uniform(0.1, 0.16), rnd)
    blob(0, 0, 2.22, 0.04, ic_c('brass'), mat=bm, rnd=rnd, sub=2, squash=1.0, jitter=0.02); ic_chain((0, 0, 2.24), (0, 0, IC_TOP), rnd, links=2)
    box(-0.06, -0.06, IC_TOP - 0.02, 0.06, 0.06, IC_TOP, ic_c('iron'), mat=im)

def ic_lantern(seed):
    """a hanging lantern: an iron cage with horn panes round one candle, on a chain (passages, small rooms, over the bar)"""
    rnd = random.Random(seed); im = ic_iron(); z0, z1 = 1.78, 2.02
    box(-0.1, -0.1, z0, 0.1, 0.1, z0 + 0.02, ic_c('iron'), mat=im); hd_cone((0, 0, z1), (0, 0, z1 + 0.09), 0.13, 0.02, ic_c('iron'), mat=im, seg=4)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): box(sx * 0.1 - 0.012, sy * 0.1 - 0.012, z0, sx * 0.1 + 0.012, sy * 0.1 + 0.012, z1, ic_c('iron'), mat=im)
    gm = mat_color('ic_horn', rough=0.4, emit=1.2)
    for sx, sy, ax in ((0, -1, 'x'), (0, 1, 'x'), (-1, 0, 'y'), (1, 0, 'y')):
        if ax == 'x': box(-0.088, sy * 0.095 - 0.004, z0 + 0.03, 0.088, sy * 0.095 + 0.004, z1 - 0.02, ic_c('glass', 0.03, rnd), mat=gm)
        else: box(sx * 0.095 - 0.004, -0.088, z0 + 0.03, sx * 0.095 + 0.004, 0.088, z1 - 0.02, ic_c('glass', 0.03, rnd), mat=gm)
    blob(0, 0, z0 + 0.12, 0.04, ic_c('flame'), mat=ic_glow(), rnd=rnd, sub=1, squash=1.7, jitter=0.0)
    cyl(0, 0, z1 + 0.09, z1 + 0.13, 0.03, ic_c('ironl'), mat=im, seg=8, axis='z'); ic_chain((0, 0, z1 + 0.13), (0, 0, IC_TOP), rnd)
    box(-0.05, -0.05, IC_TOP - 0.02, 0.05, 0.05, IC_TOP, ic_c('iron'), mat=im)

def kit_inn_v1():
    K = {}
    K['ic_wheel'] = (lambda: ic_wheel(701), 100, 140, 50, 128, 'hang')
    K['ic_crown'] = (lambda: ic_iron_crown(702), 90, 140, 45, 128, 'hang')
    K['ic_lantern'] = (lambda: ic_lantern(703), 50, 130, 25, 118, 'hang')
    return K

# ---------------------------------------------------------------- Bell kit (bell-v1): the Sunken Bell, the tier-1 drowned chapel by Abeerdoom
# Barnacle-crusted columns and pews, hanging fishing nets, kelp, rotted barrels, a rusted anchor and chain, a ship's ribs, a green bronze
# bell on its side, shells and weed. Self-contained like keep-v1 (helpers prefixed sb_), no Ludo, no masks.
SBPAL = dict(stone=['#4c5254', '#454b4e', '#545a59'], stoned='#2f3638', barn='#c9c4b0', barnd='#9b9684', weed='#3d6a48', weedd='#274a33', weedl='#5d8c58',
            wood='#4a3c2e', woodd='#32281f', woodl='#65533f', rope='#8a7a58', ropel='#a8966c', cork='#b58a4e', iron='#34312f', rust='#7a4528', rustl='#9a5a32',
            bronze='#3f7a64', bronzel='#6aa890', bronzed='#2a5646', shell='#d9c8b6', shellp='#c98a86', glass='#b8e0d0', flame='#9affd0', bone='#cfc5a8')
def sb_c(k, j=0.0, rnd=None): return hexcol(SBPAL[k] if isinstance(SBPAL[k], str) else SBPAL[k][0], j, rnd)
def sb_stone(): return mat_color('sb_stone', rough=0.9, noise=0.5)
def sb_barnm(): return mat_color('sb_barn', rough=0.95, noise=0.4)
def sb_wood(): return mat_color('sb_wood', rough=0.92, noise=0.4)
def sb_weedm(): return mat_color('sb_weed', rough=0.7, noise=0.3)
def sb_metal(): return mat_color('sb_metal', rough=0.6, noise=0.35)
def sb_bronze(): return mat_color('sb_bronze', rough=0.5, noise=0.45)
def sb_rope(): return mat_color('sb_rope', rough=0.95, noise=0.3)
def sb_glow(): return mat_color('sb_glow', rough=0.5, emit=2.6)

def sb_barnacles(rnd, cx, cy, z0, z1, R, n, big=0.05):
    """a crust of small pale barnacle blobs round a column or on a side"""
    for _ in range(n):
        a = rnd.uniform(0, math.tau); z = rnd.uniform(z0, z1); r = rnd.uniform(0.02, big)
        blob(cx + math.cos(a) * R, cy + math.sin(a) * R, z, r, sb_c('barn', 0.05, rnd), mat=sb_barnm(), rnd=rnd, sub=1, squash=0.7, jitter=0.25)

def sb_weed_blade(p0, p1, w, col, rnd, bend=0.08):
    """one flat ribbon blade of weed from p0 to p1, bowed sideways"""
    mx = ((p0[0] + p1[0]) / 2 + rnd.uniform(-bend, bend), (p0[1] + p1[1]) / 2 + rnd.uniform(-bend, bend), (p0[2] + p1[2]) / 2)
    hd_beam(p0, mx, w, 0.012, col, sb_weedm()); hd_beam(mx, p1, w * 0.6, 0.012, col, sb_weedm())

def sb_pillar(seed, broken=False):
    rnd = random.Random(seed); h = 1.2 if broken else 2.2; sm = sb_stone()
    box(-0.34, -0.34, 0, 0.34, 0.34, 0.16, sb_c('stone', 0.05, rnd), mat=sm, bevel=0.03)
    cyl(0, 0, 0.16, h, 0.2, sb_c('stone', 0.05, rnd), mat=sm, seg=12, r1=0.25)
    if not broken: box(-0.3, -0.3, h, 0.3, 0.3, h + 0.14, sb_c('stone', 0.05, rnd), mat=sm, bevel=0.03)
    else:
        for i in range(4):
            a = rnd.uniform(0, math.tau); d = rnd.uniform(0.3, 0.5); blob(math.cos(a) * d, math.sin(a) * d, 0.08, rnd.uniform(0.08, 0.13), sb_c('stone', 0.06, rnd), mat=sm, rnd=rnd, sub=1, squash=0.6, jitter=0.25)
    sb_barnacles(rnd, 0, 0, 0.1, h - 0.1, 0.23, 34 if not broken else 22)
    for k in range(5): sb_weed_blade((math.cos(k * 1.25) * 0.24, math.sin(k * 1.25) * 0.24, 0.08), (math.cos(k * 1.25) * 0.3, math.sin(k * 1.25) * 0.3, rnd.uniform(0.45, 0.9)), 0.05, sb_c('weed', 0.05, rnd), rnd)

def sb_net(seed):
    """two posts along x with a fishing net sagging between them, cork floats along the head rope"""
    rnd = random.Random(seed); wm = sb_wood(); rm = sb_rope()
    for sx in (-0.82, 0.82): cyl(sx, 0, 0, 1.95, 0.055, sb_c('wood', 0.05, rnd), mat=wm, seg=7); blob(sx, 0, 1.97, 0.06, sb_c('woodl'), mat=wm, rnd=rnd, sub=1, jitter=0.1)
    hd_beam((-0.82, 0, 1.82), (0.82, 0, 1.82), 0.03, 0.03, sb_c('ropel'), rm)
    for i in range(9):
        x = -0.72 + i * 0.18; sag = 0.0 if i in (0, 8) else 0.0; h = rnd.uniform(0.95, 1.5)
        hd_beam((x, 0.0, 1.82), (x + rnd.uniform(-0.03, 0.03), 0.02, h), 0.018, 0.018, sb_c('rope', 0.05, rnd), rm)
    for j, z in enumerate((1.6, 1.36, 1.12)):
        for i in range(8):
            x0 = -0.72 + i * 0.18 + (0.09 if j % 2 else 0); hd_beam((x0, 0.01, z), (x0 + 0.18, 0.0, z - 0.08), 0.014, 0.014, sb_c('rope', 0.05, rnd), rm)
    for i in range(6): blob(-0.7 + i * 0.28, -0.02, 1.88, 0.05, sb_c('cork', 0.06, rnd), mat=rm, rnd=rnd, sub=1, squash=1.1, jitter=0.12)
    for k in range(4): sb_weed_blade((rnd.uniform(-0.6, 0.6), 0.03, 1.4), (rnd.uniform(-0.6, 0.6), 0.04, rnd.uniform(0.9, 1.15)), 0.05, sb_c('weedd', 0.05, rnd), rnd)

def sb_net_heap(seed):
    rnd = random.Random(seed); rm = sb_rope()
    for i in range(14):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.32); z = rnd.uniform(0.05, 0.3)
        blob(math.cos(a) * d, math.sin(a) * d * 0.8, z, rnd.uniform(0.1, 0.18), sb_c('rope', 0.08, rnd), mat=rm, rnd=rnd, sub=1, squash=0.6, jitter=0.35)
    for i in range(18):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.05, 0.38); a2 = a + rnd.uniform(-1.0, 1.0)
        hd_beam((math.cos(a) * d, math.sin(a) * d, 0.2), (math.cos(a2) * d * 1.1, math.sin(a2) * d * 1.1, 0.3), 0.02, 0.02, sb_c('ropel', 0.05, rnd), rm)
    for i in range(5): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.25, 0.25), rnd.uniform(0.28, 0.42), 0.055, sb_c('cork', 0.06, rnd), mat=rm, rnd=rnd, sub=1, squash=1.1, jitter=0.1)
    sb_weed_blade((0.2, 0.1, 0.1), (0.3, 0.15, 0.45), 0.06, sb_c('weed', 0.05, rnd), rnd)

def sb_kelp(seed, n=7, tall=1.5):
    rnd = random.Random(seed)
    blob(0, 0, 0.04, 0.2, sb_c('stoned', 0.05, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.35, jitter=0.3)
    for i in range(n):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.18); x, y = math.cos(a) * d, math.sin(a) * d; hh = rnd.uniform(tall * 0.55, tall)
        col = sb_c('weed' if i % 3 else 'weedl', 0.06, rnd); pts = [(x, y, 0.05)]
        for s in range(1, 4):
            pts.append((x + math.cos(a) * 0.05 * s + rnd.uniform(-0.05, 0.05), y + math.sin(a) * 0.05 * s + rnd.uniform(-0.05, 0.05), 0.05 + hh * s / 3))
        for p0, p1, w in zip(pts, pts[1:], (0.1, 0.085, 0.06)): hd_beam(p0, p1, w, 0.014, col, sb_weedm())
        blob(pts[-1][0], pts[-1][1], pts[-1][2] + 0.02, 0.03, col, mat=sb_weedm(), rnd=rnd, sub=1, jitter=0.1)

def sb_barrel(seed, tipped=False):
    rnd = random.Random(seed); wm = sb_wood(); im = sb_metal()
    def one(x, y, rot, lie):
        if not lie:
            cyl(x, y, 0, 0.62, 0.22, sb_c('wood', 0.06, rnd), mat=wm, seg=12, r1=0.19); cyl(x, y, 0.31, 0.46, 0.25, sb_c('wood', 0.06, rnd), mat=wm, seg=12)
            for z in (0.08, 0.26, 0.5): cyl(x, y, z, z + 0.035, 0.235 if 0.2 < z < 0.4 else 0.2, sb_c('rust', 0.06, rnd), mat=im, seg=12)
            blob(x, y, 0.62, 0.15, sb_c('woodd'), mat=wm, rnd=rnd, sub=1, squash=0.2, jitter=0.1)
        else:
            cyl(x, y, 0.22, 0.62, 0.22, sb_c('wood', 0.06, rnd), mat=wm, seg=12, axis='x')
            for dx in (-0.2, 0.0, 0.2): cyl(x + dx, y, 0.22, 0.04, 0.25, sb_c('rust', 0.06, rnd), mat=im, seg=12, axis='x')
    if tipped: one(0, 0, 0, True); one(0.52, -0.3, 0, False)
    else: one(-0.22, -0.1, 0, False); one(0.26, 0.12, 0, False); one(0.0, 0.3, 0, True)
    sb_barnacles(rnd, 0.0, 0.0, 0.05, 0.3, 0.25, 12, 0.035)
    sb_weed_blade((0.1, -0.2, 0.1), (0.22, -0.1, 0.5), 0.05, sb_c('weedd', 0.05, rnd), rnd)

def sb_anchor(seed):
    rnd = random.Random(seed); im = sb_metal(); c = sb_c('rust', 0.05, rnd)
    for i in range(5):
        a = rnd.uniform(0, math.tau); blob(math.cos(a) * 0.35, math.sin(a) * 0.3, 0.06, rnd.uniform(0.1, 0.17), sb_c('stone', 0.06, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.6, jitter=0.25)
    hd_beam((0.0, 0.0, 0.1), (0.0, 0.0, 1.55), 0.1, 0.1, c, im)                         # shank
    hd_beam((-0.34, 0.0, 1.38), (0.34, 0.0, 1.38), 0.08, 0.08, sb_c('rustl'), im)     # stock
    for sx in (-1, 1): blob(sx * 0.36, 0, 1.38, 0.07, c, mat=im, rnd=rnd, sub=1, jitter=0.05)
    hd_beam((0.0, 0.0, 0.14), (0.52, 0.0, 0.5), 0.09, 0.09, c, im); hd_beam((0.0, 0.0, 0.14), (-0.52, 0.0, 0.5), 0.09, 0.09, c, im)   # arms
    for sx in (-1, 1): hd_cone((sx * 0.52, 0, 0.5), (sx * 0.6, 0, 0.7), 0.1, 0.0, c, im, seg=4)                                      # flukes
    cyl(0, 0, 1.55, 1.75, 0.0001, c, mat=im, seg=6)
    for k in range(6):                                                                                                                 # ring and chain
        a = k / 6 * math.tau; blob(math.cos(a) * 0.13, 0, 1.68 + math.sin(a) * 0.13, 0.035, sb_c('rustl'), mat=im, rnd=rnd, sub=1, jitter=0.05)
    sb_barnacles(rnd, 0, 0, 0.2, 1.2, 0.08, 12, 0.03)
    for k in range(4): sb_weed_blade((rnd.uniform(-0.1, 0.1), 0.1, 0.15), (rnd.uniform(-0.2, 0.2), 0.12, rnd.uniform(0.5, 0.9)), 0.05, sb_c('weed', 0.05, rnd), rnd)

def sb_chain_pile(seed):
    rnd = random.Random(seed); im = sb_metal()
    for i in range(34):
        a = i * 0.62 + rnd.uniform(-0.2, 0.2); R = 0.12 + i * 0.008; z = 0.04 + (i % 6) * 0.045
        blob(math.cos(a) * R, math.sin(a) * R * 0.8, z, 0.05, sb_c('rust', 0.08, rnd), mat=im, rnd=rnd, sub=1, squash=0.8, jitter=0.15)
        if i % 2 == 0: box(math.cos(a) * R - 0.06, math.sin(a) * R * 0.8 - 0.015, z - 0.02, math.cos(a) * R + 0.06, math.sin(a) * R * 0.8 + 0.015, z + 0.02, sb_c('iron', 0.05, rnd), mat=im, rz=math.degrees(a))
    blob(0.0, 0.0, 0.1, 0.1, sb_c('stoned', 0.05, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.6, jitter=0.3)
    sb_barnacles(rnd, 0, 0, 0.03, 0.2, 0.3, 8, 0.03)

def sb_lantern(seed):
    """a drowned-chapel lamp post: a bent iron post and a verdigris lantern that still glows pale green"""
    rnd = random.Random(seed); im = sb_metal(); c = sb_c('iron', 0.05, rnd)
    cyl(0, 0, 0, 0.1, 0.17, sb_c('stone', 0.05, rnd), mat=sb_stone(), seg=8, r1=0.22)
    hd_beam((0, 0, 0.05), (0.0, 0.0, 1.5), 0.06, 0.06, c, im); hd_beam((0, 0, 1.5), (0.34, 0, 1.62), 0.045, 0.045, c, im)
    box(0.26, -0.1, 1.4, 0.46, 0.1, 1.44, c, mat=im); hd_cone((0.36, 0, 1.76), (0.36, 0, 1.86), 0.14, 0.02, c, im, seg=4)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): box(0.36 + sx * 0.09 - 0.012, sy * 0.09 - 0.012, 1.44, 0.36 + sx * 0.09 + 0.012, sy * 0.09 + 0.012, 1.76, c, mat=im)
    box(0.28, -0.075, 1.46, 0.44, 0.075, 1.74, sb_c('glass'), mat=mat_color('sb_pane', rough=0.3, emit=0.8))
    blob(0.36, 0, 1.6, 0.06, hexcol(SBPAL['flame']), mat=sb_glow(), rnd=rnd, sub=1, squash=1.5, jitter=0.0)
    sb_barnacles(rnd, 0, 0, 0.1, 0.8, 0.04, 8, 0.025)
    for k in range(3): sb_weed_blade((0.05, 0.03, 0.1), (rnd.uniform(-0.1, 0.1), 0.06, rnd.uniform(0.4, 0.8)), 0.04, sb_c('weedd', 0.05, rnd), rnd)

def sb_ribs(seed):
    """the ribs of a wreck: curved timbers standing out of the floor along a keel"""
    rnd = random.Random(seed); wm = sb_wood(); c = sb_c('woodd')
    hd_beam((-0.8, 0, 0.1), (0.8, 0, 0.14), 0.14, 0.1, sb_c('wood', 0.05, rnd), wm)
    for i, x in enumerate((-0.6, -0.2, 0.2, 0.6)):
        h = [1.5, 1.8, 1.7, 1.2][i] * rnd.uniform(0.9, 1.05)
        for s in (-1, 1):
            pts = [(x, s * 0.05, 0.1), (x, s * 0.32, 0.45 * h / 1.5), (x, s * 0.52, 0.95 * h / 1.5), (x + rnd.uniform(-0.04, 0.04), s * 0.55, h)]
            if i == 3 and s == 1: pts = pts[:3]
            for p0, p1 in zip(pts, pts[1:]): hd_beam(p0, p1, 0.1, 0.1, sb_c('wood', 0.07, rnd), wm)
    for i in range(3): hd_beam((-0.55 + i * 0.4, -0.5, 0.9), (-0.35 + i * 0.4, -0.52, 0.93), 0.03, 0.03, c, wm)
    sb_barnacles(rnd, 0, 0, 0.1, 0.9, 0.5, 14, 0.035)
    for k in range(4): sb_weed_blade((rnd.uniform(-0.6, 0.6), rnd.uniform(-0.1, 0.1), 0.1), (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.2, 0.2), rnd.uniform(0.4, 0.8)), 0.05, sb_c('weed', 0.05, rnd), rnd)

def sb_pew(seed, broken=False):
    rnd = random.Random(seed); wm = sb_wood(); c = sb_c('wood', 0.05, rnd)
    L = 0.75
    box(-L, -0.16, 0.26, L, 0.16, 0.32, c, mat=wm, bevel=0.01)
    for sx in (-L + 0.04, L - 0.04): box(sx - 0.04, -0.16, 0, sx + 0.04, 0.16, 0.34, sb_c('woodd'), mat=wm); box(sx - 0.04, -0.2, 0, sx + 0.04, -0.14, 0.78, sb_c('woodd'), mat=wm)
    if not broken: box(-L, -0.22, 0.34, L, -0.17, 0.78, c, mat=wm, bevel=0.01)
    else:
        box(-L, -0.22, 0.34, 0.1, -0.17, 0.78, c, mat=wm, bevel=0.01); box(0.22, -0.2, 0.34, L, -0.15, 0.5, c, mat=wm, rx=-20)
        box(0.1, 0.05, 0.0, 0.5, 0.12, 0.05, sb_c('woodl'), mat=wm, rz=25)
    sb_barnacles(rnd, 0, 0, 0.0, 0.3, 0.55, 12, 0.03)
    for k in range(3): sb_weed_blade((rnd.uniform(-0.5, 0.5), 0.2, 0.2), (rnd.uniform(-0.5, 0.5), 0.24, rnd.uniform(0.4, 0.7)), 0.05, sb_c('weedd', 0.05, rnd), rnd)

def sb_bell(seed):
    """a bronze bell fallen on its side: verdigris, barnacles, a snapped yoke beam"""
    rnd = random.Random(seed); bm = sb_bronze()
    hd_cone((-0.5, 0, 0.42), (0.34, 0, 0.42), 0.12, 0.44, sb_c('bronze', 0.05, rnd), bm, seg=14)
    hd_cone((0.34, 0, 0.42), (0.44, 0, 0.42), 0.44, 0.47, sb_c('bronzed', 0.05, rnd), bm, seg=14)
    for r in (0.3, 0.44): cyl(r * 0.0 + 0.0, 0, 0.42, r, 0.0001, sb_c('bronzed'), mat=bm, seg=6) if False else None
    blob(-0.52, 0, 0.42, 0.12, sb_c('bronzel', 0.05, rnd), mat=bm, rnd=rnd, sub=1, jitter=0.05)
    hd_cone((0.44, 0, 0.42), (0.36, 0, 0.42), 0.4, 0.38, hexcol('#14201c'), mat_color(rough=1), seg=14)
    for x in (0.0, 0.3): cyl(x, 0, 0.42, x + 0.0, 0.0001, sb_c('bronzel'), mat=bm, seg=6) if False else None
    box(-0.9, -0.45, 0.06, -0.55, -0.3, 0.2, sb_c('woodd'), mat=sb_wood(), rz=14); hd_beam((-0.7, -0.4, 0.2), (-0.35, -0.2, 0.42), 0.12, 0.1, sb_c('wood', 0.05, rnd), sb_wood())
    sb_barnacles(rnd, 0, 0, 0.25, 0.6, 0.0, 0)
    for i in range(26):
        a = rnd.uniform(0, math.tau); x = rnd.uniform(-0.4, 0.3); R = 0.12 + (x + 0.5) * 0.4
        blob(x, math.cos(a) * R, 0.42 + math.sin(a) * R, rnd.uniform(0.02, 0.045), sb_c('barn', 0.05, rnd), mat=sb_barnm(), rnd=rnd, sub=1, squash=0.7, jitter=0.25)
    for k in range(4): sb_weed_blade((rnd.uniform(-0.3, 0.3), 0.3, 0.1), (rnd.uniform(-0.3, 0.3), 0.34, rnd.uniform(0.3, 0.6)), 0.05, sb_c('weed', 0.05, rnd), rnd)

def sb_shells(seed):
    rnd = random.Random(seed)
    for i in range(9):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.34); x, y = math.cos(a) * d, math.sin(a) * d * 0.8
        col = sb_c('shell' if i % 3 else 'shellp', 0.05, rnd); r = rnd.uniform(0.07, 0.15)
        blob(x, y, 0.04, r, col, mat=sb_barnm(), rnd=rnd, sub=1, squash=0.35, jitter=0.15)
        for k in range(4): hd_beam((x, y, 0.05), (x + math.cos(k * 0.5 + a) * r * 0.9, y + math.sin(k * 0.5 + a) * r * 0.9, 0.1), 0.012, 0.012, sb_c('barnd'), sb_barnm())
    blob(0.0, 0.0, 0.04, 0.2, sb_c('stoned', 0.05, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.4, jitter=0.3)

def sb_weed_decal(seed):
    """flat decal: dark weed and wet sheen on the floor (no outline, no shadow)"""
    rnd = random.Random(seed)
    for i in range(7):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.35); x, y = math.cos(a) * d, math.sin(a) * d * 0.7
        blob(x, y, 0.004, rnd.uniform(0.1, 0.2), sb_c('weedd' if i % 2 else 'weed', 0.06, rnd), mat=sb_weedm(), rnd=rnd, sub=1, squash=0.04, jitter=0.3)
    for i in range(5): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.2, 0.2), 0.012, rnd.uniform(0.04, 0.09), sb_c('glass'), mat=mat_color('sb_wet', rough=0.15, emit=0.2), rnd=rnd, sub=1, squash=0.03, jitter=0.3)

def kit_bell_v1():
    K = {}
    K['sb_pillar'] = (lambda: sb_pillar(901), 72, 140, 36, 118, 'prop')
    K['sb_pillar_broken'] = (lambda: sb_pillar(902, True), 84, 100, 42, 78, 'prop')
    K['sb_net'] = (lambda: sb_net(903), 140, 150, 70, 128, 'prop')
    K['sb_net_heap'] = (lambda: sb_net_heap(904), 76, 60, 38, 42, 'prop')
    K['sb_kelp_a'] = (lambda: sb_kelp(905, 7, 1.5), 80, 120, 40, 98, 'prop')
    K['sb_kelp_b'] = (lambda: sb_kelp(906, 5, 0.9), 72, 90, 36, 68, 'prop')
    K['sb_barrel'] = (lambda: sb_barrel(907), 100, 90, 50, 66, 'prop')
    K['sb_barrel_tipped'] = (lambda: sb_barrel(908, True), 112, 84, 46, 62, 'prop')
    K['sb_anchor'] = (lambda: sb_anchor(909), 104, 132, 52, 106, 'prop')
    K['sb_chain'] = (lambda: sb_chain_pile(910), 76, 56, 38, 38, 'prop')
    K['sb_lantern'] = (lambda: sb_lantern(911), 96, 130, 32, 108, 'prop')
    K['sb_ribs'] = (lambda: sb_ribs(912), 130, 130, 62, 108, 'prop')
    K['sb_pew'] = (lambda: sb_pew(913), 132, 90, 66, 64, 'prop')
    K['sb_pew_broken'] = (lambda: sb_pew(914, True), 132, 90, 66, 64, 'prop')
    K['sb_bell'] = (lambda: sb_bell(915), 140, 100, 64, 70, 'prop')
    K['sb_shells'] = (lambda: sb_shells(916), 64, 40, 32, 24, 'prop')
    K['sb_weed'] = (lambda: sb_weed_decal(917), 80, 44, 40, 22, 'wall')
    return K

# ---------------------------------------------------------------- Dungeon art pass 2: extra set-dressing for every dungeon kit (d2_ helpers)
# Added to the existing kits through PASS2 (merged in main()); same camera, scale and palettes as the kit each piece joins.
def d2_link(x, y, z, ang, L, w, col, mat, hole=True):
    """one chain link lying flat: an iron slab with a dark eye on top"""
    box(x - L / 2, y - w / 2, z, x + L / 2, y + w / 2, z + w * 0.7, col, mat=mat, bevel=0.015, rz=ang)
    if hole:
        ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        box(x - L * 0.3, y - w * 0.22, z + w * 0.66, x + L * 0.3, y + w * 0.22, z + w * 0.74, hexcol('#0e0e10'), mat=mat_color('d2_eye', rough=1.0), rz=ang)

def d2_chain(pts, L, w, col, mat, rnd, z0=0.0):
    """a chain along the polyline pts (x, y), links alternating flat and edge-on"""
    n = 0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0); k = max(1, int(d / (L * 0.72))); ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
        for i in range(k):
            t = (i + 0.5) / k; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            if n % 2 == 0: d2_link(x, y, z0, ang, L, w, col, mat)
            else: box(x - L * 0.45, y - w * 0.18, z0, x + L * 0.45, y + w * 0.18, z0 + w * 1.05, col, mat=mat, bevel=0.012, rz=ang)
            n += 1

def sb_anchor_big(seed):
    """a big rusted admiralty anchor leaning on its fluke, its chain running off across the floor"""
    rnd = random.Random(seed); im = sb_metal(); c = sb_c('rust', 0.05, rnd); cd = sb_c('iron', 0.04, rnd)
    for i in range(6):
        a = rnd.uniform(0, math.tau); blob(math.cos(a) * 0.5, math.sin(a) * 0.4, 0.07, rnd.uniform(0.12, 0.2), sb_c('stone', 0.06, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.6, jitter=0.25)
    hd_beam((0.0, 0.0, 0.12), (0.0, 0.0, 2.15), 0.17, 0.17, c, im)                            # shank
    hd_beam((-0.52, 0.0, 1.9), (0.52, 0.0, 1.9), 0.12, 0.12, sb_c('rustl'), im)              # stock
    for sx in (-1, 1): blob(sx * 0.56, 0, 1.9, 0.1, c, mat=im, rnd=rnd, sub=1, jitter=0.05)
    blob(0, 0, 0.15, 0.2, cd, mat=im, rnd=rnd, sub=1, jitter=0.05, squash=0.8)                # crown
    for sx in (-1, 1):                                                                        # the curved arms
        pts = [(sx * 0.1, 0, 0.18), (sx * 0.38, 0, 0.32), (sx * 0.62, 0, 0.62), (sx * 0.78, 0, 0.98)]
        for p0, p1 in zip(pts, pts[1:]): hd_beam(p0, p1, 0.15, 0.15, c, im)
        hd_cone((sx * 0.78, 0, 0.98), (sx * 0.88, 0, 1.25), 0.2, 0.0, cd, im, seg=4)         # the flukes
    for k in range(8):                                                                        # shackle ring on top
        a = k / 8 * math.tau; blob(math.cos(a) * 0.2, 0, 2.38 + math.sin(a) * 0.2, 0.06, sb_c('rustl'), mat=im, rnd=rnd, sub=1, jitter=0.05)
    hd_beam((0, 0, 2.15), (0, 0, 2.3), 0.12, 0.12, cd, im)
    d2_chain([(0.0, 0.3), (0.5, 0.55), (0.9, 0.95)], 0.2, 0.12, cd, im, rnd)
    sb_barnacles(rnd, 0, 0, 0.3, 1.9, 0.12, 22, 0.04)
    for k in range(5): sb_weed_blade((rnd.uniform(-0.15, 0.15), 0.14, 0.15), (rnd.uniform(-0.3, 0.3), 0.16, rnd.uniform(0.7, 1.4)), 0.06, sb_c('weed', 0.05, rnd), rnd)

def sb_chain_heap(seed):
    """two heavy chains lying in loose coils, dark iron with rust only on the edges"""
    rnd = random.Random(seed); im = sb_metal(); cd = sb_c('iron', 0.05, rnd)
    blob(0.0, 0.0, 0.02, 0.38, sb_c('stoned', 0.05, rnd), mat=sb_stone(), rnd=rnd, sub=1, squash=0.2, jitter=0.2)
    for ring, (R, z) in enumerate(((0.36, 0.0), (0.26, 0.09), (0.15, 0.17))):
        pts = [(math.cos(a / 10 * math.tau + ring) * R, math.sin(a / 10 * math.tau + ring) * R * 0.8) for a in range(11)]
        d2_chain(pts, 0.17, 0.1, cd, im, rnd, z0=z)
    d2_chain([(0.1, 0.1), (0.5, 0.35), (0.85, 0.3)], 0.17, 0.1, cd, im, rnd)
    for i in range(6): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.25, 0.25), 0.18, 0.025, sb_c('rustl', 0.06, rnd), mat=im, rnd=rnd, sub=1, jitter=0.1)
    sb_barnacles(rnd, 0, 0, 0.03, 0.15, 0.32, 6, 0.03)

# ---- Liar's Keep
def kp_rug(seed):
    """flat: a long crimson rug with a gilt border, a worn bald patch and frayed ends"""
    rnd = random.Random(seed); cm = kp_cloth(); W, H = 0.95, 0.5
    box(-W, -H, 0.004, W, H, 0.014, kp_c('giltd'), mat=cm)
    box(-W + 0.07, -H + 0.07, 0.014, W - 0.07, H - 0.07, 0.022, kp_c('crimson', 0.04, rnd), mat=cm)
    box(-W + 0.2, -H + 0.16, 0.022, W - 0.2, H - 0.16, 0.03, kp_c('purple', 0.03, rnd), mat=cm)
    for i in range(4): box(-0.55 + i * 0.36, -0.08, 0.03, -0.37 + i * 0.36, 0.08, 0.036, kp_c('gilt'), mat=kp_gilt(), rz=45)
    blob(0.35, 0.12, 0.034, 0.17, kp_c('stoned', 0.04, rnd), mat=cm, rnd=rnd, sub=1, squash=0.03, jitter=0.3)
    for sx in (-1, 1):
        for i in range(9): box(sx * (W + 0.05) - 0.03, -H + 0.05 + i * 0.11, 0.004, sx * (W + 0.05) + 0.03, -H + 0.09 + i * 0.11, 0.01, kp_c('giltd'), mat=cm)

def kp_chess(seed):
    """a giant stone chessboard, a game of lies left half played: big pieces stand on the squares"""
    rnd = random.Random(seed); sm = kp_stone(); n = 4; S = 0.36
    for i in range(n):
        for j in range(n):
            col = hexcol('#8a8478' if (i + j) % 2 else '#34312e', 0.03, rnd)
            box(-n * S / 2 + i * S, -n * S / 2 + j * S, 0.0, -n * S / 2 + (i + 1) * S, -n * S / 2 + (j + 1) * S, 0.05, col, mat=sm, bevel=0.005)
    def piece(x, y, h, col, kind):
        cyl(x, y, 0.05, 0.12, 0.13, col, mat=sm, seg=10, r1=0.1)
        cyl(x, y, 0.12, 0.12 + h * 0.6, 0.09, col, mat=sm, seg=10, r1=0.06)
        blob(x, y, 0.12 + h * 0.66, 0.1, col, mat=sm, rnd=rnd, sub=1, jitter=0.03)
        if kind == 'king': box(x - 0.015, y - 0.015, 0.12 + h * 0.74, x + 0.015, y + 0.015, 0.12 + h * 0.74 + 0.16, col, mat=sm); box(x - 0.07, y - 0.015, 0.12 + h * 0.74 + 0.07, x + 0.07, y + 0.015, 0.12 + h * 0.74 + 0.1, col, mat=sm)
        if kind == 'knight': hd_cone((x, y, 0.12 + h * 0.6), (x + 0.1, y, 0.12 + h * 0.95), 0.07, 0.03, col, sm, seg=4)
    piece(0.0, 0.0, 0.8, hexcol('#c9c2b0'), 'king'); piece(-0.36, 0.36, 0.55, hexcol('#2a2826'), 'knight'); piece(0.36, -0.36, 0.4, hexcol('#c9c2b0'), 'pawn')
    cyl(0.18, 0.5, 0.05, 0.1, 0.12, hexcol('#2a2826'), mat=sm, seg=8); cyl(-0.5, -0.1, 0.0, 0.05, 0.09, hexcol('#c9c2b0'), mat=sm, seg=8, r1=0.09)

def kp_chandelier_fallen(seed):
    """an iron candle ring that crashed to the floor: bent rim, wax stubs, a snapped chain, tipped candles"""
    rnd = random.Random(seed); im = kp_metal(); wm = mat_color('kp_wax', rough=0.7)
    pts = [(math.cos(k / 12 * math.tau) * 0.52, math.sin(k / 12 * math.tau) * 0.42) for k in range(13)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): hd_beam((x0, y0, 0.1 + (0.1 if x0 > 0.2 else 0)), (x1, y1, 0.1 + (0.1 if x1 > 0.2 else 0)), 0.07, 0.07, kp_c('iron'), im)
    for k in range(8):
        a = k / 8 * math.tau; x, y = math.cos(a) * 0.5, math.sin(a) * 0.4
        if k in (2, 5): box(x - 0.035, y - 0.035, 0.12, x + 0.035, y + 0.035, 0.34, kp_c('wax', 0.05, rnd), mat=wm)
        else: cyl(x, y, 0.1, 0.18, 0.035, kp_c('wax', 0.05, rnd), mat=wm, seg=6)
    for sx in (-1, 1): hd_beam((0, 0, 0.12), (sx * 0.5, sx * 0.0, 0.14), 0.04, 0.04, kp_c('iron'), im)
    d2_chain([(-0.05, 0.05), (-0.3, 0.7), (0.2, 0.95), (0.6, 0.8)], 0.17, 0.09, kp_c('iron'), im, rnd, z0=0.0)
    for i in range(5): blob(rnd.uniform(-0.45, 0.45), rnd.uniform(-0.35, 0.35), 0.03, 0.07, kp_c('wax', 0.04, rnd), mat=wm, rnd=rnd, sub=1, squash=0.2, jitter=0.2)
    blob(0.18, -0.12, 0.2, 0.05, hexcol('#ffc060'), mat=kp_glow(), rnd=rnd, sub=1, squash=1.4, jitter=0.0)

def kp_screen(seed):
    """a folding painted screen, three panels in a zigzag, each with a gilt oval where a face has been scraped out"""
    rnd = random.Random(seed); cm = kp_cloth(); H = 1.5
    for i, (x, rz) in enumerate(((-0.62, 20), (0.0, -20), (0.62, 20))):
        box(x - 0.31, -0.03, 0, x + 0.31, 0.03, H, kp_c('woodd'), mat=kp_wood(), bevel=0.01, rz=rz)
        box(x - 0.26, -0.035, 0.08, x + 0.26, 0.035, H - 0.08, kp_c('purple' if i != 1 else 'crimson', 0.05, rnd), mat=cm, rz=rz)
        blob(x, -0.04 if rz > 0 else 0.04, 0.95, 0.12, kp_c('giltl', 0.04, rnd), mat=kp_gilt(), rnd=rnd, sub=1, squash=0.2, jitter=0.03).scale = (0.9, 0.25, 1.7)
        box(x - 0.2, -0.04, 0.15, x + 0.2, 0.04, 0.2, kp_c('gilt'), mat=kp_gilt(), rz=rz)
    box(-0.66, -0.03, H - 0.01, 0.66, 0.03, H + 0.05, kp_c('woodd'), mat=kp_wood())

def kp_mask_pile(seed):
    """a heap of discarded theatre masks: pale and gilt ovals, eye-holes dark, a few grinning"""
    rnd = random.Random(seed); gm = kp_gilt(); cm = mat_color('kp_mask', rough=0.6)
    for i in range(12):
        a = rnd.uniform(0, math.tau); d = rnd.uniform(0.0, 0.3); x, y = math.cos(a) * d, math.sin(a) * d * 0.8; z = 0.05 + rnd.uniform(0, 0.2) * (1 - d / 0.4)
        col = kp_c('giltl', 0.05, rnd) if i % 3 == 0 else hexcol(rnd.choice(['#d8d0be', '#c4bca8', '#e6dfcd']), 0.04, rnd)
        o = blob(x, y, z, 0.12, col, mat=gm if i % 3 == 0 else cm, rnd=rnd, sub=1, squash=0.3, jitter=0.05); o.scale = (0.8, 1.2, 0.35); o.rotation_euler = (rnd.uniform(-0.5, 0.5), rnd.uniform(-0.5, 0.5), rnd.uniform(0, 3))
        for sx in (-0.045, 0.045): blob(x + sx, y - 0.03, z + 0.05, 0.022, hexcol('#0e0c0c'), mat=cm, rnd=rnd, sub=1, squash=0.5, jitter=0.0)
    blob(0, 0.0, 0.03, 0.4, kp_c('crimson', 0.04, rnd), mat=kp_cloth(), rnd=rnd, sub=1, squash=0.1, jitter=0.25)

# ---- Hollowdeep
def hd_stalagmites(seed):
    rnd = random.Random(seed)
    blob(0, 0, 0.03, 0.5, hexcol(HPAL['rockd']), mat=hd_wet(), rnd=rnd, sub=1, squash=0.15, jitter=0.25)
    for i, (x, y, h, r) in enumerate(((0.0, 0.0, 1.35, 0.17), (0.28, 0.14, 0.8, 0.13), (-0.26, 0.1, 0.62, 0.12), (0.1, -0.28, 0.48, 0.1), (-0.12, 0.34, 0.36, 0.08))):
        hd_cone((x, y, 0.03), (x + rnd.uniform(-0.04, 0.04), y, h), r, 0.015, hexcol(rnd.choice(HPAL['rock']), 0.06, rnd), hd_wet(), seg=7)
        blob(x, y, 0.06, r * 1.15, hexcol(HPAL['moss'], 0.08, rnd), mat=hd_wet(), rnd=rnd, sub=1, squash=0.4, jitter=0.2)
    blob(0.36, -0.1, 0.02, 0.2, hexcol(HPAL['water']), mat=mat_color('hd_dw', rough=0.05, emit=0.1), rnd=rnd, sub=1, squash=0.04, jitter=0.2)

def hd_glow_crystals(seed):
    """a cluster of teal glow-crystals pushing out of a rock"""
    rnd = random.Random(seed); gl = mat_color('hd_cry', rough=0.25, emit=2.4); gd = mat_color('hd_cryd', rough=0.3, emit=1.0)
    hd_rock(0, 0, 0.1, 0.4, rnd, squash=0.5)
    for i, (x, y, h, tl) in enumerate(((0, 0, 1.0, 0.0), (0.2, 0.1, 0.7, 0.35), (-0.2, 0.06, 0.62, -0.3), (0.06, -0.2, 0.5, 0.2), (-0.12, -0.14, 0.4, -0.25), (0.28, -0.1, 0.36, 0.4))):
        col = hexcol(HPAL['fungus'] if i % 2 else '#7af0d4', 0.04, rnd)
        hd_cone((x, y, 0.18), (x + tl * 0.4, y + rnd.uniform(-0.05, 0.05), 0.18 + h), 0.1, 0.0, col, gl if i % 2 else gd, seg=6)
    for k in range(4): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.25, 0.25), 0.04, 0.05, hexcol(HPAL['fungusd']), mat=gd, rnd=rnd, sub=1, squash=0.5, jitter=0.2)

def hd_winch(seed):
    """a timber hoist over a shaft: two posts, a drum with a crank, a rope and a hanging bucket; a dark hole below"""
    rnd = random.Random(seed); wm = hd_wood(); im = hd_iron()
    blob(0, 0.0, 0.01, 0.38, hexcol('#0b0b0c'), mat=mat_color('hd_hole', rough=1.0), rnd=rnd, sub=1, squash=0.03, jitter=0.1)
    for sx in (-0.62, 0.62): hd_beam((sx, -0.3, 0), (sx, 0.0, 1.5), 0.13, 0.13, hexcol(HPAL['timber'], 0.05, rnd), wm); hd_beam((sx, 0.3, 0), (sx, 0.0, 1.5), 0.13, 0.13, hexcol(HPAL['timber'], 0.05, rnd), wm)
    hd_beam((-0.7, 0, 1.45), (0.7, 0, 1.45), 0.1, 0.1, hexcol(HPAL['timberd']), wm)
    cyl(-0.45, 0, 1.2, 1.7, 0.001, hexcol('#000'), mat=im, seg=3, axis='x') if False else None
    cyl(-0.4, 0, 1.2, 0.9, 0.17, hexcol(HPAL['timberl'], 0.05, rnd), mat=wm, seg=10, axis='x')
    hd_beam((0.5, 0, 1.2), (0.78, 0.0, 1.2), 0.04, 0.04, hexcol(HPAL['iron']), im); hd_beam((0.78, 0, 1.2), (0.78, 0.0, 0.9), 0.04, 0.04, hexcol(HPAL['iron']), im)
    hd_beam((0.0, 0.05, 1.18), (0.0, 0.05, 0.62), 0.025, 0.025, hexcol(HPAL['rope']), wm)
    cyl(0, 0.05, 0.3, 0.62, 0.15, hexcol(HPAL['timber'], 0.05, rnd), mat=wm, seg=9, r1=0.12)
    for z in (0.35, 0.55): cyl(0, 0.05, z, z + 0.03, 0.16, hexcol(HPAL['iron']), mat=im, seg=9)

def hd_miner_remains(seed):
    """a miner who did not come back: ribs, a skull in a rusted helmet, a pick, a lamp gone dark"""
    rnd = random.Random(seed); bm = mat_color('hd_bn', rough=0.75, noise=0.2); im = hd_iron()
    blob(0, 0, 0.02, 0.42, hexcol(HPAL['rockd']), mat=hd_wet(), rnd=rnd, sub=1, squash=0.1, jitter=0.25)
    for i in range(5): cx = -0.05 + i * 0.08; hd_beam((cx, -0.12, 0.08), (cx + 0.02, 0.0, 0.2), 0.03, 0.03, hexcol(HPAL['bone']), bm); hd_beam((cx + 0.02, 0.0, 0.2), (cx, 0.12, 0.08), 0.03, 0.03, hexcol(HPAL['bone']), bm)
    hd_beam((0.0, -0.02, 0.1), (0.5, 0.0, 0.07), 0.04, 0.04, hexcol(HPAL['boned']), bm); hd_beam((-0.05, 0.02, 0.1), (-0.5, 0.1, 0.07), 0.04, 0.04, hexcol(HPAL['boned']), bm)
    blob(-0.42, -0.04, 0.12, 0.11, hexcol(HPAL['bone']), mat=bm, rnd=rnd, sub=1, jitter=0.04)
    blob(-0.42, -0.04, 0.17, 0.125, hexcol('#6a4a2a'), mat=im, rnd=rnd, sub=1, squash=0.6, jitter=0.03)
    hd_beam((0.15, -0.3, 0.04), (0.55, -0.25, 0.06), 0.035, 0.035, hexcol(HPAL['timber']), hd_wood()); hd_cone((0.55, -0.25, 0.06), (0.7, -0.22, 0.1), 0.06, 0.0, hexcol(HPAL['ironl']), im, seg=4)
    cyl(0.25, 0.25, 0.02, 0.14, 0.06, hexcol(HPAL['iron']), mat=im, seg=7)

def hd_support(seed):
    """a stone-and-timber roof prop: a thick stone footing, a squared post, a cap beam and cross braces, split by the weight above"""
    rnd = random.Random(seed); wm = hd_wood()
    box(-0.34, -0.34, 0, 0.34, 0.34, 0.2, hexcol(rnd.choice(HPAL['rock']), 0.05, rnd), mat=hd_wet(), bevel=0.03)
    hd_beam((0, 0, 0.18), (0.02, 0, 1.75), 0.26, 0.26, hexcol(HPAL['timber'], 0.05, rnd), wm)
    hd_beam((-0.5, 0, 1.7), (0.5, 0, 1.78), 0.2, 0.2, hexcol(HPAL['timberd'], 0.05, rnd), wm)
    for sx in (-1, 1): hd_beam((sx * 0.5, 0, 1.55), (sx * 0.14, 0, 1.1), 0.1, 0.1, hexcol(HPAL['timberl']), wm)
    box(-0.12, -0.14, 0.7, 0.14, 0.14, 0.78, hexcol(HPAL['iron']), mat=hd_iron())
    for i in range(4): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0.08, 0.07, hexcol(HPAL['moss'], 0.08, rnd), mat=hd_wet(), rnd=rnd, sub=1, squash=0.5, jitter=0.2)
    blob(0.35, -0.2, 0.08, 0.14, hexcol(rnd.choice(HPAL['rock'])), mat=hd_wet(), rnd=rnd, sub=1, squash=0.6, jitter=0.3)

# ---- Gilt Maw
def gm_balance(seed):
    """huge brass scales of judgement: one pan heaped with coin sinks low, the other pan holds a lone skull and swings high"""
    rnd = random.Random(seed); gm = kp_goldmat()
    box(-0.3, -0.3, 0, 0.3, 0.3, 0.14, kp_c('stoned'), mat=kp_stone(), bevel=0.02)
    cyl(0, 0, 0.14, 1.75, 0.07, kp_c('giltd'), mat=gm, seg=8, r1=0.1); blob(0, 0, 1.8, 0.1, kp_c('giltl'), mat=gm, rnd=rnd, sub=1, jitter=0.02)
    hd_beam((-0.78, 0, 1.7), (0.78, 0, 1.9), 0.06, 0.06, kp_c('gilt'), gm)
    for sx, z, heavy in ((-0.78, 1.7, True), (0.78, 1.9, False)):
        pz = z - (0.95 if heavy else 0.6)
        for k in (-1, 1): hd_beam((sx, 0, z), (sx + k * 0.28, 0.0, pz + 0.04), 0.012, 0.012, kp_c('giltd'), gm); hd_beam((sx, 0, z), (sx, k * 0.28, pz + 0.04), 0.012, 0.012, kp_c('giltd'), gm)
        cyl(sx, 0, pz, pz + 0.07, 0.32, kp_c('gilt', 0.04, rnd), mat=gm, seg=14, r1=0.2)
        if heavy:
            for i in range(14): kp_coin(sx + rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2), pz + 0.07 + rnd.uniform(0.0, 0.11), 0.075, rnd)
        else: blob(sx, 0, pz + 0.17, 0.1, hexcol('#d8cfb4'), mat=mat_color('gm_sk', rough=0.7), rnd=rnd, sub=1, jitter=0.05)

def gm_serpent_statue(seed):
    """a gilt serpent coiled up a black plinth, hood flared, ruby eyes"""
    rnd = random.Random(seed); gm = kp_goldmat(); body = kp_c('gilt', 0.03, rnd)
    box(-0.42, -0.42, 0, 0.42, 0.42, 0.26, kp_c('stoned'), mat=kp_stone(), bevel=0.03); box(-0.34, -0.34, 0.26, 0.34, 0.34, 0.34, kp_c('stone'), mat=kp_stone(), bevel=0.02)
    for i in range(30):
        t = i / 29; a = t * 3.2 * math.tau * 0.5 + 0.4; R = 0.26 - t * 0.12; z = 0.4 + t * 0.95
        blob(math.cos(a) * R, math.sin(a) * R, z, 0.1 - t * 0.04, hexcol('#e2b830' if i % 4 else '#a97c1a', 0.04, rnd), mat=gm, rnd=rnd, sub=1, jitter=0.04)
    hx, hy, hz = 0.0, 0.0, 1.52
    blob(hx, hy, hz - 0.08, 0.09, body, mat=gm, rnd=rnd, sub=1, jitter=0.03)
    o = blob(hx, hy - 0.03, hz + 0.08, 0.16, kp_c('giltl'), mat=gm, rnd=rnd, sub=1, jitter=0.03); o.scale = (1.2, 0.35, 1.0)
    blob(hx, hy - 0.07, hz + 0.12, 0.08, body, mat=gm, rnd=rnd, sub=1, jitter=0.02)
    for sx in (-0.04, 0.04): blob(hx + sx, hy - 0.12, hz + 0.16, 0.018, hexcol('#c81c30'), mat=mat_color('gm_ruby', rough=0.2, emit=1.5), rnd=rnd, sub=1, jitter=0.0)

def gm_eggs(seed):
    """a serpent's nest: a ring of shed skin and bones round five mottled eggs"""
    rnd = random.Random(seed); sk = mat_color('gm_nest', rough=0.9, noise=0.3); em = mat_color('gm_egg', rough=0.45, noise=0.35)
    for i in range(22):
        a = i / 22 * math.tau; R = 0.44 + rnd.uniform(-0.04, 0.05)
        blob(math.cos(a) * R, math.sin(a) * R * 0.82, 0.07, rnd.uniform(0.07, 0.12), hexcol(rnd.choice(['#8a8450', '#a89a62', '#6b6a3c', '#cfc5a8']), 0.05, rnd), mat=sk, rnd=rnd, sub=1, squash=0.7, jitter=0.3)
    blob(0, 0, 0.04, 0.4, hexcol('#5a5230'), mat=sk, rnd=rnd, sub=1, squash=0.25, jitter=0.25)
    for x, y, c in ((0.0, 0.0, '#c8c49a'), (0.2, 0.1, '#b8b890'), (-0.18, 0.12, '#c8c49a'), (0.02, -0.2, '#d6d0a8'), (0.2, -0.16, '#b8b890')):
        o = blob(x, y, 0.2, 0.12, hexcol(c, 0.04, rnd), mat=em, rnd=rnd, sub=2, jitter=0.02); o.scale = (0.8, 0.8, 1.2)
        blob(x + 0.04, y - 0.05, 0.3, 0.03, hexcol('#e2b830'), mat=kp_goldmat(), rnd=rnd, sub=1, squash=0.5, jitter=0.1)
    cyl(-0.4, -0.3, 0.02, 0.1, 0.1, hexcol('#d9d2b6'), mat=em, seg=7)

def gm_plates(seed):
    """a toppled crate of table-gold: plates, goblets and a candlestick spilled across the floor"""
    rnd = random.Random(seed); gm = kp_goldmat(); wm = kp_wood()
    box(-0.34, -0.26, 0.0, 0.1, 0.28, 0.4, kp_c('woodd', 0.05, rnd), mat=wm, bevel=0.01, rz=14); box(-0.28, -0.2, 0.04, 0.04, 0.22, 0.42, hexcol('#1a1410'), mat=wm, rz=14)
    for i in range(7): x = 0.15 + rnd.uniform(0.0, 0.45); y = rnd.uniform(-0.4, 0.4); cyl(x, y, 0.02 + i * 0.012, 0.04 + i * 0.012, 0.13, hexcol('#e2b830', 0.06, rnd), mat=gm, seg=12, r1=0.1)
    for i in range(4):
        x, y = rnd.uniform(0.0, 0.6), rnd.uniform(-0.45, 0.45); o = cyl(x, y, 0.1, 0.1, 0.04, hexcol('#f0cf6a', 0.05, rnd), mat=gm, seg=8, axis='x', rz=rnd.uniform(0, 180))
        cyl(x, y, 0.08, 0.2, 0.045, hexcol('#f0cf6a', 0.05, rnd), mat=gm, seg=8, r1=0.065, axis='x', rz=rnd.uniform(0, 180))
    for i in range(10): kp_coin(rnd.uniform(-0.1, 0.7), rnd.uniform(-0.5, 0.5), 0.02, 0.06, rnd)
    hd_beam((0.0, 0.4, 0.04), (0.5, 0.55, 0.06), 0.035, 0.035, kp_c('gilt'), gm)

def gm_ingots(seed):
    """a stacked pyramid of gold ingots on a wooden pallet, a few spilled"""
    rnd = random.Random(seed); gm = kp_goldmat()
    box(-0.5, -0.36, 0, 0.5, 0.36, 0.08, kp_c('woodd', 0.05, rnd), mat=kp_wood(), bevel=0.01)
    for row, (n, z) in enumerate(((4, 0.08), (3, 0.2), (2, 0.32), (1, 0.44))):
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.24
            for y in (-0.14, 0.14): box(x - 0.11, y - 0.09, z, x + 0.11, y + 0.09, z + 0.1, hexcol('#e2b830' if (i + row) % 2 else '#f0cf6a', 0.05, rnd), mat=gm, bevel=0.02)
    for i in range(3): box(0.5 + i * 0.06, 0.1 - i * 0.2, 0.0, 0.7 + i * 0.06, 0.2 - i * 0.2, 0.09, hexcol('#e2b830', 0.05, rnd), mat=gm, bevel=0.02, rz=rnd.uniform(-30, 30))

# ---- Sorrowstone
def sr_tombstones(seed):
    """a huddle of leaning headstones and one broken cross, moss at the feet, dead flowers laid before"""
    rnd = random.Random(seed); sm = sr_stone()
    blob(0, 0, 0.02, 0.55, hexcol(SPAL['moss'], 0.05, rnd), mat=sr_cloth(), rnd=rnd, sub=1, squash=0.06, jitter=0.25)
    for x, y, h, tl in ((-0.4, 0.0, 0.8, 0.12), (0.0, -0.08, 0.95, -0.08), (0.4, 0.04, 0.72, 0.18)):
        o = box(x - 0.17, y - 0.05, 0, x + 0.17, y + 0.05, h - 0.1, sr_c('stone', 0.05, rnd), mat=sm, bevel=0.02, ry=tl * 40)
        blob(x, y, h - 0.1, 0.17, sr_c('stone', 0.05, rnd), mat=sm, rnd=rnd, sub=1, squash=0.55, jitter=0.03)
        box(x - 0.06, y - 0.055, h * 0.55, x + 0.06, y - 0.05, h * 0.6, sr_c('stoned'), mat=sm); box(x - 0.015, y - 0.055, h * 0.45, x + 0.015, y - 0.05, h * 0.72, sr_c('stoned'), mat=sm)
    box(0.15, 0.3, 0.0, 0.25, 0.36, 0.5, sr_c('stone'), mat=sm, bevel=0.01, ry=70); box(0.2, 0.3, 0.2, 0.46, 0.36, 0.28, sr_c('stone'), mat=sm, bevel=0.01, ry=70)
    for i in range(7): blob(rnd.uniform(-0.4, 0.4), rnd.uniform(-0.28, -0.14), 0.05, 0.04, hexcol(rnd.choice(['#6a5a68', '#8a7a5a', '#5a4a52']), 0.06, rnd), mat=sr_cloth(), rnd=rnd, sub=1, squash=0.5, jitter=0.2)

def sr_bier(seed):
    """a stone bier with a shrouded body, two cold candles at its head"""
    rnd = random.Random(seed); sm = sr_marble(); cm = sr_cloth()
    box(-0.8, -0.38, 0, 0.8, 0.38, 0.14, sr_c('marbled', 0.04, rnd), mat=sm, bevel=0.03); box(-0.72, -0.3, 0.14, 0.72, 0.3, 0.52, sr_c('marble', 0.03, rnd), mat=sm, bevel=0.03)
    box(-0.78, -0.36, 0.52, 0.78, 0.36, 0.6, sr_c('stonel', 0.04, rnd), mat=sm, bevel=0.03)
    for x0, x1, h in ((-0.6, -0.4, 0.14), (-0.42, 0.1, 0.2), (0.08, 0.6, 0.13)):
        o = blob((x0 + x1) / 2, 0, 0.6 + h * 0.4, 0.3, hexcol('#cfc8bd', 0.03, rnd), mat=cm, rnd=rnd, sub=1, squash=0.5, jitter=0.04); o.scale = ((x1 - x0) / 0.6, 0.85, h / 0.3)
    blob(-0.56, 0, 0.78, 0.13, hexcol('#cfc8bd'), mat=cm, rnd=rnd, sub=1, squash=0.9, jitter=0.03)
    for sx in (-1, 1):
        cyl(-0.88, sx * 0.22, 0.0, 0.5, 0.025, sr_c('iron'), mat=sr_iron(), seg=6); cyl(-0.88, sx * 0.22, 0.5, 0.54, 0.07, sr_c('ironl'), mat=sr_iron(), seg=8)
        cyl(-0.88, sx * 0.22, 0.54, 0.7, 0.032, sr_c('wax'), mat=sr_waxm(), seg=7); blob(-0.88, sx * 0.22, 0.74, 0.04, hexcol(SPAL['flame']), mat=sr_glow(), rnd=rnd, sub=1, squash=1.5, jitter=0.0)

def sr_ghostlamp(seed):
    """a thin wrought lamp post whose flame burns pale ghost-blue; crystal drops hang from the arm"""
    rnd = random.Random(seed); im = sr_iron(); c = sr_c('iron', 0.04, rnd)
    cyl(0, 0, 0, 0.12, 0.18, sr_c('stoned'), mat=sr_stone(), seg=8, r1=0.22)
    hd_beam((0, 0, 0.1), (0, 0, 1.85), 0.05, 0.05, c, im)
    for k in range(7): a = k / 7 * math.pi; blob(0.14 - 0.14 * math.cos(a), 0, 1.85 + 0.18 * math.sin(a), 0.03, c, mat=im, rnd=rnd, sub=1, jitter=0.05)
    hd_beam((0, 0, 1.85), (0.34, 0, 1.78), 0.04, 0.04, c, im)
    box(0.26, -0.1, 1.5, 0.42, 0.1, 1.54, c, mat=im); hd_cone((0.34, 0, 1.78), (0.34, 0, 1.9), 0.13, 0.015, c, im, seg=4)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): box(0.34 + sx * 0.08 - 0.01, sy * 0.08 - 0.01, 1.54, 0.34 + sx * 0.08 + 0.01, sy * 0.08 + 0.01, 1.78, c, mat=im)
    blob(0.34, 0, 1.64, 0.08, hexcol(SPAL['ghost']), mat=sr_ghost(), rnd=rnd, sub=1, squash=1.6, jitter=0.0)
    for i, x in enumerate((0.1, 0.2)): hd_beam((x, 0, 1.82), (x, 0, 1.6 - i * 0.12), 0.012, 0.012, sr_c('ironl'), im); blob(x, 0, 1.55 - i * 0.12, 0.03, hexcol(SPAL['gem']), mat=sr_ghost(), rnd=rnd, sub=1, jitter=0.02)

def sr_wreath(seed):
    """flat: a ring of dead flowers and a spill of petals on the floor"""
    rnd = random.Random(seed); cm = sr_cloth()
    for i in range(18):
        a = i / 18 * math.tau; R = 0.28
        blob(math.cos(a) * R, math.sin(a) * R * 0.8, 0.012, rnd.uniform(0.05, 0.08), hexcol(rnd.choice(['#5a4a52', '#7a6a52', '#4a5a44', '#8a7a8a']), 0.07, rnd), mat=cm, rnd=rnd, sub=1, squash=0.2, jitter=0.3)
    for i in range(16): blob(rnd.uniform(-0.55, 0.55), rnd.uniform(-0.4, 0.4), 0.006, rnd.uniform(0.025, 0.045), hexcol(rnd.choice(['#8a7a8a', '#a59ab0', '#6a5a62']), 0.07, rnd), mat=cm, rnd=rnd, sub=1, squash=0.1, jitter=0.3)

def sr_funeral_bell(seed):
    """a squat stone frame with a black bell hung low, a crape ribbon on the rope"""
    rnd = random.Random(seed); sm = sr_stone(); im = sr_iron()
    for sx in (-0.5, 0.5): box(sx - 0.1, -0.12, 0, sx + 0.1, 0.12, 1.6, sr_c('stone', 0.04, rnd), mat=sm, bevel=0.02)
    box(-0.62, -0.14, 1.55, 0.62, 0.14, 1.72, sr_c('stonel', 0.04, rnd), mat=sm, bevel=0.02)
    hd_beam((0, 0, 1.55), (0, 0, 1.3), 0.05, 0.05, sr_c('ironl'), im)
    hd_cone((0, 0, 0.5), (0, 0, 1.3), 0.34, 0.14, hexcol('#26282c', 0.03, rnd), im, seg=14); cyl(0, 0, 0.5, 0.56, 0.36, hexcol('#1c1d20'), mat=im, seg=14)
    blob(0, 0, 0.42, 0.06, sr_c('ironl'), mat=im, rnd=rnd, sub=1, jitter=0.02)
    hd_beam((0.0, 0.1, 1.55), (0.12, 0.18, 0.7), 0.04, 0.012, hexcol('#1a1a22'), sr_cloth())
    for i in range(3): blob(rnd.uniform(-0.25, 0.25), rnd.uniform(0.2, 0.4), 0.03, 0.06, hexcol(SPAL['bone']), mat=sr_bonem(), rnd=rnd, sub=1, squash=0.4, jitter=0.2)

# ---- Wyrmhold (no gore: no reduced-gore twins needed)
def wh_sigil(seed):
    """flat: a summoning circle burned into the floor, glowing dull red, with a pentagram and ash at the edge"""
    rnd = random.Random(seed); gl = mat_color('wh_sg', rough=0.6, emit=1.6)
    for R, w in ((0.95, 0.045), (0.78, 0.03)):
        n = 40
        for k in range(n):
            a0, a1 = k / n * math.tau, (k + 1.1) / n * math.tau
            hd_beam((math.cos(a0) * R, math.sin(a0) * R * 0.85, 0.008), (math.cos(a1) * R, math.sin(a1) * R * 0.85, 0.008), w, 0.008, hexcol('#c8321c'), gl)
    pts = [(math.cos(k * 2 / 5 * math.tau + 1.57) * 0.74, math.sin(k * 2 / 5 * math.tau + 1.57) * 0.74 * 0.85) for k in range(6)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): hd_beam((x0, y0, 0.01), (x1, y1, 0.01), 0.04, 0.008, hexcol('#e04a22'), gl)
    for k in range(10): blob(rnd.uniform(-1.0, 1.0), rnd.uniform(-0.8, 0.8), 0.006, rnd.uniform(0.04, 0.09), hexcol('#2a2420'), mat=wh_cloth(), rnd=rnd, sub=1, squash=0.08, jitter=0.3)

def wh_obelisk(seed):
    """a black stone obelisk, its runes glowing in banded red"""
    rnd = random.Random(seed); sm = wh_stone(); gl = mat_color('wh_rune', rough=0.5, emit=3.0)
    box(-0.4, -0.4, 0, 0.4, 0.4, 0.2, wh_c('stoned'), mat=sm, bevel=0.03); box(-0.32, -0.32, 0.2, 0.32, 0.32, 0.34, wh_c('stone', 0.03, rnd), mat=sm, bevel=0.02)
    hd_cone((0, 0, 0.34), (0, 0, 2.1), 0.3, 0.14, hexcol('#1e1c20', 0.03, rnd), sm, seg=4); hd_cone((0, 0, 2.1), (0, 0, 2.4), 0.14, 0.0, hexcol('#1e1c20'), sm, seg=4)
    for z in (0.7, 1.05, 1.4, 1.75):
        r = 0.3 - (z - 0.34) / 1.76 * 0.16
        for sx, sy, w, d in ((0, -1, r * 1.0, 0.012), (0, 1, r * 1.0, 0.012)): box(-w * 0.55, sy * (r * 0.72 + 0.01) - 0.01, z, w * 0.55, sy * (r * 0.72 + 0.01) + 0.01, z + 0.1, hexcol('#d83a1c'), mat=gl)
    for k in range(5): blob(math.cos(k * 1.3) * 0.5, math.sin(k * 1.3) * 0.5, 0.05, 0.08, wh_c('stoned', 0.05, rnd), mat=sm, rnd=rnd, sub=1, squash=0.6, jitter=0.3)

def wh_brand_forge(seed):
    """a low brazier-forge: glowing coals, three branding irons standing in them, a bellows, a quench trough"""
    rnd = random.Random(seed); sm = wh_stone(); im = wh_iron()
    box(-0.5, -0.4, 0, 0.5, 0.4, 0.42, wh_c('stone', 0.04, rnd), mat=sm, bevel=0.03); box(-0.4, -0.3, 0.4, 0.4, 0.3, 0.46, hexcol('#1a1414'), mat=sm)
    for i in range(14): blob(rnd.uniform(-0.34, 0.34), rnd.uniform(-0.24, 0.24), 0.5, rnd.uniform(0.04, 0.07), hexcol(rnd.choice(['#ff5a1e', '#ffa040', '#c02a10'])), mat=wh_glow(), rnd=rnd, sub=1, squash=0.8, jitter=0.2)
    for i, x in enumerate((-0.2, 0.0, 0.2)):
        hd_beam((x, 0.0, 0.5), (x + 0.04, 0.1, 1.0), 0.03, 0.03, wh_c('iron'), im); hd_beam((x + 0.04, 0.1, 1.0), (x + 0.06, 0.16, 1.18), 0.05, 0.05, wh_c('ironl'), im); blob(x + 0.06, 0.16, 1.2, 0.05, hexcol('#ff6a2a'), mat=wh_glow(), rnd=rnd, sub=1, jitter=0.02)
    hd_cone((-0.5, 0.0, 0.3), (-0.82, 0.0, 0.26), 0.12, 0.04, hexcol('#4a3424'), wh_wood(), seg=6); box(-0.62, -0.16, 0.14, -0.44, 0.16, 0.2, wh_c('woodl'), mat=wh_wood())
    box(-0.5, 0.48, 0, 0.2, 0.72, 0.26, wh_c('woodd'), mat=wh_wood(), bevel=0.01); box(-0.44, 0.52, 0.2, 0.14, 0.68, 0.27, hexcol('#1e2a30'), mat=wh_wet())

def wh_idol(seed):
    """a small basalt daemon idol on a plinth: horns, folded arms, eyes still lit"""
    rnd = random.Random(seed); sm = wh_stone(); c = hexcol('#2a2628', 0.03, rnd)
    box(-0.4, -0.4, 0, 0.4, 0.4, 0.3, wh_c('stoned'), mat=sm, bevel=0.03); box(-0.3, -0.3, 0.3, 0.3, 0.3, 0.42, wh_c('stone', 0.03, rnd), mat=sm, bevel=0.02)
    hd_cone((0, 0, 0.42), (0, 0, 1.15), 0.28, 0.2, c, sm, seg=8)                                   # body
    for sx in (-1, 1): hd_beam((sx * 0.24, 0, 1.05), (sx * 0.12, -0.2, 0.7), 0.1, 0.1, c, sm); hd_cone((sx * 0.32, 0, 1.08), (sx * 0.4, 0, 0.9), 0.1, 0.06, c, sm, seg=6)
    blob(0, -0.02, 1.35, 0.2, c, mat=sm, rnd=rnd, sub=2, jitter=0.05)
    for sx in (-1, 1): hd_cone((sx * 0.14, 0, 1.46), (sx * 0.34, 0, 1.78), 0.07, 0.0, hexcol('#1a1618'), sm, seg=5)
    blob(0, -0.17, 1.28, 0.1, c, mat=sm, rnd=rnd, sub=1, squash=0.7, jitter=0.04)
    for sx in (-0.08, 0.08): blob(sx, -0.18, 1.4, 0.03, hexcol('#ff5028'), mat=mat_color('wh_eye', rough=0.4, emit=4.0), rnd=rnd, sub=1, jitter=0.0)
    for k in range(3): blob(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.45, -0.3), 0.04, 0.05, hexcol('#c9a95a'), mat=wh_cloth(), rnd=rnd, sub=1, squash=0.4, jitter=0.2)

def wh_cauldron(seed):
    """a black iron cauldron on three legs over embers, a dark red brew simmering, a long ladle hooked on the rim"""
    rnd = random.Random(seed); im = wh_iron()
    for k in range(3):
        a = k / 3 * math.tau + 0.5; hd_beam((math.cos(a) * 0.34, math.sin(a) * 0.34, 0.0), (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.42), 0.06, 0.06, wh_c('iron'), im)
    for i in range(10): blob(rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25), 0.03, rnd.uniform(0.04, 0.06), hexcol(rnd.choice(['#ff5a1e', '#c02a10', '#ffa040'])), mat=wh_glow(), rnd=rnd, sub=1, squash=0.7, jitter=0.2)
    blob(0, 0, 0.68, 0.4, wh_c('iron', 0.03, rnd), mat=im, rnd=rnd, sub=2, squash=0.85, jitter=0.02)
    cyl(0, 0, 0.88, 0.92, 0.36, wh_c('ironl'), mat=im, seg=16, r1=0.36); cyl(0, 0, 0.9, 0.915, 0.31, hexcol('#5a0a0c'), mat=mat_color('wh_brew', rough=0.12, emit=0.5), seg=16)
    for i in range(5): blob(rnd.uniform(-0.18, 0.18), rnd.uniform(-0.18, 0.18), 0.93, rnd.uniform(0.02, 0.04), hexcol('#a01818'), mat=mat_color('wh_bub', rough=0.1, emit=0.7), rnd=rnd, sub=1, squash=0.6, jitter=0.1)
    hd_beam((0.3, 0.3, 0.9), (0.7, 0.5, 0.35), 0.03, 0.03, wh_c('woodl'), wh_wood()); blob(0.72, 0.52, 0.32, 0.07, wh_c('ironl'), mat=im, rnd=rnd, sub=1, squash=0.6, jitter=0.03)
    for sx in (-1, 1): hd_beam((sx * 0.42, 0, 0.8), (sx * 0.5, 0, 0.98), 0.05, 0.03, wh_c('ironl'), im)


# ---------------------------------------------------------------- Dungeon art pass 3: Ludo-made props (GLB in assets/art/ludo/dungeons/v3) rendered with the kit camera
LUDO_DG3 = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'art', 'ludo', 'dungeons', 'v3')
LUDO_DG4 = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'art', 'ludo', 'dungeons', 'v4')
def ludo_prop(name, height, rot=0.0, shift=(0.0, 0.0), src=None):
    """import <name>.glb, stand it on z 0 centred on the origin, scaled to `height` metres, turned `rot` degrees about z"""
    bpy.ops.import_scene.gltf(filepath=os.path.join(src or LUDO_DG3, name + '.glb'))
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in ms:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in bpy.context.scene.objects:
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    pts = [o.matrix_world @ v.co for o in ms for v in o.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    k = height / (mx.z - mn.z); c = (mn + mx) / 2; print('PROPDIM', name, round((mx.x - mn.x) * k, 2), round((mx.y - mn.y) * k, 2), height, flush=True)
    ca, sa = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    for o in ms:
        for v in o.data.vertices:
            x, y, z = (v.co.x - c.x) * k, (v.co.y - c.y) * k, (v.co.z - mn.z) * k
            v.co = Vector((x * ca - y * sa + shift[0], x * sa + y * ca + shift[1], z))
        o.data.update()

PASS2 = {
  'bell-v1': {'sb_anchor': (lambda: sb_anchor_big(909), 140, 190, 70, 160, 'prop'), 'sb_chain': (lambda: sb_chain_heap(910), 96, 64, 44, 44, 'prop')},
  'keep-v1': {'kp_rug': (lambda: kp_rug(1001), 130, 66, 65, 33, 'wall'), 'kp_chess': (lambda: kp_chess(1002), 120, 110, 60, 78, 'prop'),
              'kp_chandelier_fallen': (lambda: kp_chandelier_fallen(1003), 110, 80, 52, 48, 'prop'), 'kp_screen': (lambda: kp_screen(1004), 112, 120, 56, 92, 'prop'),
              'kp_mask_pile': (lambda: kp_mask_pile(1005), 70, 52, 35, 34, 'prop'),
              'gm_balance': (lambda: gm_balance(1201), 130, 160, 65, 130, 'prop'), 'gm_serpent_statue': (lambda: gm_serpent_statue(1202), 84, 130, 42, 98, 'prop'),
              'gm_eggs': (lambda: gm_eggs(1203), 90, 60, 45, 40, 'prop'), 'gm_plates': (lambda: gm_plates(1204), 110, 64, 44, 42, 'prop'),
              'gm_ingots': (lambda: gm_ingots(1205), 120, 90, 56, 62, 'prop')},
  'hollowdeep-v1': {'hd_stalagmites': (lambda: hd_stalagmites(1101), 90, 90, 45, 66, 'prop'), 'hd_crystals': (lambda: hd_glow_crystals(1102), 84, 84, 42, 58, 'prop'),
                    'hd_winch': (lambda: hd_winch(1103), 124, 120, 62, 92, 'prop'), 'hd_miner_remains': (lambda: hd_miner_remains(1104), 100, 56, 46, 36, 'prop'),
                    'hd_support': (lambda: hd_support(1105), 90, 120, 45, 96, 'prop')},
  'crypt-v1': {'sr_tombstones': (lambda: sr_tombstones(1301), 120, 90, 60, 64, 'prop'), 'sr_bier': (lambda: sr_bier(1302), 150, 100, 66, 80, 'prop'),
               'sr_ghostlamp': (lambda: sr_ghostlamp(1303), 90, 140, 28, 118, 'prop'), 'sr_wreath': (lambda: sr_wreath(1304), 90, 50, 45, 25, 'wall'),
               'sr_funeral_bell': (lambda: sr_funeral_bell(1305), 124, 130, 62, 106, 'prop')},
  'tithe-v1': {'wh_sigil': (lambda: wh_sigil(1401), 150, 76, 75, 38, 'wall'), 'wh_obelisk': (lambda: wh_obelisk(1402), 74, 140, 37, 112, 'prop'),
              'wh_brand_forge': (lambda: wh_brand_forge(1403), 130, 110, 60, 80, 'prop'), 'wh_idol': (lambda: wh_idol(1404), 84, 120, 42, 92, 'prop'),
              'wh_cauldron': (lambda: wh_cauldron(1405), 100, 100, 50, 76, 'prop')},
}

PASS3 = {
  'bell-v1': {'sb_altar': (lambda: ludo_prop('bell_altar', 1.7, 0), 170, 170, 85, 125, 'prop')},
  'keep-v1': {'gm_serpent_throne': (lambda: ludo_prop('gilt_throne', 1.9, 0), 130, 190, 65, 140, 'prop'),
              'kp_gilt_mirror': (lambda: ludo_prop('keep_mirror', 2.1, 0), 120, 200, 60, 150, 'prop')},
  'hollowdeep-v1': {'hd_crusher': (lambda: ludo_prop('hollow_crusher', 1.3, 0), 140, 140, 70, 100, 'prop')},
}
# Dungeon entrances (v4): one Ludo landmark per overworld mouth, 6 m wide or so, standing behind the stair tile
PASS4 = {
  'bell-v1': {'en_bell': (lambda: ludo_prop('entrance_bell', 4.6, 0, src=LUDO_DG4), 520, 440, 260, 360, 'prop')},
  'keep-v1': {'en_keep': (lambda: ludo_prop('entrance_keep', 6.0, 0, src=LUDO_DG4), 560, 520, 280, 430, 'prop'),
              'en_gilt': (lambda: ludo_prop('entrance_gilt', 3.8, 0, src=LUDO_DG4), 560, 440, 280, 340, 'prop')},
  'hollowdeep-v1': {'en_hollow': (lambda: ludo_prop('entrance_hollow', 5.2, 0, src=LUDO_DG4), 560, 460, 280, 370, 'prop')},
  'crypt-v1': {'en_sorrow': (lambda: ludo_prop('entrance_sorrow', 5.4, 0, src=LUDO_DG4), 520, 480, 260, 400, 'prop')},
  'tithe-v1': {'en_wyrm': (lambda: ludo_prop('entrance_wyrm', 5.6, 0, src=LUDO_DG4), 560, 480, 280, 400, 'prop')},
}
# ---------------------------------------------------------------- Furniture kit (furniture-v1): CRAFT-07 housing goods in every wood
# Twelve wooden pieces, each rendered in the seven woods of SF.WOODS (pine, oak, ash, yew, heartwood, bloodwood, frostwood): ids
# fw_<piece>_<wood>. One facing each; the game mirrors it for the second (src/furniture.js B()). Helpers prefixed fw_; no Ludo, no masks.
# docs/design/FURNITURE.md "CRAFT-07" says which SF.FURN pieces take which painting.
FW_WOODS = {'pine': '#e8c47c', 'oak': '#855426', 'ash': '#c4c2b4', 'yew': '#c25f24', 'heartwood': '#8c52c4', 'bloodwood': '#74121e', 'frostwood': '#8fd0f8'}
# grain per wood: (ring lines per metre across the grain, how dark the lines go, knot speckle)
FW_GRAIN = {'pine': (16, .62, .10), 'oak': (30, .55, .22), 'ash': (22, .68, .08), 'yew': (34, .52, .16), 'heartwood': (20, .60, .12), 'bloodwood': (24, .55, .14), 'frostwood': (14, .72, .06)}
def fw_shade(h, k):
    h = h.lstrip('#'); c = [min(255, max(0, int(int(h[i:i + 2], 16) * k))) for i in (0, 2, 4)]; return '#%02x%02x%02x' % tuple(c)
def fw_mat(wood, axis):
    '''wood with its grain running along `axis`: a Ludo texture when one is in furniture-v1/ludo/tex_<wood>.webp, else procedural
    stripes. The grain only darkens and lightens the object's colour, so every wood keeps its own hue.'''
    key = ('fwgrain', wood, axis)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('fw_%s_%s' % (wood, axis)); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']; bs.inputs['Roughness'].default_value = 0.8
    lines, dark, knot = FW_GRAIN[wood]; ai = 'xyz'.index(axis)
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); L.new(tc.outputs['Object'], mp.inputs['Vector'])
    path = os.path.join(TEXDIR, 'furniture-v1', 'ludo', 'tex_%s.webp' % wood)
    mr = N.new('ShaderNodeMapRange'); mr.clamp = True
    if os.path.exists(path):   # the picture's grain runs vertically: turn it along the board
        mp.inputs['Rotation'].default_value = {'x': (0, math.radians(90), 0), 'y': (math.radians(90), 0, 0), 'z': (0, 0, 0)}[axis]
        im = N.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(path, check_existing=True); im.projection = 'BOX'; im.projection_blend = 0.1
        bw = N.new('ShaderNodeRGBToBW'); L.new(mp.outputs['Vector'], im.inputs['Vector']); L.new(im.outputs['Color'], bw.inputs['Color']); L.new(bw.outputs['Val'], mr.inputs['Value'])
        v = [x for x in im.image.pixels[::4 * 97]]; mean = max(.05, sum(v) / len(v))
        mr.inputs['From Min'].default_value = mean * .45; mr.inputs['From Max'].default_value = mean * 1.55; mr.inputs['To Min'].default_value = dark; mr.inputs['To Max'].default_value = 1.3
    else:
        sc = [lines, lines, lines]; sc[ai] = lines * .06; mp.inputs['Scale'].default_value = sc
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 2; nz.inputs['Distortion'].default_value = knot * 4
        L.new(mp.outputs['Vector'], nz.inputs['Vector']); L.new(nz.outputs['Fac'], mr.inputs['Value'])
        mr.inputs['From Min'].default_value = .38; mr.inputs['From Max'].default_value = .62; mr.inputs['To Min'].default_value = dark; mr.inputs['To Max'].default_value = 1.25
    oi = N.new('ShaderNodeObjectInfo'); cr = N.new('ShaderNodeCombineColor'); mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    for i in range(3): L.new(mr.outputs['Result'], cr.inputs[i])
    L.new(oi.outputs['Color'], mix.inputs['A']); L.new(cr.outputs['Color'], mix.inputs['B']); L.new(mix.outputs['Result'], bs.inputs['Base Color'])
    MATS[key] = m; return m
def fw_iron(): return mat_color('fw_iron', rough=0.55, noise=0.25)
def fw_cloth(): return mat_color('fw_cloth', rough=0.95, noise=0.3)
class FW:
    def __init__(s, wood, seed):
        s.rnd = random.Random(seed); s.wood = wood; s.base = FW_WOODS[wood]
    def col(s, k=1.0): return hexcol(fw_shade(s.base, k), 0.05, s.rnd)
    def grain(s, dx, dy, dz): return fw_mat(s.wood, 'xyz'[max(range(3), key=lambda i: (dx, dy, dz)[i])])
    def w(s, x0, y0, z0, x1, y1, z1, k=1.0, bevel=0.012, **kw): return box(x0, y0, z0, x1, y1, z1, s.col(k), mat=s.grain(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), bevel=bevel, **kw)
    def iron(s, x0, y0, z0, x1, y1, z1, **kw): return box(x0, y0, z0, x1, y1, z1, hexcol('#2c2a2a'), mat=fw_iron(), **kw)
    def cloth(s, x0, y0, z0, x1, y1, z1, col, **kw): return box(x0, y0, z0, x1, y1, z1, hexcol(col, 0.05, s.rnd), mat=fw_cloth(), bevel=0.02, **kw)
    def post(s, x, y, z0, z1, r=0.035, k=0.85): return cyl(x, y, z0, z1, r, s.col(k), mat=fw_mat(s.wood, 'z'), seg=8)
    def rod(s, axis, x, y, z, length, r, k=0.9): return cyl(x, y, z, z + length, r, s.col(k), mat=fw_mat(s.wood, axis), seg=8, axis=axis)   # centred at (x, y, z), along x or y

def fw_cabinet(wood, seed, w, d, h, doors, press=False):
    """a tall carcase on feet with a cornice and a plinth; doors with iron pulls (a wardrobe), or open linen shelves (a press)"""
    f = FW(wood, seed); hx, hy = w / 2, d / 2
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * (hx - .05) - .04, sy * (hy - .05) - .04, 0, sx * (hx - .05) + .04, sy * (hy - .05) + .04, .1, .75)
    f.w(-hx, -hy, .1, hx, hy, h - .08, .95, 0.01); f.w(-hx - .03, -hy - .03, h - .08, hx + .03, hy + .03, h, 1.1); f.w(-hx - .02, -hy - .02, .1, hx + .02, hy + .02, .16, .8)
    if press:
        for i in range(3):
            z = .26 + i * (h - .5) / 3; f.w(-hx + .04, hy - .02, z, hx - .04, hy + .005, z + .03, 1.12)
            f.cloth(-hx + .08, hy - .17, z + .03, hx - .08, hy - .03, z + .14 + f.rnd.random() * .05, ['#d8d0b8', '#b9c4d8', '#c8b9a0'][i])
    else:
        step = w / doors
        for i in range(doors):
            x0 = -hx + i * step + .02; f.w(x0, hy, .22, x0 + step - .04, hy + .025, h - .14, 1.08)
            f.w(x0 + .06, hy + .025, .3, x0 + step - .1, hy + .035, h - .22, .9, 0)
            px = x0 + (step - .04 if i % 2 == 0 else 0) + (-.05 if i % 2 == 0 else .05); f.iron(px - .012, hy + .03, h * .5 - .04, px + .012, hy + .05, h * .5 + .04)
    return f

def fw_wardrobe(wood): fw_cabinet(wood, 71, .92, .52, 1.92, 2)
def fw_linen_press(wood): fw_cabinet(wood, 72, .84, .5, 1.5, 2, press=True)
def fw_dresser(wood):
    f = FW(wood, 73)
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * .4 - .04, sy * .2 - .04, 0, sx * .4 + .04, sy * .2 + .04, .12, .75)
    f.w(-.46, -.25, .12, .46, .25, .92, .95, .01); f.w(-.5, -.28, .92, .5, .28, .98, 1.1)
    for i in range(3):
        z = .16 + i * .25; f.w(-.42, .25, z, .42, .27, z + .22, 1.06, 0); f.iron(-.04, .27, z + .09, .04, .295, z + .13)
    return f
def fw_trestle(wood):
    f = FW(wood, 74); f.w(-.9, -.36, .72, .9, .36, .78, 1.1)
    for sx in (-.62, .62):
        f.w(sx - .04, -.3, 0, sx + .04, .3, .06, .8); f.w(sx - .035, -.035, .06, sx + .035, .035, .72, .85)
    f.w(-.62, -.02, .3, .62, .02, .34, .8)
    return f
def fw_armchair(wood):
    f = FW(wood, 75)
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * .26 - .035, sy * .26 - .035, 0, sx * .26 + .035, sy * .26 + .035, .26, .8)
    f.w(-.3, -.3, .26, .3, .3, .32, 1.0); f.cloth(-.27, -.27, .32, .27, .27, .42, '#8a2f2a')
    f.w(-.3, -.32, .32, .3, -.26, .96, 1.0); f.cloth(-.25, -.26, .46, .25, -.18, .9, '#8a2f2a')
    for sx in (-1, 1): f.w(sx * .3 - .03 - (0 if sx > 0 else .0), -.3, .32, sx * .3 + .03, .3, .56, .95); f.w(sx * .3 - .04, -.3, .56, sx * .3 + .04, .3, .6, 1.1)
    return f
def fw_weapon_rack(wood):
    f = FW(wood, 76)
    for sx in (-1, 1): f.w(sx * .52 - .04, -.12, 0, sx * .52 + .04, .12, 1.5, .85); f.w(sx * .52 - .04, -.2, 0, sx * .52 + .04, .2, .05, .8)
    f.w(-.5, -.03, .5, .5, .03, .56, 1.0); f.w(-.5, -.03, 1.1, .5, .03, 1.16, 1.0)
    for i, x in enumerate((-.32, -.05, .22)):
        f.iron(x - .015, -.015, .56, x + .015, .015, 1.28); f.iron(x - .07, -.02, 1.28, x + .07, .02, 1.3); f.w(x - .02, -.02, 1.3, x + .02, .02, 1.42, .7)
    return f
def fw_notice_board(wood):
    f = FW(wood, 77)
    for sx in (-1, 1): f.w(sx * .55 - .04, -.04, 0, sx * .55 + .04, .04, 1.7, .85)
    f.w(-.6, -.05, 1.0, .6, .05, 1.62, 1.0); f.w(-.54, .05, 1.06, .54, .06, 1.56, .78, 0)
    for i, (x, z) in enumerate(((-.36, 1.3), (-.04, 1.18), (.3, 1.34), (.22, 1.14))):
        f.cloth(x - .1, .06, z - .08, x + .1, .075, z + .1, ['#e8dcc0', '#d9ca9e', '#cfd8c0', '#e0c8b0'][i])
    f.w(-.64, -.06, 1.62, .64, .06, 1.68, 1.12)
    return f
def fw_signpost(wood):
    f = FW(wood, 78); f.w(-.05, -.05, 0, .05, .05, 1.9, .85); f.w(.05, -.03, 1.35, .85, .03, 1.75, 1.05); f.w(.05, -.035, 1.7, .85, .035, 1.75, 1.18)
    f.iron(.06, -.045, 1.5, .1, .045, 1.56); f.iron(.78, -.045, 1.5, .82, .045, 1.56)
    return f
def fw_planter(wood):
    f = FW(wood, 79); f.w(-.5, -.25, .02, .5, .25, .4, 1.0); f.w(-.46, -.21, .36, .46, .21, .42, .45, 0)
    for i in range(7):
        x = -.4 + i * .135; blob(x, f.rnd.uniform(-.1, .1), .5, .1, hexcol(['#5d8c58', '#7ba05a', '#c8745a', '#e0b84a'][i % 4], .08, f.rnd), rnd=f.rnd, sub=1, squash=1.0, jitter=.2)
    return f
def fw_trough(wood):
    f = FW(wood, 80)
    for sx in (-1, 1): f.w(sx * .75 - .05, -.2, 0, sx * .75 + .05, .2, .42, .8)
    f.w(-.8, -.25, .26, .8, .25, .32, .9); f.w(-.8, -.26, .3, .8, -.2, .5, 1.0); f.w(-.8, .2, .3, .8, .26, .5, 1.0); f.w(-.8, -.25, .3, -.74, .25, .5, 1.0); f.w(.74, -.25, .3, .8, .25, .5, 1.0)
    box(-.74, -.2, .44, .74, .2, .45, hexcol('#4a7f92'), mat=mat_color('fw_water', rough=0.2))
    return f
def fw_firewood(wood):
    f = FW(wood, 81)
    for row in range(4):
        n = 5 - row
        for i in range(n):
            x = (i - (n - 1) / 2) * .17; cyl(x, 0, .09 + row * .15, .09 + row * .15 + .8, .075, hexcol(fw_shade(f.base, .7 + .1 * f.rnd.random()), .05, f.rnd), mat=fw_mat(f.wood, 'y'), seg=8, axis='y')   # logs along y, .8 m long
    f.w(-.55, -.45, 0, -.5, .45, .55, .8); f.w(.5, -.45, 0, .55, .45, .55, .8)
    return f
def fw_stall(wood):
    f = FW(wood, 82); f.w(-.8, -.35, .62, .8, .35, .72, 1.05); f.w(-.76, -.3, 0, .76, .3, .62, .9, .01)
    for sx in (-1, 1): f.post(sx * .78, -.32, .72, 2.0)
    f.cloth(-.84, -.4, 1.9, .84, .45, 1.98, '#b8433a'); f.cloth(-.84, .42, 1.78, .84, .5, 1.92, '#e8dcc0')
    return f
def fw_bookcase_tall(wood):
    f = FW(wood, 83); f.w(-.45, -.18, 0, .45, .18, 1.7, .95, .01)
    for i in range(5):
        z = .12 + i * .33; f.w(-.4, -.16, z, .4, .2, z + .03, 1.1)
        x = -.38
        while x < .34:
            w = .05 + f.rnd.random() * .05; h = .17 + f.rnd.random() * .1
            f.cloth(x, -.12, z + .03, x + w, .12, z + .03 + h, ['#6a2f2a', '#2f4a6a', '#3f5a34', '#7a5a2a', '#4a3a5a'][f.rnd.randrange(5)]); x += w + .005
    return f
# ---- the pieces that borrowed a town painting until now
def fw_ring(cx, z, r, t, col, mat, n=16, y=0.0):
    '''a ring standing in the x-z plane, made of n short blocks'''
    for i in range(n):
        a = i * 2 * math.pi / n; px, pz = cx + math.cos(a) * r, z + math.sin(a) * r
        box(px - t, y - t, pz - r * math.pi / n * 1.15, px + t, y + t, pz + r * math.pi / n * 1.15, col, mat=mat, ry=-math.degrees(a))
def fw_wheel(f, cx, z, r, y=0.0, spokes=8):
    fw_ring(cx, z, r, .035, f.col(.9), fw_mat(f.wood, 'x'), 20, y)
    for i in range(spokes):
        a = i * math.pi * 2 / spokes; f.w(cx, y - .015, z - .018, cx + r, y + .015, z + .018, .8, 0, ry=-math.degrees(a), pivot=(cx, y, z))
    cyl(cx, y - .06, z, z + .12, .07, hexcol('#2c2a2a'), mat=fw_iron(), axis='y')
def fw_bench(wood):
    f = FW(wood, 101)
    for i in range(3): f.w(-.7, -.2 + i * .14, .42, .7, -.08 + i * .14, .47, 1.1 - i * .06)
    for sx in (-1, 1):
        f.w(sx * .6 - .045, -.2, 0, sx * .6 + .045, -.12, .92, .85); f.w(sx * .6 - .045, .14, 0, sx * .6 + .045, .22, .62, .85); f.w(sx * .6 - .05, -.18, .6, sx * .6 + .05, .24, .65, 1.05)
    for z in (.62, .78): f.w(-.66, -.2, z, .66, -.16, z + .11, 1.0)
    return f
def fw_high_seat(wood):
    f = FW(wood, 102); f.w(-.4, -.36, 0, .4, .36, .1, .7)
    f.w(-.32, -.28, .1, .32, .3, .5, .9); f.cloth(-.27, -.22, .5, .27, .27, .57, '#7a2430')
    f.w(-.34, -.34, .1, .34, -.26, 1.65, 1.0); f.cloth(-.22, -.27, .65, .22, -.24, 1.4, '#7a2430')
    for sx in (-1, 1):
        f.w(sx * .34 - .06, -.3, .5, sx * .34 + .06, .3, .74, .9); f.w(sx * .34 - .07, -.32, .74, sx * .34 + .07, .32, .8, 1.15); f.post(sx * .34, -.3, 1.65, 1.86, .05, 1.0)
        blob(sx * .34, -.3, 1.9, .065, hexcol('#c9a23c'), rnd=f.rnd, sub=2, jitter=0)
    f.w(-.3, -.33, 1.65, .3, -.27, 1.78, 1.15)
    return f
def fw_apothecary(wood):
    f = FW(wood, 103); f.w(-.5, -.18, 0, .5, -.13, 1.7, .7, 0)
    for sx in (-1, 1): f.w(sx * .5 - .04, -.18, 0, sx * .5 + .04, .18, 1.72, .95)
    for i, z in enumerate((.55, .93, 1.31)):
        f.w(-.48, -.16, z, .48, .18, z + .035, 1.1)
        for j in range(5):
            x = -.36 + j * .18; c = ['#4f8a5a', '#9a4a8a', '#c8803a', '#4a6aa8', '#b8433a'][(i * 2 + j) % 5]
            cyl(x, .03, z + .035, z + .17 + .05 * f.rnd.random(), .055, hexcol(c, .08, f.rnd), mat=mat_color('fw_glass', rough=0.25)); cyl(x, .03, z + .2, z + .26, .025, hexcol('#8a6a48'))
    f.w(-.46, -.16, .04, .46, .17, .52, .9)
    for i in range(3):
        for j in range(2):
            x = -.44 + i * .3; z = .08 + j * .22; f.w(x, .17, z, x + .27, .19, z + .19, 1.08, 0); f.iron(x + .11, .19, z + .08, x + .16, .21, z + .11)
    f.w(-.56, -.2, 1.7, .56, .2, 1.78, 1.15)
    return f
def fw_strongbox(wood):
    f = FW(wood, 104); f.w(-.45, -.28, .04, .45, .28, .44, .95); f.w(-.46, -.29, .44, .46, .29, .56, 1.08, .06)
    for x in (-.44, -.16, .16, .4): f.iron(x, -.3, .03, x + .04, .3, .57)
    for sx in (-1, 1):
        for sy in (-1, 1): f.iron(sx * .42 - .05, sy * .25 - .05, 0, sx * .42 + .05, sy * .25 + .05, .06)
    f.iron(-.07, .29, .32, .07, .33, .46); box(-.025, .33, .35, .025, .34, .41, hexcol('#c9a23c'))
    return f
def fw_cask_rack(wood):
    f = FW(wood, 105)
    for sx in (-1, 0, 1):
        for sy in (-1, 1): f.w(sx * .78 - .035, sy * .26 - .035, 0, sx * .78 + .035, sy * .26 + .035, 1.2, .8)
    for z in (.12, .72):
        for sy in (-1, 1): f.w(-.8, sy * .26 - .025, z, .8, sy * .26 + .025, z + .06, .9)
        for x in (-.4, .4):
            f.rod('y', x, -.3, z + .29, .6, .23, 1.0)
            for y in (-.22, -.05, .12): cyl(x, y + .02, z + .29, z + .29 + .05, .238, hexcol('#2c2a2a'), mat=fw_iron(), axis='y', seg=12)
            cyl(x, .29, z + .2, z + .2 + .07, .03, hexcol('#c9a23c'), axis='y')
    return f
def fw_fish_crates(wood):
    f = FW(wood, 106)
    for bx, by, bz in ((-.34, 0, 0), (.34, .02, 0), (0, -.01, .3)):
        for sy in (-1, 1):
            for z in (.02, .15): f.w(bx - .3, by + sy * .22 - .015, bz + z, bx + .3, by + sy * .22 + .015, bz + z + .1, 1.0)
        for sx in (-1, 1): f.w(bx + sx * .29 - .025, by - .23, bz, bx + sx * .29 + .025, by + .23, bz + .27, .8)
        f.w(bx - .28, by - .2, bz, bx + .28, by + .2, bz + .03, .7)
    for i in range(7):
        x = -.2 + f.rnd.random() * .4; y = -.14 + f.rnd.random() * .28
        o = blob(x, y, .56 + f.rnd.random() * .03, .075, hexcol(['#a8bcc8', '#8aa0b4', '#c2ccd4'][i % 3]), mat=mat_color('fw_fish', rough=0.35), rnd=f.rnd, sub=2, squash=.45, jitter=.08)
        box(x + .07, y - .03, .545, x + .12, y + .03, .575, hexcol('#7c90a4'))
    return f
def fw_handcart(wood):
    f = FW(wood, 107); f.w(-.55, -.3, .44, .5, .3, .5, .9)
    for sy in (-1, 1):
        f.w(-.55, sy * .3 - .025, .5, .5, sy * .3 + .025, .72, 1.05); fw_wheel(f, -.05, .3, .3, sy * .37)
        f.w(.5, sy * .24 - .025, .45, 1.1, sy * .24 + .025, .5, .85)
    for x in (-.55, .46): f.w(x, -.3, .5, x + .04, .3, .72, 1.0)
    f.w(.44, -.05, 0, .5, .05, .46, .8)
    return f
def fw_polearm_rack(wood):
    f = FW(wood, 108)
    for sx in (-1, 1): f.w(sx * .6 - .045, -.14, 0, sx * .6 + .045, .14, .08, .8); f.w(sx * .6 - .04, -.05, 0, sx * .6 + .04, .05, 1.25, .85)
    for z in (.3, 1.18): f.w(-.6, -.04, z, .6, .04, z + .08, 1.05)
    for i, x in enumerate((-.4, -.13, .14, .41)):
        f.post(x, .07, .05, 1.95, .022, .75); f.iron(x - .018, .055, 1.95, x + .018, .085, 2.18)
        if i % 2 == 0: f.iron(x, .06, 1.82, x + .13, .08, 1.99)
    return f
def fw_bow_rack(wood):
    f = FW(wood, 109); f.w(-.56, -.16, 0, .56, .16, .08, .8)
    for sx in (-1, 1): f.w(sx * .52 - .035, -.05, 0, sx * .52 + .035, .05, 1.45, .85)
    f.w(-.54, -.05, 1.32, .54, .05, 1.42, 1.1)
    for x in (-.32, 0, .32):
        for i in range(9):
            t = i / 8; z = .12 + t * 1.2; dx = math.sin(t * math.pi) * .11
            f.w(x + dx - .018, .05, z, x + dx + .018, .085, z + .17, .65, 0)
        box(x - .004, .06, .16, x + .004, .07, 1.44, hexcol('#e8e0c8'))
    return f
def fw_shield_display(wood):
    f = FW(wood, 110)
    for sx in (-1, 1): f.w(sx * .56 - .04, -.14, 0, sx * .56 + .04, .14, .07, .8); f.w(sx * .56 - .035, -.04, 0, sx * .56 + .035, .04, 1.35, .85)
    f.w(-.56, -.04, .5, .56, .02, 1.3, .9, 0)
    for i, (x, c) in enumerate(((-.3, '#9a3030'), (.26, '#2f4a80'))):
        cyl(x, .02, .9, .9 + .06, .25, hexcol(c, .05, f.rnd), mat=fw_cloth(), axis='y', seg=14); cyl(x, .08, .9, .9 + .04, .07, hexcol('#b8b4a8'), mat=fw_iron(), axis='y')
        fw_ring(x, .9, .25, .02, hexcol('#8a8680'), fw_iron(), 18, .07)
    f.w(-.62, -.06, 1.35, .62, .06, 1.43, 1.12)
    return f
def fw_armour_stand(wood):
    f = FW(wood, 111)
    f.w(-.3, -.05, 0, .3, .05, .07, .8); f.w(-.05, -.3, 0, .05, .3, .07, .8); f.post(0, 0, .05, 1.62, .045)
    f.w(-.38, -.05, 1.36, .38, .05, 1.44, 1.0)
    f.cloth(-.24, -.14, .86, .24, .15, 1.36, '#8a6038'); f.cloth(-.2, -.12, .66, .2, .13, .86, '#6e4a2a'); f.iron(-.25, -.15, .84, .25, .16, .9)
    for sx in (-1, 1): f.cloth(sx * .31 - .09, -.11, 1.26, sx * .31 + .09, .12, 1.46, '#77502e')
    blob(0, 0, 1.7, .15, hexcol('#8c8c92'), mat=fw_iron(), rnd=f.rnd, sub=2, squash=1.05, jitter=0)
    return f
def fw_jewel_table(wood):
    f = FW(wood, 112); f.w(-.55, -.34, .68, .55, .34, .75, 1.08)
    for sx in (-1, 1):
        for sy in (-1, 1): f.post(sx * .46, sy * .25, 0, .68, .04)
    f.cloth(-.48, -.29, .75, .48, .29, .77, '#4a2a5a'); f.cloth(-.48, .34, .5, .48, .36, .76, '#4a2a5a')
    for i in range(9):
        x = -.38 + (i % 5) * .19; y = -.14 + (i // 5) * .26
        blob(x, y, .8, .035, hexcol(['#d8b038', '#c03048', '#3878c0', '#40a060', '#d8d8e0'][i % 5]), mat=mat_color('fw_gem', rough=0.15), rnd=f.rnd, sub=1, jitter=0)
    return f
def fw_instrument_stand(wood):
    f = FW(wood, 113); f.w(-.45, -.18, 0, .45, .18, .07, .8)
    for sx in (-1, 1): f.post(sx * .4, -.08, .05, 1.2, .035)
    f.w(-.42, -.1, 1.12, .42, -.05, 1.18, 1.05)
    cyl(-.16, -.02, .45, .45 + .12, .19, hexcol('#b5793c', .05, f.rnd), mat=fw_mat('oak', 'z'), axis='y', seg=14); cyl(-.16, .1, .47, .47 + .012, .055, hexcol('#1c120a'), axis='y')
    f.w(-.19, .02, .6, -.13, .07, 1.1, .6); f.w(-.21, .01, 1.1, -.11, .07, 1.22, .75)
    for i in range(6): box(.08 + i * .05, -.01, .62 + i * .04, .11 + i * .05, .03, 1.14, hexcol('#c8a868'))
    f.w(.04, -.02, 1.1, .42, .04, 1.16, .9)
    return f
def fw_butcher_block(wood):
    f = FW(wood, 114)
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * .3 - .06, sy * .24 - .06, 0, sx * .3 + .06, sy * .24 + .06, .52, .75)
    for i in range(4): f.w(-.42 + i * .21, -.35, .52, -.215 + i * .21, .35, .8, 1.15 - .08 * (i % 2), .008)
    f.iron(-.06, -.04, .8, .2, -.015, .97); f.w(.2, -.045, .9, .36, -.01, .95, .6)
    blob(-.22, .1, .84, .1, hexcol('#a83c38'), rnd=f.rnd, sub=2, squash=.45, jitter=.25)
    return f
def fw_hanging_sign(wood):
    f = FW(wood, 115); f.w(-.45, -.05, 0, -.35, .05, 2.0, .85); f.w(-.4, -.04, 1.86, .5, .04, 1.95, .9)
    f.w(-.36, -.025, 1.5, -.02, .025, 1.55, .7, 0, ry=38, pivot=(-.36, 0, 1.62))
    for x in (-.14, .4): f.iron(x - .008, -.008, 1.66, x + .008, .008, 1.86)
    f.w(-.22, -.035, 1.22, .48, .035, 1.66, 1.1); f.w(-.17, .035, 1.27, .43, .045, 1.61, .85, 0); cyl(.13, .045, 1.44, 1.44 + .015, .1, hexcol('#c9a23c'), axis='y', seg=12)
    return f
def fw_flowerpots(wood):
    f = FW(wood, 116)
    for k, (cx, cy, h, r) in enumerate(((-.24, -.08, .34, .17), (.18, -.12, .26, .14), (.08, .2, .2, .12))):
        for i in range(10):
            a = i * math.pi / 5; px, py = cx + math.cos(a) * r, cy + math.sin(a) * r
            f.w(px - .012, py - r * .34, 0, px + .012, py + r * .34, h, 1.0 - .1 * (i % 2), 0, rz=math.degrees(a))
        cyl(cx, cy, h * .12, h * .2, r * 1.05, hexcol('#2c2a2a'), mat=fw_iron()); cyl(cx, cy, h * .7, h * .78, r * 1.05, hexcol('#2c2a2a'), mat=fw_iron()); cyl(cx, cy, 0, h * .92, r * .9, hexcol('#3a281a'))
        for i in range(6):
            blob(cx + f.rnd.uniform(-r, r) * .6, cy + f.rnd.uniform(-r, r) * .6, h + .04 + f.rnd.random() * .09, r * .38, hexcol(['#4f8a4c', '#6f9a50', ['#d86a5a', '#e8c048', '#8a70c8'][k]][i % 3], .08, f.rnd), rnd=f.rnd, sub=1, jitter=.2)
    return f
def fw_herb_rack(wood):
    f = FW(wood, 117)
    for sx in (-1, 1): f.w(sx * .55 - .035, -.2, 0, sx * .55 + .035, .2, .06, .8); f.w(sx * .55 - .03, -.03, 0, sx * .55 + .03, .03, 1.55, .85)
    for z in (.95, 1.48): f.w(-.6, -.025, z, .6, .025, z + .05, 1.05)
    for z in (.95, 1.48):
        for i in range(6):
            x = -.42 + i * .17; c = ['#6f8a48', '#8a9a58', '#a08a50', '#7a6a9a', '#5a7a48'][(i + int(z * 3)) % 5]
            box(x - .006, -.006, z - .1, x + .006, .006, z, hexcol('#8a7050'))
            for j in range(3): blob(x, 0, z - .14 - j * .07, .055 - j * .008, hexcol(c, .1, f.rnd), rnd=f.rnd, sub=1, squash=1.4, jitter=.3)
    return f
def fw_hide_frame(wood):
    f = FW(wood, 118)
    for sx in (-1, 1): f.w(sx * .55 - .035, -.035, 0, sx * .55 + .035, .035, 1.55, .85); f.w(sx * .55 - .03, -.3, 0, sx * .55 + .03, .3, .05, .8)
    for z in (.3, 1.42): f.w(-.62, -.03, z, .62, .03, z + .07, 1.0)
    f.cloth(-.36, -.012, .55, .36, .012, 1.24, '#b08a60'); f.cloth(-.44, -.018, 1.0, .44, .018, 1.2, '#b08a60'); f.cloth(-.42, -.022, .55, .42, .022, .7, '#a88058')
    for x, z in ((-.46, 1.33), (.46, 1.33), (-.46, .46), (.46, .46)):
        ang = math.degrees(math.atan2((1.42 if z > 1 else .37) - z, (.53 if x > 0 else -.53) - x))
        box(x - .11, -.006, z - .006, x + .11, .006, z + .006, hexcol('#e0d4b0'), ry=-ang)
    return f
def fw_hitching_rail(wood):
    f = FW(wood, 119)
    for x in (-.75, 0, .75): f.post(x, 0, 0, .85, .06)
    f.rod('x', 0, 0, .86, 1.7, .055, 1.05)
    fw_ring(.38, .73, .08, .012, hexcol('#3a3836'), fw_iron(), 12, .06)
    return f
def fw_cart_wheel(wood):
    f = FW(wood, 120); fw_wheel(f, 0, .55, .52, 0, 12); fw_ring(0, .55, .56, .02, hexcol('#2c2a2a'), fw_iron(), 24)
    f.w(-.2, -.12, 0, .2, .02, .06, .7)
    return f
def fw_dummy(wood):
    f = FW(wood, 121)
    f.w(-.36, -.06, 0, .36, .06, .08, .8); f.w(-.06, -.36, 0, .06, .36, .08, .8); f.post(0, 0, .05, 1.05, .06)
    f.rod('x', 0, 0, 1.28, 1.1, .045, .9)
    f.cloth(-.2, -.15, .85, .2, .16, 1.45, '#b89a68'); f.cloth(-.21, -.16, 1.05, .21, .17, 1.1, '#6e4a2a')
    blob(0, 0, 1.63, .15, hexcol('#c8ac78'), mat=fw_cloth(), rnd=f.rnd, sub=2, jitter=.06)
    cyl(0, .16, 1.22, 1.22 + .015, .09, hexcol('#a83c38'), mat=fw_cloth(), axis='y')
    return f
def fw_spinwheel(wood):
    f = FW(wood, 122); f.w(-.62, -.16, .36, .6, .16, .43, .95)
    for x, y in ((-.55, -.12), (-.55, .12), (.52, 0)): f.post(x, y, 0, .38, .035)
    for sx in (-.38, -.08): f.post(sx, 0, .42, .8, .03)
    fw_wheel(f, -.23, .8, .36, .05, 10)
    f.post(.4, 0, .42, .82, .03); f.rod('x', .5, 0, .84, .34, .025, .8); cyl(.48, 0, .79, .89, .05, hexcol('#e8e0cc'), mat=fw_cloth())
    box(.02, -.004, .97, .46, .004, .98, hexcol('#e8e0cc'), ry=14)
    return f
def fw_loom(wood):
    f = FW(wood, 123)
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * .6 - .045, sy * .34 - .045, 0, sx * .6 + .045, sy * .34 + .045, 1.5 if sy < 0 else .8, .85)
        f.w(sx * .6 - .035, -.34, .28, sx * .6 + .035, .34, .34, .9)
    f.w(-.66, -.39, 1.48, .66, -.29, 1.57, 1.1); f.w(-.64, .3, .76, .64, .4, .84, 1.1)
    for i in range(19):
        x = -.5 + i * .055; box(x - .006, -.34, .84, x + .006, -.33, 1.48, hexcol('#e8e0cc'))
        box(x - .006, -.34, .82, x + .006, .34, .835, hexcol('#e8e0cc'))
    f.cloth(-.52, .0, .835, .52, .34, .86, '#3a6a8a'); f.cloth(-.52, .12, .86, .52, .18, .868, '#c8a050'); f.rod('x', 0, -.12, 1.12, 1.2, .025, .8)
    return f
# ---- the older pieces, so that they too are drawn in the wood they are made of
def fw_legs(f, hx, hy, h, t=.035, k=.8):
    for sx in (-1, 1):
        for sy in (-1, 1): f.w(sx * hx - t, sy * hy - t, 0, sx * hx + t, sy * hy + t, h, k)
def fw_table_of(f, w, d, h, rail=True):
    fw_legs(f, w / 2 - .08, d / 2 - .07, h - .06, .045)
    n = max(2, int(d / .17))
    for i in range(n): f.w(-w / 2, -d / 2 + i * d / n + .003, h - .06, w / 2, -d / 2 + (i + 1) * d / n - .003, h, 1.12 - .08 * (i % 2), .008)
    if rail:
        for sy in (-1, 1): f.w(-w / 2 + .08, sy * (d / 2 - .07) - .02, h - .16, w / 2 - .08, sy * (d / 2 - .07) + .02, h - .06, .9)
def fw_cask(f, x, y, z0, r, h):
    f.post(x, y, z0, z0 + h, r, 1.0); cyl(x, y, z0 + h * .3, z0 + h * .7, r * 1.1, f.col(1.02), mat=fw_mat(f.wood, 'z'), seg=12)
    for z in (.1, .28, .68, .86): cyl(x, y, z0 + h * z, z0 + h * z + .035, r * (1.13 if .2 < z < .8 else 1.05), hexcol('#2c2a2a'), mat=fw_iron(), seg=12)
    cyl(x, y, z0 + h, z0 + h + .015, r * .88, f.col(1.15), mat=fw_mat(f.wood, 'x'), seg=12)
def fw_stool(wood):
    f = FW(wood, 141); fw_legs(f, .15, .15, .4, .028)
    cyl(0, 0, .4, .47, .24, f.col(1.1), mat=fw_mat(wood, 'x'), seg=14)
def fw_crates(wood):
    f = FW(wood, 142)
    for x, y, z, r in ((-.3, 0, 0, .27), (.3, .05, 0, .26), (-.04, 0, .53, .24)):
        f.w(x - r, y - r, z, x + r, y + r, z + r * 2 - .02, .9, .01)
        for sx in (-1, 1):
            for sy in (-1, 1): f.w(x + sx * r - .03, y + sy * r - .03, z, x + sx * r + .03, y + sy * r + .03, z + r * 2, 1.12)
        for zz in (z + .02, z + r * 2 - .08): f.w(x - r, y + r - .01, zz, x + r, y + r + .02, zz + .06, 1.12); f.w(x + r - .01, y - r, zz, x + r + .02, y + r, zz + .06, 1.12)
def fw_plain_bench(wood):
    f = FW(wood, 143); fw_table_of(f, 1.2, .36, .48, rail=False); f.w(-.5, -.02, .18, .5, .02, .24, .85)
def fw_chair(wood, turn=0):
    '''turn 0..3: the back stands north-west, north-east, south-east, south-west (td_chair_se, sw, nw, ne)'''
    f = FW(wood, 144); bx, by = ((-1, 0), (0, -1), (1, 0), (0, 1))[turn]
    fw_legs(f, .2, .2, .42, .03); f.w(-.25, -.25, .42, .25, .25, .48, 1.1)
    def back(a0, a1, z0, z1, k):
        if bx: f.w(bx * .24 - .025, a0, z0, bx * .24 + .025, a1, z1, k)
        else: f.w(a0, by * .24 - .025, z0, a1, by * .24 + .025, z1, k)
    for a in (-.22, .17): back(a, a + .05, .48, 1.08, .85)
    back(-.24, .24, .92, 1.08, 1.05); back(-.2, .2, .68, .76, 1.0)
def fw_chest(wood):
    f = FW(wood, 145); f.w(-.42, -.26, .03, .42, .26, .38, .95); f.w(-.44, -.28, .38, .44, .28, .5, 1.1, .05)
    for x in (-.34, .28): f.iron(x, -.29, .02, x + .06, .29, .51)
    box(-.04, .28, .3, .04, .3, .4, hexcol('#c9a23c'))
def fw_barrels(wood):
    f = FW(wood, 146)
    for x, y, r, h in ((-.3, -.05, .26, .72), (.26, -.12, .26, .72), (.06, .3, .2, .52)): fw_cask(f, x, y, 0, r, h)
def fw_small_table(wood): fw_table_of(FW(wood, 147), .8, .7, .72)
def fw_cabinet_low(wood): fw_cabinet(wood, 148, .9, .46, 1.0, 2)
def fw_long_table(wood): fw_table_of(FW(wood, 149), 1.8, .8, .76)
def fw_round_table(wood):
    f = FW(wood, 150); f.post(0, 0, .04, .68, .09, .85)
    for a in (0, 90): f.w(-.34, -.05, 0, .34, .05, .06, .8, rz=a + 45)
    cyl(0, 0, .68, .75, .52, f.col(1.1), mat=fw_mat(wood, 'x'), seg=20)
    cyl(.18, .1, .75, .86, .05, hexcol('#8a8680'), mat=fw_iron()); cyl(-.16, -.1, .75, .78, .11, hexcol('#c8a868'))
def fw_keg(wood):
    f = FW(wood, 151)
    for x in (-.2, .2): f.w(x - .05, -.3, 0, x + .05, .3, .2, .75)
    f.rod('y', 0, -.34, .46, .68, .29, 1.0)
    for y in (-.28, -.12, .14, .3): cyl(0, y, .46, .5, .3, hexcol('#2c2a2a'), mat=fw_iron(), axis='y', seg=12)
    cyl(0, .34, .36, .46, .035, hexcol('#c9a23c'), axis='y')
def fw_bottle_rack(wood):
    f = FW(wood, 152); f.w(-.5, -.18, 0, .5, -.14, 1.3, .7, 0)
    for sx in (-1, 1): f.w(sx * .5 - .04, -.18, 0, sx * .5 + .04, .18, 1.34, .95)
    for z in (.1, .42, .74, 1.06):
        f.w(-.48, -.15, z, .48, .18, z + .035, 1.1)
        for j in range(6):
            x = -.375 + j * .15; c = hexcol(['#2f6a3a', '#5a2430', '#2f5a70', '#7a5a20'][(j + int(z * 3)) % 4])
            cyl(x, .05, z + .035, z + .19, .045, c, mat=mat_color('fw_glass', rough=0.2)); cyl(x, .05, z + .19, z + .27, .018, c, mat=mat_color('fw_glass', rough=0.2))
    f.w(-.55, -.2, 1.32, .55, .2, 1.4, 1.15)
def fw_settle(wood):
    f = FW(wood, 153); f.w(-.7, -.28, .06, .7, .28, .36, .9); f.cloth(-.62, -.22, .36, .62, .26, .46, '#2f5a48')
    f.w(-.72, -.34, 0, .72, -.24, 1.15, 1.0); f.w(-.74, -.36, 1.15, .74, -.22, 1.22, 1.15)
    for sx in (-1, 1): f.w(sx * .68 - .05, -.3, 0, sx * .68 + .05, .3, .66, .85); f.w(sx * .68 - .07, -.3, .66, sx * .68 + .07, .32, .71, 1.15)
    f.cloth(-.6, -.25, .52, -.04, -.21, .98, '#2f5a48'); f.cloth(.04, -.25, .52, .6, -.21, .98, '#2f5a48')
def fw_shelves(f, w, h, rows):
    f.w(-w / 2, -.18, 0, w / 2, -.14, h, .7, 0)
    for sx in (-1, 1): f.w(sx * w / 2 - .04, -.18, 0, sx * w / 2 + .04, .18, h + .02, .95)
    for z in rows: f.w(-w / 2 + .02, -.16, z, w / 2 - .02, .18, z + .035, 1.1)
    f.w(-w / 2 - .06, -.2, h, w / 2 + .06, .2, h + .08, 1.15)
def fw_pantry(wood):
    f = FW(wood, 154); rows = (.12, .52, .92); fw_shelves(f, 1.0, 1.34, rows)
    for k, z in enumerate(rows):
        for j in range(4):
            x = -.34 + j * .23
            if (j + k) % 3 == 0: blob(x, .03, z + .14, .1, hexcol('#b89c6c', .1, f.rnd), mat=fw_cloth(), rnd=f.rnd, sub=2, jitter=.1)
            elif (j + k) % 3 == 1: cyl(x, .03, z + .035, z + .24, .08, hexcol('#a8603c', .1, f.rnd)); cyl(x, .03, z + .24, z + .27, .05, hexcol('#c8a868'))
            else: cyl(x, .03, z + .035, z + .13, .095, hexcol('#d8b050', .1, f.rnd), seg=14)
def fw_curio(wood):
    f = FW(wood, 155); rows = (.45, .85, 1.25); fw_shelves(f, .9, 1.6, rows); f.w(-.42, -.14, .04, .42, .19, .42, .9)
    for sx in (-1, 1): f.iron(sx * .06 - .015, .19, .2, sx * .06 + .015, .21, .28)
    blob(-.2, .03, .6, .11, hexcol('#d8d0c0'), rnd=f.rnd, sub=2, jitter=.04); cyl(.18, .03, .49, .76, .06, hexcol('#3878c0'), mat=mat_color('fw_glass', rough=0.2))
    blob(.16, .03, .98, .09, hexcol('#8a50b0'), mat=mat_color('fw_gem', rough=0.15), rnd=f.rnd, sub=1, jitter=.1); f.cloth(-.3, -.06, .885, -.04, .1, .96, '#7a2430')
    cyl(-.05, .03, 1.29, 1.5, .09, hexcol('#c9a23c'), r1=.04)
def fw_desk(wood):
    f = FW(wood, 156); fw_table_of(f, 1.1, .66, .74, rail=False)
    f.w(.12, -.28, .3, .5, .28, .68, .92)
    for z in (.34, .51): f.w(.14, .28, z, .48, .3, z + .14, 1.08, 0); f.iron(.28, .3, z + .05, .34, .32, z + .09)
    f.w(-.5, -.33, .74, .5, -.28, .9, .9); f.cloth(-.3, -.08, .74, .02, .18, .755, '#e8dcc0'); cyl(.2, -.05, .74, .83, .045, hexcol('#1c1a22')); box(.2, -.05, .8, .215, -.035, 1.05, hexcol('#e8e4d8'), rx=-18)
def fw_bed(wood):
    f = FW(wood, 157); fw_legs(f, .5, .9, .2, .06, .75)
    f.w(-.56, -.96, .2, .56, .96, .36, .9)
    f.w(-.58, -1.0, .2, .58, -.92, 1.05, 1.0); f.w(-.62, -1.02, 1.05, .62, -.9, 1.13, 1.15); f.w(-.58, .92, .2, .58, 1.0, .66, 1.0); f.w(-.62, .9, .66, .62, 1.02, .72, 1.15)
    f.cloth(-.5, -.9, .36, .5, .9, .52, '#d8d0b8'); f.cloth(-.52, -.3, .38, .52, .9, .57, '#8a2f2a'); f.cloth(-.34, -.86, .52, .34, -.5, .64, '#f0ead8')
def fw_screen(wood):
    f = FW(wood, 158)
    for i, (x, y) in enumerate(((-.62, .1), (0, -.1), (.62, .1))):
        for sx in (-1, 1): f.w(x + sx * .28 - .03, y - .03, 0, x + sx * .28 + .03, y + .03, 1.6, .9)
        for z in (.14, .84, 1.54): f.w(x - .28, y - .025, z, x + .28, y + .025, z + .07, 1.05)
        f.cloth(x - .26, y - .01, .2, x + .26, y + .01, 1.54, '#c8b48a'); f.w(x - .24, y - .02, .2, x + .24, y + .02, .84, .95, 0)
def fw_banquet(wood):
    f = FW(wood, 159); fw_table_of(f, 1.9, .85, .76)
    f.cloth(-.7, -.2, .76, .7, .2, .772, '#8a2430')
    for x in (-.65, -.2, .25, .7):
        for y in (-.27, .27): cyl(x, y, .77, .785, .11, hexcol('#c8c4bc'), mat=fw_iron(), seg=14); cyl(x + .14, y, .77, .86, .035, hexcol('#c9a23c'))
    blob(0, 0, .85, .14, hexcol('#8a4a20'), rnd=f.rnd, sub=2, squash=.6, jitter=.1); blob(-.45, 0, .82, .09, hexcol('#c89048'), rnd=f.rnd, sub=2, squash=.6, jitter=.1)
    cyl(.48, 0, .77, 1.02, .02, hexcol('#c9a23c')); fw_flame(.48, 0, 1.07, .04, f.rnd)
def fw_workbench(wood):
    f = FW(wood, 160); fw_table_of(f, 1.3, .65, .8)
    f.w(-.55, -.24, .2, .55, .24, .26, .85); f.w(-.62, -.34, .8, .62, -.28, 1.2, .8)
    f.iron(-.45, -.05, .8, -.2, .05, .92); f.w(.05, .02, .8, .45, .07, .84, .7); f.iron(.4, -.04, .8, .5, .13, .87); f.iron(-.3, -.27, .95, -.27, -.25, 1.15); f.iron(.1, -.27, .98, .36, -.25, 1.04)
def fw_hearth_w(wood):
    '''a stone hearth with a mantel and lintel of the wood'''
    f = FW(wood, 161); stone = mat_color('fw_stone', rough=0.95, noise=0.5)
    def st(x0, y0, z0, x1, y1, z1, c='#8a867e'): box(x0, y0, z0, x1, y1, z1, hexcol(c, .12, f.rnd), mat=stone, bevel=.015)
    for sx in (-1, 1):
        for i in range(5): st(sx * .52 - .16, -.3, i * .18, sx * .52 + .16, .2, i * .18 + .17)
    st(-.36, -.3, 0, .36, -.2, .9, '#2c2620'); st(-.72, -.3, 0, .72, .34, .06)
    f.w(-.72, -.32, .9, .72, .24, 1.06, .9); f.w(-.8, -.34, 1.16, .8, .3, 1.24, 1.15); st(-.5, -.3, 1.06, .5, .16, 1.16); st(-.42, -.3, 1.24, .42, .1, 1.95)
    for x in (-.14, .12): f.post(x, 0, .06, .14, .06, .5)
    fw_flame(0, .02, .2, .15, f.rnd)
# ---- metal and cloth pieces: one painting each, no wood choice
def fw_metal(c='#3a3836'): return hexcol(c)
def fw_flame(x, y, z, r, rnd):
    for i, (c, k, dz) in enumerate((('#e8641c', 1.0, 0), ('#f8b830', .68, .05), ('#fff0a0', .38, .09))):
        blob(x, y + i * .03, z + dz, r * k, hexcol(c), mat=mat_color('fw_fire', rough=1.0, emit=1.6), rnd=rnd, sub=1, squash=1.5, jitter=.25)
def fw_sacks():
    rnd = random.Random(131)
    for x, y, z, r in ((-.24, 0, .22, .26), (.24, -.05, .2, .24), (.04, .2, .17, .21), (-.02, -.02, .56, .21)):
        blob(x, y, z, r, hexcol('#b89c6c', .08, rnd), mat=fw_cloth(), rnd=rnd, sub=2, squash=.95, jitter=.07)
        cyl(x, y, z + r * .82, z + r * 1.05, r * .2, hexcol('#8a6a40')); blob(x, y, z + r * 1.12, r * .22, hexcol('#b89c6c'), mat=fw_cloth(), rnd=rnd, sub=1, jitter=.3)
def fw_lantern(x, z, rnd):
    box(x - .09, -.09, z, x + .09, .09, z + .03, fw_metal(), mat=fw_iron()); box(x - .065, -.065, z + .03, x + .065, .065, z + .2, hexcol('#f8c860'), mat=mat_color('fw_glow', rough=1.0, emit=1.3))
    for sx in (-1, 1):
        for sy in (-1, 1): box(x + sx * .07 - .01, sy * .07 - .01, z + .02, x + sx * .07 + .01, sy * .07 + .01, z + .22, fw_metal(), mat=fw_iron())
    cyl(x, 0, z + .21, z + .3, .12, fw_metal(), mat=fw_iron(), r1=.02, seg=4)
def fw_iron_post(h, rnd):
    cyl(0, 0, 0, .06, .2, fw_metal(), mat=fw_iron()); cyl(0, 0, .05, h, .03, fw_metal(), mat=fw_iron())
def fw_lantern_stand():
    rnd = random.Random(132); fw_iron_post(1.45, rnd); fw_lantern(0, 1.45, rnd)
def fw_lantern_double():
    rnd = random.Random(133); fw_iron_post(1.9, rnd); box(-.45, -.015, 1.82, .45, .015, 1.86, fw_metal(), mat=fw_iron())
    for x in (-.42, .42): box(x - .006, -.006, 1.66, x + .006, .006, 1.83, fw_metal(), mat=fw_iron()); fw_lantern(x, 1.36, rnd)
def fw_torch_post():
    rnd = random.Random(134); fw_iron_post(1.3, rnd); cyl(0, 0, 1.28, 1.42, .06, fw_metal(), mat=fw_iron(), r1=.1); cyl(0, 0, 1.38, 1.5, .065, hexcol('#4a2e18')); fw_flame(0, 0, 1.6, .11, rnd)
def fw_brazier():
    rnd = random.Random(135)
    for i in range(3):
        a = i * 2 * math.pi / 3 + .5; box(math.cos(a) * .22 - .02, math.sin(a) * .22 - .02, 0, math.cos(a) * .22 + .02, math.sin(a) * .22 + .02, .56, fw_metal(), mat=fw_iron())
    cyl(0, 0, .5, .74, .2, fw_metal(), mat=fw_iron(), r1=.33, seg=12); cyl(0, 0, .72, .76, .3, hexcol('#8a2a10'), mat=mat_color('fw_coal', rough=1.0, emit=.7), seg=12)
    for x, y, r in ((0, 0, .14), (-.13, .06, .09), (.12, -.04, .1)): fw_flame(x, y, .85, r, rnd)
def fw_curtain():
    rnd = random.Random(136)
    for sx in (-1, 1): cyl(sx * .66, 0, 0, 2.0, .025, fw_metal(), mat=fw_iron())
    box(-.72, -.015, 1.96, .72, .015, 2.0, hexcol('#b89040'), mat=fw_iron())
    for i in range(13):
        x = -.6 + i * .1; cyl(x, (i % 2) * .05, .06, 1.94, .062, hexcol('#7a2434', .06, rnd), mat=fw_cloth(), seg=10)
    box(-.63, -.02, .9, .63, .12, .99, hexcol('#c8a048'), mat=fw_cloth())
def fw_banner(col, trim):
    rnd = random.Random(137); cyl(0, -.04, 0, .06, .2, fw_metal(), mat=fw_iron()); cyl(0, -.04, .05, 2.1, .03, hexcol('#5a3a20'))
    box(-.36, -.035, 1.96, .36, .0, 2.0, hexcol('#5a3a20')); blob(0, -.04, 2.15, .05, hexcol('#c9a23c'), rnd=rnd, sub=2, jitter=0)
    box(-.3, .0, .9, .3, .02, 1.96, hexcol(col), mat=fw_cloth()); box(-.3, .0, .9, .3, .028, .98, hexcol(trim), mat=fw_cloth()); box(-.3, .0, 1.86, .3, .028, 1.92, hexcol(trim), mat=fw_cloth())
    for sx in (-1, 1): box(sx * .19 - .11, .0, .72, sx * .19 + .11, .02, .9, hexcol(col), mat=fw_cloth())
    cyl(0, .02, 1.44, 1.44 + .012, .15, hexcol(trim), mat=fw_cloth(), axis='y', seg=4)
def fw_banner_blue(): fw_banner('#2f4a86', '#d8b84a')
def fw_banner_red(): fw_banner('#96282c', '#e0d0a0')
FW_PLAIN = {'sacks': (fw_sacks, 90, 90, 45, 65), 'lantern_stand': (fw_lantern_stand, 70, 150, 35, 128), 'lantern_double': (fw_lantern_double, 100, 160, 50, 135),
            'torch_post': (fw_torch_post, 70, 150, 35, 128), 'brazier': (fw_brazier, 80, 100, 40, 78), 'curtain': (fw_curtain, 110, 170, 55, 140),
            'banner_blue': (fw_banner_blue, 80, 170, 40, 145), 'banner_red': (fw_banner_red, 80, 170, 40, 145)}
FW_PIECES = {'wardrobe': (fw_wardrobe, 70, 150, 35, 128), 'linen_press': (fw_linen_press, 70, 130, 35, 110), 'dresser': (fw_dresser, 80, 100, 40, 85),
             'trestle': (fw_trestle, 110, 90, 55, 70), 'armchair': (fw_armchair, 70, 90, 35, 72), 'weapon_rack': (fw_weapon_rack, 80, 120, 40, 100),
             'notice_board': (fw_notice_board, 90, 130, 45, 108), 'signpost': (fw_signpost, 100, 150, 25, 128), 'planter': (fw_planter, 90, 70, 45, 52),
             'trough': (fw_trough, 120, 70, 60, 52), 'firewood': (fw_firewood, 80, 70, 40, 52), 'stall': (fw_stall, 130, 160, 65, 130),
             'bookcase_tall': (fw_bookcase_tall, 80, 150, 40, 128),
             'bench': (fw_bench, 110, 100, 55, 76), 'high_seat': (fw_high_seat, 80, 150, 40, 120), 'apothecary': (fw_apothecary, 90, 140, 45, 118),
             'strongbox': (fw_strongbox, 80, 80, 40, 58), 'cask_rack': (fw_cask_rack, 130, 120, 65, 90), 'fish_crates': (fw_fish_crates, 100, 90, 50, 66),
             'handcart': (fw_handcart, 140, 100, 62, 66), 'polearm_rack': (fw_polearm_rack, 100, 160, 50, 138), 'bow_rack': (fw_bow_rack, 90, 130, 45, 104),
             'shield_display': (fw_shield_display, 100, 130, 50, 104), 'armour_stand': (fw_armour_stand, 80, 140, 40, 116), 'jewel_table': (fw_jewel_table, 90, 90, 45, 62),
             'instrument_stand': (fw_instrument_stand, 90, 110, 45, 86), 'butcher_block': (fw_butcher_block, 80, 90, 40, 62), 'hanging_sign': (fw_hanging_sign, 90, 150, 45, 128),
             'flowerpots': (fw_flowerpots, 80, 80, 40, 55), 'herb_rack': (fw_herb_rack, 100, 130, 50, 106), 'hide_frame': (fw_hide_frame, 100, 130, 50, 106),
             'hitching_rail': (fw_hitching_rail, 120, 90, 60, 62), 'cart_wheel': (fw_cart_wheel, 90, 100, 45, 76), 'dummy': (fw_dummy, 90, 130, 45, 108),
             'spinwheel': (fw_spinwheel, 100, 100, 50, 74), 'loom': (fw_loom, 110, 130, 55, 100),
             'stool': (fw_stool, 60, 70, 30, 52), 'crates': (fw_crates, 100, 120, 50, 92), 'plain_bench': (fw_plain_bench, 100, 80, 50, 55),
             'chest': (fw_chest, 80, 80, 40, 56), 'barrels': (fw_barrels, 100, 100, 50, 74), 'small_table': (fw_small_table, 90, 90, 45, 66),
             'cabinet_low': (fw_cabinet_low, 80, 110, 40, 90), 'long_table': (fw_long_table, 140, 110, 70, 80), 'round_table': (fw_round_table, 90, 90, 45, 66),
             'keg': (fw_keg, 80, 90, 40, 66), 'bottle_rack': (fw_bottle_rack, 90, 130, 45, 104), 'settle': (fw_settle, 110, 120, 55, 90),
             'pantry': (fw_pantry, 90, 130, 45, 106), 'curio': (fw_curio, 90, 140, 45, 118), 'desk': (fw_desk, 100, 100, 50, 72),
             'bed': (fw_bed, 140, 130, 70, 90), 'screen': (fw_screen, 110, 130, 55, 100), 'banquet': (fw_banquet, 150, 120, 75, 86),
             'workbench': (fw_workbench, 110, 110, 55, 80), 'hearth': (fw_hearth_w, 110, 150, 55, 124),
             'chair_se': ((lambda wood: fw_chair(wood, 0)), 60, 100, 30, 80),
             'chair_sw': ((lambda wood: fw_chair(wood, 1)), 60, 100, 30, 80),
             'chair_nw': ((lambda wood: fw_chair(wood, 2)), 60, 100, 30, 80),
             'chair_ne': ((lambda wood: fw_chair(wood, 3)), 60, 100, 30, 80)}
def kit_furniture_v1():
    K = {}
    for piece, (fn, W, H, ax, ay) in FW_PIECES.items():
        for wood in FW_WOODS: K[f'fw_{piece}_{wood}'] = ((lambda fn=fn, wood=wood: fn(wood)), W, H, ax, ay, 'prop')
    for piece, (fn, W, H, ax, ay) in FW_PLAIN.items(): K[f'fw_{piece}'] = (fn, W, H, ax, ay, 'prop')
    return K

EXTRA_KITS = {'bell-v1': kit_bell_v1, 'hollowdeep-v1': kit_hollowdeep_v1, 'keep-v1': kit_keep_v1, 'crypt-v1': kit_crypt_v1, 'tithe-v1': kit_tithe_v1, 'inn-v1': kit_inn_v1, 'furniture-v1': kit_furniture_v1}

# ---------------------------------------------------------------- the kit
# id: (builder, canvas W, H at 1x, anchor x, y at 1x, kind)    kind: wall (no outline, no ground shadow) | prop | tree | hang (outlined, no ground shadow)
def off(fn, ox=0.0, oy=0.0):
    def run(): CUR_OFF[0], CUR_OFF[1] = ox, oy; fn()
    return run

def kit_mining_v1():
    for n in ('granite', 'slate', 'limewash', 'oak'): TEXTURES[n] = os.path.join(TEXDIR, 'mining-v1', 'ludo', f'tex_{n}.webp')
    K = {}
    for mat in ('granite', 'whitewash', 'darktimber'):
        for kind in ('plain', 'window', 'door'):
            suf = '' if kind == 'plain' else ('_window' if kind == 'window' else '_doorframe')
            K[f'wall_{mat}{suf}_x'] = (lambda m=mat, k=kind: wall_piece(m, 'x', k, hash((m, k, 'x')) & 0xffff), 64, 140, 12, 118, 'wall')
            K[f'wall_{mat}{suf}_z'] = (lambda m=mat, k=kind: wall_piece(m, 'z', k, hash((m, k, 'z')) & 0xffff), 64, 140, 52, 118, 'wall')
        K[f'corner_{mat}'] = (lambda m=mat: corner_piece(m, 7), 32, 130, 16, 118, 'wall')
        K[f'gable_{mat}_far_x'] = (lambda m=mat: gable_piece(m, 'far', 11), 64, 180, 40, 160, 'wall')
        K[f'gable_{mat}_near_x'] = (off(lambda m=mat: gable_piece(m, 'near', 12), 0, .5), 64, 180, 40, 160, 'wall')
        for kind in ('plain', 'window', 'door'):   # odd grid positions: the texture continues from the neighbour
            suf = '' if kind == 'plain' else ('_window' if kind == 'window' else '_doorframe')
            K[f'wall_{mat}{suf}_x_b'] = (off(lambda m=mat, k=kind: wall_piece(m, 'x', k, hash((m, k, 'xb')) & 0xffff), .5, 0), 64, 140, 12, 118, 'wall')
            K[f'wall_{mat}{suf}_z_b'] = (off(lambda m=mat, k=kind: wall_piece(m, 'z', k, hash((m, k, 'zb')) & 0xffff), 0, .5), 64, 140, 52, 118, 'wall')
    K['roof_slate_far_x'] = (lambda: roof_panel('far', 21), 128, 190, 48, 168, 'wall')
    K['roof_slate_near_x'] = (off(lambda: roof_panel('near', 22), 0, .5), 128, 190, 48, 168, 'wall')
    K['roof_slate_verge_far_x'] = (lambda: roof_panel('far', 25, x_len=VERGE), 96, 190, 48, 168, 'wall')
    K['roof_slate_verge_near_x'] = (off(lambda: roof_panel('near', 26, x_len=VERGE), 0, .5), 96, 190, 48, 168, 'wall')
    K['roof_slate_far_x_b'] = (off(lambda: roof_panel('far', 23), .5, 0), 128, 190, 48, 168, 'wall')
    K['roof_slate_near_x_b'] = (off(lambda: roof_panel('near', 24), .5, .5), 128, 190, 48, 168, 'wall')
    # L-shaped buildings (Building shapes Stage 3): valley tiles where a wing's roof meets the main roof; _b = odd-tile texture phase
    # a, b: the main roof's halves; d: the wing's near half (b's shape, with the lead line); c: the wing's far half (unseen; carries the line on the main roof)
    for pid, cut, side, sd, lead in (('a', 'a', 'near', 22, 'none'), ('b', 'b', 'near', 22, 'none'), ('c', 'c', 'far', 21, 'other'), ('d', 'b', 'near', 22, 'own')):
        K[f'roof_slate_valley_{pid}_x'] = (off(lambda c=cut, s_=side, q=sd, ld=lead: roof_cut(s_, c, q, ld), 0, .5 if side == 'near' else 0), 128, 190, 48, 168, 'wall')
        K[f'roof_slate_valley_{pid}_x_b'] = (off(lambda c=cut, s_=side, q=sd, ld=lead: roof_cut(s_, c, q, ld), .5, .5 if side == 'near' else 0), 128, 190, 48, 168, 'wall')
    K['chimney_forge'] = (lambda: chimney('forge', 31), 96, 260, 48, 236, 'wall')
    K['chimney_cottage'] = (lambda: chimney('cottage', 32), 48, 220, 24, 200, 'wall')
    K['post_timber'] = (lambda: timber_post(41), 32, 120, 16, 106, 'wall')
    K['beam_timber_x'] = (lambda: beam_x(42), 64, 120, 12, 106, 'wall')
    K['forge_hearth'] = (lambda: forge_hearth(51), 160, 150, 80, 110, 'prop')
    K['anvil_stump'] = (lambda: anvil_stump(52), 64, 72, 32, 54, 'prop')
    K['slack_tub'] = (lambda: slack_tub(53), 56, 64, 28, 46, 'prop')
    K['stock_rack'] = (lambda: stock_rack(54), 80, 90, 40, 70, 'prop')
    K['coal_heap'] = (lambda: coal_heap(55), 96, 64, 44, 40, 'prop')
    K['bench_oak'] = (lambda: bench(56), 80, 56, 40, 38, 'prop')
    K['tree_ridge_larch'] = (lambda: tree_larch(61), 160, 260, 80, 236, 'tree')
    K['tree_rowan'] = (lambda: tree_rowan(62), 180, 210, 90, 186, 'tree')
    K['shrub_heather'] = (lambda: shrub_heather(63), 64, 48, 32, 34, 'tree')
    for nm, fn, W, H, ax, ay in (('stool', i_stool, 48, 56, 24, 40), ('chest', i_chest, 64, 64, 32, 46), ('strongbox', i_strongbox, 64, 72, 32, 52),
                                 ('grindstone', i_grindstone, 72, 76, 36, 56), ('dummy', i_dummy, 72, 104, 36, 84), ('herbs', i_herbs, 80, 80, 40, 58),
                                 ('desk', i_desk, 80, 84, 40, 62), ('table', i_table, 72, 76, 36, 56), ('table_long', i_table_long, 120, 100, 60, 66),
                                 ('bed', i_bed, 96, 84, 48, 60), ('workbench', i_workbench, 88, 92, 44, 68), ('shelf', i_shelf, 72, 108, 36, 84),
                                 ('counter', i_counter, 56, 66, 14, 44), ('signpost', i_signpost, 80, 120, 40, 100)):
        K['int_' + nm] = ((lambda f=fn, n=nm: f(hash(n) & 0xffff)), W, H, ax, ay, 'prop')
    K['boulder_granite'] = (lambda: boulder_granite(64), 80, 64, 40, 44, 'prop')
    return K

# ---------------------------------------------------------------- cemetery kit (cemetery-v1): wrought iron, weathered headstones, graves, bones
CPAL = dict(iron='#27282c', ironl='#4a4c52', stone=['#8f8c86', '#7d7a74', '#9a978f', '#86827a', '#73706a'], stoned='#5f5c57', moss='#5f6b3e',
            dirt='#4b3b2d', dirtd='#3a2e24', dirtl='#5e4a37', bone='#d8cfb6', boned='#b3a98f', bark='#4a3f36', barkd='#362e28')

def limb(p0, p1, r0, r1, col, seg=7):
    """a tapering cone between two game points"""
    a, b = G(*p0), G(*p1); d = b - a; L = d.length
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=L)
    bmesh.ops.translate(bm, vec=Vector((0, 0, L / 2)), verts=bm.verts)
    q = d.normalized().to_track_quat('Z', 'Y'); bmesh.ops.transform(bm, matrix=q.to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=a, verts=bm.verts)
    o = _obj(bm, 'limb', col, mat_color(rough=0.95));
    for p in o.data.polygons: p.use_smooth = True
    return o

def iron_run(along, L=1.0, H=1.22, seed=1):
    """a wrought-iron fence run from (0,0) along x or y: two rails, square bars with spear tips"""
    rnd = random.Random(seed); ir = hexcol(CPAL['iron']); m = mat_color(rough=0.45)
    P = (lambda u, v=0.0: (u, v)) if along == 'x' else (lambda u, v=0.0: (v, u))
    def bx(u0, u1, z0, z1, t=0.022):
        (x0, y0), (x1, y1) = P(u0, -t), P(u1, t); box(min(x0, x1), min(y0, y1), z0, max(x0, x1), max(y0, y1), z1, ir, mat=m)
    for z in (0.16, H - 0.12): bx(0, L, z, z + 0.04, 0.026)
    n = 9
    for i in range(n):
        u = (i + 0.5) / n * L; lean = rnd.uniform(-0.6, 0.6)
        bx(u - 0.013, u + 0.013, 0.02, H, 0.013)
        x, y = P(u); cyl(x, y, H, H + 0.11, 0.028, ir, mat=m, seg=4, r1=0.002)
    for i in range(n - 1):   # little scrolls between the bars under the top rail
        u = (i + 1) / n * L; x, y = P(u); cyl(x, y, H - 0.2, H - 0.12, 0.018, ir, mat=m, seg=6, r1=0.03)

def iron_post(seed):
    ir = hexcol(CPAL['iron']); m = mat_color(rough=0.45)
    box(-0.1, -0.1, 0, 0.1, 0.1, 0.16, hexcol(CPAL['stone'][1]), bevel=0.02)
    box(-0.042, -0.042, 0.16, 0.042, 0.042, 1.34, ir, mat=m)
    box(-0.06, -0.06, 1.3, 0.06, 0.06, 1.36, ir, mat=m)
    blob(0, 0, 1.42, 0.055, ir, mat=m, sub=2, jitter=0.0)

def gate_arch(along, seed):
    """a cemetery gate: two stone-footed iron posts two tiles apart, an arched top with a cross, both leaves swung open inward"""
    rnd = random.Random(seed); ir = hexcol(CPAL['iron']); m = mat_color(rough=0.45)
    P = (lambda u, v=0.0: (u, v)) if along == 'x' else (lambda u, v=0.0: (v, u))
    for u in (0.0, 2.0):
        x, y = P(u); box(x - .14, y - .14, 0, x + .14, y + .14, 0.32, hexcol(CPAL['stone'][2]), bevel=0.03)
        box(x - .055, y - .055, 0.32, x + .055, y + .055, 2.05, ir, mat=m); blob(x, y, 2.12, 0.07, ir, mat=m, jitter=0)
    seg = 14
    for i in range(seg):   # the arch, a run of short bars on a circle segment
        t0, t1 = i / seg, (i + 1) / seg; za = lambda t: 1.78 + math.sin(t * math.pi) * 0.42
        (x0, y0), (x1, y1) = P(t0 * 2.0), P(t1 * 2.0); limb((x0, y0, za(t0)), (x1, y1, za(t1)), 0.03, 0.03, ir)
        if i % 2 == 0 and 1 < i < seg - 1:
            xm, ym = P((t0 + t1)); limb((xm, ym, 1.62), (xm, ym, za((t0 + t1) / 2)), 0.012, 0.012, ir)
    (x0, y0), (x1, y1) = P(0.0), P(2.0); limb((x0, y0, 1.62), (x1, y1, 1.62), 0.025, 0.025, ir)
    xc, yc = P(1.0); limb((xc, yc, 2.18), (xc, yc, 2.62), 0.03, 0.03, ir)
    (xa, ya), (xb, yb) = P(0.86), P(1.14); limb((xa, ya, 2.48), (xb, yb, 2.48), 0.028, 0.028, ir)
    # open leaves, swung inward (+v) against the posts
    for u, s in ((0.0, 1), (2.0, -1)):
        for k in range(6):
            v = 0.12 + k * 0.14; x, y = P(u + s * 0.06, v); box(x - .012, y - .012, 0.08, x + .012, y + .012, 1.45, ir, mat=m)
            cyl(x, y, 1.45, 1.55, 0.024, ir, mat=m, seg=4, r1=0.002)
        for z in (0.2, 1.36):
            (xa, ya), (xb, yb) = P(u + s * 0.06, 0.08), P(u + s * 0.06, 0.86); limb((xa, ya, z), (xb, yb, z), 0.02, 0.02, ir)

def headstone(kind, seed):
    rnd = random.Random(seed); st = hexcol(rnd.choice(CPAL['stone']), 0.05, rnd); sm = mat_color(rough=0.92, noise=0.35)
    tilt = rnd.uniform(-5, 5); lean = rnd.uniform(-7, 4)
    box(-0.3, -0.16, 0, 0.3, 0.16, 0.08, hexcol(CPAL['stoned']), bevel=0.02)   # plinth
    if kind == 'round':
        box(-0.24, -0.06, 0.08, 0.24, 0.06, 0.66, st, mat=sm, bevel=0.015, rz=tilt)
        cyl(0, 0, 0.66, 0.78, 0.24, st, mat=sm, seg=16, axis='y', rz=tilt)
    elif kind == 'cross':
        box(-0.05, -0.05, 0.08, 0.05, 0.05, 1.05, st, mat=sm, bevel=0.01, rx=lean); box(-0.24, -0.05, 0.68, 0.24, 0.05, 0.78, st, mat=sm, bevel=0.01, rx=lean)
    elif kind == 'celtic':
        box(-0.06, -0.06, 0.08, 0.06, 0.06, 1.0, st, mat=sm, bevel=0.01); box(-0.26, -0.06, 0.62, 0.26, 0.06, 0.74, st, mat=sm, bevel=0.01)
        for a in range(10):
            t0, t1 = a / 10 * math.tau, (a + 1) / 10 * math.tau
            limb((math.cos(t0) * 0.15, 0, 0.68 + math.sin(t0) * 0.15), (math.cos(t1) * 0.15, 0, 0.68 + math.sin(t1) * 0.15), 0.03, 0.03, st)
        blob(0.1, -0.05, 0.25, 0.06, hexcol(CPAL['moss']), sub=1, squash=0.6)
    elif kind == 'slab':
        box(-0.27, -0.07, 0.08, 0.27, 0.07, 0.58, st, mat=sm, bevel=0.02, rz=tilt, rx=lean)
        tri_prism([(-0.07, 0.58), (0.07, 0.58), (0, 0.7)], -0.27, 0.27, st, mat=sm)
    elif kind == 'broken':
        box(-0.25, -0.07, 0.08, 0.25, 0.07, 0.42, st, mat=sm, bevel=0.015, rx=-12)
        box(-0.2, 0.14, 0.0, 0.22, 0.42, 0.07, st, mat=sm, bevel=0.015, rz=18)
    elif kind == 'obelisk':
        box(-0.16, -0.16, 0.08, 0.16, 0.16, 0.3, st, mat=sm, bevel=0.015)
        cyl(0, 0, 0.3, 1.1, 0.12, st, mat=sm, seg=4, r1=0.07, rz=45); cyl(0, 0, 1.1, 1.22, 0.07, st, mat=sm, seg=4, r1=0.001, rz=45)
    if kind in ('round', 'slab', 'cross') and rnd.random() < 0.7: blob(rnd.uniform(-.15, .15), -0.07, 0.12, 0.07, hexcol(CPAL['moss']), sub=1, squash=0.5)

def grave_mound(along, kind, seed):
    """a grave plot of turned earth, 0.9 m wide and 1.8 m long, centred on the anchor; 'open' is a fresh pit with its spoil heap"""
    rnd = random.Random(seed); L, Wd = 1.8, 0.9
    P = (lambda u, v: (u, v)) if along == 'x' else (lambda u, v: (v, u))
    (x0, y0), (x1, y1) = P(-L / 2, -Wd / 2), P(L / 2, Wd / 2)
    box(min(x0, x1), min(y0, y1), 0, max(x0, x1), max(y0, y1), 0.04, hexcol(CPAL['dirtd']), bevel=0.02)
    if kind == 'open':
        (a0, b0), (a1, b1) = P(-L / 2 + .12, -Wd / 2 + .1), P(L / 2 - .12, Wd / 2 - .1); box(min(a0, a1), min(b0, b1), 0.035, max(a0, a1), max(b0, b1), 0.045, hexcol('#1c1612'))
        for i in range(14):
            u = rnd.uniform(-L / 2, L / 2); x, y = P(u, Wd / 2 + rnd.uniform(0.15, 0.45)); blob(x, y, 0.05, rnd.uniform(0.12, 0.2), hexcol(rnd.choice([CPAL['dirt'], CPAL['dirtl']]), 0.06, rnd), sub=1, squash=0.5)
        x, y = P(L / 2 - 0.1, Wd / 2 + 0.35); limb((x, y, 0.0), (x + 0.12, y - 0.08, 1.0), 0.02, 0.02, hexcol('#5b412c'))
        return
    (a0, b0), (a1, b1) = P(-L / 2 + .1, -Wd / 2 + .1), P(L / 2 - .1, Wd / 2 - .1)
    box(min(a0, a1), min(b0, b1), 0.0, max(a0, a1), max(b0, b1), 0.11, hexcol(CPAL['dirt']), mat=mat_color(rough=1.0, noise=0.5), bevel=0.06)
    for i in range(34):
        u = rnd.uniform(-L / 2 + .18, L / 2 - .18); v = rnd.uniform(-Wd / 2 + .18, Wd / 2 - .18); x, y = P(u, v)
        blob(x, y, 0.1, rnd.uniform(0.06, 0.11), hexcol(rnd.choice([CPAL['dirt'], CPAL['dirtd'], CPAL['dirtl']]), 0.05, rnd), sub=1, squash=0.45)
    if kind == 'sunken':
        for i in range(3): x, y = P(rnd.uniform(-.5, .5), rnd.uniform(-.2, .2)); bone_piece(rnd, x, y)

def bone_piece(rnd, x, y):
    a = rnd.uniform(0, math.pi); l = rnd.uniform(0.18, 0.32); dx, dy = math.cos(a) * l / 2, math.sin(a) * l / 2
    bc = hexcol(CPAL['bone'], 0.05, rnd); limb((x - dx, y - dy, 0.03), (x + dx, y + dy, 0.03), 0.022, 0.022, bc)
    for s in (-1, 1): blob(x + s * dx, y + s * dy, 0.035, 0.035, bc, sub=1, jitter=0.1)

def skull(x, y, z, rz, rnd):
    bc = hexcol(CPAL['bone'], 0.04, rnd); blob(x, y, z + 0.09, 0.1, bc, sub=2, squash=0.9, jitter=0.04)
    a = math.radians(rz); fx, fy = math.cos(a) * 0.07, math.sin(a) * 0.07
    blob(x + fx * 0.6, y + fy * 0.6, z + 0.04, 0.065, bc, sub=1, jitter=0.04)
    for s in (-1, 1): blob(x + fx * 1.15 - fy * 0.45 * s, y + fy * 1.15 + fx * 0.45 * s, z + 0.1, 0.026, hexcol('#1b1714'), sub=1, jitter=0)

def bones_scatter(kind, seed):
    rnd = random.Random(seed)
    if kind == 'skulls':
        for i, (x, y, z) in enumerate([(0, 0, 0), (0.2, 0.05, 0), (0.08, 0.2, 0), (0.1, 0.08, 0.15)]): skull(x - .1, y - .1, z, rnd.uniform(60, 160), rnd)
        for i in range(3): bone_piece(rnd, rnd.uniform(-.3, .3), rnd.uniform(-.3, .3))
        return
    for i in range({'bones1': 4, 'bones2': 6, 'skeleton': 0}[kind]): bone_piece(rnd, rnd.uniform(-.35, .35), rnd.uniform(-.3, .3))
    if kind == 'bones2': skull(0.15, -0.1, 0, 120, rnd)
    if kind == 'skeleton':   # an old skeleton lying in the grass
        bc = hexcol(CPAL['bone']); skull(-0.55, 0, 0, 160, rnd); limb((-0.42, 0, .05), (0.1, 0, .05), 0.025, 0.025, bc)
        for k in range(5): limb((-0.35 + k * 0.08, -0.13, .04), (-0.35 + k * 0.08, 0.13, .04), 0.012, 0.012, bc)
        for s in (-1, 1):
            limb((-0.35, 0.1 * s, .04), (-0.05, 0.28 * s, .03), 0.015, 0.015, bc); limb((-0.05, 0.28 * s, .03), (0.15, 0.3 * s, .03), 0.013, 0.013, bc)
            limb((0.1, 0.06 * s, .04), (0.45, 0.12 * s, .03), 0.02, 0.02, bc); limb((0.45, 0.12 * s, .03), (0.78, 0.1 * s + 0.05, .03), 0.017, 0.017, bc)
        blob(0.12, 0, 0.05, 0.08, bc, sub=1, squash=0.5)

def crypt(seed):
    """a small stone mausoleum: plinth, walls, a pediment roof along y, an iron door in the south-west (+y) face"""
    rnd = random.Random(seed); st = hexcol(CPAL['stone'][1]); sm = mat_color(rough=0.9, noise=0.4); dk = hexcol(CPAL['stoned'])
    box(-1.35, -1.05, 0, 1.35, 1.05, 0.22, dk, mat=sm, bevel=0.03)
    box(-1.15, -0.9, 0.22, 1.15, 0.9, 2.15, st, mat=sm, bevel=0.02)
    for x in (-1.15, 1.15):
        for y in (-0.9, 0.9): box(x - .13, y - .13, 0.22, x + .13, y + .13, 2.25, hexcol(CPAL['stone'][2]), mat=sm, bevel=0.02)
    box(-1.3, -1.02, 2.15, 1.3, 1.02, 2.3, hexcol(CPAL['stone'][2]), mat=sm, bevel=0.02)
    tri_prism_y([(-1.32, 2.3), (1.32, 2.3), (0, 3.05)], -1.06, 1.06, hexcol('#5d5a55'), mat=sm)
    box(-0.06, -1.06, 2.95, 0.06, 1.06, 3.1, dk)
    # door, steps, a carved panel and a cross on the gable
    box(-0.42, 0.9, 0.22, 0.42, 0.95, 1.65, hexcol('#2a2b2f'), mat=mat_color(rough=0.4))
    for k in range(5): box(-0.42 + k * 0.21 - 0.012, 0.95, 0.24, -0.42 + k * 0.21 + 0.012, 0.97, 1.6, hexcol(CPAL['ironl']))
    tri_prism([(0.9, 1.65), (0.97, 1.65), (0.97, 1.85)], -0.5, 0.5, st, mat=sm)
    box(-0.55, 1.0, 0.0, 0.55, 1.35, 0.12, dk, mat=sm, bevel=0.02)
    box(-0.05, 1.04, 2.38, 0.05, 1.08, 2.85, hexcol(CPAL['stone'][2])); box(-0.16, 1.04, 2.6, 0.16, 1.08, 2.68, hexcol(CPAL['stone'][2]))
    for i in range(6): blob(rnd.uniform(-1.2, 1.2), rnd.choice([-0.95, 0.95]), rnd.uniform(0.25, 0.6), rnd.uniform(0.08, 0.14), hexcol(CPAL['moss']), sub=1, squash=0.6)

def tree_dead_oak(seed):
    """a bare, gnarled graveyard oak"""
    rnd = random.Random(seed); bk = hexcol(CPAL['bark'])
    limb((0, 0, 0), (0.1, 0.05, 2.2), 0.24, 0.14, bk, seg=9)
    for k in range(4): a = k / 4 * math.tau + 0.3; limb((0, 0, 0.25), (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.0), 0.12, 0.04, bk)
    def grow(p, d, r, depth):
        L = rnd.uniform(0.7, 1.1) * (0.75 ** (3 - depth)) * 1.4
        q = (p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L); limb(p, q, r, r * 0.6, hexcol(CPAL['bark'], 0.06, rnd))
        if depth == 0: return
        for i in range(2 if depth < 3 else 3):
            a = rnd.uniform(0, math.tau); nd = Vector((d[0] + math.cos(a) * 0.8, d[1] + math.sin(a) * 0.8, d[2] + rnd.uniform(-0.1, 0.35))).normalized()
            grow(q, tuple(nd), r * 0.6, depth - 1)
    for i in range(4):
        a = i / 4 * math.tau + rnd.uniform(-.3, .3); grow((0.1, 0.05, 2.1), tuple(Vector((math.cos(a), math.sin(a), 1.2)).normalized()), 0.11, 3)

def kit_cemetery_v1():
    K = {}
    K['fence_iron_x'] = (lambda: iron_run('x', seed=3), 44, 76, 6, 60, 'prop')
    K['fence_iron_z'] = (lambda: iron_run('y', seed=4), 44, 76, 38, 60, 'prop')
    K['fence_iron_post'] = (lambda: iron_post(5), 24, 80, 12, 66, 'prop')
    K['gate_iron_x'] = (lambda: gate_arch('x', 6), 96, 140, 10, 116, 'prop')
    K['gate_iron_z'] = (lambda: gate_arch('y', 7), 96, 140, 86, 116, 'prop')
    for i, kind in enumerate(('round', 'cross', 'slab', 'celtic', 'broken', 'obelisk', 'round', 'slab')):
        K[f'grave_stone_{i + 1}'] = ((lambda k=kind, s=i: headstone(k, 100 + s)), 44, 80, 22, 62, 'prop')
    K['grave_mound_x'] = (lambda: grave_mound('x', 'plain', 21), 112, 64, 56, 32, 'wall')
    K['grave_mound_z'] = (lambda: grave_mound('y', 'plain', 22), 112, 64, 56, 32, 'wall')
    K['grave_bones_z'] = (lambda: grave_mound('y', 'sunken', 23), 112, 64, 56, 32, 'wall')
    K['grave_open_z'] = (lambda: grave_mound('y', 'open', 24), 120, 96, 56, 56, 'prop')
    K['bones_1'] = (lambda: bones_scatter('bones1', 31), 52, 40, 26, 22, 'prop')
    K['bones_2'] = (lambda: bones_scatter('bones2', 32), 52, 40, 26, 22, 'prop')
    K['bones_skulls'] = (lambda: bones_scatter('skulls', 33), 52, 44, 26, 26, 'prop')
    K['bones_skeleton'] = (lambda: bones_scatter('skeleton', 34), 80, 56, 40, 30, 'prop')
    K['crypt_stone'] = (lambda: crypt(41), 240, 230, 100, 186, 'prop')
    K['tree_dead_oak'] = (lambda: tree_dead_oak(51), 280, 250, 110, 220, 'tree')
    return K

KITS = {'mining-v1': kit_mining_v1, 'cemetery-v1': kit_cemetery_v1}

def main(argv):
    ap = argparse.ArgumentParser(); ap.add_argument('--kit', default='mining-v1'); ap.add_argument('--out', required=True)
    ap.add_argument('--only', default=''); ap.add_argument('--samples', type=int, default=48); ap.add_argument('--save-blend', action='store_true')
    a = ap.parse_args(argv); os.makedirs(a.out, exist_ok=True)
    # hash() of tuples of str is salted per process; make seeds stable
    import builtins; builtins.hash = lambda o: int.from_bytes(__import__('hashlib').md5(repr(o).encode()).digest()[:4], 'little')
    K = {**KITS, **EXTRA_KITS}[a.kit](); K.update(PASS2.get(a.kit, {})); K.update(PASS3.get(a.kit, {})); K.update(PASS4.get(a.kit, {})); only = set(filter(None, a.only.split(',')))
    meta_p = os.path.join(a.out, 'raw.json'); meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    for pid, (fn, W, H, ax, ay, kind) in K.items():
        if only and pid not in only: continue
        MATS.clear(); HD_MASK.clear(); CUR_OFF[0] = CUR_OFF[1] = 0.0; sc = reset_scene(a.samples); fn()
        if kind in ('prop', 'tree'): shadow_catcher(8)
        aim_camera(sc, W, H, ax, ay); sc.render.filepath = os.path.join(a.out, pid + '.png')
        bpy.ops.render.render(write_still=True)
        if a.save_blend: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, pid + '.blend'))
        meta[pid] = {'w': W, 'h': H, 'ax': ax, 'ay': ay, 'kind': kind}
        if HD_MASK: hd_mask_pass(sc, os.path.join(a.out, pid + '_mask.png')); meta[pid]['mask'] = pid + '_mask.png'
        print('rendered', pid, flush=True)
    json.dump(meta, open(meta_p, 'w'), indent=1, sort_keys=True)

if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
