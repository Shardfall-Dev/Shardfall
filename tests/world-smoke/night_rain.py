# SBX-13 atmosphere in the built game (Playwright + Chrome): dark nights and rain on campfires (docs/design/WEATHER_AND_DEEP_SEA.md).
# Checks: Options → Nights (Classic / Dark / Darkest) deepens only the drawn night (SIM.lightAt, the rules' light, is untouched);
# the patch round your own character falls off smoothly (no flat disc: the drawn ground brightens gradually towards you); a
# burning campfire is a light; kindling will not catch in the rain (none spent); rain puts a burning campfire out after DOUSE_S s
# and a short shower spares it; the rules are shared/weather.js's (the page and node agree).
# usage: python3 tests/world-smoke/night_rain.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os, subprocess
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

node = json.loads(subprocess.run(['node', '-e', f"const W=require('{root}/shared/weather.js'); console.log(JSON.stringify({{ d: W.DOUSE_S, wet: W.TOO_WET, out: W.DOUSED }}))"], capture_output=True, text=True).stdout)

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  def page(q=''):
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(400)
    pg.evaluate("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }")
    return pg, errs

  # 1. the night as drawn: Classic is the old overlay, Dark and Darkest deepen it; the rules' light is the same in every mode
  pg, errs = page(); J = pg.evaluate
  r = J("""() => { const W = __WX, out = {}; for (const m of ['classic', 'dark', 'darkest']) { W.NIGHTS.mode = m; const L = __SF.SIM.lightAt(1), D = __SF.SIM.lightAt(12), S = __SF.SIM.lightAt(18);
      out[m] = { night: W.nightLook(L).dark, day: W.nightLook(D).dark, dusk: W.nightLook(S).dark, rules: L.dark, eye: W.nightEye(false), sight: W.nightEye(true) }; } return out; }""")
  check(abs(r['classic']['night'] - r['classic']['rules']) < 1e-9 and r['classic']['night'] < r['dark']['night'] < r['darkest']['night'] <= .92,
        'Classic draws the old night; Dark and Darkest draw it deeper (never black)', r)
  check(all(r[m]['day'] == 0 for m in r) and all(r[m]['rules'] == r['classic']['rules'] for m in r), 'daylight is untouched, and the rules\' light is the same in every mode', r)
  check(r['dark']['dusk'] < r['dark']['night'], 'dusk stays lighter than night', r)
  check(all(r[m]['eye']['a'] < 1 for m in r) and r['dark']['sight']['r'] > r['dark']['eye']['r'], 'your own patch only thins the dark (Night Sight widens it)', r)
  J("() => { __WX.NIGHTS.mode = null; __SF.openPanel('menu'); }"); pg.wait_for_timeout(200)
  check(J("() => document.body.innerText.includes('Nights')"), 'Options lists Nights (Classic / Dark / Darkest)')
  J("() => { const e = document.querySelector('[data-a=\"optnight\"][data-v=\"darkest\"]'); if (e) e.click(); }"); pg.wait_for_timeout(200)
  r = J("() => ({ mode: __WX.nightMode(), saved: JSON.parse(localStorage.getItem('shardfall.settings') || '{}').nights })")
  check(r['mode'] == 'darkest' and r['saved'] == 'darkest', 'choosing Darkest takes effect and is kept on this device', r)
  J("() => __SF.closePanel && __SF.closePanel()")

  # 2. no flat disc round you at night: the overlay's darkness rises smoothly from your feet outwards (sampled on the light canvas)
  r = J("""() => { const S = __SF; __WX.NIGHTS.mode = 'dark'; S.WS.clock.setHour(S.GT, 1); S.render();
      return { ok: typeof __SF.lightNow === 'function', dark: __WX.nightLook(S.lightNow()).dark }; }""")
  check(r['ok'] and r['dark'] > .7, 'at 01:00 the Dark night is drawn deep', r)
  prof = J("""() => { const S = __SF, P = S.P; let at = null;
      for (let k = 0; k < 4000 && !at; k++) { const x = 700 + (k % 60) * 5, y = 600 + Math.floor(k / 60) * 5;
        if (S.canStand(P, x + .5, y + .5) && !S.levelAt(x, y) && !S.protAt(x, y) && !S.LIGHTS.some(l => Math.hypot(l.x - x, l.y - y) < 14) && !S.DOORS.some(d => Math.hypot(d.x - x, d.y - y) < 14)) at = [x + .5, y + .5]; }
      if (!at) return null; P.x = at[0]; P.y = at[1]; for (const e of S.ents) if (e !== P && Math.hypot(e.x - P.x, e.y - P.y) < 14) e.x += 40;
      const cv = document.querySelector('canvas'), g = cv.getContext('2d'), shot = h => { S.WS.clock.setHour(S.GT, h); S.render(); const q = S.screenOf(P), k = cv.width / cv.clientWidth, X = Math.round(q.x * k), Y = Math.round(q.y * k) - 30, out = [];
        for (let d = 0; d <= 240; d += 12) { const px = g.getImageData(Math.min(cv.width - 1, X + d), Math.max(0, Math.min(cv.height - 1, Y + Math.round(d / 2))), 1, 1).data; out.push(px[0] + px[1] + px[2] + 1); } return out; };
      const day = shot(12), night = shot(1); return night.map((v, i) => +(v / day[i]).toFixed(3)); }""")
  ok = bool(prof) and prof[2] > prof[-1] * 1.3 and max(prof[i + 1] - prof[i] for i in range(2, len(prof) - 1)) < .08 and max(prof[i] - prof[i + 1] for i in range(2, len(prof) - 1)) < .12
  check(ok, 'out in the dark wilds the night thins smoothly towards you: lighter near you, no step, no flat daylit disc', prof)

  # 3. a campfire: lit in the dry, it is a light; rain puts it out after DOUSE_S s; a short shower spares it
  r = J("""() => { const S = __SF, P = S.P; P.skills.camping.v = 1000; P.pack.items.push(S.SF.newItem('kindling', 3)); P.pack.ver++;
      __WX.WX.force = 'clear'; const n0 = S.CAMPS.length; S.campUse(); const c = S.CAMPS[S.CAMPS.length - 1];
      return { lit: S.CAMPS.length === n0 + 1, fp: c && S.tAt(c.st.x, c.st.y) === S.T.FP, station: !!c && S.STATIONS.includes(c.st) }; }""")
  check(r['lit'] and r['fp'] and r['station'], 'kindling catches in the dry: a fire pit and a cooking fire', r)
  r = J("""(D) => { const S = __SF, c = S.CAMPS[S.CAMPS.length - 1];
      __WX.WX.force = 'rain'; S.update(.05); S.skipGT(D - 6); S.update(.05); __WX.WX.force = 'clear'; S.update(.05);
      const spared = S.CAMPS.includes(c) && c.wetSince === null;
      __WX.WX.force = 'rain'; S.update(.05); S.skipGT(D + 1); S.update(.05);
      return { spared, gone: !S.CAMPS.includes(c), tile: S.tAt(c.st.x, c.st.y) === c.under, station: S.STATIONS.includes(c.st), said: S.LOG.slice(-6).map(l => l.t) }; }""", node['d'])
  check(r['spared'], 'a shower shorter than DOUSE_S spares the fire', r)
  check(r['gone'] and r['tile'] and not r['station'] and node['out'] in r['said'], 'steady rain puts the campfire out (pit and cooking fire gone, the log says so)', r)
  r = J("""() => { const S = __SF, P = S.P, k = S.SF.count(P.pack, 'kindling'), n = S.CAMPS.length; __WX.WX.force = 'rain'; S.campUse();
      return { kept: S.SF.count(P.pack, 'kindling') === k, none: S.CAMPS.length === n, said: S.LOG.slice(-2).map(l => l.t) }; }""")
  check(r['kept'] and r['none'] and node['wet'] in r['said'], 'in the rain the kindling will not catch, and none is spent', r)
  J("() => { __WX.WX.force = 'clear'; }")
  check(not errs, 'no page errors', errs[:5])
  pg.close(); b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
