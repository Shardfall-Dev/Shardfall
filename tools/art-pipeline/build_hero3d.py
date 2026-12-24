"""Build the 3D player sprites end to end from the repo's inputs (configs/hero3d_v1.json): Ludo bases, clips and dressed figures
in, packed sheets and the game's table out. Every step skips work whose output already exists, so a stopped run resumes.

    python3 tools/art-pipeline/build_hero3d.py [--blender PATH] [--work work/hero3d] [--bodies male,female]
        [--outfits common,...] [--weapons longsword,...] [--helmets open_helm,...] [--shields metal_shield,...] [--necks plate_gorget,...] [--belts belt] [--hair hair_long,beard_goatee,...] [--pieces common,...] [--steps master,fit,weapons,render,pack,embed] [--jobs 2]
        [--dirs S,SW,...] [--clips Walk,...] [--preview] [--force]

Steps (each per body):
  master   import_ludo_base.py: the body GLB with every clip as an action          -> WORK/<body>_master.blend
  fit      fit_ludo_outfit.py --mask-body 0.06, clean_hands.py, merge_outfit.py   -> WORK/<body>_outfit_<set>.blend
  weapons  make_armor_set.py --outfit ludo.<key> on the master                     -> WORK/<body>_weapon_<key>.blend
           (helmets and shields the same way                                       -> WORK/<body>_helm_<key>.blend, _shield_<key>.blend)
  render   sf_render.py: outfit layer alone; weapon layer with the body as holdout -> WORK/render/<body>/<job>/...
  pack     one sheet per clip (rows S SW W NW N NE E SE, 128 px cells, outline, 256 colours) -> OUT/<body>/<job>/<Clip>.png
  pieces   piece_core.py on the fit: the outfit's slot collections apart + a hidden body core -> WORK/<body>_piece_<set>.blend
           (a pieces.derived set, bone or dragon, first adds its plates to its base set's fit with make_scale_set.py)
           rendered one slot at a time with the core as holdout, packed as OUT/<body>/piece_<set>_<slot>/<Clip>.png (no outline:
           the game stacks pieces of different sets and outlines the whole figure)
  embed    src/hero3d-art.js: the HERO3D table the game reads (paths, clips, families, game weapons)
helmed   strip_hair.py on WORK/<body>_outfit_<set>.blend for each set in helmed.sets: the hair off, the face kept -> WORK/<body>_outfit_<set>_helmed.blend
           (part of the fit step; rendered and packed like any outfit as OUT/<body>/outfit_<set>_helmed/<Clip>.png; NPCs under a helmet wear it)
Outfit jobs render every clip in the config; a weapon job renders Idle, Walk, Run, WarIdle, WarWalk, WarRun, its family's attack clip, Cast1h, Hit, Death, Ride and RideRun (the weapon stays in hand when casting, hit and dying);
a helmet job every clip (rendered with the body as holdout, drawn over the outfit); a shield job the clips in shields.clips.
--outfits none / --weapons none / --helmets none / --shields none leave that kind out.
Blender: --blender, else $BLENDER, else "blender" on PATH. pack needs Pillow and numpy."""
import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
BL = os.path.join(HERE, 'blender')
DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']


def args():
    a = sys.argv[1:]; o = {'blender': os.environ.get('BLENDER', 'blender'), 'work': 'work/hero3d', 'bodies': None, 'outfits': None,
                          'weapons': None, 'helmets': None, 'shields': None, 'necks': None, 'belts': None, 'capes': None, 'hair': None, 'pieces': None, 'steps': 'master,fit,weapons,render,pack,embed', 'jobs': '1', 'dirs': None, 'clips': None,
                          'preview': False, 'force': False, 'config': 'tools/art-pipeline/configs/hero3d_v1.json', 'embed_to': 'src/hero3d-art.js'}
    i = 0
    while i < len(a):
        k = a[i].lstrip('-').replace('-', '_')
        if k in ('preview', 'force'): o[k] = True; i += 1; continue
        if k not in o: raise SystemExit('build_hero3d: unknown option %s\n%s' % (a[i], __doc__))
        o[k] = a[i + 1]; i += 2
    return o


def run(cmd, log=None):
    t = time.time(); print('build_hero3d: $ %s' % ' '.join(cmd if len(' '.join(cmd)) < 400 else cmd[:8] + ['...']), flush=True)
    if log:
        with open(log, 'w') as f: r = subprocess.run(cmd, cwd=ROOT, stdout=f, stderr=subprocess.STDOUT)
    else: r = subprocess.run(cmd, cwd=ROOT)
    if r.returncode: raise SystemExit('build_hero3d: failed (%d) after %.0f s%s' % (r.returncode, time.time() - t, ', see ' + log if log else ''))
    print('build_hero3d:   done in %.0f s' % (time.time() - t), flush=True)


def blender(o, blend, script, rest, log=None):
    cmd = [o['blender'], '-b'] + ([blend] if blend else ['--factory-startup']) + ['--python-exit-code', '1', '-P', os.path.join(BL, script) if not os.path.isabs(script) and os.sep not in script and '/' not in script else script, '--'] + rest
    run(cmd, log)


def stale(out, o):
    return o['force'] or not os.path.exists(os.path.join(ROOT, out))


def jobs_for(C, o, body):
    allo = list(C['outfits']) + [s + '_helmed' for s in (C.get('helmed') or {}).get('sets', [])]   # <set>_helmed: the hair taken off, for NPCs under helmets
    outfits = [x for x in o['outfits'].split(',') if x in allo] if o['outfits'] else allo   # --outfits none: no outfit jobs
    keys = sorted({v[0] for k, v in C['weapons'].items() if k != 'about'})
    if o['weapons']: keys = [k for k in o['weapons'].split(',') if k in keys]
    fam = {v[0]: v[1] for k, v in C['weapons'].items() if k != 'about'}
    J = [('outfit_' + s, 'outfit', list(C['clips'])) for s in outfits]
    for n, S in (C.get('special') or {}).items():   # one-off outfits repainted from a fitted one (the king's royal plate)
        if n != 'about' and body in S['bodies'] and (not o['outfits'] or n in o['outfits'].split(',')): J.append(('outfit_' + n, 'outfit', list(C['clips'])))
    J += [('weapon_' + k, 'weapon', ['Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'WarRun', C['families'][fam[k]], 'Cast1h', 'Hit', 'Death', 'Ride', 'RideRun']) for k in keys]   # UO shows the weapon in hand at peace too
    for kind, pre in (('helmets', 'helm'), ('shields', 'shield'), ('necks', 'neck'), ('belts', 'belt'), ('capes', 'cape')):   # v0.88: overlay sheets for the head and the off hand; gorgets and belts (gear pieces)
        T = C.get(kind) or {}; ks = sorted({v for k, v in T.items() if k not in ('about', 'clips')})
        if o[kind] is not None: ks = [k for k in o[kind].split(',') if k in ks]
        cl = list(C['clips']) if pre in ('helm', 'neck', 'belt', 'cape') else [c for c in T.get('clips', []) if c in C['clips']]
        J += [(pre + '_' + k, pre, cl) for k in ks]
    for k in (C.get('hair') or {}).get(body, []):   # creator hairstyles and beards: grey overlay sheets (make_hair.py), every clip
        if o['hair'] is None or k in o['hair'].split(','): J.append((k, 'hair', list(C['clips'])))
    PC = C.get('pieces') or {}   # per-piece armour layers (UO paperdoll stacking)
    ps = [s for s in PC.get('sets', []) if o['pieces'] is None or s in o['pieces'].split(',')]
    J += [('piece_' + s, 'piece', list(C['clips'])) for s in ps]
    if o['clips']: J = [(n, L, [c for c in cl if c in o['clips'].split(',')]) for n, L, cl in J]
    return [j for j in J if j[2]]


def render_config(C, o, body, job, layer, clips):
    cfg = dict(C['render']); W = o['work']
    if layer == 'piece':
        P = C['pieces']; cfg.update(P.get('render') or {}); cfg['layers'] = [{'id': 'body'}, {'id': 'core'}] + [{'id': sl, 'slot': sl, 'holdout': [] if sl in P.get('no_core_slots', []) else ['core']} for sl in piece_slots(C, job)]
    else: cfg['layers'] = [{'id': 'body'}, {'id': 'outfit', 'slot': 'outfit', 'z': 5, 'holdout': []}] if layer == 'outfit' else \
                    [{'id': 'body'}, {'id': 'head', 'slot': 'head', 'z': 18, 'holdout': ['body']}] if layer in ('helm', 'hair') else \
                    [{'id': 'body'}, {'id': 'shield', 'slot': 'shield', 'z': 14, 'holdout': ['body']}] if layer == 'shield' else \
                    [{'id': 'body'}, {'id': layer, 'slot': layer, 'z': 15, 'holdout': ['body']}] if layer in ('neck', 'belt') else \
                    [{'id': 'body'}, {'id': 'cloak', 'slot': 'cloak', 'z': 15, 'holdout': ['body']}] if layer == 'cape' else \
                    [{'id': 'body'}, {'id': 'weapon', 'slot': 'weapon', 'z': 16, 'holdout': ['body']}]
    if layer == 'weapon' and any(v[0] == job[len('weapon_'):] and v[1] == 'Glaive' for k, v in C['weapons'].items() if k != 'about'):   # staves, crooks, spears, polearms: carried upright at rest, walking and running
        cfg['layers'][-1]['upright'] = ['Idle', 'Walk', 'Run']
    if job[len(layer) + 1:] in (C.get('gear') or {}) and layer in ('helm', 'neck', 'belt', 'cape'): cfg.update((C.get('pieces') or {}).get('render') or {})   # gear pieces take the pieces' engine (Cycles: no GPU or software Vulkan needed)
    cfg['actions'] = []
    for c in clips:
        A = C['clips'][c]; a = {'name': c, 'action': c, 'frames': A['n'], 'fps': A.get('fps', 10), 'loop': A.get('loop', True)}
        if A.get('turn_deg'): a['turn_deg'] = A['turn_deg']
        if A.get('box'): a['box'] = A['box']
        if A.get('range_s'): a['range_s'] = A['range_s']   # one clean cycle of a longer take (seconds)
        cfg['actions'].append(a)
    cfg['out'] = os.path.abspath(os.path.join(ROOT, W, 'render', body, job)); cfg['pack_name'] = 'Shardfall_Hero3D_%s_%s' % (body, job)
    p = os.path.join(ROOT, W, 'cfg_%s_%s.json' % (body, job)); json.dump(cfg, open(p, 'w'), indent=1)
    return p, cfg


def piece_slots(C, job):
    P = C['pieces']; g = (P.get('gear') or {}).get(job[len('piece_'):])
    if g: return [g['slot']]   # a gear set draws its one slot
    return P['slots'] + ([P['head_slot']] if job == 'piece_' + P['head_from'] else [])


def frames_done(cfg, layer, dirs):
    for A in cfg['actions']:
        for d in dirs:
            for f in range(A['frames']):
                if not os.path.exists(os.path.join(cfg['out'], layer, A['name'], d, '%02d.png' % f)): return False
    return True


def main():
    o = args(); C = json.load(open(os.path.join(ROOT, o['config']))); W = o['work']; os.makedirs(os.path.join(ROOT, W, 'logs'), exist_ok=True)
    steps = o['steps'].split(','); bodies = o['bodies'].split(',') if o['bodies'] else list(C['bodies'])
    dirs = o['dirs'].split(',') if o['dirs'] else DIRS; t0 = time.time()
    for body in bodies:
        B = C['bodies'][body]; master = os.path.join(W, '%s_master.blend' % body)
        if 'master' in steps and stale(master, o):
            rest = ['--glb', B['glb'], '--layers', 'tools/art-pipeline/configs/hero_male.json', '--height', str(B['height']), '--anim', 'Ref=' + B['ref_anim'], '--out', master]
            for n, f in B['clips'].items(): rest += ['--anim-glb', '%s=%s' % (n, f)]
            for t, h in (C.get('hold_pose') or {}).items():
                if t != 'about': rest += ['--hold-pose', '%s=%s:%s' % (t, h[0], h[1])]
            blender(o, None, 'import_ludo_base.py', rest, os.path.join(ROOT, W, 'logs', '%s_master.log' % body))
        J = jobs_for(C, o, body)
        for job, layer, clips in J:
            blend = os.path.join(W, '%s_%s.blend' % (body, job))
            sp = (C.get('special') or {}).get(job[len('outfit_'):]) if layer == 'outfit' else None
            if sp:
                if 'fit' in steps and stale(blend, o):
                    blender(o, os.path.join(W, '%s_outfit_%s.blend' % (body, sp['base'])), sp['script'], [os.path.abspath(os.path.join(ROOT, blend))], os.path.join(ROOT, W, 'logs', '%s_%s.log' % (body, job)))
            elif layer == 'outfit' and job.endswith('_helmed') and 'fit' in steps and stale(blend, o):   # strip_hair.py on the set's merged outfit
                s = job[len('outfit_'):-len('_helmed')]; base = os.path.join(W, '%s_outfit_%s.blend' % (body, s))
                if not os.path.exists(os.path.join(ROOT, base)): raise SystemExit('build_hero3d: %s needs %s: build outfit_%s first (--outfits %s)' % (job, base, s, s))
                blender(o, base, 'strip_hair.py', [os.path.abspath(os.path.join(ROOT, blend)), '--report', os.path.abspath(os.path.join(ROOT, W, 'logs', '%s_%s.json' % (body, job)))],
                        os.path.join(ROOT, W, 'logs', '%s_%s_strip.log' % (body, job)))
            elif layer == 'outfit' and 'fit' in steps and stale(blend, o):
                s = job[len('outfit_'):]; S = C['outfits'][s]; fit = os.path.join(W, '%s_%s_fit.blend' % (body, job)); hands = os.path.join(W, '%s_%s_hands.blend' % (body, job))
                lg = os.path.join(ROOT, W, 'logs', '%s_%s' % (body, job))
                blender(o, master, 'fit_ludo_outfit.py', ['--glb', (S.get('glb') or {}).get(body) or B['outfits'] % s, '--name', 'ludo_' + s, '--out', fit, '--mask-body', '0.06'] + S['fit'], lg + '_fit.log')
                blender(o, fit, 'clean_hands.py', ['--out', hands] + S['hands'], lg + '_hands.log')
                blender(o, hands, 'merge_outfit.py', [os.path.abspath(os.path.join(ROOT, blend))], lg + '_merge.log')
            if layer == 'piece' and ('fit' in steps or 'pieces' in steps) and stale(blend, o) and job[len('piece_'):] in (C['pieces'].get('gear') or {}):
                s = job[len('piece_'):]; gr = C['pieces']['gear'][s]   # shoes, boots, cloth gloves: one slot cut from the body (make_armor_set.py), no Ludo outfit
                gb = os.path.join(W, '%s_gear_%s.blend' % (body, s)); lg = os.path.join(ROOT, W, 'logs', '%s_%s' % (body, job))
                blender(o, master, 'make_armor_set.py', ['--sets', 'tools/art-pipeline/configs/armor_sets_v1.json', '--outfit', gr['outfit'], '--out', os.path.abspath(os.path.join(ROOT, gb))], lg + '_gear.log')
                blender(o, gb, 'piece_core.py', [os.path.abspath(os.path.join(ROOT, blend)), '--inset', str(C['pieces'].get('inset', 0.025))], lg + '_core.log')
            elif layer == 'piece' and ('fit' in steps or 'pieces' in steps) and stale(blend, o):
                s = job[len('piece_'):]; dv = (C['pieces'].get('derived') or {}).get(s)   # bone, dragon: plates on a base set's fitted outfit
                bs = dv['base'] if dv else s; S = C['outfits'][bs]
                fit = os.path.join(W, '%s_outfit_%s_fit.blend' % (body, bs)); hands = os.path.join(W, '%s_outfit_%s_hands.blend' % (body, bs))
                lg = os.path.join(ROOT, W, 'logs', '%s_%s' % (body, job))
                if stale(hands, o) or (o['force'] and not dv):
                    if stale(fit, o) or (o['force'] and not dv):
                        blender(o, master, 'fit_ludo_outfit.py', ['--glb', (S.get('glb') or {}).get(body) or B['outfits'] % bs, '--name', 'ludo_' + bs, '--out', fit, '--mask-body', '0.06'] + S['fit'], lg + '_fit.log')
                    blender(o, fit, 'clean_hands.py', ['--out', hands] + S['hands'], lg + '_hands.log')
                if dv:
                    dh = os.path.join(W, '%s_outfit_%s_hands.blend' % (body, s))
                    blender(o, hands, dv['script'], ['--pattern', dv['pattern'], '--out', os.path.abspath(os.path.join(ROOT, dh))], lg + '_plates.log'); hands = dh
                blender(o, hands, 'piece_core.py', [os.path.abspath(os.path.join(ROOT, blend)), '--inset', str(C['pieces'].get('inset', 0.025))], lg + '_core.log')
            if layer == 'hair' and 'weapons' in steps and stale(blend, o):
                kind, style = job.split('_', 1)
                blender(o, master, 'make_hair.py', ['--style', 'longbeard' if job == 'beard_long' else style, '--body', body, '--out', os.path.abspath(os.path.join(ROOT, blend))], os.path.join(ROOT, W, 'logs', '%s_%s.log' % (body, job)))
            gear = C.get('gear') or {}; gk = job[len(layer) + 1:]
            if layer in ('helm', 'neck', 'belt', 'cape') and gk in gear and 'weapons' in steps and stale(blend, o):   # gear pieces: modelled from the body, no Ludo item
                blender(o, master, 'make_gear_piece.py', ['--piece', gk, '--out', blend], os.path.join(ROOT, W, 'logs', '%s_%s.log' % (body, job)))
            elif layer in ('weapon', 'helm', 'shield', 'neck', 'belt', 'cape') and 'weapons' in steps and stale(blend, o):
                blender(o, master, 'make_armor_set.py', ['--sets', 'tools/art-pipeline/configs/armor_sets_v1.json', '--outfit', 'ludo.' + job[len(layer) + 1:], '--out', blend],
                        os.path.join(ROOT, W, 'logs', '%s_%s.log' % (body, job)))
            rl = 'head' if layer in ('helm', 'hair') else 'cloak' if layer == 'cape' else layer   # helmets sit in the master's "head" collection (make_armor_set links by slot)
            if layer == 'piece':
                if 'render' in steps:
                    cfgp, cfg = render_config(C, o, body, job, layer, clips); sl = piece_slots(C, job)
                    if not o['force'] and not o['preview'] and all(frames_done(cfg, x, dirs) for x in sl): print('build_hero3d: %s %s rendered already' % (body, job))
                    else: render_parallel(o, body, job, blend, cfgp, ','.join(sl), dirs, C, clips, t0)
                if 'pack' in steps:
                    for x in piece_slots(C, job): pack(C, o, body, job, x, clips, dst_job=job + '_' + x, edge=False)
                continue
            if 'render' in steps:
                cfgp, cfg = render_config(C, o, body, job, layer, clips)
                if not o['force'] and not o['preview'] and frames_done(cfg, rl, dirs): print('build_hero3d: %s %s rendered already' % (body, job)); continue
                n = max(1, int(o['jobs'])); groups = [dirs[i::n] for i in range(n)]; procs = []; tj = time.time()
                for gi, g in enumerate(groups):
                    if not g: continue
                    cmd = [o['blender'], '-b', blend, '--python-exit-code', '1', '-P', os.path.join(ROOT, 'tools', 'sprites3d', 'sf_render.py'), '--', '--config', cfgp,
                           '--only', rl, '--no-masks', '--dirs', ','.join(g)] + (['--preview'] if o['preview'] else [])
                    lf = open(os.path.join(ROOT, W, 'logs', 'render_%s_%s_%d.log' % (body, job, gi)), 'w')
                    procs.append((subprocess.Popen(cmd, cwd=ROOT, stdout=lf, stderr=subprocess.STDOUT), lf))
                for p, lf in procs:
                    p.wait(); lf.close()
                    if p.returncode: raise SystemExit('build_hero3d: render %s %s failed, see %s' % (body, job, lf.name))
                nf = sum(C['clips'][c]['n'] for c in clips) * len(dirs)
                print('build_hero3d: rendered %s %s: %d frames in %.0f s (%.2f s/frame), %.0f min since start' % (body, job, nf, time.time() - tj, (time.time() - tj) / max(1, nf), (time.time() - t0) / 60), flush=True)
            if 'pack' in steps: pack(C, o, body, job, rl, clips, edge=not job.startswith('beard_'))
    if 'embed' in steps: embed(C, o)


def render_parallel(o, body, job, blend, cfgp, only, dirs, C, clips, t0):
    W = o['work']; n = max(1, int(o['jobs'])); groups = [dirs[i::n] for i in range(n)]; procs = []; tj = time.time()
    for gi, g in enumerate(groups):
        if not g: continue
        cmd = [o['blender'], '-b', blend, '--python-exit-code', '1', '-P', os.path.join(ROOT, 'tools', 'sprites3d', 'sf_render.py'), '--', '--config', cfgp,
               '--only', only, '--no-masks', '--dirs', ','.join(g)] + (['--preview'] if o['preview'] else [])
        lf = open(os.path.join(ROOT, W, 'logs', 'render_%s_%s_%d.log' % (body, job, gi)), 'w')
        procs.append((subprocess.Popen(cmd, cwd=ROOT, stdout=lf, stderr=subprocess.STDOUT), lf))
    for p, lf in procs:
        p.wait(); lf.close()
        if p.returncode: raise SystemExit('build_hero3d: render %s %s failed, see %s' % (body, job, lf.name))
    print('build_hero3d: rendered %s %s (%s) in %.0f s, %.0f min since start' % (body, job, only, time.time() - tj, (time.time() - t0) / 60), flush=True)


def pack(C, o, body, job, layer, clips, dst_job=None, edge=True):
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'sprites3d'))
    from PIL import Image
    from sf_pack import downscale, outline, hexrgb
    R = C['render']; oc = hexrgb(R.get('outline', '#1c140e'))
    src = os.path.join(ROOT, o['work'], 'render', body, job, layer); dst = os.path.join(ROOT, C['out'], body, dst_job or job); os.makedirs(dst, exist_ok=True)
    for c in clips:
        cell = tuple(C['clips'][c].get('box', R['cell'])[:2])
        n = C['clips'][c]['n']; sheet = Image.new('RGBA', (cell[0] * n, cell[1] * 8)); got = 0
        for r, d in enumerate(DIRS):
            for f in range(n):
                p = os.path.join(src, c, d, '%02d.png' % f)
                if not os.path.exists(p): continue
                im = downscale(Image.open(p).convert('RGBA'), cell, 'color')
                px = [q[:3] for q in im.getdata() if q[3] > 200]
                if len(px) > 20 and sum(map(sum, px)) < 12 * len(px): raise SystemExit('build_hero3d: %s renders black (textures lost in the render): delete it and render again' % p)
                im = outline(im, oc) if edge else im; sheet.alpha_composite(im, (f * cell[0], r * cell[1])); got += 1
        if not got: continue
        out = os.path.join(dst, c + '.png')
        sheet.quantize(colors=255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGBA').save(out, optimize=True)
        print('build_hero3d: packed %s/%s/%s %d/%d frames, %d KB' % (body, job, c, got, n * 8, os.path.getsize(out) // 1024))


def embed(C, o):
    have = {}
    for body in C['bodies']:
        bd = os.path.join(ROOT, C['out'], body)
        if not os.path.isdir(bd): continue
        for job in sorted(os.listdir(bd)):
            cl = sorted(f[:-4] for f in os.listdir(os.path.join(bd, job)) if f.endswith('.png'))
            if cl: have.setdefault(body, {})[job] = cl
    T = {'version': C['version'], 'base': C['out'].rstrip('/') + '/', 'cell': C['render']['cell'], 'anchor': C['render']['anchor'],
         'clips': {k: dict({'n': v['n'], 'fps': v.get('fps', 10), 'loop': v.get('loop', True)}, **{f: v[f] for f in ('stride', 'box') if v.get(f)}) for k, v in dict(C['clips'], **(C.get('work_clips') or {})).items()},
         'families': {k: v for k, v in C['families'].items() if k != 'about'}, 'weapons': {k: v for k, v in C['weapons'].items() if k != 'about'},
         'helmets': {k: v for k, v in (C.get('helmets') or {}).items() if k != 'about'},
         'necks': {k: v for k, v in (C.get('necks') or {}).items() if k != 'about'}, 'belts': {k: v for k, v in (C.get('belts') or {}).items() if k != 'about'}, 'capes': {k: v for k, v in (C.get('capes') or {}).items() if k != 'about'}, 'shields': {k: v for k, v in (C.get('shields') or {}).items() if k not in ('about', 'clips')},
         'pieces': {k: v for k, v in (C.get('pieces') or {}).items() if k in ('sets', 'slots', 'head_slot', 'head_from', 'order')}, 'have': have}
    js = ('/* generated by tools/art-pipeline/build_hero3d.py from configs/hero3d_v1.json: the 3D player sprites. Sheets live beside the build '
          'at base + body/job/Clip.png (rows S SW W NW N NE E SE, 128 px cells, feet at 64,106; a clip with box:[w,h,x,y] has its own cell and anchor); jobs are outfit_<set>, weapon_<model>, helm_<model> and shield_<model>. */\n'
          'const HERO3D = %s;\n') % json.dumps(T, separators=(',', ':'))
    os.makedirs(os.path.join(ROOT, C['out']), exist_ok=True)
    open(os.path.join(ROOT, o['embed_to']), 'w').write(js); json.dump(T, open(os.path.join(ROOT, C['out'], 'manifest.json'), 'w'), indent=1)
    print('build_hero3d: wrote %s (%d bodies, %d sheets)' % (o['embed_to'], len(have), sum(len(c) for b in have.values() for c in b.values())))
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hero3d_boxes.py')], check=True)   # where the paint lies on each sheet (src/hero3d-boxes.js)


if __name__ == '__main__':
    main()
