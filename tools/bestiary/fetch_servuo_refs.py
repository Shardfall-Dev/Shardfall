#!/usr/bin/env python3
"""Record community-reference creature facts from the ServUO emulator (Bestiary 2.0).

ServUO is a COMMUNITY emulator, not official UO. Its creature scripts approximate the
current live (post-AOS) game, so values are labelled `community:servuo` and are never
copied into the catalogue as official. Only gameplay facts are extracted (numbers, flags,
loot pack names); no code or text is stored.

Usage:  python3 -I tools/bestiary/fetch_servuo_refs.py CLASS [CLASS ...] > out.json
        (or with --classes-file FILE, one class name per whitespace-separated token)
Network: raw.githubusercontent.com only.
"""
import json, re, sys, urllib.request, datetime

BASE = 'https://raw.githubusercontent.com/ServUO/ServUO/master/Scripts/Mobiles/Normal/{}.cs'
NUM = r'-?\d+(?:\.\d+)?'


def rng(m):
    a = [float(x) if '.' in x else int(x) for x in m]
    return a if len(a) > 1 else a[0]


def parse(src):
    f = {}
    g = lambda pat: re.search(pat, src)
    m = g(r'base\(\s*AIType\.(\w+)\s*,\s*FightMode\.(\w+)\s*,\s*(\d+)\s*,\s*(\d+)')
    if m:
        f['ai'], f['fightMode'], f['perception'], f['fightRange'] = m.group(1), m.group(2), int(m.group(3)), int(m.group(4))
    m = g(r'Name\s*=\s*"([^"]+)"')
    if m: f['name'] = m.group(1)
    m = g(r'CorpseName\("([^"]+)"\)')
    if m: f['corpse'] = m.group(1)
    m = g(r'Body\s*=\s*(\w+)')
    if m: f['body'] = m.group(1)
    for key, fn in (('str', 'SetStr'), ('dex', 'SetDex'), ('int', 'SetInt'), ('hits', 'SetHits'), ('stam', 'SetStam'), ('mana', 'SetMana'), ('damage', 'SetDamage')):
        m = g(fn + r'\(\s*(' + NUM + r')\s*(?:,\s*(' + NUM + r'))?\s*\)')
        if m: f[key] = rng([x for x in m.groups() if x is not None])
    dt = re.findall(r'SetDamageType\(\s*ResistanceType\.(\w+)\s*,\s*(\d+)\s*\)', src)
    if dt: f['damageType'] = {k.lower(): int(v) for k, v in dt}
    rs = re.findall(r'SetResistance\(\s*ResistanceType\.(\w+)\s*,\s*(\d+)\s*(?:,\s*(\d+))?\s*\)', src)
    if rs: f['resist_aos'] = {k.lower(): rng([a for a in (lo, hi) if a]) for k, lo, hi in rs}
    sk = re.findall(r'SetSkill\(\s*SkillName\.(\w+)\s*,\s*(' + NUM + r')\s*(?:,\s*(' + NUM + r'))?\s*\)', src)
    if sk: f['skills'] = {k: rng([a for a in (lo, hi) if a]) for k, lo, hi in sk}
    for key, pat in (('fame', r'Fame\s*=\s*(-?\d+)'), ('karma', r'Karma\s*=\s*(-?\d+)'), ('virtualArmor', r'VirtualArmor\s*=\s*(\d+)'),
                     ('controlSlots', r'ControlSlots\s*=\s*(\d+)'), ('minTameSkill', r'MinTameSkill\s*=\s*(' + NUM + ')'),
                     ('meat', r'int Meat\s*=>\s*(\d+)'), ('hides', r'int Hides\s*=>\s*(\d+)'), ('scales', r'int Scales\s*=>\s*(\d+)'),
                     ('feathers', r'int Feathers\s*=>\s*(\d+)'), ('wool', r'int Wool\s*=>\s*(\d+)'), ('treasureMapLevel', r'TreasureMapLevel\s*=>\s*(\d+)')):
        m = g(pat)
        if m: f[key] = float(m.group(1)) if '.' in m.group(1) else int(m.group(1))
    if g(r'Tamable\s*=\s*true'): f['tamable'] = True
    for key, pat in (('hideType', r'HideType HideType\s*=>\s*HideType\.(\w+)'), ('scaleType', r'ScaleType ScaleType\s*=>\s*ScaleType\.(\w+)'),
                     ('food', r'FoodType FavoriteFood\s*=>\s*([^;]+);'), ('packInstinct', r'PackInstinct PackInstinct\s*=>\s*([^;]+);'),
                     ('poisonImmune', r'Poison PoisonImmune\s*=>\s*Poison\.(\w+)'), ('hitPoison', r'Poison HitPoison\s*=>\s*Poison\.(\w+)'),
                     ('tribe', r'TribeType Tribe\s*=>\s*TribeType\.(\w+)'), ('speech', r'InhumanSpeech SpeechType\s*=>\s*InhumanSpeech\.(\w+)')):
        m = g(pat)
        if m: f[key] = re.sub(r'\s+', ' ', m.group(1)).replace('FoodType.', '').replace('PackInstinct.', '').strip()
    for flag in ('BardImmune', 'Unprovokable', 'Uncalmable', 'CanFly', 'CanRummageCorpses', 'AutoDispel', 'BleedImmune', 'AlwaysMurderer', 'CanDestroyObstacles', 'ReacquireOnMovement'):
        if re.search(r'bool ' + flag + r'\s*=>\s*true', src): f.setdefault('flags', []).append(flag)
    lp = re.findall(r'AddLoot\(\s*LootPack\.(\w+)\s*(?:,\s*(\d+))?\s*\)', src)
    if lp: f['lootPacks'] = [p + ('x' + n if n else '') for p, n in lp]
    items = re.findall(r'LootPack\.LootItem<(\w+)>\(\s*(' + NUM + r')?', src) + [(x, None) for x in re.findall(r'PackItem\(\s*new\s+(\w+)\(', src)]
    if items: f['lootItems'] = [i + ('@' + c + '%' if c else '') for i, c in items]
    ab = re.findall(r'WeaponAbility\.(\w+)', src)
    if ab: f['weaponAbilities'] = sorted(set(ab))
    sab = re.findall(r'SpecialAbility\.(\w+)|AreaEffect\.(\w+)', src)
    if sab: f['specialAbilities'] = sorted(set(a or b for a, b in sab))
    if 'HasBreath' in src and re.search(r'HasBreath\s*=>\s*true', src): f['breath'] = True
    if 'Core.AOS' in src or 'Core.ML' in src or 'Core.SA' in src: f['eraConditional'] = True
    return f


def main(argv):
    names = []
    if argv[:1] == ['--classes-file']:
        for line in open(argv[1]):
            names += line.split(':', 1)[-1].split()
    else:
        names = argv
    out = {'_source': {'label': 'community:servuo', 'official': False, 'url': BASE.format('<Class>'),
                       'accessed': datetime.date.today().isoformat(),
                       'note': 'Community emulator scripts approximating current (post-AOS) UO. Not official; not T2A-era.'},
           'creatures': {}, 'missing': []}
    seen = set()
    for n in names:
        if n in seen: continue
        seen.add(n)
        try:
            src = urllib.request.urlopen(BASE.format(n), timeout=20).read().decode('utf-8', 'replace')
        except Exception:
            out['missing'].append(n); continue
        out['creatures'][n] = parse(src)
    json.dump(out, sys.stdout, indent=1, sort_keys=True)


if __name__ == '__main__':
    main(sys.argv[1:])
