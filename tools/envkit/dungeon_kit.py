"""Shardfall dungeons (kit dungeon-v1): each dungeon's own floor, walls and stairs, the shadow at a wall's foot, and Hollowdeep's water.

    python3 tools/envkit/dungeon_kit.py --out work/envkit/dungeon-v1/raw [--only bell]
    python3 tools/envkit/kit_pack.py --kit dungeon-v1 --raw work/envkit/dungeon-v1/raw

Needs numpy and Pillow only. The stone is assets/art/envkit/textures-v2/dun_<d>_*.webp (tools/envkit/textures_v2.py); the shapes are
ray-marched height fields under the envkit camera (screen X = (x-y)*32, Y = (x+y)*16 - z*39.19, 1 tile = 1 m), light from the left.
Every sprite's pivot is its tile's top corner. src/dungeonart.js draws them:
  dun_<d>_f<i><j>            floor, one texture over 4x4 tiles
  dun_<d>_w<i><j>_<sides>    a block of wall; <i><j> = its place in the 2 m texture, so the courses run on from block to block;
                             <sides> = bit 1: its x+ side is open, bit 2: its y+ side is open
  dun_<d>_up_x, _up_y, _dn_x, _dn_y   stairs climbing toward x- / y-, or going down toward x+ / y+
  dun_shade_x, dun_shade_y   shadow of a wall on the x- / y- side; dun_water_<i><j>, dun_bank_<side><v>  water and its edge
"""
import argparse, json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_ground as KG
import world_ground as WGR

V2 = WGR.V2_DIR; ZK = 39.19; S = 4; WALL_H = .95
DUN = ('bell', 'keep', 'hollow', 'gilt', 'sorrow', 'wyrm')
REL = {'bell': .05, 'keep': .03, 'hollow': .13, 'gilt': .045, 'sorrow': .045, 'wyrm': .05}   # how far the stones stand out (m)
CAP = {'bell': .92, 'keep': .9, 'hollow': .82, 'gilt': .9, 'sorrow': .9, 'wyrm': .84}        # brightness of a wall's top

def img(name, mode='RGB'): return np.asarray(Image.open(os.path.join(V2, name + '.webp')).convert(mode)).astype(np.float32)

def at(t, u, v):
    """sample a periodic texture; u, v in repeats"""
    n = t.shape[0]; return t[np.floor(v * n).astype(int) % n, np.floor(u * n).astype(int) % n]

def march(w, h, ax, ay, solid, z1, z0, dz=.008):
    """first point of solid(U, V, z) along each pixel's ray, from z1 down to z0 -> hit, U, V, z (S x S samples per pixel)"""
    i, j = np.meshgrid((np.arange(w * S) + .5) / S - ax, (np.arange(h * S) + .5) / S - ay); sx, sy = i / 32, j / 16
    hit = np.zeros(sx.shape, bool); U, V, Z = (np.zeros(sx.shape, np.float32) for _ in range(3))
    for z in np.arange(z1, z0 - 1e-9, -dz):
        a = sy + z * ZK / 16; u, v = (a + sx) / 2, (a - sx) / 2
        new = ~hit & solid(u, v, z)
        U[new], V[new], Z[new] = u[new], v[new], z; hit |= new
    return hit, U, V, Z

def reduce(col, mask, colours=40):
    """S x S samples -> one pixel, in a small palette (hard edges, like every other kit sprite)"""
    H, W = mask.shape[0] // S, mask.shape[1] // S; q = lambda a: a.reshape(H, S, W, S, -1).mean(axis=(1, 3))
    m = q(mask.astype(np.float32)); c = q(col * mask[..., None]) / np.maximum(m, 1e-6); o = np.zeros((H, W, 4), np.uint8); on = m[..., 0] >= .5
    c = np.clip(c, 0, 255).astype(np.uint8); im = Image.fromarray(c).quantize(colors=colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    o[on, :3] = np.asarray(im)[on]; o[on, 3] = 255; return o

class Kit:
    def __init__(k, out): k.out, k.meta = out, {}
    def save(k, pid, o, ax, ay):
        Image.fromarray(o, 'RGBA').save(os.path.join(k.out, pid + '.png')); k.meta[pid] = {'w': o.shape[1], 'h': o.shape[0], 'ax': ax, 'ay': ay, 'kind': 'ground'}

def floors(k, d):
    t = img(f'dun_{d}_floor'); pal = Image.fromarray(t.astype(np.uint8)).quantize(colors=48, method=Image.Quantize.MEDIANCUT)
    tiles(k, t, lambda i, j: f'dun_{d}_f{i}{j}', pal)

def tiles(k, t, name, pal):
    ii, jj = np.meshgrid(np.arange(64 * S) + .5, np.arange(33 * S) + .5); sx, sy = (ii - 32 * S) / (32 * S), (jj - S) / (16 * S)
    u, v = (sx + sy) / 2, (sy - sx) / 2; ins = (u >= -.015) & (u < 1.015) & (v >= -.015) & (v < 1.015)
    for i in range(4):
        for j in range(4):
            c = at(t, (u + i) / 4, (v + j) / 4) * ins[..., None]; m = ins.reshape(33, S, 64, S).mean(axis=(1, 3))
            c = c.reshape(33, S, 64, S, 3).mean(axis=(1, 3)) / np.maximum(m, 1e-6)[..., None]; o = np.zeros((33, 64, 4), np.uint8)
            o[..., :3] = np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB')); o[..., 3] = np.where(m >= .5, 255, 0); o[m < .5] = 0
            k.save(name(i, j), o, 32, 1)

def relief(h, u, v, e=1 / 256):
    """light on the stones' own shape, from the left and above"""
    return np.clip(1 + 1.1 * (at(h, u + 2 * e, v + 2 * e) - at(h, u - e, v - e)), .55, 1.5)

def walls(k, d):
    t, h, r = img(f'dun_{d}_wall'), img(f'dun_{d}_wall_h', 'L') / 255, REL[d]; oy = 40
    for i in (0, 1):
        for j in (0, 1):
            fx = lambda v, z: ((-(j + v)) / 2, 1 - z / 2)    # the x+ face: along y
            fy = lambda u, z: ((i + u) / 2, 1 - z / 2)       # the y+ face: along x
            ft = lambda u, v: ((i + u) / 2, (j + v) / 2)
            for m in (0, 1, 2, 3):
                ox, oyy = m & 1, m & 2
                def solid(u, v, z):
                    a = u <= (1 - r * (1 - at(h, *fx(v, z))) if ox else 1); b = v <= (1 - r * (1 - at(h, *fy(u, z))) if oyy else 1)
                    return a & b & (u >= 0) & (v >= 0) & (z <= WALL_H - .6 * r * (1 - at(h, *ft(u, v))))
                hit, U, V, Z = march(64, 74, 32, oy, solid, WALL_H, 0)
                dx, dy, top = 1 - U, 1 - V, Z > WALL_H - .6 * r - .012
                top &= (np.minimum(dx if ox else 9, dy if oyy else 9) > .02) | (Z > WALL_H - .02)
                onx = U >= (1 - r * (1 - at(h, *fx(V, Z))) if ox else 1) - .015; ony = V >= (1 - r * (1 - at(h, *fy(U, Z))) if oyy else 1) - .015
                sx = ~top & onx & (~ony | (dx <= dy) & bool(ox)); sy = ~top & ~sx
                if not ox: hit &= ~sx | (Z > WALL_H - .25)    # a closed side is the next block's business, but for a strip behind its uneven top
                if not oyy: hit &= ~sy | (Z > WALL_H - .25)
                col = np.zeros(hit.shape + (3,), np.float32)
                foot = .5 + .5 * np.clip(Z / .45, 0, 1); lip = 1 + .28 * (Z > WALL_H - .6 * r - .05)
                for mask, uv, lum in ((sx, fx(V, Z), .6), (sy, fy(U, Z), 1.02)):
                    col[mask] = (at(t, *uv) * (relief(h, *uv) * lum * foot * lip)[..., None])[mask]
                uv = ft(U, V); edge = 1 + .22 * ((dx < .07) & bool(ox) | (dy < .07) & bool(oyy))
                col[top] = (at(t, *uv) * (relief(h, *uv) * CAP[d] * edge)[..., None])[top]
                k.save(f'dun_{d}_w{i}{j}_{m}', reduce(col, hit), 32, oy)

def stairs(k, d):
    t = img(f'dun_{d}_wall'); tone = t.mean((0, 1)); N = 4
    def paint(hit, U, V, Z, lit, swap):
        """treads worn pale, risers in the wall's stone"""
        col = np.zeros(hit.shape + (3,), np.float32); tread = lit['tread'](U, V, Z)
        a = (.25 * at(t, U / 2, V / 2) + .75 * tone) * 1.15
        along = V if not swap else U
        b = (.35 * at(t, along / 2, 1 - Z / 2) + .65 * tone) * (.45 if not swap else .62)
        col[:] = np.where(tread[..., None], a, b); return col * lit['k'](U, V, Z)[..., None]
    for ax in 'xy':
        swap = ax == 'y'; along = (lambda u, v: v) if swap else (lambda u, v: u); side = (lambda u, v: u) if swap else (lambda u, v: v)
        # up: N steps climbing away from x+ (or y+), a low cheek wall along each side
        rise, a0, a1 = .15, .06, .94; run = (a1 - a0) / N
        def hu(u, v):
            a, s = along(u, v), side(u, v); n = np.clip(np.ceil((a1 - a) / run), 0, N) * (a >= a0)
            cheek = (s < .14) | (s > .86); z = n * rise * ((s > .04) & (s < .96)); return np.where(cheek & (z > 0), np.maximum(z, 0) + .09, z)
        hit, U, V, Z = march(64, 74, 32, 40, lambda u, v, z: (z <= hu(u, v)) & (hu(u, v) > 0), N * rise + .1, 0)
        lit = {'tread': lambda U, V, Z: Z > hu(U, V) - .02, 'k': lambda U, V, Z: .72 + .55 * np.clip(Z / (N * rise), 0, 1)}
        k.save(f'dun_{d}_up_{ax}', reduce(paint(hit, U, V, Z, lit, swap), hit), 32, 40)
        # down: a kerbed opening in the floor, steps sinking toward x+ (or y+) into the dark
        drop, b0, b1 = .13, .1, .9; M = 6; step = (b1 - b0) / M
        def hd(u, v):
            a, s = along(u, v), side(u, v); inn = (a > b0) & (a < b1) & (s > b0) & (s < b1)
            return np.where(inn, -drop * np.ceil((a - b0) / step), np.where((a > .02) & (a < .98) & (s > .02) & (s < .98), .05, 0))
        hit, U, V, Z = march(64, 35, 32, 3, lambda u, v, z: (z <= hd(u, v)) & (u >= -.015) & (v >= -.015) & (u < 1.015) & (v < 1.015), .06, -.9)
        hit &= ~((Z < 0) & ((U > .97) | (V > .97)))   # not the ground under the front kerb
        lit = {'tread': lambda U, V, Z: Z > hd(U, V) - .02, 'k': lambda U, V, Z: np.where(Z > .02, 1.05, np.clip(1 + Z / .62, .04, 1) ** 1.3)}
        k.save(f'dun_{d}_dn_{ax}', reduce(paint(hit, U, V, Z, lit, swap), hit), 32, 3)

def shade(k):
    ii, jj = np.meshgrid(np.arange(64) + .5, np.arange(33) + .5); sx, sy = (ii - 32) / 32, (jj - 1) / 16; u, v = (sx + sy) / 2, (sy - sx) / 2
    ins = (u >= -.015) & (u < 1.015) & (v >= -.015) & (v < 1.015)
    for ax, dd, a in (('x', u, 120), ('y', v, 150)):
        o = np.zeros((33, 64, 4), np.uint8); o[..., :3] = (6, 6, 10); o[..., 3] = np.where(ins, np.round(np.clip(1 - dd / .42, 0, 1) ** 1.4 * 5) / 5 * a, 0); k.save('dun_shade_' + ax, o, 32, 1)

def water(k):
    n = KG.N * 4; g = lambda s, c: KG.pnoise(s, c, n); w = np.abs(g(7, 14.) * .7 + g(8, 30.) * .3 - .5) * 2   # thin bright lines where the noise crosses the middle
    line = np.clip(1 - w / .07, 0, 1); t = np.array([26, 46, 54.]) * (.8 + .45 * g(9, 5.))[..., None] + np.array([30, 48, 50.]) * (line * g(10, 6.) ** 1.5)[..., None]
    tiles(k, t, lambda i, j: f'dun_water_{i}{j}', Image.fromarray(np.clip(t, 0, 255).astype(np.uint8)).quantize(colors=24, method=Image.Quantize.MEDIANCUT))
    fl, wl = img('dun_hollow_floor'), img('dun_hollow_wall'); ang = np.arange(64) / 64
    for q, s in enumerate('NESW'):
        for vv in (0, 1):
            r = np.random.default_rng(90 + q * 2 + vv); amp = r.random(3) * .035; ph = r.random(3) * 6.28
            edge = lambda a: .1 + sum(amp[i] * np.sin((i + 1) * 2 * np.pi * a + ph[i]) - amp[i] * np.sin(ph[i]) for i in range(3))   # meets the next tile's edge at both ends
            def depth(u, v): a, b = ((u, v), (v, 1 - u), (u, 1 - v), (v, u))[q]; return b - edge(a)
            # the bank stands .16 m over the water: rim, a wet rock face under it (only N and W face the camera), a dark line on the water
            i, j = np.meshgrid((np.arange(64 * S) + .5) / S - 32, (np.arange(33 * S) + .5) / S - 1); sx, sy = i / 32, j / 16; u, v = (sx + sy) / 2, (sy - sx) / 2
            ins = (u >= -.015) & (u < 1.015) & (v >= -.015) & (v < 1.015); D = depth(u, v); face = .19 if q in (0, 3) else 0.; rim = D < 0; rock = ~rim & (D < face)
            col = np.where(rim[..., None], at(fl, u / 4, v / 4) * np.where(D > -.035, 1.35, 1.)[..., None], at(wl, (u if q == 0 else v) / 2, D) * (.62 if q == 3 else .8) * (1 - .6 * np.clip(D / max(face, .01), 0, 1))[..., None])
            o = reduce(col, ins & (rim | rock)); line = ins & ~rim & ~rock & (D < face + .07); a = line.reshape(33, S, 64, S).mean(axis=(1, 3)); m = (o[..., 3] == 0) & (a > .3)
            o[m] = (8, 14, 18, 150); k.save(f'dun_bank_{s}{vv}', o, 32, 1)

def one(job):
    k = Kit(job[0]); d = job[1]; floors(k, d); walls(k, d); stairs(k, d); print(d); return k.meta

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True); ap.add_argument('--only', default='', help='one dungeon (then pack with --merge)'); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True); k = Kit(a.out)
    with Pool() as p:
        for m in p.imap(one, [(a.out, d) for d in ([a.only] if a.only else DUN)]): k.meta.update(m)
    if not a.only: shade(k); water(k)
    json.dump(k.meta, open(os.path.join(a.out, 'raw.json'), 'w'), indent=1, sort_keys=True); print('pieces:', len(k.meta))
