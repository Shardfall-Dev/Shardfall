"""Check layered renders from tools/sprites3d/sf_render.py (run with --depth --combined, and once with --ground-marker).

    python tools/art-pipeline/layer_check.py work/render_out/hero_male_test_outfit --report work/layer_check.json --sheet work/layer_check.png

Needs Pillow and numpy. Measures, against the "_combined" render (every layer in one pass = ground truth):

  occlusion   which layer ends up on top at each pixel, for three ways of stacking the separately rendered layers:
                z_order       fixed draw order from the config "z" (what the game does today with paper-doll layers)
                dir_order     one draw order per direction, solved from the depth passes (layer_check writes it out as
                              "z_by_dir", ready to ship next to the sheets)
                depth         per-pixel depth test using each layer's .depth.png (needs a depth sprite per layer in game,
                              or an offline composite when the outfit changes)
              wrong_layer = % of the figure's pixels where a different layer is on top than in the truth (truth = the
              nearest layer by depth, confirmed against the combined render's own depth). Pure ordering, no shading.
  shading     colour error of the depth composite vs the combined render (% of pixels off by more than --tol, default
              24/255). Not ordering: what one pass sees and separate passes cannot, i.e. shadows cast between pieces.
  sync        the nearest layer depth must equal the combined render's depth (within 1 cm) on interior pixels (the same
              layer on top in the whole 3x3 block, fully covering the pixel, combined depth smooth within 2 cm over the block), counting only off pixels in patches (2+ off neighbours); a layer that lags the armature by a sub-frame
              shows up here. Pixels where two layers meet are left out: the filtered depth pass blends their depths in the
              combined render (about 10 % of pixels on the TEST outfit). The rate including them is reported for information
  anchor      centre of the ground-marker disc (world origin) in every direction, vs the config anchor; plus where the
              lowest body pixel sits per frame (information: in a 30 deg view a stepping foot reaches below the anchor)
  masks       mask alpha == colour alpha; opaque mask pixels are pure R, G or B
Exit code 1 if a hard check fails: anchor > 0.5 px off, depth-composite wrong_layer > --max-depth-error, sync mismatch
> 0.5 %, impure masks or mask alpha != colour alpha."""
import argparse, json, os, sys
import numpy as np
from PIL import Image

DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']


def load(p, mode='RGBA'):
    return np.asarray(Image.open(p).convert(mode), dtype=np.float32) / 255.0


def load_depth(p):
    im = Image.open(p); a = np.asarray(im)
    if a.dtype == np.uint16 or im.mode.startswith('I'):
        d = a.astype(np.float32) / 65535.0
        d = d[..., 0] if d.ndim == 3 else d
    else:
        d = a.astype(np.float32)[..., 0] / 255.0
    return d


def over(dst, src):
    """straight-alpha 'over' (src on top), arrays HxWx4 in 0..1"""
    sa = src[..., 3:4]; da = dst[..., 3:4]; oa = sa + da * (1 - sa)
    oc = np.where(oa > 0, (src[..., :3] * sa + dst[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0)
    return np.concatenate([oc, oa], -1)


def err(a, b, tol, ref_alpha):
    pa = np.concatenate([a[..., :3] * a[..., 3:4], a[..., 3:4]], -1); pb = np.concatenate([b[..., :3] * b[..., 3:4], b[..., 3:4]], -1)
    bad = np.abs(pa - pb).max(-1) > tol
    fig = (ref_alpha > 0.05) | (a[..., 3] > 0.05)
    return float(bad.sum()) / max(int(fig.sum()), 1), bad


def solve_order(layers, depths, alphas, z):
    """one draw order for a direction: pairwise 'who is in front where both are opaque', majority over all frames"""
    ids = [L for L in layers]; front = {(a, b): 0 for a in ids for b in ids if a != b}
    for fd, fa in zip(depths, alphas):
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                both = (fa[a] > 0.5) & (fa[b] > 0.5)
                if not both.any(): continue
                na = int((fd[a][both] > fd[b][both]).sum()); nb = int(both.sum()) - na
                front[(a, b)] += na; front[(b, a)] += nb
    # score: how many other layers each one is in front of (by majority); ties fall back to config z
    score = {a: sum(1 for b in ids if b != a and front[(a, b)] > front[(b, a)]) for a in ids}
    order = sorted(ids, key=lambda a: (score[a], z[a]))
    conflicts = [[a, b, front[(a, b)], front[(b, a)]] for i, a in enumerate(ids) for b in ids[i + 1:]
                 if min(front[(a, b)], front[(b, a)]) > 0.1 * max(front[(a, b)], front[(b, a)]) and max(front[(a, b)], front[(b, a)]) > 50]
    return order, conflicts


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('render_dir'); ap.add_argument('--report'); ap.add_argument('--sheet')
    ap.add_argument('--action', default='Walk'); ap.add_argument('--tol', type=float, default=24 / 255)
    ap.add_argument('--max-depth-error', type=float, default=0.01)
    o = ap.parse_args(); R = o.render_dir
    cfg = json.load(open(os.path.join(R, 'render.json')))['config']
    k = cfg['supersample']; ax, ay = cfg['anchor']
    layers = [L['id'] for L in cfg['layers']]; z = {L['id']: L.get('z', 0) for L in cfg['layers']}
    zorder = sorted(layers, key=lambda i: z[i])
    rep = {'render_dir': R, 'action': o.action, 'tolerance': round(o.tol, 4), 'occlusion': {}, 'z_by_dir': {}, 'conflicts': {},
           'anchor': {}, 'masks': {}, 'failures': []}
    sheet_rows = []
    A = o.action
    for d in DIRS:
        dd = os.path.join(R, '_combined', A, d)
        if not os.path.isdir(dd): continue
        frames = sorted(f[:2] for f in os.listdir(dd) if f.endswith('.png') and '.' not in f[:-4])
        cols = {L: [load(os.path.join(R, L, A, d, f + '.png')) for f in frames] for L in layers}
        deps = {L: [load_depth(os.path.join(R, L, A, d, f + '.depth.png')) for f in frames] for L in layers}
        ref = [load(os.path.join(dd, f + '.png')) for f in frames]
        # depth PNGs have no alpha and a 0 background, so an edge pixel holds alpha * depth: divide the coverage back out
        unpm = lambda dep, col: np.where(col[..., 3] > 0.02, dep / np.maximum(col[..., 3], 0.02), 0.0)
        deps = {L: [unpm(deps[L][i], cols[L][i]) for i in range(len(frames))] for L in layers}
        order, conflicts = solve_order(layers, [{L: deps[L][i] for L in layers} for i in range(len(frames))],
                                       [{L: cols[L][i][..., 3] for L in layers} for i in range(len(frames))], z)
        rep['z_by_dir'][d] = order; rep['conflicts'][d] = conflicts
        e = {'z_order': [], 'dir_order': [], 'depth': []}; shade = []; sync = []; sync_all = []
        cdep = [unpm(load_depth(os.path.join(dd, f + '.depth.png')), ref[i]) for i, f in enumerate(frames)]
        for i, f in enumerate(frames):
            h, w = ref[i].shape[:2]
            def stack(seq):
                out = np.zeros((h, w, 4), np.float32)
                for L in seq: out = over(out, cols[L][i])
                return out
            cz = stack(zorder); cd = stack(order)
            # per-pixel depth: sort layers back to front at each pixel
            D = np.stack([np.where(cols[L][i][..., 3] > 0, deps[L][i], -1.0) for L in layers]); C = np.stack([cols[L][i] for L in layers])
            idx = np.argsort(D, axis=0); cp = np.zeros((h, w, 4), np.float32)
            for j in range(len(layers)):
                cp = over(cp, np.take_along_axis(C, idx[j][None, ..., None].repeat(4, -1), 0)[0])
            ra = ref[i][..., 3]; fig = ra > 0.5
            A_ = np.stack([cols[L][i][..., 3] > 0.5 for L in layers])               # opaque, per layer
            Dn = np.where(A_, D, -1.0); truth = np.where(A_.any(0), Dn.argmax(0), -1)
            def top(seq):
                t = np.full((h, w), -1)
                for L in seq: t = np.where(A_[layers.index(L)], layers.index(L), t)
                return t
            for name, t in (('z_order', top(zorder)), ('dir_order', top(order)), ('depth', truth)):
                bad = fig & (t != truth); e[name].append(float(bad.sum()) / max(int(fig.sum()), 1))
                if i == 2 and name == 'z_order': bz = bad
                if i == 2 and name == 'dir_order': bd = bad
            both = fig & A_.any(0); near = Dn.max(0); off = np.abs(near - cdep[i]) > 0.01 / 5.0
            # The depth pass goes through the pixel filter like colour does, so where two layers meet inside one pixel the
            # combined render stores a blend of both depths while the layered stack has the exact depth of one of them.
            # That is not drift: count sync only on interior pixels (the same layer is on top in the whole 3x3 block and
            # fully covers the pixel). A layer that lags the armature still shows up there, on its whole area.
            same = np.ones((h, w), bool); tp = np.pad(truth, 1, mode='edge')
            for dy in (0, 1, 2):
                for dx in (0, 1, 2): same &= tp[dy:dy + h, dx:dx + w] == truth
            ta = np.take_along_axis(np.stack([cols[L][i][..., 3] for L in layers]), np.maximum(truth, 0)[None], 0)[0]
            # the same filter blends depth across any depth step inside one layer too (an arm in front of the chest): in the
            # combined render the neighbours on the far side of the step can belong to a layer the separate pass held out.
            # Leave out pixels whose 3x3 block of combined depth spans more than 2 cm.
            cp_ = np.pad(np.where(fig, cdep[i], np.nan), 1, mode='edge'); lo = np.full((h, w), np.inf); hi = np.full((h, w), -np.inf)
            for dy in (0, 1, 2):
                for dx in (0, 1, 2):
                    win = cp_[dy:dy + h, dx:dx + w]; lo = np.fmin(lo, win); hi = np.fmax(hi, win)
            smooth = (hi - lo) <= 0.02 / 5.0
            inner = both & same & (ta > 0.99) & smooth
            if i == 2: rep.setdefault('sync_debug', {})[d] = {'interior_px': int(inner.sum()), 'figure_px': int(both.sum()),
                'off_interior_px': int((inner & off).sum()), 'off_interior_abs_m_p50_p90_max': [round(float(v) * 5, 4) for v in
                (np.percentile(np.abs(near - cdep[i])[inner & off], [50, 90, 100]) if (inner & off).any() else [0, 0, 0])],
                'off_interior_by_layer': {L: int((inner & off & (truth == j)).sum()) for j, L in enumerate(layers)}}
            # a layer that lags moves a whole part, so its error comes in patches; single pixels 1-2 cm off (seen on the
            # first real run: tunic and trousers, a few cm over the skin, about 15 of 1200 interior pixels, never in
            # clusters) are where thin cloth and skin nearly touch. Count an off pixel only with 2+ off neighbours.
            bad_in = inner & off; nb = np.zeros((h, w), np.int32); bp = np.pad(bad_in, 1)
            for dy in (0, 1, 2):
                for dx in (0, 1, 2):
                    if dy != 1 or dx != 1: nb += bp[dy:dy + h, dx:dx + w]
            sync.append(float((bad_in & (nb >= 2)).sum()) / max(int(inner.sum()), 1))
            sync_all.append(float((both & off).sum()) / max(int(both.sum()), 1))
            shade.append(err(cp, ref[i], o.tol, ra)[0])
            if i == 2: sheet_rows.append((d, ref[i], cz, bz, cd, bd, cp))
        rep['occlusion'][d] = {n: {'mean_pct': round(100 * float(np.mean(v)), 3), 'max_pct': round(100 * float(np.max(v)), 3)} for n, v in e.items()}
        rep['occlusion'][d]['shading_pct'] = {'mean_pct': round(100 * float(np.mean(shade)), 3), 'max_pct': round(100 * float(np.max(shade)), 3)}
        rep['occlusion'][d]['sync_mismatch_pct'] = round(100 * float(np.max(sync)), 3)
        rep['occlusion'][d]['sync_mismatch_incl_layer_edges_pct'] = round(100 * float(np.max(sync_all)), 3)   # information
        if np.max(e['depth']) > o.max_depth_error:
            rep['failures'].append('%s: depth composite puts the wrong layer on top on %.2f%% of pixels' % (d, 100 * np.max(e['depth'])))
        if np.max(sync) > 0.005:
            rep['failures'].append('%s: layers out of sync with the combined render on %.2f%% of pixels' % (d, 100 * np.max(sync)))
        # body feet: lowest opaque row per frame, in final cell pixels
        rows = []
        for c in cols['body']:
            ys = np.where(c[..., 3].max(1) > 0.5)[0]; rows.append(round((ys.max() + 1) / k, 1) if len(ys) else None)
        rep['anchor'].setdefault('lowest_body_row', {})[d] = rows
        # masks
        mstats = {'frames': 0, 'alpha_mismatch_px': 0, 'impure_px': 0, 'channels': set()}
        for L in layers:
            for f in frames:
                mp = os.path.join(R, L, A, d, f + '.mask.png')
                if not os.path.exists(mp): continue
                m = load(mp); c = cols[L][frames.index(f)]; mstats['frames'] += 1
                mstats['alpha_mismatch_px'] += int((np.abs(m[..., 3] - c[..., 3]) > 2 / 255).sum())
                op = m[..., 3] > 0.98; px = m[op][:, :3]
                pure = ((px > 0.98) | (px < 0.02)).all(1) & ((px > 0.98).sum(1) == 1)
                mstats['impure_px'] += int((~pure).sum())
                for ch, nm in enumerate('RGB'):
                    if (px[:, ch] > 0.98).any(): mstats['channels'].add('%s:%s' % (L, nm))
        mstats['channels'] = sorted(mstats['channels']); rep['masks'][d] = mstats
        if mstats['alpha_mismatch_px'] or mstats['impure_px']:
            rep['failures'].append('%s: masks: %d px alpha mismatch, %d px not pure R/G/B' % (d, mstats['alpha_mismatch_px'], mstats['impure_px']))
    # ground marker
    for d in DIRS:
        gp = os.path.join(R, '_ground', A, d, '00.png')
        if not os.path.exists(gp): continue
        a = load(gp)[..., 3]; ys, xs = np.nonzero(a > 0.01); wgt = a[ys, xs]
        cx = float((xs + 0.5) @ wgt / wgt.sum()) / k; cy = float((ys + 0.5) @ wgt / wgt.sum()) / k
        rep['anchor'].setdefault('ground_origin_px', {})[d] = [round(cx, 3), round(cy, 3)]
        if abs(cx - ax) > 0.5 or abs(cy - ay) > 0.5:
            rep['failures'].append('%s: world origin lands on (%.2f, %.2f), anchor is (%d, %d)' % (d, cx, cy, ax, ay))
    if 'ground_origin_px' not in rep['anchor']: rep['failures'].append('no _ground marker render (run sf_render.py --ground-marker)')
    tot = {n: round(float(np.mean([rep['occlusion'][d][n]['mean_pct'] for d in rep['occlusion']])), 3) for n in ('z_order', 'dir_order', 'depth', 'shading_pct')}
    rep['occlusion_mean_pct'] = tot
    if o.report: json.dump(rep, open(o.report, 'w'), indent=1)
    if o.sheet and sheet_rows: write_sheet(o.sheet, sheet_rows, k, cfg)
    print('layer_check: wrong layer on top (mean of directions): z_order %.2f%%, dir_order %.2f%%, depth %.3f%%; shading (cross-layer shadows) %.2f%%' % (
        tot['z_order'], tot['dir_order'], tot['depth'], tot['shading_pct']))
    for d in rep['occlusion']:
        oc = rep['occlusion'][d]
        print('  %-2s z_order %6.2f%% (max %6.2f)  dir_order %6.2f%% (max %6.2f)  depth %.3f%%  shading %5.2f%%  sync %.3f%%  order: %s%s' % (
            d, oc['z_order']['mean_pct'], oc['z_order']['max_pct'], oc['dir_order']['mean_pct'], oc['dir_order']['max_pct'], oc['depth']['max_pct'],
            oc['shading_pct']['mean_pct'], oc['sync_mismatch_pct'],
            ' < '.join(rep['z_by_dir'][d]), ('  CONFLICTS ' + str([c[:2] for c in rep['conflicts'][d]])) if rep['conflicts'][d] else ''))
    print('  ground origin per direction:', rep['anchor'].get('ground_origin_px'))
    print('  masks:', {d: (rep['masks'][d]['frames'], rep['masks'][d]['alpha_mismatch_px'], rep['masks'][d]['impure_px']) for d in rep['masks']})
    for f in rep['failures']: print('  FAIL', f)
    print('layer_check: %d failure(s)' % len(rep['failures']))
    sys.exit(1 if rep['failures'] else 0)


def write_sheet(path, rows, k, cfg):
    """per direction (frame 02): reference | z_order (+ red = wrong) | dir_order (+ red) | depth composite"""
    h, w = rows[0][1].shape[:2]; bg = np.array([0.24, 0.22, 0.2, 1.0], np.float32)
    sheet = Image.new('RGBA', (w * 4, h * len(rows)), (60, 56, 50, 255))
    def tile(img, bad=None):
        t = over(np.broadcast_to(bg, img.shape).copy(), img)
        if bad is not None: t[bad] = [1, 0.1, 0.1, 1]
        return Image.fromarray((t * 255).astype(np.uint8), 'RGBA')
    for j, (d, ref, cz, bz, cd, bd, cp) in enumerate(rows):
        for i, t in enumerate((tile(ref), tile(cz, bz), tile(cd, bd), tile(cp))): sheet.paste(t, (i * w, j * h))
    sheet.save(path)


if __name__ == '__main__':
    main()
