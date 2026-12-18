"""Blender step: extrude each glyph's flat shapes into a small bevelled relief and render it (top view, transparent) at 256 px.
    blender -b --factory-startup -P render_glyphs.py -- glyphs.json OUT_DIR
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; G = json.load(open(A[0])); OUT = A[1]; os.makedirs(OUT, exist_ok=True)
PAL = {'g': ((.70, .54, .22), .7, .42, 1.0), 's': ((.52, .56, .58), .8, .38, .7), 'w': ((.80, .73, .58), 0, .7, 1.4), 'r': ((.55, .19, .14), .05, .55, 1.0), 'b': ((.27, .38, .58), .15, .5, .8),
       'n': ((.36, .48, .24), 0, .6, 1.1), 'p': ((.40, .27, .52), .05, .55, .9), 'k': ((.29, .19, .11), 0, .75, 1.6), 'o': ((.74, .43, .15), .1, .55, 1.0), 't': ((.28, .48, .47), .15, .5, .8),
       'y': ((.62, .34, .33), 0, .6, 1.0), 'd': ((.07, .06, .06), 0, .8, .3), 'l': ((.86, .76, .48), .4, .45, .6), 'm': ((.48, .48, .46), .25, .55, .9)}
def srgb(c): return tuple(((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
for e in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'CYCLES'):
    try: sc.render.engine = e; break
    except TypeError: continue
sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
try: sc.view_settings.view_transform = 'Standard'
except Exception: pass
if sc.render.engine == 'CYCLES': sc.cycles.samples = 24; sc.cycles.use_denoising = False
else:
    try: sc.eevee.taa_render_samples = 16
    except Exception: pass
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.2; cam.location = (0, 0, 5); sc.camera = cam
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .48, .46, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0; sc.world = w
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 4.2; sun.rotation_euler = Vector((.62, -.62, -.48)).normalized().to_track_quat('-Z', 'Y').to_euler()
fill = bpy.data.objects.new('fill', bpy.data.lights.new('fill', 'SUN')); sc.collection.objects.link(fill); fill.data.energy = .5; fill.rotation_euler = Vector((-.5, .5, -.7)).normalized().to_track_quat('-Z', 'Y').to_euler()
MATS = {}
for k, (c, m, r, tex) in PAL.items():
    mt = bpy.data.materials.new(k); mt.use_nodes = True; nt = mt.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r
    tc = nt.nodes.new('ShaderNodeTexCoord'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9 * tex; no.inputs['Detail'].default_value = 8; no.inputs['Roughness'].default_value = .62
    nt.links.new(tc.outputs['Object'], no.inputs['Vector'])
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; mx.inputs[6].default_value = (*srgb(c), 1)
    ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (.55, .55, .55, 1); ramp.color_ramp.elements[1].color = (1.15, 1.12, 1.08, 1)
    nt.links.new(no.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    n2 = nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 38 * tex; n2.inputs['Detail'].default_value = 6; nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .05; nt.links.new(n2.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    MATS[k] = mt
def ear_clip(pts):
    n = len(pts); idx = list(range(n)); tris = []
    def cross(a, b, c): return (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0])
    def inside(p, a, b, c): return cross(a, b, p) >= -1e-9 and cross(b, c, p) >= -1e-9 and cross(c, a, p) >= -1e-9
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1; cut = False
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            if cross(a, b, c) <= 1e-12: continue
            if any(inside(q, a, b, c) for q in idx if q not in (a, b, c)): continue
            tris.append((a, b, c)); idx.pop(k); cut = True; break
        if not cut: idx.pop(0)
    if len(idx) == 3: tris.append(tuple(idx))
    return tris
def make(i, sh):
    pts = sh['pts']; area = sum(pts[j][0] * pts[(j + 1) % len(pts)][1] - pts[(j + 1) % len(pts)][0] * pts[j][1] for j in range(len(pts)))
    if area < 0: pts = pts[::-1]
    tris = ear_clip(pts)
    if not tris: return None
    me = bpy.data.meshes.new('m'); me.from_pydata([(x, y, 0) for x, y in pts], [], tris); me.update(); me.materials.append(MATS[sh['c']])
    o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); o.location.z = i * .02
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .12; s.offset = 1
    bv = o.modifiers.new('b', 'BEVEL'); bv.width = .045; bv.segments = 3; bv.limit_method = 'ANGLE'
    for p in me.polygons: p.use_smooth = False
    return o
for gid, shapes in G.items():
    objs = [o for o in (make(i, sh) for i, sh in enumerate(shapes)) if o]
    sc.render.filepath = os.path.join(OUT, gid + '.png'); bpy.ops.render.render(write_still=True)
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    for m in [m for m in bpy.data.meshes if m.users == 0]: bpy.data.meshes.remove(m)
print('rendered', len(G))
