"""Add a TEST proxy outfit to a copy of the Hero master .blend, to exercise layered rendering (occlusion, sync, masks).

    blender -b work/hero_male.blend -P tools/art-pipeline/blender/make_test_outfit.py -- --out work/hero_male_test_outfit.blend

These are deliberately plain proxies, NOT production art. Every object is named TEST_* and goes into the layer collection of
its slot (made by import_ludo_base.py from configs/hero_male.json):

  skinned (bend with the body)   tunic, trousers, cloak, hair, beard
      Cut out of a copy of the body mesh, so they carry the body's own vertex groups and Armature modifier: they deform with
      exactly the same weights as the skin underneath (no transfer error, no drift between layers). Pushed off the skin with a
      Displace modifier *before* the Armature modifier. Influences below --prune (default 0.01) are removed and the rest
      renormalised, which also drops the tiny R_Foot weight bleed the Ludo rig has on most of the body.
  rigid (follow one bone)        helmet (Head), sword (R_Wrist), shield (L_Elbow)
      Ordinary meshes with the custom property sf_bone; sf_render.py parents them to that bone in the rest pose.

Each piece has two materials tagged sf = primary / secondary / fixed so the R/G/B mask pass can be checked.
The master .blend is opened read-only and never saved over (the output path must differ)."""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'out': None, 'prune': 0.01}
    for i in range(0, len(a), 2):
        k = a[i].lstrip('-')
        o[k] = float(a[i + 1]) if k == 'prune' else a[i + 1]
    if not o['out']: raise SystemExit('make_test_outfit: --out is required')
    if os.path.abspath(o['out']) == os.path.abspath(bpy.data.filepath): raise SystemExit('make_test_outfit: refusing to overwrite the master')
    return o


def mat(name, rgb, kind, rough=0.8, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m['sf'] = kind
    return m


def link(ob, layer):
    for c in list(ob.users_collection): c.objects.unlink(ob)
    bpy.data.collections[layer].objects.link(ob)


def bone_head(arm, name): return arm.matrix_world @ arm.data.bones[name].head_local
def bone_tail(arm, name): return arm.matrix_world @ arm.data.bones[name].tail_local


def skinned_piece(body, arm, name, layer, keep, offset, mats, prune, split=None):
    """copy the body, keep the vertices for which keep(world_co, dominant_bone) is true, push off the skin by offset metres"""
    me = body.data.copy(); ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = body.parent; ob.matrix_world = body.matrix_world.copy()
    names = {g.index: g.name for g in body.vertex_groups}
    for g in body.vertex_groups: ob.vertex_groups.new(name=g.name)
    mw = body.matrix_world
    bm = bmesh.new(); bm.from_mesh(me); dl = bm.verts.layers.deform.verify()
    drop = []
    for v in bm.verts:
        d = v[dl]; dom = names[max(d.items(), key=lambda kv: kv[1])[0]] if d.items() else None
        if not keep(mw @ v.co, dom): drop.append(v)
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    # prune tiny influences and renormalise
    pruned = 0
    for v in bm.verts:
        d = v[dl]; items = list(d.items()); kept = [(k, w) for k, w in items if w >= prune]
        if len(kept) < len(items):
            pruned += len(items) - len(kept); s = sum(w for _, w in kept) or 1.0
            for k, _ in items: del d[k]
            for k, w in kept: d[k] = w / s
    # two materials: split(face_centre_world) -> True gives material 1 (the secondary / trim)
    me.materials.clear()
    for m in mats: me.materials.append(m)
    for f in bm.faces: f.material_index = 1 if (split and len(mats) > 1 and split(mw @ f.calc_center_median())) else 0
    bm.to_mesh(me); bm.free()
    arm_mod = None
    for m in body.modifiers:
        if m.type == 'ARMATURE': arm_mod = m
    disp = ob.modifiers.new('SF_Offset', 'DISPLACE'); disp.strength = offset; disp.mid_level = 0.0; disp.direction = 'NORMAL'
    am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = arm_mod.object if arm_mod else arm
    link(ob, layer)
    return ob, len(me.vertices), pruned


def rigid_piece(name, layer, bone, mats, build):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); build(bm); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob['sf_bone'] = bone
    link(ob, layer); return ob


def main():
    o = args(); arm = bpy.data.objects['Armature']
    body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    head = bone_head(arm, 'Head'); top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    sp3 = bone_head(arm, 'Spine3'); pel = bone_head(arm, 'Pelvis')
    hh = top - head.z
    TORSO = {'Pelvis', 'Spine1', 'Spine2', 'Spine3', 'L_Collar', 'R_Collar', 'L_Shoulder', 'R_Shoulder', 'L_Hip', 'R_Hip'}
    LEGS = {'L_Hip', 'R_Hip', 'L_Knee', 'R_Knee', 'L_Ankle', 'R_Ankle', 'Pelvis'}
    report = {'pieces': []}

    def add(r, kind, bone=None):
        ob = r[0] if isinstance(r, tuple) else r
        e = {'name': ob.name, 'layer': ob.users_collection[0].name, 'kind': kind}
        if isinstance(r, tuple): e.update(vertices=r[1], pruned_influences=r[2])
        if bone: e['sf_bone'] = bone
        report['pieces'].append(e)

    linen = mat('TEST_tunic_cloth', (0.55, 0.16, 0.12), 'primary'); trim = mat('TEST_tunic_trim', (0.75, 0.62, 0.25), 'secondary')
    add(skinned_piece(body, arm, 'TEST_tunic', 'tunic',
                      lambda p, d: d in TORSO and 0.72 < p.z < sp3.z + 0.20 and not (d in ('L_Shoulder', 'R_Shoulder') and abs(p.x) > 0.30),
                      0.018, [linen, trim], o['prune'], split=lambda c: c.z < 0.80 or c.z > sp3.z + 0.14), 'skinned')
    wool = mat('TEST_trousers_wool', (0.22, 0.25, 0.32), 'primary'); band = mat('TEST_trousers_band', (0.35, 0.22, 0.12), 'secondary')
    add(skinned_piece(body, arm, 'TEST_trousers', 'trousers', lambda p, d: d in LEGS and 0.12 < p.z < pel.z + 0.06,
                      0.012, [wool, band], o['prune'], split=lambda c: c.z < 0.20), 'skinned')
    cl = mat('TEST_cloak_cloth', (0.12, 0.30, 0.16), 'primary'); cll = mat('TEST_cloak_lining', (0.55, 0.50, 0.40), 'secondary')
    add(skinned_piece(body, arm, 'TEST_cloak', 'cloak', lambda p, d: d in TORSO | {'Neck'} and p.y > sp3.y + 0.02 and 0.85 < p.z < sp3.z + 0.18,
                      0.06, [cl, cll], o['prune'], split=lambda c: c.z > sp3.z + 0.12), 'skinned')
    hair = mat('TEST_hair', (0.30, 0.18, 0.08), 'primary'); hair2 = mat('TEST_hair_tips', (0.42, 0.28, 0.12), 'secondary')
    add(skinned_piece(body, arm, 'TEST_hair', 'hair',
                      lambda p, d: d == 'Head' and (p.z > head.z + 0.62 * hh or (p.z > head.z + 0.15 * hh and p.y > head.y + 0.035)),
                      0.010, [hair, hair2], o['prune'], split=lambda c: c.z < head.z + 0.4 * hh), 'skinned')
    beard = mat('TEST_beard', (0.32, 0.20, 0.10), 'primary')
    add(skinned_piece(body, arm, 'TEST_beard', 'beard',
                      lambda p, d: d in ('Head', 'Neck') and head.z - 0.02 < p.z < head.z + 0.30 * hh and p.y < head.y - 0.045,
                      0.008, [beard], o['prune']), 'skinned')

    # rigid: helmet on Head
    steel = mat('TEST_steel', (0.55, 0.56, 0.58), 'primary', rough=0.4, metal=0.9); brass = mat('TEST_brass', (0.70, 0.52, 0.20), 'secondary', rough=0.45, metal=0.9)
    cz = head.z + 0.48 * hh; r = 0.62 * hh

    def helmet(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.05 * r], context='VERTS')
        for f in bm.faces: f.material_index = 1 if f.calc_center_median().z < 0.12 * r else 0
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((head.x, head.y + 0.005, cz)))
    add(rigid_piece('TEST_helmet', 'head', 'Head', [steel, brass], helmet), 'rigid', 'Head')

    # rigid: sword in the right hand, pointing forward (-Y) and a little down in the rest pose
    w = bone_head(arm, 'R_Wrist'); hand = w + (bone_tail(arm, 'R_Wrist') - w).normalized() * 0.07
    leather = mat('TEST_grip', (0.30, 0.18, 0.10), 'primary'); blade = mat('TEST_blade', (0.80, 0.82, 0.85), 'fixed', rough=0.3, metal=1.0)

    def sword(bm):
        def box(c, s, mi):
            g = bmesh.ops.create_cube(bm, size=1.0)['verts']
            bmesh.ops.scale(bm, vec=s, verts=g); bmesh.ops.translate(bm, vec=c, verts=g)
            for f in {f for v in g for f in v.link_faces}: f.material_index = mi
        box(Vector((0, 0, 0)), Vector((0.035, 0.12, 0.035)), 0)            # grip
        box(Vector((0, -0.07, 0)), Vector((0.20, 0.025, 0.03)), 0)         # cross-guard
        box(Vector((0, -0.45, 0)), Vector((0.05, 0.72, 0.012)), 1)         # blade
        rot = Matrix.Rotation(math.radians(-20), 4, 'X')
        bmesh.ops.transform(bm, matrix=rot, verts=bm.verts); bmesh.ops.translate(bm, vec=hand, verts=bm.verts)
    add(rigid_piece('TEST_sword', 'weapon', 'R_Wrist', [leather, blade], sword), 'rigid', 'R_Wrist')

    # rigid: round shield strapped to the outside of the left forearm, facing outwards (+X)
    e0, e1 = bone_head(arm, 'L_Elbow'), bone_head(arm, 'L_Wrist'); mid = (e0 + e1) / 2
    out = Vector((1, 0, 0)); wood = mat('TEST_shield_wood', (0.45, 0.30, 0.15), 'primary'); rim = mat('TEST_shield_rim', (0.50, 0.50, 0.52), 'secondary', rough=0.4, metal=0.8)

    def shield(bm):
        g = bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=0.26, radius2=0.26, depth=0.03)['verts']
        for f in bm.faces: f.material_index = 1 if len(f.verts) == 4 else 0   # side faces = rim
        bmesh.ops.rotate(bm, verts=bm.verts, cent=Vector(), matrix=Matrix.Rotation(math.radians(90), 4, 'Y'))
        bmesh.ops.translate(bm, vec=mid + out * 0.07, verts=bm.verts)
    add(rigid_piece('TEST_shield', 'shield', 'L_Elbow', [wood, rim], shield), 'rigid', 'L_Elbow')

    arm.data.pose_position = 'POSE'
    bpy.context.scene['sf_test_outfit'] = json.dumps(report)
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True, copy=True)
    print('make_test_outfit: saved %s' % o['out'])
    for p in report['pieces']: print('  ', json.dumps(p))


if __name__ == '__main__':
    main()
