"""Pose the hero rig in a proper riding seat on the Ludo horse and write the pose as JSON (the "Ride" pose clip).

    blender -b work/horse_ride_masked.blend -P tools/art-pipeline/blender/mount_pose.py -- --hero work/hero3d/male_master.blend --out work/ride_pose_male.json [--preview work/ride_prev] [--frame Walk:0]

The hero (armature + body mesh) is appended into the horse scene. Joint targets are in metres, the horse faces -Y, the origin is the ground under the horse's
bbox centre. Legs and arms are solved with two-bone IK on the joint positions (the rig's bones do not point to their children), then each bone's
local quaternion is read back, so the JSON replays on the hero rig alone (tools/art-pipeline/blender/import_ludo_base.py, clip "pose:<json>")."""
import bpy, json, math, sys
from mathutils import Matrix, Quaternion, Vector

def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'hero': None, 'out': None, 'preview': None, 'frame': None, 'seat': None, 'save': None, 'act': None}
    for i in range(0, len(a) - 1, 2): o[a[i].lstrip('-')] = a[i + 1]
    return o

SEAT = dict(hip=(0.0, 0.10, 1.66), ankle_x=0.38, ankle=(0.0, 0.06, 0.98), hand=(0.11, -0.50, 1.92), toe_drop=0.12)

def append_hero(path):
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = ['Armature', 'geometry_0']
    objs = {}
    for o in dst.objects:
        bpy.context.scene.collection.objects.link(o); objs[o.type] = o
    return objs

def hw(arm, name): return arm.matrix_world @ arm.pose.bones[name].head
def upd(): bpy.context.view_layer.update()

def swing(arm, bone, child, target):
    """Rotate pose bone `bone` about its head so the head of `child` lands on the line towards `target`."""
    pb = arm.pose.bones[bone]; M = arm.matrix_world @ pb.matrix; h = M.translation.copy()
    cur = (hw(arm, child) - h).normalized(); want = (target - h).normalized(); q = cur.rotation_difference(want)
    new = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ M.to_3x3().to_4x4()
    pb.matrix = arm.matrix_world.inverted() @ new; upd()

def two_bone(arm, root, mid, end, target, pole):
    """Analytic two-bone IK on joint positions: puts the end joint at `target` (clamped to reach) with the mid joint bent towards `pole` (a direction)."""
    r = hw(arm, root); m = hw(arm, mid); e = hw(arm, end); l1 = (m - r).length; l2 = (e - m).length
    d = target - r; dist = min(d.length, (l1 + l2) * 0.999); dn = d.normalized(); end_t = r + dn * dist
    a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist); h = math.sqrt(max(l1 * l1 - a * a, 0))
    pv = (pole - pole.dot(dn) * dn).normalized(); mid_t = r + dn * a + pv * h
    swing(arm, root, mid, mid_t); swing(arm, mid, end, end_t)

GAITS = {   # per horse gait: how far the rider leans forward, how much the hips leave the saddle, where the hands go (all on top of SEAT)
    'Walk': dict(lean=3.0, lift=0.0, hand=(0.0, 0.0, 0.0), follow=1.0),
    'Idle': dict(lean=3.0, lift=0.0, hand=(0.0, 0.0, 0.0), follow=1.0),   # standing: only to build the horse_over layers for the idle (--act Idle --save)
    'Run': dict(lean=24.0, lift=0.09, hand=(0.0, -0.14, 0.02), follow=1.0)}
N = 8   # rider frames per gait cycle (the horse's keyed cycles are 24 frames: every third one)

def horse_frame(horse_arm, act, f):
    ad = horse_arm.animation_data; a = bpy.data.actions[act]; ad.action = a
    if getattr(a, 'slots', None): ad.action_slot = a.slots[0]
    bpy.context.scene.frame_set(f); upd()

def back_track(horse_arm, act, at):
    """how the horse's back under the saddle moves over one cycle: the offset of the body vertex nearest the seat, about its mean"""
    hm = [x for x in bpy.data.objects if x.type == 'MESH' and x.parent == horse_arm or x.type == 'MESH' and any(m.type == 'ARMATURE' and m.object == horse_arm for m in x.modifiers)][0]
    pos = []; idx = None
    for i in range(N):
        horse_frame(horse_arm, act, i * 3); e = hm.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh()
        if idx is None: idx = min(range(len(me.vertices)), key=lambda k: (e.matrix_world @ me.vertices[k].co - at).length)
        pos.append((e.matrix_world @ me.vertices[idx].co).copy()); e.to_mesh_clear()
    mean = sum(pos, Vector()) / N
    return [Vector((0, p.y - mean.y, p.z - mean.z)) for p in pos]

def solve(arm, S, G, d):
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    upd()
    hl, hr = hw(arm, 'L_Hip'), hw(arm, 'R_Hip'); mid = (hl + hr) / 2; want = Vector(S['hip']) + d + Vector((0, 0, G['lift'])); delta = want - mid
    pel = arm.pose.bones['Pelvis']; pel.location = pel.bone.matrix_local.to_3x3().inverted() @ (arm.matrix_world.to_3x3().inverted() @ delta); upd()
    sp = arm.pose.bones['Spine1']; M = arm.matrix_world @ sp.matrix; h = M.translation.copy()
    sp.matrix = arm.matrix_world.inverted() @ (Matrix.Translation(h) @ Matrix.Rotation(math.radians(G['lean']), 4, 'X') @ M.to_3x3().to_4x4()); upd()
    ax, ay, az = S['ankle']; side = {'L': 1, 'R': -1}
    for sd, sg in side.items():
        tgt = Vector((sg * S['ankle_x'], ay, az)) + d * 0.5; pole = Vector((sg * 0.35, -1.0, 0.0))
        two_bone(arm, sd + '_Hip', sd + '_Knee', sd + '_Ankle', tgt, pole)
        ank = hw(arm, sd + '_Ankle'); toe = ank + Vector((sg * 0.02, -0.16, -S['toe_drop'])); swing(arm, sd + '_Ankle', sd + '_Foot', toe)
    hx, hy, hz = S['hand']
    for sd, sg in side.items():
        tgt = Vector((sg * hx, hy, hz)) + d + Vector(G['hand']); pole = Vector((sg * 0.6, 0.5, -0.6))
        two_bone(arm, sd + '_Shoulder', sd + '_Elbow', sd + '_Wrist', tgt, pole)
    return {'pelvis_loc': list(arm.pose.bones['Pelvis'].location), 'bones': {pb.name: list(pb.rotation_quaternion) for pb in arm.pose.bones}}

def main():
    o = args(); S = dict(SEAT); act = o['act'] or 'Walk'; G = GAITS[act]
    if o['seat']: S.update(json.loads(o['seat']))
    H = append_hero(o['hero']); arm = H['ARMATURE']; hero = H['MESH']
    horse_arm = [x for x in bpy.data.objects if x.type == 'ARMATURE' and x is not arm][0]
    arm.animation_data_clear()
    track = back_track(horse_arm, act, Vector((0.0, S['hip'][1] + 0.05, S['hip'][2] - 0.1)))
    frames = [solve(arm, S, G, track[i]) for i in range(N)]
    if o['out']: json.dump({'frames': frames}, open(o['out'], 'w'))
    a = bpy.data.actions.new('rider_' + act); a.use_fake_user = True; arm.animation_data_create(); arm.animation_data.action = a
    for i in range(N + 1):   # keyed on the horse's own frame numbers, so the holdout rider moves with the horse in sf_render
        P = frames[i % N]
        for pb in arm.pose.bones:
            pb.rotation_quaternion = P['bones'][pb.name]; pb.keyframe_insert('rotation_quaternion', frame=i * 3)
            if pb.name == 'Pelvis': pb.location = P['pelvis_loc']; pb.keyframe_insert('location', frame=i * 3)
    horse_frame(horse_arm, act, 0)
    if o['save']: setup_layers(o['save'], arm, hero, horse_arm)
    if o['preview']:
        horse_frame(horse_arm, act, int((o['frame'] or '0')) * 3); preview(o['preview'], arm, horse_arm)

def setup_layers(path, arm, hero, horse_arm):
    """Collections for sf_render: horse (the horse alone), rider (the posed hero, only ever a holdout) and horse_over (a second copy of the horse
    that renders with the rider as holdout: the parts of the horse that are in front of the rider, drawn over him in the game).
    The hero rig is parented to the horse rig, so sf_render's turn about Z for each direction carries both."""
    sc = bpy.context.scene; hm = [x for x in bpy.data.objects if x.type == 'MESH' and x is not hero][0]
    hc = bpy.data.collections.get('body'); hc.name = 'horse'
    rc = bpy.data.collections.new('rider'); sc.collection.children.link(rc)
    for ob in (arm, hero):
        for c in list(ob.users_collection): c.objects.unlink(ob)
        rc.objects.link(ob)
    arm.parent = horse_arm; arm.matrix_parent_inverse = horse_arm.matrix_world.inverted()
    oc = bpy.data.collections.new('horse_over'); sc.collection.children.link(oc)
    cp = hm.copy(); cp.name = 'horse_over_mesh'; oc.objects.link(cp)
    bpy.ops.wm.save_as_mainfile(filepath=path)

def preview(prefix, arm, horse_arm):
    sc = bpy.context.scene; r = sc.render
    r.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in r.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    r.resolution_x, r.resolution_y = 640, 640; r.film_transparent = False
    sc.world = bpy.data.worlds.new('w') if not sc.world else sc.world; sc.world.use_nodes = False; sc.world.color = (.55, .6, .65)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 3.6; sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sun.data.energy = 3
    for i, name in enumerate(('S', 'E', 'N', 'SW')):
        az = {'S': 0, 'E': 90, 'N': 180, 'SW': -45}[name]; el = math.radians(30); a = math.radians(az); d = 12
        cam.location = (d * math.sin(a) * 0 + -d * math.cos(el) * math.sin(-a) * 0, 0, 0)
        # camera sits in front (-Y) of a model facing -Y for S; E: the model faces +X on screen right -> camera on -X side
        cx = d * math.cos(el) * math.sin(math.radians({'S': 0, 'E': -90, 'N': 180, 'SW': -45}[name])); cy = -d * math.cos(el) * math.cos(math.radians({'S': 0, 'E': -90, 'N': 180, 'SW': -45}[name]))
        cam.location = (cx, cy, d * math.sin(el) + 1.0)
        tgt = Vector((0, 0, 1.0)); dirv = tgt - cam.location; cam.rotation_euler = dirv.to_track_quat('-Z', 'Y').to_euler()
        r.filepath = '%s_%s.png' % (prefix, name); bpy.ops.render.render(write_still=True)

main()
