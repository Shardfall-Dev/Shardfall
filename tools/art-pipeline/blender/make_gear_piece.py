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

PIECES = ['plate_gorget', 'leather_gorget', 'studded_gorget', 'chain_coif', 'leather_cap', 'cloth_cap', 'belt', 'cape'] + HS.HELMS
SLOT = dict({'plate_gorget': 'neck', 'leather_gorget': 'neck', 'studded_gorget': 'neck', 'chain_coif': 'head', 'leather_cap': 'head', 'cloth_cap': 'head', 'belt': 'belt', 'cape': 'cloak'}, **{h: 'head' for h in HS.HELMS})
IRON = {'kind': 'metal', 'rgb': '#8a8d92', 'metallic': 0.75, 'roughness': 0.45}
HIDE = {'kind': 'hide', 'rgb': '#6b4a2b', 'roughness': 0.85, 'pattern': 'leather'}
LINEN = {'kind': 'cloth', 'rgb': '#c8bca0', 'roughness': 0.9, 'pattern': 'cloth'}


def m(name, spec, ch): return A.make_material(name, dict(spec), ch)

GREY = {'kind': 'cloth', 'rgb': '#bcbcbc', 'roughness': 0.92, 'pattern': 'cloth'}   # neutral: the game dyes it (src/cape.js), so any colour keeps the folds


def build_cape(arm, body, neck, sp1, pel, top, m):
    """UO-style cape (no Ludo): a mantle over the shoulders and a panel hanging from them down the back to just above the knee, draped
    over the body itself (rays against the rest-pose mesh), so it clears every bulge. Skinned to the spine and pelvis, so it follows
    every clip; shirts and armour stay visible. One neutral grey cloth: the game tints it."""
    from mathutils.bvhtree import BVHTree
    sc = top / 1.8; mw = body.matrix_world
    bm0 = bmesh.new(); bm0.from_mesh(body.data); bm0.transform(mw); tree = BVHTree.FromBMesh(bm0); bm0.free()
    def back_y(z, x):   # the body's back surface at this height and side offset (ray from behind)
        h = tree.ray_cast(Vector((x, 0.6, z)), Vector((0, -1, 0)), 1.2)
        return h[0].y if h and h[0] is not None else None
    def top_z(x, y):    # the body's upper surface at this x, y (ray from above)
        h = tree.ray_cast(Vector((x, y, top + 0.2)), Vector((0, 0, -1)), 1.0)
        return h[0].z if h and h[0] is not None else None
    z_top = neck.z - 0.075 * sc; z_hem = 0.31 * top; NV = 22; NU = 18
    rows = []; ymax_run = -9.0
    for j in range(NV + 1):
        v = j / NV; z = z_top + (z_hem - z_top) * v; ymax_run = max(ymax_run, max([back_y(z, x) or -9 for x in (0.0, 0.05, 0.10, 0.15)]))
        rows.append((z, ymax_run + (0.030 + 0.075 * v ** 1.2) * sc))
    bm = bmesh.new(); names = ['Spine3', 'Spine2', 'Spine1', 'Pelvis', 'L_Collar', 'R_Collar', 'Neck']
    dl = bm.verts.layers.deform.verify(); gi = {n: arm.pose.bones.find(n) for n in names}
    idx = {n: i for i, n in enumerate(names)}
    def vert(co, wts):
        v = bm.verts.new(co); d = v[dl]
        for n, w in wts.items():
            if w > 0.001: d[idx[n]] = w
        return v
    def zw(z):   # weight by height: spine3 above its joint, then spine1 and pelvis down the hem
        if z >= sp1.z + (neck.z - sp1.z) * 0.45: return {'Spine3': 1.0}
        t = (z - pel.z) / (sp1.z + (neck.z - sp1.z) * 0.45 - pel.z)
        return {'Spine3': max(0.0, t), 'Pelvis': 1.0 - max(0.0, t)} if t > 0 else {'Pelvis': 1.0}
    panel = []
    for j, (z, y0) in enumerate(rows):
        v = j / NV; hw = (0.205 + 0.115 * v ** 1.05) * sc; row = []
        for i in range(NU + 1):
            u = i / NU * 2 - 1; x = u * hw
            fold = (0.012 * math.sin(u * math.pi * 3.0 + v * 1.4) * (0.3 + v) + 0.003 * math.sin(u * 15 + v * 4)) * sc
            y = y0 + fold - 0.075 * sc * abs(u) ** 2.2 * (1.0 - 0.6 * v)   # the edges curl round the shoulders at the top
            if v > 0.05: y = max(y, (back_y(z, max(-0.15, min(0.15, x))) or -9) + 0.02 * sc)
            row.append(vert(Vector((x, y, z + 0.008 * math.sin(u * 7) * v * sc)), zw(z)))
        panel.append(row)
    for j in range(NV):
        for i in range(NU): bm.faces.new((panel[j][i], panel[j][i + 1], panel[j + 1][i + 1], panel[j + 1][i]))
    # the mantle: over the shoulder tops from the collarbone to the panel's top edge, with the neck left open
    yb = rows[0][1]; NX = 12; NY = 8; ys = [(-0.045 + (yb + 0.045) * k / NY) for k in range(NY + 1)]; grid = []
    for k, y in enumerate(ys):
        row = []
        for i in range(NX + 1):
            x = (i / NX * 2 - 1) * panel[0][-1].co.x
            z = top_z(x, y); z = max(z_top, (z if z is not None else z_top) + 0.022 * sc)
            if k == 0 or k == NY: z = max(z, z_top)
            side = 'L_Collar' if x > 0 else 'R_Collar'
            row.append(vert(Vector((x, y, z)), {'Spine3': 0.5, side: 0.5}))
        grid.append(row)
    for k in range(NY):
        for i in range(NX):
            cx = (grid[k][i].co.x + grid[k][i + 1].co.x) / 2; cy = (ys[k] + ys[k + 1]) / 2
            if (cx / (0.07 * sc)) ** 2 + ((cy - neck.y) / (0.075 * sc)) ** 2 < 1.0: continue   # the neck opening
            bm.faces.new((grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]))
    # the mantle's back row is the panel's top row: weld them
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02 * sc)
    bm.transform(mw.inverted())
    me = bpy.data.meshes.new('GEAR_cape'); bm.to_mesh(me); bm.free()
    for f in me.polygons: f.use_smooth = True
    ob = bpy.data.objects.new('GEAR_cape', me); bpy.context.scene.collection.objects.link(ob)
    for n in names: ob.vertex_groups.new(name=n)
    me.materials.append(m('cape_cloth', GREY, 'R'))
    sol = ob.modifiers.new('SF_Rim', 'SOLIDIFY'); sol.thickness = 0.011 * sc; sol.offset = 0.0
    bm_arm = [x for x in body.modifiers if x.type == 'ARMATURE']
    am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = bm_arm[0].object if bm_arm else arm
    ob.parent = body.parent; ob.matrix_world = body.matrix_world.copy()
    T.link(ob, 'cloak')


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
    elif piece == 'cape':
        build_cape(arm, body, neck, sp1, pel, top, m)
    arm.data.pose_position = 'POSE'
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True, copy=True)
    print('make_gear_piece: saved %s (%s, layer %s)' % (out, piece, layer))


main()
