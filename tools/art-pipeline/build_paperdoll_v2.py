#!/usr/bin/env python3
"""Paperdoll v2 pack: the classic-pose doll layers rendered on the owner's PC (Blender, DollPose, 900 x 1260, each item alone with
the body as holdout) become the files the game draws over the painted bare body. Plan: assets/art/paperdoll-v2/README.md.

In:   a folder of renders  <layer>.png  (piece_<set>_<slot>, helm_<model>, neck_<model>, shield_<model>, weapon_<key>,
      outfit_<robe|cloak|tabard|royal>, belt_belt, ...), optional <layer>_metal.png / _cloth.png / _skin.png masks (white = that part)
      and the painted bodies assets/art/paperdoll-v2/source/<b>-body-painted.webp.
Out:  assets/art/paperdoll-v2/<b>/<layer>.webp  each layer cropped to its own box, at SCALE of the render (600 x 840 frame), after
      the painterly pass; masks as <layer>.<kind>.png (1-bit) when given;
      assets/art/paperdoll-v2/<b>/body.webp  the painted body at the same scale;
      src/paperdoll-v2-art.js  SF.PAPERDOLL_V2: frame size, and per body the body and every layer's box, image and masks, embedded
      as base64 (about 13 KB a layer), so the one-file offline build carries the doll like v1 did.

The painterly pass (owner's hybrid look, 2026-12-18): edge-keeping smoothing that flattens 3D noise, highlights compressed so
metal reads matte like the painted body, and a slight warm grade towards the painting. It never moves a pixel's alpha, so a
layer still sits exactly where it was rendered.

  python3 tools/art-pipeline/build_paperdoll_v2.py --body m RENDERS_DIR [--body f RENDERS_DIR] [--no-paint] [--embed]
  python3 tools/art-pipeline/build_paperdoll_v2.py --empty --embed      # no layers yet: the game keeps drawing the v1 doll
"""
import base64, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PD = os.path.join(ROOT, 'assets/art/paperdoll-v2')
FRAME = (900, 1260); SCALE = 2 / 3   # 600 x 840: twice the 300 x 420 doll on screen
MASKS = ('metal', 'cloth', 'skin')


def painterly(rgba):
    """the hybrid look's pass over one layer (RGBA uint8 array); alpha untouched"""
    import cv2
    rgb, al = rgba[..., :3], rgba[..., 3:]
    bgr = cv2.cvtColor(np.ascontiguousarray(rgb), cv2.COLOR_RGB2BGR)
    s = cv2.bilateralFilter(bgr, 9, 40, 6)
    s = cv2.edgePreservingFilter(s, flags=1, sigma_s=12, sigma_r=.15)
    f = s.astype(np.float32) / 255
    f = np.where(f > .7, .7 + (f - .7) * .45, f)                     # matte: soft-compress the specular
    f[..., 2] = np.clip(f[..., 2] * 1.04 + .015, 0, 1); f[..., 0] *= .94   # warm, towards the painted body (BGR)
    return np.concatenate([cv2.cvtColor((f * 255).astype(np.uint8), cv2.COLOR_BGR2RGB), al], 2)


def shrink(im):
    return im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)


def pack_body(b, src, paint, table):
    out = os.path.join(PD, b); os.makedirs(out, exist_ok=True)
    body = Image.open(os.path.join(PD, 'source', f'{b}-body-painted.webp')).convert('RGBA')
    assert body.size == FRAME, f'{b} body is {body.size}, not {FRAME}'
    shrink(body).save(os.path.join(out, 'body.webp'), 'WEBP', quality=86, method=6)
    b64 = lambda path: base64.b64encode(open(path, 'rb').read()).decode()
    T = table.setdefault(b, {'body': b64(os.path.join(out, 'body.webp')), 'layers': {}})
    for f in sorted(os.listdir(src)):
        if not f.endswith('.png') or any(f.endswith('_' + k + '.png') for k in MASKS): continue
        key = f[:-4]
        if key == 'body': continue   # the bare 3D body: the painted one (source/<b>-body-painted.webp) is the base
        im = Image.open(os.path.join(src, f)).convert('RGBA')
        if im.size != FRAME: print(f'skip {f}: {im.size}'); continue
        a = np.array(im)
        if a[..., 3].max() < 16: print(f'skip {f}: empty'); continue
        if paint: a = painterly(a)
        im = shrink(Image.fromarray(a)); box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        im.crop(box).save(os.path.join(out, key + '.webp'), 'WEBP', quality=86, method=6)
        e = {'x': box[0], 'y': box[1], 'w': box[2] - box[0], 'h': box[3] - box[1], 'img': b64(os.path.join(out, key + '.webp'))}
        for k in MASKS:
            mp = os.path.join(src, f'{key}_{k}.png')
            if os.path.exists(mp):
                shrink(Image.open(mp).convert('L')).crop(box).point(lambda v: 255 if v > 127 else 0).convert('1').save(os.path.join(out, f'{key}.{k}.png'))
                e[k] = b64(os.path.join(out, f'{key}.{k}.png'))
        T['layers'][key] = e
    print(f'{b}: {len(T["layers"])} layers')


def main(argv):
    paint = '--no-paint' not in argv; embed = '--embed' in argv; table = {}
    i = 0
    while i < len(argv):
        if argv[i] == '--body': pack_body(argv[i + 1], argv[i + 2], paint, table); i += 3
        else: i += 1
    if not table and '--empty' not in argv: print(__doc__); return 2
    if embed:
        meta = {'version': '2.0.0', 'frame': [round(FRAME[0] * SCALE), round(FRAME[1] * SCALE)], 'bodies': table}
        with open(os.path.join(ROOT, 'src/paperdoll-v2-art.js'), 'w') as fh:
            fh.write('/* generated by tools/art-pipeline/build_paperdoll_v2.py: the classic-pose paper doll layers, WebP base64 */\n')
            fh.write('SF.PAPERDOLL_V2 = ' + json.dumps(meta, separators=(',', ':')) + ';\n')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
