"""Bring one of our dressed hero models (a built *_outfit_*.blend) into the open scene, posed by one of its own actions."""
import bpy
from mathutils import Vector
def hero(path, action, hide=(), rng=None, scale=1.0):
    """rng: the part of the action that loops; scale: slower than 1 when larger"""
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects]; dst.actions = [a for a in src.actions if a == action]
    obs = [o for o in dst.objects if o and o.type in ('MESH', 'ARMATURE') and not any(h in o.name for h in hide)]
    for o in obs: bpy.context.scene.collection.objects.link(o)
    arm = next(o for o in obs if o.type == 'ARMATURE'); act = dst.actions[0]
    ad = arm.animation_data or arm.animation_data_create()
    for tr in list(ad.nla_tracks): ad.nla_tracks.remove(tr)
    ad.action = None
    st = ad.nla_tracks.new().strips.new('loop', -40, act)
    if act.slots and hasattr(st, 'action_slot'): st.action_slot = act.slots[0]
    a, b = rng or act.frame_range; st.action_frame_start, st.action_frame_end = a, b; st.scale = scale; st.repeat = 200 / ((b - a) * scale); st.extrapolation = 'HOLD'
    root = bpy.data.objects.new('root', None); bpy.context.scene.collection.objects.link(root)
    for o in obs:
        if o.parent is None: o.parent = root
    return root, arm, [o for o in obs if o.type == 'MESH']
