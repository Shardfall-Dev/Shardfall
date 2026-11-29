"""Move a fitted outfit's slot collections (fit_ludo_outfit.py + clean_hands.py output) into one "outfit" collection, so the
whole dressed figure renders as one layer.

    blender -b FITTED.blend -P tools/art-pipeline/blender/merge_outfit.py -- OUT.blend"""
import bpy, sys

out = sys.argv[sys.argv.index('--') + 1]
oc = bpy.data.collections.get('outfit') or bpy.data.collections.new('outfit')
if oc.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(oc)
for s in ('legs', 'feet', 'chest', 'arms', 'hands', 'hair', 'trousers', 'shirt', 'robe', 'tunic', 'belt', 'neck', 'beard', 'head', 'cloak'):
    c = bpy.data.collections.get(s)
    if not c: continue
    for o in list(c.objects): c.objects.unlink(o); oc.objects.link(o)
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
