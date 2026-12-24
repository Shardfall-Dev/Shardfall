#!/usr/bin/env python3
"""Replace one animation of one creature in a packed bestiary sheet, leaving every other frame as it is.

    python3 tools/art-pipeline/replace_anim.py <render_dir> --pack assets/bestiary/v1.3.0 --id dire_wolf --anim idle --action Idle \
        [--layer body] [--duration 250]

<render_dir> is sf_render's output for that action alone (8 directions). The sheet keeps its palette: old columns are copied
pixel for pixel, new frames are matched to the nearest palette colour. The mask sheet and the manifest layout follow. Use it
when only one clip changed (bestiary_pack.py rebuilds the whole sheet from a full render)."""
import argparse, json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'sprites3d'))
import sf_pack  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0]); ap.add_argument('render_dir'); ap.add_argument('--pack', required=True)
    ap.add_argument('--id', required=True); ap.add_argument('--anim', default='idle'); ap.add_argument('--action', default='Idle')
    ap.add_argument('--layer', default='body'); ap.add_argument('--duration', type=int, default=250); o = ap.parse_args()
    mpath = os.path.join(o.pack, 'manifest.json'); man = json.load(open(mpath)); mob = next(m for m in man['mobs'] if m['id'] == o.id)
    c = json.load(open(os.path.join(o.render_dir, 'render.json')))['config']; cw, ch = man['frame']['width'], man['frame']['height']
    oc = c.get('outline', '#1c140e'); lay = mob['layout']; old = lay['animations'][o.anim]['frames']
    if old != list(range(old[0], old[0] + len(old))): raise SystemExit('replace_anim: the old frames are not one block of columns')
    adir = os.path.join(o.render_dir, o.layer, o.action); n = len([f for f in os.listdir(os.path.join(adir, 'S')) if f.endswith('.png') and '.' not in f[:-4]])
    a, b = old[0], old[-1] + 1; ncols = len(lay['columns']) - len(old) + n
    frames, masks = {}, {}
    for r, d in enumerate(man['rows']):
        for f in range(n):
            p = os.path.join(adir, d, '%02d.png' % f)
            im = sf_pack.downscale(Image.open(p).convert('RGBA'), (cw, ch), 'color')
            if oc: im = sf_pack.outline(im, sf_pack.hexrgb(oc))
            bb = sf_pack.bbox_alpha(im, 8)
            if not bb or bb[0] <= 0 or bb[1] <= 0 or bb[2] >= cw or bb[3] >= ch: raise SystemExit('replace_anim: %s %s %02d is empty or touches the cell border %s' % (o.id, d, f, bb))
            frames[r, f] = im
            if mob.get('mask'):
                m = sf_pack.downscale(Image.open(p[:-4] + '.mask.png').convert('RGBA'), (cw, ch), 'mask'); m.putalpha(im.getchannel('A')); masks[r, f] = m

    def splice(sheet, cells):
        out = np.zeros((sheet.shape[0], cw * ncols) + sheet.shape[2:], sheet.dtype)
        out[:, :a * cw] = sheet[:, :a * cw]; out[:, (a + n) * cw:] = sheet[:, b * cw:]
        for (r, f), cell in cells.items(): out[r * ch:(r + 1) * ch, (a + f) * cw:(a + f + 1) * cw] = cell
        return out

    apath = os.path.join(o.pack, mob['atlas']); sheet = Image.open(apath)
    if sheet.mode == 'P':
        pal = np.array(sheet.getpalette('RGBA'), dtype=np.int32).reshape(-1, 4)
        trns = sheet.info.get('transparency')   # a PNG palette keeps its alpha in tRNS, which getpalette() does not return
        if isinstance(trns, int): pal[trns, 3] = 0
        elif trns is not None: pal[:len(trns), 3] = list(trns)
        pre = lambda x: np.concatenate([x[..., :3] * x[..., 3:] // 255, x[..., 3:]], -1)   # compare premultiplied: clear pixels are all alike
        P = pre(pal); cells = {}
        for k, im in frames.items():
            px = pre(np.asarray(im, dtype=np.int32)).reshape(-1, 4); u, inv = np.unique(px, axis=0, return_inverse=True)
            best = ((u[:, None, :] - P[None, :, :]) ** 2).sum(-1).argmin(1)
            cells[k] = best[inv.reshape(-1)].reshape(ch, cw).astype(np.uint8)
        out = Image.fromarray(splice(np.asarray(sheet), cells), 'P'); out.putpalette(pal[:, :3].astype(np.uint8).tobytes())
        if trns is not None: out.info['transparency'] = trns
    else:
        out = Image.fromarray(splice(np.asarray(sheet.convert('RGBA')), {k: np.asarray(v) for k, v in frames.items()}), 'RGBA')
    out.save(apath, optimize=True)
    if mob.get('mask'):
        kpath = os.path.join(o.pack, mob['mask']); msheet = Image.open(kpath)
        if msheet.mode == 'L':
            cells = {k: np.asarray(Image.composite(m.getchannel('R'), Image.new('L', m.size), m.getchannel('A').point(lambda v: 255 if v else 0))) for k, m in masks.items()}
        else: cells = {k: np.asarray(m.convert(msheet.mode)) for k, m in masks.items()}
        Image.fromarray(splice(np.asarray(msheet), cells), msheet.mode).save(kpath, optimize=True)
    shift = n - len(old)
    lay['columns'][a:b] = ['%s:%s%02d' % (o.anim, o.action, f) for f in range(n)]
    for k, an in lay['animations'].items():
        an['frames'] = list(range(a, a + n)) if k == o.anim else [f + shift if f >= b else f for f in an['frames']]
    lay['animations'][o.anim]['durationMs'] = [o.duration] * n
    json.dump(man, open(mpath, 'w'), indent=1)
    print('replace_anim: %s %s %d -> %d frames' % (o.id, o.anim, len(old), n))


if __name__ == '__main__':
    main()
