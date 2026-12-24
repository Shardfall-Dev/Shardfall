#!/usr/bin/env python3
"""Paper doll v2 layers (render step; build_paperdoll_v2.py then packs them for the game), rendered on a PC with the HERO3D blends (build_hero3d.py makes them).
    python3 tools/art-pipeline/render_paperdoll_v2.py --steps test|render,masks [--blends work/artfix/blends] [--bodies male,female] [--only name,...]
Writes work/paperdoll-v2/renders/<body>/<layer>.png plus _albedo, _metal, _cloth and _skin, and layers.json (item model -> layer)."""
import argparse, glob, json, os, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'work/paperdoll-v2')
SETS = ['leather', 'chain', 'plate', 'bone', 'dragon']
BODY_ONLY = ['body']
def main():
    a = argparse.ArgumentParser(); a.add_argument('--steps', default='render,masks'); a.add_argument('--blends', default='work/artfix/blends,work/hero3d,work/hero3d2,work/hero3d3')
    a.add_argument('--bodies', default='male,female'); a.add_argument('--only', default=''); a.add_argument('--blender', default=os.environ.get('BLENDER', 'blender'))
    o = a.parse_args(); C = json.load(open(os.path.join(ROOT, 'tools/art-pipeline/configs/hero3d_v1.json')))
    dirs = [os.path.join(ROOT, d) for d in o.blends.split(',')]
    def blend(sex, name):
        for d in dirs:
            p = os.path.join(d, '%s_%s.blend' % (sex, name))
            if os.path.exists(p): return p
        return None
    only = set(filter(None, o.only.split(',')))
    for sex in o.bodies.split(','):
        out = os.path.join(OUT, 'renders', sex); jobs = []; missing = []
        def job(name, blendname, layers):
            layers = [l for l in layers if not only or l['name'] in only]
            if not layers: return
            b = blend(sex, blendname)
            if not b: missing.append(blendname); return
            for l in layers:
                l['out'] = out
                if l.get('weapon'): pass
            jobs.append((name, b, layers))
        steps = o.steps.split(',')
        if 'test' in steps:
            sword, crook = blend(sex, 'weapon_longsword'), blend(sex, 'weapon_crook')
            for s, drop in (('common', []), ('plate', ['cuffs'])):
                job('test_' + s, 'outfit_' + s, [{'name': 'test_%s_%s' % (s, n), 'show': ['body', 'outfit'], 'drop': drop, 'weapon': p, 'wkind': k, 'albedo': False}
                                                  for n, p, k in (('sword', sword, 'blade'), ('crook', crook, 'pole'))])
        if 'check' in steps:   # whole figures, for tools/art-pipeline/check_doll_proportions.py
            for st in ('plate', 'chain', 'leather', 'common'):
                job('check_' + st, 'outfit_' + st, [{'name': 'check_' + st, 'show': ['body', 'outfit'], 'drop': ['hair', 'cuffs'], 'albedo': False, 'bare_body_under': True}])
        if 'render' in steps:
            job('body', 'master', [{'name': 'body', 'show': BODY_ONLY}])
            for p in sorted({os.path.basename(f)[len(sex) + 1:-6] for d in dirs for f in glob.glob(os.path.join(d, sex + '_helm_*.blend'))}):
                job(p, p, [{'name': p, 'show': ['head'], 'hold': ['body']}])
            for p in ('leather_gorget', 'plate_gorget', 'studded_gorget'): job('neck_' + p, 'neck_' + p, [{'name': 'neck_' + p, 'show': ['neck'], 'hold': ['body']}])
            job('cape_cape', 'cape_cape', [{'name': 'cape_cape', 'show': ['cloak'], 'hold': ['body']}])   # the back cape (make_gear_piece.py cape), neutral grey: the game dyes it
            job('belt_belt', 'belt_belt', [{'name': 'belt_belt', 'show': ['belt'], 'hold': ['body']}])
            for s in SETS + ['common', 'work']:
                job('piece_' + s, 'piece_' + s, [{'name': 'piece_%s_%s' % (s, sl), 'show': [sl], 'hold': [] if sl in ('legs', 'hands') else ['core'], 'drop': [] if (s == 'chain' and sl == 'hands') else ['cuffs']}
                                                 for sl in ('chest', 'arms', 'legs', 'hands', 'feet')])
            for s, sl in (('cloth', 'hands'), ('boots', 'feet'), ('shoes', 'feet')): job('piece_' + s, 'piece_' + s, [{'name': 'piece_%s_%s' % (s, sl), 'show': [sl], 'hold': ['core'] if sl == 'hands' else []}])   # footwear is a closed last: the shrunk body core only cuts holes in its toe
            for s in ('robe', 'tabard', 'royal'):
                lay = [{'name': 'outfit_' + s, 'show': ['outfit'], 'hold': ['body'], 'drop': ['hair'] + ([] if s == 'robe' else ['hands', 'cuffs']) + ([] if s == 'royal' else ['feet'])}]
                job('outfit_' + s, 'outfit_' + s, lay)
            for s in ('heater_shield', 'kite_shield', 'metal_shield', 'wooden_shield'):
                job('shield_' + s, 'shield_' + s, [{'name': 'shield_' + s, 'show': ['shield'], 'hold': ['body'], 'shield': True}])
            fam = {v[0]: v[1] for k, v in C['weapons'].items() if k != 'about'}
            for key in sorted(fam):
                b = blend(sex, 'weapon_' + key)
                if not b: missing.append('weapon_' + key); continue
                axe = any(t in key for t in ('axe', 'maul', 'hammer', 'tetsubo')) and fam[key] == 'Glaive'
                kind = 'bow' if 'bow' in key and 'cross' not in key else 'crossbow' if 'cross' in key else 'axe' if axe else 'pole' if fam[key] == 'Glaive' else 'blade'
                layers = [{'name': 'weapon_' + key, 'show': [], 'hold': ['body'], 'weapon': b, 'wkind': kind}]
                job('weapon_' + key, 'weapon_' + key, layers)
        if 'render' in steps or 'cape' in steps:   # procedural cloak: a draped cape behind the body, the body as holdout
            job('cape', 'master', [{'name': 'outfit_cloak', 'show': ['jewel_cape'], 'hold': ['body'], 'cape': True}])
        if 'jewel' in steps:   # ring, bracelet, necklace: original jewellery, rendered over the bare body as holdout
            job('jewel', 'master', [{'name': 'jewel_' + n, 'show': ['jewel_' + n], 'hold': ['body'], 'jewel': n} for n in ('ring', 'bracelet', 'necklace')])
        if 'bodychk' in steps:   # the body inside every job blend, garment hidden, mask off: it must BE the approved body (check_doll_proportions.py --body)
            jobs = [(n, b, [{'name': 'bodychk_' + n, 'show': ['body'], 'hold': [], 'drop': [], 'albedo': False, 'bare_body_under': True, 'out': os.path.join(OUT, 'bodychk', sex)}]) for n, b, _ in jobs]
            os.makedirs(os.path.join(OUT, 'bodychk', sex), exist_ok=True)
        os.makedirs(os.path.join(OUT, 'jobs'), exist_ok=True); os.makedirs(out, exist_ok=True)
        dc = os.path.join(out, 'piece_dragon_chest_albedo.png')   # the dragon helm takes the dragon suit's colour
        if os.path.exists(dc):
            import numpy as np
            from PIL import Image
            im = np.array(Image.open(dc).convert('RGBA')).astype(float); m = im[..., 3] > 200
            if m.any(): os.environ['DOLL_DRAGON'] = json.dumps([round(float(x) / 255 * .8, 3) for x in im[..., :3][m].mean(0)])
        for i, (name, b, layers) in enumerate(jobs):
            jp = os.path.join(OUT, 'jobs', '%s_%s.json' % (sex, name)); json.dump({'body': sex, 'layers': layers}, open(jp, 'w'))
            r = subprocess.run([o.blender, '-b', b, '--python-exit-code', '1', '-P', os.path.join(ROOT, 'tools/art-pipeline/blender/doll_pose.py'), '--', jp], capture_output=True, text=True, errors='replace')
            done = r.stdout.count('DOLL rendered')
            print('%s %d/%d %s: %d of %d layers%s' % (sex, i + 1, len(jobs), name, done, len(layers), '' if r.returncode == 0 else '  FAILED'), flush=True)
            if r.returncode or 'DOLL EMPTY' in r.stdout:
                open(jp + '.log', 'w', encoding='utf-8').write(r.stdout + r.stderr)
                print('\n'.join(l for l in (r.stdout + r.stderr).split('\n') if 'Error' in l or 'EMPTY' in l or 'line ' in l)[:600])
        if missing: print(sex, 'no blend for:', ', '.join(missing))
        if 'masks' in steps and 'bodychk' not in steps: masks(out)
def masks(out):
    """white = that part, cut from the unlit base colour: skin by hue; metal = the part the item's material tints; cloth = dyeable"""
    import numpy as np
    from PIL import Image
    n = 0
    for f in sorted(glob.glob(os.path.join(out, '*_albedo.png'))):
        name = os.path.basename(f)[:-11]; im = np.array(Image.open(f).convert('RGBA'))
        a = im[..., 3] > 100; hsv = np.array(Image.fromarray(im[..., :3]).convert('HSV')).astype(float); h, s, v = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
        skin = a & (h >= 8) & (h <= 34) & (s >= .28) & (s <= .68) & (v >= .45)
        if not (name == 'body' or name.endswith('_hands') or name.startswith('outfit_') or name.endswith('_arms') and ('common' in name or 'work' in name)): skin = a & False
        # the cloak and tabard sculpts are whole outfits (cloak over a leather suit, tabard over mail and boots): keep the garment's own colours
        keep = None
        if name == 'outfit_tabard': keep = (h >= 18) & (h <= 60) & (s <= .55) & (v >= .5)
        if keep is not None:
            from scipy import ndimage as _nd
            keep = _nd.binary_opening(keep & a, iterations=2); keep = _nd.binary_closing(keep, iterations=2) & a
            lab, nl = _nd.label(keep)
            if nl:
                sizes = _nd.sum(keep, lab, range(1, nl + 1)); keep = np.isin(lab, [i + 1 for i, z in enumerate(sizes) if z > 400])
            for fp in (os.path.join(out, name + '.png'), f):
                im2 = np.array(Image.open(fp).convert('RGBA')); im2[..., 3][~keep] = 0; Image.fromarray(im2).save(fp)
            a = a & keep; im = np.array(Image.open(f).convert('RGBA'))
        # garment only: the painted base supplies all the skin, so cut skin-coloured pixels out of every garment layer
        # (a neck-collar scrap in the chest mesh, bare forearms of shirts and robes); leather and cloth are never cut except in the neck band
        cut = skin & a if name != 'body' and not name.endswith('_hands') else a & False
        if (name.endswith('_chest') or name.startswith('outfit_')) and a.any():
            ys = np.where(a.any(1))[0]; top = ys.min(); neck = a & False; neck[top:top + int(.14 * (ys.max() - top))] = True
            xs = np.where(a.any(0))[0]; cx = (xs.min() + xs.max()) // 2; band = a & False; band[:, cx - 70:cx + 70] = True
            cut = cut | (a & neck & band & (h >= 5) & (h <= 40) & (s >= .2) & (s <= .75) & (v >= .4))
        if cut.any():
            main = os.path.join(out, name + '.png')
            for fp in (main, f):
                im2 = np.array(Image.open(fp).convert('RGBA')); im2[..., 3][cut] = 0; Image.fromarray(im2).save(fp)
            a = a & ~cut; skin = skin & ~cut; rest = a & ~skin
        metal = a & False; cloth = a & False; rest = a & ~skin
        if name.startswith('jewel_'): metal = a & (s < .3)   # the band and chain take the metal tint; the gem keeps its colour
        elif name.startswith('weapon_'): metal = a & (s < .22)
        elif name.startswith('shield_'): metal = a & (s < .25)
        elif any(t in name for t in ('common', 'work', 'robe', 'cloak', 'cape_', 'tabard', 'cloth_')): cloth = rest if not name.endswith('_feet') else a & False
        elif name not in ('body', 'belt_belt') and not name.startswith(('piece_boots', 'piece_shoes')): metal = rest
        for suffix, m in (('_metal', metal), ('_cloth', cloth), ('_skin', skin)): Image.fromarray((m * 255).astype('uint8')).save(os.path.join(out, name + suffix + '.png'))
        n += 1
    print(out, 'masks for', n, 'layers')
if __name__ == '__main__': main()
