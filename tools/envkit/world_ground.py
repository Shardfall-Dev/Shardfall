"""Shardfall world terrain (kit world-v1): ground materials for the whole map and the masks that blend them.

    python3 tools/envkit/world_ground.py --out work/envkit/world-v1/raw
    python3 tools/envkit/kit_pack.py --kit world-v1 --raw work/envkit/world-v1/raw

Each material is one seamless texture spread over Q x Q game tiles (ground_w<m>_q<i><j>, 64x33 diamonds anchored at
the top vertex), so the pattern repeats only every 4 tiles. When assets/art/envkit/world-v1/ludo/tile_<m>.webp exists
(a Ludo createTile diamond) it is used, and assets/art/envkit/textures-v2/tile_<m>.webp comes before that; otherwise a procedural stand-in with the same mean colour.

Blending masks are shared by every material (src/envkit-world.js composites them at run time, cached per tile):
  wm_fill_<p>_<v>  alpha of a neighbour's material reaching into this tile from side or corner <p>
  wm_lip_<p>_<v>   a thin band along that edge, drawn over the fill (dark on land, foam on water)
Sides N=-y E=+x S=+y W=-x; corners NE SE SW NW (outer) and NEi.. (inner: both sides around the corner). v = variant (sides 1..2, corners 1).
"""
import argparse, json, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import kit_ground as KG

N = KG.N; Q = KG.Q
rgb, pnoise, speck, lerp = KG.rgb, KG.pnoise, KG.speck, KG.lerp

# mean colours: close to the Saltmarsh ground so towns, kits and the world sit together
TARGET = {'meadow': (72, 98, 52), 'forest': (58, 70, 44), 'marsh': (66, 72, 50), 'dirt': (104, 82, 60), 'road': (124, 118, 106),
          'sand': (178, 158, 116), 'shallow': (54, 92, 92), 'deep': (30, 70, 96), 'rock': (104, 98, 90), 'cave': (70, 64, 58), 'flag': (108, 103, 94), 'field': (100, 76, 54), 'heath': (90, 94, 50)}   # flag: the stone floor inside buildings (kitFloorId, src/envkit.js)
MATS = list(TARGET)

def big(seed, scale, n): return pnoise(seed, scale, n)

def tex(m, n=N * Q):
    """procedural stand-in, periodic over n px (= Q tiles)"""
    lo, mid, hi = big(11 + MATS.index(m), 3.0 * Q, n), big(31 + MATS.index(m), 10.0 * Q, n), big(51 + MATS.index(m), 40.0 * Q, n)
    sp = lambda s, d: speck(s, d, n)
    if m == 'meadow':
        b = lerp(rgb('#4f7a36'), rgb('#6c8f40'), mid); b = lerp(b, rgb('#8a8a4a'), np.clip((lo - .62) * 3, 0, 1) * .6)
        for s, c, d in ((1, '#86a85a', .03), (2, '#3c5a28', .04), (3, '#d8d070', .002), (4, '#c8a0d0', .0015)): b[sp(s, d)] = rgb(c)
    elif m == 'forest':
        b = lerp(rgb('#3e5230'), rgb('#5a5a36'), mid); b = lerp(b, rgb('#6a5236'), np.clip((lo - .55) * 3, 0, 1) * .7)
        for s, c, d in ((5, '#7a5a38', .03), (6, '#2c3a22', .05), (7, '#6a7a40', .02)): b[sp(s, d)] = rgb(c)
    elif m == 'marsh':
        b = lerp(rgb('#4a5a36'), rgb('#5e6a3c'), mid); b = lerp(b, rgb('#3e4a3e'), np.clip((lo - .5) * 3, 0, 1))
        for s, c, d in ((8, '#7a8a48', .04), (9, '#2e382c', .04)): b[sp(s, d)] = rgb(c)
    elif m == 'dirt':
        b = lerp(rgb('#6e5440'), rgb('#86684a'), mid); b = lerp(b, rgb('#5a4636'), np.clip((lo - .6) * 3, 0, 1))
        for s, c, d in ((10, '#9a8a74', .02), (11, '#4a3a2c', .03)): b[sp(s, d)] = rgb(c)
    elif m == 'road':
        b = lerp(rgb('#7a756a'), rgb('#8e887a'), mid)
        for s, c, d in ((12, '#a49e90', .03), (13, '#5a564e', .04)): b[sp(s, d)] = rgb(c)
    elif m == 'sand':
        b = lerp(rgb('#b49a6c'), rgb('#cab184'), mid); b = lerp(b, rgb('#a08a62'), np.clip((lo - .6) * 3, 0, 1) * .6)
        for s, c, d in ((14, '#e0d0a8', .03), (15, '#8a7650', .02)): b[sp(s, d)] = rgb(c)
    elif m == 'shallow':
        b = lerp(rgb('#30605e'), rgb('#4a7c74'), mid); b = lerp(b, rgb('#6a8a70'), np.clip((lo - .6) * 3, 0, 1) * .5)
    elif m == 'deep':
        b = lerp(rgb('#1a4462'), rgb('#26566e'), mid)
        w = np.sin((np.arange(n)[None, :] + np.arange(n)[:, None] * .5) / n * 2 * np.pi * 6 * Q / 4 + lo * 6) > .92; b[w] = b[w] * 1.25
    elif m == 'rock':
        b = lerp(rgb('#5e5850'), rgb('#7e766a'), mid); b = lerp(b, rgb('#5a6a44'), np.clip((lo - .7) * 3, 0, 1) * .5)
        for s, c, d in ((16, '#9a9284', .03), (17, '#3e3a34', .04)): b[sp(s, d)] = rgb(c)
    else:  # cave
        b = lerp(rgb('#403a34'), rgb('#56504a'), mid)
        for s, c, d in ((18, '#6e665c', .03), (19, '#2a2622', .04)): b[sp(s, d)] = rgb(c)
    return b * (0.88 + hi * 0.24)[..., None]

LUDO_DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'art', 'envkit', 'world-v1', 'ludo')

V2_DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'art', 'envkit', 'textures-v2')

def material(m):
    v2 = os.path.join(V2_DIR, f'tile_{m}.webp')   # textures v2 (tools/envkit/textures_v2.py): already in the game's colours
    if os.path.exists(v2): return np.asarray(Image.open(v2).convert('RGB')).astype(float), 'textures-v2'
    p = os.path.join(LUDO_DIR, f'tile_{m}.webp')
    if m == 'deep' and not os.path.exists(p): p = os.path.join(LUDO_DIR, 'tile_shallow.webp')   # Ludo kept leaving holes in deep-water tiles: the shallow water, darkened
    t = KG.ludo_square(p) if os.path.exists(p) else tex(m)
    t = t * (np.array(TARGET[m]) / t.reshape(-1, 3).mean(0)); mm = t.mean(axis=(0, 1))
    return mm + (t - mm) * (1.12 if os.path.exists(p) else 1.0), os.path.exists(p)

def tiles(m, t, out, meta, S=4):
    ii, jj = np.meshgrid(np.arange(64 * S) + 0.5, np.arange(33 * S) + 0.5); sx, sy = (ii - 32 * S) / (32 * S), (jj - S) / (16 * S)
    uu, vv = (sx + sy) / 2, (sy - sx) / 2; inside = (uu >= -0.015) & (uu < 1.015) & (vv >= -0.015) & (vv < 1.015)
    for qi in range(Q):
        for qj in range(Q):
            xi = (np.floor((uu + qi) * N).astype(int)) % (N * Q); yi = (np.floor((vv + qj) * N).astype(int)) % (N * Q)
            col = t[yi, xi].copy(); col[~inside] = 0
            c = col.reshape(33, S, 64, S, 3).mean(axis=(1, 3)); a = inside.reshape(33, S, 64, S).mean(axis=(1, 3))
            c = c / np.maximum(a, 1e-6)[..., None]
            o = np.zeros((33, 64, 4), np.uint8); o[..., :3] = np.clip(c, 0, 255); o[..., 3] = np.where(a >= 0.5, 255, 0)
            save(Image.fromarray(o, 'RGBA'), f'ground_w{m}_q{qi}{qj}', out, meta, 'ground')

# ---------------------------------------------------------------- blend masks (alpha only), 4x supersampled
SIDE = {'N': lambda U, V: V, 'S': lambda U, V: 1 - V, 'W': lambda U, V: U, 'E': lambda U, V: 1 - U}
CORN = {'NE': ('N', 'E'), 'SE': ('S', 'E'), 'SW': ('S', 'W'), 'NW': ('N', 'W')}
def masks(out, meta, S=4):
    ii, jj = np.meshgrid(np.arange(64 * S) + 0.5, np.arange(33 * S) + 0.5); sx, sy = (ii - 32 * S) / (32 * S), (jj - S) / (16 * S)
    U, V = (sx + sy) / 2, (sy - sx) / 2; inside = (U >= -0.015) & (U < 1.015) & (V >= -0.015) & (V < 1.015)
    Uc, Vc = np.clip(U, 0, .999), np.clip(V, 0, .999); n = 64
    def wob(seed, sc): w = pnoise(seed, sc, n); return w[(Vc * n).astype(int), (Uc * n).astype(int)] - .5
    def emit(name, field):
        """field > 0 = covered; lip = the band 0 < field < .07"""
        fill = ((field > 0) & inside).astype(float); lip = ((field > 0) & (field < 0.07) & inside).astype(float)
        red = lambda a: a.reshape(33, S, 64, S).mean(axis=(1, 3))
        for kind, a, colv in (('fill', red(fill), 255), ('lip', red(lip), 255)):
            o = np.zeros((33, 64, 4), np.uint8); o[..., :3] = colv; o[..., 3] = np.clip(a * 255, 0, 255).astype(np.uint8)
            save(Image.fromarray(o, 'RGBA'), f'wm_{kind}_{name}', out, meta, 'mask')
    for s, f in SIDE.items():
        for v in (1, 2):
            d = f(U, V); along = U if s in 'NS' else V
            reach = .24 + wob(800 + v * 10 + ord(s), 5.0) * .26 + wob(820 + v + ord(s), 14.0) * .08 + .04 * np.sin(along * np.pi * (2 + v))
            emit(f'{s}_{v}', reach - d)
    for c, (a, b) in CORN.items():
        d1, d2 = SIDE[a](U, V), SIDE[b](U, V); r = .34 + wob(860 + ord(c[0]) + ord(c[1]), 6.0) * .14
        emit(f'{c}_1', r - np.sqrt(d1 ** 2 + d2 ** 2))
        # inner corner: both sides around <c> are the neighbour material, so a staircase edge reads as a diagonal
        emit(f'{c}i_1', .9 + wob(880 + ord(c[0]) + ord(c[1]), 5.0) * .22 - (d1 + d2))

def save(img, pid, out, meta, kind):
    img.save(os.path.join(out, pid + '.png')); meta[pid] = {'w': img.width, 'h': img.height, 'ax': 32, 'ay': 1, 'kind': kind}

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True); ap.add_argument('--only', default=''); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True); mp = os.path.join(a.out, 'raw.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    for m in (a.only.split(',') if a.only else MATS):
        t, lud = material(m); tiles(m, t, a.out, meta); print(m, lud if isinstance(lud, str) else 'ludo' if lud else 'procedural')
    if not a.only: masks(a.out, meta)
    json.dump(meta, open(mp, 'w'), indent=1, sort_keys=True); print('pieces:', len(meta))
