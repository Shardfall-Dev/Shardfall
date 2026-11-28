"""Turn a Ludo rigged GLB into a .blend that tools/sprites3d/sf_render.py can render (Blender 4.2 LTS or newer).

    blender -b -P tools/art-pipeline/blender/import_ludo_base.py -- \
        --glb assets/art/ludo/hero-male/v1.0.0/model/hero_male_rigged.glb \
        --layers tools/art-pipeline/configs/hero_male.json --height 1.8 --out work/hero_male.blend \
        [--anim Walk=walk_loop_quaternius] [--anim-glb Idle=path/to/idle_anim.glb ...]

On Windows:  "C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe" -b -P tools\\art-pipeline\\blender\\import_ludo_base.py -- ...

What it does:
  * imports the GLB (Ludo exports Y-up, 1 unit tall, centred on the origin; the glTF importer turns it Z-up facing -Y = "S")
  * takes the armature and mesh out of Ludo's "world" root, scales the character to --height metres and stands its feet on
    the origin (sf_render's camera puts the world origin on the feet anchor); nothing is applied, so animations stay valid
  * names the armature "Armature" and makes one collection per layer of the --layers config (body, hair, beard, shirt, ... weapon, shield);
    the body mesh goes into "body", the others start empty for equipment to be fitted into
  * renames the GLB's own animation(s) to the game action names given with --anim (default Walk=walk_loop_quaternius) and
    gives every action a fake user so it survives saving
  * --anim-glb NAME=FILE imports an extra animation made for THIS model (Ludo animate3DModelPreset / animate3DModel glb_url)
    and keeps only its action, renamed NAME
  * saves the .blend; prints a summary with bone names for sf_bone (see bone_map.json)

It never modifies the GLB. Re-run it to rebuild the .blend from the sources at any time.
Status: written for the Blender 4.2 Python API but not yet run (no Blender in the environment that wrote it). The first
local run is the test: check the printed summary and render with  sf_render.py --preview."""
import bpy, json, os, sys
from mathutils import Vector


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'layers': None, 'height': 1.8, 'out': None, 'anim': [], 'anim_glb': []}
    i = 0
    while i < len(a):
        k = a[i]; v = a[i + 1] if i + 1 < len(a) else None
        if k == '--glb': o['glb'] = v
        elif k == '--layers': o['layers'] = v
        elif k == '--height': o['height'] = float(v)
        elif k == '--out': o['out'] = v
        elif k == '--anim': o['anim'].append(v.split('=', 1))
        elif k == '--anim-glb': o['anim_glb'].append(v.split('=', 1))
        else: raise SystemExit('import_ludo_base: unknown option %s' % k)
        i += 2
    if not o['glb'] or not o['out']: raise SystemExit('import_ludo_base: --glb and --out are required')
    if not o['anim']: o['anim'] = [['Walk', 'walk_loop_quaternius']]
    return o


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path):
    before = set(bpy.data.objects); acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    return [o for o in bpy.data.objects if o not in before], [a for a in bpy.data.actions if a not in acts_before]


def world_bbox(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    return Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))), Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))


def unparent_keep(o):
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw


def match_action(acts, src):
    """the importer may suffix action names (walk_loop_quaternius, walk_loop_quaternius_Armature, ...)"""
    exact = [a for a in acts if a.name == src]
    return exact[0] if exact else next((a for a in acts if a.name.startswith(src)), None)


def main():
    o = args(); clear_scene()
    objs, acts = import_glb(o['glb'])
    arms = [x for x in objs if x.type == 'ARMATURE']; meshes = [x for x in objs if x.type == 'MESH']
    if len(arms) != 1 or not meshes: raise SystemExit('import_ludo_base: expected 1 armature and a mesh, got %d armature(s), %d mesh(es)' % (len(arms), len(meshes)))
    arm = arms[0]; arm.name = 'Armature'; arm.data.name = 'Armature'
    if arm.parent: unparent_keep(arm)
    for m in meshes:
        if m.parent and m.parent != arm: unparent_keep(m); m.parent = arm; m.matrix_parent_inverse = arm.matrix_world.inverted()
    for x in objs:                                    # Ludo's empty "world" root and any other leftover empties
        if x.type == 'EMPTY' and not x.children: bpy.data.objects.remove(x, do_unlink=True)
    bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes); h = hi.z - lo.z
    if h <= 0: raise SystemExit('import_ludo_base: mesh has no height')
    s = o['height'] / h
    arm.scale = arm.scale * s; bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes)
    arm.location = arm.location - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes)

    # layer collections from layers.json (sf_render needs one top-level collection per layer id; armature stays outside)
    sc = bpy.context.scene; layer_ids = ['body']
    if o['layers']: layer_ids = [L['id'] for L in json.load(open(o['layers']))['layers']]
    for lid in layer_ids:
        if lid not in bpy.data.collections:
            c = bpy.data.collections.new(lid); sc.collection.children.link(c)
    for m in meshes:
        for c in list(m.users_collection): c.objects.unlink(m)
        bpy.data.collections['body'].objects.link(m)
    for c in list(arm.users_collection):
        if c != sc.collection: c.objects.unlink(arm)
    if arm.name not in sc.collection.objects: sc.collection.objects.link(arm)

    # actions
    named = []
    for game_name, src in o['anim']:
        a = match_action(acts, src)
        if not a: print('import_ludo_base: WARNING no action like "%s" in the GLB (found: %s)' % (src, ', '.join(x.name for x in acts))); continue
        a.name = game_name; a.use_fake_user = True; named.append(game_name)
    for game_name, path in o['anim_glb']:
        objs2, acts2 = import_glb(path)
        if not acts2: print('import_ludo_base: WARNING %s has no animation' % path)
        for a in acts2[:1]: a.name = game_name; a.use_fake_user = True; named.append(game_name)
        for x in objs2: bpy.data.objects.remove(x, do_unlink=True)   # keep the action, drop the duplicate rig
    if not arm.animation_data: arm.animation_data_create()
    if named: arm.animation_data.action = bpy.data.actions[named[0]]

    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']))
    print('import_ludo_base: saved %s' % o['out'])
    print('  armature "%s", %d bones, scale %.4f, height %.3f m, feet z %.4f' % (arm.name, len(arm.data.bones), s, hi.z - lo.z, lo.z))
    print('  layers: %s' % ', '.join(layer_ids))
    print('  actions: %s' % ', '.join(named or ['(none)']))
    print('  next: blender -b %s -P tools/sprites3d/sf_render.py -- --config <config.json> --preview' % o['out'])


if __name__ == '__main__':
    main()
