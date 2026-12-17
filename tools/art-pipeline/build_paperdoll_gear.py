#!/usr/bin/env python3
"""Painted paperdoll gear pack (v1): turns the Ludo edits in assets/art/creation/paperdoll-v1/gear/ into the layers
src/paperdoll-art.js embeds, drawn by src/paperdoll.js over the creation paperdoll figure (src/creation-art.js).

Sources (Ludo editImage of the creation bases <b>-base.webp, masked with assets/art/creation/paperdoll-v1/masks/, see the README):
  <b>-suit-<set>.webp      the figure in a whole armour set (head untouched)   set: plate chain ring leather studded bone dragon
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
    if not whole and not weapon:   # a helmet keeps the base's own face (so the skin tone and the hair under it still apply): skin-coloured pixels the edit repainted are left out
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


def shorten(e, cut, k):
    """a copy of layer e whose rows above `cut` (the blade, in the layer's own pixels) are squeezed to k of their height, down onto the guard"""
    def sq(b64, mode):
        im = Image.open(io.BytesIO(base64.b64decode(b64))).convert(mode); w, h = im.size; c = max(1, min(h - 1, int(cut)))
        top = im.crop((0, 0, w, c)).resize((w, max(1, round(c * k))), Image.LANCZOS if mode == 'RGBA' else Image.NEAREST)
        out = Image.new(mode, (w, h)); out.paste(im.crop((0, c, w, h)), (0, c)); out.paste(top, (0, c - top.size[1])); return out
    o = dict(e); o['img'] = base64.b64encode(webp(sq(e['img'], 'RGBA'))).decode()
    for m in ('skin', 'cloth'):
        if m in e: o[m] = base64.b64encode(ccpd.png(sq(e[m], 'L').point(lambda v: 255 if v > 127 else 0).convert('1'))).decode()
    return o


def grip_only(e, fx, fy, r):
    """a copy of weapon layer e keeping only the fist (and the arm it hangs from): pixels within r of the fist, or skin or sleeve"""
    im = Image.open(io.BytesIO(base64.b64decode(e['img']))).convert('RGBA'); a = np.array(im); h, w = a.shape[:2]
    Y, X = np.mgrid[0:h, 0:w]; keep = (Y + e['y'] - fy) ** 2 + (X + e['x'] - fx) ** 2 < r * r
    for m in ('skin', 'cloth'):
        if m in e: keep |= np.array(Image.open(io.BytesIO(base64.b64decode(e[m]))).convert('L')) > 127
    keep |= (Y + e['y']) > fy - r * .2   # nothing of the blade below the fist either (the pommel goes with the hand)
    keep &= ~((Y + e['y']) > fy + r * .9)
    a[..., 3] = np.where(keep, a[..., 3], 0); o = dict(e); o['img'] = base64.b64encode(webp(Image.fromarray(a, 'RGBA'))).decode(); return o


def behead(e, k):
    """a copy of layer e without its top k of rows (a spear's head), the shaft's end rounded off by a dark cap"""
    im = Image.open(io.BytesIO(base64.b64decode(e['img']))).convert('RGBA'); a = np.array(im); c = int(a.shape[0] * k); a[:c, :, 3] = 0
    o = dict(e); o['img'] = base64.b64encode(webp(Image.fromarray(a, 'RGBA'))).decode(); return o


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
    pack = {'w': W, 'h': H, 'version': 1, 'layers': {}, 'hands': {}}
    FISTS = json.load(open(os.path.join(GEAR, 'fists.json')))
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
                region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_suit_{body}.png')).convert('L')) > 127
                v, a, er = changed(body, name, base_rgb, F, region, True)
                if smap is None: smap = slot_map(F, a.shape)
                for s in SLOTS:
                    e, im = pack_layer(v, a, er, box, smap == s)
                    if e: L[model + '_' + s] = e; im.save(os.path.join(OUT, f'{body}-{model}_{s}.webp'))
            elif kind == 'weapon':   # a held weapon with the fist closed round its grip: what the edit changed beside the body
                region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_weapon_{body}.png')).convert('L')) > 127
                v, a, er, fgn = changed(body, name, base_rgb, F, region, 'weapon')
                # the old open hand goes: anything in the hand band the edit turned to background (a worn glove's edge included)
                hh, top = F['h'], F['top']; Y = np.mgrid[0:a.shape[0], 0:a.shape[1]][0]; band = ((Y - top) / hh >= .42) & ((Y - top) / hh < .7)
                grow = np.array(Image.fromarray((F['a'] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(13))) > 127
                er = er | (region & (grow | band) & ~fgn)   # also the whole old arm where the edit moved it (an arm piece drawn there goes too)
                e, im = pack_layer(v, a, er, box, np.ones(a.shape, bool))
                if e:   # skin pixels (the fist): the game gives them the character's tone, or a worn glove's colour
                    fx, fy = FISTS[body][model]; cx2, cy = box[0] + fx / sx, box[1] + fy / sy   # the fist, marked by hand in gear/fists.json
                    Y, X = np.mgrid[0:a.shape[0], 0:a.shape[1]]
                    sk = skin_like(v, skin_ref, .05) & (a > .3) & ((Y - cy) ** 2 + (X - cx2) ** 2 < (.045 * F['h']) ** 2)
                    r_, g_, b_ = v[..., 0], v[..., 1], v[..., 2]; mx_ = v.max(2); sat_ = (mx_ - v.min(2)) / np.maximum(mx_, 1)
                    cloth = (.299 * r_ + .587 * g_ + .114 * b_ > 70) & (sat_ > .09) & (sat_ < .42) & (a > .3) & ~sk & ~skin_like(v, skin_ref, .03) & (X > cx2 - .01 * F['h']) & ((Y - cy) ** 2 + (X - cx2) ** 2 < (.16 * F['h']) ** 2)
                    cm = np.array(Image.fromarray((cloth * 255).astype(np.uint8)).crop(box).resize((W, H), Image.BILINEAR)) > 100   # the moved sleeve: tunic colour or the arm piece's
                    e['cloth'] = base64.b64encode(ccpd.png(Image.fromarray((cm * 255).astype(np.uint8)).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])).convert('1'))).decode()
                    skm = np.array(Image.fromarray((sk * 255).astype(np.uint8)).crop(box).resize((W, H), Image.BILINEAR)) > 100
                    e['skin'] = base64.b64encode(ccpd.png(Image.fromarray((skm * 255).astype(np.uint8)).crop((e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h'])).convert('1'))).decode()
                    L[kind + '_' + model] = e; im.save(os.path.join(OUT, f'{body}-{kind}_{model}.webp'))
                    e['fist'] = [fx, fy]
                    if body == 'f' and model == 'spear':   # every female staff painting raised the arm: her staff is the spear's shaft without its head
                        L['weapon_staff'] = behead(e, .13)
                    if model == 'sword':   # no edit painted a dagger (or a bow or crossbow) at the figure's scale: the dagger is the sword with its
                        L['weapon_dagger'] = shorten(e, FISTS[body]['sword'][1] - e['y'] - 12, .45)   # blade shortened to 45%; 'grip' is its fist
                        L['weapon_grip'] = grip_only(e, fx, fy, .05 * F['h'] * sx)   # alone, drawn over a bow or crossbow from the gear art
            elif kind in ('helm', 'shield'):
                region = np.array(Image.open(os.path.join(PD, 'masks', f'mask_{"head" if kind == "helm" else "shield"}_{body}.png')).convert('L')) > 127
                v, a, er = changed(body, name, base_rgb, F, region, False)
                e, im = pack_layer(v, a, er if kind == 'helm' else np.zeros_like(er), box, np.ones(a.shape, bool))
                if e: L[kind + '_' + model] = e; im.save(os.path.join(OUT, f'{body}-{kind}_{model}.webp'))
        print(body, len(L), 'layers')
    json.dump({'w': W, 'h': H, 'hands': pack['hands'], 'layers': {b: sorted(v) for b, v in pack['layers'].items()}}, open(os.path.join(OUT, 'pack.json'), 'w'), indent=1)
    if embed:
        js = '/* Painted paperdoll gear v1 (generated by tools/art-pipeline/build_paperdoll_gear.py from the Ludo edits in assets/art/creation/paperdoll-v1/gear/). Do not edit by hand. */\n'
        js += 'SF.PAPERDOLL_ART=' + json.dumps(pack, separators=(',', ':')) + ';\n'
        open(os.path.join(ROOT, 'src/paperdoll-art.js'), 'w').write(js)
        print('src/paperdoll-art.js', len(js) // 1024, 'KB')


if __name__ == '__main__':
    main()
