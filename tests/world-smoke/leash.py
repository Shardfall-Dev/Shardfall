# v0.43.1 in the built game (Playwright + Chrome): a creature heading home after a chase can still be fought and killed.
# The bug: a marsh hound outside Mynoc outran a walking player on its way home, stuck on trees, healed 15 % a second while
# being attacked (misses did not count) and turned straight back home whenever it was hit, because its pursuit was still
# measured from where the chase began.
# usage: python3 tests/world-smoke/leash.py Shardfall_v0.43.1.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.43.1.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
J = lambda pg, js: pg.evaluate(js)
HELP = """() => { const S = __SF; window.__T = {
  open(r) { for (const s of S.SPAWNS) if (s.eco && s.biome === 'plains' && S.levelAt(Math.floor(s.x), Math.floor(s.y)) === 0 && s.x > 700) {
      for (let k = 0; k < 30; k++) { const x = Math.floor(s.x) + (k % 6) * 4 - 10, y = Math.floor(s.y) + Math.floor(k / 6) * 4 - 10; let ok = true;
        for (let dy = -r; dy <= r && ok; dy += 1) for (let dx = -r; dx <= r && ok; dx += 1) if (!S.canStand({ kind: 'mon' }, x + dx + .5, y + dy + .5) || S.protAt(x + dx, y + dy)) ok = false;
        if (ok) return [x + .5, y + .5]; } } return null; },
  clear() { for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e); },
  put(type, x, y, o) { const d = S.MON[type]; return S.addEnt(Object.assign({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x, y }, sect: 0, ward: 0, fedAt: -1e9 }, o || {})); },
  run(sec) { const n = Math.round(sec / .05); for (let i = 0; i < n; i++) S.update(.05); },
  place(x, y, hidden) { const P = S.P; P.x = x; P.y = y; P.hidden = !!hidden; P.stepBudget = 1e9; P.speed = 0; P.armed = false; P.sel = null; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J(pg, HELP)

  # 1. a hound walking home turns and fights when you swing at it and miss, from where it stands
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const o = T.open(14); if (!o) return { none: 1 }; const [x, y] = o;
    const m = T.put('hound', x + 12, y, { home: { x, y }, anchor: { x: x - 20, y }, state: 'return', hp: 40 }); T.place(x + 13.2, y, false);
    S.missFx(m, S.P); const st0 = m.state, a = m.anchor && Math.hypot(m.anchor.x - m.x, m.anchor.y - m.y);
    T.run(1.5); return { st0, a, st1: m.state, tgt: m.target === S.P }; }""")
  check(r.get('st0') == 'chase' and r.get('a') is not None and r['a'] < .5, 'a miss on a creature heading home turns it to fight, its pursuit measured from where it stands', r)
  check(r.get('st1') in ('chase', 'tele', 'strike', 'rec', 'flee') and r.get('tgt') is not False, '... and it does not walk straight back home a moment later', r)

  # 2. no healing while you stand next to it; healing (slower than before) once nobody is about
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const [x, y] = T.open(14);
    const m = T.put('hound', x + 10, y, { home: { x, y }, state: 'return', hp: 9, fleeDone: true }); m.aggroT = S.GT - 30; m.hitT = S.GT - 30;
    T.place(m.x + 1.5, y + 1, false); const near0 = m.hp; for (let i = 0; i < 20; i++) { T.place(m.x + 1.5, m.y + 1, false); T.run(.1); } const near1 = m.hp;
    const m2 = T.put('hound', x - 10, y, { home: { x: x - 10, y: y + 30 }, state: 'return', hp: 9 }); m2.aggroT = S.GT - 30; m2.hitT = S.GT - 30; S.rmEnt(m);
    T.place(x + 200, y + 200, true); T.run(2); return { near0, near1, far: m2.hp, max: m2.max }; }""")
  check(r['near1'] - r['near0'] < 1, f"a wounded hound does not heal with you beside it ({r['near0']} → {r['near1']} hp in 2 s)", r)
  check(r['far'] > 9 and r['far'] < 9 + r['max'] * .15, f"alone, it heals gently on the way home (9 → {round(r['far'], 1)} of {r['max']} hp in 2 s; it used to be 15 % a second)", r)

  # 3. it walks home slower than you walk, and a badly wounded one limps away slower than you walk
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const [x, y] = T.open(14);
    const m = T.put('hound', x + 12, y, { home: { x: x - 12, y }, state: 'return' }); m.aggroT = S.GT - 30; T.place(x + 200, y + 200, true);
    const x0 = m.x; T.run(1); const ret = Math.abs(m.x - x0);
    return { ret, walk: S.SF.WALK * S.SF.MOVE_SCALE }; }""")
  check(r['ret'] < r['walk'] * .9, f"a hound heads home at {round(r['ret'], 2)} m/s, slower than your {r['walk']} m/s walk", r)

  # 4. stuck behind a tree or rock on the way home: it finds its way round, or is put home out of your sight
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); let spot = null;
    for (const s of S.SPAWNS) { if (spot || !s.eco || S.levelAt(Math.floor(s.x), Math.floor(s.y)) !== 0) continue;
      for (let dy = -12; dy <= 12 && !spot; dy++) for (let dx = -12; dx <= 12 && !spot; dx++) { const X = Math.floor(s.x) + dx, Y = Math.floor(s.y) + dy, c = { kind: 'mon' };
        if (!S.canStand(c, X + .5, Y + .5) && S.canStand(c, X - 1.5, Y + .5) && S.canStand(c, X + 2.5, Y + .5) && !S.protAt(X, Y)) spot = [X, Y]; } }
    if (!spot) return { none: 1 }; const [X, Y] = spot;
    const m = T.put('hound', X - 1.5, Y + .5, { home: { x: X + 2.5, y: Y + .5 }, state: 'return' }); m.aggroT = S.GT - 30; T.place(X + 300, Y + 300, true);
    T.run(25); return { spot, st: m.state, hd: Math.hypot(m.x - m.home.x, m.y - m.home.y) }; }""")
  check(r.get('none') or r['st'] == 'idle', 'a hound blocked by an obstacle on its way home gets there (round it, or put home out of sight)', r)

  # 5. the bug as played: chase it down after it runs; every swing lands or misses; it dies
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const [x, y] = T.open(14);
    const m = T.put('hound', x, y, { home: { x, y } }); T.place(x + 2, y, false); m.hp = Math.round(m.max * .18); m.target = S.P; m.state = 'chase'; m.anchor = { x, y };
    let hits = 0; for (let i = 0; i < 600 && !m.dead; i++) { S.update(.05);
      const d = Math.hypot(m.x - S.P.x, m.y - S.P.y); if (d > 1.1) { const k = Math.min(d - 1, S.SF.WALK * S.SF.MOVE_SCALE * .05) / d; S.P.x += (m.x - S.P.x) * k; S.P.y += (m.y - S.P.y) * k; }
      if (i % 30 === 0 && d < 2.5) { if (i % 60 === 0) S.missFx(m, S.P); else { S.damageMon(m, 3, 'phys', S.P); hits++; } } }
    return { dead: !!m.dead, hp: m.hp, st: m.state, hits }; }""")
  check(r['dead'], f"a fleeing, wounded hound chased at a walk and struck every few seconds dies ({r['hits']} hits)", r)

  check(not errs, 'no page errors', errs[:5])
  ctx.close(); b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
