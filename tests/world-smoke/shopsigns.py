# Hanging shop signs (owner, 2026-12-18): every shop building in every town carries one painted sign of its kind beside its door
# (genShopSigns, src/shopicons.js; art src/shopsign-art.js), the painting loads, and hovering or tapping a sign names the shop.
# usage: python3 tests/world-smoke/shopsigns.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--mute-audio'])
  pg = b.new_page(viewport={'width': 1400, 'height': 860}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(800)
  r = pg.evaluate("""() => { const L = __SIGNS.SIGN.list, shops = __SF.KBUILD.filter(B => shopKind(B.role));
    const kinds = [...new Set(shops.map(B => shopKind(B.role)))], art = kinds.filter(k => !__SIGNS.art[k]);
    const per = new Map(); for (const S of L) per.set(S.B, (per.get(S.B) || 0) + 1);
    const towns = {}; for (const B of shops) { const t = (B.role.split('_')[0]); towns[t] = towns[t] || [0, 0]; towns[t][0]++; if (per.get(B) === 1) towns[t][1]++; }
    return { shops: shops.length, signs: L.length, once: shops.filter(B => per.get(B) === 1).length, art, towns,
      wrong: L.filter(S => S.k !== shopKind(S.B.role) || S.name !== __SIGNS.names[S.k]).length } }""")
  check(r['shops'] > 60 and r['once'] == r['shops'] and r['signs'] == r['shops'], 'every shop in every town has exactly one sign', r)
  check(not r['art'], 'every shop kind has a painted sign', r['art'])
  check(r['wrong'] == 0, 'each sign shows the kind and name of its shop', r)
  # the paintings decode
  pg.wait_for_function("() => Object.keys(__SIGNS.art).every(k => signImg(k))", timeout=15000); check(True, 'all 24 sign paintings decode')
  # walk to a smith, hover its sign: the name shows; a tap names it too
  c = pg.evaluate("""() => { const S = __SIGNS.SIGN.list.find(s => s.k === 'anvil' && s.B.door.side === 'S'), P = __SF.P; P.x = S.B.door.x + .5; P.y = S.B.door.y + 2.5; __SF.update(.05); return true }""")
  pg.wait_for_timeout(700)
  xy = pg.evaluate("""() => { const P = __SF.P, S = __SIGNS.SIGN.list.filter(s => s.k === 'anvil').sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0], C = __SIGNS.cam();
    return [(S.bx + S.bw / 2 - C.x) / C.f, (S.by + S.bh / 2 - C.y) / C.f] }""")
  pg.mouse.move(xy[0], xy[1]); pg.wait_for_timeout(200)
  tip = pg.evaluate("() => { const t = document.getElementById('minitip'); return t && !t.hidden ? t.textContent : null }")
  check(tip == 'Smith', 'hovering a sign names the shop', tip)
  pg.mouse.move(5, 5); pg.wait_for_timeout(100)
  gone = pg.evaluate("() => { const t = document.getElementById('minitip'); return !t || t.hidden }"); check(gone, 'the name goes when the pointer leaves the sign')
  tap = pg.evaluate("""xy => { const C = __SIGNS.cam(); return signTap({ wx: xy[0] * C.f + C.x, wy: xy[1] * C.f + C.y }) }""", xy)
  check(tap, 'a tap on a sign names the shop (touch)')
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
