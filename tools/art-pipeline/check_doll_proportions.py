#!/usr/bin/env python3
"""Paperdoll v2 proportion gate: does an armoured (or clothed) doll render keep the approved bare body's proportions?

Every v2 layer is drawn over the painted bare body (assets/art/paperdoll-v2/source/<b>-body-painted.webp), so a layer rendered
on a figure with other proportions (a bigger head, shorter legs or arms) shows as a squat, misfitting suit. This compares the
silhouette of a full-figure check render with the bare body's, both 900 x 1260 with alpha, same camera:

  crown and feet lines                 within 2 % of the figure's height (the chin 3.5 %: a gorget covers it)
  each fist's centre                   within 8 px
  width at the shoulders               at most +15 % (armour may widen the figure, never shrink it below -2 %)

  python3 tools/art-pipeline/check_doll_proportions.py BODY.png CHECK.png [CHECK2.png ...]     # exit 1 on any failure
  python3 tools/art-pipeline/check_doll_proportions.py --body BODY.png BODYONLY.png ...       # the body inside a job blend, outfit hidden

Two gates (owner, 2026-12-18, via the planning thread):
  --body      the body of every job blend, rendered alone, must BE the approved body: silhouette overlap (IoU) at least 0.98.
              This is the real proportion test, since every layer is cut against that body.
  (default)   a dressed figure: crown, chin, feet and fists as above; no crotch rule (skirts, tassets and loose trousers hide it
              by design); shoulders at most +15 % (bigger pauldrons read as a blocky torso next to the painted body).
"""
import sys
import numpy as np
from PIL import Image


def measure(path):
    a = np.array(Image.open(path).convert('RGBA'))[..., 3] > 40
    ys, xs = np.where(a)
    top, bot = int(ys.min()), int(ys.max()); h = bot - top
    cx = int(np.median(xs))
    width = a.sum(1)
    band = lambda f0, f1: range(top + int(f0 * h), top + int(f1 * h))
    neck = min(band(.08, .22), key=lambda y: width[y])          # the narrowest row under the head: the chin and neck line
    # crotch: going up from the feet, the first row where the centre column is filled (the legs have joined)
    crotch = next((y for y in range(bot, top, -1) if a[y, cx - 2:cx + 3].all()), bot)
    shoulder = int(max(width[y] for y in band(.18, .26)))
    # fists: the outermost filled pixels left and right of the centre, in the hand band; their centres
    hy = band(.40, .62); fists = []
    for side in (-1, 1):
        best = None
        for y in hy:
            row = np.where(a[y])[0]; row = row[row < cx] if side < 0 else row[row > cx]
            if not len(row): continue
            x = row.min() if side < 0 else row.max()
            if best is None or (x < best[0] if side < 0 else x > best[0]): best = (int(x), y)
        fists.append(best)
    return dict(top=top, bot=bot, h=h, neck=neck, crotch=crotch, shoulder=shoulder, fists=fists)


def main(argv):
    global BODY
    BODY = '--body' in argv; argv = [x for x in argv if x != '--body']
    if len(argv) < 3: print(__doc__); return 2
    B = measure(argv[1]); bad = 0
    print(f"body  {argv[1]}: height {B['h']}, chin at {B['neck'] - B['top']}, crotch at {B['crotch'] - B['top']}, shoulders {B['shoulder']} px")
    for p in argv[2:]:
        M = measure(p); errs = []; h = B['h']
        if BODY:
            a = np.array(Image.open(argv[1]).convert('RGBA'))[..., 3] > 40; b = np.array(Image.open(p).convert('RGBA'))[..., 3] > 40
            iou = (a & b).sum() / max(1, (a | b).sum())
            print(('ok   ' if iou >= .98 else 'FAIL ') + p + f': body overlap {iou:.3f}'); bad += iou < .98; continue
        for k, n in (('top', 'crown'), ('neck', 'chin'), ('bot', 'feet')):
            d = (M[k] - B[k]) / h
            if abs(d) > (.035 if k == 'neck' else .02): errs.append(f"{n} {d:+.1%}")
        for s, (fb, fm) in zip(('right fist', 'left fist'), zip(B['fists'], M['fists'])):
            if fb and fm:
                d = ((fb[0] - fm[0]) ** 2 + (fb[1] - fm[1]) ** 2) ** .5
                if d > 8: errs.append(f"{s} off by {d:.0f} px")
        sw = M['shoulder'] / B['shoulder'] - 1
        if sw > .15 or sw < -.02: errs.append(f"shoulders {sw:+.0%}")
        print(('FAIL ' if errs else 'ok   ') + p + (': ' + ', '.join(errs) if errs else f" (shoulders {sw:+.0%})"))
        bad += bool(errs)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
