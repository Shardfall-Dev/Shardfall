"""Turn a Ludo rigged GLB into a .blend that tools/sprites3d/sf_render.py can render (Blender 4.2 LTS or newer).

    blender -b -P tools/art-pipeline/blender/import_ludo_base.py -- \
        --glb assets/art/ludo/hero-male/v1.0.0/model/hero_male_rigged.glb \
        --layers tools/art-pipeline/configs/hero_male.json --height 1.8 --out work/hero_male.blend \
        [--anim Walk=walk_loop_quaternius] [--anim-glb Idle=path/to/idle_anim.glb ...]

On Windows:  "C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe" -b -P tools\\art-pipeline\\blender\\import_ludo_base.py -- ...

What it does:
  * imports the GLB (Ludo exports Y-up, 1 unit tall, centred on the origin; the glTF importer turns it Z-up facing -Y = "S")
  * takes the armature and mesh out of Ludo's "world" root, scales the character to --height metres and stands its feet on
    the origin (sf_render's camera puts the world origin on the feet anchor); nothing is applied, so animations stay valid
  * names the armature "Armature" and makes one collection per layer of the --layers config (body, hair, beard, shirt, ... weapon, shield);
    the body mesh goes into "body", the others start empty for equipment to be fitted into
  * renames the GLB's own animation(s) to the game action names given with --anim (default Walk=walk_loop_quaternius) and
    gives every action a fake user so it survives saving
  * --anim-glb NAME=FILE imports an extra animation made for THIS model (Ludo animate3DModelPreset / animate3DModel glb_url)
    as a bone action named NAME (NAME=FILE#pin_root keeps the root over its start on the ground: for a death that travels). Ludo clip GLBs have no skin, so the glTF importer would bring their joints in as empties
    with object actions (assigned to the armature they moved the whole orc 1 m down and barely bent a bone: first orc run,
    2026-11-28). Such clips are read straight from the GLB instead: every joint's world motion relative to its rest (glTF
    node TRS) is turned into pose-bone keys on our armature, sampled at the scene fps. The same conversion is run on the
    master GLB's own animation and compared with the importer's action ("clip_convert_check_m", must be ~0).
    A clip that repeats (Ludo's walk_forward is 3 steps cycles in 4 s) gets its action frame range set to one cycle, so
    sf_render and walk_check see one cycle ("clip_cycles" in --master-info).
  * saves the .blend; prints a summary with bone names for sf_bone (see bone_map.json)

It never modifies the GLB. Re-run it to rebuild the .blend from the sources at any time.
Status: run and verified on Blender 5.3.0 (Windows, 2026-11-28). Fixed on first run: the glTF importer adds an unweighted
"Icosphere" (the bone display shape, radius 1) which was measured as part of the body (figure came out 2.42 m with the feet
at z -1). Bounds are now taken from the evaluated body mesh in the rest pose, bone display shapes are dropped, and
the .blend is saved compressed and --master-info FILE records what was built. tools/art-pipeline/blender/test_blender_pipeline.py checks it."""
import bpy, hashlib, json, math, os, struct, sys
from mathutils import Matrix, Quaternion, Vector

GL2BL = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # glTF Y-up -> Blender Z-up: (x, y, z) -> (x, -z, y)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'layers': None, 'height': 1.8, 'out': None, 'anim': [], 'anim_glb': [], 'info': None, 'centre': 'root'}
    i = 0
    while i < len(a):
        k = a[i]; v = a[i + 1] if i + 1 < len(a) else None
        if k == '--glb': o['glb'] = v
        elif k == '--layers': o['layers'] = v
        elif k == '--height': o['height'] = float(v)
        elif k == '--out': o['out'] = v
        elif k == '--anim': o['anim'].append(v.split('=', 1))
        elif k == '--anim-glb': o['anim_glb'].append(v.split('=', 1))
        elif k == '--hold-pose': o.setdefault('hold', []).append(v)   # TARGET=SOURCE:BONE (see hold_pose)
        elif k == '--master-info': o['info'] = v
        elif k == '--centre': o['centre'] = v       # root (default: the first bone, a biped's pelvis) or bbox (quadrupeds)
        else: raise SystemExit('import_ludo_base: unknown option %s' % k)
        i += 2
    if not o['glb'] or not o['out']: raise SystemExit('import_ludo_base: --glb and --out are required')
    if not o['anim']: o['anim'] = [['Walk', 'walk_loop_quaternius']]
    return o


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_glb(path):
    before = set(bpy.data.objects); acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    return [o for o in bpy.data.objects if o not in before], [a for a in bpy.data.actions if a not in acts_before]


def world_bbox(objs, arm=None):
    """bounds of the evaluated (deformed) meshes in world space, in the armature's REST pose. Object.bound_box is not used:
    for a skinned mesh it can be stale in background mode, and it would include the walk pose of the current frame."""
    pp = arm.data.pose_position if arm else None
    if arm: arm.data.pose_position = 'REST'
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        oe = o.evaluated_get(dg); me = oe.to_mesh(); mw = oe.matrix_world
        for v in me.vertices:
            p = mw @ v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        oe.to_mesh_clear()
    if arm: arm.data.pose_position = pp; bpy.context.view_layer.update()
    return lo, hi


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
    return h.hexdigest()


def unparent_keep(o):
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw


def match_action(acts, src):
    """the importer may suffix action names (walk_loop_quaternius, walk_loop_quaternius_Armature, ...)"""
    exact = [a for a in acts if a.name == src]
    return exact[0] if exact else next((a for a in acts if a.name.startswith(src)), None)



# ---- Ludo clip GLBs (no skin): read the joints' animation from the file and key our armature's pose bones -------------
def read_glb(path):
    b = open(path, 'rb').read()
    if b[:4] != b'glTF': raise SystemExit('import_ludo_base: %s is not a binary glTF' % path)
    n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bin0 = 20 + n + 8
    def acc(i):
        A = g['accessors'][i]; bv = g['bufferViews'][A['bufferView']]
        if A['componentType'] != 5126: raise SystemExit('import_ludo_base: %s: accessor %d is not float' % (path, i))
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[A['type']]; o = bin0 + bv.get('byteOffset', 0) + A.get('byteOffset', 0)
        st = bv.get('byteStride', 4 * k)
        return [struct.unpack_from('<%df' % k, b, o + j * st) for j in range(A['count'])]
    return g, acc


def node_rest(nd):
    if 'matrix' in nd: m = nd['matrix']; return Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
    t = nd.get('translation', (0, 0, 0)); q = nd.get('rotation', (0, 0, 0, 1)); s = nd.get('scale', (1, 1, 1))
    return Matrix.LocRotScale(Vector(t), Quaternion((q[3], q[0], q[1], q[2])), Vector(s))


def sample_clip(path, anim_index=0):
    """{node name: [global glTF matrix per frame]} and rest globals, sampled at the scene fps.
    "a.glb+b.glb+c.glb" plays the files one after the other (the bow: notch, aim, shoot); a file listed twice holds longer."""
    if '+' in path:
        parts = [sample_clip(q, anim_index) for q in path.split('+')]   # "file@a:b" keeps seconds a to b of that file
        return parts[0][0], [f for r, fr, _ in parts for f in fr], parts[0][2]
    if '@' in path:
        f, rng = path.rsplit('@', 1); a, b = [float(x) for x in rng.split(':')]; rest, fr, fps = sample_clip(f, anim_index)
        return rest, fr[int(round(a * fps)):int(round(b * fps)) + 1], fps
    g, acc = read_glb(path); nodes = g['nodes']; A = g['animations'][anim_index]
    parent = {c: i for i, nd in enumerate(nodes) for c in nd.get('children', [])}
    tracks = {}
    for ch in A['channels']:
        smp = A['samplers'][ch['sampler']]
        if smp.get('interpolation', 'LINEAR') == 'CUBICSPLINE': raise SystemExit('import_ludo_base: %s uses CUBICSPLINE keys' % path)
        tracks[(ch['target']['node'], ch['target']['path'])] = ([t[0] for t in acc(smp['input'])], acc(smp['output']), smp.get('interpolation', 'LINEAR'))
    tmax = max(v[0][-1] for v in tracks.values()); sc = bpy.context.scene; fps = sc.render.fps / sc.render.fps_base
    nf = int(round(tmax * fps)) + 1

    def at(track, t, quat):
        ts, vs, mode = track
        if t <= ts[0]: v = vs[0]
        elif t >= ts[-1]: v = vs[-1]
        else:
            j = bisect(ts, t)
            if mode == 'STEP': v = vs[j]
            else:
                u = (t - ts[j]) / (ts[j + 1] - ts[j])
                if quat:
                    a = Quaternion((vs[j][3], vs[j][0], vs[j][1], vs[j][2])); c = Quaternion((vs[j + 1][3], vs[j + 1][0], vs[j + 1][1], vs[j + 1][2]))
                    return a.slerp(c, u)
                v = [x + (y - x) * u for x, y in zip(vs[j], vs[j + 1])]
        return Quaternion((v[3], v[0], v[1], v[2])) if quat else Vector(v)

    def local(i, t):
        nd = nodes[i]
        if 'matrix' in nd: return node_rest(nd)
        tr = tracks.get((i, 'translation')); ro = tracks.get((i, 'rotation')); scl = tracks.get((i, 'scale'))
        T = at(tr, t, False) if tr else Vector(nd.get('translation', (0, 0, 0)))
        q = nd.get('rotation', (0, 0, 0, 1)); R = at(ro, t, True) if ro else Quaternion((q[3], q[0], q[1], q[2]))
        S = at(scl, t, False) if scl else Vector(nd.get('scale', (1, 1, 1)))
        return Matrix.LocRotScale(T, R, S)

    def globals_(lf):
        G = {}
        def gm(i):
            if i not in G: G[i] = (gm(parent[i]) @ lf(i)) if i in parent else lf(i)
            return G[i]
        return {nodes[i].get('name', str(i)): gm(i) for i in range(len(nodes))}
    rest = globals_(lambda i: node_rest(nodes[i]))
    frames = [globals_(lambda i, t=f / fps: local(i, t)) for f in range(nf)]
    return rest, frames, fps


def bisect(ts, t):
    lo, hi = 0, len(ts) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if ts[m] <= t: lo = m
        else: hi = m
    return lo


def pose_action(arm, name, path, n=8):
    """A mount_pose.py JSON as an action: its frames (the riding seat over one gait cycle of the horse), or one held pose; keyed on frames 1..n+1, closing the loop."""
    J = json.load(open(path)); F = J.get('frames') or [J] * n; a = bpy.data.actions.new(name); a.use_fake_user = True
    if not arm.animation_data: arm.animation_data_create()
    arm.animation_data.action = a
    for f in range(len(F) + 1):
        P = F[f % len(F)]
        for pb in arm.pose.bones:
            q = P['bones'].get(pb.name)
            if q is None: continue
            pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f + 1)
            if pb.name == 'Pelvis': pb.location = P['pelvis_loc']; pb.keyframe_insert('location', frame=f + 1)
    return a


def clip_to_action(arm, A0, path, name, anim_index=0, pin_root=False, extra=(0.0, 0.0), cycle=True, stay=False):
    """key arm's pose bones so each joint deforms as in the clip: P = D @ R, D = the joint's world motion from rest.
    pin_root keeps the root bone over its first-frame ground position (a death that falls 1 m backwards would leave the
    160 px cell in the E and W rows), then slides the body as it drops so the final pose is centred on the pivot."""
    rest, frames, fps = sample_clip(path, anim_index)
    bones = [b for b in arm.data.bones if b.name in rest]
    if stay:   # a lunge keeps its arms but not its travel: the root stays over its first-frame ground position (the sprite cell is fixed)
        root = next(b.name for b in bones if not b.parent); p0 = frames[0][root].to_translation()
        for G in frames:
            d = G[root].to_translation() - p0; T = Matrix.Translation(Vector((d.x, 0.0, d.z)))
            for k in G: G[k] = T.inverted() @ G[k]
    if pin_root:
        root = next(b.name for b in bones if not b.parent); p0 = frames[0][root].to_translation()
        for G in frames:
            d = G[root].to_translation() - p0; T = Matrix.Translation(Vector((d.x, 0.0, d.z)))   # glTF ground plane = x, z
            for k in G: G[k] = T.inverted() @ G[k]
        # then slide the body, as it drops, so the lying body is centred on the pivot (hips on the pivot left the head
        # 1 m out of the cell: orc run 3). Progress = how far the root has come down towards its final height.
        names = [b.name for b in bones]; last = frames[-1]
        xs = [last[n].to_translation().x for n in names]; zs = [last[n].to_translation().z for n in names]
        cx, cz = (min(xs) + max(xs)) / 2 - p0.x, (min(zs) + max(zs)) / 2 - p0.z
        h0, h1 = frames[0][root].to_translation().y, last[root].to_translation().y
        for G in frames:
            u = max(0.0, min(1.0, (h0 - G[root].to_translation().y) / (h0 - h1))) if abs(h0 - h1) > 1e-4 else 1.0
            u = u * u * (3 - 2 * u); T = Matrix.Translation(Vector(((extra[0] - cx) * u, 0.0, (extra[1] - cz) * u)))
            for k in G: G[k] = T @ G[k]
    missing = [b.name for b in arm.data.bones if b.name not in rest]
    if missing: print('import_ludo_base: WARNING %s has no joint for bone(s) %s (left at rest)' % (path, ', '.join(missing)))
    A0i = A0.inverted(); C, Ci = GL2BL, GL2BL.inverted()
    restinv = {b.name: rest[b.name].inverted() for b in bones}
    pose_q = []      # per frame {bone: (quat, loc or None)}
    for G in frames:
        P = {b.name: A0i @ C @ (G[b.name] @ restinv[b.name]) @ Ci @ A0 @ b.matrix_local for b in bones}
        fr = {}
        for b in bones:
            if b.parent and b.parent.name in P:
                lr = b.parent.matrix_local.inverted() @ b.matrix_local
                basis = lr.inverted() @ P[b.parent.name].inverted() @ P[b.name]
                fr[b.name] = (basis.to_quaternion(), None)          # children only turn: no stretching
            else:
                basis = b.matrix_local.inverted() @ P[b.name]
                fr[b.name] = (basis.to_quaternion(), basis.to_translation())
        pose_q.append(fr)
    for b in bones:                                              # keep quaternion signs continuous
        for k in range(1, len(pose_q)):
            q, l = pose_q[k][b.name]
            if q.dot(pose_q[k - 1][b.name][0]) < 0: pose_q[k][b.name] = (-q, l)
    act = bpy.data.actions.new(name); act.use_fake_user = True
    if not arm.animation_data: arm.animation_data_create()
    prev = arm.animation_data.action; arm.animation_data.action = act
    prefs = bpy.context.preferences.edit; interp0 = prefs.keyframe_new_interpolation_type; prefs.keyframe_new_interpolation_type = 'LINEAR'
    try:
        for f, fr in enumerate(pose_q):
            for bn, (q, l) in fr.items():
                pb = arm.pose.bones[bn]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=f, group=bn)
                if l is not None: pb.location = l; pb.keyframe_insert('location', frame=f, group=bn)
    finally:
        prefs.keyframe_new_interpolation_type = interp0
    for pb in arm.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)
    arm.animation_data.action = prev
    names = [b.name for b in bones]; period = find_cycle(pose_q, names) if cycle else None; start = 0
    if period:   # mocap-style clips do not repeat exactly: take the cycle whose end comes back closest to its start
        start = min(range(0, len(pose_q) - period), key=lambda k: sum(1 - abs(pose_q[k][bn][0].dot(pose_q[k + period][bn][0])) for bn in names))
    act.use_frame_range = True; act.frame_start = start; act.frame_end = start + period if period else len(pose_q) - 1
    return act, {'frames': len(pose_q), 'fps': fps, 'cycle_frames': period, 'cycle_start': start, 'cycles': round((len(pose_q) - 1) / period, 2) if period else 1}


def posed_bbox_xy(meshes):
    """horizontal world bounds of the evaluated (posed) meshes at the current frame"""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); xs, ys = [], []
    for o in meshes:
        oe = o.evaluated_get(dg); me = oe.to_mesh(); mw = oe.matrix_world
        for v in me.vertices: p = mw @ v.co; xs.append(p.x); ys.append(p.y)
        oe.to_mesh_clear()
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)


def centre_corpse(arm, A0, meshes, path, name, act, info):
    """second pass for a pinned death: the joints leave out the weapon, so centre the whole posed mesh of the last frame
    (the cleaver in the outstretched hand pushed the corpse out of the cell: orc run 5)"""
    if not arm.animation_data: arm.animation_data_create()
    prev = arm.animation_data.action; arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots: arm.animation_data.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(act.frame_range[1])); mx, my, wx, wy = posed_bbox_xy(meshes)
    arm.animation_data.action = prev
    # world offset -> glTF ground offset: world = W3 @ A0^-1 @ C @ gl (rotation and scale only)
    M = arm.matrix_world.to_3x3() @ A0.inverted().to_3x3() @ GL2BL.to_3x3(); t = M.inverted() @ Vector((-mx, -my, 0.0))
    bpy.data.actions.remove(act)
    act2, ci = clip_to_action(arm, A0, path, name, pin_root=True, extra=(t.x, t.z))
    info.update(ci, corpse_shift_m=[round(-mx, 3), round(-my, 3)], corpse_size_m=[round(wx, 3), round(wy, 3)])
    return act2


def hold_pose(arm, target, source, bone):
    """--hold-pose WarWalk=WarIdle:R_Collar: the bone and everything under it hold their pose from the first frame of the
    source action through the whole target action, while the rest of the body plays the target (UO war mode: the weapon arm
    stays raised as in the war stance while the legs walk or run). Keys go at every frame of the target's range, so the
    arm follows the torso it hangs from."""
    T, S = bpy.data.actions.get(target), bpy.data.actions.get(source)
    if not T or not S or bone not in arm.data.bones: raise SystemExit('import_ludo_base: --hold-pose %s=%s:%s: no such action or bone' % (target, source, bone))
    sub = [b.name for b in arm.data.bones if b.name == bone or any(p.name == bone for p in b.parent_recursive)]
    if not arm.animation_data: arm.animation_data_create()
    sc = bpy.context.scene; prev = arm.animation_data.action; f0 = int(round(S.frame_range[0]))
    def use(act):
        arm.animation_data.action = act
        if act is not None and hasattr(arm.animation_data, 'action_slot') and getattr(act, 'slots', None):
            try: arm.animation_data.action_slot = act.slots[0]
            except Exception: pass
    use(S); sc.frame_set(f0); q = {bn: arm.pose.bones[bn].rotation_quaternion.copy() for bn in sub}
    use(T); b = int(round(max(T.frame_range[1], getattr(T, 'curve_frame_range', T.frame_range)[1])))   # the keys, not a manual range: range_s may cut a cycle past frame_range
    for f in range(0, b + 1):   # overwrite every frame up to the end of the used range (keyframe_insert replaces a key at that frame)
        for bn in sub:
            pb = arm.pose.bones[bn]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = q[bn]; pb.keyframe_insert('rotation_quaternion', frame=f, group=bn)
    use(prev)
    print('import_ludo_base: %s holds %s (%d bones) from %s frame %d' % (target, bone, len(sub), source, f0))


def find_cycle(pose_q, names):
    """the shortest lag after which every bone's rotation repeats (None if the clip does not repeat)"""
    n = len(pose_q) - 1
    if n < 16: return None
    span = max(1 - abs(pose_q[0][bn][0].dot(pose_q[k][bn][0])) for bn in names for k in range(n + 1))
    if span < 1e-4: return None          # a near-still clip: nothing to cut
    def err(L):
        s = 0.0; c = 0
        for k in range(0, n - L + 1):
            for bn in names: s += 1 - abs(pose_q[k][bn][0].dot(pose_q[k + L][bn][0])); c += 1
        return s / c
    E = {L: err(L) for L in range(4, n // 2 + 1)}
    if not E: return None
    med = sorted(E.values())[len(E) // 2]
    for L in sorted(E):
        if E[L] < 0.1 * med and E[L] <= E.get(L - 1, 9) and E[L] <= E.get(L + 1, 9) and E[L] < 1e-3: return L
    return None


def convert_check(arm, ref_action, test_action, frames=(0, 5, 11, 17, 23)):
    """largest bone-head distance (m, world) between the importer's action and our conversion of the same animation"""
    sc = bpy.context.scene; worst = 0.0; off = int(round(ref_action.frame_range[0]))   # the importer may start at frame 1
    for f in frames:
        pos = []
        for a, fa in ((ref_action, f + off), (test_action, f)):
            arm.animation_data.action = a
            if hasattr(arm.animation_data, 'action_slot') and a.slots: arm.animation_data.action_slot = a.slots[0]
            sc.frame_set(fa); pos.append([arm.matrix_world @ pb.head for pb in arm.pose.bones])
        worst = max([worst] + [(p - q).length for p, q in zip(*pos)])
    return round(worst, 4)


def main():
    o = args(); clear_scene(); glb_hash = sha256(o['glb'])
    objs, acts = import_glb(o['glb'])
    A0 = next(x for x in objs if x.type == 'ARMATURE').matrix_world.copy()    # armature space vs world as imported
    # the glTF importer makes an "Icosphere" mesh as the bones' display shape: not part of the character
    shapes = {pb.custom_shape for x in objs if x.type == 'ARMATURE' for pb in x.pose.bones if pb.custom_shape}
    for x in objs:
        if x.type == 'ARMATURE':
            for pb in x.pose.bones: pb.custom_shape = None
    shape_names = {sh.name for sh in shapes}; n_shapes = len(shapes)
    objs = [x for x in objs if x.name not in shape_names]
    for nm in shape_names: bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)
    arms = [x for x in objs if x.type == 'ARMATURE']; meshes = [x for x in objs if x.type == 'MESH']
    if len(arms) != 1 or not meshes: raise SystemExit('import_ludo_base: expected 1 armature and a mesh, got %d armature(s), %d mesh(es)' % (len(arms), len(meshes)))
    arm = arms[0]; arm.name = 'Armature'; arm.data.name = 'Armature'
    if arm.parent: unparent_keep(arm)
    for m in meshes:
        if m.parent and m.parent != arm: unparent_keep(m); m.parent = arm; m.matrix_parent_inverse = arm.matrix_world.inverted()
    for x in objs:                                    # Ludo's empty "world" root and any other leftover empties
        if x.type == 'EMPTY' and not x.children: bpy.data.objects.remove(x, do_unlink=True)
    bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm); h = hi.z - lo.z
    if h <= 0: raise SystemExit('import_ludo_base: mesh has no height')
    s = o['height'] / h
    arm.scale = arm.scale * s; bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm)
    # feet on the origin; x/y centred on the pelvis (not the bbox, which the arms make lopsided) so turning in place is stable
    pel = arm.matrix_world @ arm.data.bones[0].head_local
    if o['centre'] == 'bbox': pel = (lo + hi) / 2   # a quadruped's root bone sits at its hips: turn about the middle of the body
    arm.location = arm.location - Vector((pel.x, pel.y, lo.z)); bpy.context.view_layer.update()
    lo, hi = world_bbox(meshes, arm)

    # layer collections from layers.json (sf_render needs one top-level collection per layer id; armature stays outside)
    sc = bpy.context.scene; layer_ids = ['body']
    if o['layers']: layer_ids = [L['id'] for L in json.load(open(o['layers']))['layers']]
    for lid in layer_ids:
        if lid not in bpy.data.collections:
            c = bpy.data.collections.new(lid); sc.collection.children.link(c)
    for m in meshes:
        for c in list(m.users_collection): c.objects.unlink(m)
        bpy.data.collections['body'].objects.link(m)
    for c in list(arm.users_collection):
        if c != sc.collection: c.objects.unlink(arm)
    if arm.name not in sc.collection.objects: sc.collection.objects.link(arm)

    # actions
    named = []
    for game_name, src in o['anim']:
        a = match_action(acts, src)
        if not a: print('import_ludo_base: WARNING no action like "%s" in the GLB (found: %s)' % (src, ', '.join(x.name for x in acts))); continue
        a.name = game_name; a.use_fake_user = True; named.append(game_name)
    clips = {}; check = None
    if o['anim_glb'] and named:      # prove the clip conversion on the master's own animation first
        test, _ = clip_to_action(arm, A0, o['glb'], '_convert_check')
        check = convert_check(arm, bpy.data.actions[named[0]], test); bpy.data.actions.remove(test)
        print('import_ludo_base: clip conversion check on %s: %.4f m' % (named[0], check))
        if check > 0.02: raise SystemExit('import_ludo_base: the clip conversion is off by %.3f m on the master\'s own animation' % check)
    for game_name, path in o['anim_glb']:
        flags = path.split('#')[1:]; path = path.split('#')[0]; pin = 'pin_root' in flags   # flags: #pin_root, #nocycle
        if path.startswith('pose:'):    # a static pose from tools/art-pipeline/blender/mount_pose.py (the riding seat): the same pose on every frame
            pose_action(arm, game_name, path[5:]); named.append(game_name); clips[game_name] = {'source': os.path.basename(path), 'mode': 'pose'}
            print('import_ludo_base: %s <- pose %s' % (game_name, os.path.basename(path))); continue
        g, _ = read_glb(path.split('+')[0].split('@')[0])
        if not g.get('animations'): print('import_ludo_base: WARNING %s has no animation' % path); continue
        if g.get('skins'):          # a full rigged GLB: the importer makes a real bone action
            objs2, acts2 = import_glb(path)
            for a in acts2[:1]: a.name = game_name; a.use_fake_user = True; named.append(game_name)
            for x in objs2: bpy.data.objects.remove(x, do_unlink=True)   # keep the action, drop the duplicate rig
            clips[game_name] = {'source': os.path.basename(path), 'mode': 'importer'}
        else:
            a, ci = clip_to_action(arm, A0, path, game_name, pin_root=pin, cycle='nocycle' not in flags, stay='stay' in flags)
            if pin: a = centre_corpse(arm, A0, meshes, path, game_name, a, ci)
            named.append(game_name); ci['pin_root'] = pin
            clips[game_name] = dict(ci, source=os.path.basename(path), mode='converted')
            print('import_ludo_base: %s <- %s: %d frames at %g fps, %s' % (game_name, os.path.basename(path), ci['frames'], ci['fps'],
                  'one cycle = frames %d-%d (%.2f cycles in the clip)' % (ci['cycle_start'], ci['cycle_start'] + ci['cycle_frames'], ci['cycles']) if ci['cycle_frames'] else 'does not repeat'))
    for h in o.get('hold', []): hold_pose(arm, *h.replace(':', '=').split('='))
    if not arm.animation_data: arm.animation_data_create()
    if named: arm.animation_data.action = bpy.data.actions[named[0]]

    for im in bpy.data.images:                       # keep the GLB's textures inside the .blend: one self-contained master
        if not im.packed_file and im.source == 'FILE':
            try: im.pack()
            except RuntimeError: pass
    info = {'source_glb': os.path.relpath(o['glb']).replace(os.sep, '/'), 'source_glb_sha256': glb_hash, 'blender': bpy.app.version_string,
            'height_m': round(hi.z - lo.z, 4), 'scale': round(s, 6), 'feet_z': round(lo.z, 5), 'armature': arm.name,
            'bones': len(arm.data.bones), 'body_meshes': [m.name for m in meshes], 'layers': layer_ids, 'actions': named,
            'removed_bone_display_shapes': n_shapes, 'centre': o['centre'], 'clips': clips, 'clip_convert_check_m': check}
    sc['sf_master'] = json.dumps(info)                # recorded inside the .blend too
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['info']: json.dump(info, open(o['info'], 'w'), indent=1)
    if sha256(o['glb']) != glb_hash: raise SystemExit('import_ludo_base: the GLB changed while building (it must never be written)')
    print('import_ludo_base: saved %s' % o['out'])
    print('  armature "%s", %d bones, scale %.4f, height %.3f m, feet z %.4f' % (arm.name, len(arm.data.bones), s, hi.z - lo.z, lo.z))
    print('  layers: %s' % ', '.join(layer_ids))
    print('  actions: %s' % ', '.join(named or ['(none)']))
    print('  next: blender -b %s -P tools/sprites3d/sf_render.py -- --config <config.json> --preview' % o['out'])


if __name__ == '__main__':
    main()
