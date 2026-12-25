"""Build one outfit of the stage 1 armor families on a copy of the Hero master .blend (Blender 4.2+, run on 5.3).

    blender -b work/hero_male.blend -P tools/art-pipeline/blender/make_armor_set.py -- \
        --sets tools/art-pipeline/configs/armor_sets_v1.json --outfit poc_walk \
        --out work/armor/poc_walk.blend --render-config work/armor/poc_walk.json [--report work/armor/poc_walk_pieces.json]

Every piece of the outfit (configs/armor_sets_v1.json "outfits") goes into the layer collection of its game slot, so
tools/sprites3d/sf_render.py renders each one on its own transparent canvas with its own R/G/B mask.

  skinned pieces (bend with the body: clothes, leather, mail, plate shells)
      Cut out of a copy of the body mesh by region (dominant bone + height levels measured on this rig), so they carry the
      body's own vertex groups and deform with exactly the skin's weights: no transfer error, no drift between layers, and
      any clip that drives the body drives the armour. Stack: Displace (offset off the skin) -> Displace on "sf_flare"
      (hems and skirts stand away from the legs) -> Solidify (cut edges get a rim instead of showing the inside) ->
      Armature. "stiffen" blends the weights of skirts and cloaks towards one torso bone so they swing less with the legs.
  rigid pieces (follow one bone: helmets, weapons, shields, pauldrons, knee cops)
      Ludo item GLBs (already paid for, stage 2) or simple shapes, placed in the rest pose with the custom property
      sf_bone; sf_render.py parents them to that bone. A Ludo item has one baked texture, so its faces are split into mask
      channels by the colour of that texture (hue / saturation / value rules in the config).

Masks: each part's material carries sf = primary / secondary / fixed (R / G / B), as docs/art/ARMOR_BIBLE.md assigns them.
Materials are the neutral references (iron, regular hide, undyed linen, pine) so the game can recolour by ratio.
The master is opened read-only and never saved over. Also writes the sf_render config for exactly the layers built."""
import bpy, bmesh, colorsys, json, math, os, sys
from mathutils import Vector, Matrix

KEY = ['Pelvis', 'Spine1', 'Spine2', 'Spine3', 'Neck', 'Head', 'L_Collar', 'L_Shoulder', 'L_Elbow', 'L_Wrist', 'R_Collar', 'R_Shoulder',
       'R_Elbow', 'R_Wrist', 'L_Hip', 'L_Knee', 'L_Ankle', 'L_Foot', 'R_Hip', 'R_Knee', 'R_Ankle', 'R_Foot']
CORE = {'Pelvis', 'Spine1', 'Spine2', 'Spine3', 'L_Collar', 'R_Collar'}
ARM_U = {'Shoulder': 0.0, 'Elbow': 0.5}          # arm parameter u: upper arm 0..0.5, forearm 0.5..1
CH = {'R': 'primary', 'G': 'secondary', 'B': 'fixed'}
ROOT = None


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'sets': None, 'outfit': None, 'out': None, 'render_config': None, 'report': None, 'prune': 0.01, 'template': None}
    for i in range(0, len(a), 2):
        k = a[i].lstrip('-').replace('-', '_'); o[k] = float(a[i + 1]) if k == 'prune' else a[i + 1]
    if not (o['sets'] and o['outfit'] and o['out']): raise SystemExit('make_armor_set: --sets, --outfit and --out are required')
    if os.path.abspath(o['out']) == os.path.abspath(bpy.data.filepath): raise SystemExit('make_armor_set: refusing to overwrite the master')
    return o


def hex_lin(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ---------------------------------------------------------------- materials (neutral references + surface pattern)
def make_material(name, spec, ch):
    key = 'ARM_%s_%s' % (name, ch)
    m = bpy.data.materials.get(key)
    if m: return m
    m = bpy.data.materials.new(key); m.use_nodes = True; nt = m.node_tree
    b = nt.nodes.get('Principled BSDF'); base = hex_lin(spec['rgb'])
    b.inputs['Roughness'].default_value = spec.get('roughness', 0.8); b.inputs['Metallic'].default_value = spec.get('metallic', 0.0)
    pat = spec.get('pattern')
    # value-only patterns (they darken, never shift hue, so the ratio recolour stays exact). At 72 px a figure is
    # 2.5 cm per pixel: the patterns are read as texture and banding, not as single rings or stitches.
    if pat in ('mail', 'lames', 'leather', 'cloth', 'metal', 'bone', 'scale'):
        tc = nt.nodes.new('ShaderNodeTexCoord'); mix = nt.nodes.new('ShaderNodeVectorMath'); mix.operation = 'MULTIPLY'
        mix.inputs[0].default_value = base     # base colour x pattern (a vector multiply works on every Blender 4.2+)
        if pat == 'lames':        # horizontal plate bands about 5 cm apart, a dark line at each overlap
            w = nt.nodes.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'Z'; w.inputs['Scale'].default_value = 3.6
            w.inputs['Distortion'].default_value = 0.0; ramp = nt.nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (0.55, 0.55, 0.55, 1)
            ramp.color_ramp.elements[1].position = 0.18; ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
            nt.links.new(tc.outputs['Object'], w.inputs['Vector']); nt.links.new(w.outputs['Fac'], ramp.inputs['Fac']); src = ramp.outputs['Color']
        elif pat == 'mail':       # dense ring texture: fine brick pattern + noise, mid-grey average
            br = nt.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 60.0; br.inputs['Mortar Size'].default_value = 0.035
            br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (0.82, 0.82, 0.82, 1); br.inputs['Mortar'].default_value = (0.45, 0.45, 0.45, 1)
            nt.links.new(tc.outputs['Object'], br.inputs['Vector']); src = br.outputs['Color']
        elif pat == 'scale':      # dragon scale: small Voronoi cells, dark at the cell edges (about 1.5 cm scales)
            vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 70.0; ramp = nt.nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
            ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (0.5, 0.5, 0.5, 1)
            nt.links.new(tc.outputs['Object'], vo.inputs['Vector']); nt.links.new(vo.outputs['Distance'], ramp.inputs['Fac']); src = ramp.outputs['Color']
        else:                     # leather grain / cloth weave / hammered metal / aged bone: soft noise
            nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = {'leather': 28.0, 'cloth': 55.0, 'metal': 16.0, 'bone': 22.0}[pat]
            nz.inputs['Detail'].default_value = 4.0; ramp = nt.nodes.new('ShaderNodeValToRGB')
            lo = {'leather': 0.72, 'cloth': 0.86, 'metal': 0.8, 'bone': 0.8}[pat]
            ramp.color_ramp.elements[0].color = (lo, lo, lo, 1); ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
            nt.links.new(tc.outputs['Object'], nz.inputs['Vector']); nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac']); src = ramp.outputs['Color']
        nt.links.new(src, mix.inputs[1]); nt.links.new(mix.outputs[0], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*base, 1)
    m['sf'] = CH[ch]; m['sf_kind'] = spec['kind']; m['sf_ref'] = spec.get('ref', '')
    return m


def link(ob, layer):
    for c in list(ob.users_collection): c.objects.unlink(ob)
    if layer not in bpy.data.collections: raise SystemExit('make_armor_set: the master has no layer collection "%s"' % layer)
    bpy.data.collections[layer].objects.link(ob)


# ---------------------------------------------------------------- the rig, measured in the rest pose
class Rig:
    def __init__(self, arm, body):
        self.arm, self.body = arm, body; mw = arm.matrix_world
        self.head = {b.name: mw @ b.head_local for b in arm.data.bones}; self.tail = {b.name: mw @ b.tail_local for b in arm.data.bones}
        self.seg = {}
        for b in arm.data.bones:
            x = b
            while x and x.name not in KEY: x = x.parent
            self.seg[b.name] = x.name if x else None
        H, T = self.head, self.tail
        top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
        self.cy = H['Pelvis'].y; self.cx = H['Pelvis'].x
        self.hh = top - H['Head'].z
        knee = (H['L_Knee'].z + H['R_Knee'].z) / 2; ankle = (H['L_Ankle'].z + H['R_Ankle'].z) / 2; hip = (H['L_Hip'].z + H['R_Hip'].z) / 2
        self.levels = {'top': top + 1.0, 'neck': H['Neck'].z + 0.03, 'chest': H['Spine3'].z, 'waist': H['Spine1'].z,
                       'hip': hip - 0.04, 'thigh': (hip + knee) / 2 - 0.02, 'knee': knee, 'calf': ankle + 0.72 * (knee - ankle),
                       'ankle': ankle + 0.035, 'bottom': -1.0}

    def lv(self, v): return v if isinstance(v, (int, float)) else self.levels[v]

    # glTF imports give bones made-up tails (the file stores joints, not bones), so a limb segment runs from its joint to
    # the next joint down the limb, never to the Blender tail (first run, 2026-11-28: sleeves and gloves came out empty)
    NEXT = {'Shoulder': 'Elbow', 'Elbow': 'Wrist', 'Hip': 'Knee', 'Knee': 'Ankle', 'Ankle': 'Foot', 'Collar': 'Shoulder'}

    def end(self, bone):
        if bone[1] == '_' and bone[2:] in self.NEXT: return self.head[bone[:2] + self.NEXT[bone[2:]]]
        if bone.endswith('_Wrist'):     # the hand: towards the mean of the finger joints
            kids = [b.head_local for b in self.arm.data.bones[bone].children_recursive]
            if kids: return self.arm.matrix_world @ (sum(kids, Vector()) / len(kids))
        return self.tail[bone]

    def t(self, bone, p):
        h, tl = self.head[bone], self.end(bone); d = tl - h
        return max(0.0, min(1.0, (p - h).dot(d) / max(d.length_squared, 1e-9)))


def info(rig, p, dom):
    """(segment, side, limb, t along the segment bone, arm parameter u) for a rest-pose vertex"""
    seg = rig.seg.get(dom) if dom else None
    if not seg: return None, None, None, 0.0, 0.0
    side = seg[0] if seg[1] == '_' else None; limb = seg[2:] if side else seg
    t = rig.t(seg, p) if limb not in ('Wrist',) else 1.0
    u = ARM_U[limb] + 0.5 * t if limb in ARM_U else (1.0 if limb == 'Wrist' else 0.0)
    return seg, side, limb, t, u


def region_keep(rig, P):
    """vertex predicate keep(p, seg, side, limb, t, u) for a piece definition"""
    L = rig.lv; r = P['region']; H = rig.head
    if r == 'torso':
        top, bot = L(P.get('top', 'neck')), L(P.get('bottom', 'hip')); sl = P.get('sleeves', 'none')
        def k(p, seg, side, limb, t, u):
            if limb in ('Shoulder', 'Elbow', 'Wrist'):
                return {'none': False, 'cap': limb == 'Shoulder' and t < 0.28, 'elbow': u < 0.56, 'long': u < 0.97}[sl]
            if seg in CORE or limb == 'Hip' or (seg == 'Neck'): return bot < p.z < top
            return False
        return k
    if r == 'legs':
        top, bot = L(P.get('top', 'waist')), L(P.get('bottom', 'ankle'))
        return lambda p, seg, side, limb, t, u: (seg in ('Pelvis', 'Spine1') or limb in ('Hip', 'Knee', 'Ankle')) and bot < p.z < top
    if r == 'feet':
        top = L(P.get('top', 'ankle'))
        return lambda p, seg, side, limb, t, u: limb in ('Knee', 'Ankle', 'Foot') and p.z < top
    if r == 'hands':
        cuff = P.get('cuff', 0.9)
        return lambda p, seg, side, limb, t, u: limb == 'Wrist' or (limb == 'Elbow' and t > cuff)
    if r == 'arms':
        a, b = P.get('from', 0.2), P.get('to', 0.92)
        return lambda p, seg, side, limb, t, u: limb in ('Shoulder', 'Elbow') and a < u < b
    if r == 'band':
        at, hw = L(P['at']), P.get('height', 0.04) / 2
        return lambda p, seg, side, limb, t, u: (seg in CORE or limb == 'Hip') and abs(p.z - at) < hw
    if r == 'apron':
        top, bot = L(P.get('top', 'chest')), L(P.get('bottom', 'knee'))
        return lambda p, seg, side, limb, t, u: (seg in CORE or limb in ('Hip', 'Knee')) and bot < p.z < top and p.y < rig.cy - 0.01 and abs(p.x - rig.cx) < 0.17
    if r == 'cloak':
        top, bot = L(P.get('top', 'neck')), L(P.get('bottom', 'knee'))
        return lambda p, seg, side, limb, t, u: (seg in CORE or seg == 'Neck' or limb in ('Hip', 'Knee') or (limb == 'Shoulder' and t < 0.2)) \
            and bot < p.z < top and p.y > rig.cy + 0.015
    hz, hy, hh = H['Head'].z, None, rig.hh
    if r == 'cap':
        def k(p, seg, side, limb, t, u):
            if seg != 'Head': return False
            return p.z > hz + 0.66 * hh or (p.z > hz + 0.30 * hh and p.y > H['Head'].y + 0.03)
        return k
    if r == 'coif':
        def k(p, seg, side, limb, t, u):
            if seg not in ('Head', 'Neck'): return False
            face = p.y < H['Head'].y - 0.025 and hz + 0.05 * hh < p.z < hz + 0.70 * hh and abs(p.x - H['Head'].x) < 0.055
            return not face
        return k
    raise SystemExit('make_armor_set: unknown region "%s"' % r)


def part_where(rig, W, zr):
    """face predicate for a material part: c = face centre (world, rest), v = info of the face's first vertex"""
    if not W: return lambda c, v: True
    L = rig.lv
    tests = []
    if 'front_strip' in W: w = W['front_strip']; tests.append(lambda c, v: abs(c.x - rig.cx) < w and c.y < rig.cy and v[2] not in ('Shoulder', 'Elbow', 'Wrist'))
    if 'above' in W: z = L(W['above']); tests.append(lambda c, v: c.z > z)
    if 'band_top' in W: h = W['band_top']; tests.append(lambda c, v: c.z > zr[1] - h and v[2] not in ('Shoulder', 'Elbow', 'Wrist'))
    if 'band_bottom' in W: h = W['band_bottom']; tests.append(lambda c, v: c.z < zr[0] + h)
    if 'band' in W: z, h = L(W['band'][0]), W['band'][1]; tests.append(lambda c, v: abs(c.z - z) < h / 2 and v[2] not in ('Shoulder', 'Elbow', 'Wrist'))
    if 'limb_end' in W: f = W['limb_end']; tests.append(lambda c, v: v[4] > max(0.0, zr[2] - f))
    return lambda c, v: all(t(c, v) for t in tests)


def shoe_last(rig, bm, dl, vinfo, mw, names, L):
    """Footwear cut from the bare foot keeps every toe, so it reads as a bare foot. Below the ankle the cut is replaced by a
    smooth closed last per side: the convex hull of the foot, rounded, its sole flattened; each new vertex takes the skin
    weights of the nearest foot vertex, so it moves as the foot did."""
    from mathutils import kdtree
    cut = rig.lv('ankle') + L.get('above', 0.015)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if (mw @ v.co).z >= cut - 0.03], dist=0.0006)   # the body's split seams open into cracks once pushed out
    for side in (-1, 1):
        foot = [v for v in bm.verts if v.is_valid and v in vinfo and (mw @ v.co).z < cut and ((mw @ v.co).x - rig.cx) * side > 0]
        if len(foot) < 40: continue
        old = [((mw @ v.co).copy(), dict(v[dl].items()), vinfo[v][1]) for v in foot]
        tree = kdtree.KDTree(len(old))
        for i, o in enumerate(old): tree.insert(o[0], i)
        tree.balance()
        pts = [o[0] for o in old]
        floor = min(p.z for p in pts)
        hb = bmesh.new(); hv = [hb.verts.new(p) for p in pts]
        res = bmesh.ops.convex_hull(hb, input=hv)
        inner = [g for g in res.get('geom_interior', []) + res.get('geom_unused', []) if isinstance(g, bmesh.types.BMVert) and g.is_valid]
        bmesh.ops.delete(hb, geom=list(set(inner)), context='VERTS')
        bmesh.ops.recalc_face_normals(hb, faces=hb.faces); hb.normal_update()
        for v in hb.verts: v.co += v.normal * L.get('room', 0.008)   # room for the toes: rounding the hull shrinks it again
        # the hull is a soup of slivers, which smooths into creases: remesh it into even quads, then round it
        tm = bpy.data.meshes.new('sf_last'); hb.to_mesh(tm); hb.free()
        tmp = bpy.data.objects.new('sf_last', tm); bpy.context.scene.collection.objects.link(tmp)
        rm = tmp.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.008
        sm = tmp.modifiers.new('s', 'SMOOTH'); sm.factor = 0.5; sm.iterations = L.get('smooth', 4)
        hb = bmesh.new(); hb.from_object(tmp, bpy.context.evaluated_depsgraph_get())
        bpy.data.objects.remove(tmp); bpy.data.meshes.remove(tm)
        for v in hb.verts:
            if v.co.z < floor + 0.012: v.co.z = floor
        bmesh.ops.recalc_face_normals(hb, faces=hb.faces)
        gone = [v for v in foot if (mw @ v.co).z < cut - 0.02]
        bmesh.ops.delete(bm, geom=gone, context='VERTS')
        inv = mw.inverted(); made = {}
        # a shoe is stiff: the whole last follows this side's ankle bone (the sculpt's own toe weights tear it in a pose)
        segs = [o[2][0] for o in old if o[2][2] == 'Ankle']
        ankle = next(i for i, n in names.items() if n == max(set(segs), key=segs.count))
        for v in hb.verts:
            i = tree.find(v.co)[1]; n = bm.verts.new(inv @ v.co)
            n[dl][ankle] = 1.0
            made[v] = n; vinfo[n] = (v.co.copy(), old[i][2])
        for f in hb.faces: bm.faces.new([made[v] for v in f.verts]).smooth = True
        hb.free()
    bm.normal_update()


def skinned_piece(rig, S, name, P, prune):
    body = rig.body; me = body.data.copy(); ob = bpy.data.objects.new('ARM_' + name, me)
    bpy.context.scene.collection.objects.link(ob); ob.parent = body.parent; ob.matrix_world = body.matrix_world.copy()
    names = {g.index: g.name for g in body.vertex_groups}; idx = {g.name: g.index for g in body.vertex_groups}
    for g in body.vertex_groups: ob.vertex_groups.new(name=g.name)
    mw = body.matrix_world; keep = region_keep(rig, P)
    bm = bmesh.new(); bm.from_mesh(me); dl = bm.verts.layers.deform.verify()
    vinfo = {}; drop = []
    for v in bm.verts:
        d = v[dl]; dom = names[max(d.items(), key=lambda kv: kv[1])[0]] if d.items() else None
        p = mw @ v.co; inf = info(rig, p, dom)
        if keep(p, *inf): vinfo[v] = (p, inf)
        else: drop.append(v)
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.verts.ensure_lookup_table()
    # drop loose bits (islands under 30 vertices: stray fingers of a dominant-bone cut)
    seen = set(); islands = []
    for v in bm.verts:
        if v in seen: continue
        st, isl = [v], []
        seen.add(v)
        while st:
            x = st.pop(); isl.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        islands.append(isl)
    small = [v for isl in islands if len(isl) < 30 for v in isl]
    if small: bmesh.ops.delete(bm, geom=small, context='VERTS')
    if not bm.verts: raise SystemExit('make_armor_set: piece %s selected no vertices' % name)
    if P.get('last'): shoe_last(rig, bm, dl, vinfo, mw, names, P['last'])
    zs = [vinfo[v][0].z for v in bm.verts if vinfo[v][1][2] not in ('Shoulder', 'Elbow', 'Wrist')] or [vinfo[v][0].z for v in bm.verts]
    zr = (min(zs), max(zs), max(vinfo[v][1][4] for v in bm.verts))
    # stiffen: blend weights towards one torso bone (skirts, cloaks, aprons swing less with the legs)
    st = P.get('stiffen'); L = rig.lv
    if st:
        to = idx.get(st['to']); a = st['amount']
        if to is None: raise SystemExit('make_armor_set: no vertex group %s' % st['to'])
        below, above = (L(st['below']) if 'below' in st else None), (L(st['above']) if 'above' in st else None)
        for v in bm.verts:
            z = vinfo[v][0].z
            if (below is not None and z > below) or (above is not None and z < above): continue
            d = v[dl]; items = list(d.items())
            for k, w in items: d[k] = w * (1 - a)
            d[to] = (d[to] if to in d else 0.0) + a
    pruned = 0
    for v in bm.verts:
        d = v[dl]; items = list(d.items()); kept = [(k, w) for k, w in items if w >= prune]
        if len(kept) < len(items):
            pruned += len(items) - len(kept); s = sum(w for _, w in kept) or 1.0
            for k, _ in items: del d[k]
            for k, w in kept: d[k] = w / s
    # flare: weight 0 at flare_from, 1 at the hem
    fl = P.get('flare', 0.0)
    if fl:
        fg = ob.vertex_groups.new(name='sf_flare'); f0 = L(P.get('flare_from', 'chest' if P['region'] == 'cloak' else 'waist'))
        span = max(f0 - zr[0], 0.05)
        for v in bm.verts:
            w = max(0.0, min(1.0, (f0 - vinfo[v][0].z) / span))
            if w > 0 and vinfo[v][1][2] not in ('Shoulder', 'Elbow', 'Wrist'): v[dl][fg.index] = w
    # material parts: the first part is the default, later parts win where they match
    parts = P['parts']; mats = [make_material(pp['mat'], S['materials'][pp['mat']], pp['ch']) for pp in parts]
    tests = [part_where(rig, pp.get('where'), zr) for pp in parts]
    me.materials.clear()
    for m in mats: me.materials.append(m)
    counts = [0] * len(parts)
    if P.get('last'):   # cut the mesh along each band, so a sole or a top edge is a clean line
        for pp in parts:
            for key, at in (('band_bottom', lambda h: zr[0] + h), ('band_top', lambda h: zr[1] - h)):
                if key in (pp.get('where') or {}):
                    z = at(pp['where'][key]); inv = mw.inverted()
                    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=inv @ Vector((0, 0, z)), plane_no=(inv.to_3x3() @ Vector((0, 0, 1))).normalized())
        bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
        for v in bm.verts:
            if v not in vinfo:
                near = next((e.other_vert(v) for e in v.link_edges if e.other_vert(v) in vinfo), None)
                if near: vinfo[v] = (mw @ v.co, vinfo[near][1])
    for f in bm.faces:
        c = mw @ f.calc_center_median(); v = vinfo[f.verts[0]][1]; mi = 0
        for i in range(1, len(parts)):
            if tests[i](c, v): mi = i
        f.material_index = mi; counts[mi] += 1
    bm.to_mesh(me); bm.free()
    arm_mod = next((m for m in body.modifiers if m.type == 'ARMATURE'), None)
    d1 = ob.modifiers.new('SF_Offset', 'DISPLACE'); d1.strength = P.get('offset', 0.01); d1.mid_level = 0.0; d1.direction = 'NORMAL'
    if fl:
        d2 = ob.modifiers.new('SF_Flare', 'DISPLACE'); d2.strength = fl; d2.mid_level = 0.0; d2.direction = 'NORMAL'; d2.vertex_group = 'sf_flare'
    so = ob.modifiers.new('SF_Rim', 'SOLIDIFY'); so.thickness = min(0.006, P.get('offset', 0.01) * 0.5); so.offset = -1.0; so.use_rim = True
    am = ob.modifiers.new('Armature', 'ARMATURE'); am.object = arm_mod.object if arm_mod else rig.arm
    link(ob, P['slot'])
    return ob, {'vertices': len(me.vertices), 'pruned_influences': pruned, 'faces_per_part': counts}


# ---------------------------------------------------------------- rigid pieces
def frame_matrix(x, y, z, loc):
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = loc; return m


def rigid_shape(rig, S, name, R, layer):
    side = R['side']; H = rig.head; out = Vector((1 if side == 'L' else -1, 0, 0))
    me = bpy.data.meshes.new('ARM_' + name); bm = bmesh.new()
    if R['shape'] == 'pauldron':
        bone = side + '_Shoulder'; r = 0.085
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=r)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25 * r], context='VERTS')
        bmesh.ops.scale(bm, vec=Vector((1.0, 1.15, 0.75)), verts=bm.verts)
        for k in range(3):        # three overlapping lames below the dome
            g = bmesh.ops.create_cone(bm, cap_ends=False, segments=20, radius1=r * (1.02 + 0.04 * k), radius2=r * (0.98 + 0.04 * k), depth=0.022)['verts']
            bmesh.ops.scale(bm, vec=Vector((1.0, 1.15, 1.0)), verts=g); bmesh.ops.translate(bm, vec=Vector((0, 0, -0.02 - 0.02 * k)), verts=g)
        loc = H[bone] + out * 0.025 + Vector((0, 0, 0.03))
    elif R['shape'] == 'knee_cop':
        bone = side + '_Knee'; r = 0.055
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=r)
        bmesh.ops.scale(bm, vec=Vector((1.0, 0.55, 1.15)), verts=bm.verts)
        loc = H[bone] + Vector((0, -0.05, 0.0))
    else: raise SystemExit('make_armor_set: unknown shape %s' % R['shape'])
    bmesh.ops.translate(bm, vec=loc, verts=bm.verts); bm.to_mesh(me); bm.free()
    me.materials.append(make_material(R['mat'], S['materials'][R['mat']], R['ch']))
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new('ARM_' + name, me); bpy.context.scene.collection.objects.link(ob); ob['sf_bone'] = bone
    link(ob, layer); return ob, {'sf_bone': bone, 'shape': R['shape']}


def soften_metal(m, k):
    """sf_render's scene has no environment to reflect, so a fully metallic surface renders almost black (first run: the
    helm read as a black ball). Scale metallic by k; the matte look then keeps soft highlights."""
    for b in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
        mi = b.inputs['Metallic']
        if mi.is_linked:
            src = mi.links[0].from_socket; mul = m.node_tree.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
            mul.inputs[1].default_value = k; m.node_tree.links.new(src, mul.inputs[0]); m.node_tree.links.new(mul.outputs[0], mi)
        else: mi.default_value = mi.default_value * k


def import_item(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    if len(meshes) != 1: raise SystemExit('make_armor_set: %s: expected one mesh, got %d' % (path, len(meshes)))
    ob = meshes[0]; mw = ob.matrix_world.copy(); ob.parent = None
    ob.data.transform(mw); ob.matrix_world = Matrix.Identity(4)
    for o in new:
        if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
    return ob


def classify_faces(ob, classes, mats_by_class):
    """split a single-texture Ludo item into mask channels by the texture colour under each face"""
    me = ob.data; m0 = me.materials[0]
    img = next((n.image for n in m0.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and
                any(l.to_socket.name == 'Base Color' for o in n.outputs for l in o.links)), None)
    if img is None: img = next((n.image for n in m0.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    w, h = img.size; px = list(img.pixels[:])
    uv = me.uv_layers.active.data; counts = [0] * len(classes)
    default = next(i for i, c in enumerate(classes) if c.get('default'))
    for poly in me.polygons:
        us = [uv[li].uv for li in poly.loop_indices]; u = sum(x.x for x in us) / len(us); v = sum(x.y for x in us) / len(us)
        xi = min(w - 1, max(0, int((u % 1.0) * w))); yi = min(h - 1, max(0, int((v % 1.0) * h))); k = (yi * w + xi) * 4
        hh, ss, vv = colorsys.rgb_to_hsv(px[k], px[k + 1], px[k + 2]); ci = default
        for i, c in enumerate(classes):
            if c.get('default'): continue
            if 'sat' in c and not (c['sat'][0] <= ss <= c['sat'][1]): continue
            if 'val' in c and not (c['val'][0] <= vv <= c['val'][1]): continue
            if 'hue' in c and not (c['hue'][0] <= hh * 360 <= c['hue'][1]): continue
            ci = i; break
        poly.material_index = ci; counts[ci] += 1
    me.materials.clear()
    for i in range(len(classes)): me.materials.append(mats_by_class[i])
    return counts


def aim_in_rest(arm, bone, aim):
    """the rest-pose direction (world) that the hand carries onto aim['dir'] at aim['action'] frame aim['frame']: a held
    weapon is placed so that it points where the owner's reference shows it in that pose (war mace: head up at the side
    when standing), instead of a fixed tilt from the A-pose forearm"""
    act = bpy.data.actions[aim['action']]
    if not arm.animation_data: arm.animation_data_create()
    old = arm.animation_data.action; arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and getattr(act, 'slots', None):
        try: arm.animation_data.action_slot = act.slots[0]
        except Exception: pass
    sc = bpy.context.scene; arm.data.pose_position = 'POSE'; sc.frame_set(int(act.frame_range[0]) + int(aim.get('frame', 0)))
    bpy.context.view_layer.update()
    Rp = (arm.matrix_world @ arm.pose.bones[bone].matrix).to_3x3().normalized()
    Rr = (arm.matrix_world @ arm.data.bones[bone].matrix_local).to_3x3().normalized()
    d = Rr @ (Rp.inverted() @ Vector(aim['dir']).normalized())
    arm.data.pose_position = 'REST'; arm.animation_data.action = old; sc.frame_set(0); bpy.context.view_layer.update()
    return d.normalized()


def expand_ludo_items(S):
    """A ludo_items entry with "base": <key> is a variant (roster way "V", 0 credits): it takes every field of that entry and
    overrides some, e.g. length_m, width_scale (cross-section only) or haft_stretch {"below": z in m from the grip, "factor"}."""
    L = S.get('ludo_items', {})
    for k, D in list(L.items()):
        if isinstance(D, dict) and 'base' in D:
            M = dict(L[D['base']]); M.pop('game_items', None); M.update({x: y for x, y in D.items() if x != 'base'}); M['variant_of'] = D['base']; L[k] = M
    return S


def ludo_piece(rig, S, key, layer_override=None):
    D = S['ludo_items'][key]; path = os.path.join(ROOT, D['glb'])
    ob = import_item(path); ob.name = 'ARM_ludo_' + key; me = ob.data
    base = me.materials[0]; mats = []
    for c in D['classes']:
        m = base.copy(); m.name = 'ARM_ludo_%s_%s' % (key, c['ch']); m['sf'] = CH[c['ch']]; m['sf_kind'] = c['kind']; mats.append(m)
    counts = classify_faces(ob, D['classes'], mats)
    H, T = rig.head, rig.tail
    bb = lambda: (Vector([min((v.co[i]) for v in me.vertices) for i in range(3)]), Vector([max((v.co[i]) for v in me.vertices) for i in range(3)]))
    fit = D['fit']
    if fit == 'helm':
        # head = the body's vertices whose dominant bone is Head (hair included); the helm covers it with a little room
        body = rig.body; names = {g.index: g.name for g in body.vertex_groups}; ps = []
        for v in body.data.vertices:
            if not v.groups: continue
            g = max(v.groups, key=lambda x: x.weight)
            if rig.seg.get(names[g.group]) == 'Head': ps.append(body.matrix_world @ v.co)
        lo = Vector([min(p[i] for p in ps) for i in range(3)]); hi = Vector([max(p[i] for p in ps) for i in range(3)])
        rot = {'+X': -90, '-X': 90, '+Z': 0, '-Z': 180}[D.get('front_axis', '+Z')]   # GLB +Z is Blender -Y (S) already
        me.transform(Matrix.Rotation(math.radians(rot), 4, 'Z'))
        a, b = bb(); size = b - a
        s = max((hi.z - lo.z + 0.035) / size.z, (hi.x - lo.x) * 1.18 / size.x, (hi.y - lo.y) * 1.12 / size.y)
        me.transform(Matrix.Scale(s, 4)); a, b = bb()
        me.transform(Matrix.Translation(Vector(((lo.x + hi.x) / 2 - (a.x + b.x) / 2, (lo.y + hi.y) / 2 - (a.y + b.y) / 2 + 0.004, lo.z - 0.02 - a.z))))
        fitinfo = {'scale': round(s, 4), 'head_bbox_m': [round(x, 3) for x in (hi - lo)]}
    elif fit == 'sword':
        if D.get('pre_rot_deg'):   # a model whose length is not its z (a crossbow lies along y): turn it upright first
            for ax, deg in zip('XYZ', D['pre_rot_deg']):
                if deg: me.transform(Matrix.Rotation(math.radians(deg), 4, ax))
        me.transform(Matrix.Translation(Vector((0, 0, -D['grip_y']))))
        if D.get('spin_deg'): me.transform(Matrix.Rotation(math.radians(D['spin_deg']), 4, 'Z'))   # blade into the swing plane
        a, b = bb(); s = D['length_m'] / (b.z - a.z)
        near = [v.co for v in me.vertices if abs(v.co.z) < 0.02 * (b.z - a.z)]   # centre the haft at the grip on the hand axis
        if near and not D.get('keep_centre'):
            me.transform(Matrix.Translation(Vector((-(min(p.x for p in near) + max(p.x for p in near)) / 2, -(min(p.y for p in near) + max(p.y for p in near)) / 2, 0))))
        if 'haft_stretch' in D:   # longer haft: stretch everything below the cut (model units above the grip), the head moves up
            hs = D['haft_stretch']; zc = hs['below'] / s; f = hs['factor']
            for v in me.vertices: v.co.z = v.co.z * f if v.co.z < zc else v.co.z + zc * (f - 1)
            a, b = bb()
        me.transform(Matrix.Scale(s, 4))
        if 'width_scale' in D: me.transform(Matrix.Diagonal((D['width_scale'], D['width_scale'], 1.0, 1.0)))
        sd = D.get('hand', 'R')   # which hand holds it: 'L' for a bow (the bow hand), else the right
        w0, w1 = H[sd + '_Wrist'], rig.end(sd + '_Wrist'); f = (w0 - H[sd + '_Elbow']).normalized()
        hand = w0 + (w1 - w0).normalized() * 0.07
        fwd = Vector((0, -1, 0)); fwd = (fwd - f * fwd.dot(f)).normalized()
        t = math.radians(D.get('tilt_deg', 30)); blade = (fwd * math.cos(t) + f * math.sin(t)).normalized()
        if 'aim' in D: blade = aim_in_rest(rig.arm, sd + '_Wrist', D['aim'])
        th = Vector((1, 0, 0)); th = (th - blade * th.dot(blade)).normalized(); wd = th.cross(blade).normalized()
        me.transform(frame_matrix(wd, th, blade, hand)); fitinfo = {'hand': [round(x, 3) for x in hand], 'blade_dir': [round(x, 3) for x in blade]}
    elif fit == 'shield':
        a, b = bb(); me.transform(Matrix.Translation(-(a + b) / 2)); me.transform(Matrix.Scale(D['height_m'] / (b.z - a.z), 4))
        if D.get('yaw_deg'): me.transform(Matrix.Rotation(math.radians(D['yaw_deg']), 4, 'Z'))   # a sculpt whose face is modelled on the far side
        e, w = H['L_Elbow'], H['L_Wrist']; up = (e - w).normalized(); out = Vector((1, 0, 0)); out = (out - up * out.dot(up)).normalized()
        mid = (e + w) / 2 + out * D.get('out_m', 0.07)
        y = -out; x = y.cross(up).normalized()
        me.transform(frame_matrix(x, y, up, mid)); fitinfo = {'centre': [round(v, 3) for v in mid], 'up': [round(v, 3) for v in up]}
    else: raise SystemExit('make_armor_set: unknown fit %s' % fit)
    for p in me.polygons: p.use_smooth = True
    for m in mats: soften_metal(m, S['ludo_items'].get('metal_scale', 0.35))
    ob['sf_bone'] = D['bone']; link(ob, layer_override or D['slot'])
    if fit == 'sword': ob['sf_grip'], ob['sf_blade'] = [float(x) for x in hand], [float(x) for x in blade]   # where the fist closes and which way the head is, for sf_render's upright carry
    return ob, dict(fitinfo, sf_bone=D['bone'], faces_per_class=counts, source=D['glb'])


def resolve(S, ref):
    fam, pid = ref.split('.', 1)
    if fam == 'ludo': return None
    P = dict(S['families'][fam]['pieces'][pid]); seen = 0
    while 'reuse' in P and seen < 5:
        f2, p2 = P.pop('reuse').split('.', 1); base = dict(S['families'][f2]['pieces'][p2]); base.update(P); P = base; seen += 1
    P['_family'] = fam; P['_id'] = pid
    return P


def main():
    global ROOT
    o = args(); S = expand_ludo_items(json.load(open(o['sets']))); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(o['sets'])))))
    if o['outfit'].startswith('ludo.') and o['outfit'] not in S['outfits']:   # one Ludo item on its own (a weapon over a dressed figure)
        S['outfits'][o['outfit']] = {'about': 'single item', 'pieces': [o['outfit']]}
    if o['outfit'] not in S['outfits']: raise SystemExit('make_armor_set: no outfit %s (have %s)' % (o['outfit'], ', '.join(S['outfits'])))
    arm = bpy.data.objects['Armature']; body = [x for x in bpy.data.collections['body'].objects if x.type == 'MESH'][0]
    arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    rig = Rig(arm, body)
    rep = {'outfit': o['outfit'], 'sets_version': S['version'], 'levels_m': {k: round(v, 3) for k, v in rig.levels.items() if k not in ('top', 'bottom')},
           'pieces': []}
    used = {}
    for ref in S['outfits'][o['outfit']]['pieces']:
        fam, pid = ref.split('.', 1)
        if fam == 'ludo':
            ob, inf = ludo_piece(rig, S, pid); slot = S['ludo_items'][pid]['slot']; kind = 'rigid'
            chans = {CH[c['ch']]: c['kind'] for c in S['ludo_items'][pid]['classes']}; items = S['ludo_items'][pid].get('game_items', [])
        else:
            P = resolve(S, ref); slot = P['slot']; kind = 'skinned' if 'region' in P else 'rigid'
            if slot in used: raise SystemExit('make_armor_set: %s and %s both want layer %s' % (used[slot], ref, slot))
            if 'ludo' in P: ob, inf = ludo_piece(rig, S, P['ludo'], slot); kind = 'rigid'; chans = {CH[c['ch']]: c['kind'] for c in S['ludo_items'][P['ludo']]['classes']}
            else:
                ob, inf = skinned_piece(rig, S, '%s_%s' % (fam, pid), P, o['prune'])
                chans = {CH[pp['ch']]: S['materials'][pp['mat']]['kind'] for pp in P['parts']}
                for k, R in enumerate(P.get('rigid', [])):
                    _, ri = rigid_shape(rig, S, '%s_%s_%s%d' % (fam, pid, R['shape'], k), R, slot); inf.setdefault('rigid_parts', []).append(ri)
            items = [pid]
        if slot in used and fam == 'ludo': raise SystemExit('make_armor_set: %s and %s both want layer %s' % (used[slot], ref, slot))
        used[slot] = ref
        rep['pieces'].append(dict(ref=ref, slot=slot, kind=kind, object=ob.name, channels=chans, game_items=items, **inf))
    arm.data.pose_position = 'POSE'
    bpy.context.scene['sf_armor_outfit'] = json.dumps(rep)
    os.makedirs(os.path.dirname(os.path.abspath(o['out'])), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o['out']), compress=True, copy=True)
    print('make_armor_set: saved %s' % o['out'])
    for p in rep['pieces']: print('  ', p['ref'], '->', p['slot'], p['kind'], json.dumps(p['channels']))
    if o['report']: json.dump(rep, open(o['report'], 'w'), indent=1)
    if o['render_config']:
        tpl = json.load(open(o['template'])) if o['template'] else {}
        order = S['draw_order']; layers = [{'id': 'body'}]
        for z, sid in enumerate(order):
            if sid in used: layers.append({'id': sid, 'slot': sid, 'z': z, 'items': [p['ref'] for p in rep['pieces'] if p['slot'] == sid]})
        cfg = dict(tpl); cfg.update({'about': 'Generated by make_armor_set.py for outfit %s (configs/armor_sets_v1.json).' % o['outfit'],
                                     'pack_name': 'Shardfall_Armor_%s' % o['outfit'], 'version': S['version'], 'layers': layers,
                                     'out': 'render_out/%s' % o['outfit']})
        json.dump(cfg, open(o['render_config'], 'w'), indent=1)
        print('make_armor_set: render config %s (%d layers)' % (o['render_config'], len(layers)))


if __name__ == '__main__':
    main()
