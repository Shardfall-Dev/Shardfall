"""Measure a walk (or run) clip inside Blender before it is rendered: root motion, foot contact, stride, loop seam.

    blender -b work/orc.blend -P tools/art-pipeline/blender/walk_check.py -- --action Walk [--samples 96] [--report work/orc_walk.json]

Reads the armature's foot bones (L_Foot / R_Foot, else L_Ankle / R_Ankle) and pelvis in world space at --samples evenly
spaced times over the action's frame range, with the character facing S (-Y) as sf_render.py renders it:
  root      the pelvis' horizontal travel over the cycle. In-place clips travel ~0; a clip with root motion must be made
            in place (the game moves the creature itself), or the sprite runs away from its shadow.
  contact   a foot is planted while it is within 2 cm of its lowest height. While planted it should slide backwards at a
            steady speed (that speed is the ground speed the clip implies) and not sideways or up.
  stride    ground speed x cycle time = metres covered per full cycle (two steps). The game's world unit is one tile,
            about 0.98 m at the sprites' scale (46.2 px per metre; a tile step is 32 px across and 16 px down), so
            stride_tiles is what the game uses to advance the walk with the distance actually moved: no foot sliding at
            any speed.
  seam      how far every bone is between the last sample and the first (a looping clip should come back to its start).
Prints a summary, writes --report JSON. Changes nothing in the .blend (it is not saved)."""
import bpy, json, math, sys
from mathutils import Vector

TILE_M = 0.98


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'action': 'Walk', 'samples': 96, 'report': None, 'armature': None}
    for i in range(0, len(a) - 1, 2):
        k = a[i].lstrip('-'); o[k] = int(a[i + 1]) if k == 'samples' else a[i + 1]
    return o


def main():
    o = args(); sc = bpy.context.scene
    arm = bpy.data.objects[o['armature']] if o['armature'] else next(x for x in bpy.data.objects if x.type == 'ARMATURE')
    act = bpy.data.actions.get(o['action'])
    if not act: raise SystemExit('walk_check: no action "%s" (have: %s)' % (o['action'], ', '.join(a.name for a in bpy.data.actions)))
    if not arm.animation_data: arm.animation_data_create()
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots: arm.animation_data.action_slot = act.slots[0]
    pb = arm.pose.bones
    feet = [n for n in ('L_Foot', 'R_Foot') if n in pb] or [n for n in ('L_Ankle', 'R_Ankle') if n in pb]
    pel = 'Pelvis' if 'Pelvis' in pb else arm.data.bones[0].name
    s, e = act.frame_range; n = o['samples']; fps = sc.render.fps / sc.render.fps_base
    times = [s + (e - s) * i / n for i in range(n + 1)]
    W = arm.matrix_world; track = {b: [] for b in feet + [pel]}; allb = []
    for t in times:
        sc.frame_set(int(math.floor(t)), subframe=t - math.floor(t))
        for b in track: track[b].append(W @ pb[b].head)
        allb.append([W @ p.head for p in pb])
    cyc_s = (e - s) / fps
    rep = {'action': act.name, 'frame_range': [s, e], 'fps': fps, 'cycle_s': round(cyc_s, 4), 'feet_bones': feet, 'pelvis': pel}
    P = track[pel]; rep['root_travel_m'] = [round(P[-1].x - P[0].x, 4), round(P[-1].y - P[0].y, 4)]
    rep['root_range_m'] = [round(max(p.x for p in P) - min(p.x for p in P), 4), round(max(p.y for p in P) - min(p.y for p in P), 4), round(max(p.z for p in P) - min(p.z for p in P), 4)]
    dt = cyc_s / n; speeds = []; feet_rep = {}
    for b in feet:
        T = track[b]; zmin = min(p.z for p in T); planted = [p.z - zmin < 0.02 for p in T]
        vy = [(T[i + 1].y - T[i].y) / dt for i in range(n) if planted[i] and planted[i + 1]]
        vx = [(T[i + 1].x - T[i].x) / dt for i in range(n) if planted[i] and planted[i + 1]]
        vz = [abs(T[i + 1].z - T[i].z) / dt for i in range(n) if planted[i] and planted[i + 1]]
        feet_rep[b] = {'lowest_z_m': round(zmin, 4), 'planted_pct': round(100 * sum(planted) / len(planted), 1),
                       'planted_speed_y_m_s': round(sum(vy) / len(vy), 3) if vy else None,
                       'planted_speed_y_spread': round(max(vy) - min(vy), 3) if vy else None,
                       'planted_side_slip_m_s': round(max(map(abs, vx)), 3) if vx else None,
                       'planted_vertical_m_s': round(max(vz), 3) if vz else None}
        if vy: speeds.append(abs(sum(vy) / len(vy)))
    rep['feet'] = feet_rep
    gs = sum(speeds) / len(speeds) if speeds else 0.0
    travel = math.hypot(*rep['root_travel_m'])
    ground = travel / cyc_s if travel > 0.05 else gs          # root motion: the body itself travels; in place: the planted foot slides
    rep['ground_speed_m_s'] = round(ground, 3); rep['root_motion'] = travel > 0.05
    rep['stride_m'] = round(ground * cyc_s, 3); rep['stride_tiles'] = round(ground * cyc_s / TILE_M, 3)
    seam = max((allb[-1][i] - allb[0][i]).length for i in range(len(pb)))
    rep['seam_max_bone_m'] = round(seam, 4)
    rep['verdict'] = []
    if rep['root_motion']: rep['verdict'].append('ROOT MOTION: the clip travels %.2f m per cycle; make it in place' % travel)
    if seam > 0.03: rep['verdict'].append('SEAM: the last pose is %.1f cm from the first (hitch at the loop point)' % (seam * 100))
    for b, f in feet_rep.items():
        if f['planted_side_slip_m_s'] and f['planted_side_slip_m_s'] > 0.25 * max(ground, 0.1): rep['verdict'].append('%s slides sideways while planted' % b)
        if f['planted_speed_y_spread'] and f['planted_speed_y_spread'] > 0.5 * max(ground, 0.1): rep['verdict'].append('%s planted speed is uneven' % b)
    if not rep['verdict']: rep['verdict'] = ['ok']
    print('walk_check: %s' % json.dumps(rep, indent=1))
    if o['report']: json.dump(rep, open(o['report'], 'w'), indent=1)


if __name__ == '__main__':
    main()
