"""Paper doll v2: put a HERO3D blend into the classic doll stance and render layers of it.
    blender -b <layer.blend> -P tools/art-pipeline/blender/doll_pose.py -- <job.json>
job: {"body": "male"|"female", "layers": [{"name": "piece_plate_chest", "out": dir, "show": [collections], "hold": [collections],
      "drop": [mesh name parts], "weapon": weapon.blend, "wkind": "blade"|"pole"|"axe"|"bow"|"bowleft"|"crossbow", "shield": true}]}
Each layer gives <name>.png (lit) and <name>_albedo.png (flat base colour, from which render_paperdoll_v2.py cuts the metal, cloth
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
def trim_cuff_tails():   # the chain cuffs carry a ragged tail hanging below the wrist that drags the fist 40 px off the approved body
    import bmesh
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.endswith('_cuffs') or o.data.get('sf_trim'): continue
        mw = o.matrix_world; bm = bmesh.new(); bm.from_mesh(o.data)
        kill = [v for v in bm.verts if (mw @ v.co).z < float(os.environ.get('DOLL_CUFFZ', '0.955'))]
        if kill: bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(o.data); print('DOLL cuff tail removed', o.name, len(kill))
        o.data['sf_trim'] = 1; bm.free()
trim_cuff_tails()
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
    slit_m = bpy.data.materials.new('dr_slit'); slit_m.use_nodes = True; slit_m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.01, 0.008, 0.008, 1); me.materials.append(slit_m)
    bm = bmesh.new(); bm.from_mesh(me); NX, NZ = 28, 24; inv = mw.inverted(); grid = []; idx = len(me.materials) - 1
    def front(gx, gz):
        c = [p.y for p in ws if abs(p.x - gx) < 0.012 and abs(p.z - gz) < 0.02]
        return min(c) if c else None
    for j in range(NZ + 1):
        row = []
        for i in range(NX + 1):
            gx = xc + (i / NX * 2 - 1) * hw * 0.93; gz = zlo + (zhi - zlo) * j / NZ; y = front(gx, gz)
            if y is None: y = front(xc, gz) or min(p.y for p in ws)
            u = i / NX * 2 - 1; v = j / NZ
            brow = -0.019 * math.exp(-((v - 0.71) / 0.07) ** 2) * (1 - 0.5 * abs(u) ** 2)           # the brow ridge
            cheek = -0.015 * max(0.0, abs(u) - 0.45) / 0.55 * max(0.0, 0.62 - v) / 0.62 * 2.0           # cheek guards standing out at the sides, low
            nose = -0.007 * math.exp(-(u / 0.11) ** 2) * (1 if v < 0.5 else 0)                          # a nose ridge under the slit
            in_slit = 0.505 < v < 0.625 and abs(u) < 0.8
            slit = 0.014 if in_slit else brow + cheek + nose - 0.0035
            row.append(bm.verts.new(inv @ Vector((gx, y + slit, gz))))
        grid.append(row)
    for j in range(NZ):
        for i in range(NX):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])); f.material_index = (idx if (0.505 <= (j + 0.5) / NZ <= 0.625 and abs((i + 0.5) / NX * 2 - 1) < 0.8) else 0); f.smooth = True
    # a low crest ridge along the top: front to back at x = centre, riding the helm's own top surface
    def top(y):
        c = [p.z for p in ws if abs(p.x - xc) < 0.014 and abs(p.y - y) < 0.012]
        return max(c) if c else None
    ys = sorted(set(round(p.y, 3) for p in ws)); y0, y1 = ys[0] + 0.02, ys[-1] - 0.03; NY = 18; prev = None
    for k in range(NY + 1):
        y = y0 + (y1 - y0) * k / NY; zt = top(y)
        if zt is None: prev = None; continue
        hgt = 0.011 * math.sin(math.pi * k / NY) ** 0.6
        pts = [bm.verts.new(inv @ Vector((xc + dx, y, zt + dz))) for dx, dz in ((-0.016, -0.004), (0.0, hgt), (0.016, -0.004))]
        if prev:
            for a in range(2):
                f = bm.faces.new((prev[a], prev[a + 1], pts[a + 1], pts[a])); f.material_index = 0; f.smooth = True
        prev = pts
    bm.to_mesh(me); bm.free(); me['sf_closed'] = 1
close_dragon_face()
def dragon_scales(m):   # the suit's red scales: a Voronoi scale pattern in object space, each scale a little different, dark edging between them
    nt = m.node_tree; N = nt.nodes; Lk = nt.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    for l in list(b.inputs['Base Color'].links): Lk.remove(l)
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (17, 17, 17)
    vo = N.new('ShaderNodeTexVoronoi'); vo.feature = 'F1'; vo.inputs['Randomness'].default_value = 0.85
    ve = N.new('ShaderNodeTexVoronoi'); ve.feature = 'DISTANCE_TO_EDGE'; ve.inputs['Randomness'].default_value = 0.85
    Lk.new(tc.outputs['Object'], mp.inputs['Vector']); Lk.new(mp.outputs['Vector'], vo.inputs['Vector']); Lk.new(mp.outputs['Vector'], ve.inputs['Vector'])
    var = N.new('ShaderNodeMapRange'); var.inputs['To Min'].default_value = 0.55; var.inputs['To Max'].default_value = 1.35; Lk.new(vo.outputs['Color'], var.inputs['Value'])
    edge = N.new('ShaderNodeMapRange'); edge.inputs['From Min'].default_value = 0.0; edge.inputs['From Max'].default_value = 0.09; edge.inputs['To Min'].default_value = 0.12; edge.inputs['To Max'].default_value = 1.0; edge.clamp = True
    Lk.new(ve.outputs['Distance'], edge.inputs['Value'])
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; Lk.new(var.outputs['Result'], mul.inputs[0]); Lk.new(edge.outputs['Result'], mul.inputs[1])
    col = N.new('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1.0
    col.inputs[6].default_value = (DR[0] * 0.95, DR[1] * 0.8, DR[2] * 0.8, 1)
    cr = N.new('ShaderNodeCombineColor')
    for k in range(3): Lk.new(mul.outputs['Value'], cr.inputs[k])
    Lk.new(cr.outputs['Color'], col.inputs[7]); Lk.new(col.outputs['Result'], b.inputs['Base Color'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6; bump.inputs['Distance'].default_value = 0.003
    Lk.new(edge.outputs['Result'], bump.inputs['Height']); Lk.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Metallic'].default_value = .2; b.inputs['Roughness'].default_value = .5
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
        if 'dragon' in m.name: dragon_scales(m)

# the chain coif is a ragged open hood that left the face bare: inflate it and add mail bands that follow the head over the forehead and down the cheeks
def thicken_coif():
    import bmesh
    o = bpy.data.objects.get('GEAR_chain_coif'); body_o = bpy.data.objects.get('geometry_0')
    if not o or not body_o or o.data.get('sf_thick'): return
    me = o.data; mw = o.matrix_world; inv = mw.inverted(); bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    for v in bm.verts: v.co += v.normal * 0.010                                              # thicker mail all round
    dg = bpy.context.evaluated_depsgraph_get(); ibw = body_o.matrix_world.inverted(); idx = 0
    def skin(gx, gz):
        ok, loc, nrm, fi = body_o.ray_cast(ibw @ Vector((gx, -1.0, gz)), (ibw.to_3x3() @ Vector((0, 1, 0))).normalized(), depsgraph=dg)
        return (body_o.matrix_world @ loc).y if ok else None
    def band(xs, zs):
        rows = []
        for z in zs:
            row = []
            for x in xs:
                y = skin(x, z)
                if y is None: y = skin(0.0, z) or 0.0
                row.append(bm.verts.new(inv @ Vector((x, y - 0.014, z))))
            rows.append(row)
        for j in range(len(zs) - 1):
            for i in range(len(xs) - 1):
                f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])); f.material_index = 0; f.smooth = True
    L = lambda a, b, n: [a + (b - a) * k / n for k in range(n + 1)]
    bw = body_o.matrix_world; top = max((bw @ v.co).z for v in body_o.data.vertices if abs((bw @ v.co).x) < 0.04 and (bw @ v.co).z > 1.5 and abs((bw @ v.co).y - 0.04) < 0.1)   # the crown of this head
    band(L(-0.088, 0.088, 14), L(top - 0.092, top - 0.035, 5))                               # forehead band, down to the brows
    for sd in (-1, 1):
        band([sd * x for x in L(0.048, 0.092, 5)], L(top - 0.30, top - 0.15, 9))             # cheek bands, down to the jaw
    bm.to_mesh(me); bm.free(); me['sf_thick'] = 1
thicken_coif()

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

# any set's sleeves, pauldrons and upper-arm plates can stand wider than the body's arm (the female sets run +18 % to +35 % in the shoulder
# rows; the gate allows +15 %): pull each arm piece in toward the shoulder, from nothing at the elbow (z 1.0) to the full amount by z 1.3,
# so that its widest point in the shoulder rows (z 1.27..1.41) is no more than DOLL_ARMLIM (default 1.05) times the body's. A piece already inside is untouched.
def fit_arms_to_gate(ratio=float(os.environ.get('DOLL_ARMLIM', '1.05'))):
    body = bpy.data.objects.get('geometry_0')
    if not body: return
    bw = body.matrix_world; band = lambda p: 1.27 <= p.z <= 1.41
    lim = max(abs((bw @ v.co).x) for v in body.data.vertices if band(bw @ v.co)) * ratio; X0 = 0.2
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.data.get('sf_armfit') or not any(t in o.name.lower() for t in ('arms', 'upperarm', 'pauldron', 'cuffs')): continue
        mw = o.matrix_world; inv = mw.inverted(); P = [mw @ v.co for v in o.data.vertices]; K = {}
        for sd in (-1, 1):
            m = max([abs(p.x) for p in P if band(p) and p.x * sd > 0] or [0])
            K[sd] = min(1.0, (lim - X0) / (m - X0)) if m > lim else 1.0
        if K[-1] == 1.0 and K[1] == 1.0: o.data['sf_armfit'] = 1; continue
        for v, p in zip(o.data.vertices, P):
            sd = 1 if p.x > 0 else -1
            if abs(p.x) <= X0 or p.z <= 1.0: continue
            t = min(1.0, (p.z - 1.0) / 0.3); w = t * t * (3 - 2 * t)
            v.co = inv @ type(p)((X0 * sd + (p.x - X0 * sd) * (1 - w * (1 - K[sd])), p.y, p.z))
        o.data['sf_armfit'] = 1; print('fit_arms_to_gate', o.name, {k: round(v, 3) for k, v in K.items()})
fit_arms_to_gate()
def shrink_scale_pauldrons(k=float(os.environ.get('DOLL_SCALEPAULD', '0.8'))):
    # bone and dragon pauldrons are round caps that fill the gap between torso and arm (the silhouette counts it): scale them down about the shoulder joint
    from mathutils import Vector
    for o in bpy.data.objects:
        if o.type != 'MESH' or 'pauldron' not in o.name.lower() or not o.name.startswith('SCALE_') or o.data.get('sf_pauld2'): continue
        mw = o.matrix_world; inv = mw.inverted(); sd = 1 if o.name.startswith('SCALE_L') else -1; c = Vector((0.2 * sd, 0.0, 1.36))
        for v in o.data.vertices: v.co = inv @ (c + (mw @ v.co - c) * k)
        o.data['sf_pauld2'] = 1; print('shrink_scale_pauldrons', o.name)
shrink_scale_pauldrons()
def shrink_scale_vambraces(k=float(os.environ.get('DOLL_SCALEVAMB', '0.8'))):
    # the bone and dragon forearm plates stand about 20 % thicker than the arm they cover: scale each about its own centre
    from mathutils import Vector
    for o in bpy.data.objects:
        if o.type != 'MESH' or not any(t in o.name.lower() for t in ('vambrace', 'upperarm')) or not o.name.startswith('SCALE_') or o.data.get('sf_vamb'): continue
        mw = o.matrix_world; inv = mw.inverted(); P = [mw @ v.co for v in o.data.vertices]; c = sum(P, Vector()) / len(P)
        sd = 1 if c.x > 0 else -1
        for v, p in zip(o.data.vertices, P): v.co = inv @ (c + (p - c) * k - Vector((sd * float(os.environ.get('DOLL_VAMBIN', '0.035')), 0.0, 0.0)))   # and inward: the arm below is thinner
        o.data['sf_vamb'] = 1; print('shrink_scale_vambraces', o.name)
shrink_scale_vambraces()
def pull_scale_knuckles(d=float(os.environ.get('DOLL_KNUCKIN', '0.022'))):
    # the bone and dragon knuckle plates stand out past the fist of the bare body (the gate allows 8 px): move them in toward the wrist
    from mathutils import Vector
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith('SCALE_') or not any(t in o.name for t in ('_hand', '_knuckles')) or o.data.get('sf_knuck'): continue
        mw = o.matrix_world; inv = mw.inverted(); sd = 1 if o.name.startswith('SCALE_L') else -1
        for v in o.data.vertices: v.co = inv @ (mw @ v.co - Vector((sd * d, 0.0, 0.0)))
        o.data['sf_knuck'] = 1; print('pull_scale_knuckles', o.name)
pull_scale_knuckles()
# ---- jewellery (original, procedural): ring on the left ring finger, bracelet on the left wrist, necklace with a gem pendant.
# Built in the rest pose and parented to bones, so they follow the stance; each is its own collection (jewel_ring, jewel_bracelet, jewel_necklace).
import bmesh as _bm
def _metal(name, col, metal, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = col; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; return m
def _tube(bm, pts, r, seg=7, closed=False, mat=0):
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n] - pts[i - 1]) if closed or 0 < i < n - 1 else (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
        t = t.normalized(); ref = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0)); u = t.cross(ref).normalized(); v = t.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    for i in range(n if closed else n - 1):
        A, B = rings[i], rings[(i + 1) % n]
        for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k])).material_index = mat
def _make(name, bone, build, mats):
    me = bpy.data.meshes.new(name); bm = _bm.new(); build(bm); bm.normal_update(); bm.to_mesh(me); bm.free()
    for f in me.polygons: f.use_smooth = True
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); col = bpy.data.collections.new('jewel_' + name); sc.collection.children.link(col); col.objects.link(o)
    want = o.matrix_world.copy(); o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bone; bpy.context.view_layer.update()
    o.matrix_world = want; return o
if any(L.get('jewel') for L in JOB['layers']):
    metal = _metal('jw_metal', (0.74, 0.74, 0.77, 1), 0.9, 0.3); gem = _metal('jw_gem', (0.08, 0.22, 0.62, 1), 0.1, 0.18)
    Wb = lambda b: arm.matrix_world @ arm.data.bones[b].head_local
    # ring: a plain band round the proximal phalanx of the left ring finger
    f0, f1 = Wb('bone_19'), Wb('bone_20'); c = f0.lerp(f1, 0.4); axd = (f1 - f0).normalized()
    def ring_b(bm):
        pts = []
        ref = Vector((0, 1, 0)); u = axd.cross(ref).normalized(); v = axd.cross(u).normalized()
        pts = [c + (u * math.cos(2 * math.pi * k / 20) + v * math.sin(2 * math.pi * k / 20)) * 0.0125 for k in range(20)]
        _tube(bm, pts, 0.0048, 7, True)
        bm_c = bm.verts.new(c + v * 0.0125)   # a tiny bezel
        for e in bm.edges: pass
    _make('ring', 'bone_19', ring_b, [metal])
    # bracelet: a wide band on the left forearm just above the wrist
    wr, el = Wb('L_Wrist'), Wb('L_Elbow'); fa = (el - wr).normalized(); cb = wr + fa * 0.052
    def brace_b(bm):
        ref = Vector((0, 1, 0)); u = fa.cross(ref).normalized(); v = fa.cross(u).normalized(); rings = []
        for h in (-0.014, -0.007, 0.007, 0.014):
            rings.append([bm.verts.new(cb + fa * h + (u * math.cos(2 * math.pi * k / 28) + v * math.sin(2 * math.pi * k / 28)) * (0.0425 + (0.003 if abs(h) < 0.01 else 0.0))) for k in range(28)])
        for i in range(3):
            for k in range(28): bm.faces.new((rings[i][k], rings[i][(k + 1) % 28], rings[i + 1][(k + 1) % 28], rings[i + 1][k]))
    _make('bracelet', 'L_Elbow', brace_b, [metal])
    # necklace: a fine chain round the neck base, dipping to a gem on the chest
    nk = Wb('Neck'); path = []
    for k in range(48):
        th = 2 * math.pi * k / 48; fr = max(0.0, math.cos(th))
        path.append(Vector((0.07 * math.sin(th), nk.y - (0.125 + 0.06 * fr ** 1.5) * math.cos(th), nk.z - 0.004 - 0.018 * abs(math.sin(th)) - 0.12 * fr ** 2.2)))
    body_o = bpy.data.objects.get('geometry_0')
    if body_o:   # lay the chain on the skin: from the front, every point rests 7 mm off the surface (rest pose)
        dg = bpy.context.evaluated_depsgraph_get()
        for i, p_ in enumerate(path):
            if p_.y < nk.y - 0.01:
                inv_b = body_o.matrix_world.inverted(); o_l = inv_b @ Vector((p_.x, -1.0, p_.z)); d_l = (inv_b.to_3x3() @ Vector((0, 1, 0))).normalized()
                ok, loc, nrm, fi = body_o.ray_cast(o_l, d_l, depsgraph=dg)
                if ok: path[i] = Vector((p_.x, (body_o.matrix_world @ loc).y - 0.007, p_.z))
    def neck_b(bm):
        _tube(bm, path, 0.0032, 6, True)
        g = path[0]; r = 0.0125
        for i in range(8 + 1):
            pass
        res = _bm.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r, matrix=Matrix.Translation(g + Vector((0, -0.014, -0.014))))
        for f in bm.faces:
            if all((v.co - (g + Vector((0, -0.014, -0.014)))).length < r * 1.05 for v in f.verts): f.material_index = 1
    _make('necklace', 'Spine3', neck_b, [metal, gem])
    for cn in ('ring', 'bracelet', 'necklace'): pass
# ---- cloak (original, procedural): a plain draped cape behind the body with a collar; the sculpted cloak outfit is a whole suit and cannot be split
if any(L.get('cape') for L in JOB['layers']):
    cloth = _metal('cape_cloth', (0.20, 0.14, 0.05, 1), 0.0, 0.85)
    def cape_b(bm):
        NU, NV = 40, 36; rows = []
        for j in range(NV + 1):
            v = j / NV; row = []
            hw = 0.27 + 0.2 * v ** 1.1
            for i in range(NU + 1):
                u = i / NU * 2 - 1
                fold = 0.016 * math.sin(u * math.pi * 3.5 + v * 1.5) * (0.25 + v) + 0.004 * math.sin(u * 17 + v * 3)
                row.append(bm.verts.new(Vector((u * hw, 0.150 + 0.06 * v + fold - 0.05 * abs(u) ** 2 * (1 - v) + 0.02 * (1 - abs(u)) * (1 - v) * 0, 1.465 - 1.02 * v + 0.012 * math.sin(u * 9) * v))))
            rows.append(row)
        for j in range(NV):
            for i in range(NU): bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
        # shoulder mantle: from the back panel's top over the shoulders to the collarbone, then the collar ring round the neck
        nk = Vector((0, 0.042, 1.47)); pts = [nk + Vector((0.115 * math.sin(2 * math.pi * k / 28), 0.045 * math.cos(2 * math.pi * k / 28), 0)) for k in range(28)]
        _tube(bm, pts, 0.03, 8, True)
        for sx in (-1, 1):
            arc = [Vector((sx * (0.10 + 0.11 * t), 0.15 - 0.17 * t * 0.55, 1.485 - 0.04 * t - 0.025 * t * t)) for t in [k / 8 for k in range(9)]]
            for off in (-0.02, 0.0, 0.02): pass
    _make('cape', 'Spine3', cape_b, [cloth])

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
    # the face is the side away from the arm that carries it (the other side is the grip): that side goes to the viewer
    mid = (W('L_Elbow') + W('L_Wrist')) / 2
    if n.dot(c - mid) < 0: n = -n
    q = n.rotation_difference(Vector((0.12 * sx['L'], -1, 0)).normalized()); at = Vector((c.x, min(c.y, palm('L').y) - 0.13, c.z))   # in front of the hand, which is behind the board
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
