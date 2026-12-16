#!/usr/bin/env python3
"""Character-creation paperdoll pack (v1): turns the Ludo paintings in
assets/art/creation/paperdoll-v1/source/ into the compact layers src/creation-art.js embeds.

Sources (Ludo createImage + editImage + removeBackground, see the folder README):
  <b>-base.webp   bald, clean-shaven, undyed linen figure on a dark background   (b = m | f)
  <b>-cut.webp    the same painting with the background removed (alpha)
  <b>-<style>.webp the base edited to wear platinum-grey hair / a beard (nothing else changes)

Output per body: the cut-out figure, a skin mask and a tunic mask (grey PNGs), and one RGBA layer per hair
or beard style (grey hair, alpha = what the edit added). The game tints the grey layers with the chosen hair
colour and shifts the masked skin / tunic pixels to the chosen tone, so every creation choice is painted.

  python3 tools/art-pipeline/build_creation_paperdoll.py            # writes assets/art/creation/paperdoll-v1/pack/
  python3 tools/art-pipeline/build_creation_paperdoll.py --embed    # also writes src/creation-art.js
"""
import base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(ROOT, 'assets/art/creation/paperdoll-v1/source')
OUT = os.path.join(ROOT, 'assets/art/creation/paperdoll-v1/pack')
W, H = 300, 420                      # packed size of every layer (same crop for both bodies)
HAIR = {'m': {k: k for k in ['short', 'long', 'ponytail', 'pageboy', 'receding', 'mohawk']},
        'f': {k: k for k in ['short', 'long', 'ponytail', 'pageboy', 'buns', 'pigtails']}}
BEARD = {'m': {'mustache': 'mustache', 'goatee': 'goatee', 'short': 'shortbeard', 'long': 'longbeard', 'vandyke': 'vandyke'}, 'f': {}}   # game facial-hair id (CR.FACIAL) -> source file
# boxes in source pixels (864x1152) where skin may be: head+neck, left and right hand/forearm
SKIN_BOX = {'m': [(330, 0, 540, 215), (170, 590, 300, 700), (560, 590, 690, 700)],
            'f': [(330, 0, 540, 215), (170, 590, 300, 700), (560, 590, 690, 700)]}


def load(n):
    return Image.open(os.path.join(SRC, n + '.webp')).convert('RGBA')


def crop_box(body):
    a = np.array(load(body + '-cut'))[..., 3] > 40
    ys, xs = np.where(a)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    pad_top = int((y1 - y0) * 0.05)              # room for the mohawk and buns
    y0 = max(0, y0 - pad_top); y1 = min(1151, y1 + 6)
    h = y1 - y0; w = int(h * W / H); cx = (x0 + x1) // 2
    return cx - w // 2, y0, cx + w // 2, y1


def png(im, **kw):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True, **kw); return b.getvalue()


def webp(im, q=86):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return b.getvalue()


def close(m, k=9):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
    return np.array(im) > 127


def soft(m, blur=1.2):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(blur))
    return np.array(im).astype(np.float32) / 255


def skin_mask(cut, body):
    rgba = np.array(cut).astype(np.float32); rgb = rgba[..., :3]; alpha = rgba[..., 3] > 128
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    m = (r > g) & (g > b) & (sat > 0.2) & (sat < 0.66) & (mx > 80) & (mx < 245) & alpha
    allow = np.zeros(m.shape, bool)
    for x0, y0, x1, y1 in SKIN_BOX[body]: allow[y0:y1, x0:x1] = True
    m &= allow
    head = np.zeros(m.shape, bool); head[:215, 340:530] = True   # face: fill eyes, lips and brows too (bald base)
    m = close(m, 11) | (head & alpha & (mx < 232))
    return soft(m)


def cloth_mask(cut, skin):
    rgba = np.array(cut).astype(np.float32); rgb = rgba[..., :3]; alpha = rgba[..., 3] > 128
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    m = (mx > 105) & (sat < 0.43) & alpha                # the linen, folds included; the belt is browner and darker
    m[:215, :] = False; m[640:, :] = False               # nothing above the collar, never the trousers
    m = close(m, 9)
    return np.clip(soft(m, 1.0) - skin, 0, 1)


def layer(body, style, base_rgb):
    v = np.array(load(f'{body}-{style}').convert('RGB')).astype(np.float32)
    d = np.abs(v - base_rgb).sum(2)
    d[640:, :] = 0                                # layers never reach below the belt line
    a = np.clip((d - 34) / 70, 0, 1)
    a = np.array(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    lum = (v @ np.array([.299, .587, .114], np.float32))
    return lum, a


def main():
    embed = '--embed' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    pack = {'w': W, 'h': H, 'bodies': {}}
    for body in 'mf':
        box = crop_box(body)
        base = load(body + '-base'); cut = load(body + '-cut')
        base_rgb = np.array(base.convert('RGB')).astype(np.float32)
        skin = skin_mask(cut, body); cloth = cloth_mask(cut, skin)
        # base skin and cloth means (what the runtime recolours from)
        cm = np.array(cut.convert('RGB')).astype(np.float32)
        sk_mean = (cm * skin[..., None]).sum((0, 1)) / max(skin.sum(), 1)
        cl_mean = (cm * cloth[..., None]).sum((0, 1)) / max(cloth.sum(), 1)
        rs = lambda im, mode=None: im.crop(box).resize((W, H), Image.LANCZOS)
        figure = rs(cut)
        entry = {'fig': base64.b64encode(webp(figure, 88)).decode(), 'skinMean': [round(float(x), 1) for x in sk_mean], 'clothMean': [round(float(x), 1) for x in cl_mean]}
        for nm, mk in (('skin', skin), ('cloth', cloth)):
            g = rs(Image.fromarray((mk * 255).astype(np.uint8)))
            entry[nm] = base64.b64encode(png(g)).decode()
            g.save(os.path.join(OUT, f'{body}-{nm}-mask.png'))
        figure.save(os.path.join(OUT, f'{body}-figure.webp'), quality=88)
        entry['hair'] = {}; entry['beard'] = {}
        for kind, names in (('hair', HAIR[body]), ('beard', BEARD[body])):
            for st, fn in names.items():
                lum, a = layer(body, fn, base_rgb)
                rgba = np.dstack([np.clip(lum, 0, 255), np.clip(lum, 0, 255), np.clip(lum, 0, 255), a * 255]).astype(np.uint8)
                im = rs(Image.fromarray(rgba, 'RGBA'))
                # keep grey + alpha only (2 channels worth): LA PNG is smaller than RGBA
                la = Image.merge('LA', (im.split()[0], im.split()[3]))
                entry[kind][st] = base64.b64encode(png(la)).decode()
                la.save(os.path.join(OUT, f'{body}-{kind}-{st}.png'))
        pack['bodies'][body] = entry
    json.dump({k: v for k, v in pack.items() if k != 'bodies'}, open(os.path.join(OUT, 'pack.json'), 'w'))
    if embed:
        js = '/* Character creation paperdoll v1 (generated by tools/art-pipeline/build_creation_paperdoll.py from the Ludo paintings in assets/art/creation/paperdoll-v1/). Do not edit by hand. */\n'
        js += 'SF.CREATION_ART=' + json.dumps(pack, separators=(',', ':')) + ';\n'
        open(os.path.join(ROOT, 'src/creation-art.js'), 'w').write(js)
        print('src/creation-art.js', len(js) // 1024, 'KB')


if __name__ == '__main__':
    main()
