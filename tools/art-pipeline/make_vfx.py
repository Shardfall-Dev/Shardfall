"""Painted spell-effect flipbooks (pixel art, made here from seeded noise; no Ludo, no art files in).
    python3 tools/art-pipeline/make_vfx.py [--preview OUT.png]
Each sheet is one row of frames. Pixels hold a tone 1..4 (dark to hot) as grey 60/120/180/250; the game recolours the tones with the spell's palette
(src/spellfx.js PAL), so one sheet serves every colour. Writes src/vfx-art.js (data URIs)."""
import base64, io, math, sys
import numpy as np
from PIL import Image

rng = np.random.default_rng(7)
TAB = rng.random((64, 64))
def noise(x, y):
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    g = lambda i, j: TAB[(j) % 64, (i) % 64]
    return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy
def fbm(x, y): return (noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 5) * .15)

def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(float); return x + .5, y + .5

def tones(v):
    t = np.zeros(v.shape, int)
    for k, th in enumerate((.18, .38, .6, .82)): t[v > th] = k + 1
    return t

def boom(w=64, h=64, n=10):   # a rolling burst: hot core, billowing rim, then breaking smoke
    for f in range(n):
        p = f / (n - 1); x, y = grid(w, h); dx, dy = x - w / 2, y - h / 2 + p * 6
        r = np.hypot(dx, dy * 1.12); a = np.arctan2(dy, dx)
        R = w * .48 * (1 - (1 - min(1, p * 1.5 + .18)) ** 2.2)
        wob = (fbm(a * 4 + 20, r * .09 - f * .5) - .5) * R * .9
        body = np.clip((R + wob - r) / (R * .5 + 1), 0, 1)
        heat = body * (1.35 - p * 1.1) + (fbm(dx * .13 + 31, dy * .13 - f * .7) - .5) * .6 * (body > 0)
        hole = fbm(dx * .11 + 3, dy * .11 + f * .2) < (p - .45) * 1.25
        v = np.where((body > 0) & ~hole, np.clip(heat + .2 * (1 - p), .2, 1), 0)
        yield tones(v)

def orb(w=28, h=28, n=6):   # a churning ball in flight (loops)
    for f in range(n):
        x, y = grid(w, h); dx, dy = x - w / 2, y - h / 2; r = np.hypot(dx, dy); a = np.arctan2(dy, dx)
        ph = f / n * 2 * math.pi
        wob = (fbm(a * 2.5 + 3 + math.cos(ph) * 1.5, r * .25 + math.sin(ph) * 1.5) - .5) * 9
        R = w * .36 + wob
        v = np.clip((R - r) / 7, 0, 1) * 1.1 + (fbm(dx * .25 + math.cos(ph) * 2, dy * .25 + math.sin(ph) * 2) - .5) * .5
        yield tones(np.where(R > r, np.clip(v, .2, 1), 0))

def strike(w=40, h=128, n=7):   # a forked bolt from the sky, bright then breaking up; foot at the bottom centre
    def path(x0, y0, x1, y1, amp, seed):
        r = np.random.default_rng(seed); k = 9
        ys = np.linspace(y0, y1, k); xs = np.linspace(x0, x1, k) + np.r_[0, r.uniform(-amp, amp, k - 2), 0]
        return list(zip(xs, ys))
    main = path(w * .62, 0, w * .5, h - 4, 7, 3)
    forks = [path(main[3][0], main[3][1], w * .14, h * .66, 4, 5), path(main[5][0], main[5][1], w * .88, h * .8, 4, 11)]
    x, y = grid(w, h)
    def dist(P):
        d = np.full((h, w), 1e9)
        for (ax, ay), (bx, by) in zip(P, P[1:]):
            vx, vy = bx - ax, by - ay; t = np.clip(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy + 1e-9), 0, 1)
            d = np.minimum(d, np.hypot(x - ax - t * vx, y - ay - t * vy))
        return d
    dm = dist(main); df = np.minimum(dist(forks[0]), dist(forks[1]))
    flash = np.hypot(x - w * .5, (y - (h - 6)) * 2)
    for f, (k, br) in enumerate(((1.0, .9), (1.7, 1.0), (1.3, 1.0), (.5, .5), (1.2, .9), (.6, .55), (.3, .3))):
        v = np.maximum(np.where(dm < .9 * k + .3, br, 0), np.where(dm < 2.6 * k, br * .45, 0))
        v = np.maximum(v, np.where(df < .55 * k + .2, br * .75, 0))
        v = np.maximum(v, np.where(flash < 17 * k * br, br * np.clip(1.1 - flash / 22, .2, 1), 0))
        if f > 3: v = v * (fbm(x * .2 + f, y * .1) > (f - 3) * .13)
        yield tones(v)

def rise(w=48, h=72, n=12):   # healing light: a ring at the feet and twinkles climbing
    r = np.random.default_rng(21); stars = [(r.uniform(6, w - 6), r.uniform(0, .55), r.uniform(.6, 1.0), r.integers(1, 4)) for _ in range(16)]
    for f in range(n):
        p = f / (n - 1); x, y = grid(w, h); v = np.zeros((h, w))
        rr = w * .18 + w * .28 * min(1, p * 1.8); e = np.abs(np.hypot((x - w / 2), (y - (h - 9)) * 2.1) - rr)
        v = np.maximum(v, np.where((e < 2.0) & (p < .75), .85 - p * .6, 0))
        for sx_, d, spd, sz in stars:
            q = (p - d) / .45
            if q < 0 or q > 1: continue
            cx, cy = round(sx_) + .5, round(h - 10 - q * spd * (h - 18)) + .5; s = max(0, round(sz * (1 - q * q)))
            arm = ((np.abs(x - cx) < .6) & (np.abs(y - cy) <= s)) | ((np.abs(y - cy) < .6) & (np.abs(x - cx) <= s))
            v = np.where(arm, np.maximum(v, .7), v); v = np.where((np.abs(x - cx) < .6) & (np.abs(y - cy) < .6), 1, v)
        yield tones(v)

def spark(w=48, h=48, n=8):   # a sharp impact: star rays flying out from a white heart
    r = np.random.default_rng(5); rays = [(a + r.uniform(-.2, .2), r.uniform(.65, 1.0)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]
    for f in range(n):
        p = f / (n - 1); x, y = grid(w, h); dx, dy = x - w / 2, y - h / 2; v = np.zeros((h, w))
        for a, L in rays:
            along = dx * math.cos(a) + dy * math.sin(a); across = np.abs(-dx * math.sin(a) + dy * math.cos(a))
            a1 = w * .5 * L * (1 - (1 - min(1, p * 1.3 + .25)) ** 2); a0 = w * .5 * L * max(0, p * 1.25 - .2)
            t = np.clip((along - a0) / max(1, a1 - a0), 0, 1); wid = 2.6 * (1 - t) * (1 - p * .6) + .5
            v = np.where((along > a0) & (along < a1) & (across < wid), np.maximum(v, 1 - t * .6 - p * .3), v)
        core = np.hypot(dx, dy); v = np.maximum(v, np.where(core < 7 * (1 - p * 1.4), 1 - core / 16, 0))
        yield tones(v)

SHEETS = {'boom': (boom, 14), 'orb': (orb, 14), 'strike': (strike, 16), 'rise': (rise, 14), 'spark': (spark, 16)}   # name: (maker, fps)

def main():
    out, prev = {}, []
    for name, (fn, fps) in SHEETS.items():
        fr = list(fn()); h, w = fr[0].shape; t = np.concatenate(fr, axis=1)
        g = np.array([0, 60, 120, 180, 250])[t]; rgba = np.dstack([g, g, g, np.where(t, 255, 0)]).astype(np.uint8)
        b = io.BytesIO(); Image.fromarray(rgba, 'RGBA').save(b, 'PNG', optimize=True)
        out[name] = '{w:%d,h:%d,n:%d,fps:%d,src:"data:image/png;base64,%s"}' % (w, h, len(fr), fps, base64.b64encode(b.getvalue()).decode())
        pal = {'boom': ('#fff4b8', '#ffb040', '#ff6020', '#a02a10'), 'orb': ('#fff4b8', '#ffb040', '#ff6020', '#a02a10'), 'strike': ('#ffffff', '#cfe8ff', '#7ab4ff', '#3a5aa8'),
               'rise': ('#f4fff0', '#9ff0a0', '#46c060', '#1a6a34'), 'spark': ('#f3e0ff', '#c58aff', '#8a4ad8', '#46228a')}[name]
        lut = np.array([(92, 104, 92)] + [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in pal[::-1]], np.uint8)
        prev.append(Image.fromarray(lut[t], 'RGB').resize((t.shape[1] * 2, h * 2), Image.NEAREST))
    open('src/vfx-art.js', 'w', newline='\n').write('/* generated by tools/art-pipeline/make_vfx.py: spell-effect flipbooks (tones, recoloured per spell palette in src/spellfx.js) */\nconst VFXART = {%s};\n'
                                                    % ','.join('%s:%s' % kv for kv in out.items()))
    if '--preview' in sys.argv:
        W = Image.new('RGB', (max(p.width for p in prev), sum(p.height + 6 for p in prev)), (40, 40, 40)); y = 0
        for p in prev: W.paste(p, (0, y)); y += p.height + 6
        W.save(sys.argv[sys.argv.index('--preview') + 1])

main()
