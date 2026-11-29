"""Build the war mace (owner's favourite weapon, 2026-11-28) as a GLB that make_armor_set.py fits like any Ludo item.
Our own model, made from the written spec in docs/art/WAR_MACE_SPEC.md (no reference image is used or shipped).

    blender -b --factory-startup -P tools/art-pipeline/blender/build_war_mace.py -- --out assets/art/blender/war-mace/v1.0.0/war_mace.glb

Shape, bottom to top (0.86 m overall, the hand closes at 0.26 m):
  heavy dark-iron pommel (banded cylinder) -> lower steel collar -> yellow-wrapped grip -> upper steel collar (stacked rings) ->
  dark iron cylindrical head with four flanges, a short spike out of each flange -> tall top spike.
Colours come from a 4-cell palette texture, so make_armor_set's classify_faces can split the yellow wrap (fixed, B) from
the metal (R) like any other item. GLB axes: Y up (the shaft), as Ludo exports."""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

PAL = {'iron': (0.24, 0.245, 0.26), 'steel': (0.60, 0.62, 0.64), 'wrap': (0.72, 0.58, 0.18), 'spike': (0.71, 0.72, 0.74)}
CELL = {k: i for i, k in enumerate(PAL)}


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return {'out': a[a.index('--out') + 1] if '--out' in a else 'war_mace.glb'}


def part(prim, name, kind, **kw):
    getattr(bpy.ops.mesh, 'primitive_%s_add' % prim)(**kw); ob = bpy.context.active_object; ob.name = name; ob['pal'] = kind
    return ob


def cyl(name, kind, r, z0, z1, n=16):
    return part('cylinder', name, kind, vertices=n, radius=r, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2))


def cone(name, kind, r, z0, z1, loc=None, rot=(0, 0, 0), n=10):
    return part('cone', name, kind, vertices=n, radius1=r, radius2=0.0, depth=z1 - z0, location=loc or (0, 0, (z0 + z1) / 2), rotation=rot)


def main():
    o = args(); bpy.ops.wm.read_factory_settings(use_empty=True)
    P = []
    # pommel: a round knob and a ring above it
    P.append(cyl('pommel', 'iron', 0.034, 0.010, 0.066)); P.append(cyl('pommel_cap', 'steel', 0.028, 0.0, 0.012))
    P.append(cyl('pommel_band', 'steel', 0.037, 0.030, 0.044))
    P.append(cyl('pommel_ring', 'steel', 0.030, 0.072, 0.092)); P.append(cyl('lower_collar', 'steel', 0.024, 0.092, 0.118))
    # grip: yellow wrap, with thin raised bands so the wrap reads as cord at 72 px
    P.append(cyl('grip', 'wrap', 0.018, 0.118, 0.410))
    for k in range(6):
        z = 0.135 + k * 0.047; P.append(cyl('wrap_band%d' % k, 'wrap', 0.0205, z, z + 0.010))
    # upper collar: stacked steel rings under the head
    for k, (r, h) in enumerate([(0.026, 0.020), (0.021, 0.018), (0.030, 0.022), (0.024, 0.016)]):
        z = 0.410 + sum(x[1] for x in [(0.026, 0.020), (0.021, 0.018), (0.030, 0.022), (0.024, 0.016)][:k]); P.append(cyl('collar%d' % k, 'steel', r, z, z + h))
    zc = 0.486
    # head: dark iron cylinder, flat caps with a bevel ring
    P.append(cyl('head', 'iron', 0.068, zc, zc + 0.175, n=20)); P.append(cyl('head_cap_lo', 'iron', 0.074, zc, zc + 0.016, n=20))
    P.append(cyl('head_cap_hi', 'iron', 0.074, zc + 0.159, zc + 0.175, n=20))
    # four flanges (thick plates standing out of the head) with a spike out of each
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4; d = Vector((math.cos(a), math.sin(a), 0))
        f = part('cube', 'flange%d' % k, 'iron', size=1.0, location=tuple(d * 0.088 + Vector((0, 0, zc + 0.0875))))
        f.scale = (0.050, 0.020, 0.150); f.rotation_euler = (0, 0, a)
        tip = d * 0.112 + Vector((0, 0, zc + 0.0875))
        s = cone('flange_spike%d' % k, 'spike', 0.014, 0, 0.075, loc=tuple(tip + d * 0.037), n=8)
        s.rotation_euler = (0, math.pi / 2, a)
    # tall top spike on a small base
    P.append(cyl('spike_base', 'steel', 0.030, zc + 0.175, zc + 0.192))
    P.append(cone('top_spike', 'spike', 0.022, zc + 0.192, zc + 0.375, n=10))
    obs = [x for x in bpy.data.objects if x.type == 'MESH']
    # palette texture (4 cells in a row) and one material
    img = bpy.data.images.new('war_mace_pal', 64, 16); px = []
    for y in range(16):
        for x in range(64): c = list(PAL.values())[x // 16]; px += [c[0], c[1], c[2], 1.0]
    img.pixels = px; img.filepath_raw = '//war_mace_pal.png'; img.file_format = 'PNG'; img.pack()
    m = bpy.data.materials.new('war_mace'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 0.6; b.inputs['Roughness'].default_value = 0.45
    for ob in obs:
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); ob.select_set(False)
        me = ob.data; me.materials.clear(); me.materials.append(m)
        if not me.uv_layers: me.uv_layers.new()
        u = (CELL[ob['pal']] + 0.5) / 4.0
        for l in me.uv_layers.active.data: l.uv = (u, 0.5)
        flat = ob['pal'] in ('iron',) and ob.name.startswith('flange')
        for p in me.polygons: p.use_smooth = not flat
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); mace = bpy.context.active_object; mace.name = 'war_mace'
    # Blender Z up -> the glTF exporter writes Y up (the shaft along +Y, pommel at 0)
    out = os.path.abspath(o['out']); os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_yup=True)
    hi = max(v.co.z for v in mace.data.vertices); print('build_war_mace: %s (%d faces, %.3f m long)' % (out, len(mace.data.polygons), hi))


if __name__ == '__main__':
    main()
