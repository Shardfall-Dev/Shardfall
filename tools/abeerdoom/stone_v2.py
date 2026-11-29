#!/usr/bin/env python3
"""Abeerdoom weathered stone, production set v2 (numpy/Pillow, no Blender).

    python3 tools/abeerdoom/stone_v2.py [--only name,name] [--jobs 4]      # renders assets/art/abeerdoom/stone-v2/pieces + manifest.json
    python3 tools/abeerdoom/stone_pack.py                                 # -> src/abeerdoom-art.js

Same renderer idea as stone_render.py (signed-distance fields ray-marched with the envkit camera, Ludo stone textures, 2x reduce with
tools/envkit/kit_pack.py grading), plus weathering: chipped/uneven surfaces (value-noise displacement), broken and missing merlons,
damp darkening near the foot, moss and lichen specks, per-course and per-patch tone variation. Every sprite is quantised to ONE shared
palette so neighbouring blocks never differ in tone.
Coordinates: metres in the piece's own frame; the footprint's north corner (min x, min y) is the origin and the sprite pivot.
Tile pieces (cw_*, parapet_*) use noise and texture that repeat every 1 m in x and y, and the texture is mirrored every 1 m, so
packed neighbours join seamlessly; displacement is switched off next to every plane shared with a neighbouring wall block.
"""
import os, sys, json, argparse, zlib, hashlib
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import stone_render as v1
from stone_render import box, sub, inter, ZK, KIT
import kit_pack
ROOT = v1.ROOT; OUT = os.path.join(ROOT, 'assets', 'art', 'abeerdoom', 'stone-v2'); WORK = os.path.join(ROOT, 'work', 'abeerdoom', 'stone-v2')
H, MER = 2.45, 0.40                                     # curtain-wall block: 96 px of masonry, merlons on top

# ------------------------------------------------------------------ noise
def _hash(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761 & 0xffffffff)
    h &= 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h ^= h >> 16
    return (h & 0xffff) / 65535.0
def noise(P, f, seed=0, per=0.0):
    """3D value noise at f cells per metre; per > 0 makes x and y repeat every per metres (f*per must be a whole number)"""
    q = P * f; i0 = np.floor(q).astype(np.int64); t = q - i0; t = t * t * (3 - 2 * t); cells = int(round(f * per)) if per else 0
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                ix, iy, iz = i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz
                if cells: ix, iy = ix % cells, iy % cells
                w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                out = out + w * _hash(ix, iy, iz, seed)
    return out
def rnd(key): return (zlib.crc32(key.encode()) & 0xffffff) / 0xffffff
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def hk_of(key, dmg):
    r = rnd(key + ':a')
    if r < 0.10 * dmg: return 0.0                       # missing merlon
    if r < 0.24 * dmg: return 0.40 + 0.35 * rnd(key + ':b')   # broken stump
    return 1.0
def hk_lookup(prefix, k, n, dmg): return np.array([hk_of('%s:%d' % (prefix, i), dmg) for i in range(n)])[np.clip(k, 0, n - 1)]

def mer_box(along, across, z, ac, zbase, hk, hw=0.17, hd=0.18, hmax=MER, r=0.012):
    """one merlon per metre-half: half widths hw (along) and hd (across), top at zbase + hmax*hk; hk < 0.02 means missing"""
    hh = np.maximum(hmax * hk / 2, 1e-4)
    qa, qb, qc = np.abs(along) - hw + r, np.abs(across - ac) - hd + r, np.abs(z - (zbase + hh)) - hh + r
    d = np.linalg.norm(np.stack([np.maximum(qa, 0), np.maximum(qb, 0), np.maximum(qc, 0)], 1), axis=1) + np.minimum(np.maximum(qa, np.maximum(qb, qc)), 0) - r
    return np.where(hk < 0.02, 1.0, d)

# ------------------------------------------------------------------ pieces
class Spec:
    def __init__(s, name, fw, fh, bounds, sdf, win=None, per=0.0, seed=1, uoff=0.0, voff=0.0, cyl=None, damp=1.0, moss=1.0):
        s.name, s.fw, s.fh, s.bounds, s.sdf, s.win, s.per, s.seed, s.uoff, s.voff, s.cyl, s.damp, s.moss = name, fw, fh, bounds, sdf, win, per, seed, uoff, voff, cyl, damp, moss
    def field(s, P):
        d = s.sdf(P); w = 1.0 if s.win is None else s.win(P)
        n = 0.65 * noise(P, 5, s.seed + 1, s.per) + 0.35 * noise(P, 13, s.seed + 2, s.per)
        return d + 0.065 * w * (n - 0.5)

EDGES = {'N': 1, 'E': 2, 'S': 4, 'W': 8}
def cw_spec(mask, v):
    name = 'cw_m%d_v%d' % (mask, v); dmg = 0.8 if v == 0 else 1.2; ex = {e: bool(mask & b) for e, b in EDGES.items()}
    slitE = ex['E'] and v == 1 and rnd(name + ':sE') < 0.7; slitS = ex['S'] and v == 1 and rnd(name + ':sS') < 0.7
    def sdf(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        d = box(P, (0.5, 0.5, H / 2), (0.5, 0.5, H / 2), 0.0)
        for e in 'NESW':
            if not ex[e]: continue
            along = x if e in 'NS' else y; across = y if e in 'NS' else x
            out = {'N': -1, 'W': -1, 'E': 1, 'S': 1}[e]; edge = 0.0 if out < 0 else 1.0
            c = np.array([0.5, 0.5, 0.15]); c[0 if e in 'EW' else 1] = edge; h = np.array([0.5, 0.5, 0.15]); h[0 if e in 'EW' else 1] = 0.05
            d = np.minimum(d, box(P, c, h, 0.01))                                         # plinth
            c = np.array([0.5, 0.5, H - 0.07]); c[0 if e in 'EW' else 1] = edge; h = np.array([0.5, 0.5, 0.07]); h[0 if e in 'EW' else 1] = 0.035
            d = np.minimum(d, box(P, c, h, 0.008))                                        # string course under the parapet
            ac = 0.18 if out < 0 else 0.82; k = np.floor(along / 0.5).astype(int)
            m = mer_box(((along % 0.5) - 0.25), across, z, ac, H, hk_lookup(name + ':' + e, k, 2, dmg))
            d = np.minimum(d, np.where(np.abs(along - 0.5) < 0.5, m, 1.0))
        for (a, b, cx, cy) in (('N', 'E', 0.82, 0.18), ('E', 'S', 0.82, 0.82), ('S', 'W', 0.18, 0.82), ('W', 'N', 0.18, 0.18)):
            if ex[a] and ex[b]:
                hk = 1.0 if rnd(name + ':c' + a + b) > 0.12 * dmg else 0.5
                d = np.minimum(d, box(P, (cx, cy, H + MER * hk / 2), (0.18, 0.18, MER * hk / 2), 0.012))
        if slitE: d = sub(d, box(P, (0.91, 0.5, 1.45), (0.12, 0.04, 0.30)))
        if slitS: d = sub(d, box(P, (0.5, 0.91, 1.45), (0.04, 0.12, 0.30)))
        return d
    def win(P):
        w = np.ones(len(P)); x, y = P[:, 0], P[:, 1]
        for e, dist in (('N', y), ('E', 1 - x), ('S', 1 - y), ('W', x)):
            if not ex[e]: w = w * smooth(0.0, 0.08, dist)                                 # solid contact with a neighbouring wall block
        return w
    return Spec(name, 1, 1, (-0.07, 1.07, -0.07, 1.07, H + MER + 0.1), sdf, win, per=1.0, seed=11 + v * 7, uoff=0.5 * v, voff=0.37 * v)

def tower_spec(v):
    name = 'tower_v%d' % v; cx = cy = 1.5; R = 1.35; zb = 3.3; n = 12; dmg = 1.0 if v == 0 else 1.5
    hk = np.array([hk_of('%s:%d' % (name, i), dmg) for i in range(n)])
    slits = [(0.35, 1.5), (1.1, 2.3), (1.85, 1.1)] if v == 0 else [(0.1, 2.2), (0.8, 1.4), (1.5, 2.4), (2.15, 1.2)]
    def sdf(P):
        dx, dy, z = P[:, 0] - cx, P[:, 1] - cy, P[:, 2]; r = np.hypot(dx, dy); ang = np.arctan2(dy, dx)
        rz = R + 0.14 * np.clip(1 - z / 0.6, 0, 1) ** 2
        d = np.maximum(r - rz, np.maximum(-z, z - zb))
        d = np.minimum(d, np.maximum(r - (R + 0.16), np.maximum(zb - 0.3 - z, z - zb)))             # corbel
        d = np.minimum(d, np.maximum(r - (R + 0.05), np.abs(z - 1.7) - 0.06))                       # string course
        step = 2 * np.pi / n; k = np.round(ang / step).astype(int); da = ang - k * step
        ring = np.maximum(r - (R + 0.16), (R - 0.32) - r); lat = r * (np.abs(da) - 0.17)
        top = zb + MER * np.where(hk[k % n] < 0.02, 0, hk[k % n]) * 1.1
        m = np.maximum(np.maximum(ring, lat), np.maximum(zb - z, z - top))
        d = np.minimum(d, np.where(hk[k % n] < 0.02, 1.0, m))
        for a, zc in slits:                                                                        # a = absolute angle (rad); the camera looks from 0.785
            dd = ((ang - a + np.pi) % (2 * np.pi)) - np.pi
            d = sub(d, np.maximum(np.maximum(np.abs(r * dd) - 0.04, np.abs(z - zc) - 0.27), (R - 0.25) - r))
        return d
    return Spec(name, 3, 3, (0.0, 3.0, 0.0, 3.0, zb + MER * 1.1 + 0.1), sdf, None, per=0.0, seed=31 + v * 5, uoff=0.3 * v, cyl=(cx, cy, R))

def gate_spec(v):
    name = 'gatetower_v%d' % v; c = 1.0; hw = 0.90; zb = 2.95; dmg = 1.0 if v == 0 else 1.5
    def sdf(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        d = box(P, (c, c, zb / 2), (hw, hw, zb / 2), 0.012)
        d = np.minimum(d, box(P, (c, c, 0.16), (hw + 0.07, hw + 0.07, 0.16), 0.012))
        d = np.minimum(d, box(P, (c, c, 1.6), (hw + 0.035, hw + 0.035, 0.06), 0.008))
        d = np.minimum(d, box(P, (c, c, zb - 0.14), (hw + 0.1, hw + 0.1, 0.14), 0.012))             # corbelled top
        edge = c + hw + 0.1 - 0.17
        for s, side in ((-1, 'N'), (1, 'S')):                                                      # runs along x at y = 1 -/+ edge
            k = np.floor(x / 0.5).astype(int)
            d = np.minimum(d, np.where((x > 0.0) & (x < 2.0), mer_box((x % 0.5) - 0.25, y, z, c + s * (hw + 0.1 - 0.17), zb, hk_lookup(name + side, k, 4, dmg)), 1.0))
        for s, side in ((-1, 'W'), (1, 'E')):
            k = np.floor(y / 0.5).astype(int)
            d = np.minimum(d, np.where((y > 0.0) & (y < 2.0), mer_box((y % 0.5) - 0.25, x, z, c + s * (hw + 0.1 - 0.17), zb, hk_lookup(name + side, k, 4, dmg)), 1.0))
        for sx in (-1, 1):
            for sy in (-1, 1):
                d = np.minimum(d, box(P, (c + sx * (hw + 0.1 - 0.17), c + sy * (hw + 0.1 - 0.17), zb + MER / 2), (0.17, 0.17, MER / 2), 0.012))
        ys = (0.7, 1.3) if v == 0 else (0.55, 1.0, 1.45)
        for yy in ys:
            d = sub(d, box(P, (c + hw - 0.1, yy, 1.5 if yy != 1.0 else 2.2), (0.12, 0.04, 0.34)))
        for xx in (1.0, 1.5) if v == 0 else (0.75, 1.3):
            d = sub(d, box(P, (xx, c + hw - 0.1, 1.5 if xx != 1.0 else 2.2), (0.04, 0.12, 0.34)))
        return d
    return Spec(name, 2, 2, (0.0, 2.0, 0.0, 2.0, zb + MER + 0.1), sdf, None, per=0.0, seed=41 + v * 5, uoff=0.4 * v)

def parapet_spec(axis, v):
    name = 'parapet_%s_v%d' % (axis, v)
    notch = [None, (0.55, 0.20, 0.5), (0.25, 0.14, 0.4)][v]
    def sdf(P):
        Q = P if axis == 'x' else P[:, [1, 0, 2]]
        d = box(Q, (0.5, 0.0, 0.19), (0.5, 0.15, 0.19), 0.012)
        d = np.minimum(d, box(Q, (0.5, 0.0, 0.43), (0.5, 0.18, 0.045), 0.010))
        if notch: d = sub(d, box(Q, (notch[0], 0.0 if v == 1 else 0.17, 0.47), (notch[1] / 2, 0.12, notch[2] * 0.12 + 0.02)))
        return d
    def win(P): t = P[:, 0] if axis == 'x' else P[:, 1]; return smooth(0.0, 0.07, np.minimum(t, 1 - t))
    b = (-0.02, 1.02, -0.22, 0.22, 0.55) if axis == 'x' else (-0.22, 0.22, -0.02, 1.02, 0.55)
    return Spec(name, 1, 1, b, sdf, win, per=1.0, seed=51 + v * 3 + (13 if axis == 'y' else 0), uoff=0.25 * v, voff=0.2 * v)

def post_spec():
    def sdf(P):
        d = box(P, (0, 0, 0.07), (0.30, 0.30, 0.07), 0.01)
        d = np.minimum(d, box(P, (0, 0, 0.40), (0.24, 0.24, 0.34), 0.012))
        d = np.minimum(d, box(P, (0, 0, 0.775), (0.31, 0.31, 0.055), 0.010))
        return np.minimum(d, box(P, (0, 0, 0.87), (0.20, 0.20, 0.03), 0.008))
    return Spec('bridgepost_v0', 1, 1, (-0.34, 0.34, -0.34, 0.34, 0.95), sdf, None, per=0.0, seed=61, uoff=0.1)

def make(name):
    if name.startswith('cw_m'): m, v = name[4:].split('_v'); return cw_spec(int(m), int(v))
    if name.startswith('tower_v'): return tower_spec(int(name[-1]))
    if name.startswith('gatetower_v'): return gate_spec(int(name[-1]))
    if name.startswith('parapet_'): return parapet_spec(name[8], int(name[-1]))
    if name == 'bridgepost_v0': return post_spec()
    raise KeyError(name)
ALL = ['cw_m%d_v%d' % (m, v) for m in range(16) for v in (0, 1)] + ['tower_v0', 'tower_v1', 'gatetower_v0', 'gatetower_v1'] + \
      ['parapet_%s_v%d' % (a, v) for a in 'xy' for v in range(3)] + ['bridgepost_v0']

# ------------------------------------------------------------------ shading
def albedo(spec, P, N):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; per = spec.per
    top = N[:, 2] > 0.7
    if spec.cyl:
        cx, cy, R = spec.cyl; th = np.arctan2(y - cy, x - cx); u = (th * R) / 2.0 + spec.uoff; v = 1.0 - z / 2.0
        col = v1.sample('tex_ashlar_a.webp', u, v)
        tt = v1.sample('tex_ashlar_a.webp', (x - cx) / 2 + 0.5, (y - cy) / 2 + 0.5); col[top] = tt[top]
    else:
        xs = (np.abs(N[:, 0]) > np.abs(N[:, 1])) & ~top
        um = np.where(xs, y, x); tri = lambda t: 1 - np.abs(2 * (t % 1.0) - 1) if per else t / 2.0
        tu = lambda t: (spec.uoff + 0.5 * tri(t)) if per else (spec.uoff + t / 2.0)
        u = np.where(top, tu(x), tu(um)); vv = np.where(top, (0.13 + spec.voff + 0.5 * tri(y)) if per else (y / 2.0 + 0.13), 1.0 - z / 2.0 + spec.voff)
        col = v1.sample('tex_ashlar_a.webp', u, vv)
    col = col * np.array([0.80, 0.81, 0.83])
    s = spec.seed
    tone = 1 + 0.16 * (noise(P, 3, s + 3, per) - 0.5) + 0.10 * (noise(P, 11, s + 4, per) - 0.5)
    course = np.floor((z + 0.04 * spec.voff) / 0.2857)
    tone = tone * (1 + 0.07 * (np.array([rnd('c%d:%d' % (int(c), s)) for c in range(-1, 24)])[np.clip(course.astype(int) + 1, 0, 24)] - 0.5))
    col = col * tone[:, None]
    damp = np.clip(1 - z / 0.75, 0, 1) ** 1.2 * (0.55 + 0.45 * noise(P, 5, s + 5, per)) * spec.damp
    col = col * (1 - 0.42 * damp)[:, None] + damp[:, None] * np.array([-0.012, 0.016, -0.02])
    mv = 0.60 * noise(P, 23, s + 6, per) + 0.40 * noise(P, 9, s + 7, per) + 0.30 * damp + 0.07 * top
    m = smooth(0.66, 0.80, mv) * 0.85 * spec.moss
    col = col * (1 - m[:, None]) + m[:, None] * (np.array([0.30, 0.38, 0.20]) * (0.8 + 0.4 * noise(P, 31, s + 8, per))[:, None])
    li = smooth(0.86, 0.92, noise(P, 29, s + 9, per)) * 0.7 * spec.moss
    col = col * (1 - li[:, None]) + li[:, None] * np.array([0.58, 0.60, 0.40])
    return np.clip(col, 0, 1)

LD = v1.LDIR
def render(name, scale=2):
    spec = make(name); f = spec.field
    x0, x1, y0, y1, zmax = spec.bounds
    cs = [((x - y) * 32, (x + y) * 16 - z * ZK) for x in (x0, x1) for y in (y0, y1) for z in (0, zmax)]
    xmin, xmax = min(c[0] for c in cs), max(c[0] for c in cs); ymin, ymax = min(c[1] for c in cs), max(c[1] for c in cs)
    ox, oy = int(np.ceil(-xmin)) + 3, int(np.ceil(-ymin)) + 3; W1, H1 = ox + int(np.ceil(xmax)) + 3, oy + int(np.ceil(ymax)) + 3
    W, Hh = W1 * scale, H1 * scale; jj, ii = np.mgrid[0:Hh, 0:W]
    X = (ii + 0.5) / scale - ox; Y = (jj + 0.5) / scale - oy
    xx = (X / 32 + Y / 16) / 2; yy = (Y / 16 - X / 32) / 2
    P0 = np.stack([xx.ravel(), yy.ravel(), np.zeros(xx.size)], 1)
    keep = (P0[:, 0] > x0 - 3.5) & (P0[:, 0] < x1 + 3.5) & (P0[:, 1] > y0 - 3.5) & (P0[:, 1] < y1 + 3.5)       # a ray from outside the footprint region can still hit tall pieces
    u = np.array([1, 1, 0.8165]); u /= np.linalg.norm(u)
    P = P0 + ((zmax + 0.4) / u[2]) * u; alive = np.ones(len(P), bool); hit = np.zeros(len(P), bool)
    for _ in range(170):
        idx = np.where(alive)[0]
        if not idx.size: break
        d = f(P[idx]); h = d < 0.002
        hit[idx[h]] = True; alive[idx[h]] = False
        mv = idx[~h]; P[mv] -= u * np.maximum(d[~h] * 0.8, 0.004)[:, None]
        alive[mv[P[mv, 2] < -0.02]] = False
    hi = np.where(hit & (P[:, 2] > -0.01))[0]; Ph = P[hi]
    Nh = np.zeros_like(Ph)
    for k in range(3):
        e = np.zeros(3); e[k] = 0.012; Nh[:, k] = f(Ph + e) - f(Ph - e)
    Nh /= np.maximum(np.linalg.norm(Nh, axis=1, keepdims=True), 1e-9)
    alb = albedo(spec, Ph, Nh)
    sh = np.ones(len(hi)); t = 0.03
    for _ in range(12):
        d = f(Ph + Nh * 0.01 + LD * t); sh = np.minimum(sh, np.clip(d / (0.12 * t + 0.01) * 0.9, 0, 1)); t += 0.07 + t * 0.12
    ao = np.zeros(len(hi))
    for k, dist in enumerate((0.06, 0.14, 0.3)): ao += (dist - np.clip(f(Ph + Nh * dist), 0, dist)) / dist / (2 ** k)
    ao = np.clip(1 - ao * 0.55, 0.3, 1); dif = np.clip((Nh * LD).sum(1), 0, 1)
    light = (0.40 + 0.62 * dif * (0.35 + 0.65 * sh)) * ao
    img = np.zeros((Hh * W, 4)); img[hi, :3] = np.clip(alb * light[:, None] * 1.28, 0, 1); img[hi, 3] = 1.0
    return Image.fromarray((img.reshape(Hh, W, 4) * 255).astype(np.uint8), 'RGBA'), (ox, oy), (spec.fw, spec.fh)

def _job(name):
    raw, piv, fp = render(name); os.makedirs(os.path.join(WORK, 'raw'), exist_ok=True); raw.save(os.path.join(WORK, 'raw', name + '.png'))
    json.dump({'pivot': piv, 'fp': fp}, open(os.path.join(WORK, 'raw', name + '.json'), 'w')); print(name, raw.size, flush=True); return name

def reduce_all(names, colours=72):
    """2x -> 1x with kit_pack's alpha-weighted reduction and grade, then ONE shared palette for the whole set"""
    red = {}
    for n in names:
        rgb, A, B = kit_pack.reduce2x(Image.open(os.path.join(WORK, 'raw', n + '.png'))); red[n] = (kit_pack.grade(rgb, 'wall'), B >= 0.5)
    allpx = np.concatenate([rgb[body] for rgb, body in red.values()])
    side = int(np.ceil(np.sqrt(len(allpx)))); pad = np.zeros((side * side, 3)); pad[:len(allpx)] = allpx; pad[len(allpx):] = allpx[0]
    pal = Image.fromarray((pad.reshape(side, side, 3) * 255).astype(np.uint8), 'RGB').quantize(colors=colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out = {}
    for n, (rgb, body) in red.items():
        q = np.asarray(Image.fromarray((rgb * 255).astype(np.uint8), 'RGB').quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB'))
        a = np.zeros(rgb.shape[:2] + (4,), np.uint8); a[body, :3] = q[body]; a[body, 3] = 255; out[n] = Image.fromarray(a, 'RGBA')
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--finish-only', action='store_true'); a = ap.parse_args()
    names = a.only.split(',') if a.only else ALL
    if not a.finish_only:
        if a.jobs > 1:
            import multiprocessing as mp
            with mp.Pool(a.jobs) as pool: list(pool.imap_unordered(_job, names))
        else:
            for n in names: _job(n)
    have = [n for n in ALL if os.path.exists(os.path.join(WORK, 'raw', n + '.png'))]
    out = reduce_all(have); pd = os.path.join(OUT, 'pieces'); os.makedirs(pd, exist_ok=True); man = {}
    for n in have:
        im = out[n]; path = os.path.join(pd, n + '.png'); im.save(path, optimize=True); meta = json.load(open(os.path.join(WORK, 'raw', n + '.json')))
        man[n] = {'name': n, 'footprint': list(meta['fp']), 'pivot': list(meta['pivot']), 'size': list(im.size), 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()}
    json.dump({'kit': 'abeerdoom-stone-v2', 'pivot_convention': 'pivot = the pixel of the PNG that lands on screen point (SX(x,y), SY(x,y)) of the footprint north corner (x,y) = min x, min y of the piece at tile (x,y); draw at (SX-pivotX, SY-pivotY)',
               'mask_convention': 'cw_m<mask>: bit 1 north (y-1), 2 east (x+1), 4 south (y+1), 8 west (x-1); an edge has merlons when that neighbour is not wall',
               'pieces': man}, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    print('wrote', len(man), 'pieces,', sum(os.path.getsize(os.path.join(pd, n + '.png')) for n in man) // 1024, 'KB')
if __name__ == '__main__': main()
