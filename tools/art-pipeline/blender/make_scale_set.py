"""Bone and dragon armour (armor bible M14 "scale": bone and dragon share one master). Procedural, no Ludo: plates are cut out
of a copy of the body (so they carry the body's weights and follow every clip), lifted onto the surface of the fitted leather
outfit underneath (a ray along the skin normal finds the leather), given thickness with Solidify, and lashed: the cut edges
and the inside take a dark brown lashing material, and the leather between the plates shows as the brown joins.

    blender -b work/hero3d/male_outfit_leather_hands.blend -P tools/art-pipeline/blender/make_scale_set.py -- --pattern bone --out work/hero3d/male_outfit_bone_hands.blend

Input: a fitted leather outfit (fit_ludo_outfit.py + clean_hands.py), whose slot collections legs, feet, chest, arms, hands hold
the leather. Each slot gets its plates added to the same collection, so piece_core.py and the per-piece render work unchanged.
--pattern bone: pale ivory plates (EQ.FIXED.bone); --pattern dragon: the same geometry in red scale (EQ.FIXED.dragonscale),
its own set id so it can get its own art later. Plates by slot:
  chest  ribs across front and back (sloping down to the flanks), a sternum, vertebrae down the back
  arms   a two-lame pauldron over each shoulder, three bands on the upper arm, three long vambrace plates on the forearm
  hands  a plate on the back of each hand, knuckle plates on the fingers
  legs   three thigh bands (outer side), a knee cop, two long shin plates
  feet   an instep plate and a toe cap over the boot
Measurements come from the rig (bone heads), so the same script fits the male and the female body."""
import bpy, bmesh, math, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_armor_set as A

PAT = {'bone': ({'kind': 'fixed', 'ref': 'bone', 'rgb': '#e0d6bc', 'roughness': 0.75, 'pattern': 'bone'},
                {'kind': 'fixed', 'ref': 'lashing', 'rgb': '#4a3020', 'roughness': 0.95, 'pattern': 'leather'}),
       'dragon': ({'kind': 'fixed', 'ref': 'dragonscale', 'rgb': '#9a2c24', 'roughness': 0.6, 'pattern': 'scale'},
                  {'kind': 'fixed', 'ref': 'lashing', 'rgb': '#3a1a12', 'roughness': 0.95, 'pattern': 'leather'})}
SLOTS = ['chest', 'arms', 'hands', 'legs', 'feet']


def frac(x): return x - math.floor(x)


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; o = dict(zip([x.lstrip('-') for x in a[::2]], a[1::2]))
    pat, out = o.get('pattern'), o.get('out')
    if pat not in PAT or not out: raise SystemExit('make_scale_set: --pattern bone|dragon --out FILE')
    arm = bpy.data.objects['Armature']; body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    H = {b.name: arm.matrix_world @ b.head_local for b in arm.data.bones}
    plate = A.make_material('%s_plate' % pat, dict(PAT[pat][0]), 'R'); lash = A.make_material('%s_lashing' % pat, dict(PAT[pat][1]), 'B')
    mw = body.matrix_world; nmw = mw.to_3x3().inverted().transposed(); names = {g.index: g.name for g in body.vertex_groups}
    me0 = body.data
    V = []   # (index, world position, world normal, dominant bone)
    bones = set(arm.data.bones.keys())
    for v in me0.vertices:   # dominant bone; the fit step's own groups (sf_covered, the body mask) are not bones
        gs = [g for g in v.groups if names.get(g.group) in bones]
        if not gs: continue
        d = names.get(max(gs, key=lambda g: g.weight).group)
        V.append((v.index, mw @ v.co, (nmw @ v.normal).normalized(), d))
    child = {}
    for s in 'LR':
        child.update({s + '_Shoulder': s + '_Elbow', s + '_Elbow': s + '_Wrist', s + '_Hip': s + '_Knee', s + '_Knee': s + '_Ankle', s + '_Ankle': s + '_Foot'})

    def t_of(p, d):
        if d not in child: return None
        h0, h1 = H[d], H[child[d]]; ax = h1 - h0; return (p - h0).dot(ax) / ax.length_squared

    def bvh(slots):
        vs, ps = [], []
        for ob in [x for sl in slots for x in bpy.data.collections[sl].objects]:
            if ob.type != 'MESH': continue
            ev = ob.evaluated_get(dg); m = ev.to_mesh(); w = ev.matrix_world; k = len(vs)
            vs += [w @ v.co for v in m.vertices]; ps += [[k + i for i in p.vertices] for p in m.polygons]; ev.to_mesh_clear()
        return BVHTree.FromPolygons(vs, ps) if ps else None

    report = []

    def piece(name, slot, keep, lift=0.004, thick=0.009, default=0.014, reach=0.09, over=None):
        ids = set(i for i, p, n, d in V if keep(p, n, d))
        if len(ids) < 12: report.append('%s: %d vertices, skipped' % (name, len(ids))); return
        tree = bvh(over or [slot])
        me = me0.copy(); ob = bpy.data.objects.new('SCALE_' + name, me); bpy.context.scene.collection.objects.link(ob)
        ob.parent = body.parent; ob.matrix_world = mw.copy()
        for g in body.vertex_groups: ob.vertex_groups.new(name=g.name)
        ob.vertex_groups.remove(ob.vertex_groups['sf_covered']) if 'sf_covered' in ob.vertex_groups else None
        bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in ids], context='VERTS')
        dl = bm.verts.layers.deform.verify(); miss = 0; imw = mw.inverted()
        for v in bm.verts:   # prune tiny influences (the Ludo rig's foot bleed) and lift onto the leather
            dd = v[dl]; it = [(k, w) for k, w in dd.items() if w >= 0.01]; s = sum(w for _, w in it) or 1.0
            for k in list(dd.keys()): del dd[k]
            for k, w in it: dd[k] = w / s
            p = mw @ v.co; n = (nmw @ v.normal).normalized(); hit = tree.ray_cast(p - n * 0.01, n, reach) if tree else (None,)
            off = (hit[3] - 0.01) if hit[0] is not None else default
            if hit[0] is None: miss += 1
            v.co = imw @ (p + n * max(0.0, off))
        bm.to_mesh(me); bm.free()
        me.materials.clear(); me.materials.append(plate); me.materials.append(lash)
        for f in me.polygons: f.material_index = 0; f.use_smooth = True
        dsp = ob.modifiers.new('SF_Offset', 'DISPLACE'); dsp.strength = lift; dsp.mid_level = 0.0; dsp.direction = 'NORMAL'
        so = ob.modifiers.new('SF_Rim', 'SOLIDIFY'); so.thickness = thick; so.offset = 1.0; so.use_rim = True; so.material_offset = 1; so.material_offset_rim = 1
        am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = arm
        for c in list(ob.users_collection): c.objects.unlink(ob)
        bpy.data.collections[slot].objects.link(ob)
        report.append('%s: %d vertices, %d not over leather' % (name, len(me.vertices), miss))

    sp = lambda z: H['Spine1'].y + (H['Spine3'].y - H['Spine1'].y) * (z - H['Spine1'].z) / (H['Spine3'].z - H['Spine1'].z)
    TORSO = {'Spine1', 'Spine2', 'Spine3', 'L_Collar', 'R_Collar', 'Pelvis'}
    zlo, zhi = H['Spine1'].z - 0.03, H['Neck'].z - 0.035
    # chest: ribs (sloping down to the flanks), sternum, vertebrae
    piece('chest_ribs', 'chest', lambda p, n, d: d in TORSO and zlo < p.z < zhi and 0.032 < abs(p.x) < 0.2 and frac((p.z + 0.3 * abs(p.x) - zlo) / 0.05) < 0.6)
    piece('chest_sternum', 'chest', lambda p, n, d: d in TORSO and zlo + 0.04 < p.z < zhi and abs(p.x) < 0.024 and p.y < sp(p.z), lift=0.008)
    piece('chest_spine', 'chest', lambda p, n, d: d in TORSO and zlo < p.z < zhi and abs(p.x) < 0.026 and p.y > sp(p.z) and frac((p.z - zlo) / 0.036) < 0.62, lift=0.008)
    for s in 'LR':
        sx = 1 if s == "L" else -1; ov = Vector((sx, 0, 0))
        # arms: pauldron (two lames), upper-arm bands, vambrace
        piece(s + '_pauldron', 'arms', lambda p, n, d, s=s, sx=sx: ((d == s + '_Shoulder' and t_of(p, d) < 0.30) or (d == s + '_Collar' and abs(p.x) > 0.13)) and n.z > -0.15
              and not (0.13 < (t_of(p, s + '_Shoulder') or 0) < 0.155), lift=0.012, thick=0.011, over=['arms', 'chest'])
        piece(s + '_upperarm', 'arms', lambda p, n, d, s=s: d == s + '_Shoulder' and 0.36 < t_of(p, d) < 0.93 and frac((t_of(p, d) - 0.36) / 0.19) < 0.72)
        piece(s + '_vambrace', 'arms', lambda p, n, d, s=s: d == s + '_Elbow' and 0.08 < t_of(p, d) < 0.94 and frac((t_of(p, d) - 0.08) / 0.29) < 0.84)
        # hands: back of the hand and the knuckles (the back of a relaxed hand faces out)
        fingers = {b.name for b in arm.data.bones if b.parent and b.parent.name == s + '_Wrist'}
        piece(s + '_hand', 'hands', lambda p, n, d, s=s, ov=ov: d == s + "_Wrist" and n.dot(ov) > 0.35, lift=0.003, thick=0.006, default=0.008, reach=0.03)
        piece(s + '_knuckles', 'hands', lambda p, n, d, f=fingers, ov=ov: d in f and n.dot(ov) > 0.2, lift=0.003, thick=0.005, default=0.008, reach=0.03)
        # legs: thigh bands (not on the inner thigh), knee cop, shin plates
        piece(s + '_thigh', 'legs', lambda p, n, d, s=s, sx=sx: d == s + '_Hip' and 0.12 < t_of(p, d) < 0.86 and frac((t_of(p, d) - 0.12) / 0.25) < 0.72 and n.x * sx > -0.45)
        piece(s + '_knee', 'legs', lambda p, n, d, s=s: ((d == s + '_Knee' and t_of(p, d) < 0.11) or (d == s + '_Hip' and t_of(p, d) > 0.9)) and n.y < -0.2, lift=0.012, thick=0.011)
        piece(s + '_shin', 'legs', lambda p, n, d, s=s: d == s + '_Knee' and 0.15 < t_of(p, d) < 0.86 and n.y < -0.05 and frac((t_of(p, d) - 0.15) / 0.36) < 0.9)
        # feet: instep and toe cap over the boot
        piece(s + '_instep', 'feet', lambda p, n, d, s=s: d == s + '_Ankle' and n.y < -0.25 and n.z > -0.2 and p.z > 0.035, lift=0.004)
        piece(s + '_toe', 'feet', lambda p, n, d, s=s: d == s + '_Foot' and n.z > 0.15, lift=0.003)
    arm.data.pose_position = 'POSE'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
    print('make_scale_set: %s -> %s\n  %s' % (pat, out, '\n  '.join(report)))


main()
