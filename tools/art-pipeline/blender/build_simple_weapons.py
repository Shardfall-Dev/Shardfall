"""Build the simple turned or straight roster weapons (docs/art/WEAPON_ROSTER_PLAN.md, way "B", 0 Ludo credits) as GLBs that
make_armor_set.py fits like any Ludo item. Same method as build_war_mace.py: primitives coloured from a small palette texture,
joined, exported Y up with the grip end at 0.

    blender -b --factory-startup -P tools/art-pipeline/blender/build_simple_weapons.py -- --out-dir assets/art/blender/roster-simple/v1.1.0 --only mace,maul,scepter,scythe

Weapons (overall length, where the hand closes):
  mace          0.77 m, hand at 0.13   flanged steel mace with a leather grip, as on its backpack icon (v1.1.0)
  club          0.80 m, hand at 0.12   tapered wooden club, thicker towards the end, a leather wrap at the grip
  maul          1.06 m, hand at 0.25   long wooden haft, forged eight-sided iron head with flared faces (v1.1.0)
  quarterstaff  1.80 m, hand at 0.70   straight pale wooden pole with iron caps at both ends
  black_staff   1.75 m, hand at 0.70   dark pole with metal bands and a pointed iron ferrule
  scythe        1.85 m, hand at 0.60   (Stage 3b) bent wooden snath with grip pegs and a long curved iron blade
  double_staff  2.12 m, hand at 1.00   (Stage 3b) wooden pole with a leaf blade at each end
  scepter       0.58 m, hand at 0.12   (Stage 3b) short iron-banded rod with a flanged iron head
  tetsubo       1.20 m, hand at 0.25   (Stage 3b) studded wooden war club, iron bands
Palette cells: wood (R metal mask stays off, classify by colour), dark wood, iron, leather, bright steel."""
import bmesh, bpy, math, os, sys

PAL = {'wood': (0.45, 0.30, 0.16), 'darkwood': (0.10, 0.08, 0.07), 'iron': (0.30, 0.31, 0.33), 'leather': (0.28, 0.17, 0.09), 'steel': (0.55, 0.57, 0.60)}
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


def prism(kind, pts, th, angle=0.0, bevel=0.0035):
    """A flat plate: the outline pts (x, z) given thickness th along Y, edges bevelled, turned `angle` about the shaft."""
    n = len(pts); vs = [(x, -th / 2, z) for x, z in pts] + [(x, th / 2, z) for x, z in pts]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    me = bpy.data.meshes.new('plate'); me.from_pydata(vs, [], faces); me.validate()
    ob = bpy.data.objects.new('plate', me); bpy.context.collection.objects.link(ob); ob['pal'] = kind; ob.rotation_euler = (0, 0, angle)
    bpy.context.view_layer.objects.active = ob
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        m = ob.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def ball(kind, r, z, sz=1.0):
    ob = part('uv_sphere', kind, segments=20, ring_count=12, radius=r, location=(0, 0, z)); ob.scale = (1, 1, sz)
    return ob


def rings(kind, r, zs, h=0.009):
    for z in zs: cyl(kind, r, z, z + h, n=20)


def mace():
    # the flanged mace of its backpack icon: banded steel haft, leather grip, round pommel, seven pointed flanges, a top finial
    ball('iron', 0.030, 0.024, 0.8); rings('iron', 0.024, (0.040,), 0.016)
    cyl('leather', 0.018, 0.055, 0.215, n=20); rings('leather', 0.021, [0.066 + k * 0.026 for k in range(6)]); rings('iron', 0.027, (0.215,), 0.022)
    cyl('iron', 0.015, 0.237, 0.50, n=20); rings('iron', 0.020, (0.31, 0.33, 0.47), 0.012)
    cyl('iron', 0.018, 0.49, 0.69, n=20); rings('steel', 0.034, (0.48, 0.675), 0.022)
    for k in range(6):
        prism('steel', [(0.014, 0.495), (0.034, 0.515), (0.098, 0.612), (0.048, 0.628), (0.074, 0.668), (0.040, 0.684), (0.014, 0.690)], 0.013, k * math.pi / 3 + math.pi / 2)
    ball('steel', 0.022, 0.712); cyl('steel', 0.012, 0.72, 0.772, n=12, r2=0.001)


def maul():
    # a long haft with a forged eight-sided head: flared, bevelled striking faces, two collars and the wedged haft end on top
    cyl('wood', 0.020, 0.0, 0.99, n=20); cyl('leather', 0.022, 0.12, 0.42, n=20); rings('leather', 0.0238, [0.13 + k * 0.040 for k in range(8)], 0.008)
    cyl('iron', 0.026, 0.0, 0.035, n=20); rings('iron', 0.026, (0.42,), 0.016)
    def drum(r0, r1, x0, x1, kind='iron', z=0.975):
        ob = part('cone', kind, vertices=8, radius1=r0, radius2=r1, depth=x1 - x0, location=((x0 + x1) / 2, 0, z), rotation=(0, math.pi / 2, 0))
        ob['flat'] = True
        m = ob.modifiers.new('b', 'BEVEL'); m.width = 0.006; m.segments = 2; bpy.ops.object.modifier_apply(modifier=m.name)
    drum(0.058, 0.058, -0.075, 0.075)
    for d in (-1, 1):
        drum(*((0.060, 0.074) if d > 0 else (0.074, 0.060)), *sorted((d * 0.070, d * 0.115)))
        drum(0.074, 0.074, *sorted((d * 0.112, d * 0.135)), kind='steel'); drum(*((0.064, 0.046) if d > 0 else (0.046, 0.064)), *sorted((d * 0.134, d * 0.147)), kind='steel')
    rings('iron', 0.029, (0.885,), 0.026); cyl('wood', 0.019, 1.02, 1.05, n=20); box('iron', 0.030, 0.008, 1.048, 1.056)


def quarterstaff():
    cyl('wood', 0.019, 0.0, 1.80); cyl('iron', 0.022, 0.0, 0.06); cyl('iron', 0.022, 1.74, 1.80)
    cyl('leather', 0.021, 0.62, 0.80); cyl('leather', 0.021, 1.00, 1.18)


def black_staff():
    cyl('iron', 0.016, 0.0, 0.08, r2=0.019); cyl('darkwood', 0.019, 0.08, 1.75)
    for z in (0.40, 0.95, 1.40, 1.62): cyl('iron', 0.023, z, z + 0.025)
    cyl('iron', 0.024, 1.70, 1.75); part('uv_sphere', 'iron', segments=12, ring_count=8, radius=0.026, location=(0, 0, 1.76))


def scythe():
    # snath: a bent pole with two grip pegs; one forged blade curves out to +X from the top, broad at the heel, drawn to a point
    cyl('wood', 0.021, 0.0, 0.70, n=20); cyl('wood', 0.021, 0.70, 1.40, n=20); cyl('wood', 0.019, 1.40, 1.80, n=20)
    cyl('iron', 0.026, 0.0, 0.04); box('wood', 0.07, 0.025, 0.58, 0.62); box('wood', 0.07, 0.025, 0.96, 1.00)
    rings('iron', 0.030, (1.735, 1.775), 0.030)
    N = 16; arc = lambda t: math.radians(96 - 68 * t)
    spine = [(0.50 * math.cos(arc(i / N)), 1.32 + 0.50 * math.sin(arc(i / N))) for i in range(N + 1)]
    edge = [((0.50 - w) * math.cos(arc(i / N)), 1.32 + (0.50 - w) * math.sin(arc(i / N))) for i, w in ((i, 0.135 * (1 - (i / N) ** 1.7)) for i in range(N))]
    prism('steel', spine + edge[::-1], 0.014, 0.0, 0.0025)
    for i in range(N - 1):   # the raised rib along the back of the blade
        (x0, z0), (x1, z1) = spine[i], spine[i + 1]
        prism('iron', [(x0, z0), (x1, z1), (x1 * 0.972, 1.32 + (z1 - 1.32) * 0.972), (x0 * 0.972, 1.32 + (z0 - 1.32) * 0.972)], 0.024, 0.0, 0.002)


def double_staff():
    cyl('wood', 0.020, 0.26, 1.78); cyl('leather', 0.022, 0.82, 1.22); cyl('iron', 0.025, 0.22, 0.28); cyl('iron', 0.025, 1.76, 1.82)
    for r1, r2, z0, z1 in ((0.0, 0.045, 0.0, 0.22), (0.045, 0.0, 1.82, 2.12)):   # a leaf blade at each end, flattened across Y
        ob = part('cone', 'iron', vertices=4, radius1=r1, radius2=r2, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2)); ob.scale = (1.0, 0.22, 1.0)


def scepter():
    # short banded rod: wrapped grip, a collared head of six rounded flanges and a ball-and-point finial
    ball('iron', 0.026, 0.022, 0.85); cyl('iron', 0.016, 0.03, 0.34, n=20); cyl('leather', 0.020, 0.055, 0.21, n=20); rings('iron', 0.024, (0.21, 0.255), 0.016)
    rings('iron', 0.030, (0.335,), 0.022); cyl('iron', 0.024, 0.355, 0.47, n=20)
    for k in range(6):
        prism('steel', [(0.018, 0.355), (0.050, 0.372), (0.064, 0.412), (0.050, 0.452), (0.018, 0.468)], 0.013, k * math.pi / 3)
    rings('iron', 0.032, (0.466,), 0.018); ball('steel', 0.030, 0.512); cyl('steel', 0.010, 0.536, 0.58, n=12, r2=0.001)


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


BUILD = {'mace': mace, 'club': club, 'maul': maul, 'quarterstaff': quarterstaff, 'black_staff': black_staff, 'scythe': scythe, 'double_staff': double_staff,
         'scepter': scepter, 'tetsubo': tetsubo}


SHARP = ('mace', 'maul', 'scepter', 'scythe')


def build(name, out_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    BUILD[name]()
    obs = [x for x in bpy.data.objects if x.type == 'MESH']
    img = bpy.data.images.new(name + '_pal', 16 * len(PAL), 16); px = []
    for y in range(16):
        for x in range(16 * len(PAL)): c = list(PAL.values())[x // 16]; px += [c[0], c[1], c[2], 1.0]
    img.pixels = px; img.pack()
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = (0.75, 0.38) if name in SHARP else (0.3, 0.6)
    for ob in obs:
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); ob.select_set(False)
        me = ob.data; me.materials.clear(); me.materials.append(m)
        if not me.uv_layers: me.uv_layers.new()
        u = (CELL[ob['pal']] + 0.5) / len(PAL)
        for l in me.uv_layers.active.data: l.uv = (u, 0.5)
        for p in me.polygons: p.use_smooth = True
        if name in SHARP: me.set_sharp_from_angle(angle=math.radians(33))   # forged pieces: round parts stay smooth, their edges crisp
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
