"""Blood pool decals for corpses: six irregular glossy pools seen from above, and the same six as dark water (the Reduced gore option).

    blender -b -P tools/art-pipeline/blender/blood_decals.py -- C:/abs/out/dir

Writes pool_<n>.png (blood) and water_<n>.png (dark water), 256 px square, transparent, top-down. tools/art-pipeline/pack_blood.py squashes them to the
2:1 ground plane, builds the atlas and src/blood-art.js. No Ludo, no credits."""
import bpy, bmesh, math, random, sys, os

out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.abspath('work/blood')
os.makedirs(out, exist_ok=True)
N = 6

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    for e in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'CYCLES'):
        try: sc.render.engine = e; break
        except TypeError: pass
    sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    if sc.render.engine == 'CYCLES': sc.cycles.samples = 48; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .5, .5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .45; sc.world = w
    try: sc.view_settings.view_transform = 'Standard'
    except TypeError: pass
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.4; cam.location = (0, 0, 5); sc.collection.objects.link(cam); sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 1.6; sun.rotation_euler = (math.radians(35), math.radians(15), math.radians(-30)); sc.collection.objects.link(sun)
    return sc

def material(name, base, rough, spec):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = base; b.inputs['Roughness'].default_value = rough
    for k in ('Specular IOR Level', 'Specular'):
        if k in b.inputs: b.inputs[k].default_value = spec
    if 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = .6; b.inputs['Coat Roughness'].default_value = .05
    return m

def blob(rnd, cx, cy, r, mat, z=0.0, lobes=7, amp=.35):
    """a flat irregular lobed disc: a circle whose radius wobbles with a few random harmonics, with a thin skin of thickness"""
    bm = bmesh.new(); n = 48; ph = [(rnd.uniform(0, 6.28), rnd.uniform(.4, 1.0) * amp / (k + 1)) for k in range(2, 2 + lobes)]
    top = []; bot = []
    for i in range(n):
        a = 2 * math.pi * i / n; rr = r * (1 + sum(m * math.sin((k + 2) * a + p) for k, (p, m) in enumerate(ph)) * .6)
        top.append(bm.verts.new((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 1.0, z + .03)))
        bot.append(bm.verts.new((cx + math.cos(a) * rr, cy + math.sin(a) * rr, z)))
    c = bm.verts.new((cx, cy, z + .045));
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((c, top[i], top[j])); bm.faces.new((bot[i], bot[j], top[j], top[i]))
    me = bpy.data.meshes.new('pool'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('pool', me); o.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(o); return o

def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

for kind, base, rough, spec in (('pool', (.16, .004, .008, 1), .2, .5), ('water', (.02, .035, .05, 1), .1, .6)):
    for i in range(N):
        sc = reset(); rnd = random.Random(1000 + i * 17); mat = material(kind + str(i), base, rough, spec)
        dark = material(kind + 'd' + str(i), tuple(c * .55 for c in base[:3]) + (1,), rough + .1, spec)
        blob(rnd, rnd.uniform(-.1, .1), rnd.uniform(-.1, .1), rnd.uniform(.5, .68), dark, 0, 6, .3)         # a darker thicker core under a lighter edge
        blob(rnd, 0, 0, rnd.uniform(.62, .8), mat, -.002, 7, .38)
        for _ in range(rnd.randint(3, 7)):                                                                 # drops thrown outward
            a = rnd.uniform(0, 6.28); d = rnd.uniform(.8, 1.1); blob(rnd, math.cos(a) * d, math.sin(a) * d, rnd.uniform(.04, .11), mat, 0, 3, .15)
        if i % 2 == 0:                                                                                       # a smear dragged to one side
            a = rnd.uniform(0, 6.28); blob(rnd, math.cos(a) * .5, math.sin(a) * .5, rnd.uniform(.16, .24), mat, 0, 4, .45)
        render(os.path.join(out, '%s_%d.png' % (kind, i)))
print('blood decals ->', out)
