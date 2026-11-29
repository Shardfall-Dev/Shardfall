#!/usr/bin/env python3
"""Tests for layer_check.py with synthetic renders (no Blender): python3 tools/art-pipeline/test_layer_check.py

Two layers, body behind and tunic in front, plus the "_combined" truth and a ground marker, written the way sf_render.py
writes them (colour RGBA, 16-bit greyscale depth where white = near and 1.0 = 5 m, coverage-weighted at edges)."""
import json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); fails = 0
S = 64; K = 1; DIRS = ['S', 'E']


def check(ok, msg):
    global fails; print(('ok   ' if ok else 'FAIL ') + msg); fails += 0 if ok else 1


def save(root, layer, d, f, rgba, depth=None):
    base = os.path.join(root, layer, 'Walk', d, '%02d' % f); os.makedirs(os.path.dirname(base), exist_ok=True)
    Image.fromarray((np.clip(rgba, 0, 1) * 255).round().astype(np.uint8), 'RGBA').save(base + '.png')
    if depth is not None:
        Image.fromarray((np.clip(depth, 0, 1) * 65535).round().astype(np.uint16)).save(base + '.depth.png')


def make(root, tunic_lag_m=0.0, speckle=False):
    c = {'cell': [S, S], 'anchor': [32, 56], 'supersample': K, 'layers': [{'id': 'body'}, {'id': 'tunic', 'z': 5}]}
    json.dump({'config': c}, open(os.path.join(root, 'render.json'), 'w'))
    yy, xx = np.mgrid[0:S, 0:S]
    for d in DIRS:
        for f in range(3):
            # body: a column; tunic: a block in front of its middle whose left edge sits half way through pixel column 30
            ba = ((xx >= 24) & (xx < 40) & (yy >= 8) & (yy < 56)).astype(np.float32)
            ta = ((xx >= 31) & (xx < 44) & (yy >= 20) & (yy < 40)).astype(np.float32); ta[20:40, 30] = 0.5
            bd, td = 0.40, 0.44                                    # depth units: 1.0 = 5 m, white = near → tunic 20 cm nearer
            body = np.dstack([np.full((S, S, 3), (0.8, 0.6, 0.5)), ba]); tun = np.dstack([np.full((S, S, 3), (0.2, 0.3, 0.7)), ta])
            save(root, 'body', d, f, body, ba * bd)
            tdep = ta * (td + tunic_lag_m / 5.0)
            if speckle:                                            # isolated pixels 2 cm off, where cloth and skin nearly touch
                for (y, x) in ((24, 34), (28, 40), (33, 36), (37, 42)): tdep[y, x] += 0.02 / 5.0
            save(root, 'tunic', d, f, tun, tdep)
            # combined truth: tunic over body; at the half-covered column the filtered depth pass blends both depths
            ca = np.maximum(ba, ta); w = ta
            col = (tun[..., :3] * w[..., None] + body[..., :3] * (ba * (1 - w))[..., None]) / np.maximum(ca, 1e-6)[..., None]
            cd = np.where(ta >= 1, td, np.where(ta > 0, w * td + (1 - w) * bd * ba, bd * ba))
            save(root, '_combined', d, f, np.dstack([col, ca]), cd)
        g = np.zeros((S, S, 4), np.float32); g[55:57, 31:33] = (1, 1, 1, 1); save(root, '_ground', d, 0, g)


def run(root):
    rep = os.path.join(root, 'rep.json')
    r = subprocess.run([sys.executable, os.path.join(HERE, 'layer_check.py'), root, '--report', rep], capture_output=True, text=True)
    return r.returncode, (json.load(open(rep)) if os.path.exists(rep) else {}), r.stdout + r.stderr


with tempfile.TemporaryDirectory() as t:
    make(t); rc, rep, out = run(t)
    check(rc == 0 and not rep.get('failures'), 'blended depth where two layers meet inside a pixel is not reported as drift ' + out[-300:])
    check(rep['occlusion']['S']['sync_mismatch_incl_layer_edges_pct'] > 0, 'the edge-pixel rate is still reported for information')
    check(rep['anchor']['ground_origin_px']['S'] == [32.0, 56.0], 'ground marker centre measured at the anchor')
with tempfile.TemporaryDirectory() as t:
    make(t, speckle=True); rc, rep, out = run(t)
    check(rc == 0, 'isolated pixels 2 cm off (thin cloth on skin) are not reported as drift ' + out[-200:])
with tempfile.TemporaryDirectory() as t:
    make(t, tunic_lag_m=0.03); rc, rep, out = run(t)
    check(rc == 1 and any('out of sync' in f for f in rep.get('failures', [])), 'a layer 3 cm off the combined render over its whole area is reported')
print('all layer_check tests passed' if not fails else '%d FAILED' % fails); sys.exit(1 if fails else 0)
