"""Bend a straight blade GLB into a curve (roster 0-credit fix: Ludo drew the katana straight; the classic one is curved).
The blade runs along +Z after import (Blender, Z up); the part above --from (fraction of the length) is bent sideways in the
blade's own plane (the wider of X and Y) by --tip metres at the point, as a smooth quadratic, keeping textures and UVs.

    blender -b --factory-startup -P tools/art-pipeline/blender/bend_blade.py -- --glb in.glb --out out.glb [--from 0.35] [--tip 0.07] [--axis auto|x|y] [--sign 1]"""
import bpy, sys
from mathutils import Matrix


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'glb': None, 'out': None, 'from': '0.35', 'tip': '0.07', 'axis': 'auto', 'sign': '1'}
    for i in range(0, len(a), 2): o[a[i].lstrip('-').replace('-', '_')] = a[i + 1]
    return o


def main():
    o = args(); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=o['glb'])
    obs = [x for x in bpy.data.objects if x.type == 'MESH']
    for x in obs: x.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.active_object; ob.parent = None; ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)
    vs = ob.data.vertices; z0 = min(v.co.z for v in vs); z1 = max(v.co.z for v in vs); L = z1 - z0
    upper = [v for v in vs if v.co.z > z0 + float(o['from']) * L]
    sx = max(v.co.x for v in upper) - min(v.co.x for v in upper); sy = max(v.co.y for v in upper) - min(v.co.y for v in upper)
    ax = (0 if sx >= sy else 1) if o['axis'] == 'auto' else (0 if o['axis'] == 'x' else 1); sg = float(o['sign'])
    zs = z0 + float(o['from']) * L; k = sg * float(o['tip']) / ((z1 - zs) ** 2)
    for v in vs:
        if v.co.z > zs: v.co[ax] += k * (v.co.z - zs) ** 2
    ob.data.update(); bpy.ops.export_scene.gltf(filepath=o['out'], export_format='GLB', use_selection=False, export_yup=True)
    print('bend_blade: axis %s, length %.3f m, wide %.3f x %.3f, tip offset %.3f m -> %s' % ('xy'[ax], L, sx, sy, sg * float(o['tip']), o['out']))


if __name__ == '__main__':
    main()
