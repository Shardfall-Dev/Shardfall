"""Split a creature's single painted material into mask materials, so sf_render.py can write R/G/B material masks for
colour variants (an orc with ash-grey or dark skin, the same cleaver and leather).

    blender -b work/orc.blend -P tools/art-pipeline/blender/creature_masks.py -- --config tools/art-pipeline/configs/orc.json --out work/orc_masked.blend [--report work/orc_masks.json]

Ludo models come with one material and one base-colour texture. For every face this samples the texture at the face's
corners and centre (UV), turns the colour into hue / saturation / value and takes the first class of the config's
"mask_classes" that matches the majority of the samples:

    "mask_classes": [ {"kind": "primary", "hue": [45, 165], "sat": [0.16, 1.0], "val": [0.10, 1.0]} ]

hue in degrees (a range like [340, 20] wraps through red), sat and val 0..1. Faces that match no class are "fixed".
Each kind gets its own copy of the original material, tagged sf = primary / secondary / fixed; the colour render is
unchanged (the copies share the same nodes and texture), only sf_render's mask pass sees the split. The input .blend is
never written over. Pure bpy + numpy (Blender ships numpy)."""
import bpy, colorsys, json, os, sys
import numpy as np


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'config': None, 'out': None, 'report': None}
    for i in range(0, len(a) - 1, 2): o[a[i].lstrip('-')] = a[i + 1]
    if not o['config'] or not o['out']: raise SystemExit('creature_masks: --config and --out are required')
    if os.path.abspath(o['out']) == os.path.abspath(bpy.data.filepath): raise SystemExit('creature_masks: refusing to overwrite the input .blend')
    return o


def base_image(mat):
    """the image feeding the Principled BSDF's Base Color, directly or through a few nodes"""
    if not mat or not mat.node_tree: return None
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf: return None
    todo, seen = [bsdf.inputs['Base Color']], set()
    while todo:
        s = todo.pop()
        for l in s.links:
            n = l.from_node
            if n in seen: continue
            seen.add(n)
            if n.type == 'TEX_IMAGE' and n.image: return n.image
            todo += [i for i in n.inputs if i.is_linked]
    return None


def in_hue(h, rng):
    a, b = rng
    return (a <= h <= b) if a <= b else (h >= a or h <= b)


def classify(rgb, classes):
    h, s, v = colorsys.rgb_to_hsv(*rgb); h *= 360
    for c in classes:
        if in_hue(h, c.get('hue', [0, 360])) and c.get('sat', [0, 1])[0] <= s <= c.get('sat', [0, 1])[1] and c.get('val', [0, 1])[0] <= v <= c.get('val', [0, 1])[1]:
            return c['kind']
    return 'fixed'


def main():
    o = args(); cfg = json.load(open(o['config'])); classes = cfg.get('mask_classes') or []
    if not classes: raise SystemExit('creature_masks: the config has no "mask_classes"')
    body = bpy.data.collections.get('body')
    meshes = [x for x in (body.all_objects if body else bpy.data.objects) if x.type == 'MESH']
    report = {'config': os.path.basename(o['config']), 'classes': classes, 'meshes': {}}
    for ob in meshes:
        me = ob.data
        if len(me.materials) != 1: print('creature_masks: %s has %d materials, skipped (expects one painted material)' % (ob.name, len(me.materials))); continue
        src = me.materials[0]; im = base_image(src)
        if not im or not me.uv_layers.active: print('creature_masks: %s has no base-colour texture or UVs, skipped' % ob.name); continue
        w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(h, w, 4)
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        def sample(u, v):
            x = int((u % 1.0) * (w - 1)); y = int((v % 1.0) * (h - 1)); return px[y, x, :3]
        mats = {}
        def mat_for(kind):
            if kind not in mats:
                m = src.copy(); m.name = '%s_%s' % (src.name, kind); m['sf'] = kind; mats[kind] = m
            return mats[kind]
        kinds = []
        for p in me.polygons:
            li = list(p.loop_indices); pts = [uv[i] for i in li]; c = np.mean(pts, axis=0)
            votes = [classify(sample(*q), classes) for q in pts + [c]]
            kinds.append(max(set(votes), key=votes.count))
        order = ['fixed'] + sorted({k for k in kinds if k != 'fixed'})
        me.materials.clear()
        for k in order: me.materials.append(mat_for(k))
        idx = {k: i for i, k in enumerate(order)}
        mi = np.array([idx[k] for k in kinds], np.int32); me.polygons.foreach_set('material_index', mi); me.update()
        counts = {k: kinds.count(k) for k in order}
        report['meshes'][ob.name] = {'faces': len(kinds), 'by_kind': counts, 'texture': im.name, 'texture_size': [w, h]}
        print('creature_masks: %s: %s' % (ob.name, ', '.join('%s %d (%.0f%%)' % (k, n, 100 * n / len(kinds)) for k, n in counts.items())))
    if not report['meshes']: raise SystemExit('creature_masks: nothing was split')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['report']: json.dump(report, open(o['report'], 'w'), indent=1)
    print('creature_masks: saved', o['out'])


if __name__ == '__main__':
    main()
