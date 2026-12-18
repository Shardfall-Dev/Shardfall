#!/usr/bin/env python3
"""Backpack icons for the roster weapons (GM equipment Stage 4b): one 64 px tile per item id, rendered from the same model the
world sprite uses (tools/art-pipeline/configs/armor_sets_v1.json ludo_items, a variant's base model stretched to its length_m).
Nothing here is painted or generated: three.js in headless Chromium (render_glb_icon.js) + iconize.py. 0 Ludo credits, no Blender.
Metal is left neutral grey and wood warm brown so src/mattint.js can tint the tile in any material (docs/art/EQUIPMENT_MATERIAL_MASKS.md).

    npm i --prefix /tmp/glbicon three@0.160.0
    THREE_DIR=/tmp/glbicon/node_modules/three python3 tools/art-pipeline/icons/make_weapon_icons.py [--out assets/backpack-icons/v1.0.4/icons_64] [id ...]
"""
import json, os, subprocess, sys, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ITEMS = json.load(open(os.path.join(ROOT, 'tools/art-pipeline/configs/armor_sets_v1.json')))['ludo_items']
# game item id -> ludo_items key (mirrors hero3d_v1.json "weapons"), icon tilt in degrees (negative = head to the upper right), spin in degrees
W = {'axe': 'axe', 'bardiche': 'bardiche', 'blackstaff': 'black_staff', 'boneharvester': 'bone_harvester', 'broadsword': 'broadsword',
     'butcherknife': 'butcher_knife', 'cleaver': 'cleaver', 'club': 'club', 'compositebow': 'composite_bow', 'crook': 'crook', 'crescentblade': 'crescent_blade',
     'cutlass': 'cutlass', 'doubleaxe': 'double_axe', 'doublestaff': 'double_staff', 'executionersaxe': 'executioner_axe',
     'gnarledstaff': 'gnarled_staff', 'hammerpick': 'hammer_pick', 'katana': 'katana', 'lance': 'lance', 'largebattleaxe': 'large_battle_axe',
     'maul': 'maul', 'pike': 'pike', 'quarterstaff': 'quarterstaff', 'repeatingcrossbow': 'repeating_crossbow', 'sai': 'sai', 'scepter': 'scepter',
     'scimitar': 'scimitar', 'scythe': 'scythe', 'shortspear': 'short_spear', 'tetsubo': 'tetsubo', 'twohandedaxe': 'two_handed_axe',
     'vikingsword': 'northern_sword', 'warfork': 'war_fork'}
TILT = {'default': -42, 'bow': -20, 'crossbow': 0}
THIN = {'blackstaff', 'doublestaff', 'quarterstaff', 'pike', 'lance', 'shortspear', 'warfork', 'scythe', 'bardiche', 'gnarledstaff'}  # long poles: widened 2x so they read at 64 px
OVERRIDE = {'repeatingcrossbow': {'tilt': -28, 'spin': 90}, 'compositebow': {'tilt': -25}, 'blackstaff': {'exposure': 2.4}, 'katana': {'exposure': 2.3},
            'broadsword': {'exposure': 2.2}, 'vikingsword': {'exposure': 2.0}, 'butcherknife': {'exposure': 2.0}, 'cleaver': {'exposure': 2.2},
            'sai': {'exposure': 2.0}, 'gnarledstaff': {'thick': 1.0, 'exposure': 1.3}, 'pike': {'thick': 1.6, 'exposure': 1.2},
            'lance': {'thick': 1.6, 'exposure': 1.2}, 'shortspear': {'thick': 1.4, 'exposure': 1.2}, 'warfork': {'thick': 1.4, 'exposure': 1.2},
            'bardiche': {'thick': 1.6, 'exposure': 1.2}, 'crook': {'thick': 1.6, 'exposure': 1.2}}  # id -> {'tilt':, 'spin':, 'stretch':} hand tuning after looking at the contact sheet
def resolve(key):
    d = ITEMS[key]; base, stretch = d, 1.0
    if 'glb' not in d:
        base = ITEMS[d['base']]; stretch = d.get('length_m', base.get('length_m', 1)) / base.get('length_m', 1)
    return base['glb'], stretch, d.get('spin_deg', base.get('spin_deg', 45))
def main():
    a = sys.argv[1:]; out = 'assets/backpack-icons/v1.0.4/icons_64'
    if '--out' in a: i = a.index('--out'); out = a[i + 1]; del a[i:i + 2]
    os.makedirs(out, exist_ok=True); tmp = tempfile.mkdtemp()
    for wid in (a or sorted(W)):
        glb, stretch, spin = resolve(W[wid]); o = OVERRIDE.get(wid, {})
        tilt = o.get('tilt', TILT['bow'] if wid.endswith('bow') else TILT['crossbow'] if 'crossbow' in wid else TILT['default'])
        q = 'tilt=%s&spin=%s&stretch=%s&thick=%s&exposure=%s' % (tilt, o.get('spin', spin) * 3.14159265 / 180, o.get('stretch', stretch), o.get('thick', 2.0 if wid in THIN else 1.0), o.get('exposure', 1.5))
        big = os.path.join(tmp, wid + '.png')
        subprocess.check_call(['node', os.path.join(ROOT, 'tools/art-pipeline/icons/render_glb_icon.js'), os.path.join(ROOT, glb), big, q])
        subprocess.check_call([sys.executable, os.path.join(ROOT, 'tools/art-pipeline/icons/iconize.py'), big, os.path.join(out, wid + '.png')])
main()
