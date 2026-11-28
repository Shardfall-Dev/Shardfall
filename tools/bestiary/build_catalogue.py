#!/usr/bin/env python3
"""Build the Bestiary 2.0 catalogue (docs/bestiary/catalogue.json) and its coverage report (docs/bestiary/COVERAGE.md).

Inputs (all in the repo, so the build is reproducible offline):
  tools/bestiary/catalogue_seed.txt                          hand-maintained archetype list (ids, rig family, era tag, Shardfall mapping, status)
  docs/bestiary/sources/uo-com_tameable-creatures_*.tsv      OFFICIAL: uo.com tameable creatures table (HP, damage, taming minimum)
  docs/bestiary/sources/servuo_creatures_*.json              COMMUNITY: ServUO emulator facts (tools/bestiary/fetch_servuo_refs.py)

Every value in the catalogue sits under exactly one provenance block:
  official  - from an official uo.com page (current live era, NOT T2A unless the page says so)
  community - from the ServUO emulator (approximates the current live game; never labelled official)
  shardfall - Shardfall's own mapping/balance (read from the game by tests, not stored here)
Unknown is omitted (never zero-filled). Conflicts between official and community values are listed, official wins.

Usage: python3 tools/bestiary/build_catalogue.py [--check]
"""
import csv, glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SEED = os.path.join(ROOT, 'tools/bestiary/catalogue_seed.txt')
OUT_JSON = os.path.join(ROOT, 'docs/bestiary/catalogue.json')
OUT_MD = os.path.join(ROOT, 'docs/bestiary/COVERAGE.md')
ERAS = ['classic', 't2a', 'uor', 'lbr', 'aos', 'se', 'ml', 'sa', 'hs', 'tol', 'shardfall']


def rng(s):
    s = s.strip().replace('–', '-').replace(' ', '')
    if not s: return None
    try:
        p = [float(x) if '.' in x else int(x) for x in s.split('-') if x != '']
    except ValueError:
        return s
    if s.startswith('-'): p[0] = -p[0]
    return p if len(p) > 1 else p[0]


def norm(v):
    """[6, 6] and 6 are the same range"""
    if isinstance(v, list) and len(v) == 2 and v[0] == v[1]: return v[0]
    return v


def load_official():
    path = sorted(glob.glob(os.path.join(ROOT, 'docs/bestiary/sources/uo-com_tameable-creatures_*.tsv')))[-1]
    rows = [l for l in open(path, encoding='utf-8') if not l.startswith('#')]
    out = {}
    for r in csv.DictReader(rows, delimiter='\t'):
        out[r['Name'].strip().lower()] = {
            'hits': rng(r['HitPoints']), 'damage': rng(r['Damage']),
            'tameMin': [float(r[k]) for k in ('Skill1st', 'Skill2nd', 'Skill3rd', 'Skill4th')],
            'source': 'uo.com tameable creatures (' + os.path.basename(path) + ')', 'name': r['Name'].strip()}
    return out, os.path.relpath(path, ROOT)


def load_community():
    path = sorted(glob.glob(os.path.join(ROOT, 'docs/bestiary/sources/servuo_creatures_*.json')))[-1]
    d = json.load(open(path, encoding='utf-8'))
    return d['creatures'], d['missing'], d['_source'], os.path.relpath(path, ROOT)


def load_seed():
    out = []
    for n, line in enumerate(open(SEED, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'): continue
        f = [x.strip() for x in line.split('|')]
        if len(f) != 8: raise SystemExit(f'seed line {n}: expected 8 fields, got {len(f)}')
        out.append(dict(zip(['id', 'ref', 'cls', 'category', 'anatomy', 'era', 'sf', 'status'], f)))
    return out


def build():
    official, off_path = load_official()
    community, missing, csrc, com_path = load_community()
    seed = load_seed()
    ids, problems, conflicts, entries = set(), [], [], []
    used_official, used_classes = set(), set()
    for s in seed:
        if s['id'] in ids: problems.append('duplicate id ' + s['id'])
        ids.add(s['id'])
        if s['era'] not in ERAS: problems.append(f"{s['id']}: unknown era {s['era']}")
        e = {'id': s['id'], 'ref': None if s['ref'] == '-' else s['ref'], 'category': s['category'], 'anatomy': s['anatomy'],
             'era': s['era'], 'eraBasis': 'shardfall original' if s['era'] == 'shardfall' else 'unverified', 'status': s['status'],
             'shardfall': [] if s['sf'] == '-' else s['sf'].split(',')}
        if e['ref']:
            o = official.get(e['ref'].lower())
            if o:
                used_official.add(e['ref'].lower())
                e['official'] = {k: o[k] for k in ('hits', 'damage', 'tameMin', 'source')}
        if s['cls'] != '-':
            c = community.get(s['cls'])
            if c is None:
                e['communityMissing'] = s['cls']
            else:
                used_classes.add(s['cls'])
                keep = ('str', 'dex', 'int', 'hits', 'stam', 'mana', 'damage', 'damageType', 'resist_aos', 'skills', 'fame', 'karma', 'virtualArmor',
                        'tamable', 'minTameSkill', 'controlSlots', 'food', 'packInstinct', 'meat', 'hides', 'hideType', 'scales', 'scaleType', 'feathers',
                        'wool', 'poisonImmune', 'hitPoison', 'lootPacks', 'lootItems', 'flags', 'ai', 'fightMode', 'perception', 'breath',
                        'weaponAbilities', 'specialAbilities', 'treasureMapLevel', 'tribe', 'corpse')
                e['community'] = dict({k: c[k] for k in keep if k in c}, source=csrc['label'] + ':' + s['cls'])
                if 'official' in e:  # official wins; record disagreements
                    for k_o, k_c in (('hits', 'hits'), ('damage', 'damage')):
                        if k_c in c and norm(e['official'][k_o]) != norm(c[k_c]):
                            conflicts.append((e['id'], k_o, e['official'][k_o], c[k_c]))
                    if 'minTameSkill' in c and abs(e['official']['tameMin'][0] - c['minTameSkill']) > .05:
                        conflicts.append((e['id'], 'tameMin', e['official']['tameMin'][0], c['minTameSkill']))
        entries.append(e)
    for e in entries:
        st = e['status']
        if st.startswith('alias:') and st[6:] not in ids: problems.append(f"{e['id']}: alias target {st[6:]} not catalogued")
    uncatalogued_official = sorted(o['name'] for k, o in official.items() if k not in used_official)
    cat = {'schema': 'shardfall.bestiary.catalogue/1',
           'note': 'Generated by tools/bestiary/build_catalogue.py. Do not edit by hand; edit catalogue_seed.txt or the source snapshots.',
           'sources': {'official': {'path': off_path, 'url': 'https://uo.com/wiki/ultima-online-wiki/skills/animal-taming/tameable-creatures/',
                                    'era': 'current live UO (not T2A)', 'accessed': '2026-11-28'},
                       'community': dict(csrc, path=com_path)},
           'eraWarning': 'Era tags are unverified team recollection until a source is attached (eraBasis).',
           'archetypes': entries,
           'conflicts': [{'id': a, 'field': b, 'official': c, 'community': d} for a, b, c, d in conflicts],
           'coverage': {'officialTameableNotCatalogued': uncatalogued_official, 'communityClassesNotFound': missing}}
    return cat, problems


def coverage_md(cat):
    A = cat['archetypes']
    by = lambda k: {}
    from collections import Counter
    st = Counter(('alias' if e['status'].startswith('alias') else 'gated' if e['status'].startswith('gated') else e['status']) for e in A)
    era = Counter(e['era'] for e in A)
    L = ['# Bestiary 2.0 — catalogue coverage', '',
         'Generated by `tools/bestiary/build_catalogue.py` from `tools/bestiary/catalogue_seed.txt` and the source snapshots in `docs/bestiary/sources/`. Do not edit by hand.', '',
         f"Archetypes catalogued: **{len(A)}** ({sum(1 for e in A if e['era']=='shardfall')} Shardfall originals).", '',
         '| status | count |', '|---|---|'] + [f'| {k} | {v} |' for k, v in sorted(st.items())] + ['',
         '| era tag (unverified) | count |', '|---|---|'] + [f'| {k} | {era[k]} |' for k in ERAS if era[k]] + ['',
         f"With official values (uo.com tameable table): **{sum(1 for e in A if 'official' in e)}**. With community values (ServUO): **{sum(1 for e in A if 'community' in e)}**. Neither: **{sum(1 for e in A if e['ref'] and 'official' not in e and 'community' not in e)}**.", '',
         '## Official tameable creatures not catalogued yet', '',
         'Every row of the official table that has no archetype here. Most are later-era creatures; they stay listed so the catalogue never claims completeness it does not have.', '',
         ', '.join(cat['coverage']['officialTameableNotCatalogued']) or '(none)', '',
         '## ServUO classes looked up but not found', '',
         ', '.join(cat['coverage']['communityClassesNotFound']) or '(none)', '',
         '## Official vs community conflicts (official wins)', '', '| id | field | official | community |', '|---|---|---|---|']
    L += [f"| {c['id']} | {c['field']} | {c['official']} | {c['community']} |" for c in cat['conflicts']] or ['| (none) | | | |']
    L += ['', '## Gaps that block an "official" claim', '',
          '- Official uo.com pages give HP, melee damage and taming minimums for tameable creatures only. Stats, skills, fame/karma, loot and barding difficulty for everything else are community values.',
          '- The official bardic page publishes no per-creature barding difficulty (it calls it "dynamically computed"), so none is recorded as official.',
          '- No source here is T2A-era. Era tags and any T2A-specific value need dated sources before they are called era-accurate.', '']
    return '\n'.join(L)


def main():
    cat, problems = build()
    if problems:
        print('\n'.join(problems)); sys.exit(1)
    j = json.dumps(cat, indent=1, sort_keys=False, ensure_ascii=False) + '\n'
    md = coverage_md(cat) + '\n'
    if '--check' in sys.argv:
        ok = open(OUT_JSON, encoding='utf-8').read() == j and open(OUT_MD, encoding='utf-8').read() == md
        print('catalogue up to date' if ok else 'catalogue is stale: run python3 tools/bestiary/build_catalogue.py'); sys.exit(0 if ok else 1)
    open(OUT_JSON, 'w', encoding='utf-8').write(j); open(OUT_MD, 'w', encoding='utf-8').write(md)
    print(f"wrote {len(cat['archetypes'])} archetypes, {len(cat['conflicts'])} conflicts")


if __name__ == '__main__':
    main()
