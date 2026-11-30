"""Cut a Ludo "dressed" figure (the male base redrawn wearing one armour set, then create3DModel with rig) into equipment
layers that fit the master body, keeping Ludo's painted texture. Run on the master .blend (import_ludo_base.py):

    blender -b work/armor/hero_male.blend -P tools/art-pipeline/blender/fit_ludo_outfit.py -- \
        --glb assets/art/ludo/outfits/v1.0.0/model/leather_rigged.glb --name ludo_leather --out work/armor/ludo_leather.blend \
        [--render-config work/armor/ludo_leather.json --template work/armor/render_template.json --report pieces.json]
        [--slots chest,arms,hands,legs,feet,hair] [--lift 0.006] [--skin 0.16] [--mask-body 0.06]

--mask-body D hides the master body wherever a garment lies within D metres (a Mask modifier on the body in this preview
.blend only). A dressed figure covers the whole body, so the master's white shorts and bare hands otherwise poke through at
bent knees and gripping fingers. The game does the same with the outfit's covers_body flag in the report.

Why (2026-11-28, owner: "thats look crap"): stage 1 cut garments out of a copy of the bare body and pushed them outward, so
they had no folds, seams or painted detail. A Ludo figure that is already dressed carries all of that in its texture.

How:
  1. import the dressed GLB (a Ludo SMPL rig, same joint names as the master) and stand it at the master's height
  2. move every vertex from the dressed rig's rest skeleton onto the master's rest skeleton (linear blend skinning with,
     per joint, the transform that carries that joint's segment onto the master's), so the clothes sit on the master body
  3. bind the mesh to the master armature with Ludo's own weights (vertex groups keep the joint names), so every master clip
     (Walk, Idle, Run, Ready, Slash1h, Cast1h, Hit, Death) drives it
  4. drop the faces that are still bare skin (texture colour close to the master's own skin at the nearest body point), push
     the rest a few mm out along the normals so they win the per-pixel depth test against the body
  5. split what is left into game slots by the dominant joint of each face (torso -> chest, upper/lower arm -> arms,
     hand -> hands, pelvis/thigh/shin -> legs, ankle/foot -> feet, head -> hair or head) and link each piece into the
     master's layer collection; the material keeps Ludo's texture and is tagged sf = primary (R mask)
"""
import bpy, bmesh, colorsys, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

SEG = {  # joint -> slot when the face is not skin
    'Pelvis': 'legs', 'L_Hip': 'legs', 'R_Hip': 'legs', 'L_Knee': 'legs', 'R_Knee': 'legs',
    'L_Ankle': 'feet', 'R_Ankle': 'feet', 'L_Foot': 'feet', 'R_Foot': 'feet',
    'Spine1': 'chest', 'Spine2': 'chest', 'Spine3': 'chest', 'L_Collar': 'chest', 'R_Collar': 'chest',
    'L_Shoulder': 'arms', 'R_Shoulder': 'arms', 'L_Elbow': 'arms', 'R_Elbow': 'arms',
    'L_Wrist': 'hands', 'R_Wrist': 'hands', 'Neck': 'chest', 'Head': 'hair'}
NEXT = {'Shoulder': 'Elbow', 'Elbow': 'Wrist', 'Hip': 'Knee', 'Knee': 'Ankle', 'Ankle': 'Foot', 'Collar': 'Shoulder'}
CHILD = {'Pelvis': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Spine3', 'Spine3': 'Neck', 'Neck': 'Head'}


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'name': None, 'out': None, 'render_config': None, 'template': None, 'report': None,
         'slots': 'chest,arms,hands,legs,feet,hair', 'lift': 0.01, 'max_span': 0.09, 'skin': 0.16, 'head_slot': 'hair', 'draw_order': None, 'tuck_body': 0.0, 'mask_body': 0.0, 'tear_check': 0.0}
    for i in range(0, len(a), 2):
        k = a[i].lstrip('-').replace('-', '_'); o[k] = float(a[i + 1]) if k in ('lift', 'skin', 'max_span', 'tuck_body', 'mask_body', 'tear_check') else a[i + 1]
    if o['mask_body'] > 0 and '--skin' not in a: o['skin'] = 0.0   # the dressed figure keeps its own skin when the body is hidden
    if not (o['glb'] and o['name'] and o['out']): raise SystemExit('fit_ludo_outfit: --glb, --name and --out are required')
    return o


def base_name(n):
    return n.split('.')[0]


def joint_heads(arm):
    mw = arm.matrix_world
    return {base_name(b.name): np.array(mw @ b.head_local) for b in arm.data.bones}


def seg_end(H, j, kids):
    side, rest = (j[:2], j[2:]) if j[1:2] == '_' else ('', j)
    if side and rest in NEXT and side + NEXT[rest] in H: return H[side + NEXT[rest]]
    if j in CHILD and CHILD[j] in H: return H[CHILD[j]]
    if kids: return np.mean([H[k] for k in kids if k in H], axis=0)
    return None


def rot_between(a, b):
    a = a / (np.linalg.norm(a) + 1e-12); b = b / (np.linalg.norm(b) + 1e-12); v = np.cross(a, b); c = float(np.dot(a, b))
    if c < -0.9999: return -np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1.0 / (1.0 + c))


def joint_transforms(arm_src, arm_dst):
    """4x4 per joint: the source segment (joint -> next joint) onto the destination segment; leaves follow their parent"""
    Hs, Hd = joint_heads(arm_src), joint_heads(arm_dst)
    kids = {}
    for b in arm_src.data.bones:
        if b.parent: kids.setdefault(base_name(b.parent.name), []).append(base_name(b.name))
    T = {}
    order = [base_name(b.name) for b in arm_src.data.bones]   # parents come first in Blender's bone list
    parent = {base_name(b.name): (base_name(b.parent.name) if b.parent else None) for b in arm_src.data.bones}
    for j in order:
        if j not in Hd or j.startswith('bone_'):
            # bone_N joints are numbered per rig (the master's bone_30 can be a finger where the outfit's bone_30 is a cape or
            # skirt bone at the pelvis), and some joints are not on the master at all: they move rigidly with their nearest
            # mapped parent, so extra cloth bones keep the cloth where the parent puts it
            p = parent.get(j)
            while p is not None and p not in T: p = parent.get(p)
            if p is not None: T[j] = T[p]
            continue
        es, ed = seg_end(Hs, j, kids.get(j)), seg_end(Hd, j, kids.get(j))
        if es is not None and ed is not None and not j.startswith('bone_'):
            ds, dd = es - Hs[j], ed - Hd[j]
            R = rot_between(ds, dd); s = float(np.clip(np.linalg.norm(dd) / max(np.linalg.norm(ds), 1e-6), 0.75, 1.33))
            # scale along the segment, keep the girth (clothes keep their thickness on a longer or shorter limb)
            u = dd / (np.linalg.norm(dd) + 1e-12); S = np.eye(3) + (s - 1.0) * np.outer(u, u)
            A = S @ R
        else:
            p = parent.get(j); A = T[p][:3, :3] if p in T else np.eye(3)
        M = np.eye(4); M[:3, :3] = A; M[:3, 3] = Hd[j] - A @ Hs[j]; T[j] = M
    return T


def import_dressed(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE'); mesh = max((o for o in new if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    for o in new:
        if o not in (arm, mesh) and o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
    return arm, mesh, new


def main():
    o = args()
    arm = bpy.data.objects['Armature']; body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    src_arm, mesh, new = import_dressed(os.path.abspath(o['glb']))
    src_arm.data.pose_position = 'REST'
    # stand the dressed figure at the master's size: scale about its pelvis so pelvis-to-head matches, then move pelvis on pelvis
    Hd0 = joint_heads(arm); Hs0 = joint_heads(src_arm)
    k = np.linalg.norm(Hd0['Head'] - Hd0['Pelvis']) / max(np.linalg.norm(Hs0['Head'] - Hs0['Pelvis']), 1e-6)
    root = src_arm
    while root.parent: root = root.parent
    root.scale = root.scale * k; bpy.context.view_layer.update()
    Hs1 = joint_heads(src_arm); root.location = root.location + Vector(Hd0['Pelvis'] - Hs1['Pelvis']); bpy.context.view_layer.update()
    T = joint_transforms(src_arm, arm)
    # rest-pose vertex positions of the dressed mesh in world space
    mw = mesh.matrix_world.copy(); me = mesh.data
    for md in list(mesh.modifiers): mesh.modifiers.remove(md)
    P = np.array([mw @ v.co for v in me.vertices]); Pn = P.copy()
    gname = {g.index: base_name(g.name) for g in mesh.vertex_groups}
    dom_joint = []
    for i, v in enumerate(me.vertices):
        acc = np.zeros(3); wsum = 0.0; best = (0, None)
        for g in v.groups:
            j = gname.get(g.group); w = g.weight
            if j not in T or w <= 0: continue
            acc += w * (T[j][:3, :3] @ P[i] + T[j][:3, 3]); wsum += w
            if w > best[0]: best = (w, j)
        if wsum > 0: Pn[i] = acc / wsum
        dom_joint.append(best[1])
    # bake into a plain mesh owned by the master armature
    mesh.parent = None; mesh.matrix_world = Matrix.Identity(4)
    for i, v in enumerate(me.vertices): v.co = Vector(Pn[i])
    me.update()
    for g in mesh.vertex_groups: g.name = base_name(g.name)
    # keep hands and sleeves off the hips: Ludo's auto weights can bind a gripping glove to the pelvis or thigh it touched, which
    # stretches a strap of faces from hand to hip once the arm swings. A vertex led by an arm joint keeps only its own arm chain
    # and the upper spine; a vertex led by the legs or lower spine drops any arm joint.
    LEG = ('Hip', 'Knee', 'Ankle', 'Foot')
    side = lambda n: n[0] if n[:2] in ('L_', 'R_') else None
    is_arm = lambda n: side(n) is not None and n[2:] not in LEG
    for wr in ('L_Wrist', 'R_Wrist'):
        if wr not in mesh.vertex_groups: mesh.vertex_groups.new(name=wr)
    gn = {g.index: g.name for g in mesh.vertex_groups}; cleaned = 0; flipped = 0
    lx = 1.0 if Hd0['L_Shoulder'][0] > Hd0['Pelvis'][0] else -1.0; cx = Hd0['Pelvis'][0]
    ARMJ = [j for j in Hd0 if is_arm(j) and j[2:] != 'Collar']
    MB = {b.name for b in arm.data.bones}; orphan = 0
    SP = {base_name(b.name): base_name(b.parent.name) if b.parent else None for b in src_arm.data.bones}
    def known_parent(j):   # first ancestor of a dressed-rig joint that the master has (finger chains end at the wrist)
        seen = set()
        while j is not None and j not in seen:
            seen.add(j); j = SP.get(j)
            if j is not None and j in MB and not j.startswith('bone_'): return j
        return None
    for v in me.vertices:
        # finger joints (bone_N) are numbered per rig, so the dressed rig's bone_20 can be a finger of the master's other hand, and
        # some do not exist on the master at all: the glove fingers then stretch across to the other hand. Bind finger and unknown
        # joints to the wrist on the vertex's own side (at 72 px a glove reads the same). Other unknown joints (skirt, cape and
        # hood bones of robes and cloaks, under the pelvis, spine, neck or ankles) take the weight of their nearest known parent
        miss = [(g.group, g.weight) for g in v.groups if gn[g.group] not in MB or gn[g.group].startswith('bone_')]
        if miss:
            wr = ('L' if (v.co.x - cx) * lx > 0 else 'R') + '_Wrist'; add = {}
            for gi, x in miss:
                a = known_parent(gn[gi]); a = wr if a is None or a.endswith('_Wrist') else a
                add[a] = add.get(a, 0.0) + x; mesh.vertex_groups[gi].remove([v.index])
            for a, x in add.items():
                vg = mesh.vertex_groups.get(a) or mesh.vertex_groups.new(name=a); gn[vg.index] = a; vg.add([v.index], x, 'ADD')
            orphan += 1
        if not v.groups: continue
        dom = gn.get(max(v.groups, key=lambda x: x.weight).group) or mesh.vertex_groups[max(v.groups, key=lambda x: x.weight).group].name
        # a vertex out on one side but led by the other arm (Ludo bound part of one glove to the other wrist): rebind it whole
        # to the nearest joint of its own arm
        dx = (v.co.x - cx) * lx
        if is_arm(dom) and abs(dx) > 0.15 and (dom[0] == 'L') != (dx > 0):
            own = 'L' if dx > 0 else 'R'
            j = min((j for j in ARMJ if j[0] == own), key=lambda j: (Vector(Hd0[j]) - v.co).length)
            for g in list(v.groups): mesh.vertex_groups[g.group].remove([v.index])
            (mesh.vertex_groups.get(j) or mesh.vertex_groups.new(name=j)).add([v.index], 1.0, 'REPLACE'); flipped += 1
            continue
        if len(v.groups) < 2: continue
        if is_arm(dom): bad = [g.group for g in v.groups if not ((is_arm(gn[g.group]) and side(gn[g.group]) == side(dom)) or gn[g.group] in ('Spine3', 'Neck'))]
        elif dom in ('Pelvis', 'Spine1', 'Spine2') or (side(dom) and dom[2:] in LEG): bad = [g.group for g in v.groups if is_arm(gn[g.group])]
        else: continue
        if not bad: continue
        keep = [(g.group, g.weight) for g in v.groups if g.group not in bad]; t = sum(w for _, w in keep) or 1.0
        for gi in bad: mesh.vertex_groups[gi].remove([v.index])
        for gi, w in keep: mesh.vertex_groups[gi].add([v.index], w / t, 'REPLACE')
        cleaned += 1
    # a gauntlet cuff or sleeve end that Ludo weighted to the wrist but that sits up the forearm swings round the wrist pivot when a
    # gripping clip bends the wrist (a strap of leather across the belly): fade wrist weight into the elbow up the forearm
    faded = 0
    for sd in 'LR':
        e, w = Vector(Hd0[sd + '_Elbow']), Vector(Hd0[sd + '_Wrist']); ax = w - e; L2 = ax.length_squared
        gw, ge = mesh.vertex_groups.get(sd + '_Wrist'), mesh.vertex_groups.get(sd + '_Elbow') or mesh.vertex_groups.new(name=sd + '_Elbow')
        if gw is None: continue
        for v in me.vertices:
            ww = next((g.weight for g in v.groups if g.group == gw.index), 0.0)
            if ww <= 0: continue
            t = (v.co - e).dot(ax) / L2; k = min(1.0, max(0.0, (t - 0.80) / 0.17))
            if k >= 1.0: continue
            gw.add([v.index], ww * k, 'REPLACE'); ge.add([v.index], ww * (1 - k), 'ADD'); faded += 1
    print('fit_ludo_outfit: faded wrist weight up the forearm on %d vertices' % faded)
    print('fit_ludo_outfit: cleaned cross-limb weights on %d vertices, rebound %d to their own arm, %d off unknown joints' % (cleaned, flipped, orphan))
    mats = list(me.materials)
    # skin test: texture colour of each face vs the master's skin colour at the nearest body point
    def tex_of(mat):
        if not mat or not mat.use_nodes: return None
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and any(l.to_socket.name == 'Base Color' for out in n.outputs for l in out.links): return n.image
        return next((n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    def sampler(img):
        w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        return lambda u, v: px[min(h - 1, max(0, int((v % 1.0) * h))), min(w - 1, max(0, int((u % 1.0) * w))), :3]
    deps = bpy.context.evaluated_depsgraph_get(); be = body.evaluated_get(deps); bme = be.to_mesh()
    bverts = [body.matrix_world @ v.co for v in bme.vertices]; bpolys = [tuple(p.vertices) for p in bme.polygons]
    btree = BVHTree.FromPolygons(bverts, bpolys)
    bimg = tex_of(body.data.materials[0]); bs = sampler(bimg) if bimg else None
    buv = bme.uv_layers.active.data if bme.uv_layers.active else None
    bpoly_uv = [np.mean([buv[li].uv for li in p.loop_indices], axis=0) for p in bme.polygons] if buv else None
    dsamp = {i: sampler(tex_of(m)) for i, m in enumerate(mats) if tex_of(m)}
    uvl = me.uv_layers.active.data
    slots_wanted = set(o['slots'].split(',')); head_slot = o['head_slot']
    face_slot = []; stats = {'skin': 0, 'kept': 0}
    for poly in me.polygons:
        c = Vector(np.mean([Pn[vi] for vi in poly.vertices], axis=0))
        uv = np.mean([uvl[li].uv for li in poly.loop_indices], axis=0)
        col = dsamp[poly.material_index](uv[0], uv[1]) if poly.material_index in dsamp else None
        loc, nrm, bi, dist = btree.find_nearest(c)
        skin = False
        if col is not None and bs is not None and bi is not None:
            bc = bs(*bpoly_uv[bi]); hb, sb, vb = colorsys.rgb_to_hsv(*bc); hd, sd, vd = colorsys.rgb_to_hsv(*col)
            skinlike = 0.0 <= hd * 360 <= 45 and 0.18 <= sd <= 0.65 and vd >= 0.3
            close = float(np.linalg.norm(np.array(col) - np.array(bc))) < o['skin']
            skin = skinlike and close
        # dominant joint of the face: the most common dominant joint of its vertices
        js = [dom_joint[vi] for vi in poly.vertices if dom_joint[vi]]
        j = max(set(js), key=js.count) if js else None
        while j and j not in SEG and j.startswith('bone_'):
            j = next((base_name(b.parent.name) for b in arm.data.bones if base_name(b.name) == j and b.parent), None)
        s = SEG.get(j, 'chest')
        if s == 'hair': s = head_slot
        span = max((Pn[a] - Pn[b]).dot(Pn[a] - Pn[b]) for a in poly.vertices for b in poly.vertices) ** 0.5
        if span > o['max_span']: face_slot.append(None); stats['stretched'] = stats.get('stretched', 0) + 1; continue
        if skin or s not in slots_wanted: face_slot.append(None); stats['skin'] += 1 if skin else 0
        else: face_slot.append(s); stats['kept'] += 1
    be.to_mesh_clear()
    # lift kept faces off the body along vertex normals
    lift = o['lift']
    for v in me.vertices: v.co = v.co + v.normal * lift
    # split into one object per slot
    pieces = []
    for s in sorted(set(x for x in face_slot if x)):
        ob = mesh.copy(); ob.data = me.copy(); ob.name = '%s_%s' % (o['name'], s)
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if face_slot[f.index] != s], context='FACES')
        bm.to_mesh(ob.data); bm.free()
        for m in ob.data.materials:
            if m: m['sf'] = 'primary'; m['sf_kind'] = 'ludo'; m['sf_ref'] = ''
        if s not in bpy.data.collections: raise SystemExit('fit_ludo_outfit: the master has no layer collection "%s"' % s)
        for c in list(ob.users_collection): c.objects.unlink(ob)
        bpy.data.collections[s].objects.link(ob)
        ob.parent = arm; ob.matrix_parent_inverse = arm.matrix_world.inverted()
        md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        pieces.append({'ref': '%s.%s' % (o['name'], s), 'slot': s, 'kind': 'ludo_dressed', 'object': ob.name,
                       'faces': len(ob.data.polygons), 'channels': {'primary': 'ludo'}, 'game_items': []})
    # pose check: play a few frames of the master's clips and drop faces that tear (an edge over 6 cm and 3x its rest length):
    # leftover bindings across limbs show up only once the arms swing
    acts = [a for a in ('Walk', 'WarWalk', 'WarIdle', 'Bash1h', 'Run') if a in bpy.data.actions] if o['tear_check'] else []
    if acts and arm.animation_data is None: arm.animation_data_create()
    if not acts: torn = {}
    torn = {p['object']: set() for p in pieces} if acts else {}; prev_act = arm.animation_data.action if arm.animation_data else None
    arm.data.pose_position = 'POSE'
    for an in acts:
        A = bpy.data.actions[an]; arm.animation_data.action = A; f0, f1 = (int(x) for x in A.frame_range)
        for f in sorted(set(int(f0 + (f1 - f0) * t / 4) for t in range(5))):
            bpy.context.scene.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
            for p in pieces:
                ob = bpy.data.objects[p['object']]; me2 = ob.evaluated_get(dg).to_mesh(); rv = ob.data.vertices
                for pl in me2.polygons:
                    vs = list(pl.vertices)
                    for i in range(len(vs)):
                        a, b = vs[i], vs[(i + 1) % len(vs)]; L = (me2.vertices[a].co - me2.vertices[b].co).length
                        if L > 0.06 and L > 3 * (rv[a].co - rv[b].co).length: torn[p['object']].add(pl.index); break
                ob.evaluated_get(dg).to_mesh_clear()
    if arm.animation_data: arm.animation_data.action = prev_act
    arm.data.pose_position = 'REST'; bpy.context.scene.frame_set(1); nt = 0
    for p in pieces:
        ids = torn.get(p['object'])
        if not ids: continue
        ob = bpy.data.objects[p['object']]; bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in ids], context='FACES'); bm.to_mesh(ob.data); bm.free()
        p['faces'] = len(ob.data.polygons); nt += len(ids)
    stats['torn_in_pose'] = nt
    if o['mask_body'] > 0:
        gv, gp = [], []
        for p in pieces:
            ob = bpy.data.objects[p['object']]; base = len(gv); gv += [v.co.copy() for v in ob.data.vertices]
            gp += [tuple(base + i for i in pl.vertices) for pl in ob.data.polygons]
        gtree = BVHTree.FromPolygons(gv, gp); vg = body.vertex_groups.get('sf_covered') or body.vertex_groups.new(name='sf_covered'); n = 0
        for v in body.data.vertices:
            if gtree.find_nearest(body.matrix_world @ v.co, o['mask_body'])[0] is not None: vg.add([v.index], 1.0, 'REPLACE'); n += 1
        md = body.modifiers.new('sf_covered', 'MASK'); md.vertex_group = 'sf_covered'; md.invert_vertex_group = True
        body.modifiers.move(body.modifiers.find(md.name), 0)
        stats['body_masked_verts'] = n; stats['body_verts'] = len(body.data.vertices)
    if o['tuck_body'] > 0:
        # preview only: sink the body a little under the garments, the way the game's depth composite with a body bias will
        # look (the body layer itself is shared by every outfit and is never changed)
        gv, gp = [], []
        for p in pieces:
            ob = bpy.data.objects[p['object']]; base = len(gv); gv += [v.co.copy() for v in ob.data.vertices]
            gp += [tuple(base + i for i in pl.vertices) for pl in ob.data.polygons]
        gtree = BVHTree.FromPolygons(gv, gp); vg = body.vertex_groups.get('sf_tuck') or body.vertex_groups.new(name='sf_tuck'); n = 0
        for v in body.data.vertices:
            hit = gtree.find_nearest(body.matrix_world @ v.co, 0.05)
            if hit[0] is not None: vg.add([v.index], 1.0, 'REPLACE'); n += 1
        md = body.modifiers.new('sf_tuck', 'DISPLACE'); md.vertex_group = 'sf_tuck'; md.strength = -o['tuck_body']; md.mid_level = 0.0
        body.modifiers.move(body.modifiers.find(md.name), 0)
        stats['body_tucked_verts'] = n
    for x in new:
        try: bpy.data.objects.remove(x, do_unlink=True)
        except ReferenceError: pass
    arm.data.pose_position = 'POSE'
    rep = {'outfit': o['name'], 'covers_body': o['mask_body'] > 0, 'source': os.path.relpath(os.path.abspath(o['glb'])), 'scale': round(float(k), 4), 'faces': stats, 'pieces': pieces}
    bpy.context.scene['sf_armor_outfit'] = json.dumps(rep)
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True, copy=True)
    print('fit_ludo_outfit: saved %s %s' % (o['out'], json.dumps(stats)))
    for p in pieces: print('  ', p['slot'], p['faces'])
    if o['report']: json.dump(rep, open(o['report'], 'w'), indent=1)
    if o['render_config']:
        tpl = json.load(open(o['template'])) if o['template'] else {}
        order = (o['draw_order'] or 'body,shirt,trousers,legs,feet,chest,neck,arms,hands,robe,tunic,belt,hair,beard,head,cloak,weapon,shield').split(',')
        used = {p['slot'] for p in pieces}; layers = [{'id': 'body'}]
        for z, sid in enumerate(order):
            if sid in used: layers.append({'id': sid, 'slot': sid, 'z': z, 'items': [p['ref'] for p in pieces if p['slot'] == sid]})
        cfg = dict(tpl); cfg.update({'about': 'Generated by fit_ludo_outfit.py for %s.' % o['name'], 'pack_name': 'Shardfall_Armor_%s' % o['name'],
                                     'version': '0.2.0', 'layers': layers, 'out': 'render_out/%s' % o['name']})
        json.dump(cfg, open(o['render_config'], 'w'), indent=1)


if __name__ == '__main__':
    main()
