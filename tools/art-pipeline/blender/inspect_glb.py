"""Inspect a rigged GLB inside Blender and write a JSON report (geometry, materials/textures, skeleton, weights, animations).

    blender -b --factory-startup -P tools/art-pipeline/blender/inspect_glb.py -- \
        --glb assets/art/ludo/hero-male/v1.0.0/model/hero_male_rigged.glb --out work/hero_male.blender_inspect.json

Read-only: the GLB is imported into an empty scene and nothing is saved back. Bounds are measured on the *evaluated*
(deformed) mesh in world space, because Object.bound_box of a skinned mesh can be stale in background mode.
Exit code 0 always; problems are listed under "warnings"."""
import bpy, json, math, os, sys
from mathutils import Vector


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'out': None}
    for i in range(0, len(a), 2):
        o[a[i].lstrip('-').replace('-', '_')] = a[i + 1]
    if not o['glb'] or not o['out']: raise SystemExit('inspect_glb: --glb and --out are required')
    return o


def eval_bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get(); lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        oe = o.evaluated_get(dg); me = oe.to_mesh()
        for v in me.vertices:
            p = oe.matrix_world @ v.co
            lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        oe.to_mesh_clear()
    return lo, hi


def r(v, n=4): return [round(x, n) for x in v]


def main():
    o = args(); bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(o['glb']))
    bpy.context.view_layer.update()
    shapes = {pb.custom_shape for a in bpy.data.objects if a.type == 'ARMATURE' for pb in a.pose.bones if pb.custom_shape}
    rep_shapes = sorted(s.name for s in shapes)
    rep = {'bone_display_shapes_ignored': rep_shapes, 'glb': o['glb'], 'blender': bpy.app.version_string, 'objects': [], 'warnings': []}
    for ob in bpy.data.objects:
        rep['objects'].append({'name': ob.name, 'type': ob.type, 'parent': ob.parent.name if ob.parent else None,
                               'parent_type': ob.parent_type, 'location': r(ob.location), 'rotation_euler_deg': r([math.degrees(x) for x in ob.rotation_euler], 2),
                               'scale': r(ob.scale), 'modifiers': [(m.type, getattr(m, 'object', None) and m.object.name) for m in ob.modifiers]})
    meshes = [x for x in bpy.data.objects if x.type == 'MESH' and x not in shapes]; arms = [x for x in bpy.data.objects if x.type == 'ARMATURE']
    # geometry
    geo = []
    for m in meshes:
        me = m.data; me.calc_loop_triangles()
        geo.append({'object': m.name, 'vertices': len(me.vertices), 'faces': len(me.polygons), 'triangles': len(me.loop_triangles),
                    'uv_layers': [u.name for u in me.uv_layers], 'color_attributes': [c.name for c in me.color_attributes],
                    'materials': [mt.name if mt else None for mt in me.materials], 'shape_keys': [k.name for k in me.shape_keys.key_blocks] if me.shape_keys else []})
    rep['geometry'] = geo
    lo, hi = eval_bounds(meshes)
    rep['bounds_rest_frame'] = {'min': r(lo), 'max': r(hi), 'size': r(hi - lo), 'note': 'world space, evaluated mesh, scene frame %d' % bpy.context.scene.frame_current}
    # materials and textures
    mats = []
    for mt in bpy.data.materials:
        if not mt.node_tree: continue
        links = {}
        for l in mt.node_tree.links:
            if l.from_node.type == 'TEX_IMAGE' or l.to_node.type == 'BSDF_PRINCIPLED':
                links.setdefault(l.to_node.name, []).append('%s.%s -> %s' % (l.from_node.name, l.from_socket.name, l.to_socket.name))
        bsdf = next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        mats.append({'name': mt.name, 'blend_method': getattr(mt, 'surface_render_method', None),
                     'images': [n.image.name for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image],
                     'principled_links': links.get(bsdf.name, []) if bsdf else [],
                     'metallic_default': round(bsdf.inputs['Metallic'].default_value, 3) if bsdf else None})
    rep['materials'] = mats
    rep['images'] = [{'name': im.name, 'size': list(im.size), 'packed': bool(im.packed_file), 'colorspace': im.colorspace_settings.name,
                      'channels': im.channels, 'alpha_mode': im.alpha_mode} for im in bpy.data.images]
    # skeleton
    sk = []
    if len(arms) != 1: rep['warnings'].append('expected 1 armature, found %d' % len(arms))
    for a in arms:
        bones = []
        for b in a.data.bones:
            bones.append({'name': b.name, 'parent': b.parent.name if b.parent else None, 'head': r(a.matrix_world @ b.head_local, 4),
                          'tail': r(a.matrix_world @ b.tail_local, 4), 'length': round(b.length * a.matrix_world.to_scale()[0], 4), 'deform': b.use_deform})
        sk.append({'armature': a.name, 'bone_count': len(bones), 'roots': [b.name for b in a.data.bones if not b.parent], 'bones': bones})
    rep['skeleton'] = sk
    # weights
    wt = []
    for m in meshes:
        names = {g.index: g.name for g in m.vertex_groups}; per_group = {g.name: 0 for g in m.vertex_groups}
        wsum = {g: 0.0 for g in per_group}; strong = {g: 0 for g in per_group}; wmax = {g: 0.0 for g in per_group}
        infl_hist = {}; unweighted = 0; bad_sum = 0; max_infl = 0
        for v in m.data.vertices:
            gs = [(names[g.group], g.weight) for g in v.groups if g.weight > 1e-4]
            n = len(gs); infl_hist[n] = infl_hist.get(n, 0) + 1; max_infl = max(max_infl, n)
            if n == 0: unweighted += 1
            s = sum(w for _, w in gs)
            if n and abs(s - 1) > 0.01: bad_sum += 1
            for g, w in gs:
                per_group[g] += 1; wsum[g] += w; wmax[g] = max(wmax[g], w)
                if w >= 0.25: strong[g] += 1
        bone_names = {b.name for a in arms for b in a.data.bones}
        wt.append({'object': m.name, 'vertex_groups': len(names), 'groups_without_bone': sorted(set(per_group) - bone_names),
                   'bones_without_group': sorted(bone_names - set(per_group)), 'empty_groups': sorted(g for g, c in per_group.items() if c == 0),
                   'influences_per_vertex': {str(k): v for k, v in sorted(infl_hist.items())}, 'max_influences': max_infl,
                   'unweighted_vertices': unweighted, 'vertices_weight_sum_not_1': bad_sum,
                   'groups': {g: {'any': per_group[g], 'w>=0.25': strong[g], 'weight_sum': round(wsum[g], 1), 'max': round(wmax[g], 3)}
                              for g in sorted(per_group, key=lambda g: -wsum[g])},
                   'groups_with_tiny_spread': sorted(g for g in per_group if per_group[g] > 2000 and wsum[g] / max(per_group[g], 1) < 0.05)})
        for g in wt[-1]['groups_with_tiny_spread']:
            rep['warnings'].append('%s: bone %s touches %d vertices with mean weight %.3f (weight bleed)' % (m.name, g, per_group[g], wsum[g] / per_group[g]))
        if unweighted: rep['warnings'].append('%s: %d unweighted vertices' % (m.name, unweighted))
    rep['weights'] = wt
    # animations
    sc = bpy.context.scene; an = []
    for act in bpy.data.actions:
        fr = list(act.frame_range); curves = []
        try:
            for layer in act.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags: curves += list(bag.fcurves)
        except AttributeError:
            curves = list(getattr(act, 'fcurves', []))
        bones_anim = sorted({c.data_path.split('"')[1] for c in curves if c.data_path.startswith('pose.bones')})
        keys = max((len(c.keyframe_points) for c in curves), default=0)
        entry = {'name': act.name, 'frame_range': r(fr, 3), 'fps': sc.render.fps, 'seconds': round((fr[1] - fr[0]) / sc.render.fps, 3),
                 'fcurves': len(curves), 'max_keys': keys, 'animated_bones': len(bones_anim),
                 'location_curves': sorted({c.data_path.split('"')[1] for c in curves if c.data_path.endswith('location')})}
        # root motion / ground contact over the clip: lowest evaluated vertex and pelvis horizontal drift
        if arms and meshes:
            a = arms[0]
            if not a.animation_data: a.animation_data_create()
            a.animation_data.action = act
            if getattr(act, 'slots', None): a.animation_data.action_slot = act.slots[0]
            samples = []
            for i in range(9):
                t = fr[0] + (fr[1] - fr[0]) * i / 8; sc.frame_set(int(t), subframe=t - int(t))
                lo2, hi2 = eval_bounds(meshes)
                pel = a.matrix_world @ a.pose.bones[a.data.bones[0].name].head if a.pose.bones else Vector()
                samples.append({'t': round(t, 2), 'min_z': round(lo2.z, 4), 'max_z': round(hi2.z, 4), 'root_xy': r(pel.xy, 4)})
            entry['samples'] = samples
            mz = [s['min_z'] for s in samples]; entry['min_z_range'] = [min(mz), max(mz)]
            sway = max(abs(s['root_xy'][0] - samples[0]['root_xy'][0]) + abs(s['root_xy'][1] - samples[0]['root_xy'][1]) for s in samples)
            drift = abs(samples[-1]['root_xy'][0] - samples[0]['root_xy'][0]) + abs(samples[-1]['root_xy'][1] - samples[0]['root_xy'][1])
            entry['root_sway_max'] = round(sway, 4); entry['root_drift_start_to_end'] = round(drift, 4)
            if drift > 0.01: rep['warnings'].append('%s: root drifts %.3f between first and last frame (root motion), lock it before rendering' % (act.name, drift))
            a.animation_data.action = None; sc.frame_set(0)
        an.append(entry)
    rep['animations'] = an
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    json.dump(rep, open(o['out'], 'w'), indent=1)
    print('inspect_glb: wrote %s (%d warning(s))' % (o['out'], len(rep['warnings'])))
    for w in rep['warnings']: print('  WARNING', w)


if __name__ == '__main__':
    main()
