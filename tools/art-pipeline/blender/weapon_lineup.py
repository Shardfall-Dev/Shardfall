"""Render every weapon in armor_sets_v1.json ludo_items standing in a row, at game scale, grip marked, for review (and as a
start for backpack icons). Applies the same length, grip, haft_stretch and width_scale as make_armor_set.py.

    blender -b --factory-startup -P tools/art-pipeline/blender/weapon_lineup.py -- --out lineup.png [--only a,b] [--engine eevee|cycles]
"""
import bpy, json, math, os, sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'out': 'weapon_lineup.png', 'only': None, 'engine': 'eevee', 'cols': '12'}
    for i in range(0, len(a), 2): o[a[i].lstrip('-').replace('-', '_')] = a[i + 1]
    return o


def expand(L):
    for k, D in list(L.items()):
        if isinstance(D, dict) and 'base' in D:
            M = dict(L[D['base']]); M.update({x: y for x, y in D.items() if x != 'base'}); L[k] = M
    return L


def load(D):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, D['glb']))
    obs = [x for x in bpy.data.objects if x not in before and x.type == 'MESH']
    for x in obs: x.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.active_object; ob.parent = None
    ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)
    for x in list(bpy.data.objects):
        if x.type == 'EMPTY': bpy.data.objects.remove(x)
    return ob


def main():
    o = args(); S = json.load(open(os.path.join(ROOT, 'tools/art-pipeline/configs/armor_sets_v1.json'))); L = expand(S['ludo_items'])
    keys = [k for k, D in L.items() if isinstance(D, dict) and D.get('slot') == 'weapon' and D.get('fit') == 'sword']
    if o['only']: keys = [k for k in o['only'].split(',') if k in keys]
    keys = [k for k in keys if os.path.exists(os.path.join(ROOT, L[k]['glb']))]
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    cols = int(o['cols']); gap = 0.42; rows = (len(keys) + cols - 1) // cols; row_h = 2.3
    for i, k in enumerate(keys):
        D = L[k]; ob = load(D); me = ob.data; ob.name = k
        for ax, deg in zip('XYZ', D.get('pre_rot_deg', (0, 0, 0))):
            if deg: me.transform(Matrix.Rotation(math.radians(deg), 4, ax))
        me.transform(Matrix.Translation(Vector((0, 0, -D['grip_y']))))
        if D.get('spin_deg'): me.transform(Matrix.Rotation(math.radians(D['spin_deg']), 4, 'Z'))
        zs = [v.co.z for v in me.vertices]; s = D['length_m'] / (max(zs) - min(zs))
        near = [v.co for v in me.vertices if abs(v.co.z) < 0.02 * (max(zs) - min(zs))]
        if near and not D.get('keep_centre'):
            me.transform(Matrix.Translation(Vector((-(min(p.x for p in near) + max(p.x for p in near)) / 2, -(min(p.y for p in near) + max(p.y for p in near)) / 2, 0))))
        if 'haft_stretch' in D:
            hs = D['haft_stretch']; zc = hs['below'] / s; f = hs['factor']
            for v in me.vertices: v.co.z = v.co.z * f if v.co.z < zc else v.co.z + zc * (f - 1)
        me.transform(Matrix.Scale(s, 4))
        if 'width_scale' in D: me.transform(Matrix.Diagonal((D['width_scale'], D['width_scale'], 1.0, 1.0)))
        zs = [v.co.z for v in me.vertices]; lo = min(zs)
        r, c = divmod(i, cols); ob.location = (c * gap, 0, -lo - r * row_h)
        # grip marker
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.018, location=(c * gap, -0.12, -lo - r * row_h)); m = bpy.context.active_object
        mat = bpy.data.materials.get('grip') or bpy.data.materials.new('grip'); mat.diffuse_color = (1, 0.1, 0.1, 1); m.data.materials.append(mat)
        bpy.ops.object.text_add(location=(c * gap - 0.17, 0, -0.16 - r * row_h)); t = bpy.context.active_object
        t.data.body = k.replace('_', ' ') + ('\n%.2f m' % D['length_m']); t.data.size = 0.055; t.rotation_euler = (math.radians(90), 0, 0)
    w = (cols - 1) * gap + 0.6; top = 2.1; bot = -(rows - 1) * row_h - 0.3; h = top - bot
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(w, h)
    cam.location = ((cols - 1) * gap / 2, -6, (top + bot) / 2); cam.rotation_euler = (math.radians(90), 0, 0)
    for rot, en in (((50, 0, -30), 3.0), ((60, 0, 150), 1.2)):
        l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = en; l.rotation_euler = [math.radians(x) for x in rot]; sc.collection.objects.link(l)
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.05, 0.045, 0.04)
    sc.render.engine = 'CYCLES' if o['engine'] == 'cycles' else 'BLENDER_EEVEE'
    if o['engine'] == 'cycles': sc.cycles.samples = 16
    sc.render.resolution_x = 1920 if w >= h else int(1920 * w / h); sc.render.resolution_y = int(1920 * h / w) if w >= h else 1920; sc.render.filepath = os.path.abspath(o['out'])
    bpy.ops.render.render(write_still=True); print('weapon_lineup: %d weapons -> %s' % (len(keys), o['out']))


if __name__ == '__main__':
    main()
