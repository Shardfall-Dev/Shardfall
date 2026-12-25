"""Bakes the work moves onto the hero armature: writes assets/art/motion/work-moves/<body>.json (bone rotations, 8 frames a move),
which tools/art-pipeline/blender/work_actions.py plays back when tools/art-pipeline/build_work_moves.py renders. Only needed to
change a move; sources and licences in assets/art/motion/work-moves/README.md. Nothing is saved to the .blend.

    KIMODO=<kimodo.cpp-windows folder> UAL2=<UAL2_Standard.glb> DUMP=assets/art/motion/work-moves/male.json
    MOTION='{"Mine":"assets/art/motion/work-moves/takes/mine","Chop":"ual:TreeChopping_Loop","Fish":"assets/art/motion/work-moves/takes/fish"}'
    blender -b work/hero3d/male_master.blend -P tools/art-pipeline/blender/bake_work_moves.py"""
import bpy, os, sys, json, math, struct
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.join(os.environ['KIMODO'], 'scripts'))
from export_glb import SKELETONS
S = SKELETONS['soma30']; NAMES, PAR, OFF = S['names'], S['parents'], S['offsets']
C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))); Ci = C.inverted()
REST = []
for i, p in enumerate(PAR): REST.append(Vector(OFF[i]) if p < 0 else REST[p] + Vector(OFF[i]))
MAP = {'Pelvis': 'Hips', 'Spine1': 'Spine1', 'Spine2': 'Spine2', 'Spine3': 'Chest', 'Neck': 'Neck1', 'Head': 'Head'}
AIM = {}
for s, n in (('L', 'Left'), ('R', 'Right')):
    MAP.update({s + '_Collar': n + 'Shoulder', s + '_Shoulder': n + 'Arm', s + '_Elbow': n + 'ForeArm', s + '_Wrist': n + 'Hand',
                s + '_Hip': n + 'Leg', s + '_Knee': n + 'Shin', s + '_Ankle': n + 'Foot', s + '_Foot': n + 'ToeBase'})
    AIM.update({s + '_Shoulder': (s + '_Elbow', n + 'Arm', n + 'ForeArm'), s + '_Elbow': (s + '_Wrist', n + 'ForeArm', n + 'Hand'),
                s + '_Hip': (s + '_Knee', n + 'Leg', n + 'Shin'), s + '_Knee': (s + '_Ankle', n + 'Shin', n + 'Foot')})
ATTACK = ('Slash1h', 'Polearm', 'Bow', 'Cast1h', 'Hit')
L = 61

def load(d):
    q = open(d + '/local_rotations_xyzw.f32', 'rb').read(); q = struct.unpack('<%df' % (len(q) // 4), q)
    r = open(d + '/root_positions.f32', 'rb').read(); r = struct.unpack('<%df' % (len(r) // 4), r)
    F = len(r) // 3
    loc = [[Quaternion((q[(f * 30 + i) * 4 + 3], *q[(f * 30 + i) * 4:(f * 30 + i) * 4 + 3])) for i in range(30)] for f in range(F)]
    return loc, [Vector(r[f * 3:f * 3 + 3]) for f in range(F)]

def fk(loc, root):
    G, P = [], []
    for i, p in enumerate(PAR):
        m = loc[i].to_matrix()
        if p < 0: G.append(m); P.append(root.copy())
        else: G.append(G[p] @ m); P.append(P[p] + G[p] @ Vector(OFF[i]))
    return G, P

def speeds(pts):
    v = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).length for i in range(len(pts))]
    return [(v[max(i - 1, 0)] + v[i] * 2 + v[min(i + 1, len(v) - 1)]) / 4 for i in range(len(v))]

def arm_object(): return next(o for o in bpy.data.objects if o.type == 'ARMATURE' and 'Pelvis' in o.data.bones)

def set_act(arm, act):
    if not arm.animation_data: arm.animation_data_create()
    arm.animation_data.action = act
    if getattr(act, 'slots', None) and hasattr(arm.animation_data, 'action_slot'): arm.animation_data.action_slot = act.slots[0]

def old_info(arm, name):
    """today's action: the fraction at which the striking hand moves fastest, and (bow) the arrow direction there"""
    act = bpy.data.actions.get(name)
    if not act: return None
    set_act(arm, act); s, e = act.frame_range; sc = bpy.context.scene; pts, pel, vec = [], [], []
    for k in range(L):
        f = s + (e - s) * k / (L - 1); sc.frame_set(int(f), subframe=f - int(f)); W = arm.matrix_world
        pts.append(W @ arm.pose.bones['R_Wrist'].head); pel.append(W @ arm.pose.bones['Head'].head)
        vec.append(W @ arm.pose.bones['L_Wrist'].head - W @ arm.pose.bones['R_Wrist'].head)
    v = speeds(pel if name == 'Hit' else pts); k = max(range(L), key=v.__getitem__)
    if name == 'Bow':   # the release is the fastest the draw hand moves late in the clip
        k = max(range(int(L * .55), L), key=v.__getitem__)
    return k / (L - 1), vec[max(k - 2, 0)]

def kimodo_source(take):
    loc, root = load(take); F = len(root); ji = NAMES.index
    frames = [fk(loc[f], root[f]) for f in range(F)]
    def sample(x):
        i = min(int(x), F - 2); a = x - i
        G, _ = fk([loc[i][j].slerp(loc[i + 1][j], a) for j in range(30)], root[i].lerp(root[i + 1], a))
        return {bn: C @ G[ji(n)] @ Ci for bn, n in MAP.items()}, root[i].y + (root[i + 1].y - root[i].y) * a
    return {'F': F, 'sample': sample, 'hip': OFF[0][1], 'dirs': {b: C @ (REST[ji(v[2])] - REST[ji(v[1])]) for b, v in AIM.items()},
            'pts': [[p[ji(n)] for g, p in frames] for n in ('RightHand', 'LeftHand', 'Head')]}

UAL2 = os.environ.get('UAL2', 'UAL2_Standard.glb')   # Quaternius Universal Animation Library 2 (CC0)
U2 = {'Pelvis': 'pelvis', 'Spine1': 'spine_01', 'Spine2': 'spine_02', 'Spine3': 'spine_03', 'Neck': 'neck_01', 'Head': 'Head'}
for _s, _l in (('L', 'l'), ('R', 'r')):
    U2.update({_s + '_' + a: '%s_%s' % (b, _l) for a, b in (('Collar', 'clavicle'), ('Shoulder', 'upperarm'), ('Elbow', 'lowerarm'), ('Wrist', 'hand'), ('Hip', 'thigh'), ('Knee', 'calf'), ('Ankle', 'foot'), ('Foot', 'ball'))})

def ual_source(name):
    UMAP = U2
    sc = bpy.context.scene; before = set(bpy.data.objects); acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=UAL2)
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == 'ARMATURE')
    act = next(a for a in bpy.data.actions if a not in acts and a.name.split('_Rig')[0] == name)
    W = rig.matrix_world.copy(); Wr = W.to_3x3().normalized()
    rest = {b.name: Wr @ b.matrix_local.to_3x3().normalized() for b in rig.data.bones}
    head = {b.name: W @ b.head_local for b in rig.data.bones}
    for t in (rig.animation_data.nla_tracks if rig.animation_data else []): t.mute = True
    set_act(rig, act); s0, e0 = act.frame_range; N = 61; D, pts, hip = [], [[], [], []], []
    for k in range(N):
        f = s0 + (e0 - s0) * k / (N - 1); sc.frame_set(int(f), subframe=f - int(f))
        D.append({bn: (Wr @ rig.pose.bones[n].matrix.to_3x3().normalized()) @ rest[n].inverted() for bn, n in UMAP.items()})
        for i, n in enumerate((UMAP['R_Wrist'], UMAP['L_Wrist'], UMAP['Head'])): pts[i].append(W @ rig.pose.bones[n].head)
        hip.append((W @ rig.pose.bones[UMAP['Pelvis']].head).z)
    dirs = {b: head[UMAP[v[0]]] - head[UMAP[b]] for b, v in AIM.items()}; hip0 = head[UMAP['Pelvis']].z
    for o in new: bpy.data.objects.remove(o)
    for a in [a for a in bpy.data.actions if a not in acts]: bpy.data.actions.remove(a)
    def sample(x):
        i = min(int(x), N - 2); a = x - i
        return {bn: D[i][bn].to_quaternion().slerp(D[i + 1][bn].to_quaternion(), a).to_matrix() for bn in UMAP}, hip[i] + (hip[i + 1] - hip[i]) * a
    return {'F': N, 'sample': sample, 'hip': hip0, 'dirs': dirs, 'pts': pts}

def pose_clip(arm, name, take, old):
    source = ual_source(take[4:]) if take.startswith('ual:') else kimodo_source(take)
    F = source['F']
    act_v, lh, hd = (speeds(p) for p in source['pts'])
    s, e, k = 0.0, F - 1.0, None
    if name in ATTACK:
        move = [max(act_v[i], lh[i], hd[i]) for i in range(F)]; th = max(move) * .18
        on = [i for i in range(F) if move[i] > th]; s, e = float(max(on[0] - 3, 0)), float(min(on[-1] + 3, F - 1))
        v = hd if name == 'Hit' else act_v
        rng = range(int(s + (e - s) * .45), int(e)) if name == 'Bow' else range(int(s), int(e) + 1)
        k = float(max(rng, key=v.__getitem__))
    WORK = name in ('Chop', 'Mine')
    if WORK:   # one stroke: from the top of the backswing to the next, the strike on frame 4 of 0..7
        hand = [p[0] for p in zip(*source['pts'][:1])]; z = [p.z if take.startswith('ual:') else p.y for p in source['pts'][0]]
        down = [max(z[max(i - 2, 0)] - z[min(i + 2, F - 1)], 0) * .5 + act_v[i] for i in range(F)]
        k = float(max(range(int(F * .2), F - 3), key=down.__getitem__)); lo = max(int(k) - 30, 0); s = float(max(range(lo, int(k)), key=z.__getitem__))
        s = max(s, k - 30); e = min(k + (k - s) * .75, F - 1.0)
    u0 = old[0] if old and k is not None else 4 / 7 if WORK else None
    if u0 is not None: u0 = min(max(u0, .08), .92)
    def src(t):
        if u0 is None: return s + (e - s) * t
        return s + (k - s) * t / u0 if t < u0 else k + (e - k) * (t - u0) / (1 - u0)
    bpy.context.scene.frame_set(0)
    if arm.animation_data: arm.animation_data.action = None
    for pb in arm.pose.bones: pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    M = arm.matrix_world.copy(); Mr = M.to_3x3().normalized()
    head = {b.name: M @ b.head_local for b in arm.data.bones}
    base = {b.name: Mr @ b.matrix_local.to_3x3().normalized() for b in arm.data.bones}
    align = {}
    for bone, (child, a, b) in AIM.items():
        align[bone] = (head[child] - head[bone]).rotation_difference(source['dirs'][bone]).to_matrix()
    align['L_Wrist'] = align['L_Elbow']; align['R_Wrist'] = align['R_Elbow']
    order = []
    def walk(b):
        order.append(b.name)
        for c in b.children: walk(c)
    for b in arm.data.bones:
        if not b.parent: walk(b)
    scale = head['Pelvis'].z / source['hip']
    ankle0 = min(head['L_Ankle'].z, head['R_Ankle'].z)
    mid0 = (head['L_Ankle'] + head['R_Ankle']) / 2
    poses = []
    for n in range(L):
        turns, hy = source['sample'](src(n / (L - 1)))
        pel = Vector((head['Pelvis'].x, head['Pelvis'].y, hy * scale))
        rot = {}
        for bn in order:
            if bn not in MAP: continue
            pb = arm.pose.bones[bn]; D = turns[bn]
            R = Mr.inverted() @ (D @ align.get(bn, Matrix.Identity(3)) @ base[bn])
            pos = M.inverted() @ pel if bn == 'Pelvis' else pb.matrix.translation.copy()
            m = R.to_4x4(); m.translation = pos; pb.matrix = m; bpy.context.view_layer.update()
        W = {b: M @ arm.pose.bones[b].head for b in order}
        if name in ('Death', 'Sit'):
            low = min(v.z for v in W.values()); dz = max(0.0, .07 * (head['Head'].z / 1.6) - low); d = Vector((0, 0, dz))
            if name == 'Death':
                xs = [v.x for v in W.values()]; ys = [v.y for v in W.values()]; u = (n / (L - 1)) ** 2
                d += Vector((-(min(xs) + max(xs)) / 2 * u, -(min(ys) + max(ys)) / 2 * u, 0))
        else:   # feet stay over the shadow and on the ground
            mid = (W['L_Ankle'] + W['R_Ankle']) / 2
            d = Vector((mid0.x - mid.x, mid0.y - mid.y, ankle0 - min(W['L_Ankle'].z, W['R_Ankle'].z)))
        pb = arm.pose.bones['Pelvis']; m = pb.matrix.copy(); m.translation += M.to_3x3().inverted() @ d; pb.matrix = m; bpy.context.view_layer.update()
        poses.append({bn: (arm.pose.bones[bn].rotation_quaternion.copy() if arm.pose.bones[bn].rotation_mode == 'QUATERNION' else arm.pose.bones[bn].matrix_basis.to_quaternion(),
                           arm.pose.bones[bn].matrix_basis.to_translation()) for bn in MAP})
        poses[-1] = {bn: (arm.pose.bones[bn].matrix_basis.to_quaternion(), arm.pose.bones[bn].matrix_basis.to_translation()) for bn in MAP}
    if WORK:   # loop without a jump: the last quarter eases back to the first pose
        for n in range(L):
            w = (n / (L - 1) - .72) / .28
            if w > 0:
                w = w * w * (3 - 2 * w) * .9
                poses[n] = {bn: (q.slerp(poses[0][bn][0], w), l.lerp(poses[0][bn][1], w)) for bn, (q, l) in poses[n].items()}
    DUMP[name] = {bn: {'q': [[round(v, 5) for v in p[bn][0]] for p in poses]} for bn in poses[0]}
    DUMP[name]['Pelvis']['p'] = [[round(v, 5) for v in p['Pelvis'][1]] for p in poses]
    info = {'blow': u0}
    if name == 'Bow' and old:   # turn the body so the arrow flies where today's does
        set_act(arm, act); bpy.context.scene.frame_set(int((u0 or .7) * (L - 1)) - 2)
        v = M @ arm.pose.bones['L_Wrist'].head - M @ arm.pose.bones['R_Wrist'].head
        info['turn'] = -80 + math.degrees(math.atan2(old[1].y, old[1].x) - math.atan2(v.y, v.x))
        arm.animation_data.action = None
    return info

def apply(takes):
    arm = arm_object(); infos = {}
    olds = {n: old_info(arm, n) for n in takes if n in ATTACK}
    for name, take in takes.items(): infos[name] = pose_clip(arm, name, take, olds.get(name))
    print('motion:', json.dumps(infos))
    return infos

DUMP = {}
apply(json.loads(os.environ['MOTION']))
json.dump(DUMP, open(os.environ['DUMP'], 'w'), separators=(',', ':'))
