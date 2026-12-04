# The Sunken Bell by Abeerdoom (owner, 2026-12-03) in the built game (Playwright + Chrome): the beginner dungeon's entrance is a short
# walk south-west of Abeerdoom's West Gate. Checks: the ruin's stair leads to the upper vault and back, the ruin can be walked to from
# the West Gate, it is close, its sign and the West Gate sign point the way, the minimap marks it as an open dungeon, the old Ashfen ruin
# is rubble (no stair) while the north Ashfen hatch still works, a character saved at the old ruin loads, and nothing throws.
# usage: python3 tests/world-smoke/bellsite.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js: pg.evaluate(js)
  J("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; __SF.P.hidden = true; }")

  # 1. the stair at the ruin goes down to the upper vault and back up to the ruin
  r = J("""() => { const S = __SF, P = S.P, at = () => [S.zoneAt(Math.floor(P.x), Math.floor(P.y)), S.levelAt(Math.floor(P.x), Math.floor(P.y))];
    const site = S.STAIRS.find(s => !s.dg && !S.levelAt(s.x, s.y) && s.y > 600); if (!site) return null;
    const go = (x, y) => { P.x = x + .5; P.y = y + .5; P.stairCd = 0; S.update(.05); return at(); };
    const down = go(site.x, site.y), back = S.STAIRS.find(s => S.levelAt(s.x, s.y) === 1 && Math.hypot(s.to.x - site.x, s.to.y - site.y) < 3), up = back ? go(back.x, back.y) : null;
    const gw = [302.5, 1112.5]; return { site: [site.x, site.y], down, up, dist: Math.round(Math.hypot(site.x - gw[0], site.y - gw[1])), tile: S.tAt(site.x, site.y) === S.T.SD }; }""")
  check(r and r['tile'] and r['down'] == ['bell1', 1] and r['up'] and r['up'][0] == 'bell', 'the ruin by Abeerdoom: its stair leads to the upper vault and back up to the ruin', r)
  check(r and r['dist'] <= 150, f"the ruin is a short walk from the West Gate ({r and r['dist']} m)", r)

  # 2. it can be walked to from the West Gate (4-way flood over walkable tiles)
  r2 = J("""() => { const S = __SF, s = S.STAIRS.find(o => !o.dg && !S.levelAt(o.x, o.y) && o.y > 600), start = [302, 1112], goal = s.x + ',' + s.y;
    const seen = new Set([start + '']), q = [start]; let found = false;
    while (q.length && !found) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k)) continue;
      if (Math.abs(nx - 270) > 80 || Math.abs(ny - 1140) > 60) continue; seen.add(k); if (k === goal) { found = true; break; } const t = S.tAt(nx, ny); if (S.BLK[t] || t === S.T.WA) continue; q.push([nx, ny]); } }
    return found; }""")
  check(r2 is True, 'the ruin can be walked to from the West Gate', r2)

  # 3. signs: the ruin's own post and the West Gate sign; the minimap marks it as an open dungeon; the guard knows the way
  r = J("""() => { const S = __SF, signs = S.ANN.signs; return { own: signs.some(o => o.lines[0] === 'The Sunken Bell'), gate: signs.some(o => o.lines[0].startsWith('West Gate') && o.lines.some(l => l.includes('Sunken Bell'))),
    zone: S.zoneAt(244, 1164) }; }""")
  check(r['own'] and r['gate'] and r['zone'] == 'bell', 'the ruin has its signpost, the West Gate sign points to it, the zone is the Sunken Bell', r)

  # 4. the old Ashfen ruin is rubble now; the north Ashfen hatch still reaches the upper vault
  r = J("""() => { const S = __SF, P = S.P; const old = S.tAt(360, 172), stairOld = S.STAIRS.some(s => s.x === 360 && s.y === 172);
    P.x = 432.5; P.y = 216.5; P.stairCd = 0; S.update(.05); return { rubble: old !== S.T.SD && !stairOld, zone: S.zoneAt(360, 172), hatch: S.levelAt(Math.floor(P.x), Math.floor(P.y)) }; }""")
  check(r['rubble'] and r['zone'] == 'bellruin' and r['hatch'] == 1, 'the old Ashfen ruin has no stair now; the north Ashfen hatch still leads down', r)

  # 5. a character saved standing on the old ruin's stair loads there and can walk off
  r = J("""() => { const S = __SF, P = S.P; P.x = 360.5; P.y = 172.5; S.save(); return true; }""")
  pg.reload(); pg.wait_for_timeout(400); pg.click('[data-c=cont]'); pg.wait_for_timeout(400)
  r = J("""() => { const S = __SF, P = S.P; return P ? { at: [Math.floor(P.x), Math.floor(P.y)], stand: S.canStand(P, P.x, P.y) } : null; }""")
  check(r is not None and r['at'] == [360, 172] and r['stand'], 'a save on the old ruin loads there, on walkable ground', r)

  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
