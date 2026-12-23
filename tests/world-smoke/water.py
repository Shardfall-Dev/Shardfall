# Moving water (src/water.js) in the built game: it draws over the sea and nowhere else, the next stretch of coast is made ahead in small
# slices, Reduced effects takes the lighter version, and without WebGL (or with ?water=old) the painted still shore is back.
# usage: python3 tests/world-smoke/water.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.requestAnimationFrame = () => 0;"
NOGL = "const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return /webgl/.test(k) ? null : gc.call(this, k, o); };"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
# at(x, y, n): stand there and draw n frames; sum(): a fingerprint of the water picture and how much of it is painted
JS = """window.at = (x, y, n) => { const S = __SF; S.P.x = x + .5; S.P.y = y + .5; for (let i = 0; i < n; i++) S.render(); };
window.sum = () => { const c = __WTR.c, k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const g = k.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, k.width, k.height).data; let h = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3]) n++; h = (h * 31 + d[i] + d[i + 3]) >>> 0; } return [h, n, k.width]; }; 0;"""
BEACH = (102, 443)
def page(b, q='', init=''):
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD + init); pg.goto('file://' + f + q); pg.wait_for_timeout(500); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300); pg.evaluate(JS); return pg, errs
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--enable-unsafe-swiftshader']); pg, errs = page(b)
  pg.evaluate("at(%d, %d, 60)" % BEACH)
  r = pg.evaluate("() => { const a = sum(); __SF.update(.4); __SF.render(); return { on: __WTR.on, any: __WTR.any, a, b: sum() }; }")
  check(r['on'] and r['any'] and r['a'][1] > 1000, 'the surf is drawn on the beach', r); check(r['a'][0] != r['b'][0], 'and it moves', r)
  r = pg.evaluate("() => { const n = __WTR.draws; for (let i = 0; i < 20; i++) __SF.render(); return __WTR.draws - n; }"); check(r == 0, 'standing still between two steps draws nothing anew', r)
  # walk 60 tiles along the coast: whatever is on the screen is always covered by a finished map
  r = pg.evaluate("""() => { const W = __WTR, f0 = W.fields; let bare = 0, steps = 0; for (let y = 443; y > 383; y -= .1) { at(102, y - .5, 1); steps++; const S = __SF, k = 11; if (!W.cls || 102 - k < W.x0 || 102 + k > W.x0 + W.N || y - k < W.y0 || y + k > W.y0 + W.N) bare++; } return { bare, steps, made: W.fields - f0 }; }""")
  check(r['bare'] == 0 and r['made'] >= 1, 'a walk along the coast never outruns the map ahead', r)
  r = pg.evaluate("() => { at(102, 443, 60); const f0 = __WTR.fields; __SF.tSet(110, 430, __SF.tAt(110, 430)); for (let i = 0; i < 60; i++) __SF.render(); return __WTR.fields - f0; }") if pg.evaluate("!!(__SF.tSet && __SF.tAt)") else 0
  check(r == 0, 'a tile changed inland does not remake the shore', r)
  r = pg.evaluate("() => { const w = sum()[2]; __SF.SETTINGS.fx = 'reduced'; __SF.render(); const l = sum()[2]; __SF.SETTINGS.fx = 'full'; __SF.render(); return [w, l]; }"); check(r[1] < r[0] * .55, 'Reduced effects draws a quarter of the pixels', r)
  r = pg.evaluate("() => { const g = __WTR.c.getContext('webgl'), x = g.getExtension('WEBGL_lose_context'); x.loseContext(); return new Promise(d => setTimeout(() => { const off = !__WTR.on; at(102, 443, 2); x.restoreContext(); setTimeout(() => { at(102, 443, 60); d([off, __WTR.on, sum()[1]]); }, 200); }, 200)); }")
  check(r[0] and r[1] and r[2] > 1000, 'a lost graphics context falls back to the still shore and comes back', r)
  check(not errs, 'no errors', errs[:3]); pg.close()
  for q, init, n in (('?water=old', '', '?water=old'), ('', NOGL, 'no WebGL')):
    pg, errs = page(b, q, init); r = pg.evaluate("() => { at(102, 443, 5); return [__WTR.on, __WTR.draws]; }"); check(r == [False, 0] and not errs, n + ': the painted still shore, no errors', [r, errs[:3]]); pg.close()
  b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
