"""Lord Scottish's own armour: the fitted plate outfit in blackened steel with gilded edges, a crimson cape and a gold crown. Worn by nobody else.

    blender -b WORK/male_outfit_plate.blend -P tools/art-pipeline/blender/make_royal.py -- OUT.blend"""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector

out = sys.argv[sys.argv.index('--') + 1]
arm = bpy.data.objects['Armature']; arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
oc = bpy.data.collections['outfit']
body = [o for o in bpy.data.collections['body'].objects if o.type == 'MESH'][0]

# 1. black and gold: repaint the armour's textures (copies), skin and hair untouched
def repaint(img):
    w, h = img.size; a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    steel = (mx - mn) / (mx + 1e-4) < .28; lum = .3 * r + .59 * g + .11 * b
    cut = np.quantile(lum[steel & (lum > .08)], .93) if (steel & (lum > .08)).any() else .6
    gold = steel & (lum >= cut); black = steel & ~gold
    for i, k in enumerate((.34, .33, .38)): a[..., i] = np.where(black, lum * k / .9 + .02, a[..., i])
    k = np.clip(lum / max(cut, 1e-3), .8, 1.35)
    for i, c in enumerate((.83, .62, .20)): a[..., i] = np.where(gold, np.clip(c * k, 0, 1), a[..., i])
    n = bpy.data.images.new(img.name + '_royal', w, h, alpha=True); n.pixels = a.ravel().tolist(); n.pack(); return n

mats, imgs = {}, {}
for ob in list(oc.objects):
    if ob.type != 'MESH' or ob.name.split('.')[0].endswith('_hair'): continue
    for i, m in enumerate(ob.data.materials):
        if not m or not m.node_tree: continue
        if m.name not in mats:
            c = m.copy(); c.name = m.name + '_royal'
            for nd in c.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image:
                    if nd.image.name not in imgs: imgs[nd.image.name] = repaint(nd.image)
                    nd.image = imgs[nd.image.name]
            mats[m.name] = c
        ob.data.materials[i] = mats[m.name]

def mat(name, rgb, rough, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m

crimson = mat('ROYAL_cape', (0.23, 0.008, 0.018), 0.8); ermine = mat('ROYAL_collar', (0.78, 0.76, 0.70), 0.9); gold = mat('ROYAL_gold', (0.78, 0.53, 0.10), 0.45, 0.3)

def obj(name, bm, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    ob = bpy.data.objects.new(name, me); oc.objects.link(ob); return ob

B = arm.data.bones
def bz(n): return (arm.matrix_world @ B[n].head_local).z

# 2. the cape: a skinned sheet from the shoulders to the calves, behind the back (the figure faces -Y)
P = [o.matrix_world @ v.co for o in oc.objects if o.type == 'MESH' for v in o.data.vertices]
print('make_royal: neck', bz('Neck') if 'Neck' in B else None, 'arm scale', tuple(arm.scale), 'head', None)
top = bz('Neck') - .03 if 'Neck' in B else bz('Spine3') + .15
back = max(p.y for p in P if abs(p.x) < .2 and bz('Pelvis') < p.z < top)
NC, NR = 11, 16; bm = bmesh.new(); rows = []
for r in range(NR + 1):
    u = r / NR; z = top - u * (top - .22); half = .21 + .13 * u
    row = []
    for c in range(NC):
        s = c / (NC - 1) * 2 - 1
        y = back + .045 + .12 * u - .07 * s * s * (1 - u * .5) + .022 * math.sin(s * 9) * u
        row.append(bm.verts.new((s * half, y, z)))
    rows.append(row)
for r in range(NR):
    for c in range(NC - 1): bm.faces.new((rows[r][c], rows[r][c + 1], rows[r + 1][c + 1], rows[r + 1][c]))
cape = obj('ROYAL_cape', bm, crimson)
chain = [('Spine3', bz('Spine3')), ('Spine1', bz('Spine1')), ('Pelvis', bz('Pelvis'))]
groups = {n: cape.vertex_groups.new(name=n) for n, _ in chain}
for v in cape.data.vertices:
    z = v.co.z
    if z >= chain[0][1]: groups['Spine3'].add([v.index], 1, 'REPLACE'); continue
    if z <= chain[-1][1]: groups['Pelvis'].add([v.index], 1, 'REPLACE'); continue
    for (n0, z0), (n1, z1) in zip(chain, chain[1:]):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1); groups[n0].add([v.index], 1 - t, 'REPLACE'); groups[n1].add([v.index], t, 'REPLACE'); break
cape.parent = arm; cape.matrix_parent_inverse = arm.matrix_world.inverted(); mod = cape.modifiers.new('arm', 'ARMATURE'); mod.object = arm

def rigid(ob, bone):
    ob.parent = arm; ob.parent_type = 'BONE'; ob.parent_bone = bone; bpy.context.view_layer.update()
    from mathutils import Matrix; ob.matrix_world = Matrix.Identity(4)

# 3. the white fur collar across the shoulders
def band(name, m, cx, cy, z, rx, ry, h, seg=24, a0=0, a1=2 * math.pi, flare=1.0):
    bm = bmesh.new(); lo, hi = [], []
    for i in range(seg + 1):
        a = a0 + (a1 - a0) * i / seg
        lo.append(bm.verts.new((cx + rx * math.sin(a), cy + ry * math.cos(a), z))); hi.append(bm.verts.new((cx + rx * flare * math.sin(a), cy + ry * flare * math.cos(a), z + h)))
    for i in range(seg): bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
    return obj(name, bm, m), bm
neck_y = (arm.matrix_world @ B['Neck' if 'Neck' in B else 'Spine3'].head_local).y
col, _ = band('ROYAL_collar', ermine, 0, neck_y + .01, top - .03, .215, .17, .08, flare=.55)
rigid(col, 'Spine3')

# 4. the crown
hair = [o for o in oc.objects if o.type == 'MESH' and o.name.split('.')[0].endswith('_hair')][0]   # the head lives in the outfit (the body under it is masked away)
H = [hair.matrix_world @ v.co for v in hair.data.vertices]
H = [p for p in H if p.z > max(q.z for q in H) - .24]
lo = Vector([min(p[i] for p in H) for i in range(3)]); hi = Vector([max(p[i] for p in H) for i in range(3)]); c = (lo + hi) / 2
rx, ry, z = (hi.x - lo.x) / 2 + .016, (hi.y - lo.y) / 2 * .9 + .014, hi.z - (hi.z - lo.z) * .17
ring, _ = band('ROYAL_crown', gold, c.x, c.y, z, rx, ry, .045, flare=1.05)
bm = bmesh.new()
for k in range(7):
    a = 2 * math.pi * k / 7 + math.pi; w = .34
    p0 = bm.verts.new((c.x + rx * math.sin(a - w), c.y + ry * math.cos(a - w), z + .04)); p1 = bm.verts.new((c.x + rx * math.sin(a + w), c.y + ry * math.cos(a + w), z + .04))
    p2 = bm.verts.new((c.x + rx * 1.1 * math.sin(a), c.y + ry * 1.1 * math.cos(a), z + .105)); bm.faces.new((p0, p1, p2))
pts = obj('ROYAL_points', bm, gold)
rigid(ring, 'Head'); rigid(pts, 'Head')

arm.data.pose_position = 'POSE'
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True, copy=True)
print('make_royal: saved', out)
