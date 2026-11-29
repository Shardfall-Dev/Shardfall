"""Shardfall environment kit: ground tiles and road verges (numpy + Pillow, no Blender).

Ground tiles are 64x33 diamonds anchored at the tile's top vertex (32, 1), like the Saltmarsh kit's ground_* sprites.
Every texture is periodic over one tile, so a material tiles without seams; the variants share the low-frequency field
and differ only in small detail. Verge overlays soften road edges:
  edge_<road>_<side>     grass fringe drawn on a road tile whose <side> neighbour is grass       (sides N=-y E=+x S=+y W=-x)
  round_<road>_<corner>  grass rounding drawn on a road tile whose two sides around <corner> are grass
  fill_<road>_<corner>   road drawn into the <corner> of a grass tile whose two sides around it are road
    python3 tools/envkit/kit_ground.py --kit mining-v1 --out work/envkit/mining-v1/raw
"""
import numpy as np, json, os, argparse
from PIL import Image

N = 128          # texture resolution per tile (periodic)

def rgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)

def pnoise(seed, scale, n=N):
    """periodic noise in 0..1: band-limited white noise through an FFT, so it wraps exactly at the tile edge"""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((n, n)))
    k = np.fft.fftfreq(n) * n; K = np.sqrt(k[:, None] ** 2 + k[None, :] ** 2)
    f *= np.exp(-(K / scale) ** 2); f[0, 0] = 0; a = np.real(np.fft.ifft2(f)); a = (a - a.min()) / (a.max() - a.min() + 1e-9); return a

def speck(seed, density, n=N):
    r = np.random.default_rng(seed); return (r.random((n, n)) < density)

def lerp(a, b, t): return a + (b - a) * t[..., None]

# ---------------------------------------------------------------- materials: (variant) -> HxWx3 float texture, plus height for pebbles
def tex_hill(v):
    low = pnoise(101, 3.0); mid = pnoise(102, 9.0); hi = pnoise(200 + v, 40.0)
    base = lerp(rgb('#5b7238'), rgb('#6e7f3e'), mid)
    base = lerp(base, rgb('#8a8248'), np.clip((low - 0.55) * 3, 0, 1) * 0.8)            # dry ochre patches
    base *= (0.86 + hi * 0.26)[..., None]
    for s, col, d in ((300 + v, '#7c9a4c', 0.03), (310 + v, '#3f5328', 0.035), (320 + v, '#8a6a8e', 0.004 + 0.004 * (v == 2)), (330 + v, '#c9b765', 0.003)):
        m = speck(s, d); base[m] = rgb(col)
    return base

def tex_packed(v):
    low = pnoise(111, 3.0); mid = pnoise(112, 10.0); hi = pnoise(210 + v, 45.0)
    base = lerp(rgb('#7a6a55'), rgb('#8c7b62'), mid); base = lerp(base, rgb('#6b5e4e'), np.clip((low - 0.6) * 3, 0, 1))
    base *= (0.88 + hi * 0.22)[..., None]
    r = np.random.default_rng(400 + v)
    for _ in range(26):                                              # small embedded stones with a lit top-left and a shadow
        x, y = r.integers(0, N, 2); s = r.integers(2, 5); c = rgb(['#9b958a', '#8a857c', '#a8a194', '#77736c'][r.integers(0, 4)])
        for dy in range(-s, s + 1):
            for dx in range(-s, s + 1):
                if dx * dx + dy * dy <= s * s: base[(y + dy) % N, (x + dx) % N] = c * (1.08 if dx + dy < 0 else 0.92)
        for k in range(1, 3): base[(y + s + k - 1) % N, (x + k) % N] *= 0.75
    m = speck(420 + v, 0.02); base[m] *= 0.82
    return base

def tex_setts(v):
    """granite setts in courses along game x (rows of 6 per tile), mortar joints, per-stone tone"""
    base = np.zeros((N, N, 3)); r = np.random.default_rng(500 + v); rows = 6; rh = N // rows
    hi = pnoise(220 + v, 50.0)
    for j in range(rows):
        off = (rh // 2 * 3) if j % 2 else 0; x = -off; cols = []
        while x < N:
            w = int(r.integers(int(rh * 1.1), int(rh * 1.7))); c = rgb(['#8f8b83', '#7f7b74', '#9c978d', '#868178', '#75716b'][r.integers(0, 5)]) * r.uniform(.94, 1.06)
            for xx in range(x, x + w):
                for yy in range(j * rh, (j + 1) * rh):
                    u, vv = xx - x, yy - j * rh
                    edge = u < 1 or vv < 1; c2 = c * 0.72 if edge else c * (1.05 if u < 4 or vv < 4 else 1.0)
                    base[yy % N, xx % N] = c2
            x += w
    base *= (0.9 + hi * 0.18)[..., None]
    return base

def tex_scree(v):
    base = lerp(rgb('#6f6c66'), rgb('#86827a'), pnoise(121, 8.0)) * (0.85 + pnoise(230 + v, 45.0) * 0.3)[..., None]
    r = np.random.default_rng(600 + v)
    for _ in range(60):
        x, y = r.integers(0, N, 2); s = r.integers(1, 4); c = rgb(['#9d998f', '#5c5954', '#8b877e', '#a9a397'][r.integers(0, 4)])
        base[max(0, y - s):y + s, max(0, x - s):x + s] = c
    return base

# ---------------- Hollowdeep (hollowdeep-v1): wet dark cave stone, and shallow water standing over it
def pvoronoi(seed, k, n=N):
    """periodic Voronoi: distance to the nearest and second-nearest of k random points, wrapping at the tile edge"""
    r = np.random.default_rng(seed); P = r.random((k, 2)) * n; y, x = np.mgrid[0:n, 0:n] + 0.5
    dx = np.abs(x[..., None] - P[:, 0]); dy = np.abs(y[..., None] - P[:, 1]); dx = np.minimum(dx, n - dx); dy = np.minimum(dy, n - dy)
    d = np.sort(np.sqrt(dx * dx + dy * dy), axis=-1); return d[..., 0], d[..., 1]

def soften(t):
    """periodic 3x3 tent blur: a 128 px texture is shown on a 64 px diamond, so 1 px lines would alias into stair streaks"""
    a = (t * 2 + np.roll(t, 1, 0) + np.roll(t, -1, 0)) / 4; return (a * 2 + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4

def tex_hd_floor(v):
    """natural rock floor broken into slabs by dark cracks, damp patches, grit and a few wet glints"""
    low = pnoise(131, 3.0); mid = pnoise(132, 11.0); hi = pnoise(240 + v, 45.0)
    base = lerp(rgb('#3a3835'), rgb('#4b4843'), mid); base = lerp(base, rgb('#2e2d2c'), np.clip((low - 0.55) * 3, 0, 1) * 0.9)   # damp patches
    d1, d2 = pvoronoi(140, 6); slab = pnoise(141, 4.0)
    base *= (0.9 + slab * 0.2)[..., None]; base *= (0.86 + hi * 0.26)[..., None]
    crack = np.clip(1 - (d2 - d1) / 4.5, 0, 1) ** 1.5; base *= (1 - crack * 0.55)[..., None]
    lip = np.clip(1 - np.abs((d2 - d1) - 6.0) / 2.0, 0, 1) * 0.1; base *= (1 + lip)[..., None]                                  # lit slab edges
    r = np.random.default_rng(640 + v)
    for _ in range(18):                                                         # loose grit
        x, y = r.integers(0, N, 2); s = r.integers(1, 3); base[max(0, y - s):y + s, max(0, x - s):x + s] = rgb(['#59554e', '#2a2826', '#4f4b45'][r.integers(0, 3)])
    m = speck(650 + v, 0.003); base[m] = rgb('#8e9aa0')                         # wet glints
    return soften(base)

def tex_hd_floor_wet(v):
    """the same stone seen through a few centimetres of still, dark water: cooler, darker, softer, with ripple highlights"""
    stone = tex_hd_floor(v); blur = (stone + np.roll(stone, 1, 0) + np.roll(stone, -1, 0) + np.roll(stone, 1, 1) + np.roll(stone, -1, 1)) / 5
    base = lerp(blur, rgb('#1f3a44'), np.full((N, N), 0.55))
    rip = pnoise(150 + v, 6.0); band = np.abs(((rip * 5.0) % 1.0) - 0.5) < 0.07            # contour lines of a smooth field: soft ripples
    base[band] = base[band] * 1.25 + rgb('#1a2a30') * 0.4
    sheen = pnoise(160, 2.5); base *= (0.92 + sheen * 0.18)[..., None]
    m = speck(670 + v, 0.002); base[m] = rgb('#9fb6bd')
    return soften(base)

TARGET = {'hill': (68, 82, 50), 'packed': (94, 80, 62), 'setts': (86, 85, 78), 'scree': (82, 80, 74),   # mean colour, matched to the Saltmarsh ground values
          'hd_floor': (54, 52, 49), 'hd_floor_wet': (40, 54, 60)}                                     # Hollowdeep: darker, it is underground
def _norm(name, fn):
    def f(v):
        t = fn(v); m = t.reshape(-1, 3).mean(0); return t * (np.array(TARGET[name]) / m)
    return f
MATERIALS = {k: _norm(k, f) for k, f in {'hill': tex_hill, 'packed': tex_packed, 'setts': tex_setts, 'scree': tex_scree,
                                         'hd_floor': tex_hd_floor, 'hd_floor_wet': tex_hd_floor_wet}.items()}

# ---------------------------------------------------------------- projection to the 64x33 diamond
def diamond_uv(W=64, H=33):
    i, j = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    sx, sy = (i - 32) / 32.0, (j - 1) / 16.0
    return (sx + sy) / 2, (sy - sx) / 2          # u along game x, v along game y

def to_tile(tex, alpha=None, quant=True):
    u, v = diamond_uv(); inside = (u >= -0.015) & (u < 1.015) & (v >= -0.015) & (v < 1.015)
    if alpha is None: xi = (np.floor(u * N).astype(int)) % N; yi = (np.floor(v * N).astype(int)) % N
    else: xi = np.clip(np.floor(u * N).astype(int), 0, N - 1); yi = np.clip(np.floor(v * N).astype(int), 0, N - 1)
    col = tex[yi, xi]; a = inside.astype(float) if alpha is None else (alpha[yi, xi] * inside)
    out = np.zeros((33, 64, 4), np.uint8); out[..., :3] = np.clip(col, 0, 255); out[..., 3] = np.where(a > 0.5, 255, 0)
    return Image.fromarray(out, 'RGBA')

# ---------------------------------------------------------------- verges
SIDES = {'N': lambda U, V: V, 'S': lambda U, V: 1 - V, 'W': lambda U, V: U, 'E': lambda U, V: 1 - U}
CORNERS = {'NE': ('N', 'E'), 'SE': ('S', 'E'), 'SW': ('S', 'W'), 'NW': ('N', 'W')}

def uvgrid():
    a = (np.arange(N) + 0.5) / N; U, V = np.meshgrid(a, a); return U, V        # rows = v (game y), cols = u (game x)

def fringe(grass, road, mask, seed):
    """grass where mask>0, with a darker lip and loose tufts along the boundary"""
    tex = road.copy(); m = mask > 0; tex[m] = grass[m]
    edge = (mask > 0) & (mask < 0.14); tex[edge] = tex[edge] * 0.78
    r = np.random.default_rng(seed); tufts = speck(seed, 0.05) & (mask <= 0) & (mask > -0.1)
    tex[tufts] = rgb('#4f6a30') * r.uniform(0.85, 1.1)
    alpha = ((mask > 0) | tufts).astype(float)
    return tex, alpha

LUDO_TEX = {}
def verges(road_m, grass_m, out, meta):
    U, V = uvgrid(); road, grass = LUDO_TEX.get(road_m, MATERIALS[road_m](1)), LUDO_TEX.get(grass_m, MATERIALS[grass_m](1))
    wob = pnoise(700, 6.0) - 0.5; wob2 = pnoise(701, 14.0) - 0.5
    for s, f in SIDES.items():
        d = f(U, V); mask = (0.2 + wob * 0.22 + wob2 * 0.08) - d
        tex, a = fringe(grass, road, mask, 710 + ord(s)); save(to_tile(tex, a), f'edge_{road_m}_{s}', out, meta)
    for c, (s1, s2) in CORNERS.items():
        d1, d2 = SIDES[s1](U, V), SIDES[s2](U, V)
        rr = 0.62; dist = np.sqrt(np.maximum(rr - d1, 0) ** 2 + np.maximum(rr - d2, 0) ** 2)
        mask = (dist - rr * 1.0 + 0.02 + wob * 0.12); mask = np.where((d1 < rr) & (d2 < rr), mask, -1)
        mask = np.maximum(mask, np.maximum((0.2 + wob * 0.22) - d1, (0.2 + wob * 0.22) - d2))
        tex, a = fringe(grass, road, mask, 720 + ord(c[0]) + ord(c[1])); save(to_tile(tex, a), f'round_{road_m}_{c}', out, meta)
        # concave: road material reaching into a grass tile's corner, ragged edge
        reach = 0.55 + wob * 0.18; m2 = (reach - (d1 + d2) * 0.62 - 0.12 * np.abs(d1 - d2)) 
        tex = road.copy(); edge = (m2 > 0) & (m2 < 0.06); tex[edge] = grass[edge] * 0.8
        save(to_tile(tex, (m2 > 0).astype(float)), f'fill_{road_m}_{c}', out, meta)

# ---------------------------------------------------------------- Ludo ground (createTile, diamond grid): one 1472x736 seamless
# diamond is spread over Q x Q game tiles, so each tile shows a quarter of the painting at full detail and the pattern
# repeats only every Q tiles. Colour is matched to TARGET so Ludo and Saltmarsh ground sit together.
LUDO_DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'art', 'envkit')
Q = 4
def ludo_square(path, n=N * Q):
    im = np.asarray(Image.open(path).convert('RGB'), float); H, W = im.shape[:2]
    a = (np.arange(n) + 0.5) / n; U, V = np.meshgrid(a, a)                      # rows = v, cols = u
    sx = W / 2 + (U - V) * W / 2; sy = (U + V) * H / 2
    x0 = np.clip(np.floor(sx - .5).astype(int), 0, W - 2); y0 = np.clip(np.floor(sy - .5).astype(int), 0, H - 2); fx = (sx - .5 - x0)[..., None]; fy = (sy - .5 - y0)[..., None]
    c = im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy) + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy
    return c

def ludo_tiles(m, path, out, meta):
    big = ludo_square(path); mean = big.reshape(-1, 3).mean(0); big = big * (np.array(TARGET[m]) / mean)
    # gentle contrast lift after the colour match, so detail survives the reduction to 64 px
    mm = big.mean(axis=(0, 1)); big = mm + (big - mm) * 1.15
    S = 4; u, v = diamond_uv(64 * S, 33 * S); u = (u * S + (0.5 * S - 0.5) * 0) ; 
    for qi in range(Q):
        for qj in range(Q):
            uu, vv = diamond_uv(64 * S, 33 * S)
            # supersampled diamond: the supersampled grid has its top vertex at (32S, S)
            ii, jj = np.meshgrid(np.arange(64 * S) + 0.5, np.arange(33 * S) + 0.5); sx, sy = (ii - 32 * S) / (32 * S), (jj - S) / (16 * S)
            uu, vv = (sx + sy) / 2, (sy - sx) / 2
            inside = (uu >= -0.015) & (uu < 1.015) & (vv >= -0.015) & (vv < 1.015)
            xi = (np.floor((uu + qi) * N).astype(int)) % (N * Q); yi = (np.floor((vv + qj) * N).astype(int)) % (N * Q)
            col = big[yi, xi]; col[~inside] = 0
            c = col.reshape(33, S, 64, S, 3).mean(axis=(1, 3)); a = inside.reshape(33, S, 64, S).mean(axis=(1, 3))
            c = c / np.maximum(a, 1e-6)[..., None]
            o = np.zeros((33, 64, 4), np.uint8); o[..., :3] = np.clip(c, 0, 255); o[..., 3] = np.where(a >= 0.5, 255, 0)
            save(Image.fromarray(o, 'RGBA'), f'ground_{m}_q{qi}{qj}', out, meta)
    return big[:N, :N]          # the first tile's texture, for verges

def save(img, pid, out, meta):
    img.save(os.path.join(out, pid + '.png')); meta[pid] = {'w': 64, 'h': 33, 'ax': 32, 'ay': 1, 'kind': 'ground'}

KITS = {'mining-v1': {'ground': ['hill', 'packed', 'setts', 'scree'], 'verges': [('packed', 'hill'), ('setts', 'hill'), ('scree', 'hill')],
                      'ludo': {m: f'mining-v1/ludo/tile_{m}.webp' for m in ('hill', 'packed', 'setts', 'scree')},
                      'floors': {'floor_earth': 'ground_packed_q11'}},   # building floors (B.floor) cut from a ground tile
        'hollowdeep-v1': {'ground': ['hd_floor', 'hd_floor_wet'], 'verges': [], 'variants': 4}}   # ground_hd_floor_1..4, ground_hd_floor_wet_1..4

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--kit', default='mining-v1'); ap.add_argument('--out', required=True); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True); mp = os.path.join(a.out, 'raw.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    K = KITS[a.kit]
    for m in K['ground']:
        for v in range(1, K.get('variants', 3) + 1): save(to_tile(MATERIALS[m](v)), f'ground_{m}_{v}', a.out, meta)
        lp = os.path.join(LUDO_DIR, K.get('ludo', {}).get(m, '-'))
        if os.path.exists(lp): LUDO_TEX[m] = ludo_tiles(m, lp, a.out, meta)
    for road_m, grass_m in K['verges']: verges(road_m, grass_m, a.out, meta)
    for fid, src in K.get('floors', {}).items():
        save(Image.open(os.path.join(a.out, src + '.png')), fid, a.out, meta)
    json.dump(meta, open(mp, 'w'), indent=1, sort_keys=True); print('ground pieces:', sum(1 for k in meta.values() if k['kind'] == 'ground'))
