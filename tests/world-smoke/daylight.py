# The light of the world as drawn (src/daylight.js, docs/art/DAYLIGHT.md) in the built game (Playwright + Chrome).
# Checks: Options → Light switches Full / Simple and is kept; the rules' light (lightNow, SIM.lightAt) is the same in both; at night
# a creature out in the dark, a lit street and a dungeon stand out from the ground at least as well as under Simple, in every Nights
# setting; night stays darker than day; house windows light at dusk and go out; lamps indoors do not shine through the roof; mist only
# in the morning and by damp places at night; a slow device sheds the extras by itself and a fast one keeps them.
# usage: python3 tests/world-smoke/daylight.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

# lightness (CIE L*) of the scene with and without six creatures, under Simple and Full; judged on the pixels the creatures cover
SEE = """async places => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), W = S.LB.width, H = S.LB.height, D = __DAYL, T = new Float32Array(256);
    for (let c = 0; c < 256; c++) { const v = c / 255; T[c] = v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }
    const grab = () => { const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let i = 0, j = 0; j < o.length; i += 4, j++) { const y = .2126 * T[d[i]] + .7152 * T[d[i + 1]] + .0722 * T[d[i + 2]]; o[j] = y > .008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; } return o; };
    const seen = {}, mons = S.ents.filter(e => e.kind === 'mon' && !e.gone && !e.hidden && !seen[e.type] && (seen[e.type] = 1)).slice(0, 6), at = [[2, 1], [-4, 2], [6, -3], [-6, -4], [8, 5], [1, 9]], out = [];
    for (const [n, x, y, hours] of places) { P.x = x; P.y = y; mons.forEach((m, i) => { m.x = x + at[i][0]; m.y = y + at[i][1]; }); let was = null, same = 0; for (let k = 0; k < 60 && same < 3; k++) { S.render(); const now = grab(); same = was && now.every((v, i) => Math.abs(v - was[i]) < .4) ? same + 1 : 0; was = now; await new Promise(r => setTimeout(r, 60)); }   // until the art has come and nothing moves
      if (same < 3) out.push({ n, moving: 1, simple: { creature: 1, detail: 1 }, full: { creature: 0, detail: 0 } });
      for (const h of hours) for (const nights of ['classic', 'dark', 'darkest']) { __WX.NIGHTS.mode = nights; S.WS.clock.setHour(S.GT, h); let mask = null; const row = { n, h, nights };
        for (const md of ['simple', 'full']) { D.force(md); S.render(); S.render(); const a = grab(); mons.forEach(m => m.hidden = true); S.render(); const b = grab(); mons.forEach(m => m.hidden = false);
          if (!mask) mask = a.map((v, i) => Math.abs(v - b[i]) > .4 ? 1 : 0); let s = 0, c = 0, e = 0; for (let i = 0; i < a.length; i++) { if (mask[i]) { s += Math.abs(a[i] - b[i]); c++; } if (i % W < W - 2) e += Math.abs(b[i] - b[i + 2]); }
          row[md] = { creature: s / Math.max(1, c), detail: e / a.length }; row['light_' + md] = S.lightNow().dark; }
        out.push(row); } }
    D.force(null); __WX.NIGHTS.mode = null; return out; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500); J = pg.evaluate
  J("() => { window.requestAnimationFrame = () => 0; for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }")   # only this test draws

  # Hearthwake's falling snow (18 December to 6 January) runs on the real clock, so a slow machine had more flakes in the picture, and those
  # caught under Simple were counted as creatures: the feast is off here
  J("() => __HW.setMode('off')")

  # 1. the setting
  check(J("() => __DAYL.mode()") == 'full', 'Light is Full unless changed')
  J("() => __SF.openPanel('menu')"); pg.wait_for_timeout(200)
  J("() => { const e = document.querySelector('[data-a=\"optlight\"][data-v=\"simple\"]'); if (e) e.click(); }"); pg.wait_for_timeout(200)
  r = J("() => ({ mode: __DAYL.mode(), saved: JSON.parse(localStorage.getItem('shardfall.settings') || '{}').light })")
  check(r['mode'] == 'simple' and r['saved'] == 'simple', 'Options → Light → Simple takes effect and is kept on this device', r)
  J("() => { const e = document.querySelector('[data-a=\"optlight\"][data-v=\"full\"]'); if (e) e.click(); __SF.closePanel && __SF.closePanel(); }")
  check(J("() => __DAYL.mode()") == 'full', 'and back to Full')

  # 2. nights are as easy to see in as under Simple, and the rules' light does not know the setting
  rows = J(SEE, [['street', 430, 945, [0]], ['wild', 700, 900, [0, 22]], ['Sunken Bell', 23.5, 40.5, [0]]])
  low = [r for r in rows if r['full']['creature'] < r['simple']['creature'] * .93 or r['full']['detail'] < r['simple']['detail'] * .93]
  check(not low, f'in the dark, creatures and ground stand out at least as well as under Simple ({len(rows)} scenes)', low)
  check(all(r['light_simple'] == r['light_full'] for r in rows), "the rules' light is the same under both settings")

  # 3. day, night, windows, roofs, mist
  r = J("""() => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), D = __DAYL, lum = h => { S.WS.clock.setHour(S.GT, h); S.render(); S.render(); const d = g.getImageData(0, 0, S.LB.width, S.LB.height).data; let s = 0; for (let i = 0; i < d.length; i += 4 * 31) s += d[i] + d[i + 1] + d[i + 2]; return s; };
      P.x = 430; P.y = 945; const day = lum(12), night = lum(0), dusk = lum(18.4); const wins = []; for (const a of S.PIECES.values()) for (const q of a) if (/^wall_.*_window_/.test(q.id) && q.grp && Math.hypot(q.x - 430, q.y - 945) < 60) wins.push(q);
      const lit = h => wins.filter(q => D.windowLit(q, h) > .5).length / wins.length; S.WS.clock.setHour(S.GT, 0); S.render();
      const ins = S.LIGHTS.filter(l => l._dlIn).length, seen = S.LIGHTS.filter(l => l._dlHead).length;
      return { day, night, dusk, n: wins.length, noon: lit(12), eve: lit(20.5), small: lit(2.5), dawn: lit(6.4), pane: !!D.paneOf(wins[0].id), ins, seen, mist: [3, 6.5, 12, 23].map(h => [D.mistLevel(h, .35), D.mistLevel(h, 1)]) }; }""")
  check(r['night'] < r['dusk'] < r['day'], 'day, dusk and night are still told apart', r)
  check(r['n'] > 20 and r['noon'] == 0 and r['eve'] > .75 and r['small'] < .25 and r['dawn'] > .3 and r['pane'], 'house windows: dark at noon, lit in the evening, mostly out in the small hours, lit again before breakfast', r)
  check(r['ins'] > 0 and r['seen'] > 0, 'lamps indoors are known (they stay under their roof), and lamp heads are found', r)
  check(r['mist'][1][0] > .2 and r['mist'][2] == [0, 0] and r['mist'][0][0] == 0 and r['mist'][3][1] > 0, 'mist in the morning, a little at night only where it is damp, none by day', r)

  # 3b. a furnished inn is warm at night when you stand in it, and every lamp glows where its flame is
  r = J("""() => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), D = __DAYL; P.x = 426; P.y = 877; S.WS.clock.setHour(S.GT, 23); S.render(); S.render();
      const red = () => { const x = S.LB.width / 2 | 0, y = S.LB.height / 2 | 0, d = g.getImageData(x - 90, y - 60, 180, 120).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; } return [Math.round(r / (d.length / 4)), Math.round(b / (d.length / 4))]; };
      const inn = red(), here = !!D.F.here; P.x = 437; P.y = 888; S.render(); S.render(); const out = red();
      P.x = 2348; P.y = 814; S.render(); S.render(); const lamps = S.LIGHTS.filter(l => l.up && Math.hypot(l.x - 2348, l.y - 814) < 8).map(l => l._dlHead && l._dlHead[2]);
      return { here, inn, out, lamps }; }""")
  check(r['here'] and r['inn'][0] > r['out'][0] * 1.4 and r['inn'][0] > r['inn'][1], 'inside a furnished inn at night the hearth and candles light the room', r)
  check(len(r['lamps']) == 4 and all(h == 70 for h in r['lamps']), 'the street lamps glow at the lantern, not at the foot', r)

  # 4. a slow device sheds the extras by itself; a fast one never does
  r = J("""() => { const D = __DAYL, run = (ms, s) => { for (let t = 0; t < s * 1000; t += ms) D.pace(ms); return D.G.off; }; D.force(null); const fast = run(16.7, 30), hitch = (D.pace(200), D.pace(180), run(16.7, 5)), slow1 = run(50, 5), slow2 = run(50, 8); D.force(null); return { fast, hitch, slow1, slow2, again: D.G.off }; }""")
  check(r == {'fast': 0, 'hitch': 0, 'slow1': 1, 'slow2': 2, 'again': 0}, 'at 60 fps nothing is shed, a hitch sheds nothing, at 20 fps first the mist and then the long shadows go', r)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
