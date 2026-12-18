#!/usr/bin/env python3
"""Painted paperdoll gear pack (v1): turns the Ludo edits in assets/art/creation/paperdoll-v1/gear/ into the layers
src/paperdoll-art.js embeds, drawn by src/paperdoll.js over the creation paperdoll figure (src/creation-art.js).

Sources (Ludo editImage of the creation bases <b>-base.webp, masked with assets/art/creation/paperdoll-v1/masks/, see the README):
  <b>-suit-<set>.webp      the figure in a whole armour set (head untouched)   set: plate chain ring leather studded bone dragon royal (Lord Scottish's, not an item)
  <b>-helm-<model>.webp    the figure wearing one helmet (HERO3D.helmets models)
  <b>-shield-<model>.webp  the figure holding one shield in the left hand (HERO3D.shields models)

A layer is what the edit changed (difference to the base, background left out), cut to the slot's part of the body: a suit
is split into neck, chest, arms, hands, legs and feet, so a plate chest over leather leggings shows exactly that. Where the
base figure stood but the edit shows background (a slimmer garment), the layer carries an erase mask, so the linen under it
does not stick out. Layers are cropped to their own box and stored as WebP with alpha.

  python3 tools/art-pipeline/build_paperdoll_gear.py            # writes assets/art/creation/paperdoll-v1/gear-pack/
  python3 tools/art-pipeline/build_paperdoll_gear.py --embed    # also writes src/paperdoll-art.js
"""
import base64, glob, io, json, os, sys
import io
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
PD = os.path.join(ROOT, 'assets/art/creation/paperdoll-v1')
GEAR = os.path.join(PD, 'gear'); OUT = os.path.join(PD, 'gear-pack')
sys.path.insert(0, HERE); import build_creation_paperdoll as ccpd   # the creation pack's crop: the same 300 x 420 frame
W, H = ccpd.W, ccpd.H
SLOTS = ['neck', 'chest', 'arms', 'hands', 'legs', 'feet']


def webp(im, q=82):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return b.getvalue()


def figure(body):
    """the base cut-out's geometry: top, bottom, centre x, the narrowest neck row"""
    a = np.array(ccpd.load(body + '-cut'))[..., 3] > 40
    ys, xs = np.where(a); top, bot = ys.min(), ys.max(); hh = bot - top
    neck = min(range(top + 40, int(top + .3 * hh)), key=lambda y: a[y].sum())
    return dict(a=a, top=top, bot=bot, h=hh, cx=(xs.min() + xs.max()) // 2, neck=neck, skin=ccpd.skin_mask(ccpd.load(body + '-cut'), body))


def slot_map(F, shape):
    """every pixel's slot for a suit (source pixels). Fractions of the figure's height, measured on both bases: the arms hang
    straight, so outside the torso's half width is sleeve and hand; hands from the cuff down; legs below the hem; feet below the shin."""
    hh, top, cx = F['h'], F['top'], F['cx']; Y, X = np.mgrid[0:shape[0], 0:shape[1]]
    fy = (Y - top) / hh; side = np.abs(X - cx) > .135 * hh
    m = np.full(shape, 'chest', dtype=object)
    m[(Y < F['neck'] + .075 * hh) & ~side] = 'neck'
    m[side & (fy < .515)] = 'arms'
    m[side & (fy >= .515) & (fy < .68)] = 'hands'
    m[~side & (fy >= .6)] = 'legs'
    m[fy >= .84] = 'feet'
    return m


def box7(x, r=3):
    """mean over a (2r+1)^2 box (integral image)"""
    p = np.pad(x.astype(np.float64), r + 1, mode='edge'); c = p.cumsum(0).cumsum(1); k = 2 * r + 1
    return ((c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k))[:x.shape[0], :x.shape[1]]


def changed(body, name, base_rgb, F, region, whole):
    crown = name == 'helm-royal_crown'   # gold on the bald scalp: skin-hued, but all crown
    v = np.array(Image.open(os.path.join(GEAR, f'{body}-{name}.webp')).convert('RGB')).astype(np.float32)
    bg = np.median(np.concatenate([v[:40, :40].reshape(-1, 3), v[:40, -40:].reshape(-1, 3)]), 0)
    # background = the background-coloured pixels connected to the frame's edge (flood fill), so dark leather or mail that
    # happens to match the backdrop's grey inside the figure stays figure
    lum = v @ np.array([.299, .587, .114], np.float32); bl = box7
    sd = np.sqrt(np.maximum(bl(lum * lum) - bl(lum) ** 2, 0))   # local texture: the backdrop and the edit's soft halo are smooth
    dd = np.abs(v - bg).sum(2)
    near = ((dd < 30) | ((dd < 60) & (sd < 4.5))).astype(np.uint8) * 255
    fl = Image.fromarray(near).copy(); hh, ww = near.shape   # a copy: an image over a numpy buffer is not filled in place
    for seed in [(0, 0), (ww - 1, 0), (0, hh - 1), (ww - 1, hh - 1), (ww // 2, hh - 1), (ww // 2, 0)]:
        if fl.getpixel(seed) == 255: ImageDraw.floodfill(fl, seed, 128)
    fg = np.array(fl) != 128
    fg = np.array(Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))) > 127
    d = np.abs(v - base_rgb).sum(2)
    if whole is True:   # inside the body a suit is always suit: dark leather that matches the backdrop must not read as a gap (it showed see-through)
        fg = fg | (np.array(Image.fromarray((F['a'] * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))) > 127)
    # a suit replaces the whole body under its mask (its own trousers and boots included, even where they look like the base's);
    # a helmet or shield is only what the edit changed. Bare skin the edit left alone stays the base's, so the skin tone applies.
    weapon = whole == 'weapon'; whole = whole is True
    paint = fg & region & ~((d < 40) & (F['skin'] > .5)) if whole else fg & (d > 36) & region
    if weapon:   # the sleeve stays the base's (so a worn arm piece still shows): tunic-like pixels over the old figure are left out
        r, g, b = v[..., 0], v[..., 1], v[..., 2]; mx = v.max(2); sat = (mx - v.min(2)) / np.maximum(mx, 1)
        lum = .299 * r + .587 * g + .114 * b; skn = skin_like(v, skin_ref_of(F, base_rgb), .03)
        paint &= ~(F['a'] & (lum > 45) & (sat > .02) & (sat < .45) & ~skn)
    if not whole and not weapon and not crown:   # a helmet keeps the base's own face (so the skin tone and the hair under it still apply): skin-coloured pixels the edit repainted are left out
        r, g, b = v[..., 0], v[..., 1], v[..., 2]; mx = v.max(2); sat = (mx - v.min(2)) / np.maximum(mx, 1)
        paint &= ~((r > g) & (g > b) & (sat > .22) & (sat < .62) & (mx > 95) & (r - b > 45) & (F['skin'] > .3))
    paint = ccpd.close(paint, 5)
    if not weapon and not whole:   # a shield or helmet painted close to the linen under it: fill its enclosed holes over the body
        paint = paint | (fill_holes(paint) & region & (F['a'] | ('shield' in name)))   # a shield's own outline closes its holes (its grey paint matched the backdrop)
    paint = np.array(Image.fromarray((paint * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))) > 127   # drop specks
    a = np.array(Image.fromarray((paint * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9))).astype(np.float32) / 255 * fg
    erase = F['a'] & ~fg & region   # the base figure showed here, the edit shows background: hide the base
    erase = np.array(Image.fromarray((erase * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))) > 90
    if weapon:   # backdrop shut in between the haft, a raised arm and the body is backdrop too (the flood fill cannot reach it)
        fg = fg & ~((near > 0) & region & (d > 36))
    return (v, a, erase, fg) if weapon else (v, a, erase)


def fill_holes(m):
    """the pixels enclosed by m (not reachable from the frame's edge without crossing it)"""
    im = Image.fromarray(np.where(m, 0, 255).astype(np.uint8)).copy(); h, w = m.shape
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if im.getpixel(seed) == 255: ImageDraw.floodfill(im, seed, 128)
    return np.array(im) == 255


def skin_ref_of(F, base_rgb):
    sm = F['skin'] > .5; return (base_rgb[sm] / np.maximum(base_rgb[sm].sum(1, keepdims=True), 1)).mean(0)


def skin_like(v, ref, tol=.022):
    """pixels of the base's own skin colour (chromaticity within a tolerance of the base skin's mean, not too dark): the fist,
    told apart from brown wood and leather, which are redder-yellow and darker"""
    s = np.maximum(v.sum(2), 1); c = v[..., :2] / s[..., None]; d = np.sqrt(((c - ref[None, None, :2]) ** 2).sum(2))
    return (d < tol) & (v.max(2) > 110)


def fist_layer(body, model, base_rgb, F, box, skin_ref):
    """the closed fist of gear/<b>-fist-<set>.webp: what the edit changed in the hand box (against the painting it was made from),
    an erase mask for the open hand it replaces (and the fist's own hole), the skin pixels (they take the character's tone),
    and where the fist closes (frame pixels): the held weapon's grip goes there, behind the fingers"""
    src = base_rgb if model == 'base' else np.array(Image.open(os.path.join(GEAR, f'{body}-suit-{model}.webp')).convert('RGB')).astype(np.float32)
    v = np.array(Image.open(os.path.join(GEAR, f'{body}-fist-{model}.webp')).convert('RGB')).astype(np.float32)
    region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_fist_{body}.png')).convert('L').filter(ImageFilter.MaxFilter(9))) > 127
    bg = np.median(np.concatenate([v[:40, :40].reshape(-1, 3), v[:40, -40:].reshape(-1, 3)]), 0)
    isbg = lambda x: np.abs(x - bg).sum(2) < 34
    vb, sb = isbg(v) & region, isbg(src) & region
    d = np.abs(v - src).sum(2)
    paint = region & ~vb & (d > 30); paint = ccpd.close(paint, 5)
    paint = np.array(Image.fromarray((paint * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))) > 127
    # keep the largest piece (the fist with its cuff), not specks of repainted cloth
    from collections import deque
    lab = np.zeros(paint.shape, np.int32); n = 0; best = (0, 0); ys, xs = np.where(paint)
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]: continue
        n += 1; q = deque([(y0, x0)]); lab[y0, x0] = n; c = 0
        while q:
            y, x = q.popleft(); c += 1
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < lab.shape[0] and 0 <= xx < lab.shape[1] and paint[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; q.append((yy, xx))
        if c > best[0]: best = (c, n)
    paint = lab == best[1]
    paint = paint | (fill_holes(paint) & ~vb)   # the parts of the hand the edit left alone belong to the fist too (else the grip showed through them); its real hole stays open
    erase = region & vb & (~sb | F['a'])   # the open hand (or the base figure's) where the fist now shows backdrop, the hole through the fist too
    a = np.array(Image.fromarray((paint * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32) / 255
    e, im = pack_layer(v, a, erase, box, np.ones(a.shape, bool))
    if not e: return None
    im.save(os.path.join(OUT, f'{body}-fist_{model}.webp'))
    sx, sy = W / (box[2] - box[0]), H / (box[3] - box[1])
    bare = model in BARE[body]
    s_ = np.maximum(v.sum(2), 1); c_ = v[..., :2] / s_[..., None]; dch = np.sqrt(((c_ - skin_ref[None, None, :2]) ** 2).sum(2))
    sk = paint & (dch < .06) & (v.max(2) > 50) if bare else np.zeros_like(paint)   # a bare fist's skin (its armour cuff keeps its colour)
    skm = np.array(Image.fromarray((sk * 255).astype(np.uint8)).crop(box).resize((W, H), Image.BILINEAR)) > 100
    e['skin'] = base64.b64encode(ccpd.png(Image.fromarray((skm * 255).astype(np.uint8)).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])).convert('1'))).decode()
    # the fist: the painted pixels below the wrist (the lower 60 % of the piece); its centre is where the grip passes
    ys, xs = np.where(paint); lo = ys >= ys.min() + .4 * (ys.max() - ys.min())
    e['grip'] = [round((xs[lo].mean() - box[0]) * sx, 1), round((ys[lo].mean() - box[1]) * sy, 1)]
    # the fist's outline (its convex hull): the held weapon is cut away inside it, so the grip never shows through a gap between the fingers
    ys, xs = np.where(paint); pts = sorted(set(zip(xs.tolist(), ys.tolist())))
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo_, up_ = [], []
    for q in pts:
        while len(lo_) >= 2 and cross(lo_[-2], lo_[-1], q) <= 0: lo_.pop()
        lo_.append(q)
    for q in reversed(pts):
        while len(up_) >= 2 and cross(up_[-2], up_[-1], q) <= 0: up_.pop()
        up_.append(q)
    hm = Image.new('L', (paint.shape[1], paint.shape[0]), 0); ImageDraw.Draw(hm).polygon(lo_[:-1] + up_[:-1], fill=255)
    hm = np.array(hm.crop(box).resize((W, H), Image.BILINEAR)) > 100
    e['hull'] = base64.b64encode(ccpd.png(Image.fromarray((hm * 255).astype(np.uint8)).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])).convert('1'))).decode()
    e['bare'] = bare   # a bare hand (no glove): it goes with any arm piece when no gloves are worn
    print(body, model, 'skin', round(sk.sum() / max(1, paint.sum()), 2))
    return e


def held_layer(path, spec, figh):
    """an upright weapon painting turned as it hangs (head or point down when flip), cut to its own box and sized for the
    taller body; grip = where the fist closes, in its pixels: the middle of the painting's narrow part at the grip height"""
    im = Image.open(path).convert('RGBA'); a = np.array(im)[..., 3]; ys, xs = np.where(a > 40)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    if spec['flip']: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    gy = spec['grip'] if not spec['flip'] else 1 - spec['grip']
    th = max(40, round(spec['len'] * figh * 1.25)); im = im.resize((max(4, round(im.width * th / im.height)), th), Image.LANCZOS)
    al = np.array(im)[..., 3] > 100; row = int(gy * (th - 1)); run = np.where(al[row])[0]
    if not len(run): run = np.where(al.any(0))[0]
    gx = float(run.mean())
    return {'w': im.width, 'h': im.height, 'grip': [round(gx, 1), round(gy * th, 1)], 'len': spec['len'], 'img': base64.b64encode(webp(im, 86)).decode()}



def pack_layer(v, a, erase, box, sel):
    """crop the layer (source pixels where sel) to the 300 x 420 frame and then to its own box"""
    a = a * sel; er = erase & sel
    rgba = np.dstack([np.clip(v, 0, 255), (a * 255)]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA').crop(box).resize((W, H), Image.LANCZOS)
    em = Image.fromarray((er * 255).astype(np.uint8)).crop(box).resize((W, H), Image.BILINEAR)
    al = np.array(im)[..., 3] > 8; ea = np.array(em) > 60
    if al.sum() < 30 and ea.sum() < 30: return None, None
    ys, xs = np.where(al | ea); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    e = {'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0), 'img': base64.b64encode(webp(im.crop((x0, y0, x1, y1)))).decode()}
    if ea.sum() >= 30: e['erase'] = base64.b64encode(ccpd.png(Image.fromarray((ea * 255).astype(np.uint8)).crop((x0, y0, x1, y1)).convert('1'))).decode()
    return e, im


def main():
    embed = '--embed' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    pack = {'w': W, 'h': H, 'version': 2, 'layers': {}, 'hands': {}, 'figh': {}, 'held': {}}
    global BARE; BARE = {k: set(v) for k, v in json.load(open(os.path.join(GEAR, 'fists.json'))).items() if k != '_'}
    HELD = {k: v for k, v in json.load(open(os.path.join(GEAR, 'held.json'))).items() if k != '_'}
    for body in 'mf':
        F = figure(body); box = ccpd.crop_box(body); L = pack['layers'][body] = {}
        base_rgb = np.array(ccpd.load(body + '-base').convert('RGB')).astype(np.float32)
        sx, sy = W / (box[2] - box[0]), H / (box[3] - box[1]); P = lambda x, y: [round((x - box[0]) * sx, 1), round((y - box[1]) * sy, 1)]
        # where the hanging hands hold things (frame pixels): the hand blobs' centres, measured on the base silhouette
        hh, top, cx = F['h'], F['top'], F['cx']; hy = int(top + .6 * hh); row = np.where(F['a'][hy])[0]
        pack['hands'][body] = {'right': P(row.min() + 18, hy), 'left': P(row.max() - 18, hy)}   # the figure's right hand is on the viewer's left
        smap = None
        sm = F['skin'] > .5; skin_ref = (base_rgb[sm] / np.maximum(base_rgb[sm].sum(1, keepdims=True), 1)).mean(0)
        for f in sorted(glob.glob(os.path.join(GEAR, body + '-*.webp'))):
            name = os.path.basename(f)[2:-5]; kind, model = name.split('-', 1)
            if kind == 'suit':
                region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_{"royal" if model == "royal" else "suit"}_{body}.png')).convert('L')) > 127   # the king's mask reaches out for his cape
                v, a, er = changed(body, name, base_rgb, F, region, True)
                if smap is None: smap = slot_map(F, a.shape)
                for s in SLOTS:
                    e, im = pack_layer(v, a, er, box, smap == s)
                    if e: L[model + '_' + s] = e; im.save(os.path.join(OUT, f'{body}-{model}_{s}.webp'))
            elif kind == 'fist':   # the right hand closed into an empty fist, per set (or the bare base): drawn over the held weapon's grip
                e = fist_layer(body, model, base_rgb, F, box, skin_ref)
                if e: L['fist_' + model] = e
            elif kind in ('helm', 'shield'):
                region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_{"head" if kind == "helm" else "shield"}_{body}.png')).convert('L')) > 127
                v, a, er = changed(body, name, base_rgb, F, region, False)
                e, im = pack_layer(v, a, er if kind == 'helm' else np.zeros_like(er), box, np.ones(a.shape, bool))
                if e: L[kind + '_' + model] = e; im.save(os.path.join(OUT, f'{body}-{kind}_{model}.webp'))
        pack['figh'][body] = round(F['h'] * sy, 1)   # the figure's height in frame pixels: held weapons are sized to it
        print(body, len(L), 'layers')
    for f in sorted(glob.glob(os.path.join(GEAR, 'held-*.webp'))):   # held weapons: one upright painting per family, shared by both bodies
        fam = os.path.basename(f)[5:-5]; e = held_layer(f, HELD[fam], max(pack['figh'].values()))
        pack['held'][fam] = e; Image.open(io.BytesIO(base64.b64decode(e['img']))).save(os.path.join(OUT, f'held_{fam}.webp'))
    json.dump({'w': W, 'h': H, 'hands': pack['hands'], 'figh': pack['figh'], 'held': sorted(pack['held']), 'layers': {b: sorted(v) for b, v in pack['layers'].items()}}, open(os.path.join(OUT, 'pack.json'), 'w', newline='\n'), indent=1)
    if embed:
        js = '/* Painted paperdoll gear v1 (generated by tools/art-pipeline/build_paperdoll_gear.py from the Ludo edits in assets/art/creation/paperdoll-v1/gear/). Do not edit by hand. */\n'
        js += 'SF.PAPERDOLL_ART=' + json.dumps(pack, separators=(',', ':')) + ';\n'
        open(os.path.join(ROOT, 'src/paperdoll-art.js'), 'w', newline='\n').write(js)
        print('src/paperdoll-art.js', len(js) // 1024, 'KB')


if __name__ == '__main__':
    main()
