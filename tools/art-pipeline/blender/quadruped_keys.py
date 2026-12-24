"""Key a walk cycle and a death fall on a four-legged creature's rig (Ludo "General" rig) inside its master .blend.

    blender -b work/giant_rat.blend -P tools/art-pipeline/blender/quadruped_keys.py -- \
        --config tools/art-pipeline/configs/giant_rat.json --out work/giant_rat_keyed.blend [--report work/giant_rat_keys.json]

Why: Ludo's library clips only retarget onto humanoid rigs, and its prompt clips for other rigs are 16 frames long and
cannot make a gait (Ludo docs, "Animating with Prompts"). So the walk and the death are keyed here, from the config's
"quadruped" block, with no paid generation:

  walk   each leg's lowest bone gets a temporary IK constraint whose target follows a planted-then-swing foot path
         (stance: the foot slides straight back at a steady speed = ground speed; swing: it lifts on a sine arc and
         comes forward). Legs step in the order and phases the config gives (default: lateral-sequence walk,
         LH 0, LF .25, RH .5, RF .75). The body bobs twice per cycle, the spine and tail sway, the head counters.
         The IK result is baked into plain quaternion keys and the constraints and targets are removed. In place: the
         game moves the creature, and strideTiles (written to the report) locks the cycle to the distance moved.
         "gait": "hop" (the hare): the front pair and the hind pair each step in sync (the legs' phases: LH = RH,
         LF = RF), the body rises "hop_m" over the "air" window of the cycle (and a third as high over "gather") and
         pitches "pitch_deg" nose-up at take-off, nose-down at landing. A hop covers more ground than the paws slide:
         "cycle_m" is the distance per cycle that strideTiles locks to (default stride_m / duty).
  death  "style": "curl" (the spider): the legs fold in under the body, which sinks to the ground. Otherwise
  death  the whole body rolls onto its side about the line of its feet (like a table tipping over), legs tuck, head
         and tail droop, with a small settle at the end. The last frame is the corpse.

Bones are named in the config (Ludo's General rig names them bone_0..bone_N). Facing is found from the rig (head ahead
of the root), so the creature faces S (-Y) as sf_render.py expects whatever way the GLB was built.
The master .blend is not changed: the result is saved to --out."""
import bpy, json, math, os, sys
from mathutils import Matrix, Quaternion, Vector

TILE_PX = 0.98 * 46.2    # one tile in sprite pixels (walk_check.py: a tile is 0.98 m at 46.2 px per metre)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'config': None, 'out': None, 'report': None}
    for i in range(0, len(a) - 1, 2): o[a[i].lstrip('-')] = a[i + 1]
    if not o['config'] or not o['out']: raise SystemExit('quadruped_keys: --config and --out are required')
    return o


def smooth(u):
    u = max(0.0, min(1.0, u)); return u * u * (3 - 2 * u)


def body_meshes(arm):
    return [m for m in bpy.data.objects if m.type == 'MESH' and (m.parent == arm or any(md.type == 'ARMATURE' and md.object == arm for md in m.modifiers))]


def world_bbox(meshes):
    dg = bpy.context.evaluated_depsgraph_get(); lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for m in meshes:
        e = m.evaluated_get(dg); me = e.to_mesh()
        for v in me.vertices:
            p = e.matrix_world @ v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        e.to_mesh_clear()
    return lo, hi


def rest_rel(b):
    return b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local


def key_from_matrices(arm, act, frames_mats, root_name):
    """frames_mats: list of {bone: armature-space pose matrix}. Keys quaternion basis (and location for the root)."""
    if not arm.animation_data: arm.animation_data_create()
    arm.animation_data.action = act
    prefs = bpy.context.preferences.edit; interp0 = prefs.keyframe_new_interpolation_type; prefs.keyframe_new_interpolation_type = 'LINEAR'
    prev = {}
    try:
        for f, M in enumerate(frames_mats):
            for b in arm.data.bones:
                if b.name not in M: continue
                if b.parent and b.parent.name in M:
                    basis = rest_rel(b).inverted() @ M[b.parent.name].inverted() @ M[b.name]
                elif b.parent:
                    basis = rest_rel(b).inverted() @ b.parent.matrix_local.inverted() @ M[b.name]
                else:
                    basis = b.matrix_local.inverted() @ M[b.name]
                q = basis.to_quaternion()
                if b.name in prev and q.dot(prev[b.name]) < 0: q = -q
                prev[b.name] = q
                pb = arm.pose.bones[b.name]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=f, group=b.name)
                if b.name == root_name: pb.location = basis.to_translation(); pb.keyframe_insert('location', frame=f, group=b.name)
    finally:
        prefs.keyframe_new_interpolation_type = interp0
    for pb in arm.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)


def rot_about(axis, ang, pivot):
    return Matrix.Translation(pivot) @ Matrix.Rotation(ang, 4, axis) @ Matrix.Translation(-pivot)


def set_rel_rot(arm, name, axis_arm, ang):
    """turn a bone by ang about an armature-space axis, measured in its rest frame (so it is carried by its parents)"""
    b = arm.data.bones[name]; ax = (b.matrix_local.to_3x3().inverted() @ axis_arm).normalized()
    pb = arm.pose.bones[name]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = Quaternion(ax, ang) @ pb.rotation_quaternion


def lie_on_ground(arm, act, meshes, root, ground_z):
    """death "ground": a wide body tipped over its side ends up in the air or beside its cell; move the root on every
    frame (progressively) so the lowest point is on the ground and the body is centred on the pivot."""
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots: arm.animation_data.action_slot = act.slots[0]
    sc = bpy.context.scene; b = arm.data.bones[root]; pb = arm.pose.bones[root]; end = int(act.frame_end)
    to_bone = b.matrix_local.to_3x3().inverted() @ arm.matrix_world.to_3x3().inverted(); locs = []
    for f in range(end + 1):
        sc.frame_set(f); lo, hi = world_bbox(meshes); k = smooth(f / (end * 0.7))
        d = Vector((-(lo.x + hi.x) / 2 * k, -(lo.y + hi.y) / 2 * k, (ground_z - lo.z) * k))
        locs.append(pb.location.copy() + to_bone @ d)
    for f, l in enumerate(locs): pb.location = l; pb.keyframe_insert('location', frame=f, group=root)
    reset_pose(arm)


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)


def main():
    o = args(); cfg = json.load(open(o['config'])); Q = cfg['quadruped']
    arm = bpy.data.objects[cfg.get('armature', 'Armature')]; sc = bpy.context.scene
    if arm.animation_data: arm.animation_data.action = None
    reset_pose(arm); bpy.context.view_layer.update()
    root = Q['root']; legs = Q['legs']
    W = arm.matrix_world; Wi = W.inverted(); W3i = W.to_3x3().normalized().inverted()
    up = (W3i @ Vector((0, 0, 1))).normalized()
    head_w = W @ arm.data.bones[Q['head']].head_local; root_w = W @ arm.data.bones[root].head_local
    if Q.get('forward_bones'):                                      # [front, back], when head - root does not point forward
        head_w, root_w = [W @ arm.data.bones[n].head_local for n in Q['forward_bones']]
    fwd_w = Vector((head_w.x - root_w.x, head_w.y - root_w.y, 0)).normalized()   # the way the head points (S = -Y)
    if Q.get('forward_world'): fwd_w = Vector((Q['forward_world'][0], Q['forward_world'][1], 0)).normalized()   # a model whose bones all stand in one vertical plane (the Bellkeeper)
    fwd = (W3i @ fwd_w).normalized(); lat = fwd.cross(up).normalized()
    meshes = body_meshes(arm); lo, hi = world_bbox(meshes)
    height = hi.z - lo.z
    width = abs((hi - lo).x * fwd_w.y) + abs((hi - lo).y * fwd_w.x)   # across the body
    s_arm = 1.0 / W.to_scale().x                                     # world metres -> armature units
    report = {'facing_vector': [round(fwd_w.x, 3), round(fwd_w.y, 3)],
              'height_m': round(height, 3), 'width_m': round(width, 3)}

    def gait(spec, name, rkey):
        # ---------------- walk ----------------
        WK = spec; N = int(WK.get('frames', 24)); duty = WK.get('duty', 0.6)
        stride = WK.get('stride_m', 0.5 * height) * s_arm; lift = WK.get('lift_m', 0.12 * height) * s_arm
        bob = WK.get('bob_m', 0.03 * height) * s_arm; sway = math.radians(WK.get('sway_deg', 3)); tail_sway = math.radians(WK.get('tail_deg', 10))
        nod = math.radians(WK.get('nod_deg', 3))
        hop = WK.get('gait') == 'hop'; hop_h = WK.get('hop_m', 0.25 * height) * s_arm; pitch = math.radians(WK.get('pitch_deg', 14))
        air = WK.get('air', [0.35, 0.65]); gather = WK.get('gather', [0.85, 1.0])
        def arc(t, w):                                                  # 0..1..0 over the window w of the cycle
            return math.sin(math.pi * (t - w[0]) / (w[1] - w[0])) if w[0] < t < w[1] else 0.0
        empties = {}; cons = []
        for key, L in legs.items():
            last = L['chain'][-1]; b = arm.data.bones[last]
            e = bpy.data.objects.new('_ik_' + key, None); sc.collection.objects.link(e); empties[key] = (e, b.tail_local.copy())
            c = arm.pose.bones[last].constraints.new('IK'); c.target = e; c.chain_count = len(L['chain']); c.use_tail = True
            c.use_stretch = False; cons.append((last, c))
            for n in L['chain']: arm.pose.bones[n].ik_stretch = 0.0
        walk_mats = []
        for f in range(N + 1):
            t0 = f / N; reset_pose(arm)
            pb = arm.pose.bones[root]; br = arm.data.bones[root]
            dz = -bob * (0.5 - 0.5 * math.cos(4 * math.pi * t0))
            if hop: dz = hop_h * (arc(t0, air) + arc(t0, gather) / 3)
            pb.location = br.matrix_local.to_3x3().inverted() @ (up * dz)
            rock = math.radians(WK.get('rock_deg', 0)); rise = WK.get('rise_m', 0.0) * s_arm
            if rise or rock:                                             # gallop: the body rises in the suspension and rocks nose-up / nose-down once a stride
                pb.location = br.matrix_local.to_3x3().inverted() @ (up * (rise * math.sin(2 * math.pi * (t0 - 0.35))))
                set_rel_rot(arm, root, lat, rock * math.sin(2 * math.pi * t0))
            if hop: set_rel_rot(arm, root, lat, pitch * math.sin(2 * math.pi * (t0 - (air[0] + air[1]) / 2 + 0.5)))
            for i, n in enumerate(Q.get('spine', [])): set_rel_rot(arm, n, up, sway * math.sin(2 * math.pi * t0 - 0.4 * i))
            set_rel_rot(arm, Q['head'], up, -sway * 1.5 * math.sin(2 * math.pi * t0)); set_rel_rot(arm, Q['head'], lat, nod * math.sin(4 * math.pi * t0))
            for i, n in enumerate(Q.get('tail', [])): set_rel_rot(arm, n, up, tail_sway * math.sin(2 * math.pi * t0 - 0.6 * (i + 1)) / (1 + 0.3 * i))
            for key, L in legs.items():
                e, base = empties[key]; t = (t0 + WK.get('phases', {}).get(key, L.get('phase', 0.0))) % 1.0
                if t < duty: off = stride / 2 - stride * (t / duty); z = 0.0
                else:
                    u = (t - duty) / (1 - duty); off = -stride / 2 + stride * smooth(u); z = lift * math.sin(math.pi * u)
                e.location = W @ (base + fwd * off + up * z)
            bpy.context.view_layer.update()
            M = {p.name: p.matrix.copy() for p in arm.pose.bones}
            for key, L in legs.items():                                   # paws stay level with the ground (rest attitude)
                paw = L.get('paw')
                if paw: M[paw] = Matrix.Translation(M[L['chain'][-1]] @ Vector((0, arm.data.bones[L['chain'][-1]].length, 0))) @ arm.data.bones[paw].matrix_local.to_3x3().to_4x4()
            walk_mats.append(M)
        for n, c in cons: arm.pose.bones[n].constraints.remove(c)
        for e, _ in empties.values(): bpy.data.objects.remove(e, do_unlink=True)
        walk_mats = walk_mats[:N] + [walk_mats[0]]                         # the loop closes exactly
        act = bpy.data.actions.new(name); act.use_fake_user = True
        key_from_matrices(arm, act, walk_mats, root); act.use_frame_range = True; act.frame_start = 0; act.frame_end = N
        stride_m = WK.get('cycle_m', stride / s_arm / duty) if hop else stride / s_arm; px_per_m = cfg['figure_px'] / cfg['figure_height_m']
        report[rkey] = {'action': act.name, 'frames': N, 'duty': duty, 'stride_m': round(stride_m, 3), 'lift_m': round(lift / s_arm, 3),
                          'stride_px': round(stride_m * px_per_m, 1), 'stride_tiles': round(stride_m * px_per_m / TILE_PX, 3),
                          'phases': {k: WK.get('phases', {}).get(k, L.get('phase', 0.0)) for k, L in legs.items()}}

    gait(Q.get('walk', {}), Q.get('walk_action', 'Walk'), 'walk')
    if Q.get('run'): gait(Q['run'], Q.get('run_action', 'Run'), 'run')

    # ---------------- idle ----------------
    IK = Q.get('idle')
    if IK:
        # The living idle (owner, 2026-12-23): the head looks to each side and nods, the tail waves root to tip. The motion and its numbers
        # follow blender-kiln's quadruped idle (tools/quadruped.py, MIT, (c) 2026 Nicolas Dolphens, github.com/elithril/blender-kiln); legs and
        # body stay in the rest pose, so the feet never move and a rider stays seated. "neck" is left out where the neck bone carries the legs.
        NI = int(IK.get('frames', 48)); head = IK.get('head', Q['head']); neck = IK.get('neck'); tail = IK.get('tail', Q.get('tail', []))
        for n in [head, neck] if neck else [head]:
            below = {c.name for c in arm.data.bones[n].children_recursive}
            if any(L['chain'][0] in below for L in legs.values()): raise SystemExit('quadruped_keys: idle bone %s carries a leg' % n)
        look_deg = IK.get('look_deg', 20); nod = math.radians(IK.get('nod_deg', 3)); wave = math.radians(IK.get('tail_deg', 10))
        idle_mats = []; before = arm.animation_data.action if arm.animation_data else None
        if before: arm.animation_data.action = None                        # or the walk just keyed would pose the first frame
        for f in range(NI + 1):
            w = 2 * math.pi * (f % NI) / NI; reset_pose(arm)
            look = math.radians(look_deg) * math.sin(w) * min(1.0, abs(math.sin(w)) * 1.5)
            if neck: set_rel_rot(arm, neck, up, 0.4 * look)
            set_rel_rot(arm, head, lat, nod * math.sin(w)); set_rel_rot(arm, head, up, (0.6 if neck else 1.0) * look)
            for i, n in enumerate(tail):
                amp = wave * (1 + 0.25 * i) / (1 + 0.125 * (len(tail) - 1))
                set_rel_rot(arm, n, up, amp * math.sin(w - 0.55 * i))
            bpy.context.view_layer.update()
            idle_mats.append({p.name: p.matrix.copy() for p in arm.pose.bones})
        old = bpy.data.actions.get('Idle')
        if old: old.name = 'Idle_clip'                                    # the Ludo prompt clip this replaces
        act = bpy.data.actions.new('Idle'); act.use_fake_user = True
        key_from_matrices(arm, act, idle_mats, root); act.use_frame_range = True; act.frame_start = 0; act.frame_end = NI
        arm.animation_data.action = before
        report['idle'] = {'action': act.name, 'frames': NI, 'head': head, 'neck': neck}

    # ---------------- death ----------------
    DK = Q.get('death', {}); ND = int(DK.get('frames', 20)); side = 1 if DK.get('side', 'right') == 'right' else -1
    roll = math.radians(DK.get('roll_deg', 88)); tuck = math.radians(DK.get('tuck_deg', 28)); droop = math.radians(DK.get('droop_deg', 22))
    rh = arm.data.bones[root].head_local
    rh_w = W @ rh                                                     # tip over the ground line on the chosen side
    pivot = Wi @ Vector((rh_w.x, rh_w.y, lo.z)) + lat * (side * width * 0.45 * s_arm)
    death_mats = []; curl = DK.get('style') == 'curl'
    for f in range(ND + 1 if curl else 0):
        k = smooth(f / (ND * 0.85)); reset_pose(arm); angles = DK.get('angles_deg', [-35, 55, 45])
        for key, L in legs.items():
            for i, n in enumerate(L['chain']):
                bn = arm.data.bones[n]; d = bn.tail_local - arm.data.bones[L['chain'][0]].head_local; d = d - up * d.dot(up)
                ax = up.cross(d.normalized())                       # + bends the segment down and in, - lifts it
                set_rel_rot(arm, n, ax, math.radians(angles[min(i, len(angles) - 1)]) * k)
        for i, n in enumerate(Q.get('tail', [])): set_rel_rot(arm, n, lat, -math.radians(DK.get('tail_deg', 12)) * k)
        bpy.context.view_layer.update()
        low, _ = world_bbox(meshes)                                 # sink or lift so the lowest point is on the ground
        drop = up * ((lo.z - low.z) * s_arm) * k
        death_mats.append({p.name: Matrix.Translation(drop) @ p.matrix.copy() for p in arm.pose.bones})
    for f in range(0 if curl else ND + 1):
        u = f / ND; k = smooth(u / 0.7) if u < 0.7 else 1.0 + 0.06 * math.sin(math.pi * (u - 0.7) / 0.3) * (1 - (u - 0.7) / 0.3)
        reset_pose(arm)
        for key, L in legs.items():
            front = key.endswith('F') if len(key) > 1 else True
            set_rel_rot(arm, L['chain'][0], lat, (tuck if front else -tuck) * min(1.0, k))
            if len(L['chain']) > 1: set_rel_rot(arm, L['chain'][1], lat, (-0.6 * tuck if front else 0.6 * tuck) * min(1.0, k))
        set_rel_rot(arm, Q['head'], lat, droop * min(1.0, k))
        for i, n in enumerate(Q.get('tail', [])): set_rel_rot(arm, n, up, side * math.radians(8) * min(1.0, k))
        bpy.context.view_layer.update()
        M = {p.name: p.matrix.copy() for p in arm.pose.bones}
        R = rot_about(fwd * side, roll * k, pivot)
        M = {n: R @ m for n, m in M.items()}                             # tip the whole posed body over
        death_mats.append(M)
    act = bpy.data.actions.new(Q.get('death_action', 'Death')); act.use_fake_user = True
    key_from_matrices(arm, act, death_mats, root); act.use_frame_range = True; act.frame_start = 0; act.frame_end = ND
    if DK.get('ground'): lie_on_ground(arm, act, meshes, root, lo.z)
    report['death'] = {'action': act.name, 'frames': ND, 'roll_deg': math.degrees(roll), 'side': 'right' if side > 0 else 'left'}

    arm.animation_data.action = bpy.data.actions.get(Q.get('walk_action', 'Walk'))
    info = json.loads(sc.get('sf_master', '{}')); info.setdefault('actions', []); info['actions'] += [report[k]['action'] for k in ('walk', 'run', 'death') if k in report]
    info['quadruped_keys'] = report; sc['sf_master'] = json.dumps(info)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['report']: json.dump(report, open(o['report'], 'w'), indent=1)
    print('quadruped_keys: saved %s' % o['out']); print(json.dumps(report, indent=1))


if __name__ == '__main__':
    main()
