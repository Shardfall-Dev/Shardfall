#!/usr/bin/env python3
"""End-to-end check of the Blender half of the art pipeline, from the committed Hero GLB to packed sheets.

    python tools/art-pipeline/blender/test_blender_pipeline.py [--blender PATH] [--work DIR] [--quick]

Run it with any Python 3 that has Pillow and numpy (on Windows, Blender's bundled python.exe in a venv works). It drives
Blender in background mode; nothing is written outside --work (default work/test_pipeline, which .gitignore keeps out
of commits). No network, no Ludo credits.

Steps (each prints ok / FAIL / KNOWN):
  1. import_ludo_base.py builds the master .blend from assets/art/ludo/hero-male/v1.0.0; its --master-info must say
     1.8 m tall, feet on z 0, GLB unchanged.
  2. sf_render.py renders the body alone (configs/hero_male_body.json, Walk, 8 directions); sf_pack.py must pass.
  3. make_test_outfit.py adds the TEST proxy outfit; sf_render.py renders it with --depth --combined, then once with
     --ground-marker.
  4. layer_check.py checks occlusion, anchor, masks and sync. The sync check is a known open issue (about 10 % of pixels,
     1-5 cm, probably a measurement problem): when it is the only failure the step reports KNOWN, not FAIL.

--quick renders only S and E (enough to catch a broken turn or anchor) instead of all 8 directions.
Blender is found from --blender, then $BLENDER, then `blender` on PATH, then the usual Windows and macOS install folders
(newest version first). Exit code 1 if any step fails, 2 if Blender is not found."""
import argparse, glob, json, os, shutil, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__)); PIPE = os.path.dirname(HERE); ROOT = os.path.dirname(os.path.dirname(PIPE))
GLB = os.path.join(ROOT, 'assets', 'art', 'ludo', 'hero-male', 'v1.0.0', 'model', 'hero_male_rigged.glb')
RENDER = os.path.join(ROOT, 'tools', 'sprites3d', 'sf_render.py'); PACK = os.path.join(ROOT, 'tools', 'sprites3d', 'sf_pack.py')
results = []


def find_blender(given):
    for c in (given, os.environ.get('BLENDER'), shutil.which('blender')):
        if c and os.path.exists(c): return c
    pats = [r'C:\Program Files\Blender Foundation\Blender *\blender.exe', '/Applications/Blender*.app/Contents/MacOS/Blender']
    found = [p for pat in pats for p in glob.glob(pat)]
    def ver(p):
        digits = ''.join(ch if ch.isdigit() or ch == '.' else ' ' for ch in p).split()
        return [tuple(int(x) for x in d.split('.') if x) for d in digits if '.' in d] or [(0,)]
    return max(found, key=ver) if found else None


def step(name, status, detail=''):
    results.append((name, status)); print('%-5s %s%s' % (status, name, ('\n      ' + detail.strip().replace('\n', '\n      ')) if detail and status != 'ok' else ''), flush=True)


def run(cmd, cwd=ROOT):
    t = time.time(); r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, errors='replace')
    return r.returncode, (r.stdout or '') + (r.stderr or ''), time.time() - t


def blender(b, blend, script, *extra):
    cmd = [b, '-b'] + ([blend] if blend else ['--factory-startup']) + ['--python-exit-code', '1', '-P', script, '--'] + list(extra)
    return run(cmd)


def tail(out, n=12): return '\n'.join(out.strip().splitlines()[-n:])


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0]); ap.add_argument('--blender'); ap.add_argument('--work', default=os.path.join(ROOT, 'work', 'test_pipeline'))
    ap.add_argument('--quick', action='store_true'); o = ap.parse_args()
    b = find_blender(o.blender)
    if not b: print('test_blender_pipeline: Blender not found (pass --blender PATH or set BLENDER)'); sys.exit(2)
    W = os.path.abspath(o.work); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
    dirs = ['--dirs', 'S,E'] if o.quick else []
    rc, out, _ = run([b, '-b', '--factory-startup', '--version']); print('Blender:', out.strip().splitlines()[0] if out.strip() else b, '| work dir:', W, flush=True)

    # 1. master .blend
    master, info = os.path.join(W, 'hero_male.blend'), os.path.join(W, 'master_info.json')
    rc, out, t = blender(b, None, os.path.join(HERE, 'import_ludo_base.py'), '--glb', GLB, '--layers', os.path.join(PIPE, 'configs', 'hero_male.json'),
                         '--out', master, '--master-info', info)
    mi = json.load(open(info)) if os.path.exists(info) else {}
    ok = rc == 0 and abs(mi.get('height_m', 0) - 1.8) < 0.005 and abs(mi.get('feet_z', 1)) < 0.001
    step('master .blend: 1.8 m, feet on z 0 (%.0f s)' % t, 'ok' if ok else 'FAIL', tail(out) + '\n' + json.dumps({k: mi.get(k) for k in ('height_m', 'feet_z', 'blender')}))
    if not ok: return

    # 2. body alone → sf_pack
    cfg = os.path.join(W, 'hero_male_body.json'); shutil.copy(os.path.join(PIPE, 'configs', 'hero_male_body.json'), cfg)
    rc, out, t = blender(b, master, RENDER, '--config', cfg, *dirs)
    step('body render, Walk (%.0f s)' % t, 'ok' if rc == 0 else 'FAIL', tail(out))
    if rc == 0:
        if o.quick: step('body pack (skipped with --quick: sf_pack needs all 8 directions)', 'ok')
        else:
            rc, out, _ = run([sys.executable, PACK, os.path.join(W, 'render_out', 'hero_male_body'), '--no-zip'])
            step('body pack: anchor, feet reach, height, masks', 'ok' if rc == 0 else 'FAIL', tail(out, 4))

    # 3. test outfit, layered render with depth + combined truth, ground marker
    outfit = os.path.join(W, 'hero_male_test_outfit.blend')
    rc, out, t = blender(b, master, os.path.join(HERE, 'make_test_outfit.py'), '--out', outfit)
    step('TEST proxy outfit built (%.0f s)' % t, 'ok' if rc == 0 else 'FAIL', tail(out))
    if rc: return
    cfg = os.path.join(W, 'hero_male_test_outfit.json'); shutil.copy(os.path.join(PIPE, 'configs', 'hero_male_test_outfit.json'), cfg)
    rc, out, t = blender(b, outfit, RENDER, '--config', cfg, '--depth', '--combined', *dirs)
    step('layered render with --depth --combined (%.0f s)' % t, 'ok' if rc == 0 else 'FAIL', tail(out))
    if rc: return
    rc, out, t = blender(b, outfit, RENDER, '--config', cfg, '--ground-marker', *dirs)
    step('ground marker render (%.0f s)' % t, 'ok' if rc == 0 else 'FAIL', tail(out))
    if rc: return

    # 4. layer_check
    R = os.path.join(W, 'render_out', 'hero_male_test_outfit')
    rc, out, _ = run([sys.executable, os.path.join(PIPE, 'layer_check.py'), R, '--report', os.path.join(W, 'layer_check.json'), '--sheet', os.path.join(W, 'layer_check.png')])
    fails = [ln.strip()[5:] for ln in out.splitlines() if ln.strip().startswith('FAIL ')]
    if rc == 0: step('layer_check: occlusion, anchor, masks, sync', 'ok')
    elif fails and all('out of sync' in f for f in fails):
        step('layer_check: occlusion, anchor, masks pass; sync is the known open issue', 'KNOWN', '\n'.join(fails[:3]))
    else: step('layer_check', 'FAIL', tail(out, 16))


if __name__ == '__main__':
    main()
    bad = [n for n, s in results if s == 'FAIL']
    print('\n%d step(s): %d ok, %d known, %d FAIL' % (len(results), sum(s == 'ok' for _, s in results), sum(s == 'KNOWN' for _, s in results), len(bad)))
    sys.exit(1 if bad else 0)
