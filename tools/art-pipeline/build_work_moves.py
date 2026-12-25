#!/usr/bin/env python3
"""Renders the work clips (Mine, Chop, Fish: config "work_clips") for everything the player's figure can be stacked from, on both
bodies, from the layer .blend files build_hero3d.py keeps in --work, then rewrites src/hero3d-art.js. The hammer at the anvil is the
Bash1h swing the sheets already have; shields are not drawn while working, so they are not rendered.

    python tools/art-pipeline/build_work_moves.py --blends work/hero3d,work/artfix/hero3d --blender <blender> [--jobs 3] [--only male:piece_plate]

--blends: folders searched in order for each layer's .blend (only read). Frames and logs go to --work (default work/work_moves).
--only takes several jobs, comma separated. --cycles: every layer in Cycles, for a machine without a graphics card (the piece sheets always are)."""
import os, sys, json, subprocess, time
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import build_hero3d as H  # noqa: E402
from PIL import Image  # noqa: E402

STRIKE = 5   # the blow lands on the sixth of the eight frames (src/game.js h3Work, matching the chips of src/worldfx.js)
RAW_STRIKE = {'Mine': 6, 'Chop': 1}   # where the blow falls in the baked motion; the sheet is turned so it sits on STRIKE
TOOLS = {'weapon_hatchet': 'Chop', 'weapon_pickaxe': 'Mine', 'weapon_rod': 'Fish'}


def jobs(C):
    out = []
    for body, B in C['bodies'].items():
        for s in C['pieces']['sets']:
            out.append((body, 'piece_' + s, 'piece'))
        out += [(body, 'outfit_' + s, 'outfit') for s in ('robe', 'tabard', 'cloak')]
        heads = sorted({v for k, v in C['helmets'].items() if k != 'about'})
        out += [(body, 'helm_' + h, 'helm') for h in heads]
        out += [(body, h, 'hair') for h in C['hair'][body]]
        out += [(body, 'neck_' + n, 'neck') for n in sorted({v for k, v in C['necks'].items() if k != 'about'})]
        out += [(body, 'belt_belt', 'belt'), (body, 'cape_cape', 'cape')]
        out += [(body, t, 'weapon') for t in TOOLS]
    return out


def turn(path, clip, box):
    """rolls the sheet's columns so the blow is on frame STRIKE"""
    shift = (STRIKE - RAW_STRIKE.get(clip, STRIKE)) % 8
    if not shift or not os.path.exists(path): return
    im = Image.open(path).convert('RGBA'); w = box[0]; out = Image.new('RGBA', im.size)
    for f in range(8):
        out.paste(im.crop((f * w, 0, (f + 1) * w, im.height)), (((f + shift) % 8) * w, 0))
    out.save(path, optimize=True)


def clear_face(C, body, clip):
    """facing the camera or side on, the cape's collar must not cross the face (the takes tip the head into it): erase it there"""
    d = os.path.join(ROOT, C['out'], body); cape = os.path.join(d, 'cape_cape', clip + '.png')
    head = os.path.join(d, 'piece_%s_%s' % (C['pieces']['head_from'], C['pieces']['head_slot']), clip + '.png')
    if not (os.path.exists(cape) and os.path.exists(head)): return
    im = Image.open(cape).convert('RGBA'); mask = Image.open(head).convert('RGBA').split()[3].point(lambda v: 255 if v > 64 else 0)
    for row in (0, 1, 2, 6, 7):
        box = (0, row * 128, im.width, row * 128 + 128); part = im.crop(box); part.paste((0, 0, 0, 0), (0, 0), mask.crop(box)); im.paste(part, box[:2])
    im.save(cape, optimize=True)


def main():
    a = sys.argv[1:]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    C = json.load(open(os.path.join(HERE, 'configs', 'hero3d_v1.json'), encoding='utf8'))
    o = {'work': opt('--work', 'work/work_moves'), 'preview': False, 'force': True, 'embed_to': 'src/hero3d-art.js'}
    blender = opt('--blender', 'blender'); only = opt('--only')
    clips = dict(C['work_clips']); C['clips'].update(clips)
    logs = os.path.join(ROOT, o['work'], 'logs'); os.makedirs(logs, exist_ok=True)

    def one(j):
        body, job, layer = j
        if only and body + ':' + job not in only.split(','): return True
        t = time.time(); names = [TOOLS[job]] if job in TOOLS else list(clips)
        dsts = [job + '_' + x for x in H.piece_slots(C, job)] if layer == 'piece' else [job]
        if '--resume' in a and all(os.path.exists(os.path.join(ROOT, C['out'], body, d, n + '.png')) for d in dsts for n in names): return True
        name = '%s_%s.blend' % (body, 'weapon_pickaxe' if job == 'weapon_rod' else job)
        blend = next((b for b in (os.path.join(ROOT, d, name) for d in opt('--blends', 'work/hero3d').split(',')) if os.path.exists(b)), None)
        if not blend: print('MISSING', name, flush=True); return False
        cfgp, cfg = H.render_config(C, o, body, job, layer, names)
        if '--cycles' in a: cfg.update(engine='cycles', cycles_samples=16); json.dump(cfg, open(cfgp, 'w'), indent=1)
        rl = ','.join(H.piece_slots(C, job)) if layer == 'piece' else {'helm': 'head', 'hair': 'head', 'cape': 'cloak'}.get(layer, layer)
        if job == 'piece_common': rl = ','.join(H.piece_slots(C, job))
        moves = json.load(open(os.path.join(ROOT, 'assets', 'art', 'motion', 'work-moves', body + '.json')))
        picked = os.path.join(logs, '%s_%s_moves.json' % (body, job)); json.dump({n: moves[n] for n in names}, open(picked, 'w'))
        env = dict(os.environ, MOVES=picked)
        if job == 'weapon_rod': env['ROD'] = '1'
        if layer == 'cape': env['CALM'] = '1'
        with open(os.path.join(logs, '%s_%s_work.log' % (body, job)), 'w') as f:
            r = subprocess.run([blender, '-b', blend, '--python-exit-code', '1', '-P', os.path.join(HERE, 'blender', 'work_actions.py'), '-P', os.path.join(ROOT, 'tools', 'sprites3d', 'sf_render.py'),
                                '--', '--config', cfgp, '--only', rl, '--no-masks', '--dirs', ','.join(H.DIRS)], cwd=ROOT, stdout=f, stderr=subprocess.STDOUT, env=env)
        if r.returncode: print('FAIL', body, job, flush=True); return False
        for x in rl.split(','):
            dst = job + '_' + x if layer == 'piece' else job
            H.pack(C, o, body, job, x, names, dst_job=dst if layer == 'piece' else None, edge=layer != 'piece' and not job.startswith('beard_'))
            for n in names: turn(os.path.join(ROOT, C['out'], body, dst, n + '.png'), n, C['clips'][n].get('box', C['render']['cell']))
        print('done', body, job, int(time.time() - t), 's', flush=True); return True

    with ThreadPoolExecutor(int(opt('--jobs', '3'))) as ex: ok = list(ex.map(one, jobs(C)))
    if not all(ok): raise SystemExit('build_work_moves: some jobs failed')
    for body in C['bodies']:
        if not only or body + ':cape_cape' in only.split(','):
            for clip in clips: clear_face(C, body, clip)
    if not only: H.embed(C, o)


if __name__ == '__main__':
    main()
