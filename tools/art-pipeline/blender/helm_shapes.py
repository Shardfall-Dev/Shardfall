"""Remodelled helmets (v2, owner request 2026-12-02: the Ludo helmets read as "a pot with no holes to look through").
Geometry first, no Ludo: each helmet is one rigid shell on the Head bone, built as a grid of rings around the head and
measured from the rig (head bone, skull extents, nose and eye height), so the same code fits the male and the female body.
Openings are cut out of the grid by rules on (angle around the head, height): the face opening, eye slits, spectacle
rings, sockets. Trim (brow bands, nasal bars, ridges, crosses) is the secondary material; breaths and teeth are dark fixed
paint. A Solidify rim gives the shell thickness and paints its inside and cut edges dark, so a slit reads as a black line
at 72 px. Front of the figure is -y.

    used by make_gear_piece.py:  --piece open_helm | norse_helm | bascinet | closed_helm | plate_helm | bone_helm | dragon_helm

Face visibility: in every helmet blend the body (the render's holdout) loses the head vertices the helmet covers. Open
helmets keep the face, so the face stays a holdout and the helmet sheet is transparent there (the outfit sheet's face shows
through). Closed helmets drop the whole head, so the slit shows the dark inside of the shell, not the skin under it."""
import bpy, bmesh, math
from mathutils import Vector

HELMS = ['open_helm', 'norse_helm', 'bascinet', 'closed_helm', 'plate_helm', 'bone_helm', 'dragon_helm']
CLOSED = {'closed_helm', 'plate_helm', 'bone_helm', 'dragon_helm'}
IRON = {'kind': 'metal', 'rgb': '#8a8d92', 'metallic': 0.75, 'roughness': 0.45, 'pattern': 'metal'}
IRON_TRIM = {'kind': 'metal', 'rgb': '#5b5e64', 'metallic': 0.75, 'roughness': 0.5}
DARK = {'kind': 'fixed', 'rgb': '#15110d', 'roughness': 1.0}
BONE = {'kind': 'fixed', 'ref': 'bone', 'rgb': '#e0d6bc', 'roughness': 0.75, 'pattern': 'bone'}       # EQ.FIXED.bone
BONE_OLD = {'kind': 'fixed', 'ref': 'bone', 'rgb': '#a8946e', 'roughness': 0.8, 'pattern': 'bone'}    # horn and brow: aged bone
DRAGON = {'kind': 'fixed', 'ref': 'dragonscale', 'rgb': '#9a2c24', 'roughness': 0.6, 'pattern': 'scale'}   # EQ.FIXED.dragonscale
DRAGON_DARK = {'kind': 'fixed', 'ref': 'dragonscale', 'rgb': '#5a1814', 'roughness': 0.6}
NCOL = 72                      # 5 degrees a column; column j is centred on j * 5 degrees (0 = straight ahead)
STEP = 0.004                   # wall rows every 4 mm (a slit is two rows, about one pixel at 72 px)


def measure(arm, body):
    mw = body.matrix_world; names = {g.index: g.name for g in body.vertex_groups}
    head = arm.matrix_world @ arm.data.bones['Head'].head_local
    pts = []
    for v in body.data.vertices:
        if v.groups and names.get(max(v.groups, key=lambda g: g.weight).group) == 'Head': pts.append(mw @ v.co)
    top = max(p.z for p in pts)
    sk = [p for p in pts if p.z > head.z + 0.11]
    xr = max(abs(p.x) for p in sk); yf = min(p.y for p in sk); yb = max(p.y for p in sk)
    ear = max(abs(p.x) for p in pts if head.z + 0.04 < p.z < head.z + 0.10)
    mid = [p for p in pts if abs(p.x) < 0.015 and head.z < p.z < head.z + 0.12]
    nose = min(mid, key=lambda p: p.y)
    M = {'head': head, 'top': top, 'nose_z': nose.z, 'nose_y': nose.y}
    M['eye_z'] = nose.z + 0.035; M['brow_z'] = M['eye_z'] + 0.026; M['chin_z'] = head.z - 0.045
    M['c'] = Vector((0.0, (yf + yb) / 2, head.z + 0.085))
    M['rx'] = max(xr + 0.014, min(ear + 0.006, xr + 0.02)); M['ryf'] = (M['c'].y - yf) + 0.014; M['ryb'] = (yb - M['c'].y) + 0.014
    M['rz'] = top - M['c'].z + 0.012; M['eye_x'] = 0.033
    M['pts'] = pts
    return M


def smooth(a, b, x): t = min(1.0, max(0.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def edge(th, front, side, back, a0=45.0, a1=95.0):
    """the lower edge of a shell at angle th (degrees, 0 = front): front value ahead, side value at the ears, back value behind"""
    a = abs(th)
    if a <= a0: return front
    if a <= a1: return front + (side - front) * smooth(a0, a1, a)
    return side + (back - side) * smooth(a1, 180.0, a)


def dome_profile(M, z_low, p=2.0, extra=0.0, nd=22, taper=0.0):
    """rows (z, factor) from z_low up to the apex: a straight wall up to the centre height, then a superellipse dome of
    exponent p (2 round, under 2 pointed). taper > 0 narrows the wall towards the bottom."""
    c = M['c']; rows = []; n = max(2, int(round((c.z - z_low) / STEP)))
    for i in range(n): z = z_low + (c.z - z_low) * i / n; rows.append((z, 1.0 - taper * (c.z - z) / 0.15))
    rz = M['rz'] + extra
    for i in range(nd):
        u = math.sin(0.5 * math.pi * i / nd); rows.append((c.z + rz * u, (1.0 - u ** p) ** (1.0 / p)))
    return rows, c.z + rz


def flat_profile(M, z_low, z_top, rise=0.022, nd=8):
    rows = []; n = max(2, int(round((z_top - z_low) / STEP)))
    for i in range(n + 1): rows.append((z_low + (z_top - z_low) * i / n, 1.0))
    for i in range(1, nd): a = 0.5 * math.pi * i / nd; rows.append((z_top + rise * math.sin(a), math.cos(a)))
    return rows, z_top + rise


def shell(M, rows, apex_z, rule, bulge=None, sq=2.0, rscale=(1.0, 1.0, 1.0)):
    """the grid of rings; rule(th, z, i, j) -> 'del' | 'R' | 'G' | 'D' for the face between rows i, i+1 and columns j, j+1.
    bulge(th, z) adds radius (face guards stand off the nose); sq > 2 squares the cross-section (great helm)."""
    c = M['c']; rx, ryf, ryb = M['rx'] * rscale[0], M['ryf'] * rscale[1], M['ryb'] * rscale[2]
    bm = bmesh.new(); grid = []
    for (z, f) in rows:
        ring = []
        for j in range(NCOL):
            th = math.radians((j - 0.5) * 360.0 / NCOL); s, co = math.sin(th), math.cos(th)
            if sq != 2.0: s, co = math.copysign(abs(s) ** (2 / sq), s), math.copysign(abs(co) ** (2 / sq), co)
            b = bulge(math.degrees(th), z) if bulge else 0.0
            ring.append(bm.verts.new((c.x + (rx * f + b * f) * s, c.y - ((ryf if co > 0 else ryb) * f + b * f) * co, z)))
        grid.append(ring)
    apex = bm.verts.new((c.x, c.y, apex_z)); kinds = {}
    for i in range(len(rows) - 1):
        for j in range(NCOL):
            th = j * 360.0 / NCOL; th = th - 360.0 if th > 180 else th; zc = (rows[i][0] + rows[i + 1][0]) / 2
            k = rule(th, zc, i, j)
            if k == 'del': continue
            f = bm.faces.new((grid[i][j], grid[i][(j + 1) % NCOL], grid[i + 1][(j + 1) % NCOL], grid[i + 1][j])); kinds[f] = k
    last = len(rows) - 1
    for j in range(NCOL):
        th = j * 360.0 / NCOL; th = th - 360.0 if th > 180 else th
        k = rule(th, (rows[last][0] + apex_z) / 2, last, j)
        if k != 'del': f = bm.faces.new((grid[last][j], grid[last][(j + 1) % NCOL], apex)); kinds[f] = k
    for f, k in kinds.items(): f.material_index = {'R': 0, 'G': 1, 'D': 4}[k]
    loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    out = sum((f.calc_center_median() - c).dot(f.normal) for f in bm.faces)
    if out < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def finish(name, bm, mats, thick=0.007, layer='head'):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob['sf_bone'] = 'Head'
    s = ob.modifiers.new('SF_Rim', 'SOLIDIFY'); s.thickness = thick; s.offset = 1.0; s.use_rim = True
    s.material_offset = 2; s.material_offset_rim = 2   # inside and cut edges: the dark slots (2, 3, 4)
    for c in list(ob.users_collection): c.objects.unlink(ob)
    bpy.data.collections[layer].objects.link(ob)
    return ob


def tube(name, mats, pts, radii, seg=8, layer='head'):
    """a tapering tube along pts (horns); closed at the root, pointed at the tip"""
    bm = bmesh.new(); rings = []
    for k, (p, r) in enumerate(zip(pts, radii)):
        d = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a)
        rings.append([bm.verts.new(p + (a * math.cos(2 * math.pi * s / seg) + b * math.sin(2 * math.pi * s / seg)) * r) for s in range(seg)])
    for k in range(len(rings) - 1):
        for s in range(seg): bm.faces.new((rings[k][s], rings[k][(s + 1) % seg], rings[k + 1][(s + 1) % seg], rings[k + 1][s]))
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob['sf_bone'] = 'Head'
    for c in list(ob.users_collection): c.objects.unlink(ob)
    bpy.data.collections[layer].objects.link(ob); return ob


def hide_head(body, M, covered):
    """drop the body's head vertices under the helmet from the holdout (hair poking through, and for closed helmets the face
    behind the slit): a vertex group and an inverted Mask modifier on the body, in this helmet blend only"""
    mw = body.matrix_world; names = {g.index: g.name for g in body.vertex_groups}; c = M['c']
    g = body.vertex_groups.get('sf_helm_hide') or body.vertex_groups.new(name='sf_helm_hide'); ids = []
    for v in body.data.vertices:
        if not v.groups or names.get(max(v.groups, key=lambda q: q.weight).group) not in ('Head', 'Neck'): continue
        p = mw @ v.co; th = math.degrees(math.atan2(p.x - c.x, -(p.y - c.y)))
        if covered(th, p.z, names.get(max(v.groups, key=lambda q: q.weight).group)): ids.append(v.index)
    g.add(ids, 1.0, 'REPLACE')
    mk = body.modifiers.new('SF_HelmHide', 'MASK'); mk.vertex_group = g.name; mk.invert_vertex_group = True
    i = body.modifiers.find('SF_HelmHide')
    if i > 0: body.modifiers.move(i, 0)
    return len(ids)


def build(piece, arm, body, mk):
    """mk(name, spec, channel) makes a material. Returns a short report string."""
    M = measure(arm, body); c, head = M['c'], M['head']
    ez, bz, nz, cz = M['eye_z'], M['brow_z'], M['nose_z'], M['chin_z']
    the = math.degrees(math.asin(min(0.9, M['eye_x'] / M['rx'])))      # eye column angle
    bone = piece in ('bone_helm', 'dragon_helm')
    if bone:
        P = DRAGON if piece == 'dragon_helm' else BONE; S = DRAGON_DARK if piece == 'dragon_helm' else BONE_OLD
        mats = [mk('%s_shell' % piece, P, 'R'), mk('%s_trim' % piece, S, 'G'), mk('helm_dark', DARK, 'B'), mk('helm_dark', DARK, 'B'), mk('helm_dark', DARK, 'B')]
    else:
        mats = [mk('%s_shell' % piece, IRON, 'R'), mk('%s_trim' % piece, IRON_TRIM, 'G'), mk('helm_dark', DARK, 'B'), mk('helm_dark', DARK, 'B'), mk('helm_dark', DARK, 'B')]
    ridge = lambda th, z: (abs(th) < 3 or abs(th) > 177) and z > c.z + 0.02
    extra = []

    if piece == 'open_helm':           # rounded skullcap, brow band and a long nasal; the whole face open
        E = lambda th: edge(th, bz + 0.004, head.z + 0.05, head.z + 0.035)

        def rule(th, z, i, j):
            e = E(th)
            if z < e: return 'G' if abs(th) < 7.5 and z > nz + 0.004 else 'del'
            if z < e + 0.016 or ridge(th, z): return 'G'
            return 'R'
        rows, apex = dome_profile(M, nz + 0.004)
        ob = finish('GEAR_open_helm', shell(M, rows, apex, rule, bulge=lambda th, z: 0.012 * max(0.0, math.cos(math.radians(th))) ** 6 * (1 - smooth(bz, bz + 0.03, z))), mats)
        covered = lambda th, z, d: d == 'Head' and z > E(th)
    elif piece == 'norse_helm':        # conical, with a spectacle guard (eye rings joined by the nasal)
        E = lambda th: edge(th, ez - 0.03, head.z + 0.045, head.z + 0.03, a0=48, a1=80)

        def eye(th, z): return ((abs(th) - the) / 10.5) ** 2 + ((z - ez) / 0.0155) ** 2

        def rule(th, z, i, j):
            e = E(th); q = eye(th, z)
            if q < 1.0: return 'del'
            if z < e: return 'G' if abs(th) < 7.5 and z > nz else 'del'
            if q < 1.9 or ridge(th, z) or (abs(th) > 50 and z < e + 0.014) or (abs(th) < 7.5 and z < bz): return 'G'
            return 'R'
        rows, apex = dome_profile(M, nz, p=1.5, extra=0.022)
        ob = finish('GEAR_norse_helm', shell(M, rows, apex, rule, bulge=lambda th, z: 0.014 * max(0.0, math.cos(math.radians(th))) ** 4 * (1 - smooth(bz, bz + 0.03, z))), mats)
        covered = lambda th, z, d: d == 'Head' and z > E(th) and eye(th, z) > 1.0
    elif piece == 'bascinet':          # tall pointed skull down to the jaw, open face, mail aventail (added by make_gear_piece)
        fo = lambda th: abs(th) < 64

        def rule(th, z, i, j):
            if fo(th) and z < bz: return 'del'
            if (fo(th) and z < bz + 0.014) or (64 <= abs(th) < 72 and z < bz + 0.014) or z < head.z + 0.012 or ridge(th, z): return 'G'
            return 'R'
        rows, apex = dome_profile(M, head.z - 0.004, p=1.7, extra=0.035)
        ob = finish('GEAR_bascinet', shell(M, rows, apex, rule), mats)
        covered = lambda th, z, d: d == 'Head' and not (fo(th) and z < bz) and z > head.z - 0.004
    elif piece in ('closed_helm', 'bone_helm', 'dragon_helm'):
        E = lambda th: edge(th, cz, head.z - 0.025, head.z - 0.015, a0=60, a1=100)
        guard = lambda th, z: (0.015 if bone else 0.014) * max(0.0, math.cos(math.radians(th))) ** 2 * (1 - smooth(bz - 0.01, bz + 0.02, z))
        if piece == 'closed_helm':     # face guard with one long eye slit under a brow plate, breaths on both cheeks, a ridge
            def rule(th, z, i, j):
                if z < E(th): return 'del'
                if abs(th) < 60 and abs(z - ez) < 0.008: return 'del'
                if abs(th) < 60 and ez - 0.013 < z <= ez - 0.008: return 'D'    # the slit's shadow: reads as one dark pixel row at 72 px
                if abs(th) < 62 and ez + 0.008 <= z < ez + 0.02: return 'G'
                if 14 < abs(th) < 46 and nz - 0.036 < z < nz and j % 2 == 0 and i % 4 < 2: return 'D'
                if abs(th) < 3 or z < E(th) + 0.012: return 'G'
                return 'R'
            rows, apex = dome_profile(M, cz)
        else:                          # a skull: sockets, nose cavity, teeth, brow ridge; horns (and a crest on the dragon)
            def sock(th, z): return ((abs(th) - the - 1) / 12.0) ** 2 + ((z - ez - 0.002) / 0.019) ** 2
            z0, z1 = nz - 0.006, ez - 0.016

            def rule(th, z, i, j):
                if z < E(th): return 'del'
                if sock(th, z) < 1.0: return 'del'
                if z0 < z < z1 and abs(th) < 7.0 - 4.5 * (z - z0) / (z1 - z0): return 'del'
                if abs(th) < 40 and nz - 0.036 < z < nz - 0.018: return 'D' if j % 2 == 0 else 'R'
                if (abs(th) < 55 and ez + 0.019 < z < ez + 0.031) or sock(th, z) < 1.5 or z < E(th) + 0.01: return 'G'
                return 'R'
            rows, apex = dome_profile(M, cz, extra=0.008)
        ob = finish('GEAR_' + piece, shell(M, rows, apex, rule, bulge=guard), mats)
        covered = lambda th, z, d: d == 'Head' or (d == 'Neck' and z > cz)
        if bone:                       # horns from the temples, out, up and a little forward: a horned crown at 72 px
            hm = [mats[1]]
            for sx in (1, -1):
                base = Vector((c.x + sx * M['rx'] * 0.92, c.y - 0.01, c.z + 0.045)); pts, rr = [], []
                for k in range(9):
                    t = k / 8.0; pts.append(base + Vector((sx * 0.08 * t ** 0.7, -0.035 * t * t, 0.10 * t ** 1.5))); rr.append(0.027 * (1 - t) ** 0.9 + 0.002)
                extra.append(tube('GEAR_%s_horn_%s' % (piece, 'L' if sx > 0 else 'R'), hm, pts, rr))
        if piece == 'dragon_helm':     # a serrated crest over the crown, front to back
            bm = bmesh.new(); prev = None; n = 28
            for k in range(n + 1):
                a = math.pi * (0.12 + 0.8 * k / n); R = M['ryf'] if a < math.pi / 2 else M['ryb']
                b0 = Vector((0.0, c.y - R * math.cos(a) * 0.98, c.z + (M['rz'] + 0.008) * math.sin(a) * 0.98))
                h = 0.045 * math.sin(a) ** 0.7 * (0.55 + 0.45 * abs(math.sin(5 * a)))
                nrm = Vector((0.0, -math.cos(a) * M['rz'] / R, math.sin(a))).normalized()
                v0, v1 = bm.verts.new(b0), bm.verts.new(b0 + nrm * h)
                if prev: bm.faces.new((prev[0], v0, v1, prev[1]))
                prev = (v0, v1)
            cr = finish('GEAR_dragon_helm_crest', bm, [mats[1], mats[1], mats[2], mats[3], mats[4]], thick=0.006)
            cr.modifiers['SF_Rim'].offset = 0.0; cr.modifiers['SF_Rim'].material_offset = 0; cr.modifiers['SF_Rim'].material_offset_rim = 0; extra.append(cr)
    elif piece == 'plate_helm':        # great helm: flat-topped cylinder to the chin, two eye slits split by a cross, vertical breaths
        zl = head.z - 0.055; zt = M['top'] + 0.012

        def rule(th, z, i, j):
            if 7 <= abs(th) < 58 and abs(z - ez) < 0.007: return 'del'
            if 7 <= abs(th) < 58 and ez - 0.012 < z <= ez - 0.007: return 'D'
            if abs(th) < 7 and z < ez + 0.006: return 'G'
            if abs(th) < 60 and ez + 0.006 <= z < ez + 0.018: return 'G'
            if 16 < abs(th) < 44 and zl + 0.012 < z < nz - 0.008 and j % 2 == 0: return 'D'
            if z < zl + 0.012 or zt - 0.012 < z < zt + 0.001 or ridge(th, z): return 'G'
            return 'R'
        rows, apex = flat_profile(M, zl, zt)
        ob = finish('GEAR_plate_helm', shell(M, rows, apex, rule, sq=2.6, rscale=(1.04, 1.08, 1.0)), mats)
        covered = lambda th, z, d: d == 'Head' or (d == 'Neck' and z > zl)
    else:
        raise SystemExit('helm_shapes: unknown helmet %s' % piece)
    n = hide_head(body, M, covered)
    return 'shell %d faces, %d extra parts, %d head vertices hidden from the holdout, eye %.3f nose %.3f, radii %.3f/%.3f/%.3f/%.3f' % (
        len(ob.data.polygons), len(extra), n, ez - head.z, nz - head.z, M['rx'], M['ryf'], M['ryb'], M['rz'])
