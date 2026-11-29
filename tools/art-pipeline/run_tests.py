#!/usr/bin/env python3
"""Run every art-pipeline check in one go:  python3 tools/art-pipeline/run_tests.py [--blender PATH | --no-blender] [--quick]

  1. test_art_pipeline.py       tools against the committed Hero assets (no Blender)
  2. test_layer_check.py        layer_check.py on synthetic renders (no Blender)
     test_armor_sets.py         configs/armor_sets_v1.json and any published armor stage 1 results (no Blender)
  3. tools/sprites3d/test_pack.py   sf_pack.py on synthetic renders (no Blender)
  4. blender/test_blender_pipeline.py   the real Blender run, GLB to packed sheets: only when Blender is found
     (--blender, $BLENDER, PATH or the usual install folders), skipped with --no-blender; --quick renders 2 directions

Needs Pillow and numpy. No network, no Ludo credits. Exit code 1 if anything fails."""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, 'blender'))
from test_blender_pipeline import find_blender   # noqa: E402  (plain Python, no bpy)


def main():
    a = sys.argv[1:]
    given = a[a.index('--blender') + 1] if '--blender' in a else None
    suites = [('art pipeline', [os.path.join(HERE, 'test_art_pipeline.py')]),
              ('layer_check', [os.path.join(HERE, 'test_layer_check.py')]),
              ('armor sets', [os.path.join(HERE, 'test_armor_sets.py')]),
              ('sprites3d pack', [os.path.join(ROOT, 'tools', 'sprites3d', 'test_pack.py')])]
    b = None if '--no-blender' in a else find_blender(given)
    if b: suites.append(('Blender pipeline', [os.path.join(HERE, 'blender', 'test_blender_pipeline.py'), '--blender', b] + (['--quick'] if '--quick' in a else [])))
    res = []
    for name, cmd in suites:
        print('=== %s' % name, flush=True)
        rc = subprocess.call([sys.executable] + cmd, cwd=ROOT); res.append((name, rc))
    print('\n=== summary')
    for name, rc in res: print('%-5s %s' % ('ok' if rc == 0 else 'FAIL', name))
    if not b: print('skip  Blender pipeline (%s)' % ('--no-blender' if '--no-blender' in a else 'Blender not found; pass --blender PATH'))
    sys.exit(1 if any(rc for _, rc in res) else 0)


if __name__ == '__main__':
    main()
