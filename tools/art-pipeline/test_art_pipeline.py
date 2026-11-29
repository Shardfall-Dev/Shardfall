#!/usr/bin/env python3
"""Checks for tools/art-pipeline against the committed recovered assets. No network, no credits, no Blender.
    python3 tools/art-pipeline/test_art_pipeline.py"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
HERO = os.path.join(ROOT, 'assets/art/ludo/hero-male/v1.0.0')
fails = []


def run(*a):
    return subprocess.run([sys.executable] + list(a), capture_output=True, text=True)


def check(name, ok, detail=''):
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  ' + detail)); ok or fails.append(name)


r = run(os.path.join(HERE, 'ludo_recover.py'), '--verify', os.path.join(HERO, 'manifest.json'))
check('recovered files match their recorded sha256', r.returncode == 0, r.stdout + r.stderr)

r = run(os.path.join(HERE, 'glb_inspect.py'), os.path.join(HERO, 'model/hero_male_rigged.glb'), '--json', '--require-base')
j = json.loads(r.stdout) if r.stdout.strip().startswith('{') else {}
check('hero GLB passes the base-body check', r.returncode == 0 and j.get('naming') == 'ludo_smpl', r.stdout[-400:] + r.stderr)
check('hero GLB: 52 joints, walk clip, 3 textures', len(j.get('skins', [{}])[0].get('joints', [])) == 52 and
      [a['name'] for a in j.get('animations', [])] == ['walk_loop_quaternius'] and len(j.get('textures', [])) == 3)

bm = json.load(open(os.path.join(HERE, 'bone_map.json')))
joints = set(j.get('skins', [{}])[0].get('joints', []))
check('every ludo_smpl bone in bone_map exists in the hero', set(bm['ludo_smpl_to_mixamo']) <= joints and
      set(bm['rigid_slot_bone']['ludo_smpl'].values()) <= joints and set(bm['ludo_smpl_fingers']['left'] + bm['ludo_smpl_fingers']['right']) <= joints)

cfg = json.load(open(os.path.join(HERE, 'configs/hero_male.json')))
ids = [L['id'] for L in cfg['layers']]
check('config: body first, unique layer ids', ids[0] == 'body' and len(ids) == len(set(ids)))
eq_slots = {'head', 'neck', 'chest', 'arms', 'hands', 'legs', 'feet', 'weapon', 'shield', 'cloak', 'belt', 'shirt', 'trousers', 'robe', 'tunic'}
check('config covers every drawn equipment slot of src/equipment.js', eq_slots <= {L.get('slot') for L in cfg['layers']})

r = run(os.path.join(HERE, 'ludo_cost.py'), os.path.join(HERE, 'plans/stage2_proposal.json'))
check('cost guard refuses a paid plan at budget 0 (exit 2)', r.returncode == 2, r.stdout)
r = run(os.path.join(HERE, 'ludo_cost.py'), os.path.join(HERE, 'plans/stage2_proposal.json'), '--budget', '1000')
check('cost guard accepts it within budget', r.returncode == 0, r.stdout)

with tempfile.TemporaryDirectory() as t:
    out = os.path.join(t, 'walk.png'); W = os.path.join(HERO, 'walk')
    r = run(os.path.join(HERE, 'ludo_sheets_pack.py'), '--sheets', *['%s=%s' % (d, os.path.join(W, 'walk_%s.webp' % d)) for d in ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']],
            '--grid', '3x3', '--frames', '9', '--cell', '128', '128', '--anchor', '64', '106', '--figure-px', '72', '--out', out)
    m = json.load(open(os.path.join(t, 'walk.json'))) if os.path.exists(os.path.join(t, 'walk.json')) else {}
    check('walk sheets pack into the 128/(64,106) contract with no failed checks', r.returncode == 0 and m.get('checks_failed') == [] and abs(m.get('figure_px_S', 0) - 72) < 0.5, r.stdout + r.stderr)

am = json.load(open(os.path.join(HERE, 'animation_presets_map.json')))
check('animation map covers the 29 rig animations', len(am['animations']) == 29 and all(v['candidates'] for v in am['animations'].values()))

print('%d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
