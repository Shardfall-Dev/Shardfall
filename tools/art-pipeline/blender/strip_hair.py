"""Helmed outfit variant: take the hair off a merged outfit (merge_outfit.py output) and keep the face, so a helmet sheet drawn over
it shows no hair round its rim (NPCs wear whole-outfit sheets; their head is part of the outfit, docs/art/ARMOR_BIBLE.md).

    blender -b WORK/<body>_outfit_<set>.blend -P tools/art-pipeline/blender/strip_hair.py -- OUT.blend [--report R.json]

The Ludo dressed figure paints hair and face on one head mesh with one texture, and fit_ludo_outfit.py puts every face bound
mostly to the Head joint in the "hair" slot (object ludo_<set>_hair). Hair and face share no vertex group or material, so they are
split per face by texture colour plus position on the head:
  · skin or hair: a two-colour k-means over the faces' texture colours (hue, saturation, value at the mean of the corners' UVs),
    seeded from the cheeks (skin) and the crown (hair), then a two-pass majority over neighbouring faces against speckle; a head
    painted in one tone (the two colours under 0.08 apart) falls back to the brow line;
  · the front of the face: in front of the head's centre (the rest pose faces -Y) and below the brow line,
    so eyes, brows, lips and a beard stay even though they are not skin-coloured;
  · everything else on the head is deleted: the hair, and all of the head above the brow (any helmet covers the forehead, and a
    light head of hair can pass for skin).
A face whose dominant joint is Neck (fit_ludo_outfit puts it in chest) is never touched, so the neck closes the gap under any helm."""
import bpy, bmesh, colorsys, json, sys
import numpy as np
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
out = a[0]; rep = a[a.index('--report') + 1] if '--report' in a else None
BROW = float(a[a.index('--brow') + 1]) if '--brow' in a else 0.62   # brow height, as a fraction of the head piece from its lowest to its highest point
FRONT = float(a[a.index('--front') + 1]) if '--front' in a else 0.35   # where the face begins: how far in front of the head's centre, as a fraction of its front half


def tex_of(mat):
    if not mat or not mat.node_tree: return None
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and any(l.to_socket.name == 'Base Color' for o in n.outputs for l in o.links): return n.image
    return next((n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)


oc = bpy.data.collections.get('outfit')
heads = [ob for ob in (oc.objects if oc else []) if ob.type == 'MESH' and ob.name.split('.')[0].endswith('_hair')]
if not heads: raise SystemExit('strip_hair: no *_hair piece in the "outfit" collection (run merge_outfit.py first)')
R = {'pieces': []}
for ob in heads:
    me = ob.data; mw = ob.matrix_world; uvl = me.uv_layers.active.data
    samp = {}
    for i, m in enumerate(me.materials):
        img = tex_of(m)
        if img:
            w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
            samp[i] = (lambda px, w, h: lambda u, v: px[min(h - 1, max(0, int((v % 1.0) * h))), min(w - 1, max(0, int((u % 1.0) * w))), :3])(px, w, h)
    C = np.array([np.mean([tuple(mw @ me.vertices[v].co) for v in p.vertices], axis=0) for p in me.polygons])
    col = []
    for p in me.polygons:
        f = samp.get(p.material_index)
        col.append(np.mean([f(*uvl[li].uv) for li in p.loop_indices], axis=0) if f else None)
    hsv = np.array([colorsys.rgb_to_hsv(*c) if c is not None else (0.0, 0.0, 0.0) for c in col]); X = np.c_[hsv[:, 0] * 2.0, hsv[:, 1], hsv[:, 2]]   # hue weighs double: a red or blond head still parts from skin
    ctr = C.mean(axis=0); z0, z1 = C[:, 2].min(), C[:, 2].max(); zt = (C[:, 2] - z0) / max(z1 - z0, 1e-6)
    fw = np.array([0.0, -1.0, 0.0])   # the masters face -Y in their rest pose (import_ludo_base.py), as do the fitted outfits
    d = (C - ctr) @ fw; dn = d / max(d.max(), 1e-6)
    seed_s = (dn > .45) & (zt > .2) & (zt < .45); seed_h = zt > .88   # cheeks and nose are skin, the crown is hair (or a bald scalp: then the two seeds agree)
    m = [X[seed_s].mean(axis=0), X[seed_h].mean(axis=0)]
    for _ in range(12):   # two-colour k-means from those seeds; distances scaled by each cluster's spread
        sd = [np.maximum(X[l].std(axis=0), .03) if l.sum() > 8 else np.full(3, .1) for l in ((lab == 0), (lab == 1))] if _ else [np.full(3, .1)] * 2
        dist = np.stack([np.sqrt((((X - m[k]) / sd[k]) ** 2).sum(axis=1)) for k in (0, 1)], axis=1); lab = dist.argmin(axis=1)
        m = [X[lab == k].mean(axis=0) if (lab == k).any() else m[k] for k in (0, 1)]
    sep = float(np.linalg.norm(m[0] - m[1]))
    hair = lab == 1 if sep > .08 else zt > BROW   # a head painted in one tone (a bald or skin-blond scalp): the brow line alone
    nb = [[] for _ in me.polygons]; ek = {}
    for p in me.polygons:
        for e in p.edge_keys: ek.setdefault(e, []).append(p.index)
    for fs in ek.values():
        for i in fs: nb[i] += [j for j in fs if j != i]
    for _ in range(2):   # majority of the neighbours: no speckles of hair on the cheek or of skin in the hair
        hair = np.array([(hair[i] if not nb[i] else (np.mean(hair[nb[i]]) > .5 if abs(np.mean(hair[nb[i]]) - .5) > .2 else hair[i])) for i in range(len(hair))])
    skin = ~hair
    face = (dn > FRONT) & (zt < BROW)
    keep = (skin & (zt < BROW)) | face   # above the brow everything goes: any helmet covers the forehead, and light hair can pass for skin
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in range(len(keep)) if not keep[i]], context='FACES'); bm.to_mesh(me); bm.free()
    r = {'object': ob.name, 'faces': int(len(keep)), 'kept_skin': int(skin.sum()), 'separation': round(sep, 3), 'kept_front': int((face & ~skin).sum()), 'hair_removed': int((~keep).sum()),
         'facing': [round(float(x), 3) for x in fw], 'brow_z': round(float(z0 + BROW * (z1 - z0)), 4)}
    R['pieces'].append(r); print('strip_hair:', json.dumps(r))
bpy.context.scene['sf_strip_hair'] = json.dumps(R)
if rep: json.dump(R, open(rep, 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(out) if out.startswith('//') else out, compress=True, copy=True)
print('strip_hair: saved', out)
