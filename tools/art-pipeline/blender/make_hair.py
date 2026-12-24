"""Hairstyles and beards for the hero bodies, built from the head of the body mesh (the creator's ids, src/creation.js).

    blender -b WORK/<body>_master.blend -P tools/art-pipeline/blender/make_hair.py -- --style long --out WORK/<body>_hair_long.blend [--preview PREFIX]

Each style is a shell grown off the scalp or jaw (plus a hanging sheet or tail), painted neutral grey so the game tints it with the chosen hair colour, rigidly bound to the Head
bone and put in the "head" collection, so sf_render draws it over the outfit like a helmet (the body is the holdout)."""
import bpy, bmesh, math, sys, random
from mathutils import Vector, noise

def args():
    a = sys.argv[sys.argv.index('--') + 1:]; return {a[i].lstrip('-'): a[i + 1] for i in range(0, len(a) - 1, 2)}

def head_info(body, arm):
    names = {g.index: g.name for g in body.vertex_groups}; ids = set()
    for v in body.data.vertices:
        if v.groups and names[max(v.groups, key=lambda x: x.weight).group] == 'Head': ids.add(v.index)
    P = [body.matrix_world @ body.data.vertices[i].co for i in ids]
    lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
    return ids, lo, hi

def shell(body, ids, lo, hi, pred, thick, name, mat):
    """the head faces whose centre satisfies pred(nx, ny, nz) (-1..1 across, -1 front .. 1 back, 0 chin .. 1 crown), grown out by thick metres"""
    c = (lo + hi) / 2; h = (hi - lo) / 2
    mw = body.matrix_world; me = body.data; bm = bmesh.new(); vmap = {}
    nrm = mw.to_3x3()
    for f in me.polygons:
        if not all(i in ids for i in f.vertices): continue
        p = mw @ f.center; n = ((p.x - c.x) / h.x, (p.y - c.y) / h.y, (p.z - lo.z) / (hi.z - lo.z))
        if not pred(*n): continue
        vs = []
        for i in f.vertices:
            if i not in vmap:
                v = me.vertices[i]; q = mw @ v.co; nn = (nrm @ v.normal).normalized()
                t = thick(*n) if callable(thick) else thick
                t *= 1.0 + 0.45 * noise.noise(q * 90)                 # strands, not a smooth cap
                vmap[i] = bm.verts.new(q + nn * t)
            vs.append(vmap[i])
        try: bm.faces.new(vs)
        except ValueError: pass
    return bm

def finish(bm, name, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); return ob

def sheet(bm, top, drop, flare, rows=6, thin=0.012):
    """hang a sheet from the ring of points `top` (ordered left to right round the back) down by `drop` metres, flaring outwards"""
    prev = [bm.verts.new(p) for p in top]
    for r in range(1, rows + 1):
        u = r / rows; row = []
        for i, p in enumerate(top):
            out = Vector((p.x, p.y - 0.01, 0)); out = out.normalized() if out.length > 1e-4 else Vector((0, 1, 0))
            q = p + out * (flare * math.sin(u * math.pi * .7)) + Vector((0, 0, -drop * u * (1 + 0.12 * noise.noise(p * 70))))
            q += Vector((0, 0, 0.01 * noise.noise(q * 60)))
            row.append(bm.verts.new(q))
        for i in range(len(top) - 1): bm.faces.new((prev[i], prev[i + 1], row[i + 1], row[i]))
        prev = row

def ring(lo, hi, z_frac, a0, a1, n, grow):
    """points round the back of the head at height z_frac, angles from a0 to a1 degrees (0 = straight back, +-90 = the ears)"""
    c = (lo + hi) / 2; h = (hi - lo) / 2; z = lo.z + (hi.z - lo.z) * z_frac
    return [Vector((c.x + (h.x + grow) * math.sin(math.radians(a0 + (a1 - a0) * i / (n - 1))), c.y + (h.y * .9 + grow) * math.cos(math.radians(a0 + (a1 - a0) * i / (n - 1))), z)) for i in range(n)]

def tube(bm, pts, radii, seg=8):
    prev = None
    for p, r in zip(pts, radii):
        row = [bm.verts.new(p + Vector((math.cos(2 * math.pi * k / seg) * r, math.sin(2 * math.pi * k / seg) * r, 0))) for k in range(seg)]
        if prev:
            for k in range(seg): bm.faces.new((prev[k], prev[(k + 1) % seg], row[(k + 1) % seg], row[k]))
        prev = row
    bm.faces.new(prev)

# scalp regions
CROWN = lambda x, y, z: z > 0.74 or (z > 0.55 and y > -0.15) or (z > 0.36 and y > 0.35)
FACE_CUT = lambda x, y, z: not (y < -0.45 and z < 0.80)
CAP = lambda x, y, z: CROWN(x, y, z) and FACE_CUT(x, y, z)

def build(style, body, ids, lo, hi, mat, sex='male'):
    c = (lo + hi) / 2; H = hi.z - lo.z; parts = []
    # A figure is 72 px tall in the game (about 25 mm a pixel), so small facial hair is drawn well over life size.
    def add(bm, n='hair'): parts.append(finish(bm, 'HAIR_%s_%s%d' % (style, n, len(parts)), mat))
    beard = lambda zmax, xmax=1.0, sides=True: (lambda x, y, z: z < zmax and z > -0.05 and y < (0.05 if sides else -0.45) and abs(x) < xmax and not (z > 0.24 and abs(x) < 0.45))
    mustache = lambda x, y, z: 0.235 < z < 0.315 and y < -0.6 and abs(x) < 0.42
    chin = lambda x, y, z: z < 0.17 and y < -0.45 and abs(x) < 0.36
    if style in ('long', 'pageboy'):
        add(shell(body, ids, lo, hi, CAP, 0.016, style, mat))
        bm = bmesh.new(); z0 = 0.66
        sheet(bm, ring(lo, hi, z0, -105, 105, 17, 0.014), (0.30 if style == 'long' else 0.115), 0.035 if style == 'long' else 0.022); add(bm, 'fall')
    elif style == 'ponytail' and sex == 'female':   # over one shoulder: hung straight back it only showed as a point above the head
        add(shell(body, ids, lo, hi, CAP, 0.010, style, mat))
        bm = bmesh.new(); s = Vector((c.x + (hi.x - lo.x) * .36, c.y + .045, lo.z + H * .52))
        tube(bm, [s, s + Vector((.038, 0, -.045)), s + Vector((.048, -.035, -.12)), s + Vector((.040, -.060, -.20)), s + Vector((.030, -.070, -.26))], [.030, .040, .036, .027, .008]); add(bm, 'tail')
    elif style == 'ponytail':
        add(shell(body, ids, lo, hi, CAP, 0.010, style, mat))
        bm = bmesh.new(); s = Vector((c.x, hi.y - 0.005, lo.z + H * .62))
        tube(bm, [s, s + Vector((0, .045, .0)), s + Vector((0, .065, -.06)), s + Vector((0, .06, -.14)), s + Vector((0, .05, -.21))], [.028, .035, .036, .026, .008]); add(bm, 'tail')
    elif style in ('buns', 'pigtails'):
        add(shell(body, ids, lo, hi, CAP, 0.010, style, mat))
        for sx in (-1, 1):
            bm = bmesh.new()
            if style == 'buns':
                s = Vector((c.x + sx * (hi.x - lo.x) * .36, c.y + .025, lo.z + H * .90))
                tube(bm, [s + Vector((0, 0, -.028)), s + Vector((0, 0, -.012)), s + Vector((0, 0, .016)), s + Vector((0, 0, .034))], [.022, .037, .033, .006])
            else:
                s = Vector((c.x + sx * ((hi.x - lo.x) * .5 + .006), c.y + .02, lo.z + H * .50))
                tube(bm, [s, s + Vector((sx * .035, .005, -.045)), s + Vector((sx * .045, .005, -.11)), s + Vector((sx * .03, 0, -.17))], [.020, .030, .024, .006])
            add(bm, 'side')
    elif style == 'receding':
        add(shell(body, ids, lo, hi, lambda x, y, z: CAP(x, y, z) and (y > 0.1 or (abs(x) > 0.62 and z < 0.82)), 0.009, style, mat))
    elif style == 'mohawk':
        # low at the forehead and highest toward the back: one even height read as a post from the front
        add(shell(body, ids, lo, hi, lambda x, y, z: CAP(x, y, z) and abs(x) < 0.27, lambda x, y, z: (0.018 + 0.030 * min(1.0, max(0.0, y + 0.9))) if z > 0.6 else 0.028, style, mat))
    elif style in ('mustache', 'goatee', 'vandyke'):
        if style != 'goatee':   # a wider bar with drooping ends
            add(shell(body, ids, lo, hi, lambda x, y, z: 0.215 < z < 0.33 and y < -0.55 and abs(x) < 0.55, 0.026, style, mat))
            for sx in (-1, 1):
                bm = bmesh.new(); s = Vector((c.x + sx * (hi.x - lo.x) * .22, lo.y + .012, lo.z + H * .27))
                tube(bm, [s, s + Vector((sx * .012, -.012, -.030)), s + Vector((sx * .016, -.010, -.062))], [.019, .016, .006]); add(bm, 'end')
        if style != 'mustache':   # a tuft that hangs a little below the chin
            add(shell(body, ids, lo, hi, lambda x, y, z: z < 0.19 and y < -0.45 and abs(x) < 0.40, 0.030, style, mat))
            bm = bmesh.new(); s = Vector((c.x, lo.y + .020, lo.z + H * .09))
            tube(bm, [s, s + Vector((0, -.016, -.030)), s + Vector((0, -.012, -.065))], [.030, .024, .006]); add(bm, 'tuft')
    elif style in ('short', 'longbeard'):
        full = style == 'short'
        add(shell(body, ids, lo, hi, beard(0.37 if full else 0.34), 0.026 if full else 0.012, style, mat)); add(shell(body, ids, lo, hi, mustache, 0.020 if full else 0.010, style, mat))
        if full:   # a blunt edge under the chin, far shorter than the long beard
            bm = bmesh.new(); s = Vector((c.x, lo.y + 0.028, lo.z + H * .11))
            tube(bm, [s, s + Vector((0, -.012, -.035)), s + Vector((0, -.008, -.060))], [.052, .042, .016]); add(bm, 'edge')
        if style == 'longbeard':
            bm = bmesh.new(); s = Vector((c.x, lo.y + 0.025, lo.z + H * .10))
            tube(bm, [s, s + Vector((0, -.022, -.045)), s + Vector((0, -.028, -.10)), s + Vector((0, -.02, -.16))], [.05, .046, .032, .008]); add(bm, 'drop')
    return parts

def main():
    o = args(); style = o['style']
    arm = bpy.data.objects['Armature']; body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    mat = bpy.data.materials.new('HAIR_grey'); mat.use_nodes = True; b = mat.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (0.20, 0.20, 0.20, 1); b.inputs['Roughness'].default_value = 0.75; mat['sf'] = 'primary'
    ids, lo, hi = head_info(body, arm); col = bpy.data.collections.get('head')
    if not col: col = bpy.data.collections.new('head'); bpy.context.scene.collection.children.link(col)
    for ob in build(style, body, ids, lo, hi, mat, o.get('body', 'male')):
        col.objects.link(ob)
        ob.parent = arm; ob.parent_type = 'BONE'; ob.parent_bone = 'Head'
        bpy.context.view_layer.update()
        ob.matrix_world = __import__('mathutils').Matrix.Identity(4)
    arm.data.pose_position = 'POSE'
    bpy.ops.wm.save_as_mainfile(filepath=o['out'], compress=True, copy=True)
    print('make_hair:', style, 'head', [round(v, 3) for v in (hi - lo)])

main()
