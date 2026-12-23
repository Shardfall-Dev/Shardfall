#!/usr/bin/env python3
"""Reel composer (owner brief 2026-12-23, marketing/REELS_PROMPT.md): a 12-20 s vertical story from a JSON recipe.
usage: reel.py <reel.json> <work dir> <out.mp4>      (work dir holds voice/lines.json from narrate.py and the filmed game frames)
Recipe: total, voice{}, lines[{at,text}], segs[], caps[[t0,t1,"words *gold"]], label[t0,t1] ("Staged in-game scene"), sfx[[name,t,gain]],
music[[cue,start_in_cue,dur,at,gain,fade_in,fade_out]], beds[[sfx,t,dur,gain]], end{t0,line,sub}.
Segments (each {t0,t1,kind}): art {file,box[x0,y0,x1,y1 fractions],z[z0,z1],fx[[cx,cy,r]]glow points,embers,rain}
  game {dir,n0,rate,cx,cy,w,z[z0,z1]} frames f%04d.jpg (810x1440 close takes), crop w px wide centred (cx,cy)
  card {lines[[text,y,size,color,font]]}, with the logo on request.
Text sits inside x 110-920, y 220-1470 (platform safe zone); the end card carries Coming soon™ and Visit anniabreen.com."""
import sys, os, json, math, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
from multiprocessing import Pool
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')) + '/'
rc = json.load(open(sys.argv[1])); WORK = os.path.abspath(sys.argv[2]); OUT = os.path.abspath(sys.argv[3])
W, H, FPS = 1080, 1920, 30; TOTAL = rc['total']; CREAM, GOLD = (246, 236, 212), (240, 190, 84)
FD = os.path.join(WORK, 'fonts'); os.makedirs(FD, exist_ok=True)
def font(n, s):
    t = f'{FD}/{n}.ttf'
    if not os.path.exists(t):
        from fontTools.ttLib import TTFont
        f = TTFont(R + f'site/src/fonts/{n}.woff2'); f.flavor = None; f.save(t)
    return ImageFont.truetype(t, s)
C, G = 'cinzel-latin-700-normal', 'eb-garamond-latin-600-normal'
rng = np.random.default_rng(3)
def fpath(p): return p if os.path.isabs(p) else R + p
ART = {}
def art(s):
    k = s['file']
    if k not in ART:
        a = Image.open(fpath(k)); 
        if a.mode == 'RGBA' and s.get('bg'):
            bg = Image.new('RGBA', a.size, tuple(s['bg']) + (255,)); bg.alpha_composite(a); a = bg
        a = a.convert('RGB'); w, h = a.size; x0, y0, x1, y1 = s.get('box', [0, 0, 1, 1]); a = a.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
        ART[k] = a
    return ART[k]
def glowmap(cx, cy, r):
    y, x = np.mgrid[0:H // 4, 0:W // 4]
    d = np.hypot(y - cy * H / 4, x - cx * W / 4) / (r * W / 4)
    return Image.fromarray((np.clip(1 - d, 0, 1) ** 2 * 255).astype('uint8'))
GM = {}
EMB = [(rng.random(), rng.random(), rng.random()) for _ in range(34)]
def caption(parts, size=104, y=285):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for ln in parts:
        s = size; f = font(C, s); sp = lambda f: d.textlength(' ', font=f) * .8
        tw = lambda f: sum(d.textlength(w, font=f) for w, _ in ln) + sp(f) * (len(ln) - 1)
        while tw(f) > 800: s -= 4; f = font(C, s)
        x = 515 - tw(f) / 2
        for w, g in ln: d.text((x, y), w, font=f, fill=GOLD if g else CREAM, stroke_width=5, stroke_fill=(8, 8, 10)); x += d.textlength(w, font=f) + sp(f)
        y += int(s * 1.16)
    a = im.getchannel('A').resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(7)).resize((W, H)).point(lambda v: min(190, int(v * 1.1)))
    b = Image.new('RGBA', (W, H), (6, 8, 12, 0)); b.putalpha(a); b.alpha_composite(im); return b
def words(s): return [[(x.strip('*'), x[0] == '*') for x in l.split()] for l in s.split('/')]
CI = [(c[0], c[1], caption(words(c[2]), y=c[3] if len(c) > 3 else 285)) for c in rc.get('caps', [])]
def labelim():
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.text((515, 1420), rc.get('labelText', 'Staged in-game scene'), font=font(G, 34), fill=(235, 225, 200, 215), stroke_width=3, stroke_fill=(8, 8, 10, 200), anchor='mm'); return im
LB = labelim()
def card(lines, logo=False):
    im = Image.new('RGB', (W, H), (9, 9, 11)); d = ImageDraw.Draw(im)
    for t, y, s, c, fn in lines: d.text((515, y), t, font=font(C if fn == 'C' else G, s), fill=tuple(c), anchor='mm')
    if logo:
        l = Image.open(R + 'site/src/img/logo-mark-180.png').convert('RGBA').resize((300, 300), Image.LANCZOS); im.paste(l, (515 - 150, 800 - 150), l)
    return im
END = rc.get('end', {}); ENDIM = card([(END.get('line', 'Coming soon™'), 1130, 62, CREAM, 'G'), (END.get('sub', 'Visit anniabreen.com'), 1215, 50, GOLD, 'G')], True)
CARDS = {i: card(s['lines'], s.get('logo')) for i, s in enumerate(rc['segs']) if s['kind'] == 'card'}
def lerp(p, u): return p[0] + (p[1] - p[0]) * u if isinstance(p, list) else p
def frame(i):
    t = i / FPS
    si, s = next(((j, x) for j, x in enumerate(rc['segs']) if x['t0'] - 1e-6 <= t < x['t1'] - 1e-6), (len(rc['segs']) - 1, rc['segs'][-1]))
    u = (t - s['t0']) / (s['t1'] - s['t0']); k = s['kind']; ss = t - s['t0']
    if k == 'art':
        im = art(s); iw, ih = im.size; z = lerp(s.get('z', 1.0), u); bw = min(iw, ih * W / H); cw = bw / z; ch = cw * H / W
        fx, fy = s.get('f', [.5, .5]); x = (iw - cw) * fx + 4 * math.sin(t * 2.1) * (z - 1) * 4; y = (ih - ch) * fy + 3 * math.sin(t * 2.9 + 1) * (z - 1) * 4
        x = max(0, min(iw - cw, x)); y = max(0, min(ih - ch, y)); o = im.resize((W, H), Image.BICUBIC, box=(x, y, x + cw, y + ch))
        fl = .20 + .09 * math.sin(t * 23) + .07 * math.sin(t * 37 + 2)
        for gp in s.get('fx', []):
            key = tuple(gp)
            if key not in GM: GM[key] = glowmap(*gp[:3])
            q = GM[key].point(lambda v: int(v * fl * (gp[3] if len(gp) > 3 else 1))).resize((W, H)); o = ImageChops.screen(o, Image.merge('RGB', (q, q.point(lambda v: int(v * .62)), q.point(lambda v: int(v * .22)))))
        if s.get('embers'):
            d = ImageDraw.Draw(o)
            for ex, ey, es in EMB:
                yy = ((ey - t * (.05 + .09 * es)) % 1) * H; xx = ex * W + 26 * math.sin(t * 1.7 + es * 9); r = 1.5 + 2.5 * es; d.ellipse((xx - r, yy - r, xx + r, yy + r), fill=(255, int(150 + 60 * es), 70))
        if s.get('flash') and ss < .09: o = Image.blend(o, Image.new('RGB', (W, H), (255, 240, 215)), .45 * (1 - ss / .09))
    elif k == 'game':
        n = int(min(s.get('nmax', 9999), s['n0'] + ss * 30 * s.get('rate', 1.0))); z = lerp(s.get('z', 1.0), u)
        cw = lerp(s['w'], u) / z; ch = cw * H / W; cx = lerp(s['cx'], u); cy = lerp(s['cy'], u)
        o = Image.open(f"{WORK}/{s['dir']}/f{n:04d}.jpg").convert('RGB').resize((W, H), Image.LANCZOS, box=(cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2))
        o = o.filter(ImageFilter.UnsharpMask(2, 60, 2))
        if rc.get('label') and rc['label'][0] <= t < rc['label'][1] or s.get('label'): o = o.copy(); o.paste(LB, (0, 0), LB)
    else:
        o = CARDS[si].copy()
    if t >= END.get('t0', 1e9):
        e = t - END['t0']; o = ENDIM if e > .25 else Image.blend(Image.new('RGB', (W, H), (9, 9, 11)), ENDIM, e / .25)
    else:
        for ca, cb, im in CI:
            if ca <= t + 1e-6 < cb: o = o.copy(); o.paste(im, (0, 0), im)
    return o
def frameb(i): return frame(i).tobytes()
def mix():
    SR = 48000; N = int(TOTAL * SR); out = np.zeros((N, 2), np.float32)
    def ld(p, ss=0, d=None):
        b = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(ss)] + (['-t', str(d)] if d else []) + ['-i', p, '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], capture_output=True).stdout
        return np.frombuffer(b, np.float32).reshape(-1, 2).copy()
    def add(a, t, g=1, fi=0, fo=.01):
        a = a * g; n = len(a)
        for f, sd in ((fi, 1), (fo, -1)):
            k = min(n, int(f * SR))
            if k:
                r = np.linspace(0, 1, k)[:, None]
                if sd == 1: a[:k] *= r
                else: a[-k:] *= r[::-1]
        i = int(t * SR); m = min(n, N - i)
        if m > 0: out[i:i + m] += a[:m]
    rms = lambda a: np.sqrt((a ** 2).mean())
    S = lambda n: R + f'assets/audio/web/sfx/{n}_v1.0.0.m4a'
    for cue, ss, dur, at, g, fi, fo in rc.get('music', []):
        a = ld(R + f'assets/music/v1.1.0/MP3/s2-{cue}.mp3', ss, dur); add(a * (.1 / rms(a)), at, g, fi, fo)
    for n, t, d, g in rc.get('beds', []):
        a = ld(S(n)); a = np.concatenate([a] * int(d * SR / len(a) + 1))[:int(d * SR)]; add(a * (.05 / max(rms(a), 1e-4)), t, g, .05, .2)
    for n, t, g in rc.get('sfx', []): add(ld(S(n)), t, g * .8)
    out *= .75
    L = json.load(open(f'{WORK}/voice/lines.json'))
    for l in L:
        t = l['at']; v = ld(l['file']); v *= .16 / rms(v); a, b = int(t * SR), int(t * SR) + len(v)
        e = np.ones(N, np.float32); e[a:b] = .5; k = int(.08 * SR); e = np.convolve(e[::48], np.ones(k // 48) / (k // 48), 'same').repeat(48)[:N]; e[:100] = e[200]; out *= e[:, None]; out[a:b] += v
        print(l['text'], round(t, 2), round(t + l['dur'], 2))
    wav = f'{WORK}/mix.wav'
    subprocess.run('ffmpeg -v error -y -f f32le -ar 48000 -ac 2 -i - -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000'.split() + [wav], input=out.tobytes(), check=True); return wav
if __name__ == '__main__':
    if len(sys.argv) > 4:   # contact sheet of chosen times
        ts = [float(x) for x in sys.argv[4].split(',')]
        with Pool(4) as p: fs = p.map(frame, [int(t * 30) for t in ts])
        n = 6; im = Image.new('RGB', (n * 330, (len(fs) + n - 1) // n * 590))
        for j, f in enumerate(fs): im.paste(f.resize((324, 576)), (j % n * 330, j // n * 590))
        im.save(OUT); sys.exit()
    wav = mix()
    ff = subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s {W}x{H} -r 30 -i - -i {wav} -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart -t {TOTAL} {OUT}'.split(), stdin=subprocess.PIPE)
    with Pool(4) as p:
        for b in p.imap(frameb, range(round(TOTAL * 30)), 4): ff.stdin.write(b)
    ff.stdin.close(); ff.wait()
