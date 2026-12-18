# Client frame-cost smoke (performance pass for the Steam Deck and phones): the cheap-drawing paths stay correct and stay cheap.
# Runs the built game over http in Chrome at the Steam Deck's 1280 x 800 and a phone's 844 x 390 (pixel ratio 3), in Abeerdoom.
#   · the ground cache (GCACHE in src/game.js) draws exactly the same picture as drawing every ground tile (?gcache=off path),
#     standing still, after walking far enough that the layer scrolls many times, and after a tile changes under it;
#     walking scrolls the layer and never redraws it whole;
#   · a frame in Abeerdoom stays under a draw-call budget (it was ~1,400 image draws before the ground cache);
#   · the night light map is drawn at half resolution and still darkens the scene;
#   · no page errors.
# Frame rates (unthrottled and with the CPU slowed 4x through DevTools) are printed for the record, never checked: they depend
# on the machine. The full before/after table and how it was taken: docs/qa/CLIENT_PERF_PASS.md.
# usage: python3 tests/perf/fps-smoke.py Shardfall_v0.278.html [/path/to/chrome]
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
path = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
class Quiet(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(path))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(path))
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

# performance.now is frozen while comparing, so the falling snow and anything else clocked by it draws the same twice
DIFF = """() => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), pn = performance.now.bind(performance); let fake = pn(); performance.now = () => fake;
  try {
    const grab = () => { S.render(); return g.getImageData(0, 0, S.LB.width, S.LB.height).data; };
    const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
    const both = () => { const a = grab(); S.GCACHE.on = false; const b = grab(); S.GCACHE.on = true; return cmp(a, b); };
    const out = {}, G = S.lifeTownGeo('abeerdoom'); P.x = G.center.x; P.y = G.center.y + 4; S.WS.clock.setHour(S.GT, 12);
    const NF = window.__NPC3D && __NPC3D.N3F; if (NF) for (let k = 0, w = -1; k < 400 && w !== NF.waits; k++) { w = NF.waits; S.render(); }   // people's figures are composed a few a frame after a teleport (src/npc3d.js): let them finish so both renders show the same people
    S.GCACHE.on = true; grab(); out.still = both(); const b0 = S.GCACHE.builds, s0 = S.GCACHE.scrolls;
    for (let k = 0; k < 90; k++) { P.x += .37; P.y -= .21; fake += 16; S.render(); }
    for (let k = 0; k < 90; k++) { P.x -= .55; P.y += .45; fake += 16; S.render(); }
    out.walked = both(); out.rebuilds = S.GCACHE.builds - b0; out.scrolls = S.GCACHE.scrolls - s0;
    const x = Math.floor(P.x) + 2, y = Math.floor(P.y) + 1, t0 = S.tAt(x, y); S.tSet(x, y, t0 === S.T.RD ? S.T.G : S.T.RD); out.tileChanged = both(); S.tSet(x, y, t0); out.tileBack = both();
    let n = 0; const od = g.drawImage; g.drawImage = function () { n++; return od.apply(this, arguments); }; S.render(); g.drawImage = od; out.draws = n;
    const lum = () => { const d = grab(); let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] + d[i + 1] + d[i + 2]; return s; };
    P.x = G.center.x; P.y = G.center.y + 4; const noon = lum(); S.WS.clock.setHour(S.GT, 0); const night = lum(); S.WS.clock.setHour(S.GT, 12); out.darker = night < noon * .8; out.lightQ = S.LIGHT_Q;
    return out;
  } finally { performance.now = pn; } }"""
FPS = """() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); })"""
SCREENS = [('deck', {'viewport': {'width': 1280, 'height': 800}, 'device_scale_factor': 1}),
           ('phone', {'viewport': {'width': 844, 'height': 390}, 'device_scale_factor': 3, 'is_mobile': True, 'has_touch': True})]
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for name, opts in SCREENS:
    ctx = b.new_context(**opts); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(2500)   # the 3D sheets load meanwhile
    r = pg.evaluate(DIFF)
    check(r['still'] == 0, f'{name}: the ground cache draws the same picture as drawing every tile', r)
    check(r['walked'] == 0 and r['scrolls'] >= 4 and r['rebuilds'] == 0, f"{name}: walking scrolls the layer ({r['scrolls']} scrolls, no full redraw) and the picture stays the same", r)
    check(r['tileChanged'] == 0 and r['tileBack'] == 0, f'{name}: a tile change under the cache shows at once', r)
    check(r['draws'] < 700, f"{name}: a frame in Abeerdoom takes {r['draws']} image draws (budget 700; ~1,400 before the ground cache)", r)
    check(r['darker'] and r['lightQ'] == 2, f'{name}: night still darkens the scene, light map at half resolution', r)
    cdp = ctx.new_cdp_session(pg); rates = {}
    for rate in (1, 4):
      cdp.send('Emulation.setCPUThrottlingRate', {'rate': rate}); pg.wait_for_timeout(300); rates[rate] = round(pg.evaluate(FPS), 1)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"info {name}: Abeerdoom {rates[1]} fps, CPU slowed 4x {rates[4]} fps (this machine; not checked)")
    check(not errs, f'{name}: no page errors', errs[:3])
    ctx.close()
  b.close()
print(fails and f'{fails} FAILED' or 'ALL PASS'); sys.exit(1 if fails else 0)
