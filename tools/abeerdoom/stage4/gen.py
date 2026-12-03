# usage: python3 tools/abeerdoom/stage4/gen.py <probe-build.html> <out slots.json>
# The probe build is the game build with `window.__DBG = () => ({...})` added at the top of townDecor() (see README in this folder).
import sys, json, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); zones = json.load(open(os.path.join(here, 'zones.json')))
js = open(os.path.join(here, 'gen.js')).read()
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
  errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + os.path.abspath(sys.argv[1])); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Mapper', 'template': 'swordsman', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
  R = pg.evaluate('(' + js + ')', [[z[0], z[1]] for z in zones])
  json.dump(R['out'], open(sys.argv[2], 'w'), indent=0); print('errors', errs[:3])
  print({k: len(v) for k, v in R['out'].items()}); print('fails', len(R['fails']))
  for f in R['fails']: print(' ', f)
  b.close()
