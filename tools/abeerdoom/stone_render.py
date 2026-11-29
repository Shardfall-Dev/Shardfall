#!/usr/bin/env python3
"""Abeerdoom grey castle stone v1: renders the calibration pieces without Blender.

    python3 tools/abeerdoom/stone_render.py [--out assets/art/abeerdoom/stone-v1/pieces] [--only id,id]

Pieces are modelled as signed-distance fields (metres, game axes), ray-marched with the envkit camera contract
(docs/art/ENVKIT_WORLD_V1.md: yaw 45, elevation 30, orthographic, screen X = (x-y)*32, Y = (x+y)*16 - z*39.19, 1 tile = 1 m),
textured with the Ludo ashlar and flagstone tiles in assets/art/abeerdoom/stone-v1/ludo/ (triplanar, so the courses are painted
art, not procedural), lit like the envkit (sun from the screen's left and front: +y faces lit, +x faces shaded) with a soft
shadow and ambient occlusion, rendered at 2x and reduced with tools/envkit/kit_pack.py's pixel treatment (no outline: walls tile).
Every sprite's pivot is the tile's top vertex (the same point as a 64x32 ground tile's top corner), so one sprite = one tile.
Needs numpy and Pillow only. A bpy version of the same pieces can replace this later; the contract (names, pivots) stays.
"""
import os, sys, json, argparse, hashlib
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'envkit'))
import kit_pack
KIT = os.path.join(ROOT, 'assets', 'art', 'abeerdoom', 'stone-v1')
ZK = 39.19                       # screen px per metre of height
H = 2.5                          # wall body height (m); merlons add 0.42 -> about 114 px
T = 0.72                         # curtain wall thickness (m)
MERLON = 0.42

# ---------------------------------------------------------------- sdf helpers (P is (N,3))
def box(P, c, h, r=0.0):
    q = np.abs(P - np.array(c)) - np.array(h) + r
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - r
def sub(a, b): return np.maximum(a, -b)
def inter(a, b): return np.maximum(a, b)
def circ2(u, v, cu, cv, r): return np.hypot(u - cu, v - cv) - r
def rect2(u, v, cu, cv, hu, hv):
    qu, qv = np.abs(u - cu) - hu, np.abs(v - cv) - hv
    return np.hypot(np.maximum(qu, 0), np.maximum(qv, 0)) + np.minimum(np.maximum(qu, qv), 0)
def merlons(P, y0, thick, z0):
    """a battlement run along x for one tile: merlons [.08,.42] and [.58,.92], period .5 so tiles join with equal gaps"""
    q = np.array(P); q[:, 0] = ((P[:, 0] - 0.0) % 0.5) - 0.25
    d = box(q, (0.0, y0, z0 + MERLON / 2), (0.17, thick / 2, MERLON / 2), 0.008)
    return inter(d, np.abs(P[:, 0] - 0.5) - 0.5)

def wall_run(P):
    """a straight curtain wall along x through the tile centre"""
    b = box(P, (0.5, 0.5, H / 2), (0.5, T / 2, H / 2), 0.01)
    b = np.minimum(b, box(P, (0.5, 0.5, 0.18), (0.5, T / 2 + 0.05, 0.18), 0.01))           # plinth
    b = np.minimum(b, box(P, (0.5, 0.5, H - 0.07), (0.5, T / 2 + 0.035, 0.07), 0.008))     # string course under the parapet
    return np.minimum(b, merlons(P, 0.5, T, H))

def sdf_wall(P): return wall_run(P)
def sdf_slit(P):
    d = wall_run(P)
    for s in (-1, 1):
        d = sub(d, box(P, (0.5, 0.5 + s * T / 2, 1.5), (0.035, 0.16, 0.3)))
    return d

def sdf_corner(P):
    arm_x = inter(wall_run(P), -(P[:, 0] - 0.5 + 0.0))                     # keep x >= 0.5
    arm_y = inter(wall_run(P[:, [1, 0, 2]]), -(P[:, 0] * 0 + P[:, 1] - 0.5 + 0.0)) # swapped copy, keep y >= 0.5
    d = np.minimum(arm_x, arm_y)
    zt = H + 0.28
    pil = box(P, (0.5, 0.5, zt / 2), (0.46, 0.46, zt / 2), 0.012)
    pil = np.minimum(pil, box(P, (0.5, 0.5, 0.18), (0.51, 0.51, 0.18), 0.01))
    pil = np.minimum(pil, box(P, (0.5, 0.5, H - 0.07), (0.495, 0.495, 0.07), 0.008))
    ring = sub(box(P, (0.5, 0.5, zt + 0.2), (0.46, 0.46, 0.2), 0.008), box(P, (0.5, 0.5, zt + 0.2), (0.26, 0.26, 0.3)))
    ring = sub(ring, box(P, (0.5, 0.5, zt + 0.2), (0.08, 0.6, 0.3)))
    ring = sub(ring, box(P, (0.5, 0.5, zt + 0.2), (0.6, 0.08, 0.3)))
    return np.minimum(d, np.minimum(pil, ring))

ARCH_W, ARCH_SPRING = 0.33, 1.5
def _opening(P):
    u, v = P[:, 0], P[:, 2]
    return np.minimum(rect2(u, v, 0.5, ARCH_SPRING / 2 - 0.05, ARCH_W, ARCH_SPRING / 2 + 0.05), circ2(u, v, 0.5, ARCH_SPRING, ARCH_W))
def _archframe(P):
    u, v = P[:, 0], P[:, 2]
    outer = np.minimum(rect2(u, v, 0.5, ARCH_SPRING / 2, 0.5, ARCH_SPRING / 2), circ2(u, v, 0.5, ARCH_SPRING, 0.5))
    ring = sub(outer, _opening(P))
    return inter(ring, np.abs(P[:, 1] - 0.5) - (T / 2 + 0.05))
def sdf_arch(P):
    d = sub(wall_run(P), _opening(P))
    return np.minimum(d, sub(_archframe(P), _opening(P)))

DECK, PAR_H = 0.9, 0.82
def _bridge_open(P):
    u, v = P[:, 0], P[:, 2]
    return np.minimum(rect2(u, v, 0.5, 0.0, 0.34, 0.24), circ2(u, v, 0.5, 0.24, 0.34))
def sdf_bridge(P):
    body = box(P, (0.5, 0.5, DECK / 2), (0.5, 0.5, DECK / 2), 0.01)
    body = sub(body, _bridge_open(P))
    for y0 in (0.1, 0.9):
        body = np.minimum(body, box(P, (0.5, y0, DECK + PAR_H / 2), (0.5, 0.1, PAR_H / 2), 0.01))
        body = np.minimum(body, box(P, (0.5, y0, DECK + PAR_H - 0.04), (0.5, 0.125, 0.045), 0.008))   # coping
        for x0 in (0.06, 0.94):
            body = np.minimum(body, box(P, (x0, y0, DECK + 0.45), (0.06, 0.14, 0.45), 0.01))       # half posts: two tiles make one post
            body = np.minimum(body, box(P, (x0, y0, DECK + 0.93), (0.07, 0.155, 0.05), 0.008))
    return body

PIECES = {   # id: (sdf, zmax, texture phase on (x, y) as tile parity offsets, kind)
    'wall_x_a': (sdf_wall, 3.0, (0, 0)), 'wall_x_b': (sdf_wall, 3.0, (1, 0)),
    'wall_y_a': (lambda P: sdf_wall(P[:, [1, 0, 2]]), 3.0, (0, 0)), 'wall_y_b': (lambda P: sdf_wall(P[:, [1, 0, 2]]), 3.0, (0, 1)),
    'wall_x_slit': (sdf_slit, 3.0, (0, 0)),
    'corner_se': (sdf_corner, 3.35, (0, 0)),
    'arch_x': (sdf_arch, 3.0, (0, 0)),
    'bridge_x': (sdf_bridge, 1.9, (0, 0)),
}

# ---------------------------------------------------------------- textures and shading
_tex = {}
def tex(name):
    if name not in _tex:
        im = Image.open(os.path.join(KIT, 'ludo', name)).convert('RGB').resize((512, 512), Image.LANCZOS)
        _tex[name] = np.asarray(im, float) / 255.0
    return _tex[name]
def sample(name, u, v):
    t = tex(name); n = t.shape[0]
    fu, fv = (u % 1.0) * n - 0.5, (v % 1.0) * n - 0.5
    i0, j0 = np.floor(fu).astype(int), np.floor(fv).astype(int); a, b = (fu - i0)[:, None], (fv - j0)[:, None]
    g = lambda i, j: t[j % n, i % n]
    return (g(i0, j0) * (1 - a) + g(i0 + 1, j0) * a) * (1 - b) + (g(i0, j0 + 1) * (1 - a) + g(i0 + 1, j0 + 1) * a) * b

def albedo(pid, P, N, phase):
    """triplanar-by-dominant-axis; the course texture spans 2 m along the wall so pieces come in two phases"""
    X, Y, Z = P[:, 0] + phase[0], P[:, 1] + phase[1], P[:, 2]
    top = N[:, 2] > 0.7; xs = (np.abs(N[:, 0]) > np.abs(N[:, 1])) & ~top
    u = np.where(top, X, np.where(xs, Y, X)); v = np.where(top, Y, 1.0 - Z)
    col = sample('tex_ashlar_a.webp', u / 2.0, v / 2.0)
    if pid.startswith('bridge'):
        deck = top & (np.abs(Z - DECK) < 0.02) & (P[:, 1] > 0.2) & (P[:, 1] < 0.8)
        if deck.any(): col[deck] = sample('tex_flagstone.webp', X[deck] / 1.2, Y[deck] / 1.2)
    col = col * np.array([0.80, 0.81, 0.83])                       # cool it and take it down to castle grey
    if pid == 'arch_x':
        on_y = (np.abs(N[:, 1]) > 0.7); dx, dz = P[:, 0] - 0.5, P[:, 2] - ARCH_SPRING
        r = np.hypot(dx, dz); ring = on_y & (np.abs(P[:, 1] - 0.5) > T / 2 + 0.02) & (_archframe(P) < 0.01)
        col[ring] = col[ring] * 1.10 + 0.02
        ang = np.arctan2(dz, dx); step = np.pi / 11
        joint = ring & (dz > 0) & (np.abs(((ang + step / 2) % step) - step / 2) * np.maximum(r, 0.2) < 0.006)
        joint |= ring & (dz <= 0) & (np.abs(((P[:, 2] + 0.1) % 0.3) - 0.15) > 0.145)
        col[joint] *= 0.45
    return np.clip(col, 0, 1)

LDIR = np.array([-0.25, 0.55, 0.8]); LDIR /= np.linalg.norm(LDIR)
def normals(f, P, e=0.004):
    g = np.zeros_like(P)
    for k in range(3):
        d = np.zeros(3); d[k] = e; g[:, k] = f(P + d) - f(P - d)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

def render(pid, scale=2):
    f, zmax, phase = PIECES[pid]
    ox, oy = 37.0, zmax * ZK + 4.0                                   # pivot (tile top vertex) in 1x pixels
    W1, H1 = 74, int(zmax * ZK + 32 + 10)
    W, Hh = W1 * scale, H1 * scale
    jj, ii = np.mgrid[0:Hh, 0:W]
    X = (ii + 0.5) / scale - ox; Y = (jj + 0.5) / scale - oy
    x0 = (X / 32 + Y / 16) / 2; y0 = (Y / 16 - X / 32) / 2          # ray point on the z = 0 plane
    P0 = np.stack([x0.ravel(), y0.ravel(), np.zeros(x0.size)], 1)
    u = np.array([1, 1, 0.8165]); u /= np.linalg.norm(u)
    s = (zmax + 0.4) / u[2]; P = P0 + s * u; alive = np.ones(len(P), bool); hit = np.zeros(len(P), bool)
    for _ in range(140):
        idx = np.where(alive)[0]
        if not idx.size: break
        d = f(P[idx]); h = d < 0.0015
        hit[idx[h]] = True; alive[idx[h]] = False
        mv = idx[~h]; P[mv] -= u * np.maximum(d[~h], 0.002)[:, None]
        out = P[mv, 2] < -0.02; alive[mv[out]] = False
    alive[:] = False
    hi = np.where(hit & (P[:, 2] > -0.01))[0]
    Ph = P[hi]; Nh = normals(f, Ph)
    alb = albedo(pid, Ph, Nh, phase)
    # soft sun shadow and ambient occlusion
    sh = np.ones(len(hi)); t = 0.02
    for _ in range(14):
        d = f(Ph + Nh * 0.01 + LDIR * t); sh = np.minimum(sh, np.clip(d / (0.12 * t + 0.01) * 0.9, 0, 1)); t += max(d.min() * 0 + 0.0, 0) + 0.07 + t * 0.12
    ao = np.zeros(len(hi))
    for k, dist in enumerate((0.06, 0.14, 0.3)):
        ao += (dist - np.clip(f(Ph + Nh * dist), 0, dist)) / dist / (2 ** k)
    ao = np.clip(1 - ao * 0.55, 0.3, 1)
    dif = np.clip((Nh * LDIR).sum(1), 0, 1)
    light = (0.40 + 0.62 * dif * (0.35 + 0.65 * sh)) * ao
    col = np.clip(alb * light[:, None] * 1.28, 0, 1)
    img = np.zeros((Hh * W, 4)); img[hi, :3] = col; img[hi, 3] = 1.0
    im = Image.fromarray((img.reshape(Hh, W, 4) * 255).astype(np.uint8), 'RGBA')
    return im, (int(ox), int(oy))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=os.path.join(KIT, 'pieces')); ap.add_argument('--only')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    ids = a.only.split(',') if a.only else list(PIECES)
    mf = {}
    for pid in ids:
        raw, piv = render(pid)
        spr, _, _ = kit_pack.pixelate(pid, raw, 'wall')
        bb = spr.getbbox(); path = os.path.join(a.out, pid + '.png'); spr.save(path)
        mf[pid] = {'file': pid + '.png', 'size': list(spr.size), 'pivot': list(piv), 'bbox': list(bb), 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()}
        print(pid, spr.size, piv, bb)
    mp = os.path.join(a.out, '..', 'manifest.json'); old = json.load(open(mp)) if os.path.exists(mp) else {}
    old.update({'kit': 'abeerdoom-stone-v1', 'contract': 'pivot = the tile top vertex (x,y) = (0,0) corner of the 64x32 diamond, in sprite pixels; one sprite per tile; x pieces run along x, y pieces along y; _a/_b are the two 2 m texture phases (tile parity of x for x pieces, of y for y pieces)'})
    old.setdefault('pieces', {}).update(mf); json.dump(old, open(mp, 'w'), indent=1)
if __name__ == '__main__': main()
