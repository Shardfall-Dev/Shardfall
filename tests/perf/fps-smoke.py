# Client frame-cost smoke (performance pass for the Steam Deck and phones): the cheap-drawing paths stay correct and stay cheap.
# Runs the built game over http in Chrome at the Steam Deck's 1280 x 800 and a phone's 844 x 390 (pixel ratio 3), in Abeerdoom.
#   · walking paints the ground and settled snow ahead a small block at a time, never a whole strip in one frame (the phone stutter of 24 December);
#   · the ground cache (GCACHE in src/game.js) draws exactly the same picture as drawing every ground tile (?gcache=off path),
#     standing still, after walking far enough that the layer scrolls many times, and after a tile changes under it;
#     walking scrolls the layer and never redraws it whole;
#   · a frame in Abeerdoom stays under a draw-call budget (it was ~1,400 image draws before the ground cache);
#   · the night light map is drawn at half resolution and still darkens the scene;
#   · a dungeon's floor comes from the same cache with the same picture, in every dungeon, standing and after walking;
#   · the moving water is neither made nor copied where no water is in view, and still is on the shore;
#   · Detail (src/detail.js): a slow phone's screen canvas gets coarser step by step, the back buffer and the view never change, and
#     Full never steps.
#   · no page errors.
# Frame rates (unthrottled and with the CPU slowed 4x through DevTools) are printed for the record, never checked: they depend
# on the machine. The full before/after table and how it was taken: docs/qa/CLIENT_PERF_PASS.md.
# usage: python3 tests/perf/fps-smoke.py Shardfall_v0.278.html [/path/to/chrome]
import functools, http.server, json, os, subprocess, sys, threading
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
# walking paints the ground, and settled snow, a small piece at a time (docs/qa/PHONE_STUTTER.md). Counted in blocks, so the machine's speed does not matter
AHEAD = """() => { const S = __SF, P = S.P, G = S.GCACHE, X = __WXFX, G0 = S.lifeTownGeo('abeerdoom'), out = {}, wx = [X.snow, X.still], O = S.SETTINGS.weather;
  try { const cover = () => { const L = X.cover, c = document.createElement('canvas'); c.width = S.LB.width; c.height = S.LB.height; const g = c.getContext('2d', { willReadFrequently: true }); g.translate(-Math.floor(L.camX), -Math.floor(L.camY)); S.layCopy(L, g, L.camX, L.camY, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
    for (const [k, dx, dy, n] of [['walk', .1, 0, 200], ['slant', .07, .07, 160], ['gallop', -.3, .1, 90]]) { P.x = G0.center.x; P.y = G0.center.y + 4; X.snow = 1; for (let i = 0; i < 70; i++) { X.snow = 1; S.render(); }
      const b0 = G.builds, c0 = X.cover.builds, s0 = G.scrolls; let most = 0, snow = 0; for (let i = 0; i < n; i++) { P.x += dx; P.y += dy; X.snow = 1; S.render(); most = Math.max(most, G.last); snow = Math.max(snow, X.cover.last); }
      const a = cover(); X.cover.key = null; X.snow = 1; S.render(); const b = cover(); let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
      out[k] = { most, snow, ahead: G.scrolls - s0, builds: G.builds - b0, coverBuilds: X.cover.builds - 1 - c0, diff: d, all: G.cols * G.rows }; }
    return out; } finally { [X.snow, X.still] = wx; } }"""
DUNGEONS = """() => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), pn = performance.now.bind(performance), fake = pn(); performance.now = () => fake;
  try { const grab = () => { S.render(); return g.getImageData(0, 0, S.LB.width, S.LB.height).data; }, both = () => { grab(); const a = grab(); S.GCACHE.on = false; const b = grab(); S.GCACHE.on = true; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
    const out = {}; for (const L of S.LEVELS) { if (out[L.dg]) continue; let at = null; for (let y = L.y0 + 12; y < L.y0 + 84 && !at; y++) for (let x = L.x0 + 12; x < L.x0 + 84; x++) if (S.canStand(P, x + .5, y + .5) && S.canStand(P, x + 3.5, y + 2.5)) { at = [x + .5, y + .5]; break; } if (!at) continue;
      [P.x, P.y] = at; for (let k = 0; k < 6; k++) S.render(); const still = both(), b0 = S.GCACHE.builds, s0 = S.GCACHE.scrolls; for (let k = 0; k < 40; k++) { P.x += .3; P.y += .1; S.render(); } out[L.dg] = { still, walked: both(), rebuilds: S.GCACHE.builds - b0, scrolls: S.GCACHE.scrolls - s0, cached: !S.GCACHE.moves.has(L.id) }; }
    return out; } finally { performance.now = pn; } }"""
WATER = """() => { const S = __SF, P = S.P, g = S.LB.getContext('2d'); if (!__WTR.on) return { skip: true }; const od = g.drawImage; let n = 0; g.drawImage = function (im) { if (im === __WTR.c) n++; return od.apply(this, arguments); };
  try { const count = (x, y) => { P.x = x; P.y = y; for (let i = 0; i < 90; i++) S.render(); n = 0; const d = __WTR.draws; for (let i = 0; i < 6; i++) { S.skipGT(.3); S.render(); } return [n, __WTR.draws - d]; }; return { dry: count(1000, 700), shore: count(102.5, 443.5) }; } finally { g.drawImage = od; } }"""
DETAIL = """() => { const S = __SF, D = __DETL, c = document.getElementById('c'), view = () => [c.width, S.LB.width, S.LB.height, S.CAM.f], out = []; D.set('auto'); S.render(); out.push(view()); D.step(1); S.render(); out.push(view()); D.step(2); S.render(); out.push(view());
  D.set('full'); D.step(2); S.render(); out.push(view()); D.set('low'); S.render(); const low = [view(), __DAYL.G.off]; D.set('auto'); S.render(); return { out, low, back: view() }; }"""
FPS = """() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); })"""
# a computer (src/detail.js): frames are played to the judge with made-up times, so the machine's own speed does not matter
PC = """() => { const S = __SF, D = __DETL, L = D.DETL, A = D.PACE; let t = 1e7; const see = () => { S.render(); return [D.pc(), A.n, __DAYL.G.off, S.LB.width * S.LB.height]; };
  const play = (gap, ms) => { for (const end = t + ms; t < end;) { t += typeof gap === 'function' ? gap() : gap; D.skip(t); } }, start = m => { D.set(m); t += 999; D.skip(t); }; L.test = 1; const out = {}; let k = 0;
  start('auto'); out.first = see(); play(16.7, 9000); out.smooth = see(); play(() => ++k % 3 ? 6.9 : 13.9, 5000); out.uneven = see();
  start('auto'); out.steps = []; for (let i = 0; i < 6; i++) { play(33.4, 4300); out.steps.push(see()); } start('full'); play(50, 20000); out.full = see(); start('low'); out.low = see();
  start('auto'); out.back = see(); L.test = 0; return out; }"""
SCREENS = [('deck', {'viewport': {'width': 1280, 'height': 800}, 'device_scale_factor': 1}),
           ('laptop', {'viewport': {'width': 1707, 'height': 1067}, 'device_scale_factor': 1.5}),
           ('phone', {'viewport': {'width': 844, 'height': 390}, 'device_scale_factor': 3, 'is_mobile': True, 'has_touch': True})]
r = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pc-pace.test.js')], capture_output=True, text=True); check(r.returncode == 0, 'how frames are judged, and which chips are built in (pc-pace.test.js)', r.stdout[-600:] + r.stderr[-300:])
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--enable-unsafe-swiftshader'])
  for name, opts in SCREENS:
    ctx = b.new_context(**opts); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(2500)   # the 3D sheets load meanwhile
    r = pg.evaluate(DIFF)
    check(r['still'] == 0, f'{name}: the ground cache draws the same picture as drawing every tile', r)
    check(r['walked'] == 0 and r['scrolls'] >= 4 and r['rebuilds'] == 0, f"{name}: walking scrolls the layer ({r['scrolls']} scrolls, no full redraw) and the picture stays the same", r)
    if name != 'laptop':
      a = pg.evaluate(AHEAD); w, s, q = a['walk'], a['slant'], a['gallop']
      check(all(v['ahead'] > 5 and v['builds'] == 0 and v['coverBuilds'] == 0 for v in a.values()) and max(w['most'], s['most'], w['snow'], s['snow']) <= 2 and max(q['most'], q['snow']) <= 4,
        f"{name}: walking never paints much ground or snow in one frame (at most {max(w['most'], s['most'])} of {w['all']} blocks, {q['most']} at a gallop)", a)
      check(all(v['diff'] == 0 for v in a.values()), f'{name}: snow painted a piece at a time is the same picture as painted at once', a)
    check(r['tileChanged'] == 0 and r['tileBack'] == 0, f'{name}: a tile change under the cache shows at once', r)
    # the laptop's picture is four times the Deck's: the budget and "never the view" are for the other two (its own steps are checked below)
    if name != 'laptop': check(r['draws'] < 700, f"{name}: a frame in Abeerdoom takes {r['draws']} image draws (budget 700; ~1,400 before the ground cache)", r)
    check(r['darker'] and r['lightQ'] == 2, f'{name}: night still darkens the scene, light map at half resolution', r)
    d = pg.evaluate(DUNGEONS); check(len(d) >= 6 and all(v['still'] == 0 and v['walked'] == 0 and v['rebuilds'] == 0 and v['cached'] for v in d.values()), f'{name}: every dungeon floor comes from the cache with the same picture', d)
    w = pg.evaluate(WATER); check(w.get('skip') or (w['dry'] == [0, 0] and w['shore'][0] >= 6 and w['shore'][1] >= 5), f'{name}: water is drawn on the shore and costs nothing inland' + (' (no WebGL here: skipped)' if w.get('skip') else ''), w)
    t = pg.evaluate(DETAIL); o = t['out']; same = all(v[1:] == o[0][1:] for v in o + [t['low'][0], t['back']])
    if name != 'laptop': check(same and o[3] == o[0] == t['back'] and t['low'] == [o[2], 2] and ((o[0][0] > o[1][0] > o[2][0]) if name == 'phone' else o[0] == o[1] == o[2]), f'{name}: Detail lowers only the screen canvas ({o[0][0]}, {o[1][0]}, {o[2][0]} px wide), never the view', t)
    c = pg.evaluate(PC)
    if name == 'phone': check(c['steps'][-1][0] == 0 and c['uneven'][1] == 1, 'phone: the steps for computers leave a phone alone', c)
    else:
      check(c['smooth'] == c['first'] and c['first'][:3] == [0, 1, 0], f'{name}: a computer that keeps up is drawn in full', c)
      check(c['uneven'][:3] == [0, 2, 0], f'{name}: uneven frames on a 144 Hz screen: every second refresh, nothing taken away', c)
      big = c['first'][3] > 2.4e6; st = [s[:3] for s in c['steps']]
      check(st[:3] == [[1, 1, 0], [2, 1, 1], [3, 1, 2]] and st[-1][0] == (4 if big else 3) and (c['steps'][-1][3] < 2.4e6 if big else c['steps'][-1][3] == c['first'][3]), f"{name}: a slow computer gets calmer water, no mist, no long shadows{', then a closer picture' if big else ''}", c)
      check(c['full'] == c['first'] and c['low'][0] == 4 and c['back'] == c['first'], f"{name}: the player's own choice wins (Full never lowers anything, Low is there at once, Auto starts again)", c)
    cdp = ctx.new_cdp_session(pg); rates = {}
    for rate in (1, 4):
      cdp.send('Emulation.setCPUThrottlingRate', {'rate': rate}); pg.wait_for_timeout(300); rates[rate] = round(pg.evaluate(FPS), 1)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    print(f"info {name}: Abeerdoom {rates[1]} fps, CPU slowed 4x {rates[4]} fps (this machine; not checked)")
    check(not errs, f'{name}: no page errors', errs[:3])
    ctx.close()
  b.close()
print(fails and f'{fails} FAILED' or 'ALL PASS'); sys.exit(1 if fails else 0)
