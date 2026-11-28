#!/usr/bin/env python3
"""Armor production stage 1, end to end: master .blend -> each outfit of configs/armor_sets_v1.json -> layered renders in
8 directions -> layer_check -> sf_pack -> previews, recolour demo and a summary, copied into the repo.

    python tools/art-pipeline/armor_stage1.py [--blender PATH] [--outfits poc_walk,leather,...] [--quick] [--no-publish]

Run it with any Python 3 that has Pillow and numpy (on Windows, Blender's bundled python.exe in a venv). Blender runs in
background mode. Scratch goes to work/armor (gitignored); results are copied to assets/art/blender/armor-stage1/v0.1.0
unless --no-publish. No network, no Ludo credits.

Per outfit:
  1. make_armor_set.py builds the outfit on a copy of the master (which import_ludo_base.py rebuilds from the committed Hero
     GLB with Ludo's walk_forward clip as "Walk") and writes the sf_render config for exactly its layers.
  2. sf_render.py renders every layer apart (holdout = body) with --depth --combined, then once with --ground-marker.
  3. layer_check.py: wrong layer on top (fixed order / order per direction / per-pixel depth), shading, sync, anchor, masks.
  4. sf_pack.py packs the sheets (128x128, feet at 64,106, rows S SW W NW N NE E SE) with outline, checks and manifest.
  5. previews: the layered composite as an animated GIF (order per direction from layer_check), an exploded view, the masks,
     and (poc_walk) a recolour demo that tints each channel by the bible's ratio rule."""
import argparse, glob, json, os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, 'blender'))
from test_blender_pipeline import find_blender   # noqa: E402  (same Blender search everywhere)

GLB = os.path.join(ROOT, 'assets', 'art', 'ludo', 'hero-male', 'v1.0.0', 'model', 'hero_male_rigged.glb')
WALK = os.path.join(ROOT, 'assets', 'art', 'ludo', 'hero-male-clips', 'v1.0.0', 'clips', 'walk_walk_forward.glb')
SETS = os.path.join(HERE, 'configs', 'armor_sets_v1.json'); TPL = os.path.join(HERE, 'configs', 'armor_render_template.json')
RENDER = os.path.join(ROOT, 'tools', 'sprites3d', 'sf_render.py'); PACK = os.path.join(ROOT, 'tools', 'sprites3d', 'sf_pack.py')
PUBLISH = os.path.join(ROOT, 'assets', 'art', 'blender', 'armor-stage1', 'v0.1.0')
DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
REF = {'metal': '#8e8f8a', 'leather': '#9a6a40', 'cloth': '#c8bca0', 'wood': '#e2c486'}   # iron, regular hide, linen, pine (SF.WOOD.pine)
CH_IDX = {'primary': 0, 'secondary': 1, 'fixed': 2}
log = []


def say(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); log.append(s)


def run(cmd):
    t = time.time(); r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, errors='replace')
    return r.returncode, (r.stdout or '') + (r.stderr or ''), time.time() - t


def blender(b, blend, script, *extra):
    return run([b, '-b'] + ([blend] if blend else ['--factory-startup']) + ['--python-exit-code', '1', '-P', script, '--'] + list(extra))


def tail(out, n=10): return '\n      '.join(out.strip().splitlines()[-n:])


def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# ---------------------------------------------------------------- masks and per-frame draw order (numpy, on the raw renders)
def snap_masks(root):
    """ARMOR_BIBLE 4.1 rule 1: every opaque mask pixel belongs to one channel; antialiased edges go to the larger share.
    sf_render's mask pass is filtered like the colour pass, so pixels where two parts meet come out as R/B blends.
    Snap each pixel to its dominant channel; alpha is left as it is. Returns the number of pixels changed."""
    import numpy as np
    from PIL import Image
    n = 0
    for mp in glob.glob(os.path.join(root, '**', '*.mask.png'), recursive=True):
        a = np.asarray(Image.open(mp).convert('RGBA')).copy(); rgb = a[..., :3].astype(np.int32); op = a[..., 3] > 0
        if not op.any(): continue
        win = rgb.argmax(-1); snapped = np.zeros_like(a[..., :3]); idx = np.indices(win.shape)
        snapped[idx[0], idx[1], win] = 255; snapped[~op] = a[..., :3][~op]
        ch = (snapped != a[..., :3]).any(-1) & op; n += int(ch.sum())
        if ch.any(): a[..., :3] = snapped; Image.fromarray(a, 'RGBA').save(mp)
    return n


def frame_orders(R, cfg, dir_orders, frames):
    """one draw order per direction AND frame, from the depth passes (an arm swings in front of the chest in one frame and
    behind it in the next, which a single order per direction cannot follow). Returns (orders, error report)."""
    import numpy as np
    from PIL import Image
    lids = [L['id'] for L in cfg['layers']]; out = {}; err = {}
    def load(lid, d, f):
        b = os.path.join(R, lid, 'Walk', d, '%02d' % f)
        a = np.asarray(Image.open(b + '.png').convert('RGBA'))[..., 3] > 127
        dp = np.asarray(Image.open(b + '.depth.png')).astype(np.float32); dp = dp / (65535.0 if dp.max() > 255 else 255.0)
        return a, np.where(a, dp, -1.0)
    for d in DIRS:
        out[d] = []; e_dir = e_frame = tot = 0
        for f in range(frames):
            A = {l: load(l, d, f) for l in lids}
            wins = {l: {m: 0 for m in lids} for l in lids}
            for i, l in enumerate(lids):
                for m in lids[i + 1:]:
                    both = A[l][0] & A[m][0]
                    if both.any():
                        ln = int((A[l][1][both] > A[m][1][both]).sum()); wins[l][m] = ln; wins[m][l] = int(both.sum()) - ln
            rest = [l for l in lids if l != 'body']; order = ['body']
            while rest:   # next: the layer that is in front of the remaining ones least often
                nxt = min(rest, key=lambda l: (sum(wins[l][m] for m in rest if m != l) - sum(wins[m][l] for m in rest if m != l), lids.index(l)))
                order.append(nxt); rest.remove(nxt)
            out[d].append(order)
            D = np.stack([A[l][1] for l in lids]); cov = (D >= 0).any(0); truth = D.argmax(0)
            def top(o):
                t = np.full(cov.shape, -1)
                for l in o:
                    t[A[l][0]] = lids.index(l)
                return t
            tot += int(cov.sum()); e_frame += int(((top(order) != truth) & cov).sum())
            e_dir += int(((top(dir_orders.get(d) or lids) != truth) & cov).sum())
        err[d] = {'dir_order_pct': round(100.0 * e_dir / max(tot, 1), 2), 'frame_order_pct': round(100.0 * e_frame / max(tot, 1), 2)}
    return out, err


# ---------------------------------------------------------------- previews (Pillow + numpy)
def sheets(pack, cfg):
    from PIL import Image
    out = {}
    for L in cfg['layers']:
        p = os.path.join(pack, L['id'], 'Walk.png')
        if os.path.exists(p):
            m = os.path.join(pack, L['id'], 'Walk.mask.png')
            out[L['id']] = (Image.open(p).convert('RGBA'), Image.open(m).convert('RGBA') if os.path.exists(m) else None)
    return out


def cell(im, d, f, c=128): r = DIRS.index(d); return im.crop((f * c, r * c, f * c + c, r * c + c))


def composite(sh, order, d, f, tint=None):
    from PIL import Image
    can = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
    for lid in order:
        if lid not in sh: continue
        im = cell(sh[lid][0], d, f)
        if tint and lid in tint and sh[lid][1] is not None: im = recolour(im, cell(sh[lid][1], d, f), tint[lid])
        can.alpha_composite(im)
    return can


def recolour(im, mask, rule):
    """bible 4.1 rule 3: a channel painted in its reference material is mapped to the target by ratio (shading kept;
    target == reference leaves the paint exactly as it is). rule = {channel_index: (ref_hex, target_hex)}"""
    import numpy as np
    from PIL import Image
    a = np.asarray(im, dtype=np.float32).copy(); m = np.asarray(mask, dtype=np.float32)
    for ci, (ref, tgt) in rule.items():
        sel = m[..., ci] > 127
        ratio = np.array(hexrgb(tgt), np.float32) / np.maximum(np.array(hexrgb(ref), np.float32), 1)
        a[sel, :3] = np.clip(a[sel, :3] * ratio, 0, 255)
    return Image.fromarray(a.astype('uint8'), 'RGBA')


def previews(name, pack, cfg, lc, pieces, outdir, zf=None):
    from PIL import Image, ImageDraw
    sh = sheets(pack, cfg); z = [L['id'] for L in sorted(cfg['layers'], key=lambda L: L.get('z', -1))]
    zd = lambda d: lc.get('z_by_dir', {}).get(d) or z
    n = cfg['actions'][0]['frames']; S = 2; made = []
    # 1. animated layered composite, 8 directions
    frames = []
    for f in range(n):
        can = Image.new('RGBA', (128 * 4 * S, 128 * 2 * S), (58, 62, 54, 255))
        for i, d in enumerate(DIRS):
            can.alpha_composite(composite(sh, (zf[d][f] if zf else zd(d)), d, f).resize((128 * S, 128 * S), Image.NEAREST), ((i % 4) * 128 * S, (i // 4) * 128 * S))
        frames.append(can.convert('RGB'))
    p = os.path.join(outdir, '%s_walk_layered.gif' % name); frames[0].save(p, save_all=True, append_images=frames[1:], duration=100, loop=0); made.append(p)
    # 2. exploded: each layer alone, the layered composite, for S / SW / W / N, frame 2 (mid-stride)
    lids = [l for l in z if l in sh]; f0 = min(2, n - 1)
    can = Image.new('RGBA', (128 * (len(lids) + 1), 128 * 4), (58, 62, 54, 255)); dr = ImageDraw.Draw(can)
    for r, d in enumerate(['S', 'SW', 'W', 'N']):
        for i, lid in enumerate(lids): can.alpha_composite(cell(sh[lid][0], d, f0), (i * 128, r * 128))
        can.alpha_composite(composite(sh, (zf[d][f0] if zf else zd(d)), d, f0), (len(lids) * 128, r * 128))
    for i, lid in enumerate(lids + ['layered']): dr.text((i * 128 + 4, 2), lid, fill=(255, 255, 255, 255))
    p = os.path.join(outdir, '%s_exploded.png' % name); can.save(p); made.append(p)
    # 3. masks stacked in draw order, 8 directions, frame 0
    can = Image.new('RGBA', (128 * 8, 128), (0, 0, 0, 255))
    for i, d in enumerate(DIRS):
        for lid in (zf[d][0] if zf else zd(d)):
            if lid in sh and sh[lid][1] is not None:
                m = cell(sh[lid][1], d, 0); can.alpha_composite(m, (i * 128, 0))
    p = os.path.join(outdir, '%s_masks.png' % name); can.save(p); made.append(p)
    # 4. recolour demo (neutral first, then three material sets) for the poc
    if name == 'poc_walk':
        ch = {pc['slot']: pc['channels'] for pc in pieces}
        sets = [('neutral (reference)', {'leather': '#9a6a40', 'metal': '#8e8f8a', 'wood': '#e2c486'}),
                ('thick hide, bronze, oak', {'leather': '#6e4a2c', 'metal': '#c8963e', 'wood': '#8c5c32'}),
                ('wolf hide, shadow iron', {'leather': '#8c8a80', 'metal': '#45454c', 'wood': '#e2c486'}),
                ('dragon hide, valorite, yew', {'leather': '#8a2a22', 'metal': '#5a80d8', 'wood': '#9c4c2c'})]
        can = Image.new('RGBA', (128 * S * 4, 128 * S * 2 + 16), (58, 62, 54, 255)); dr = ImageDraw.Draw(can)
        for i, (label, tg) in enumerate(sets):
            tint = {}
            for slot, chans in ch.items():
                rule = {CH_IDX[c]: (REF[k], tg[k]) for c, k in chans.items() if k in tg and c != 'fixed'}
                if rule: tint[slot] = rule
            for r, d in enumerate(['S', 'SW']):
                can.alpha_composite(composite(sh, (zf[d][f0] if zf else zd(d)), d, f0, tint).resize((128 * S, 128 * S), Image.NEAREST), (i * 128 * S, 16 + r * 128 * S))
            dr.text((i * 128 * S + 4, 2), label, fill=(255, 255, 255, 255))
        p = os.path.join(outdir, '%s_recolour.png' % name); can.save(p); made.append(p)
    return made


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0]); ap.add_argument('--blender'); ap.add_argument('--work', default=os.path.join(ROOT, 'work', 'armor'))
    ap.add_argument('--outfits'); ap.add_argument('--quick', action='store_true'); ap.add_argument('--no-publish', action='store_true')
    ap.add_argument('--keep-master', action='store_true', help='reuse work/armor/hero_male.blend if it exists')
    o = ap.parse_args()
    b = find_blender(o.blender)
    if not b: say('armor_stage1: Blender not found (pass --blender PATH or set BLENDER)'); sys.exit(2)
    S = json.load(open(SETS)); outfits = o.outfits.split(',') if o.outfits else list(S['outfits'])
    W = os.path.abspath(o.work); os.makedirs(W, exist_ok=True)
    rc, out, _ = run([b, '-b', '--factory-startup', '--version']); say('Blender:', out.strip().splitlines()[0] if out.strip() else b)
    master, minfo = os.path.join(W, 'hero_male.blend'), os.path.join(W, 'master_info.json')
    if not (o.keep_master and os.path.exists(master)):
        rc, out, t = blender(b, None, os.path.join(HERE, 'blender', 'import_ludo_base.py'), '--glb', GLB, '--layers', os.path.join(HERE, 'configs', 'hero_male.json'),
                             '--anim', 'Ref=walk_loop_quaternius', '--anim-glb', 'Walk=' + WALK, '--out', master, '--master-info', minfo)
        if rc: say('FAIL master .blend\n      ' + tail(out)); sys.exit(1)
        say('ok    master .blend (%.0f s): %s' % (t, json.dumps({k: json.load(open(minfo)).get(k) for k in ('height_m', 'feet_z', 'actions', 'clip_convert_check_m')})))
    dirs = ['--dirs', 'S,SW,W,N'] if o.quick else []
    summary = {'blender': out.strip().splitlines()[0] if out else '', 'master': json.load(open(minfo)) if os.path.exists(minfo) else {}, 'outfits': {}}
    pub = None if o.no_publish else PUBLISH
    for name in outfits:
        say('\n== %s' % name); res = {}; summary['outfits'][name] = res
        blend, cfgp, rep = os.path.join(W, name + '.blend'), os.path.join(W, name + '.json'), os.path.join(W, name + '_pieces.json')
        rc, out, t = blender(b, master, os.path.join(HERE, 'blender', 'make_armor_set.py'), '--sets', SETS, '--outfit', name, '--out', blend,
                             '--render-config', cfgp, '--report', rep, '--template', TPL)
        if rc: say('FAIL build\n      ' + tail(out, 16)); res['build'] = 'FAIL'; continue
        say('ok    build (%.0f s)' % t); res['build'] = 'ok'
        R = os.path.join(W, 'render_out', name); shutil.rmtree(R, ignore_errors=True)
        rc, out, t = blender(b, blend, RENDER, '--config', cfgp, '--depth', '--combined', *dirs)
        if rc: say('FAIL render\n      ' + tail(out)); res['render'] = 'FAIL'; continue
        say('ok    layered render --depth --combined (%.0f s)' % t)
        rc, out, t = blender(b, blend, RENDER, '--config', cfgp, '--ground-marker', *dirs)
        if rc: say('FAIL ground marker\n      ' + tail(out)); res['render'] = 'FAIL'; continue
        say('ok    masks snapped to their dominant channel: %d px' % snap_masks(R))
        lcj, lcp = os.path.join(W, name + '_layer_check.json'), os.path.join(W, name + '_layer_check.png')
        rc, out, _ = run([sys.executable, os.path.join(HERE, 'layer_check.py'), R, '--report', lcj, '--sheet', lcp])
        res['layer_check'] = 'ok' if rc == 0 else 'FAIL'; say(('ok   ' if rc == 0 else 'FAIL ') + ' layer_check\n      ' + tail(out, 40))
        lc = json.load(open(lcj)) if os.path.exists(lcj) else {}
        res['occlusion'] = lc.get('occlusion'); res['z_by_dir'] = lc.get('z_by_dir')
        PK = os.path.join(W, 'pack', name); shutil.rmtree(PK, ignore_errors=True)
        if o.quick: say('skip  sf_pack (needs 8 directions)'); continue
        rc, out, _ = run([sys.executable, PACK, R, '--out', PK, '--no-zip'])
        res['pack'] = 'ok' if rc == 0 else 'FAIL'; say(('ok   ' if rc == 0 else 'FAIL ') + ' sf_pack\n      ' + tail(out, 6))
        cfg = json.load(open(cfgp)); pieces = json.load(open(rep))['pieces']
        snap_masks(PK)   # sf_pack's box downscale blends mask channels again at part edges
        zf, zerr = frame_orders(R, cfg, lc.get('z_by_dir', {}), cfg['actions'][0]['frames']); res['order_error'] = zerr
        say('ok    draw order per frame, wrong layer on top (%): ' + ', '.join('%s %.2f->%.2f' % (d, e['dir_order_pct'], e['frame_order_pct']) for d, e in zerr.items()))
        made = previews(name, PK, cfg, lc, pieces, W, zf); say('ok    previews: ' + ', '.join(os.path.basename(x) for x in made))
        if pub:
            D = os.path.join(pub, name); shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
            shutil.copytree(PK, os.path.join(D, 'pack'))
            for src in [cfgp, rep, lcj, lcp] + made:
                if os.path.exists(src): shutil.copy(src, os.path.join(D, os.path.basename(src)))
            man = json.load(open(os.path.join(D, 'pack', 'manifest.json'))); man['z_by_dir'] = lc.get('z_by_dir'); man['z_by_frame'] = zf; man['order_error_pct'] = zerr; man['pieces'] = pieces
            json.dump(man, open(os.path.join(D, 'pack', 'manifest.json'), 'w'), indent=1)
    sp = os.path.join(pub or W, 'summary.json')
    if pub: os.makedirs(pub, exist_ok=True)
    json.dump(summary, open(sp, 'w'), indent=1); open(os.path.join(pub or W, 'run_log.txt'), 'w').write('\n'.join(log) + '\n')
    say('\nsummary: %s' % sp)
    bad = [n for n, r in summary['outfits'].items() if 'FAIL' in (r.get('build'), r.get('render'))]
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
