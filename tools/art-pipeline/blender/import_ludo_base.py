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
Status: run and verified on Blender 5.3.0 (Windows, 2026-11-28). Fixed on first run: the glTF importer adds an unweighted
"Icosphere" (the bone display shape, radius 1) which was measured as part of the body (figure came out 2.42 m with the feet
at z -1). Bounds are now taken from the evaluated body mesh in the rest pose, bone display shapes are dropped, and
the .blend is saved compressed and --master-info FILE records what was built. tools/art-pipeline/blender/test_blender_pipeline.py checks it."""
import bpy, hashlib, json, os, sys
from mathutils import Vector


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'layers': None, 'height': 1.8, 'out': None, 'anim': [], 'anim_glb': [], 'info': None}
    i = 0
    while i < len(a):
        k = a[i]; v = a[i + 1] if i + 1 < len(a) else None
        if k == '--glb': o['glb'] = v
        elif k == '--layers': o['layers'] = v
        elif k == '--height': o['height'] = float(v)
        elif k == '--out': o['out'] = v
        elif k == '--anim': o['anim'].append(v.split('=', 1))
        elif k == '--anim-glb': o['anim_glb'].append(v.split('=', 1))
        elif k == '--master-info': o['info'] = v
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


def world_bbox(objs, arm=None):
    """bounds of the evaluated (deformed) meshes in world space, in the armature's REST pose. Object.bound_box is not used:
    for a skinned mesh it can be stale in background mode, and it would include the walk pose of the current frame."""
    pp = arm.data.pose_position if arm else None
    if arm: arm.data.pose_position = 'REST'
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        oe = o.evaluated_get(dg); me = oe.to_mesh(); mw = oe.matrix_world
        for v in me.vertices:
            p = mw @ v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        oe.to_mesh_clear()
    if arm: arm.data.pose_position = pp; bpy.context.view_layer.update()
    return lo, hi


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
    return h.hexdigest()


def unparent_keep(o):
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw


def match_action(acts, src):
    """the importer may suffix action names (walk_loop_quaternius, walk_loop_quaternius_Armature, ...)"""
    exact = [a for a in acts if a.name == src]
    return exact[0] if exact else next((a for a in acts if a.name.startswith(src)), None)


def main():
    o = args(); clear_scene(); glb_hash = sha256(o['glb'])
    objs, acts = import_glb(o['glb'])
    # the glTF importer makes an "Icosphere" mesh as the bones' display shape: not part of the character
    shapes = {pb.custom_shape for x in objs if x.type == 'ARMATURE' for pb in x.pose.bones if pb.custom_shape}
    for x in objs:
        if x.type == 'ARMATURE':
            for pb in x.pose.bones: pb.custom_shape = None
    shape_names = {sh.name for sh in shapes}; n_shapes = len(shapes)
    objs = [x for x in objs if x.name not in shape_names]
    for nm in shape_names: bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)
    arms = [x for x in objs if x.type == 'ARMATURE']; meshes = [x for x in objs if x.type == 'MESH']
    if len(arms) != 1 or not meshes: raise SystemExit('import_ludo_base: expected 1 armature and a mesh, got %d armature(s), %d mesh(es)' % (len(arms), len(meshes)))
    arm = arms[0]; arm.name = 'Armature'; arm.data.name = 'Armature'
    if arm.parent: unparent_keep(arm)
    for m in meshes:
        if m.parent and m.parent != arm: unparent_keep(m); m.parent = arm; m.matrix_parent_inverse = arm.matrix_world.inverted()
    for x in objs:                                    # Ludo's empty "world" root and any other leftover empties
        if x.type == 'EMPTY' and not x.children: bpy.data.objects.remove(x, do_unlink=True)
    bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm); h = hi.z - lo.z
    if h <= 0: raise SystemExit('import_ludo_base: mesh has no height')
    s = o['height'] / h
    arm.scale = arm.scale * s; bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm)
    # feet on the origin; x/y centred on the pelvis (not the bbox, which the arms make lopsided) so turning in place is stable
    pel = arm.matrix_world @ arm.data.bones[0].head_local
    arm.location = arm.location - Vector((pel.x, pel.y, lo.z)); bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm)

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

    for im in bpy.data.images:                       # keep the GLB's textures inside the .blend: one self-contained master
        if not im.packed_file and im.source == 'FILE':
            try: im.pack()
            except RuntimeError: pass
    info = {'source_glb': os.path.relpath(o['glb']).replace(os.sep, '/'), 'source_glb_sha256': glb_hash, 'blender': bpy.app.version_string,
            'height_m': round(hi.z - lo.z, 4), 'scale': round(s, 6), 'feet_z': round(lo.z, 5), 'armature': arm.name,
            'bones': len(arm.data.bones), 'body_meshes': [m.name for m in meshes], 'layers': layer_ids, 'actions': named,
            'removed_bone_display_shapes': n_shapes}
    sc['sf_master'] = json.dumps(info)                # recorded inside the .blend too
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['info']: json.dump(info, open(o['info'], 'w'), indent=1)
    if sha256(o['glb']) != glb_hash: raise SystemExit('import_ludo_base: the GLB changed while building (it must never be written)')
    print('import_ludo_base: saved %s' % o['out'])
    print('  armature "%s", %d bones, scale %.4f, height %.3f m, feet z %.4f' % (arm.name, len(arm.data.bones), s, hi.z - lo.z, lo.z))
    print('  layers: %s' % ', '.join(layer_ids))
    print('  actions: %s' % ', '.join(named or ['(none)']))
    print('  next: blender -b %s -P tools/sprites3d/sf_render.py -- --config <config.json> --preview' % o['out'])


if __name__ == '__main__':
    main()
