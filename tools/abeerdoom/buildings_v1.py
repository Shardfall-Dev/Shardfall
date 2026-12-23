#!/usr/bin/env python3
"""Abeerdoom town buildings v1: the castle's weathered grey ashlar as envkit building modules (numpy/Pillow, no Blender).

    python3 tools/abeerdoom/buildings_v1.py [--only name,name] [--jobs 4]    # renders + packs: assets/art/abeerdoom/buildings-v1/ and src/envkit-art-abeerdoom.js

Two materials, same module names, pivots and sizes as the Mynoc granite set (docs/art/ENVKIT_WORLD_V1.md, tools/envkit/kit_blender.py):
  abgrey   stone buildings of the town: wall_abgrey[_window|_doorframe]_x|_z[_b], corner_abgrey, gable_abgrey_far_x, gable_abgrey_near_x
  abtomb   the Royal Mausoleum: same set, darker and mossier, windows are narrow dark slits
Roofs, chimneys and door leaves are the existing slate roofs and kit props (they read as grey slate over grey stone).
Rendering is stone_v2.py's: signed-distance fields ray-marched with the envkit camera, the Ludo ashlar texture (tex_ashlar_a.webp),
weathering (chips, damp foot, moss, lichen), 2x reduce and a shared palette. Unlike stone_v2 the pieces are cropped to their pixels
and the sprite anchor (the game point (0,0) of the module, ENV_SPR pivotX/Y) is stored, so they merge into ENV_ATLAS / ENV_SPR / ENV_COL.
"""
import os, sys, json, argparse, hashlib, io, base64
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import stone_v2 as v2
from stone_v2 import Spec, noise, smooth, render, reduce_all
from stone_render import box, sub, ZK
import kit_pack
ROOT = v2.ROOT; OUT = os.path.join(ROOT, 'assets', 'art', 'abeerdoom', 'buildings-v1'); WORK = os.path.join(ROOT, 'work', 'abeerdoom', 'buildings-v1')
WALL_H, WALL_T, RIDGE_H = 2.35, 0.15, 3.25          # the envkit contract
GLASS = np.array([0.12, 0.15, 0.19]); DRESS = np.array([1.10, 1.09, 1.06])

class BSpec(Spec):
    """a Spec with a thin-wall displacement amplitude, trim pieces (lighter dressed stone), glass and a darkening factor"""
    def __init__(s, *a, amp=0.05, trim=None, glass=None, dark=1.0, **k):
        super().__init__(*a, **k); s.amp, s.trim, s.glass, s.dark = amp, trim, glass, dark
    def field(s, P):
        d = s.sdf(P); w = 1.0 if s.win is None else s.win(P)
        n = 0.65 * noise(P, 5, s.seed + 1, s.per) + 0.35 * noise(P, 13, s.seed + 2, s.per)
        return d + s.amp * w * (n - 0.5)

def _with(mat, *a, **k): s = BSpec(*a, **k); s.mat = mat; return s

_ALBEDO = v2.albedo
_SAMPLE = v2.v1.sample; V2_STONE = os.path.join(ROOT, 'assets', 'art', 'envkit', 'textures-v2', 'tex_granite.webp')
def sample(name, u, v):
    """the town stone (abgrey) wears the textures-v2 wall; the mausoleum (abtomb) and the castle keep the ashlar"""
    if 'town' not in v2.v1._tex: v2.v1._tex['town'] = np.asarray(Image.open(V2_STONE).convert('RGB'), float) / 255.0 * TOWN_GAIN
    return _SAMPLE('town', u, v)
TOWN_GAIN = 1.5   # stone_v2.albedo darkens the pale ashlar by a fifth; the new stone comes at its final brightness
def albedo(spec, P, N):
    v2.v1.sample = sample if spec.mat == 'abgrey' else _SAMPLE
    col = _ALBEDO(spec, P, N) * spec.dark
    if spec.trim is not None:
        t = spec.trim(P); col = np.where((t < 0.012)[:, None], np.clip(col * DRESS, 0, 1), col)
    if spec.glass is not None:
        g = spec.glass(P); b = spec.sdf_body(P); col = np.where(((g < 0.012) & (g <= b + 0.004))[:, None], GLASS * (0.8 + 0.4 * noise(P, 9, 5)[:, None]), col)
    return col

# ------------------------------------------------------------------ pieces
def wall_spec(kind, axis, phase, mat):
    """kind plain | window | door; axis x (from (0,0) to (1,0)) or z (game y: (0,0) to (0,1)); phase 0 = a, 1 = b; mat abgrey | abtomb"""
    tomb = mat == 'abtomb'; name = 'wall_%s%s_%s%s' % (mat, {'plain': '', 'window': '_window', 'door': '_doorframe'}[kind], axis, '_b' if phase else '')
    hw = WALL_T / 2; sw = 0.0 if axis == 'x' else 1.0

    def Q(P): return P if axis == 'x' else P[:, [1, 0, 2]]          # local frame: wall along x, thickness in y
    if kind == 'window' and not tomb: op = (0.3, 0.7, 1.0, 1.58)
    elif kind == 'window': op = (0.455, 0.545, 1.12, 1.62)       # a narrow slit
    elif kind == 'door': op = (0.16, 0.84, -0.1, 2.0)
    else: op = None

    def body(P):
        q = Q(P); d = box(q, (0.5, 0, WALL_H / 2), (0.5, hw, WALL_H / 2), 0.008)
        d = np.minimum(d, box(q, (0.5, 0, 0.14), (0.5, hw + 0.03, 0.14), 0.008))                 # plinth
        d = np.minimum(d, box(q, (0.5, 0, WALL_H - 0.035), (0.5, hw + 0.02, 0.035), 0.006))      # coping course under the eave
        if op: d = sub(d, box(q, ((op[0] + op[1]) / 2, 0, (op[2] + op[3]) / 2), ((op[1] - op[0]) / 2, 0.2, (op[3] - op[2]) / 2)))
        return d
    def trim(P):
        q = Q(P); t = np.full(len(P), 9.0)
        if kind == 'window' and not tomb:
            o0, o1, zl, zh = op
            t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, zh + 0.045), ((o1 - o0) / 2 + 0.07, hw + 0.025, 0.045), 0.006))            # lintel
            t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, zl - 0.03), ((o1 - o0) / 2 + 0.07, hw + 0.04, 0.03), 0.006))                # sill
            for xx in (o0 - 0.035, o1 + 0.035): t = np.minimum(t, box(q, (xx, 0, (zl + zh) / 2), (0.035, hw + 0.018, (zh - zl) / 2), 0.005))   # jambs
            t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, (zl + zh) / 2), (0.015, 0.045, (zh - zl) / 2)))                              # mullion
            t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, (zl + zh) / 2 + 0.05), ((o1 - o0) / 2, 0.045, 0.014)))                       # transom
        if kind == 'door':
            o0, o1, zl, zh = op
            t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, zh + 0.07), ((o1 - o0) / 2 + 0.10, hw + 0.03, 0.07), 0.008))              # lintel
            for xx in (o0 - 0.05, o1 + 0.05): t = np.minimum(t, box(q, (xx, 0, zh / 2), (0.05, hw + 0.02, zh / 2), 0.006))          # jambs
        if kind == 'window' and tomb:
            o0, o1, zl, zh = op; t = np.minimum(t, box(q, ((o0 + o1) / 2, 0, zh + 0.03), ((o1 - o0) / 2 + 0.05, hw + 0.02, 0.03), 0.005))
        return t
    def glass(P):
        if kind != 'window': return np.full(len(P), 9.0)
        q = Q(P); o0, o1, zl, zh = op
        g = box(q, ((o0 + o1) / 2, -0.02, (zl + zh) / 2), ((o1 - o0) / 2 + 0.01, 0.05, (zh - zl) / 2 + 0.01))
        return g
    def sdf_all(P):
        d = body(P)
        d = np.minimum(d, trim(P)) if op else d
        return np.minimum(d, glass(P)) if kind == 'window' else d
    def win(P):
        t = P[:, 0] if axis == 'x' else P[:, 1]; w = smooth(0.0, 0.07, np.minimum(t, 1 - t))        # seamless joins along the run
        return w
    b = (-0.03, 1.03, -0.16, 0.16, WALL_H + 0.1) if axis == 'x' else (-0.16, 0.16, -0.03, 1.03, WALL_H + 0.1)
    s = BSpec(name, 1, 1, b, sdf_all, win, per=1.0, seed=(101 if mat == 'abgrey' else 171) + (7 if kind == 'window' else 13 if kind == 'door' else 0) + (23 if axis == 'z' else 0),
              uoff=0.5 * phase, voff=0.06 * phase, damp=1.0 if not tomb else 1.9, moss=1.0 if not tomb else 2.1, trim=trim if op else None, glass=glass if kind == 'window' else None,
              dark=0.93 if not tomb else 0.80, amp=0.05)
    s.sdf_body = body; s.mat = mat
    return s

def corner_spec(mat):
    tomb = mat == 'abtomb'; s = 0.1
    def sdf(P):
        d = box(P, (0, 0, (WALL_H + 0.06) / 2), (s, s, (WALL_H + 0.06) / 2), 0.008)
        d = np.minimum(d, box(P, (0, 0, 0.14), (s + 0.03, s + 0.03, 0.14), 0.008))
        d = np.minimum(d, box(P, (0, 0, WALL_H - 0.035), (s + 0.02, s + 0.02, 0.035), 0.006))
        return np.minimum(d, box(P, (0, 0, WALL_H + 0.03), (s + 0.025, s + 0.025, 0.03), 0.006))
    return _with(mat, 'corner_' + mat, 1, 1, (-0.2, 0.2, -0.2, 0.2, WALL_H + 0.15), sdf, None, per=0.0, seed=121 if not tomb else 191, uoff=0.3, damp=1.0 if not tomb else 1.9,
                 moss=1.0 if not tomb else 2.1, dark=0.93 if not tomb else 0.80, amp=0.04)

def gable_spec(side, mat):
    """the triangle of end wall on the plane x = 0: far rises y 0..1 to the ridge at y = 1; near falls (ridge at y = 0)"""
    tomb = mat == 'abtomb'; sl = (RIDGE_H - WALL_H); n = np.hypot(1, sl); hw = 0.06
    def sdf(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]; yy = y if side == 'far' else 1 - y
        ds = (z - WALL_H - sl * yy) / n                                        # distance above the slope line
        tri = np.maximum(np.maximum(WALL_H - z, ds), yy - 1.0)
        body = np.maximum(tri, np.abs(x) - hw)
        cop = np.maximum(np.maximum(np.abs(ds - 0.01) - 0.035, np.abs(x) - (hw + 0.035)), np.maximum(-0.04 - yy, yy - 1.04))   # coping along the rake
        return np.minimum(body, cop)
    def win(P):
        yy = P[:, 1] if side == 'far' else 1 - P[:, 1]; return smooth(0.0, 0.06, np.minimum(P[:, 2] - WALL_H + 0.02, 1 - yy))
    return _with(mat, 'gable_%s_%s_x' % (mat, side), 1, 1, (-0.2, 0.2, -0.06, 1.06, RIDGE_H + 0.15), sdf, win, per=0.0, seed=131 + (5 if side == 'near' else 0) + (60 if tomb else 0),
                 uoff=0.5 if side == 'near' else 0.0, damp=0.5 if not tomb else 1.2, moss=1.0 if not tomb else 2.1, dark=0.93 if not tomb else 0.80, amp=0.04)

def names_for(mat):
    out = []
    for kind, suf in (('plain', ''), ('window', '_window'), ('door', '_doorframe')):
        for axis in 'xz':
            for ph in (0, 1): out.append('wall_%s%s_%s%s' % (mat, suf, axis, '_b' if ph else ''))
    return out + ['corner_' + mat, 'gable_%s_far_x' % mat, 'gable_%s_near_x' % mat]
MATS = ('abgrey', 'abtomb'); ALL = [n for m in MATS for n in names_for(m)]

def make(name):
    mat = 'abtomb' if 'abtomb' in name else 'abgrey'
    if name.startswith('corner_'): return corner_spec(mat)
    if name.startswith('gable_'): return gable_spec('far' if '_far_' in name else 'near', mat)
    kind = 'window' if '_window_' in name else 'door' if '_doorframe_' in name else 'plain'
    axis = name[:-2][-1] if name.endswith('_b') else name[-1]
    return wall_spec(kind, axis, 1 if name.endswith('_b') else 0, mat)

def _job(name):
    spec = make(name); v2.make = lambda n, s=spec: s
    raw, piv, fp = render(name); os.makedirs(os.path.join(WORK, 'raw'), exist_ok=True); raw.save(os.path.join(WORK, 'raw', name + '.png'))
    json.dump({'pivot': piv}, open(os.path.join(WORK, 'raw', name + '.json'), 'w')); print(name, raw.size, flush=True); return name

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--finish-only', action='store_true'); a = ap.parse_args()
    names = a.only.split(',') if a.only else ALL
    v2.WORK = WORK; v2.albedo = lambda spec, P, N: albedo(spec, P, N)            # render() calls stone_v2.albedo: swap in the building version (trim, glass, tomb tone)
    if not a.finish_only:
        if a.jobs > 1:
            import multiprocessing as mp
            with mp.Pool(a.jobs) as pool: list(pool.imap_unordered(_job, names))
        else:
            for n in names: _job(n)
    have = [n for n in ALL if os.path.exists(os.path.join(WORK, 'raw', n + '.png'))]
    v2.ALL = have; red = reduce_all(have, colours=64)
    sprites, anchors = {}, {}
    for n in have:
        im = red[n]; bb = im.getbbox(); piv = json.load(open(os.path.join(WORK, 'raw', n + '.json')))['pivot']
        sprites[n] = im.crop(bb); anchors[n] = (piv[0] - bb[0], piv[1] - bb[1])
    pos, pages = kit_pack.pack(sprites); assert pages == 1, 'atlas grew past one page'
    sheet = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); used = 0
    for k, (pg, x, y) in pos.items(): sheet.paste(sprites[k], (x, y)); used = max(used, y + sprites[k].height + 2)
    sheet = sheet.crop((0, 0, 1024, max(64, ((used + 63) // 64) * 64))); os.makedirs(OUT, exist_ok=True)
    sheet.save(os.path.join(OUT, 'atlas_abgrey.png'), optimize=True); buf = io.BytesIO(); sheet.save(buf, 'PNG', optimize=True)
    atlases = {'abgrey': 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()}
    spr = {k: ['abgrey', pos[k][1], pos[k][2], sprites[k].width, sprites[k].height, anchors[k][0], anchors[k][1]] for k in sorted(sprites)}
    col = {}
    for k in spr:
        c = kit_pack.colliders(k)
        if c: col[k] = c
        elif k.startswith('corner_'): col[k] = [[-0.105, -0.105, 0.105, 0.105]]
    man = {'kit': 'abeerdoom-buildings-v1', 'atlases': {'abgrey': 'assets/art/abeerdoom/buildings-v1/atlas_abgrey.png'}, 'sprites': spr, 'colliders': col,
           'sha256': {'atlas_abgrey.png': hashlib.sha256(open(os.path.join(OUT, 'atlas_abgrey.png'), 'rb').read()).hexdigest()},
           'contract': 'ENV_SPR [atlas, sx, sy, w, h, pivotX, pivotY]; pivot = the module origin (game point (0,0) of the piece) in sprite pixels, as the mining-v1 granite set',
           'materials': {'abgrey': 'town stone buildings', 'abtomb': 'Royal Mausoleum (darker, mossy, slit windows)'}}
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, sort_keys=True)
    js = ('/* GENERATED by tools/abeerdoom/buildings_v1.py from assets/art/abeerdoom/buildings-v1 (do not edit by hand). Abeerdoom town stone "abeerdoom-buildings-v1":\n'
          '   %d sprites (materials abgrey, abtomb) merged into the kit tables (ENV_ATLAS / ENV_SPR / ENV_COL) before the atlas loader runs. */\n'
          'Object.assign(ENV_ATLAS, %s);\nObject.assign(ENV_SPR, %s);\nObject.assign(ENV_COL, %s);\n') % (
        len(spr), json.dumps(atlases), json.dumps(spr, separators=(',', ':')), json.dumps(col, separators=(',', ':')))
    open(os.path.join(ROOT, 'src', 'envkit-art-abeerdoom.js'), 'w').write(js)
    print('wrote', len(spr), 'sprites, embed', len(js) // 1024, 'KB')
if __name__ == '__main__': main()
