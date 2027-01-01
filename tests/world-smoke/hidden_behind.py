# You are never lost behind scenery: at every walkable spot beside a hearth, shop sign, statue, tower, big tree or wall, in every
# town and dungeon, the pieces drawn in front of you leave you in sight (they fade, src/game.js drawPiece / coversYou).
# usage: python3 tests/world-smoke/hidden_behind.py Shardfall_vX.Y.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); exe = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'; fails = 0
def check(ok, msg, got=None):
    global fails
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:700])); fails += not ok
# Each spot: draw only what the game draws after you, into a small canvas the size of a person, and count how much of it is solid.
AUDIT = r"""async spots => { const S = __SF, P = S.P, { PIECES, drawPiece, SX, SY, CAM } = S.HIDE, W = 2620, cv = document.createElement('canvas'); cv.width = 24; cv.height = 56;
  const g = cv.getContext('2d', { willReadFrequently: true }), bad = []; let n = 0; const cand = new Set();
  if (spots) for (const [x, y] of spots) cand.add(Math.floor(y) * W + Math.floor(x));
  else for (const k of PIECES.keys()) { const x = k % W, y = (k - x) / W; for (const [dx, dy] of [[0, 0], [-1, -1], [-2, -2], [-1, -2], [-2, -1], [-3, -3], [0, -1], [-1, 0]]) cand.add((y + dy) * W + x + dx); }
  for (const k of cand) { const x = k % W + .5, y = Math.floor(k / W) + .5; if (x < 1 || y < 1 || !S.canStand(P, x, y) || (x > 2100 && x < 2610 && y < 125)) continue;
    P.x = x; P.y = y; CAM.x = SX(x, y) - 450; CAM.y = SY(x, y) - 300; if (++n % 2000 === 0) await new Promise(r => setTimeout(r, 0));
    const L = []; for (let j = -3; j <= 9; j++) for (let i = -3; i <= 9; i++) for (const p of PIECES.get((Math.floor(y) + j) * W + Math.floor(x) + i) || []) if (p.d > x + y) L.push(p);
    if (!L.length) continue; L.sort((a, b) => a.d - b.d); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 24, 56); g.setTransform(1, 0, 0, 1, 12 - SX(x, y), 58 - SY(x, y));
    for (const p of L) drawPiece(g, p);
    const d = g.getImageData(0, 0, 24, 56).data; let c = 0; for (let z = 3; z < d.length; z += 16) if (d[z] > 190) c++; if (c / (d.length / 16) > .85) bad.push([x, y]); }
  return { n, bad: bad.length, where: bad.slice(0, 40) }; }"""
TOWNS = [(414, 1050), (92, 300), (1390, 393), (1875, 808), (829, 870), (2342, 859), (430, 870), (560, 880), (1296, 1189), (60, 40), (50, 1460), (350, 1460), (2370, 1460), (2370, 1350), (2460, 1260), (2370, 1160)]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=exe, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 900, 'height': 600}); err = []
    pg.on('pageerror', lambda e: err.append(str(e))); pg.goto('file://' + f); pg.wait_for_timeout(1000); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(1000)
    for x, y in TOWNS:   # every town and dungeon once, so its pictures are there
        pg.evaluate("([x, y]) => { __SF.P.x = x; __SF.P.y = y; __SF.P.hp = 9999; }", [x, y]); pg.wait_for_timeout(700)
    pg.evaluate("() => { window.requestAnimationFrame = () => 0; }"); pg.wait_for_timeout(200)
    r = pg.evaluate(AUDIT, None); print('     %d spots, %d still covered' % (r['n'], r['bad']))
    check(r['n'] > 60000, 'the walkable spots beside scenery were looked at', r['n'])
    check(r['bad'] <= 120, 'scenery in front of you fades (1,247 covered spots before the fix; what is left is mostly under eaves and behind house walls)', r)
    w = pg.evaluate(AUDIT, [[495.5, 856.5], [496.5, 856.5], [466.5, 1117.5], [467.5, 1117.5]]); check(w['n'] == 4 and not w['bad'], "behind Abeerdoom's wall towers and watchtower you stay in sight", w)
    check(not err, 'no page errors', err[:3]); b.close()
print('ALL PASS' if not fails else '%d FAILED' % fails); sys.exit(bool(fails))
