"""Key the movements Ludo cannot make for creatures that do not walk on legs, inside the creature's master .blend.

    blender -b work/harpy.blend -P tools/art-pipeline/blender/motion_keys.py -- \
        --config tools/art-pipeline/configs/harpy.json --out work/harpy_keyed.blend [--report work/harpy_keys.json]

Same call as quadruped_keys.py (make_creature.py picks the script with pipeline "keys_script"). The config's "motion"
block chooses one "type":

  slither  a snake (one chain of bones, head first). Walk: a sine wave travels down the body from head to tail
           (yaw only, so the belly stays down), the head slightly steadier. Death: the body leaves the wave for a slack
           curve and rolls belly up. In place: the game moves it, strideTiles = one wavelength per cycle ("cycle_m").
  flap     a winged biped with named shoulders and elbows (the harpy). Walk: the body hangs "hover_m" above the ground,
           bobbing, leaning forward, wings beating with the elbows lagging, legs trailing. Death is not keyed here: the
           humanoid death clip converts onto the same bone names (pipeline anim_glb).

Facing: "front" (bone) minus "back" (bone) in the rest pose, flattened; the config's facing_offset_deg turns it to S.
The master .blend is not changed: the result is saved to --out."""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quadruped_keys import args, body_meshes, key_from_matrices, reset_pose, set_rel_rot, smooth, world_bbox, TILE_PX  # noqa: E402


def new_action(name, mats, arm, root):
    old = bpy.data.actions.get(name)          # a model can come with its own walk: the keyed one takes the name
    if old: bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name); act.use_fake_user = True
    key_from_matrices(arm, act, mats, root); act.use_frame_range = True; act.frame_start = 0; act.frame_end = len(mats) - 1
    return act


def local_weights(arm, chain, reach=2):
    """A snake modelled coiled gets some vertices weighted to a far part of the body that lay close by: straightened,
    they stretch into spikes. Keep only the bones within "reach" links of the bone each vertex is nearest to."""
    W = arm.matrix_world; segs = [(W @ arm.data.bones[c].head_local, W @ arm.data.bones[c].tail_local) for c in chain]
    def dist(p, a, b):
        t = max(0.0, min(1.0, (p - a).dot(b - a) / max((b - a).length_squared, 1e-12))); return (p - a - (b - a) * t).length
    changed = 0
    for m in body_meshes(arm):
        idx = {g.index: chain.index(g.name) for g in m.vertex_groups if g.name in chain}
        for v in m.data.vertices:
            p = m.matrix_world @ v.co; near = min(range(len(chain)), key=lambda i: dist(p, *segs[i]))
            far = [g.group for g in v.groups if g.group in idx and abs(idx[g.group] - near) > reach and g.weight > 0]
            if not far: continue
            for gi in far: m.vertex_groups[gi].remove([v.index])
            kept = sum(g.weight for g in v.groups if g.group in idx)
            if kept < 0.05: (m.vertex_groups.get(chain[near]) or m.vertex_groups.new(name=chain[near])).add([v.index], 1.0, 'REPLACE')
            changed += 1
    return changed


def slither(arm, M, up, s_arm, report):
    """M: the config's motion block. Bones in M["chain"] run from the head (the root) to the tail."""
    chain = M['chain']; B = arm.data.bones; n = len(chain)
    report['reweighted_vertices'] = local_weights(arm, chain)
    P = [B[c].head_local.copy() for c in chain]; P.append(B[chain[-1]].tail_local.copy())
    seg = [P[i + 1] - P[i] for i in range(n)]
    flat = [v - up * v.dot(up) for v in seg]; L = [max(v.length, 1e-6) for v in flat]; total = sum(L)
    fwd = (P[0] - P[min(2, n - 1)]); fwd = (fwd - up * fwd.dot(up)).normalized(); back = -fwd; lat = fwd.cross(up).normalized()
    yaw_of = lambda v: math.atan2(v.dot(lat), v.dot(back))          # angle from "straight back", in the ground plane
    rest_yaw = [yaw_of(v) for v in flat]
    for i in range(1, n):                                           # unwrap: neighbours differ by less than half a turn
        while rest_yaw[i] - rest_yaw[i - 1] > math.pi: rest_yaw[i] -= 2 * math.pi
        while rest_yaw[i] - rest_yaw[i - 1] < -math.pi: rest_yaw[i] += 2 * math.pi
    mean_h = sum(p.dot(up) for p in P) / len(P)
    amp = math.radians(M.get('amp_deg', 50)); waves = M.get('waves', 1.4); N = int(M.get('frames', 24))

    def pose(yaws, roll, lift):
        """segment yaws -> armature-space bone matrices, the body centred on the origin"""
        pts = [Vector((0, 0, 0))]; rots = []
        for i in range(n):
            R = Matrix.Rotation(-(yaws[i] - rest_yaw[i]), 4, up)
            # the sense of a turn about "up" relative to yaw_of depends on the axes: check it and flip if needed
            if abs(math.remainder(yaw_of(R @ flat[i]) - yaws[i], 2 * math.pi)) > 1e-3: R = Matrix.Rotation(yaws[i] - rest_yaw[i], 4, up)
            d = R @ seg[i]
            if roll[i]: R = Matrix.Rotation(roll[i], 4, d.normalized()) @ R
            rots.append(R); pts.append(pts[-1] + d)
        mid = sum(pts, Vector((0, 0, 0))) / len(pts)
        shift = -(mid - up * mid.dot(up)) + up * (mean_h - up.dot(mid))
        out = {}
        for i, c in enumerate(chain):
            head = pts[i] + shift + up * lift[i]
            out[c] = Matrix.Translation(head) @ rots[i] @ B[c].matrix_local.to_3x3().to_4x4()
        return out

    walk = []; s_mid = []; acc = 0.0
    for l in L: s_mid.append((acc + l / 2) / total); acc += l
    for f in range(N + 1):
        t = f / N
        yaws = [amp * (0.35 + 0.65 * smooth(s / 0.35)) * math.sin(2 * math.pi * (waves * s - t)) for s in s_mid]
        walk.append(pose(yaws, [0.0] * n, [0.0] * n))
    walk = walk[:N] + [walk[0]]
    new_action('Walk', walk, arm, chain[0])
    ND = int(M.get('death_frames', 20)); curl = math.radians(M.get('death_curl_deg', 35)); dead = []
    roll_max = math.radians(M.get('death_roll_deg', 150))
    start = [amp * (0.35 + 0.65 * smooth(s / 0.35)) * math.sin(2 * math.pi * waves * s) for s in s_mid]
    for f in range(ND + 1):
        k = smooth(f / (ND * 0.85))
        yaws = [(1 - k) * a + k * curl * math.sin(2 * math.pi * 1.1 * s + 1.0) for a, s in zip(start, s_mid)]
        roll = [k * roll_max * max(0.0, 1.0 - s / 0.75) for s in s_mid]
        dead.append(pose(yaws, roll, [0.0] * n))
    new_action('Death', dead, arm, chain[0])
    px_per_m = report['px_per_m']; cycle = M.get('cycle_m', total / s_arm / waves)
    report['walk'] = {'action': 'Walk', 'frames': N, 'type': 'slither', 'waves': waves, 'length_m': round(total / s_arm, 3),
                      'stride_m': round(cycle, 3), 'stride_tiles': round(cycle * px_per_m / TILE_PX, 3)}
    report['death'] = {'action': 'Death', 'frames': ND}


def flap(arm, M, up, s_arm, report):
    B = arm.data.bones; root = M['root']; N = int(M.get('frames', 24))
    W = arm.matrix_world; fwd = (W.to_3x3().normalized().inverted() @ Vector(M.get('forward_world', [0, -1, 0]))).normalized()
    lat = fwd.cross(up).normalized()
    hover = M.get('hover_m', 0.3) * s_arm; bob = M.get('bob_m', 0.07) * s_arm
    amp = math.radians(M.get('amp_deg', 42)); base = math.radians(M.get('base_deg', 8)); fold = math.radians(M.get('elbow_deg', 25))
    lean = math.radians(M.get('lean_deg', 20)); trail = math.radians(M.get('trail_deg', 25))
    wings = []
    for side in M['wings']:                                          # [shoulder, elbow, wrist]
        sh, el, wr = side; d = B[wr].head_local - B[sh].head_local; d = (d - up * d.dot(up)).normalized()
        wings.append((sh, el, d.cross(up).normalized()))             # turning about this axis by + lifts the tip
    walk = []
    for f in range(N + 1):
        t = f / N; reset_pose(arm); ph = 2 * math.pi * t
        pb = arm.pose.bones[root]; br = B[root]
        pb.location = br.matrix_local.to_3x3().inverted() @ (up * (hover - bob * math.sin(ph)))   # up on the down-stroke
        set_rel_rot(arm, root, lat, -lean)
        for sh, el, ax in wings:
            set_rel_rot(arm, sh, ax, base + amp * math.sin(ph))
            set_rel_rot(arm, el, ax, fold * math.sin(ph - 1.1))
        for hip, knee in M.get('legs', []):
            set_rel_rot(arm, hip, lat, -trail + math.radians(5) * math.sin(ph - 0.8))
            set_rel_rot(arm, knee, lat, -trail * 0.6)
        if M.get('head'): set_rel_rot(arm, M['head'], lat, lean * 0.8)
        bpy.context.view_layer.update()
        walk.append({p.name: p.matrix.copy() for p in arm.pose.bones})
    walk = walk[:N] + [walk[0]]
    new_action('Walk', walk, arm, root)
    cycle = M.get('cycle_m', 1.4)
    report['walk'] = {'action': 'Walk', 'frames': N, 'type': 'flap', 'hover_m': M.get('hover_m', 0.3),
                      'stride_m': cycle, 'stride_tiles': round(cycle * report['px_per_m'] / TILE_PX, 3)}


def main():
    o = args(); cfg = json.load(open(o['config'])); M = cfg['motion']
    arm = bpy.data.objects[cfg.get('armature', 'Armature')]; sc = bpy.context.scene
    if arm.animation_data: arm.animation_data.action = None
    reset_pose(arm); bpy.context.view_layer.update()
    W = arm.matrix_world; up = (W.to_3x3().normalized().inverted() @ Vector((0, 0, 1))).normalized()
    s_arm = 1.0 / W.to_scale().x
    lo, hi = world_bbox(body_meshes(arm))
    report = {'height_m': round(hi.z - lo.z, 3), 'px_per_m': cfg['figure_px'] / cfg['figure_height_m']}
    {'slither': slither, 'flap': flap}[M['type']](arm, M, up, s_arm, report)
    arm.animation_data.action = bpy.data.actions.get('Walk')
    info = json.loads(sc.get('sf_master', '{}')); info.setdefault('actions', []); info['actions'] += ['Walk'] + (['Death'] if 'death' in report else [])
    info['motion_keys'] = report; sc['sf_master'] = json.dumps(info)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['report']: json.dump(report, open(o['report'], 'w'), indent=1)
    print('motion_keys: saved %s' % o['out']); print(json.dumps(report, indent=1))


if __name__ == '__main__':
    main()
