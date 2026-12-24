# The royal castle (src/royalcastle.js) in the built game, beside the same world with ?castle=old: it only changes pictures. No collider, door
# or person moved; the new pieces are placed; walking into the hall and about the court raises no error, by day or night.
# usage: python3 tests/world-smoke/castle.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
JS = """() => { const S = __SF, [x0, y0, x1, y1] = S.AB_PLAN.castle.wall; let h = 0, n = 0;
  for (let y = y0 - 4; y < y1 + 4; y += .25) for (let x = x0 - 4; x < x1 + 12; x += .25) if (S.colBlocked(x + .1, y + .1, .18)) { h = (Math.imul(h, 31) + (y * 4 | 0) * 9973 + (x * 4 | 0)) >>> 0; n++; }
  const ids = [...new Set(S.ROYAL.put.map(p => p[0]))].sort();
  return { col: [h, n], doors: JSON.stringify(S.DOORS.map(d => [d.x, d.y, d.axis, d.side])), put: S.ROYAL.put.length, ids, people: JSON.stringify(S.ents.filter(e => e.kind === 'npc' && e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1).map(e => e.name).sort()) }; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); R = []
  for q in ('?castle=old', ''):
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + f + q); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(1000); R.append(pg.evaluate(JS))
    for x, y in ((313.5, 952), (313.5, 972), (384, 990), (268, 995)):
      for hour in (12, 23):
        pg.evaluate("([x, y, h]) => { const G = __SF; G.P.x = x; G.P.y = y; G.WS.clock.setHour(G.GT, h) }", [x, y, hour]); pg.wait_for_timeout(250)
    check(not errs, (q or 'the new castle') + ': no errors', errs[:3]); pg.close()
  a, n = R
  check(a['put'] == 0, '?castle=old leaves the castle as it was', a['put'])
  want = ['rk_dais', 'rk_porch', 'rk_stag', 'rk_standard', 'rk_turret', 'rk_brazier', 'rk_glass_n']
  check(n['put'] > 40 and all(k in n['ids'] for k in want), 'the royal pieces are placed', [n['put'], n['ids']])
  check(a['col'][1] > 0 and a['col'] == n['col'], 'no collider moved in or around the castle', [a['col'], n['col']])
  check(a['doors'] == n['doors'], 'doors are where they were')
  check(a['people'] == n['people'], 'the same people are in the castle', [a['people'], n['people']])
  b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
