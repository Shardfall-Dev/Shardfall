# Harbour pictures (src/harbour.js) in the built game: the Abeerdoom quay piers are dressed and a river bridge is not, the lanterns
# light only after dark, rowing boats make way for a ship, a ship under way leaves a wake, and none of it changes where anyone walks.
# usage: python3 tests/world-smoke/harbour.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script("window.requestAnimationFrame = () => 0;")
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  pg.evaluate("""window.hour = h => { const S = __SF; for (let i = 0; i < 8; i++) { const d = ((h - S.hourOfDay() + 36) % 24) - 12, a = S.hourOfDay(); S.skipGT(60); const rate = ((S.hourOfDay() - a + 24) % 24) / 60; S.skipGT(d / rate - 60); } };
    window.at = (x, y) => { const S = __SF; S.P.x = x; S.P.y = y; for (let i = 0; i < 3; i++) S.render(); return [...__HBR.chunk.values()].flat().filter(o => Math.hypot(o.x - x, o.y - y) < 16).reduce((n, o) => (n[o.kind] = (n[o.kind] || 0) + 1, n), {}); }; 0""")
  r = pg.evaluate("() => { hour(12); return { got: at(394.5, 1128.5), lit: __HBR.lit.length, walk: __SF.canStand({ kind: 'pc' }, 393.5, 1130.5) }; }")
  check(r['got'].get('lantern', 0) >= 2 and r['got'].get('net', 0) >= 1 and r['got'].get('flock', 0) >= 1, 'the quay pier has lanterns, nets and gulls', r)
  check(r['lit'] == 0, 'no lantern light by day', r); check(r['walk'], 'the pier is still walked as before', r)
  r = pg.evaluate("() => { hour(23); at(394.5, 1128.5); return __HBR.lit.length; }"); check(r >= 2, 'the lanterns light after dark', r)
  r = pg.evaluate("() => at(1290.5, 1090.5)"); check(not r, 'a bridge is not dressed as a pier', r)
  r = pg.evaluate("""() => { hour(12); const S = __SF, V = __SHIPS.V; V.list = [__SHIPS.S.clean({ id: 't', kind: 'caravel', x: 470.5, y: 1160.5, f: 1, anchor: false, planks: [false, false], locked: true, keyId: 'k', name: 'Gull', owner: 'Tess', used: 0, hold: [] })];
    const s = V.list[0]; S.P.x = s.x; S.P.y = s.y; for (let i = 0; i < 90; i++) { s.x += .06; S.P.x = s.x; S.skipGT(1 / 30); S.render(); } const n = s._hw.trail.length, v = s._hw.v; s.x += 40; S.P.x = s.x; S.render(); return { n, v, after: s._hw.trail.length }; }""")
  check(r['n'] > 5 and r['v'] > 1, 'a ship under way leaves a wake', r); check(r['after'] == 0, 'a jump drops the old wake', r)
  check(not errs, 'no errors', errs[:3]); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
