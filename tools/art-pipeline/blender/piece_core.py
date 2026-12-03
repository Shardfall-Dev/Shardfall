"""Per-piece armour layers: turn a fitted outfit (fit_ludo_outfit.py + clean_hands.py output) into a .blend whose slot
collections (legs, feet, chest, arms, hands, hair) render one by one, each with a "core" holdout: a copy of the bare body,
unmasked and pulled in along its normals, so a far arm or leg behind the torso is still hidden while the piece's own
silhouette is never cut. The game stacks the pieces of different sets back to front (src/game.js h3Pieces), the way UO
stacks its paperdoll layers.

    blender -b FITTED_HANDS.blend -P tools/art-pipeline/blender/piece_core.py -- OUT.blend [--inset 0.025]"""
import bpy, sys

a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; inset = float(a[a.index('--inset') + 1]) if '--inset' in a else 0.025
body = [o for o in bpy.data.collections['body'].objects if o.type == 'MESH']
cc = bpy.data.collections.get('core') or bpy.data.collections.new('core')
if cc.name not in bpy.context.scene.collection.children: bpy.context.scene.collection.children.link(cc)
for b in body:
    c = b.copy(); c.data = b.data.copy(); c.name = 'sf_core_' + b.name; cc.objects.link(c)
    for m in list(c.modifiers):
        if m.type == 'MASK': c.modifiers.remove(m)   # the fit step hid the body under the garments; the core needs all of it
    d = c.modifiers.new('sf_inset', 'DISPLACE'); d.strength = -inset; d.mid_level = 0.0; d.direction = 'NORMAL'
    c.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
print('piece_core: saved %s (core inset %.3f m, %d body meshes)' % (out, inset, len(body)))
