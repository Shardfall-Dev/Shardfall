"""One command per creature: Ludo GLB + clips -> Blender master -> (quadruped keys) -> masks -> 8-direction render -> bestiary pack.

    python tools/art-pipeline/make_creature.py tools/art-pipeline/configs/wolf.json [--blender PATH] [--work work] [--pack work/pack_v1.3.0] [--steps import,keys,masks,render,pack,gif]

The config is the creature's render config (as orc.json) plus a "pipeline" block:
  "pipeline": {
    "glb": "assets/art/ludo/wolf/v1.0.0/model/wolf_rigged.glb",
    "height_m": 0.9,                       # model height in the world (the sprite scale comes from figure_px / figure_height_m)
    "centre": "bbox",                      # "root" (biped, default) or "bbox" (quadruped)
    "anims": ["Walk0=walk_loop_quaternius"],                # --anim: actions that come inside the GLB
    "anim_glb": ["Idle=assets/art/ludo/wolf/v1.0.0/clips/idle_a.glb#nocycle", ...],   # --anim-glb; flags #pin_root, #nocycle
    "quadruped": true                      # key Walk and Death with blender/quadruped_keys.py (needs the config's "quadruped" block)
    "keys_script": "tools/art-pipeline/blender/motion_keys.py"   # with "quadruped": true, another keyer (slither, flap; "motion" block)
  }
Everything lands in --work (gitignored). Each step prints what it ran; the first failure stops the run with its log tail.
Blender is found from --blender, $BLENDER, PATH, or the usual Windows / macOS / Linux install folders."""
import argparse, glob, json, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
STEPS = ['import', 'keys', 'masks', 'render', 'pack', 'gif']


def find_blender(given):
    for c in [given, os.environ.get('BLENDER'), shutil.which('blender')]:
        if c and os.path.exists(c): return c
    pats = ['C:/Program Files/Blender Foundation/Blender */blender.exe', '/Applications/Blender.app/Contents/MacOS/Blender', '/usr/bin/blender',
            os.path.expanduser('~/blender*/blender')]
    for p in pats:
        m = sorted(glob.glob(p))
        if m: return m[-1]
    raise SystemExit('make_creature: Blender not found (pass --blender PATH or set BLENDER)')


def run(cmd, log):
    print('  $', ' '.join(cmd if len(' '.join(cmd)) < 300 else cmd[:6] + ['...']))
    with open(log, 'w', encoding='utf-8', errors='replace') as f:
        r = subprocess.run(cmd, cwd=ROOT, stdout=f, stderr=subprocess.STDOUT)
    txt = open(log, encoding='utf-8', errors='replace').read()
    if r.returncode:
        print(txt[-2500:]); raise SystemExit('make_creature: step failed (exit %d), full log %s' % (r.returncode, log))
    return txt


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('config'); ap.add_argument('--blender'); ap.add_argument('--work', default='work')
    ap.add_argument('--pack', default='work/pack_v1.3.0'); ap.add_argument('--steps', default=','.join(STEPS)); o = ap.parse_args()
    cfgp = os.path.abspath(o.config); cfg = json.load(open(cfgp)); P = cfg['pipeline']; bid = cfg['bestiary']['id']; steps = o.steps.split(',')
    bl = find_blender(o.blender); work = os.path.join(ROOT, o.work); logs = os.path.join(work, 'logs'); os.makedirs(logs, exist_ok=True)
    cid = os.path.splitext(os.path.basename(cfgp))[0]; B = lambda n: os.path.join(work, '%s%s.blend' % (cid, n))
    print('make_creature: %s (%s) with %s' % (cid, bid, bl))
    cur = B('')
    if 'import' in steps:
        cmd = [bl, '-b', '-P', 'tools/art-pipeline/blender/import_ludo_base.py', '--', '--glb', P['glb'], '--layers', cfgp, '--height', str(P['height_m']),
               '--centre', P.get('centre', 'root'), '--out', cur, '--master-info', os.path.join(work, cid + '_master.json')]
        for a in P.get('anims', []): cmd += ['--anim', a]
        for a in P.get('anim_glb', []): cmd += ['--anim-glb', a]
        txt = run(cmd, os.path.join(logs, cid + '_import.log'))
        for l in txt.splitlines():
            if 'WARNING' in l or 'conversion check' in l or 'one cycle' in l or 'does not repeat' in l: print('   ', l.strip())
    if 'keys' in steps and P.get('quadruped'):
        out = B('_keyed'); run([bl, '-b', cur, '-P', P.get('keys_script', 'tools/art-pipeline/blender/quadruped_keys.py'), '--', '--config', cfgp, '--out', out, '--report', os.path.join(work, cid + '_keys.json')],
                               os.path.join(logs, cid + '_keys.log')); cur = out
    elif P.get('quadruped') and os.path.exists(B('_keyed')): cur = B('_keyed')
    if 'masks' in steps:
        out = B('_masked'); run([bl, '-b', cur, '-P', 'tools/art-pipeline/blender/creature_masks.py', '--', '--config', cfgp, '--out', out], os.path.join(logs, cid + '_masks.log')); cur = out
    elif os.path.exists(B('_masked')): cur = B('_masked')
    rdir = os.path.join(work, 'render_out', bid)
    if 'render' in steps:
        rc = dict(cfg); rc['out'] = rdir; rp = os.path.join(work, cid + '_render.json'); json.dump(rc, open(rp, 'w'), indent=1)
        shutil.rmtree(rdir, ignore_errors=True)
        run([bl, '-b', cur, '-P', 'tools/sprites3d/sf_render.py', '--', '--config', rp], os.path.join(logs, cid + '_render.log'))
    wk = os.path.join(work, cid + '_walk.json'); wact = next((a['action'] for a in cfg['actions'] if a['name'] == 'Walk'), 'Walk')
    if 'import' in steps and not P.get('quadruped'):          # measure the embedded or converted walk: ground speed -> strideTiles
        try: run([bl, '-b', cur, '-P', 'tools/art-pipeline/blender/walk_check.py', '--', '--action', wact, '--report', wk], os.path.join(logs, cid + '_walkcheck.log'))
        except SystemExit as e: print('  walk_check failed, strideTiles stays at the config value:', e)
    if 'pack' in steps:
        pk = os.path.join(ROOT, o.pack); os.makedirs(pk, exist_ok=True); pcfg = cfgp
        if not P.get('quadruped') and os.path.exists(wk):
            rep = json.load(open(wk)); st = rep.get('stride_tiles')
            if st and 0.2 < st < 4:
                pc = json.loads(json.dumps(cfg)); pc['bestiary']['animations']['walk']['strideTiles'] = st
                pcfg = os.path.join(work, cid + '_pack.json'); json.dump(pc, open(pcfg, 'w'), indent=1); print('  strideTiles from walk_check:', st)
        kp = os.path.join(work, cid + '_keys.json')
        if P.get('quadruped') and os.path.exists(kp):      # the walk's real stride (tiles per cycle) from the keyed gait
            st = json.load(open(kp))['walk']['stride_tiles']; pc = json.loads(json.dumps(cfg)); pc['bestiary']['animations']['walk']['strideTiles'] = st
            pcfg = os.path.join(work, cid + '_pack.json'); json.dump(pc, open(pcfg, 'w'), indent=1); print('  strideTiles from the keyed walk:', st)
        r = subprocess.run([sys.executable, 'tools/art-pipeline/bestiary_pack.py', rdir, '--out', pk, '--config', pcfg, '--colors', '256', '--preview',
                            os.path.join(work, cid + '_preview.png')], cwd=ROOT, capture_output=True, text=True)
        open(os.path.join(logs, cid + '_pack.log'), 'w', encoding='utf-8').write(r.stdout + r.stderr); print(r.stdout[-1500:], r.stderr[-500:])
        if r.returncode: print('make_creature: bestiary_pack reported problems (see above); the sheet was still written')
    if 'gif' in steps:
        r = subprocess.run([sys.executable, 'tools/art-pipeline/bestiary_gif.py', os.path.join(ROOT, o.pack), bid, os.path.join(work, cid + '_preview.gif'),
                            '--speed', str(P.get('gif_speed', 4.0))], cwd=ROOT, capture_output=True, text=True)
        print((r.stdout + r.stderr)[-400:])
    print('make_creature: %s done' % cid)


if __name__ == '__main__':
    main()
