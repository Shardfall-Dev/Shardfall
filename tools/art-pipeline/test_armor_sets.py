#!/usr/bin/env python3
"""Checks configs/armor_sets_v1.json without Blender: every reference resolves, layer ids are game slots that the master
.blend has, masks follow docs/art/ARMOR_BIBLE.md (at most two recolourable channels per piece, neutral reference colours),
and published stage 1 results (if any) are complete.

    python3 tools/art-pipeline/test_armor_sets.py"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
S = json.load(open(os.path.join(HERE, 'configs', 'armor_sets_v1.json')))
for _k, _D in list(S['ludo_items'].items()):   # variants ("base") inherit, as in make_armor_set.expand_ludo_items
    if isinstance(_D, dict) and 'base' in _D: _M = dict(S['ludo_items'][_D['base']]); _M.update({x: y for x, y in _D.items() if x != 'base'}); S['ludo_items'][_k] = _M
LAYERS = {L['id'] for L in json.load(open(os.path.join(HERE, 'configs', 'hero_male.json')))['layers']}
EQ = open(os.path.join(ROOT, 'src', 'equipment.js'), encoding='utf-8').read()
SLOTS = set(re.findall(r"\{ id: '(\w+)', n: '", EQ)); ITEMS = set(re.findall(r"^p\('(\w+)'", EQ, re.M))
REF = {'metal': '#8e8f8a', 'leather': '#9a6a40', 'cloth': '#c8bca0'}
fails = []


def check(ok, msg):
    print('%-5s %s' % ('ok' if ok else 'FAIL', msg))
    if not ok: fails.append(msg)


def resolve(ref, depth=0):
    fam, pid = ref.split('.', 1)
    if fam == 'ludo': return dict(S['ludo_items'][pid], _ludo=True)
    P = dict(S['families'][fam]['pieces'][pid])
    if 'reuse' in P:
        base = resolve(P.pop('reuse'), depth + 1); base.update(P); P = base
    return P


check(set(S['draw_order']) <= LAYERS, 'draw_order uses only layers of configs/hero_male.json')
check(S['draw_order'].index('feet') > S['draw_order'].index('legs') and S['draw_order'].index('robe') > S['draw_order'].index('chest'),
      'draw order follows EQ.RENDER_LAYERS (feet over legs, robe over torso armour)')
for k, m in S['materials'].items():
    if m['kind'] in REF: check(m['rgb'].lower() == REF[m['kind']], 'material %s is painted in the %s reference %s' % (k, m['kind'], REF[m['kind']]))
for fam, F in S['families'].items():
    for pid, P0 in F['pieces'].items():
        ref = fam + '.' + pid
        try: P = resolve(ref)
        except KeyError as e: check(False, '%s: reference %s does not resolve' % (ref, e)); continue
        check(P['slot'] in SLOTS and P['slot'] in LAYERS, '%s: slot %s is an EQ slot and a master layer' % (ref, P['slot']))
        if 'ludo' in P:
            check(P['ludo'] in S['ludo_items'], '%s: Ludo item %s exists' % (ref, P['ludo'])); continue
        if P.get('_ludo'): continue
        mats = [pp['mat'] for pp in P['parts']] + [r['mat'] for r in P.get('rigid', [])]
        check(all(m in S['materials'] for m in mats), '%s: materials exist' % ref)
        chans = {}
        for pp in P['parts'] + P.get('rigid', []):
            chans.setdefault(pp['ch'], set()).add(S['materials'][pp['mat']]['kind'])
        recol = [c for c in chans if c in 'RG']
        check(len(recol) <= 2 and all(len(chans[c]) == 1 for c in recol), '%s: at most two recolourable channels, one material kind each' % ref)
        check(all(S['materials'][m]['kind'] == 'fixed' for pp in P['parts'] + P.get('rigid', []) if pp['ch'] == 'B' for m in [pp['mat']]),
              '%s: B (fixed) parts use fixed materials' % ref)
        if not P0.get('cosmetic') and pid not in ('work_shirt', 'work_gloves'):
            check(pid in ITEMS, '%s: is a game item in src/equipment.js' % ref)
for key, D in [(k, v) for k, v in S['ludo_items'].items() if isinstance(v, dict)]:
    check(os.path.exists(os.path.join(ROOT, D['glb'])), 'Ludo item %s: GLB committed' % key)
    check(sum(1 for c in D['classes'] if c.get('default')) == 1, 'Ludo item %s: exactly one default mask class' % key)
for name, O in S['outfits'].items():
    slots = []
    for ref in O['pieces']:
        try: slots.append(resolve(ref)['slot'])
        except KeyError: check(False, 'outfit %s: %s does not resolve' % (name, ref))
    check(len(slots) == len(set(slots)), 'outfit %s: one piece per layer' % name)
check(any(r.startswith('leather.') for r in S['outfits']['poc_walk']['pieces']) and
      {resolve(r)['slot'] for r in S['outfits']['poc_walk']['pieces']} == {'chest', 'head', 'weapon', 'shield'},
      'poc_walk = leather chest, helmet, sword, shield (plus the body)')

PUB = os.path.join(ROOT, 'assets', 'art', 'blender', 'armor-stage1', 'v0.1.0')
if os.path.isdir(PUB):
    for name in S['outfits']:
        D = os.path.join(PUB, name)
        if not os.path.isdir(D): continue
        man = json.load(open(os.path.join(D, 'pack', 'manifest.json')))
        check(set(man.get('z_by_dir') or {}) == {'S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'}, '%s: published manifest has a draw order for all 8 directions' % name)
        for lid, L in man['layers'].items():
            check(os.path.exists(os.path.join(D, 'pack', lid, 'Walk.png')), '%s: %s walk sheet published' % (name, lid))
            if man.get('occlusion') == 'depth':
                for an in L.get('actions', {}):
                    check(os.path.exists(os.path.join(D, 'pack', lid, an + '.depth.png')), '%s: %s %s depth sheet published' % (name, lid, an))
print('\n%d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
