#!/usr/bin/env python3
"""Report 128 px cells whose artwork touches the cell edge (sprite clipped by the frame).
Usage: check_cell_clip.py <hero3d dir> [job ...]   e.g. assets/art/blender/hero3d/v1.0.0 weapon_pike weapon_scythe
Exit 1 if any clip is found. Rows are the 8 directions, columns the frames."""
import sys, os, glob
from PIL import Image
def clips(path, cell=128, thr=8):
    a = Image.open(path).convert('RGBA').split()[3]; W, H = a.size; px = a.load(); bad = []
    for r in range(H // cell):
        for c in range(W // cell):
            x0, y0 = c * cell, r * cell
            if any(px[x0 + i, y0] > thr or px[x0 + i, y0 + cell - 1] > thr or px[x0, y0 + i] > thr or px[x0 + cell - 1, y0 + i] > thr for i in range(cell)):
                bad.append((r, c))
    return bad
if __name__ == '__main__':
    root, jobs = sys.argv[1], sys.argv[2:]; n = 0
    for body in ('male', 'female'):
        for j in jobs:
            for f in sorted(glob.glob(os.path.join(root, body, j, '*.png'))):
                b = clips(f)
                if b: n += len(b); print('%s/%s/%s: %d clipped cells %s' % (body, j, os.path.basename(f), len(b), b[:6]))
    print('total clipped cells:', n); sys.exit(1 if n else 0)
