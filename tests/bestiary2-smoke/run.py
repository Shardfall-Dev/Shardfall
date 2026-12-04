# Bestiary 2.0 batch 1 browser smoke (needs Python Playwright + Chromium).
# usage: python3 tests/bestiary2-smoke/run.py Shardfall_v0.58.html [/path/to/chrome] [screenshot-dir]
# Checks, in the built game: the fourteen batch-1 creatures are derived from their bases (damage doubled exactly once, not
# bosses), have ecosystem profiles, sounds, valid loot/carving items and taming entries that match the official uo.com
# minimums; their recoloured sheets decode with the base's exact alpha; every one has a spawner in a known region (none in
# the starter slice); passive wildlife does not start fights; each fights, casters cast their spell, and each leaves a corpse.
# With a screenshot dir, saves an in-game lineup (each new creature beside its base) at native scale.
import sys, json, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.58.html')
chrome = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != '-' else '/usr/bin/google-chrome'   # falls back to Playwright's own Chromium if absent
shots = sys.argv[3] if len(sys.argv) > 3 else None
cat = {e['id']: e for e in json.load(open(os.path.join(root, 'docs/bestiary/catalogue.json')))['archetypes']}
fails = []
def check(name, ok, detail=''):
  print(('ok   ' if ok else 'FAIL ') + name + (('  ' + str(detail)) if detail and not ok else '')); ok or fails.append(name)
with sync_playwright() as p:
  kw = {'args': ['--no-sandbox']}
  if chrome and os.path.exists(chrome): kw['executable_path'] = chrome
  b = p.chromium.launch(**kw)
  errs = []; pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1200)
  out = pg.evaluate(open(os.path.join(here, 'scenario.js')).read())
  ids = list(out['defs'].keys())
  check('the 15 variants (the ghoul since v0.92) and the 14 own-art creatures (the alligator and giant serpent since Gilt Maw, the daemon since Wyrmhold) are all there', len(ids) == 29, ids)
  for id in ids:
    d = out['defs'][id]
    check(f'{id}: defined, doubled once, has a profile', d['has'] and d['x2'] == 1 and d['eco'], d)
    check(f'{id}: not a boss', not d['boss'])
    check(f'{id}: loot, carving and rare items exist', d['lootOk'] and d['skinOk'] and d['rareOk'], d['loot'])
    ref = cat[id]; off = ref.get('official')
    if off and d['cls'] == 'animal' or id == 'dread_spider':
      check(f'{id}: taming minimum is the official first-owner value', d['tame'] == off['tameMin'][0], (d['tame'], off['tameMin'][0]))
      check(f'{id}: has a diet for feeding', bool(d['diet']))
    if ref.get('community', {}).get('skills', {}).get('Magery'):
      check(f'{id}: casts (UO Magery) through the creature-spell path', bool(d['ranged2'] and d['ranged2']['magic']), d['ranged2'])
    a = out['art'][id]
    if a['kind'] == 'own':
      check(f'{id}: its own Ludo sheet (pack v1.3.0) loads and draws, with its own layout and colour variants', a['loaded'] and a['solid'] > 300 and a['layout'] and a['variants'] >= 2, a)
    elif a['kind'] == 'alias':
      check(f'{id}: shares {a["base"]}\'s Ludo sheet through BALIAS and draws it', a['loaded'] and a['solid'] > 300, a)
      if a['paint']: check(f'{id}: its own paint colour changes the base art ({a["paint"]})', a['shift'] > 8, a)
    elif a['kind'] == 'sheet':
      check(f'{id}: recoloured sheet decodes at the base size with the base alpha', a['loaded'] and a['w'] == a['bw'] and a['h'] == a['bh'] and a['alphaSame'] and a['rows'], a)
      check(f'{id}: recolour actually changes pixels', a.get('changed', 0) > 1000, a)
    else:
      check(f'{id}: procedural sprite draws', a['w'] > 0 and a['h'] > 0, a)
    s = out['spawners'].get(id)
    check(f'{id}: has at least one spawner', bool(s and s['n'] > 0), s)
    fi = out['fights'][id]
    if fi.get('timid'): check(f'{id}: timid, flees instead of fighting', out['passive'][id]['fled'] and not out['passive'][id]['attacked'], out['passive'][id])
    else: check(f'{id}: fights (two committed attacks)', fi.get('strikes', 0) >= 2, fi)
    if d['ranged2']: check(f'{id}: casts its spell at range', fi.get('r2', 0) >= 1, fi)
    if id in out['passive'] and not fi.get('timid'): check(f'{id}: passive, does not start a fight', not out['passive'][id]['attacked'], out['passive'][id])
    check(f'{id}: leaves a corpse with its type', out['kills'][id]['corpse'], out['kills'][id])
  check('every new spawner sits in a known region', out['regionsOk'])
  check('no new wild spawner in the starter slice', out['starterClean'])
  check('no page errors', not errs, errs[:3])
  print('wild regions by kind:', out['wildKinds'])
  print('spawners:', json.dumps(out['spawners']))
  print('derivation:'); [print('  ', json.dumps(r)) for r in out['log']]
  if shots:
    os.makedirs(shots, exist_ok=True)
    for which in ['variants', 'own']:
      pg.evaluate("w => window.__lineup(w)", which); pg.wait_for_timeout(1500)   # the Ludo sheets decode on first sight
      pg.evaluate('() => { const S = window.__SF; for (let i = 0; i < 25; i++) S.update(.02); S.render(); }'); pg.wait_for_timeout(2500)
      pg.evaluate('() => { const S = window.__SF; S.update(.02); S.render(); }'); pg.wait_for_timeout(300)
      pg.screenshot(path=os.path.join(shots, f'bestiary2_lineup_{which}_native.png'))
  b.close()
print(f"\n{len(fails)} FAILED" if fails else '\nall bestiary 2.0 batch 1 checks passed'); sys.exit(1 if fails else 0)
