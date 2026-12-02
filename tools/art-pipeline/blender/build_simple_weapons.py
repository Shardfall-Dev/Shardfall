"""Build the simple turned or straight roster weapons (docs/art/WEAPON_ROSTER_PLAN.md, way "B", 0 Ludo credits) as GLBs that
make_armor_set.py fits like any Ludo item. Same method as build_war_mace.py: primitives coloured from a small palette texture,
joined, exported Y up with the grip end at 0.

    blender -b --factory-startup -P tools/art-pipeline/blender/build_simple_weapons.py -- --out-dir assets/art/blender/roster-simple/v1.0.0 [--only club,maul]

Weapons (overall length, where the hand closes):
  club          0.80 m, hand at 0.12   tapered wooden club, thicker towards the end, a leather wrap at the grip
  maul          1.06 m, hand at 0.25   long wooden haft, iron block head with flat faces
  quarterstaff  1.80 m, hand at 0.70   straight pale wooden pole with iron caps at both ends
  black_staff   1.75 m, hand at 0.70   dark pole with metal bands and a pointed iron ferrule
  scythe        1.85 m, hand at 0.60   (Stage 3b) bent wooden snath with grip pegs and a long curved iron blade
  double_staff  2.12 m, hand at 1.00   (Stage 3b) wooden pole with a leaf blade at each end
  scepter       0.58 m, hand at 0.12   (Stage 3b) short iron-banded rod with a flanged iron head
  tetsubo       1.20 m, hand at 0.25   (Stage 3b) studded wooden war club, iron bands
Palette cells: wood (R metal mask stays off, classify by colour), dark wood, iron, leather."""
import bpy, math, os, sys

PAL = {'wood': (0.45, 0.30, 0.16), 'darkwood': (0.10, 0.08, 0.07), 'iron': (0.30, 0.31, 0.33), 'leather': (0.28, 0.17, 0.09)}
CELL = {k: i for i, k in enumerate(PAL)}


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'out_dir': 'roster-simple', 'only': None}
    for i in range(0, len(a), 2): o[a[i].lstrip('-').replace('-', '_')] = a[i + 1]
    return o


def part(prim, kind, **kw):
    getattr(bpy.ops.mesh, 'primitive_%s_add' % prim)(**kw); ob = bpy.context.active_object; ob['pal'] = kind
    return ob


def cyl(kind, r, z0, z1, n=12, r2=None):
    if r2 is None: return part('cylinder', kind, vertices=n, radius=r, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2))
    return part('cone', kind, vertices=n, radius1=r, radius2=r2, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2))


def box(kind, sx, sy, z0, z1):
    ob = part('cube', kind, size=1.0, location=(0, 0, (z0 + z1) / 2)); ob.scale = (sx, sy, z1 - z0)
    return ob


def club():
    cyl('leather', 0.020, 0.0, 0.20); cyl('wood', 0.018, 0.0, 0.02)
    cyl('wood', 0.019, 0.20, 0.55, r2=0.034); cyl('wood', 0.034, 0.55, 0.76, r2=0.040)
    part('uv_sphere', 'wood', segments=12, ring_count=8, radius=0.040, location=(0, 0, 0.76))


def maul():
    cyl('wood', 0.020, 0.0, 0.97); cyl('leather', 0.022, 0.12, 0.42); cyl('iron', 0.025, 0.0, 0.03)
    box('iron', 0.26, 0.13, 0.90, 1.06); box('iron', 0.28, 0.14, 0.92, 1.04)
    cyl('iron', 0.028, 0.84, 0.90)


def quarterstaff():
    cyl('wood', 0.019, 0.0, 1.80); cyl('iron', 0.022, 0.0, 0.06); cyl('iron', 0.022, 1.74, 1.80)
    cyl('leather', 0.021, 0.62, 0.80); cyl('leather', 0.021, 1.00, 1.18)


def black_staff():
    cyl('iron', 0.016, 0.0, 0.08, r2=0.019); cyl('darkwood', 0.019, 0.08, 1.75)
    for z in (0.40, 0.95, 1.40, 1.62): cyl('iron', 0.023, z, z + 0.025)
    cyl('iron', 0.024, 1.70, 1.75); part('uv_sphere', 'iron', segments=12, ring_count=8, radius=0.026, location=(0, 0, 1.76))


def blade_arc(kind, r, a0, a1, w, th, steps=10, cx=0.0, cz=0.0):
    """A curved blade: boxes laid along an arc in the XZ plane (centre cx,cz), tip towards +X."""
    for i in range(steps):
        a = math.radians(a0 + (a1 - a0) * (i + 0.5) / steps); seg = abs(math.radians(a1 - a0)) / steps * r * 1.15
        taper = 1.0 - 0.75 * (i / max(1, steps - 1))
        ob = part('cube', kind, size=1.0, location=(cx + r * math.cos(a), 0, cz + r * math.sin(a)))
        ob.scale = (th, th, seg); ob.scale = (seg, th, w * taper)   # length along the arc tangent, thickness Y, depth across the cut
        ob.rotation_euler = (0, -(a + math.pi / 2), 0)


def scythe():
    # snath: slightly bent pole, two grip pegs; blade sweeps out to +X at the top
    cyl('wood', 0.021, 0.0, 0.70); cyl("wood", 0.021, 0.70, 1.40); cyl("wood", 0.019, 1.40, 1.80)
    cyl('iron', 0.026, 0.0, 0.04); box('wood', 0.07, 0.025, 0.58, 0.62); box('wood', 0.07, 0.025, 0.96, 1.00)
    box("iron", 0.05, 0.04, 1.76, 1.82)
    blade_arc("iron", 0.55, 90, 5, 0.09, 0.014, steps=14, cx=0.0, cz=1.25)


def double_staff():
    cyl('wood', 0.020, 0.26, 1.78); cyl('leather', 0.022, 0.82, 1.22); cyl('iron', 0.025, 0.22, 0.28); cyl('iron', 0.025, 1.76, 1.82)
    for r1, r2, z0, z1 in ((0.0, 0.045, 0.0, 0.22), (0.045, 0.0, 1.82, 2.12)):   # a leaf blade at each end, flattened across Y
        ob = part('cone', 'iron', vertices=4, radius1=r1, radius2=r2, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2)); ob.scale = (1.0, 0.22, 1.0)


def scepter():
    cyl('iron', 0.016, 0.0, 0.30); cyl('leather', 0.019, 0.02, 0.24); cyl('iron', 0.026, 0.0, 0.025)
    cyl('iron', 0.032, 0.30, 0.34, r2=0.020); part('uv_sphere', 'iron', segments=12, ring_count=8, radius=0.048, location=(0, 0, 0.40))
    for k in range(6):
        ob = part('cube', 'iron', size=1.0, location=(0.05 * math.cos(k * math.pi / 3), 0.05 * math.sin(k * math.pi / 3), 0.40))
        ob.scale = (0.05, 0.012, 0.075); ob.rotation_euler = (0, 0, k * math.pi / 3)
    cyl('iron', 0.012, 0.44, 0.58, r2=0.002)


def tetsubo():
    cyl('leather', 0.022, 0.0, 0.30); cyl('wood', 0.021, 0.0, 0.03)
    cyl('wood', 0.022, 0.30, 0.80, r2=0.050); cyl('wood', 0.050, 0.80, 1.18, r2=0.058)
    part('uv_sphere', 'wood', segments=12, ring_count=8, radius=0.058, location=(0, 0, 1.18))
    for z in (0.90, 1.08):
        cyl('iron', 0.062, z, z + 0.035)
    for zi, z in enumerate((0.84, 0.99, 1.13)):
        for k in range(8):
            a = k * math.pi / 4 + zi * math.pi / 8
            ob = part('cone', 'iron', vertices=6, radius1=0.016, radius2=0.0, depth=0.05, location=(0.068 * math.cos(a), 0.068 * math.sin(a), z))
            ob.rotation_euler = (math.pi / 2 * math.sin(a) * -1 if False else 0, 0, 0)
            ob.rotation_euler = (math.pi / 2, 0, a - math.pi / 2)


BUILD = {'club': club, 'maul': maul, 'quarterstaff': quarterstaff, 'black_staff': black_staff, 'scythe': scythe, 'double_staff': double_staff,
         'scepter': scepter, 'tetsubo': tetsubo}


def build(name, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    BUILD[name]()
    obs = [x for x in bpy.data.objects if x.type == 'MESH']
    img = bpy.data.images.new(name + '_pal', 64, 16); px = []
    for y in range(16):
        for x in range(64): c = list(PAL.values())[x // 16]; px += [c[0], c[1], c[2], 1.0]
    img.pixels = px; img.pack()
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 0.3; b.inputs['Roughness'].default_value = 0.6
    for ob in obs:
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); ob.select_set(False)
        me = ob.data; me.materials.clear(); me.materials.append(m)
        if not me.uv_layers: me.uv_layers.new()
        u = (CELL[ob['pal']] + 0.5) / 4.0
        for l in me.uv_layers.active.data: l.uv = (u, 0.5)
        for p in me.polygons: p.use_smooth = ob['pal'] != 'iron' or name != 'maul'
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); w = bpy.context.active_object; w.name = name
    out = os.path.abspath(os.path.join(out_dir, name + '.glb')); os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_yup=True)
    print('build_simple_weapons: %s (%d faces, %.3f m long)' % (out, len(w.data.polygons), max(v.co.z for v in w.data.vertices)))


def main():
    o = args()
    for n in (o['only'].split(',') if o['only'] else BUILD): build(n, o['out_dir'])


if __name__ == '__main__':
    main()
