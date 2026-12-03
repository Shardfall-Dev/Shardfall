"""Small gear pieces for the 3D player, modelled in Blender from the body itself (no Ludo): gorgets, the chain coif, the leather and
cloth caps and the belt. Geometry only: each piece is cut out of a copy of the body (so it carries the body's weights and follows
every clip), pushed off the skin, given a rim with Solidify, and painted with the neutral reference materials of
docs/art/ARMOR_BIBLE.md (iron, regular hide, undyed linen) tagged sf = primary / secondary so a mask pass can recolour them later.
No per-material sprite sets: one neutral sheet per piece.

    blender -b work/hero3d/male_master.blend -P tools/art-pipeline/blender/make_gear_piece.py -- --piece plate_gorget --out work/hero3d/male_gear_plate_gorget.blend

Pieces (slot collection): plate_gorget, leather_gorget, studded_gorget (neck); chain_coif, leather_cap, cloth_cap (head); belt (belt);
the remodelled helmets open_helm, norse_helm, bascinet, closed_helm, plate_helm, bone_helm, dragon_helm (head, helm_shapes.py; the
bascinet's mail aventail is cut from the body here, like the coif's hood).
Measurements are taken from the rig (bone heads, body height), so the same script fits the male and the female body."""
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_test_outfit as T
import make_armor_set as A
import helm_shapes as HS

PIECES = ['plate_gorget', 'leather_gorget', 'studded_gorget', 'chain_coif', 'leather_cap', 'cloth_cap', 'belt', 'boots', 'shoes', 'cloth_gloves'] + HS.HELMS
SLOT = dict({'plate_gorget': 'neck', 'leather_gorget': 'neck', 'studded_gorget': 'neck', 'chain_coif': 'head', 'leather_cap': 'head', 'cloth_cap': 'head', 'belt': 'belt',
             'boots': 'feet', 'shoes': 'feet', 'cloth_gloves': 'hands'}, **{h: 'head' for h in HS.HELMS})
IRON = {'kind': 'metal', 'rgb': '#8a8d92', 'metallic': 0.75, 'roughness': 0.45}
HIDE = {'kind': 'hide', 'rgb': '#6b4a2b', 'roughness': 0.85, 'pattern': 'leather'}
LINEN = {'kind': 'cloth', 'rgb': '#c8bca0', 'roughness': 0.9, 'pattern': 'cloth'}


def m(name, spec, ch): return A.make_material(name, dict(spec), ch)


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; o = dict(zip([x.lstrip('-') for x in a[::2]], a[1::2]))
    piece = o.get('piece'); out = o.get('out')
    if piece not in PIECES or not out: raise SystemExit('make_gear_piece: --piece %s --out FILE' % '|'.join(PIECES))
    arm = bpy.data.objects['Armature']; body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    head = T.bone_head(arm, 'Head'); neck = T.bone_head(arm, 'Neck'); pel = T.bone_head(arm, 'Pelvis'); sp1 = T.bone_head(arm, 'Spine1')
    top = max((body.matrix_world @ v.co).z for v in body.data.vertices); hh = top - head.z
    layer = SLOT[piece]; prune = 0.01

    def solid(ob, t):
        s = ob.modifiers.new('SF_Rim', 'SOLIDIFY'); s.thickness = t; s.offset = 1.0; s.use_rim = True
        i = ob.modifiers.find('SF_Rim')
        if i > 1: ob.modifiers.move(i, 1)   # Displace, Solidify, Armature

    def piece_of(name, keep, off, mats, rim, split=None):
        ob, nv, _ = T.skinned_piece(body, arm, name, layer, keep, off, mats, prune, split=split); solid(ob, rim); return ob

    if piece in HS.HELMS:
        if piece == 'bascinet':        # mail aventail: the coif's neck and shoulder hood, chin bare
            keep = lambda p, d: d in ('Neck', 'Spine3', 'L_Collar', 'R_Collar', 'Head') and neck.z - 0.045 < p.z < head.z + 0.004 and abs(p.x) < 0.15 and not (p.z > head.z - 0.035 and p.y < head.y - 0.04)
            piece_of('GEAR_bascinet_aventail', keep, 0.013, [m('aventail_mail', dict(IRON, pattern='mail'), 'R'), m('aventail_edge', IRON, 'G')], 0.007, split=lambda c: c.z < neck.z - 0.045)
        print('make_gear_piece: %s: %s' % (piece, HS.build(piece, arm, body, m)))
    elif piece in ('plate_gorget', 'leather_gorget', 'studded_gorget'):
        z0, z1 = neck.z - 0.035, neck.z + 0.085
        keep = lambda p, d: z0 < p.z < z1 and abs(p.x) < 0.125 and d in ('Neck', 'Head', 'Spine3', 'L_Collar', 'R_Collar')
        if piece == 'plate_gorget':
            piece_of('GEAR_plate_gorget', keep, 0.016, [m('gorget_plate', IRON, 'R'), m('gorget_plate_rim', IRON, 'G')], 0.010, split=lambda c: c.z < z0 + 0.02)
        elif piece == 'leather_gorget':
            piece_of('GEAR_leather_gorget', keep, 0.014, [m('gorget_leather', HIDE, 'R'), m('gorget_leather_trim', HIDE, 'G')], 0.008, split=lambda c: c.z > z1 - 0.018)
        else:
            ob = piece_of('GEAR_studded_gorget', keep, 0.015, [m('gorget_studded', HIDE, 'R'), m('gorget_studs', IRON, 'G')], 0.008, split=lambda c: abs(c.z - (z0 + 0.06)) < 0.012)
            stud = m('gorget_stud', IRON, 'G')

            def studs(bm):
                for k in range(18):
                    ang = k * 2 * math.pi / 18
                    g = bmesh.ops.create_uvsphere(bm, u_segments=6, v_segments=4, radius=0.0085)['verts']
                    bmesh.ops.translate(bm, verts=g, vec=Vector((neck.x + math.sin(ang) * 0.088, neck.y + 0.0 + math.cos(ang) * 0.088, z0 + 0.075)))
            T.rigid_piece('GEAR_studded_gorget_studs', 'neck', 'Neck', [stud], studs)
    elif piece == 'chain_coif':
        # v2: the coif frames the face like a UO coif: crown, back, sides behind the ear line and the neck/shoulder hood stay; the whole front of
        # the head (forehead to chin, front of the cheeks) is left bare. Front = smaller y than head.y - 0.04.
        face = lambda p: p.y < head.y - 0.035 and p.z < head.z + 0.82 * hh and abs(p.x) < 0.11
        keep = lambda p, d: ((d in ('Head', 'Neck') and not face(p) and (p.z > head.z + 0.74 * hh or (p.y > head.y + 0.015 and p.z > head.z + 0.08 * hh)
                                                                        or (abs(p.x) > 0.078 and p.y > head.y - 0.005 and p.z > head.z + 0.12 * hh)))
                             or (d in ('Neck', 'Spine3', 'L_Collar', 'R_Collar', 'Head') and neck.z - 0.06 < p.z < head.z + 0.01 and abs(p.x) < 0.17 and not (p.z > head.z - 0.035 and p.y < head.y - 0.04)))   # the hood on the neck and shoulders; the chin stays bare
        mail = m('coif_mail', dict(IRON, pattern='mail'), 'R')
        piece_of('GEAR_chain_coif', keep, 0.013, [mail, m('coif_mail_edge', IRON, 'G')], 0.007, split=lambda c: c.z < neck.z - 0.02)
    elif piece == 'leather_cap':
        keep = lambda p, d: d == 'Head' and (p.z > head.z + 0.64 * hh or (p.y > head.y + 0.03 and p.z > head.z + 0.40 * hh))
        piece_of('GEAR_leather_cap', keep, 0.018, [m('cap_leather', HIDE, 'R'), m('cap_leather_band', HIDE, 'G')], 0.008, split=lambda c: c.z < head.z + 0.70 * hh)
    elif piece == 'cloth_cap':
        keep = lambda p, d: d == 'Head' and (p.z > head.z + 0.60 * hh or (p.y > head.y + 0.025 and p.z > head.z + 0.34 * hh))
        piece_of('GEAR_cloth_cap', keep, 0.026, [m('cap_cloth', LINEN, 'R'), m('cap_cloth_band', LINEN, 'G')], 0.009, split=lambda c: c.z < head.z + 0.66 * hh)
    elif piece == 'belt':
        z0 = pel.z + 0.04 + (sp1.z - pel.z) * 0.15; z1 = z0 + 0.065
        keep = lambda p, d: z0 < p.z < z1 and d in ('Pelvis', 'Spine1', 'L_Hip', 'R_Hip')
        piece_of('GEAR_belt', keep, 0.013, [m('belt_leather', HIDE, 'R'), m('belt_edge', HIDE, 'G')], 0.006)
        ys = [(body.matrix_world @ v.co) for v in body.data.vertices if z0 < (body.matrix_world @ v.co).z < z1 and abs((body.matrix_world @ v.co).x) < 0.03]
        fy = min(p.y for p in ys) - 0.014; buckle = m('belt_buckle', IRON, 'G')

        def bk(bm):
            g = bmesh.ops.create_cube(bm, size=1.0)['verts']
            bmesh.ops.scale(bm, vec=Vector((0.050, 0.014, 0.046)), verts=g); bmesh.ops.translate(bm, verts=g, vec=Vector((0, fy, (z0 + z1) / 2)))
        T.rigid_piece('GEAR_belt_buckle', 'belt', 'Pelvis', [buckle], bk)
    elif piece in ('boots', 'shoes'):
        # v0.132: worn footwear (the feet slot). Cut from the lower leg and foot of the body, pushed off the skin, soled in the trim material.
        # Boots run up the calf to a cuff; shoes stop just over the ankle. z is measured from the rig's ankles (the same script fits both bodies).
        az = min(T.bone_head(arm, 'L_Ankle').z, T.bone_head(arm, 'R_Ankle').z); kz = min(T.bone_head(arm, 'L_Knee').z, T.bone_head(arm, 'R_Knee').z)
        lowest = min((body.matrix_world @ v.co).z for v in body.data.vertices)
        if piece == 'boots':
            top = az + min(0.20, (kz - az) * 0.55)
            keep = lambda p, d: d in ('L_Knee', 'R_Knee', 'L_Ankle', 'R_Ankle', 'L_Foot', 'R_Foot') and p.z < top
            piece_of('GEAR_boots', keep, 0.014, [m('boots_leather', HIDE, 'R'), m('boots_trim', HIDE, 'G')], 0.008, split=lambda c: c.z < lowest + 0.022 or c.z > top - 0.03)
        else:
            top = az + 0.035
            keep = lambda p, d: d in ('L_Ankle', 'R_Ankle', 'L_Foot', 'R_Foot') and p.z < top
            piece_of('GEAR_shoes', keep, 0.011, [m('shoes_leather', HIDE, 'R'), m('shoes_sole', HIDE, 'G')], 0.007, split=lambda c: c.z < lowest + 0.02)
    elif piece == 'cloth_gloves':
        # v0.132: cloth gloves (the hands slot): the hand and fingers plus a short cuff on the forearm, in undyed linen (tinted in the game)
        ws = {'L': T.bone_head(arm, 'L_Wrist'), 'R': T.bone_head(arm, 'R_Wrist')}
        main = set(T.MAIN_BONES) if hasattr(T, 'MAIN_BONES') else {'Pelvis', 'Spine1', 'Spine2', 'Spine3', 'Neck', 'Head', 'L_Collar', 'R_Collar', 'L_Shoulder', 'R_Shoulder', 'L_Elbow', 'R_Elbow', 'L_Hip', 'R_Hip', 'L_Knee', 'R_Knee', 'L_Ankle', 'R_Ankle', 'L_Foot', 'R_Foot'}
        wr = lambda p: ws['L'] if (p - ws['L']).length < (p - ws['R']).length else ws['R']
        keep = lambda p, d: d is not None and (d.endswith('_Wrist') or (d[:2] in ('L_', 'R_') and d not in main and (p - wr(p)).length < 0.30) or (d.endswith('_Elbow') and (p - wr(p)).length < 0.075))
        piece_of('GEAR_cloth_gloves', keep, 0.008, [m('gloves_cloth', LINEN, 'R'), m('gloves_cloth_cuff', LINEN, 'G')], 0.004, split=lambda c: (c - wr(c)).length > 0.05 and (c - wr(c)).length < 0.075)
    arm.data.pose_position = 'POSE'
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True, copy=True)
    print('make_gear_piece: saved %s (%s, layer %s)' % (out, piece, layer))


main()
