"""Paper doll v2: put a HERO3D blend into the classic doll stance and render layers of it.
    blender -b <layer.blend> -P tools/art-pipeline/blender/doll_pose.py -- <job.json>
job: {"body": "male"|"female", "layers": [{"name": "piece_plate_chest", "out": dir, "show": [collections], "hold": [collections],
      "drop": [mesh name parts], "weapon": weapon.blend, "wkind": "blade"|"pole"|"axe"|"bow"|"bowleft"|"crossbow", "shield": true}]}
Each layer gives <name>.png (lit) and <name>_albedo.png (flat base colour, from which build_paperdoll_v2.py cuts the metal, cloth
and skin masks). The stance: Idle's finger curl, straight legs, arms angled out, forearms forward, head drawn a little smaller."""
import bpy, sys, math, json, os
from mathutils import Vector, Matrix
JOB = json.load(open(sys.argv[sys.argv.index('--') + 1])); SEX = JOB['body']
sc = bpy.context.scene; arm = bpy.data.objects['Armature']
arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
W = lambda b: arm.matrix_world @ arm.pose.bones[b].head
def palm(side): kids = arm.pose.bones[side + '_Wrist'].children; return (W(side + '_Wrist') + sum((W(c.name) for c in kids), Vector()) / len(kids)) / 2
rest_palm = {s: palm(s) for s in 'LR'}
head_scale, head_lift = 0.85, 0.028   # of the sculpted head; lifted so the neck stays clear of the collar
# weapons are appended and measured against the rest pose they were fitted to
weapons = {}
def load_weapon(path):
    if path not in weapons:
        if os.path.normcase(os.path.abspath(path)) == os.path.normcase(os.path.abspath(bpy.data.filepath)):   # the weapon blend is the one we are in
            wp = next(o for o in bpy.data.objects if o.name.startswith('ARM_'))
            for c in wp.users_collection: c.objects.unlink(wp)
        else:
            with bpy.data.libraries.load(path) as (src, dst): dst.objects = [n for n in src.objects if n.startswith('ARM_')]
            wp = dst.objects[0]
        col = bpy.data.collections.new('w%d' % len(weapons)); sc.collection.children.link(col); col.objects.link(wp)
        side = 'L' if wp.parent_bone == 'L_Wrist' or wp.get('sf_bone') == 'L_Wrist' else 'R'
        bpy.context.view_layer.update(); mw = wp.matrix_world.copy(); wp.parent = None; wp.matrix_world = mw
        if 'sf_bone' in wp: del wp['sf_bone']
        weapons[path] = (wp, mw, side)
    return weapons[path]
for L in JOB['layers']:
    if L.get('weapon'): load_weapon(L['weapon'])
# ---- plate groin: the sculpt has a bulging codpiece over a pointed plate and a dark open split under the fauld (owner: "wtf is that").
# The central front is cut out and closed with one plain curved plate; it is skinned to the pelvis and hips so it follows the pose.
def fix_plate_groin():
    import bmesh
    o = bpy.data.objects.get('ludo_plate_legs')
    if not o or o.data.get('sf_groin'): return
    mw = o.matrix_world; me = o.data; bm = bmesh.new(); bm.from_mesh(me)
    gone = [v for v in bm.verts if abs((mw @ v.co).x) < 0.078 and (mw @ v.co).y < -0.07 and 0.46 < (mw @ v.co).z < 1.03]
    gone_set = set(gone)
    bmesh.ops.delete(bm, geom=gone, context='VERTS')
    gone_set = set()
    uv_src = next((l for l in [bm.loops.layers.uv.active] if l), None)
    ytab = [(0.46, -0.085), (0.5, -0.10), (0.6, -0.135), (0.7, -0.162), (0.8, -0.172), (0.9, -0.192), (1.0, -0.203)]
    def yfront(z):
        for (z0, y0), (z1, y1) in zip(ytab, ytab[1:]):
            if z0 <= z <= z1: return y0 + (y1 - y0) * (z - z0) / (z1 - z0)
        return ytab[0][1] if z < ytab[0][0] else ytab[-1][1]
    st = bpy.data.materials.new('doll_steel_groin'); st.use_nodes = True; b = st.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.27, 0.26, 0.25, 1); b.inputs['Metallic'].default_value = 0.9; b.inputs['Roughness'].default_value = 0.34
    NX, NZ, HW = 9, 56, 0.108
    NXZ = NX * NZ; grid = []
    for j in range(NZ + 1):
        row = []
        for i in range(NX + 1):
            u = i / NX * 2 - 1; zb = 0.47 + 0.045 * abs(u) ** 1.6; z = zb + (1.0 - zb) * j / NZ
            ridge = 0.016 * max(0.0, __import__('math').sin(z * 62) - 0.2)
            y = yfront(z) - 0.004 + 0.030 * (1 - u * u) - ridge
            row.append(bm.verts.new((u * HW, y, z)))
        grid.append(row)
    for j in range(NZ):
        for i in range(NX): bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])).material_index = len(me.materials)
    me.materials.append(st)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    for n in ('Pelvis', 'L_Hip', 'R_Hip'):
        if n not in o.vertex_groups: o.vertex_groups.new(name=n)
    gP, gL, gR = (o.vertex_groups[n] for n in ('Pelvis', 'L_Hip', 'R_Hip'))
    for v in me.vertices:
        p = mw @ v.co
        if abs(p.x) < 0.1 and 0.46 < p.z < 1.0 and p.y > -0.215 and len(v.groups) == 0:
            hip = (gL if p.x > 0 else gR) if p.z < 0.85 else None
            if hip: gP.add([v.index], 0.5, 'REPLACE'); hip.add([v.index], 0.5, 'REPLACE')
            else: gP.add([v.index], 1.0, 'REPLACE')
    for p_ in list(me.polygons)[-NX * NZ:]: p_.material_index = 1
    me.shade_smooth(); me.update()
    me['sf_groin'] = 1
fix_plate_groin()

def drop_stray_chest_bits():   # the chain chest carries a loose hand-like piece out at the figure's right hip
    import bmesh
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.endswith('_chest') or o.data.get('sf_stray'): continue
        mw = o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data); seen = set(); kill = []
        for v in bm.verts:
            if v.index in seen: continue
            st = [v]; comp = []; seen.add(v.index)
            while st:
                q = st.pop(); comp.append(q)
                for e in q.link_edges:
                    w = e.other_vert(q)
                    if w.index not in seen: seen.add(w.index); st.append(w)
            ps = [mw @ q.co for q in comp]; cx = sum(p.x for p in ps) / len(ps); cz = sum(p.z for p in ps) / len(ps)
            if abs(cx) > 0.25 and cz < 1.1 and len(comp) < 3000: kill += comp
        if kill: bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(o.data); print('DOLL stray removed', o.name, len(kill))
        o.data['sf_stray'] = 1; bm.free()
drop_stray_chest_bits()
# gorgets ride the lifted head and covered the chin: seat them lower (rest-pose world metres)
for o in list(bpy.data.objects):
    if o.type == 'MESH' and 'neck' in [c.name for c in o.users_collection] and not o.get('sf_seated'):
        mw = o.matrix_world.copy(); mw.translation.z -= float(os.environ.get('DOLL_GORGET', '0.062')); o.matrix_world = mw; o['sf_seated'] = 1
DR = json.loads(os.environ.get('DOLL_DRAGON', '[0.26, 0.07, 0.05]'))
for o in list(bpy.data.objects):   # a closed dragon-scale helm: no horns, crest or skull face
    if o.name.startswith('GEAR_dragon_helm_'): bpy.data.objects.remove(o, do_unlink=True)
    elif o.name == 'GEAR_dragon_helm':
        for m in o.data.materials:
            if m and 'helm_dark_B' in m.name and m.node_tree:
                for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']: b.inputs['Base Color'].default_value = (DR[0], DR[1], DR[2], 1); b.inputs['Metallic'].default_value = .4; b.inputs['Roughness'].default_value = .5
def close_dragon_face():   # the skull recesses are geometry: cover the face with a smooth plate that follows the helm's own front, leaving one visor slit
    import bmesh
    o = bpy.data.objects.get('GEAR_dragon_helm')
    if not o or o.data.get('sf_closed'): return
    mw = o.matrix_world; me = o.data; ws = [mw @ v.co for v in me.vertices]
    x0, x1 = min(p.x for p in ws), max(p.x for p in ws); z0, z1 = min(p.z for p in ws), max(p.z for p in ws); hw = (x1 - x0) / 2; xc = (x0 + x1) / 2
    zlo, zhi = z0 + 0.04 * (z1 - z0), z0 + 0.66 * (z1 - z0)
    bm = bmesh.new(); bm.from_mesh(me); NX, NZ = 14, 14; inv = mw.inverted(); grid = []; idx = len(me.materials)
    def front(gx, gz):
        c = [p.y for p in ws if abs(p.x - gx) < 0.012 and abs(p.z - gz) < 0.02]
        return min(c) if c else None
    for j in range(NZ + 1):
        row = []
        for i in range(NX + 1):
            gx = xc + (i / NX * 2 - 1) * hw * 0.93; gz = zlo + (zhi - zlo) * j / NZ; y = front(gx, gz)
            if y is None: y = front(xc, gz) or min(p.y for p in ws)
            slit = 0.0045 if (0.50 < j / NZ < 0.62 and abs(i / NX * 2 - 1) < 0.78) else -0.0035
            row.append(bm.verts.new(inv @ Vector((gx, y + slit, gz))))
        grid.append(row)
    for j in range(NZ):
        for i in range(NX):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])); f.material_index = 0; f.smooth = True
    bm.to_mesh(me); bm.free(); me['sf_closed'] = 1
close_dragon_face()
# helm shells came as a flat grey recolour-mask texture: give them real material
HELM = {'dragon_helm_trim': ((DR[0], DR[1], DR[2], 1), .4, .5), 'cloth_cap': ((.55, .5, .4, 1), 0, .8), 'leather_cap': ((.22, .12, .06, 1), 0, .6), 'dragon_helm': ((DR[0], DR[1], DR[2], 1), .4, .5)}
for o in bpy.data.objects:
    if o.type != 'MESH' or 'head' not in [c.name for c in o.users_collection]: continue
    for m in o.data.materials:
        if not m.node_tree or not ('_shell_R' in m.name or 'dragon_helm_trim' in m.name): continue
        for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
            for l in list(b.inputs['Base Color'].links): m.node_tree.links.remove(l)
            hk = next((k for k in HELM if k in m.name), None); col, me_, ro = HELM[hk] if hk else ((.46, .46, .48, 1), .85, .36)
            b.inputs['Base Color'].default_value = col; b.inputs['Metallic'].default_value = me_; b.inputs['Roughness'].default_value = ro

# plate pauldrons run about 20 % wider than the body (gate allows +15 %): pull the cap and the chest wings in toward the shoulder joint.
def shrink_plate_shoulders(k=float(os.environ.get('DOLL_PAULD', '0.78'))):
    from mathutils import Vector
    for n in ('ludo_plate_arms', 'ludo_plate_chest'):
        o = bpy.data.objects.get(n)
        if not o or o.data.get('sf_pauld'): continue
        mw = o.matrix_world; inv = mw.inverted()
        for v in o.data.vertices:
            p = mw @ v.co; sd = 1 if p.x > 0 else -1; c = Vector((0.2 * sd, 0.0, 1.38))
            d = (p - c)
            if n == 'ludo_plate_arms':
                if p.z > 1.30 and abs(p.x) < 0.40 and abs(p.x) > 0.12: v.co = inv @ (c + Vector((d.x * k, d.y * (0.5 + 0.5 * k), d.z * (0.7 + 0.3 * k))))
            elif abs(p.x) > 0.2 and p.z > 1.30: v.co = inv @ (c + Vector((d.x * k, d.y, d.z)))
        o.data['sf_pauld'] = 1
shrink_plate_shoulders()
# ---- the stance
arm.data.pose_position = 'POSE'
act = bpy.data.actions.get('Idle')
if act:
    arm.animation_data_create(); arm.animation_data.action = act
    if getattr(act, 'slots', None): arm.animation_data.action_slot = act.slots[0]
    sc.frame_set(int(act.frame_range[0])); bpy.context.view_layer.update()
hands = {c.name for s in 'LR' for c in arm.pose.bones[s + '_Wrist'].children_recursive}
keep = {pb.name: pb.matrix_basis.copy() for pb in arm.pose.bones}
if arm.animation_data: arm.animation_data.action = None
for pb in arm.pose.bones: pb.matrix_basis = keep[pb.name] if pb.name in hands else Matrix.Identity(4)
bpy.context.view_layer.update()
def turn(bone, q):
    pb = arm.pose.bones[bone]; M = arm.matrix_world @ pb.matrix; h = M.translation.copy()
    pb.matrix = arm.matrix_world.inverted() @ (Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h)) @ M; bpy.context.view_layer.update()
def aim(bone, child, d): turn(bone, (W(child) - W(bone)).rotation_difference(Vector(d).normalized()))
sx = {s: (1 if W(s + '_Wrist').x > 0 else -1) for s in 'LR'}
# slimmer build: the sculpt is a bodybuilder, the painted doll was lean. Every layer is skinned to these bones, so all of them slim alike.
SLIM = json.loads(os.environ.get('DOLL_SLIM', '{"Spine1": [0.92, 0.95], "Spine2": [0.86, 0.9], "Spine3": [0.86, 0.9], "arm": [0.86, 0.86], "fore": [0.9, 0.9]}'))
for n in ('Neck', 'L_Collar', 'R_Collar', 'L_Elbow', 'R_Elbow', 'L_Wrist', 'R_Wrist'): arm.pose.bones[n].bone.inherit_scale = 'NONE'
for n, k in (('Spine1', 'Spine1'), ('Spine2', 'Spine2'), ('Spine3', 'Spine3'), ('L_Shoulder', 'arm'), ('R_Shoulder', 'arm'), ('L_Elbow', 'fore'), ('R_Elbow', 'fore')):
    pb = arm.pose.bones[n]
    pb.scale = (SLIM[k][0], 1, SLIM[k][1]) if n.endswith(('Shoulder', 'Elbow')) else (SLIM[k][0], 1, SLIM[k][1])
bpy.context.view_layer.update()
for s in 'RL':
    x = sx[s]
    aim(s + '_Shoulder', s + '_Elbow', (0.50 * x, 0.06, -0.86)); aim(s + '_Elbow', s + '_Wrist', (0.50 * x, -0.62, -0.42))
    aim(s + '_Hip', s + '_Knee', (0.09 * x, 0.0, -1.0)); aim(s + '_Knee', s + '_Ankle', (0.07 * x, 0.02, -1.0))
for s in 'RL':   # close the hands into loose fists, a haft fits through: every finger joint bends towards the palm
    wr = arm.pose.bones[s + '_Wrist']
    for n, base in enumerate(sorted(wr.children, key=lambda b: b.name)):
        chain = [base] + list(base.children_recursive); inward = Vector((-sx[s], 0, -0.3)).normalized()
        for j, pb in enumerate(chain):
            M = arm.matrix_world
            d = (M @ pb.head - M @ pb.parent.head) if j == len(chain) - 1 and j else (M @ chain[j + 1].head - M @ pb.head) if j < len(chain) - 1 else Vector((0, 0, -1))
            palm_now = (M @ wr.matrix).to_3x3() @ (M @ wr.bone.matrix_local).to_3x3().inverted() @ inward
            ax = d.cross(palm_now)
            if ax.length > 1e-4:
                from mathutils import Quaternion
                turn(pb.name, Quaternion(ax.normalized(), math.radians((28, 40, 40)[min(j, 2)] if n == 0 else (55, 70, 60)[min(j, 2)])))
hp = arm.pose.bones['Head']; M = arm.matrix_world @ hp.matrix
hp.matrix = arm.matrix_world.inverted() @ Matrix.Translation((0, 0, head_lift)) @ M; bpy.context.view_layer.update()
arm.pose.bones['Head'].scale = (head_scale,) * 3; bpy.context.view_layer.update()
print('DOLL head scale %.3f' % head_scale)
# ---- weapon and shield placement
def place(path, kind):
    wp, mw, side = weapons[path]; wp.matrix_world = mw; bpy.context.view_layer.update()
    vs = [mw @ v.co for v in wp.data.vertices]; c = sum(vs, Vector()) / len(vs)
    far = max(vs, key=lambda v: (v - c).length); far2 = max(vs, key=lambda v: (v - far).length); ax = (far - far2).normalized()
    o = rest_palm[side]; ts = [(v - o).dot(ax) for v in vs]; lo, hi = min(ts), max(ts)
    def spread(a, b):
        p = [(v - o) - ax * (v - o).dot(ax) for v, t in zip(vs, ts) if a <= t <= b]
        if not p: return 0
        m = sum(p, Vector()) / len(p); return max((q - m).length for q in p)
    flip = spread(lo, lo + .2 * (hi - lo)) > spread(hi - .2 * (hi - lo), hi) if kind in ('pole', 'axe') else abs(lo) > abs(hi)
    if flip: ax, ts, lo, hi = -ax, [-t for t in ts], -hi, -lo
    frac = {'pole': .50, 'axe': .28, 'bow': .5, 'bowleft': .5}.get(kind)
    g = lo + frac * (hi - lo) if frac is not None else 0.0
    near = [v for v, t in zip(vs, ts) if abs(t - g) < .06]
    grip = sum(near, Vector()) / len(near) if near else o + ax * g
    hand = 'L' if kind == 'bowleft' else 'R'; x = sx[hand]
    want = Vector({'pole': (0.16 * x, -0.10, 1.0), 'axe': (0.34 * x, -0.20, 1.0), 'bow': (0.14 * x, -0.12, 1.0), 'bowleft': (0.14 * x, -0.12, 1.0),
                   'crossbow': (0.45 * x, -0.60, 0.35)}.get(kind, (0.30 * x, -0.45, 0.84))).normalized()
    if kind == 'blade':   # the sculpts are long and thin for the doll: a longsword held upright reaches about floor to hip (0.95 m), blades wider
        L0 = hi - lo; sl = min(1.0, float(os.environ.get('DOLL_BLADE_LEN', '0.95')) / L0); wf = float(os.environ.get('DOLL_BLADE_WIDE', '1.45'))
        inv = mw.inverted()
        for v, vv in zip(wp.data.vertices, vs):
            d = vv - grip; al = d.dot(ax); pp = d - ax * al
            v.co = inv @ (grip + ax * (al * sl) + pp * wf * (1.0 if sl >= 1 else 0.5 + 0.5 * sl))
        vs = [mw @ v.co for v in wp.data.vertices]; ts = [(v - o).dot(ax) for v in vs]; lo, hi = min(ts), max(ts)
    q = ax.rotation_difference(want)
    if kind in ('pole', 'axe', 'bow', 'bowleft'):   # turn the head (hook, blade, belly of the bow) into the picture plane
        rel = [q @ (v - grip) for v in vs]; top = max(p.dot(want) for p in rel); bot = min(p.dot(want) for p in rel)
        band = (top - .3, top) if kind in ('pole', 'axe') else (bot, top)
        side_v = [p - want * p.dot(want) for p in rel if band[0] <= p.dot(want) <= band[1]]
        hv = max(side_v, key=lambda v: v.length); target = Vector((x if kind == 'axe' else -x, 0, 0)); target -= want * target.dot(want)
        if hv.length > .03:
            ang = hv.angle(target)
            if hv.cross(target).dot(want) < 0: ang = -ang
            from mathutils import Quaternion
            q = Quaternion(want, ang) @ q
    wp.matrix_world = Matrix.Translation(palm(hand)) @ q.to_matrix().to_4x4() @ Matrix.Translation(-grip) @ mw
    bpy.context.view_layer.update(); return wp
def face_shield(o):   # turn the shield's face to the viewer, about its own middle
    dg = bpy.context.evaluated_depsgraph_get(); mw = o.matrix_world.copy()
    vs = [mw @ v.co for v in o.data.vertices]; c = sum(vs, Vector()) / len(vs)
    import numpy as np
    P = np.array([v - c for v in vs]); _, _, Vt = np.linalg.svd(P, full_matrices=False); n = Vector(Vt[2]).normalized()
    if n.y > 0: n = -n
    q = n.rotation_difference(Vector((0.12 * sx['L'], -1, 0)).normalized()); at = c + Vector((0, -0.06, 0))
    o.parent = None; o.matrix_world = Matrix.Translation(at) @ q.to_matrix().to_4x4() @ Matrix.Translation(-c) @ mw
    bpy.context.view_layer.update()
# the plate gauntlets came out flat grey: give them the steel the rest of the plate has
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith('ludo_plate_hands'):
        m = bpy.data.materials.new('doll_steel'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.16, 0.155, 0.15, 1); b.inputs['Metallic'].default_value = 0.85; b.inputs['Roughness'].default_value = 0.38
        o.data.materials.clear(); o.data.materials.append(m)
# ---- camera and light
for m in bpy.data.materials:
    if not m.node_tree: continue
    for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
        sp = b.inputs.get('Specular IOR Level')
        if sp: sp.default_value = min(sp.default_value, .15)
        if not b.inputs['Roughness'].is_linked: b.inputs['Roughness'].default_value = max(b.inputs['Roughness'].default_value, .4 if b.inputs['Metallic'].default_value > .5 else .65)
r = sc.render; r.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for dev in ('OPTIX', 'CUDA', 'HIP'):
        try: pr.compute_device_type = dev; break
        except Exception: pass
    pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('DOLL no GPU', e)
sc.cycles.use_denoising = True
r.resolution_x, r.resolution_y = 900, 1260; r.resolution_percentage = 100; r.film_transparent = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
for o in list(bpy.data.objects):
    if o.type in ('CAMERA', 'LIGHT'): bpy.data.objects.remove(o)
e = math.radians(6); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.6
cam.location = (0, -10 * math.cos(e), 0.98 + 10 * math.sin(e)); cam.rotation_euler = (math.radians(90) - e, 0, 0)
def sun(d, energy, col):
    l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(l); l.data.energy = energy; l.data.angle = math.radians(35); l.data.color = col
    l.rotation_euler = Vector(d).normalized().to_track_quat('-Z', 'Y').to_euler()
sun((0.55, 0.75, -0.65), 2.4, (1.0, 0.92, 0.80)); sun((-0.8, 0.6, -0.2), 0.8, (0.85, 0.88, 1.0)); sun((0.1, 0.95, -0.2), 0.9, (1.0, 0.95, 0.9))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.8, .72, .62, 1); bg.inputs[1].default_value = .5
def albedo_material(m):   # the same base colour, unlit
    a = m.copy(); nt = a.node_tree; out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not out or not b: return m
    em = nt.nodes.new('ShaderNodeEmission'); src = b.inputs['Base Color']
    if src.is_linked: nt.links.new(src.links[0].from_socket, em.inputs['Color'])
    else: em.inputs['Color'].default_value = src.default_value
    nt.links.new(em.outputs[0], out.inputs['Surface']); return a
ALB = {}
meshes = lambda: [o for o in bpy.data.objects if o.type == 'MESH']
def members(cols): return [o for n in cols for o in (bpy.data.collections[n].all_objects if n in bpy.data.collections else []) if o.type == 'MESH']
for L in JOB['layers']:
    for o in meshes(): o.hide_render = True; o.is_holdout = False
    for col in sc.collection.children_recursive: col.hide_render = False
    drop = L.get('drop', []); show = [o for o in members(L.get('show', [])) if not any(d in o.name for d in drop)]
    if L.get('weapon'): show.append(place(L['weapon'], L['wkind']))
    if L.get('shield'):
        for o in members(['shield']): face_shield(o)
    hold = [o for o in members(L.get('hold', [])) if o not in show]
    if not show: print('DOLL EMPTY', L['name']); continue
    for o in show + hold: o.hide_render = False
    if L.get('bare_body_under'):   # a whole-figure check: the body shows where the garment does not cover it, head included
        for o in members(['body']):
            for m in o.modifiers:
                if m.type == 'MASK': m.show_render = False
    for o in hold: o.is_holdout = True
    os.makedirs(L['out'], exist_ok=True)
    sc.cycles.samples = 40; r.filepath = os.path.join(L['out'], L['name'] + '.png'); bpy.ops.render.render(write_still=True)
    if L.get('albedo', True):
        swapped = []
        for o in show:
            for slot in o.material_slots:
                m = slot.material
                if m and m.use_nodes:
                    if m.name not in ALB: ALB[m.name] = albedo_material(m)
                    swapped.append((slot, m)); slot.material = ALB[m.name]
        sc.cycles.samples = 8; sc.cycles.use_denoising = False; r.filepath = os.path.join(L['out'], L['name'] + '_albedo.png'); bpy.ops.render.render(write_still=True)
        sc.cycles.use_denoising = True
        for slot, m in swapped: slot.material = m
    print('DOLL rendered', L['name'], flush=True)
