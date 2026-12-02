"""Key the movements of a two-legged, thick-bodied construct (the Bellkeeper) by hand, inside the creature's master .blend.

    blender -b work/bellkeeper.blend -P tools/art-pipeline/blender/biped_keys.py -- \
        --config tools/art-pipeline/configs/bellkeeper.json --out work/bellkeeper_keyed.blend [--report work/bellkeeper_keys.json]

Same call as quadruped_keys.py / motion_keys.py (make_creature.py picks it with pipeline "keys_script"). It exists because
Ludo's prompt clips (16 frames, mirrored back) are too small, or tear the skin, on a body whose arms and skirt are skinned into
one shell: every move here is FK rotation of whole limbs plus a root move, which keeps that shell intact.

The config's "biped" block names the bones (the General rig has anonymous names) and the moves to key:

  "biped": { "root": "bone_0", "crown": "bone_1", "forward_world": [0, -1, 0],
             "arms": [[collar, shoulder, elbow], ...]  (right first), "legs": [[rim, hip, knee, foot], ...]  (right first),
             "make": ["Walk", "Death", "Idle", "Attack", "Hit"],
             "walk": {...}, "death": {...}, "idle": {...}, "attack": {...}, "hit": {...} }

Walk: a waddle. Legs swing like pendulums (knee folds while the leg is forward and lifting, the foot is kept level), the body
rocks onto the stance leg, bobs, and the arms swing against the legs. The stride is fixed by the leg length and swing angle
(stride = 2 * 2 * L * sin(swing)), reported as stride_tiles for the pack. Attack: both fists rise overhead and slam down.
Hit: the body is knocked back and rings (a decaying rock). Death: the legs fold and the whole body topples onto its side, the
lowest point goes to the ground and the body is centred on the pivot. Idle: slow breathing and rocking.
Facing: "forward_world" (the way the model faces in the master, S = -Y). The master .blend is not changed: the result is saved to --out."""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quadruped_keys import args, body_meshes, key_from_matrices, lie_on_ground, reset_pose, rot_about, set_rel_rot, smooth, world_bbox, TILE_PX  # noqa: E402


def new_action(name, mats, arm, root):
    old = bpy.data.actions.get(name)
    if old: bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name); act.use_fake_user = True
    key_from_matrices(arm, act, mats, root); act.use_frame_range = True; act.frame_start = 0; act.frame_end = len(mats) - 1
    return act


def main():
    o = args(); cfg = json.load(open(o['config'])); Bc = cfg['biped']
    arm = bpy.data.objects[cfg.get('armature', 'Armature')]; sc = bpy.context.scene
    if arm.animation_data: arm.animation_data.action = None
    reset_pose(arm); bpy.context.view_layer.update()
    W = arm.matrix_world; W3i = W.to_3x3().normalized().inverted(); Wi = W.inverted(); B = arm.data.bones
    up = (W3i @ Vector((0, 0, 1))).normalized()
    fw = Bc.get('forward_world', [0, -1, 0]); fwd = (W3i @ Vector((fw[0], fw[1], 0))).normalized(); lat = fwd.cross(up).normalized()
    s_arm = 1.0 / W.to_scale().x
    meshes = body_meshes(arm); lo, hi = world_bbox(meshes)
    root = Bc['root']; crown = Bc.get('crown'); arms = Bc['arms']; legs = Bc['legs']
    report = {'height_m': round(hi.z - lo.z, 3), 'px_per_m': cfg['figure_px'] / cfg['figure_height_m']}

    def head_w(n): return arm.pose.bones[n].head      # armature space, posed

    def sign_of(bone, probe):
        """+1 when turning `bone` about +lat moves `probe` forward"""
        reset_pose(arm); p0 = Vector(head_w(probe)); set_rel_rot(arm, bone, lat, math.radians(15)); bpy.context.view_layer.update()
        d = Vector(head_w(probe)) - p0; reset_pose(arm); bpy.context.view_layer.update(); return 1.0 if d.dot(fwd) > 0 else -1.0
    # arm: shoulder turns the elbow joint; leg: hip turns the foot. S > 0 means "swing forward"
    s_arm_sw = [sign_of(a[1], a[2]) for a in arms]; s_leg_sw = [sign_of(l[1], l[3]) for l in legs]
    leg_len = (Vector(head_w(legs[0][1])) - Vector(head_w(legs[0][3]))).length / s_arm * 1.0   # metres (armature units -> world)
    report['leg_len_m'] = round(leg_len, 3)

    def turn(bone, deg, sign=1.0, axis=None): set_rel_rot(arm, bone, axis if axis is not None else lat, math.radians(deg) * sign)
    def shift(vec_arm):                                   # move the root (whole body) by an armature-space vector
        pb = arm.pose.bones[root]; pb.location = B[root].matrix_local.to_3x3().inverted() @ vec_arm

    def collect(): bpy.context.view_layer.update(); return {p.name: p.matrix.copy() for p in arm.pose.bones}
    make = Bc.get('make', ['Walk', 'Death'])
    px_per_m = report['px_per_m']

    # ---------------- walk ----------------
    if 'Walk' in make:
        K = Bc.get('walk', {}); N = int(K.get('frames', 24)); swing = K.get('swing_deg', 17); knee = K.get('knee_deg', 22); rock = K.get('rock_deg', 4)
        bob = K.get('bob_m', 0.05) * s_arm; armsw = K.get('arm_deg', 12); rim = K.get('rim', 0.3); yaw = K.get('yaw_deg', 3)
        mats = []
        for f in range(N + 1):
            ph = 2 * math.pi * f / N; reset_pose(arm)
            shift(up * (-bob * (0.5 - 0.5 * math.cos(2 * ph))))                         # lowest at mid-stance of each leg
            turn(root, rock * math.sin(ph), 1.0, fwd)                                  # rock onto the stance leg
            turn(root, yaw * math.sin(ph), 1.0, up)
            if crown: turn(crown, -0.6 * rock * math.sin(ph), 1.0, fwd)
            for i, (rm, hip, kn, ft) in enumerate(legs):
                p = ph + (math.pi if i else 0.0); sg = s_leg_sw[i]; hs = swing * math.sin(p)
                turn(rm, rim * hs, sg); turn(hip, (1 - rim) * hs, sg)
                lift = max(0.0, math.cos(p))                                           # forward-moving half: the knee folds
                turn(kn, -knee * lift ** 1.5, sg)
                turn(ft, -(hs * 0.9) + knee * lift ** 1.5 * 0.6, sg)                   # keep the foot roughly level
            for i, (co, sh, el) in enumerate(arms):
                p = ph + (0.0 if i else math.pi); turn(sh, armsw * math.sin(p), s_arm_sw[i]); turn(el, 0.5 * armsw * max(0.0, math.sin(p)), s_arm_sw[i])
            mats.append(collect())
        mats = mats[:N] + [mats[0]]
        new_action('Walk', mats, arm, root)
        stride = 4 * leg_len * math.sin(math.radians(swing)) * K.get('stride_k', 1.0)
        report['walk'] = {'action': 'Walk', 'frames': N, 'stride_m': round(stride, 3), 'stride_tiles': round(stride * px_per_m / TILE_PX, 3)}

    # ---------------- idle ----------------
    if 'Idle' in make:
        K = Bc.get('idle', {}); N = int(K.get('frames', 24)); mats = []
        for f in range(N + 1):
            ph = 2 * math.pi * f / N; reset_pose(arm)
            shift(up * (K.get('breath_m', 0.025) * s_arm * math.sin(ph)))
            turn(root, K.get('rock_deg', 2.0) * math.sin(ph), 1.0, fwd)
            if crown: turn(crown, K.get('crown_deg', 1.5) * math.sin(ph - 0.7), 1.0, fwd)
            for i, (co, sh, el) in enumerate(arms):
                turn(sh, K.get('arm_deg', 3.0) * math.sin(ph - 0.5 + (0.6 if i else 0.0)), s_arm_sw[i]); turn(sh, K.get('arm_out_deg', 2.0) * math.sin(ph), 1.0, fwd)
            mats.append(collect())
        mats = mats[:N] + [mats[0]]; new_action('Idle', mats, arm, root); report['idle'] = {'action': 'Idle', 'frames': N}

    # ---------------- attack: fists overhead, then slam ----------------
    if 'Attack' in make:
        K = Bc.get('attack', {}); N = int(K.get('frames', 18)); up_deg = K.get('raise_deg', 150); down_deg = K.get('slam_deg', -25); w = K.get('windup', 0.5); hitp = K.get('impact', 0.62)
        lean_back = K.get('lean_back_deg', 9); lean_fwd = K.get('lean_fwd_deg', 13); step = K.get('lunge_m', 0.3) * s_arm
        rise = K.get('rise_m', 0.12); dip = K.get('dip_m', 0.14); legk = K.get('leg_deg', 8)
        mats = []
        for f in range(N + 1):
            t = f / N; reset_pose(arm)
            if t < w: a = smooth(t / w); arm_d = up_deg * a; lean = -lean_back * a; z = rise * a; fz = 0.0
            elif t < hitp: u = (t - w) / (hitp - w); a = u * u * (3 - 2 * u); arm_d = up_deg + (down_deg - up_deg) * a; lean = -lean_back + (lean_fwd + lean_back) * a; z = rise - (rise + dip) * a; fz = a
            else: u = smooth((t - hitp) / (1 - hitp)); arm_d = down_deg * (1 - u); lean = lean_fwd * (1 - u); z = -dip * (1 - u); fz = 1 - u
            shift(up * (z * s_arm) + fwd * (step * fz))
            turn(root, lean, 1.0, lat)
            if crown: turn(crown, lean * 0.6, 1.0, lat)
            for i, (co, sh, el) in enumerate(arms):
                turn(sh, arm_d, s_arm_sw[i]); turn(sh, (K.get('abduct_deg', 10) if i == 0 else -K.get('abduct_deg', 10)) * (arm_d / up_deg if arm_d > 0 else 0), 1.0, fwd)
                turn(el, K.get('elbow_k', 0.25) * arm_d, s_arm_sw[i])
            for i, (rm, hip, kn, ft) in enumerate(legs): turn(hip, legk * fz, s_leg_sw[i]); turn(kn, -legk * fz, s_leg_sw[i]); turn(ft, -0.5 * legk * fz, s_leg_sw[i])
            mats.append(collect())
        new_action('Attack', mats, arm, root); report['attack'] = {'action': 'Attack', 'frames': N, 'impact_frame': round(hitp * N)}

    # ---------------- hit: knocked back, rings ----------------
    if 'Hit' in make:
        K = Bc.get('hit', {}); N = int(K.get('frames', 10)); back = K.get('back_m', 0.22) * s_arm; lean = K.get('lean_deg', 11); ring = K.get('ring_deg', 4); mats = []
        for f in range(N + 1):
            t = f / N; reset_pose(arm); k = math.sin(math.pi * min(1.0, t / 0.55) * 0.5) if t < 0.55 else (1 - smooth((t - 0.55) / 0.45))
            shift(-fwd * (back * k)); turn(root, -lean * k, 1.0, lat); turn(root, ring * math.sin(t * 2 * math.pi * 2.5) * (1 - t), 1.0, fwd)
            if crown: turn(crown, -lean * 0.5 * k, 1.0, lat)
            for i, (co, sh, el) in enumerate(arms):
                turn(sh, -14 * k, s_arm_sw[i]); turn(sh, (14 if i == 0 else -14) * k, 1.0, fwd)
            mats.append(collect())
        new_action('Hit', mats, arm, root); report['hit'] = {'action': 'Hit', 'frames': N}

    # ---------------- death: legs fold, the body topples onto its side ----------------
    if 'Death' in make:
        K = Bc.get('death', {}); N = int(K.get('frames', 20)); side = 1 if K.get('side', 'right') == 'right' else -1; roll = math.radians(K.get('roll_deg', 86))
        fold = K.get('fold_deg', 28); sprawl = K.get('sprawl_deg', 25); rad = K.get('pivot_m', 0.95) * s_arm
        rh_w = W @ B[root].head_local; pivot = Wi @ Vector((rh_w.x, rh_w.y, lo.z)) + lat * (side * rad)
        mats = []
        for f in range(N + 1):
            u = f / N; k = smooth(u / 0.72) if u < 0.72 else 1.0 + 0.05 * math.sin(math.pi * (u - 0.72) / 0.28) * (1 - (u - 0.72) / 0.28)
            kk = min(1.0, k); reset_pose(arm)
            for i, (rm, hip, kn, ft) in enumerate(legs): turn(hip, fold * kk, s_leg_sw[i]); turn(kn, -fold * 0.8 * kk, s_leg_sw[i]); turn(rm, fold * 0.3 * kk, s_leg_sw[i])
            for i, (co, sh, el) in enumerate(arms): turn(sh, sprawl * kk, s_arm_sw[i]); turn(sh, (20 if i == 0 else -20) * kk, 1.0, fwd)
            if crown: turn(crown, 12 * kk, 1.0, lat)
            M = collect(); R = rot_about(fwd * side, roll * k, pivot); mats.append({n: R @ m for n, m in M.items()})
        act = new_action('Death', mats, arm, root)
        if K.get('ground', True): lie_on_ground(arm, act, meshes, root, lo.z)
        report['death'] = {'action': 'Death', 'frames': N, 'roll_deg': math.degrees(roll), 'side': 'right' if side > 0 else 'left'}

    arm.animation_data.action = bpy.data.actions.get('Walk') or bpy.data.actions.get(make[0])
    info = json.loads(sc.get('sf_master', '{}')); info.setdefault('actions', []); info['actions'] += [m for m in make if m not in info['actions']]
    info['biped_keys'] = report; sc['sf_master'] = json.dumps(info)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True)
    if o['report']: json.dump(report, open(o['report'], 'w'), indent=1)
    print('biped_keys: saved %s' % o['out']); print(json.dumps(report, indent=1))


if __name__ == '__main__':
    main()
