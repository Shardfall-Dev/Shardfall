"""Town decoration kit (town-v1): Ludo-generated prop paintings -> pixel-art kit sprites -> atlas, manifest and the game embed.

    python3 tools/envkit/town_pack.py            # all props in assets/art/envkit/town-v1/props.json
    python3 tools/envkit/town_pack.py --sheet    # also write the labelled preview sheet (work/town/preview.png)

Each prop in props.json names a Ludo picture (assets/art/envkit/town-v1/ludo/<src>.webp, transparent background, made by
generateWithStyle from the mining kit's props so the look matches) and how it sits in the world:
  w     on-screen width in game pixels at 1x (one tile is 64 px wide; 1 m across the view is 45.25 px)
  base  where the foot point sits, as a fraction of the width above the sprite's bottom (default 0.2: the middle of the
        footprint diamond for a compact prop; flat things like beds of flowers use ~0.25)
  col   collider half-size in tiles ([rx, ry]) or null for things you walk through (grass, rubbish, small pots)
  flip  mirror the painting (the other facing); hue: rotate the hue in degrees (canopy and banner colour variants)
The pixel treatment is kit_pack.pixelate (alpha-weighted 2x reduction, adaptive palette, Saltmarsh grading, 1 px outline,
one-level ground shadow), so the props sit with the Blender-rendered kits. A soft ground shadow is painted under each
picture first (the sun comes from the screen's left: the shadow falls to the right), since the paintings have none.
Writes assets/art/envkit/town-v1/{atlas_town*.png, manifest.json, contact_sheet.png} and src/envkit-art-town.js.
"""
import json, os, sys, argparse, base64, io, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(__file__))
from kit_pack import pixelate, pack, ROOT  # noqa: E402

KIT = os.path.join(ROOT, 'assets', 'art', 'envkit', 'town-v1')

def hue_rotate(im, deg):
    a = np.asarray(im).astype(float) / 255; rgb = a[..., :3]
    mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1e-6)
    hsv = np.vectorize(colorsys.rgb_to_hsv, otypes=[float, float, float])(rgb[..., 0], rgb[..., 1], rgb[..., 2])
    h = (hsv[0] + deg / 360.0) % 1.0
    # only saturated pixels turn (cloth, paint); wood, stone and iron keep their colour
    h = np.where(sat > 0.35, h, hsv[0])
    r, g, b = np.vectorize(colorsys.hsv_to_rgb, otypes=[float, float, float])(h, hsv[1], hsv[2])
    out = np.stack([r, g, b, a[..., 3]], -1); return Image.fromarray((out * 255).astype(np.uint8), 'RGBA')

def prepare(spec):
    """the Ludo picture at 2x of its game size, on a canvas with room for the shadow; returns (image, ax, ay) with the
    anchor in 1x game pixels of the reduced sprite"""
    im = Image.open(os.path.join(KIT, 'ludo', spec['src'] + '.webp')).convert('RGBA')
    a = np.asarray(im).copy(); a[a[..., 3] < 24] = 0; im = Image.fromarray(a, 'RGBA'); im = im.crop(im.getbbox())
    if spec.get('flip'): im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if spec.get('hue'): im = hue_rotate(im, spec['hue'])
    W2 = int(spec['w'] * 2); H2 = max(1, round(im.height * W2 / im.width)); im = im.resize((W2, H2), Image.LANCZOS)
    base = spec.get('base', 0.2) * W2
    pad = int(W2 * 0.45) + 8; cv = Image.new('RGBA', (W2 + pad * 2, H2 + pad), (0, 0, 0, 0))
    fx, fy = pad + W2 / 2, H2 - base   # the foot point on the canvas
    if spec.get('shadow', True):
        sh = Image.new('L', cv.size, 0); d = ImageDraw.Draw(sh); rx = W2 * 0.42; ry = max(4, base * 0.9)
        d.ellipse([fx - rx * 0.85, fy - ry, fx + rx * 1.25, fy + ry], fill=150)
        sh = sh.filter(ImageFilter.GaussianBlur(2)); shadow = Image.new('RGBA', cv.size, (0, 0, 0, 0)); shadow.putalpha(sh.point(lambda v: int(v * 0.6)))
        cv.alpha_composite(shadow)
    cv.alpha_composite(im, (pad, 0))
    return cv, fx / 2, fy / 2

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--sheet', action='store_true'); ap.add_argument('--only', default=''); a = ap.parse_args()
    props = json.load(open(os.path.join(KIT, 'props.json')))
    sprites, anchors, cols = {}, {}, {}
    for pid, spec in sorted(props.items()):
        if pid.startswith('_'): continue
        if not os.path.exists(os.path.join(KIT, 'ludo', spec['src'] + '.webp')): print('missing', pid, spec['src']); continue
        cv, ax, ay = prepare(spec)
        img, _, _ = pixelate(pid, cv, 'prop'); bb = img.getbbox()
        sprites[pid] = img.crop(bb); anchors[pid] = (round(ax - bb[0]), round(ay - bb[1]))
        c = spec.get('col')
        if c: cols[pid] = [[-c[0], -c[1], c[0], c[1]]]
    pos, pages = pack(sprites)
    atlases, spr = {}, {}
    for p in range(pages):
        cat = f'town{p + 1 if p else ""}'; sheet = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); used = 0
        for k, (pg, x, y) in pos.items():
            if pg == p: sheet.paste(sprites[k], (x, y)); used = max(used, y + sprites[k].height + 2)
        sheet = sheet.crop((0, 0, 1024, max(64, ((used + 63) // 64) * 64))); sheet.save(os.path.join(KIT, f'atlas_{cat}.png'), optimize=True)
        buf = io.BytesIO(); sheet.save(buf, 'PNG', optimize=True); atlases[cat] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
        for k, (pg, x, y) in pos.items():
            if pg == p: spr[k] = [cat, x, y, sprites[k].width, sprites[k].height, anchors[k][0], anchors[k][1]]
    man = {'kit': 'town-v1', 'atlases': {c: f'assets/art/envkit/town-v1/atlas_{c}.png' for c in atlases}, 'sprites': spr, 'colliders': cols,
           'contract': 'ENV_SPR [atlas, sx, sy, w, h, pivotX, pivotY]; pivot = the prop foot in sprite pixels'}
    json.dump(man, open(os.path.join(KIT, 'manifest.json'), 'w'), indent=1, sort_keys=True)
    js = ('/* GENERATED by tools/envkit/town_pack.py from assets/art/envkit/town-v1 (do not edit by hand). Town decoration kit:\n'
          '   %d props painted with Ludo, merged into the kit tables (ENV_ATLAS / ENV_SPR / ENV_COL) before the atlas loader runs. */\n'
          'Object.assign(ENV_ATLAS, %s);\nObject.assign(ENV_SPR, %s);\nObject.assign(ENV_COL, %s);\n') % (
        len(spr), json.dumps(atlases), json.dumps(spr, separators=(',', ':')), json.dumps(cols, separators=(',', ':')))
    open(os.path.join(ROOT, 'src', 'envkit-art-town.js'), 'w').write(js)
    # contact sheet (2x, nearest), and with --sheet a labelled preview on grass for review
    ks = sorted(spr); rows, row, x = [], [], 0
    for k in ks:
        w = max(sprites[k].width, 70) + 10
        if x + w > 1000: rows.append(row); row, x = [], 0
        row.append(k); x += w
    rows.append(row); Hs = [max(sprites[k].height for k in r) + 22 for r in rows]
    cs = Image.new('RGBA', (1000, sum(Hs)), (74, 92, 62, 255)); d = ImageDraw.Draw(cs); y = 0
    for r, h in zip(rows, Hs):
        x = 0
        for k in r:
            w = max(sprites[k].width, 70) + 10; cs.alpha_composite(sprites[k], (x + (w - sprites[k].width) // 2, y + h - 16 - sprites[k].height))
            d.text((x + 2, y + h - 13), k[:14], fill=(235, 235, 220, 255)); x += w
        y += h
    cs.resize((cs.width * 2, cs.height * 2), Image.NEAREST).save(os.path.join(KIT, 'contact_sheet.png'))
    print(f'{len(spr)} props, {pages} atlas page(s), embed {sum(len(v) for v in atlases.values()) // 1024} KB')

if __name__ == '__main__': main()
