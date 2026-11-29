"""Give a fitted Ludo outfit (fit_ludo_outfit.py output) clean hands. The dressed figure's own hands come out of the retarget
mangled: Ludo's finger joints do not match the master's, so fingers melt into mittens or splay into spikes, and the master's
finger bones cannot be trusted on it. At sprite size (a hand is 8-10 px of a 128 px cell) a hand reads as a fist, so this
swaps every dressed hand for one clean, shared fist: a closed glove built from a few rounded volumes fused into one smooth
surface, bound rigidly to the wrist (like the weapon it holds), with a cuff that covers the cut sleeve end.

    blender -b FITTED.blend -P tools/art-pipeline/blender/clean_hands.py -- --out OUT.blend [--hands glove|skin] [--color auto|#rrggbb]
        [--cuff 1] [--metal 0..1] [--name ludo_leather]

  --hands glove   a leather/cloth/metal glove in one tint (auto: the median colour of the dressed glove it replaces) with a cuff
  --hands skin    a bare fist in the master's skin colour, no cuff (for outfits without gloves)
Steps: drop the dressed faces past the wrist (a sleeve or cuff above it stays), build both fists in the rest pose from the
master's wrist and knuckle joints, mask the master hand under the body's sf_covered mask, and record the hands piece in the
scene's sf_armor_outfit report."""
import bpy, bmesh, colorsys, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

KNUCKLES = {'L': (13, 22), 'R': (32, 41)}   # index and little finger base bones per hand (SMPL-H order on Ludo's rig)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'out': None, 'hands': 'glove', 'color': 'auto', 'cuff': 1.0, 'name': None, 'voxel': 0.004, 'metal': 0.0}
    for i in range(0, len(a), 2):
        k = a[i].lstrip('-').replace('-', '_'); o[k] = float(a[i + 1]) if k in ('cuff', 'voxel', 'metal') else a[i + 1]
    if not o['out']: raise SystemExit(__doc__)
    return o


def tex_sampler(mat):
    """texture lookup returning linear RGB (byte images hold sRGB values)"""
    if not mat or not mat.node_tree: return None
    img = next((nd.image for nd in mat.node_tree.nodes if nd.type == 'TEX_IMAGE' and nd.image), None)
    if not img: return None
    w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
    if not img.is_float: px = np.power(np.clip(px, 0, 1), 2.2)
    return lambda u, v: px[min(h - 1, max(0, int((v % 1.0) * h))), min(w - 1, max(0, int((u % 1.0) * w)))]


def ellipsoid(bm, centre, axes, radii, seg=16):
    """axes: three unit vectors, radii along them"""
    M = Matrix((axes[0] * radii[0], axes[1] * radii[1], axes[2] * radii[2])).transposed().to_4x4(); M.translation = centre
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=1.0, matrix=M)


def build_fist(arm, sd, name):
    """one closed fist in world space, rest pose, from the master's wrist and knuckles"""
    aw = arm.matrix_world; B = arm.data.bones
    W = aw @ B[sd + '_Wrist'].head_local; E = aw @ B[sd + '_Elbow'].head_local
    i0, i1 = KNUCKLES[sd]; KI, KP = aw @ B['bone_%d' % i0].head_local, aw @ B['bone_%d' % i1].head_local
    Pc = (KI + KP) / 2; L = (Pc - W).length; width = (KP - KI).length
    f = (Pc - W).normalized(); k = KP - KI; k = (k - f * k.dot(f)).normalized(); n = f.cross(k).normalized()
    # palm towards the body's centre line (the rest pose has the palms on the thighs)
    if n.dot(Vector((-1.0 if W.x > 0 else 1.0, 0, 0))) < 0: n = -n
    bm = bmesh.new()
    ellipsoid(bm, W + f * 0.50 * L, (f, k, n), (0.62 * L, 0.5 * width + 0.016, 0.27 * L))            # palm and back of the hand
    for i, (dl, sc) in enumerate(((0.00, 0.95), (0.04, 1.0), (0.02, 0.97), (-0.04, 0.88))):   # four curled fingers, index to little
        x = (i - 1.5) / 4.0 * (width + 0.016)
        ellipsoid(bm, W + f * (1.00 + dl) * L + n * 0.15 * L + k * x, (f, k, n), (0.33 * L * sc, (width + 0.016) / 8 + 0.005, 0.36 * L * sc))
    td = (f * 0.55 - k * 0.45 + n * 0.55).normalized(); tk = td.cross(n).normalized(); tn = tk.cross(td).normalized()
    ellipsoid(bm, W + f * 0.62 * L + n * 0.30 * L - k * (0.5 * width), (td, tk, tn), (0.40 * L, 0.13 * L, 0.13 * L))   # thumb over the fingers
    ellipsoid(bm, W + f * 0.05 * L, (f, k, n), (0.22 * L, 0.5 * width - 0.002, 0.26 * L))             # wrist
    me = bpy.data.meshes.new('%s_fist_%s' % (name, sd)); bm.to_mesh(me); bm.free()
    return me


def fuse(me, voxel):
    """overlapping volumes -> one clean closed surface (voxel remesh, then a light smooth)"""
    ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob)
    r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    s = ob.modifiers.new('s', 'SMOOTH'); s.factor = 0.6; s.iterations = 4
    dg = bpy.context.evaluated_depsgraph_get(); out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me)
    return out


def main():
    o = args(); arm = bpy.data.objects['Armature']; aw = arm.matrix_world
    body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    rep = json.loads(bpy.context.scene.get('sf_armor_outfit', '{}') or '{}'); name = o['name']
    if not name:   # the outfit's objects are <name>_<slot> in the slot collections (the report may belong to a later weapon pass)
        for sl in ('chest', 'hands', 'arms', 'legs'):
            ob = next((x for x in (bpy.data.collections[sl].objects if sl in bpy.data.collections else []) if x.name.endswith('_' + sl)), None)
            if ob: name = ob.name[:-len(sl) - 1]; break
        name = name or rep.get('outfit') or 'outfit'
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    J = {sd: (aw @ arm.data.bones[sd + '_Elbow'].head_local, aw @ arm.data.bones[sd + '_Wrist'].head_local) for sd in 'LR'}

    def along(p, sd):
        e, w = J[sd]; ax = w - e; return (p - e).dot(ax) / ax.length_squared

    def radial(p, sd):
        e, w = J[sd]; t = along(p, sd); return (p - (e + (w - e) * t)).length

    def hand_side(p):
        for sd in 'LR':
            e, w = J[sd]; t = along(p, sd)
            if 0.5 < t < 1.9 and (p - (e + (w - e) * t)).length < 0.16: return sd, t   # the hand runs on past the wrist, along the forearm
        return None, 0.0

    # 1. dressed hand faces out (glove colour sampled first); sleeve radius near the wrist measured for the cuff
    outfit = [x for x in bpy.data.objects if x.type == 'MESH' and x.name.startswith(name + '_') and x is not body]
    cols, cut, sleeve = [], 0, {'L': [], 'R': []}
    HV = {}
    for ob in outfit:
        P = [ob.matrix_world @ v.co for v in ob.data.vertices]; HV[ob.name] = [(sd, t, radial(p, sd) if sd else 0.0) for p, (sd, t) in zip(P, map(hand_side, P))]
        sleeve['L'] += [r for sd, t, r in HV[ob.name] if sd == 'L' and 0.80 <= t < 0.90]; sleeve['R'] += [r for sd, t, r in HV[ob.name] if sd == 'R' and 0.80 <= t < 0.90]
    med = {sd: float(np.median(sleeve[sd])) if sleeve[sd] else 0.05 for sd in 'LR'}
    for ob in outfit:
        me = ob.data; hv = HV[ob.name]
        # past the wrist: the old glove; near the wrist and far off the forearm: faces Ludo bound to the hand that the retarget
        # stretched into shards
        isg = [sd is not None and (t >= 0.92 or (t >= 0.70 and r > 1.45 * med[sd])) for sd, t, r in hv]
        samp = {i: tex_sampler(m) for i, m in enumerate(me.materials)}; uvl = me.uv_layers.active.data if me.uv_layers.active else None
        drop = []
        for pl in me.polygons:
            if sum(isg[v] for v in pl.vertices) * 2 > len(pl.vertices):
                drop.append(pl.index)
                if uvl and samp.get(pl.material_index) and all(hv[v][1] >= 0.92 for v in pl.vertices):
                    uv = np.mean([uvl[li].uv for li in pl.loop_indices], axis=0); cols.append(samp[pl.material_index](uv[0], uv[1]))
        if not drop: continue
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in drop], context='FACES'); bm.to_mesh(me); bm.free(); cut += len(drop)
    for ob in outfit:
        if ob.name in bpy.data.objects and not ob.data.polygons: bpy.data.objects.remove(ob, do_unlink=True)
    if o['hands'] == 'skin':
        bs = tex_sampler(body.data.materials[0]); uvl = body.data.uv_layers.active.data; sk = []
        for pl in body.data.polygons:
            sd, t = hand_side(body.matrix_world @ pl.center)
            if sd and t > 1.0: uv = np.mean([uvl[li].uv for li in pl.loop_indices], axis=0); sk.append(bs(uv[0], uv[1]))
        tint = tuple(np.median(np.array(sk), axis=0)) if sk else (0.55, 0.36, 0.25)
    elif o['color'] != 'auto': tint = tuple((int(o['color'].lstrip('#')[i:i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))
    elif cols:
        c = np.median(np.array(cols), axis=0); hh, ss, vv = colorsys.rgb_to_hsv(*c); tint = colorsys.hsv_to_rgb(hh, min(1.0, ss * 1.05), vv * 0.9)
    else: tint = (0.10, 0.05, 0.025)
    hexc = '#%02x%02x%02x' % tuple(round(255 * (max(0.0, x) ** (1 / 2.2))) for x in tint)
    print('clean_hands: %s: cut %d dressed hand faces, %s colour %s' % (name, cut, o['hands'], hexc))
    # 2. the fists (and cuffs), one object in the hands layer
    old = bpy.data.objects.get(name + '_hands')
    if old: old.name = name + '_cuffs'; old.data.name = old.name   # what is left of the dressed glove: the cuff above the wrist
    for p in rep.get('pieces', []):
        if p.get('object') == name + '_hands': p['object'] = name + '_cuffs'; p['ref'] = name + '.cuffs'
    bm_all = bmesh.new(); groups = []   # per vertex: [(bone, weight)]
    for sd in 'LR':
        me = fuse(build_fist(arm, sd, name), o['voxel'])
        base = len(bm_all.verts); bm_all.from_mesh(me); bpy.data.meshes.remove(me)
        groups += [[(sd + '_Wrist', 1.0)]] * (len(bm_all.verts) - base)
        if o['hands'] == 'glove' and o['cuff'] > 0:
            # a glove cuff from 0.84 of the forearm, just outside the sleeve end, tapering into the fist's wrist; weighted like the
            # sleeve it covers
            e, w = J[sd]; ax = (w - e).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u)
            r0 = med[sd] * 1.08 + 0.006
            rw = 0.5 * (aw @ arm.data.bones['bone_%d' % KNUCKLES[sd][0]].head_local - aw @ arm.data.bones['bone_%d' % KNUCKLES[sd][1]].head_local).length
            rings = [(0.84, r0), (0.92, r0 * 1.03), (0.99, max(rw + 0.01, r0 * 0.9)), (1.04, rw + 0.004)]; seg = 20; ring_v = []
            for t, r in rings:
                c = e + (w - e) * t
                ring_v.append([bm_all.verts.new(c + (u * math.cos(2 * math.pi * i / seg) + v * math.sin(2 * math.pi * i / seg)) * r) for i in range(seg)])
                kf = min(1.0, max(0.0, (t - 0.80) / 0.17))
                groups += [[(sd + '_Wrist', kf), (sd + '_Elbow', 1 - kf)] if kf < 1 else [(sd + '_Wrist', 1.0)]] * seg
            for a, b in zip(ring_v, ring_v[1:]):
                for i in range(seg): bm_all.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    hm = bpy.data.meshes.new(name + '_hands'); bm_all.to_mesh(hm); bm_all.free()
    for p in hm.polygons: p.use_smooth = True
    hob = bpy.data.objects.new(name + '_hands', hm); bpy.data.collections['hands'].objects.link(hob)
    if hob.name != name + '_hands': hob.name = name + '_hands'
    for i, gs in enumerate(groups):
        for g, w in gs:
            if w > 0: (hob.vertex_groups.get(g) or hob.vertex_groups.new(name=g)).add([i], w, 'REPLACE')
    hob.parent = arm; hob.matrix_parent_inverse = arm.matrix_world.inverted()
    md = hob.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    m = bpy.data.materials.new(name + '_hands'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*tint, 1.0); b.inputs['Roughness'].default_value = 0.6 if o['hands'] == 'glove' else 0.55
    b.inputs['Metallic'].default_value = o['metal']; hm.materials.append(m)
    if o['metal'] > 0: b.inputs['Roughness'].default_value = 0.4
    m['sf'] = 'primary'; m['sf_kind'] = 'hand_' + o['hands']; m['sf_ref'] = ''
    # 3. master hand masked (it would poke through the fist)
    hand = [v.index for v in body.data.vertices if (lambda s: s[0] and s[1] >= 0.9)(hand_side(body.matrix_world @ v.co))]
    vg = body.vertex_groups.get('sf_covered') or body.vertex_groups.new(name='sf_covered'); vg.add(hand, 1.0, 'REPLACE')
    if not any(x.type == 'MASK' and x.vertex_group == 'sf_covered' for x in body.modifiers):
        x = body.modifiers.new('sf_covered', 'MASK'); x.vertex_group = 'sf_covered'; x.invert_vertex_group = True
        body.modifiers.move(body.modifiers.find(x.name), 0)
    pieces = [p for p in rep.get('pieces', []) if bpy.data.objects.get(p.get('object', ''))]
    pieces.append({'ref': '%s.hands' % name, 'slot': 'hands', 'kind': 'fist_' + o['hands'], 'object': hob.name, 'faces': len(hm.polygons),
                   'channels': {'primary': 'tint'}, 'tint': hexc, 'game_items': []})
    rep['pieces'] = pieces; rep['hands'] = {'mode': o['hands'], 'tint': hexc, 'cut_faces': cut}
    bpy.context.scene['sf_armor_outfit'] = json.dumps(rep)
    arm.data.pose_position = 'POSE'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True, copy=True)
    print('clean_hands: saved %s (hands %d faces)' % (o['out'], len(hm.polygons)))


if __name__ == '__main__':
    main()
