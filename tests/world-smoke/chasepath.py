# A chase goes round a fence or a wall, and gives up a quarry it cannot reach (2026-12-14, owner: "pathfinding in general must be
# bugged", a dock rat pressed against Abeerdoom's cemetery fence). A creature chases straight while the way is clear, as before; with a
# fence between it and its quarry it follows the navigator round (out of the gate), and a quarry it cannot reach within the search
# box it gives up and goes home instead of pressing against the fence. Before the fix it stood against the fence for as long as it
# could see you.
# usage: python3 tests/world-smoke/chasepath.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.310.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
J = lambda pg, js, a=None: pg.evaluate(js, a)
HELP = """() => { const S = __SF; window.__T = {
  clear() { for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e); },
  put(type, x, y, o) { const d = S.MON[type]; return S.addEnt(Object.assign({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x, y }, sect: 0, ward: 0, fedAt: -1e9 }, o || {})); },
  place(x, y) { const P = S.P; P.x = x; P.y = y; P.hidden = false; P.ghost = false; P.stepBudget = 1e9; P.speed = 0; P.armed = false; P.sel = null; P.hp = 9999; },
  fence(x, y) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (S.tAt(Math.floor(x) + dx, Math.floor(y) + dy) === S.T.FN) return true; return false; },
  /* chase for sec seconds, the player standing still (unhurt); the longest spell the creature stood still against a fence while chasing */
  chase(m, sec) { let still = 0, worst = 0, best = 1e9, lx = m.x, ly = m.y; const n = Math.round(sec / .05);
    for (let i = 0; i < n; i++) { S.P.hp = 9999; S.update(.05); const d = Math.hypot(m.x - S.P.x, m.y - S.P.y); best = Math.min(best, d);
      if (i % 10 === 0) { const mv = Math.hypot(m.x - lx, m.y - ly); lx = m.x; ly = m.y; if (mv < .15 && m.state === 'chase' && this.fence(m.x, m.y)) { still += .5; worst = Math.max(worst, still); } else still = 0; } }
    return { worst, best: Math.round(best * 10) / 10, state: m.state, at: [Math.round(m.x * 10) / 10, Math.round(m.y * 10) / 10] }; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off&roadlife=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  pg.evaluate("() => { __SF.P.greenhand = SF_GREENHAND.veteran(); }")
  J(pg, HELP)
  # Mynoc Cemetery: fence [1268, 300]-[1300, 328], gate on the east side (y 313-314). A skeleton inside by the south fence, you outside it.
  cem = J(pg, "() => { const c = __SF.CEMETERIES.find(c => c.id === 'mynoc'); return { box: c.box, gate: c.gate, prot: __SF.protAt(1290, 331) } }")
  check(cem['box'] == [1268, 300, 1300, 328] and cem['gate'] == ['E', 313] and not cem['prot'], 'Mynoc Cemetery is where the test expects it (gate east, unguarded outside)', cem)
  # 1. across the south fence, the gate 15 m away: the skeleton goes out of the gate and round to you
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(1292.5, 331.5);
    const m = T.put('skeleton', 1292.5, 325.5, { state: 'chase', home: { x: 1292.5, y: 325.5 } }); m.target = S.P; m.aggroT = S.GT;
    const r = T.chase(m, 25); S.rmEnt(m); return r; }""")
  check(r['best'] < 2.5 and r['worst'] < 4, 'a skeleton across the fence comes round through the gate to you (%.1f m at closest; never stood against the fence more than %.1f s)' % (r['best'], r['worst']), r)
  # 2. open ground: the chase is straight, as before (no search, the same pace)
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(1320.5, 340.5);
    const m = T.put('skeleton', 1320.5, 350.5, { state: 'chase', home: { x: 1320.5, y: 350.5 } }); m.target = S.P; m.aggroT = S.GT; const s0 = S.NAV.searches;
    for (let i = 0; i < 20; i++) { S.P.hp = 9999; S.update(.05); } const d = Math.hypot(m.x - S.P.x, m.y - S.P.y); const nav = !!m.nav; S.rmEnt(m); return { d, nav, searches: S.NAV.searches - s0 }; }""")
  check(r['d'] < 9.7 and not r['nav'], 'on open ground the chase is straight, as before (%.1f m left after 1 s, no navigator)' % r['d'], r)
  # 3. a quarry it cannot reach (inside a town's protected ground, where the wild may not go): it gives up and goes home, never pinned
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const sh = S.SHRINES.find(s => s.id === 'mynoc'); let spot = null;
    for (let k = 0; k < 16 && !spot; k++) { const a = k * Math.PI / 8; let r0 = 0; while (r0 < 200 && S.protAt(Math.floor(sh.x + Math.cos(a) * r0), Math.floor(sh.y + Math.sin(a) * r0))) r0++;
      const px = sh.x + Math.cos(a) * (r0 - 2.5), py = sh.y + Math.sin(a) * (r0 - 2.5), mx = sh.x + Math.cos(a) * (r0 + 5), my = sh.y + Math.sin(a) * (r0 + 5);
      if (S.canStand({ kind: 'player' }, px, py) && S.canStand({ kind: 'mon' }, mx, my) && S.los({ x: mx, y: my }, { x: px, y: py })) spot = [px, py, mx, my]; }
    if (!spot) return { none: 1 }; T.place(spot[0], spot[1]);
    const m = T.put('skeleton', spot[2], spot[3], { state: 'chase', home: { x: spot[2], y: spot[3] } }); m.target = S.P; m.aggroT = S.GT;
    let gaveUp = null; const n0 = S.GT; for (let i = 0; i < 300 && gaveUp === null; i++) { S.P.hp = 9999; S.update(.05); if (m.state !== 'chase' && m.state !== 'tele') gaveUp = S.GT - n0; }
    const r = { gaveUp, state: m.state, at: [m.x, m.y], spot }; S.rmEnt(m); return r; }""")
  check(r.get('gaveUp') is not None and r['gaveUp'] < 10, 'a quarry inside the town it may not enter: it gives up and goes home (after %s s)' % r.get('gaveUp'), r)
  # 4. held at a cliff below you, alone and in a pack: it stands, it does not shake to and fro on the spot (2026-12-23, owner: "why npcs
  #    shaking and jumping instead of walking"). Steps that undo the one before: over 150 of 400 for one creature before the fix.
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(1949.14, 410.55); const out = {};
    for (const n of [1, 3]) { const L = []; for (let i = 0; i < n; i++) { const m = T.put('bandit', 1945.5 + i * .4, 412.5 + i * .3, { state: 'chase' }); m.target = S.P; m.aggroT = S.GT; L.push({ m, x: m.x, y: m.y, dx: 0, dy: 0, back: 0 }); }
      for (let i = 0; i < 400; i++) { S.P.hp = 9999; S.update(.05); for (const q of L) { const dx = q.m.x - q.x, dy = q.m.y - q.y; q.x = q.m.x; q.y = q.m.y; if (Math.hypot(dx, dy) < .005) continue; if (dx * q.dx + dy * q.dy < 0) q.back++; q.dx = dx; q.dy = dy; } }
      out[n] = L.map(q => q.back); for (const q of L) S.rmEnt(q.m); } return out; }""")
  check(max(r['1']) <= 30 and max(r['3']) <= 50, 'held below a cliff they stand instead of shaking (steps back and forth in 20 s: alone %s, three together %s)' % (r['1'], r['3']), r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('chasepath smoke: %s' % ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
