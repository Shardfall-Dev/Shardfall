"""Adds the work moves (mining, chopping, fishing) to the hero armature of the open .blend as actions named like the game clips,
from the baked bone rotations in assets/art/motion/work-moves/<body>.json; then sf_render.py renders them like any other clip.

    MOVES=assets/art/motion/work-moves/male.json [ROD=1] blender -b <layer>.blend -P work_actions.py -P sf_render.py -- ...

ROD=1 replaces the layer's weapon mesh with a fishing rod in the same grip (the game has no rod item model). The blend is not saved."""
import bpy, json, os
from mathutils import Matrix, Vector


def arm_object():
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def apply(moves):
    arm = arm_object()
    for name, bones in moves.items():
        if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
        act = bpy.data.actions.new(name); act.use_fake_user = True
        if not arm.animation_data: arm.animation_data_create()
        arm.animation_data.action = act
        for bn, d in bones.items():
            pb = arm.pose.bones[bn]; pb.rotation_mode = 'QUATERNION'
            for f, q in enumerate(d['q']):
                pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f, group=bn)
                if 'p' in d: pb.location = d['p'][f]; pb.keyframe_insert('location', frame=f, group=bn)
        act.use_frame_range = True; act.frame_start = 0; act.frame_end = len(bones['Pelvis']['q']) - 1
        for pb in arm.pose.bones: pb.matrix_basis.identity()
        arm.animation_data.action = None


def make_rod():
    """a tapered rod with a cork grip and a reel, along the grip of the weapon it replaces, rigid on the right hand"""
    arm = arm_object(); col = bpy.data.collections['weapon']; old = [o for o in col.all_objects if o.type == 'MESH']
    wrist = arm.matrix_world @ arm.data.bones['R_Wrist'].head_local
    far = max((o.matrix_world @ v.co for o in old for v in o.data.vertices), key=lambda p: (p - wrist).length)
    d = (far - wrist).normalized(); side = d.orthogonal().normalized()
    for o in list(col.all_objects): bpy.data.objects.remove(o)

    def mat(name, color, metal=0.0):
        m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes['Principled BSDF']
        n.inputs['Base Color'].default_value = color + (1,); n.inputs['Metallic'].default_value = metal; n.inputs['Roughness'].default_value = .7
        return m

    def part(a, b, r1, r2, m):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=r1, radius2=r2, depth=(b - a).length, location=(a + b) / 2)
        o = bpy.context.object; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); bpy.context.view_layer.update()
        o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); o.data.materials.append(m); o['sf_bone'] = 'R_Wrist'
        for c in list(o.users_collection): c.objects.unlink(o)
        col.objects.link(o)

    wood, cork, iron = mat('rod', (.26, .13, .045)), mat('cork', (.45, .27, .13)), mat('reel', (.12, .12, .13), .8)
    part(wrist - d * .16, wrist + d * .12, .036, .034, cork)
    part(wrist + d * .12, wrist + d * .84, .024, .012, wood)
    part(wrist + d * .15 + side * .02, wrist + d * .15 + side * .09, .05, .05, iron)


moves = json.load(open(os.environ['MOVES']))
if os.environ.get('CALM'):   # the cape hangs from the collar bones: the takes' shrug its top up over the head, so they stand as in Idle
    arm = arm_object(); arm.animation_data.action = bpy.data.actions['Idle']; bpy.context.scene.frame_set(0); bpy.context.view_layer.update()
    idle = {bn: list(arm.pose.bones[bn].matrix_basis.to_quaternion()) for bn in ('L_Collar', 'R_Collar')}
    print('calm', idle, flush=True)
    for bones in moves.values():
        for bn, q in idle.items(): bones[bn]['q'] = [q] * len(bones[bn]['q'])
apply(moves)
if os.environ.get('ROD'): make_rod()
