#!/usr/bin/env python3
"""Safe-zone check for a rendered 9:16 video: fails (exit 1) if anything but the blurred backdrop sits outside the platform safe rectangle.
Usage: check_safe.py <video_9x16.mp4> [more.mp4 ...]
TikTok / Reels / Shorts put buttons on the right and the caption at the bottom, and tall phones crop the sides: the picture must stay inside
x 110..920, y 220..1470 of the 1080x1920 frame (same numbers as SAFE in compose.py). The area outside holds only a blurred, darkened copy of
the shot, so its fine detail (edge energy) must be low. Samples a frame a second, skips the end card (its stone texture and centred logo are
centred and not cut) and checks the size. Needs ffmpeg, numpy, Pillow."""
import sys, os, subprocess, tempfile, glob
import numpy as np
from PIL import Image
SAFE = (110, 220, 810, 1250); W, H = 1080, 1920; END = 3.5; LIMIT = 6.0
def dur(p): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]))
def edge(a):   # mean absolute gradient: a blur is near 0, HUD frames and text are far above
    g = a.astype(np.float32).mean(axis=2); return float(np.abs(np.diff(g, axis=0)).mean() + np.abs(np.diff(g, axis=1)).mean())
def check(p):
    size = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p]).decode().strip()
    if size != f'{W},{H}': return [f'{p}: size {size}, expected {W}x{H}']
    d = dur(p); bad = []
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-vf', 'fps=1', os.path.join(t, 'f_%03d.png')], check=True)
        sx, sy, sw, sh = SAFE
        for i, f in enumerate(sorted(glob.glob(t + '/f_*.png'))):
            if i + 1 > d - END: continue
            a = np.asarray(Image.open(f).convert('RGB'))
            zones = {'top': a[:sy - 12], 'bottom': a[sy + sh + 12:], 'right': a[:, sx + sw + 12:], 'left': a[:, :sx - 12]}
            for n, z in zones.items():
                e = edge(z)
                if e > LIMIT: bad.append(f'{os.path.basename(p)}: t={i + 1}s: detail outside the safe rectangle ({n} zone, edge {e:.1f} > {LIMIT})')
    return bad
if __name__ == '__main__':
    fails = []
    for p in sys.argv[1:]: fails += check(p)
    for f in fails: print('SAFE-ZONE FAIL', f)
    print('safe-zone check:', 'FAILED' if fails else 'ok'); sys.exit(1 if fails else 0)
