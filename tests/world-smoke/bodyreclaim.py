# An adventurer or outlaw going back for its own body never stands at whatever lies between (the 24-hour soak of 24 December: Mott the
# cutpurse walked straight at the rock in his own camp, five metres from his body, until the body decayed). He finds the way round,
# and a body nobody can reach is given up although the stuck watchdog turns his mode away and back every minute.
# usage: python3 tests/world-smoke/bodyreclaim.py Shardfall_v0.344.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1200])); fails += 0 if ok else 1
HELP = """() => { const S = __SF, m = S.ADV.list.find(e => e.name.startsWith('Mott'));
  for (const e of S.ents) if (e.kind === 'mon') e.pacified = 1e12;
  for (const o of S.ADV.list) if (o !== m) { o.adv.thinkAt = 1e12; o.adv.mode = 'town'; o.foe = null; o.nav = null; }
  const g = S.lifeTownGeo('moonglen').center; S.P.x = g.x; S.P.y = g.y;   // you are far away: nobody sees the camp
  window.__M = { m,
    /* Mott dies, his body lies at b, and he is up again at a, on his way back to it */
    back(a, b) { if (!m.ghost) S.damageActor(m, 9999, 'phys', null); const c = S.ents.filter(e => e.kind === 'corpse' && e.advBody === m.actorId && !e.gone).pop(); S.advResurrect(m, 'test');
      c.x = b.x; c.y = b.y; m.x = m._px = a.x; m.y = m._py = a.y; m.nav = null; m.foe = null; m.hp = m.max; m.lastCombat = -1e9; m.adv.stuck = null; m.adv.thinkAt = 0; return c; },
    run(sec, until) { for (let i = 0; i < sec * 20; i++) { S.update(.05); S.P.hp = S.P.max || 100; if (until()) return i * .05; } return -1; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off'); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300); pg.evaluate(HELP)

  # 1. the rock of the soak, from where he stood and with the body on its far side, in four places
  r = pg.evaluate("""() => { const S = __SF, M = __M, out = [];
    for (const [dx, dy] of [[-1, -3], [-1, -5], [0, -3], [-.5, -4]]) { const n = S.ADV.stats.reclaimed, a = { x: 471.9, y: 291.3 };
      M.back(a, { x: a.x + dx, y: a.y + dy }); out.push([dx, dy, M.run(30, () => S.ADV.stats.reclaimed > n)]); }
    return { rock: !S.canStand(M.m, 472.5, 290.5), out }; }""")
  check(r['rock'] and all(t >= 0 for *_, t in r['out']), f"Mott walks round the rock in his camp and has his gear back within 30 s: {[round(t, 1) for *_, t in r['out']]}", r)

  # 2. a body out in the water, a few metres off the shore: nobody can come within reach of it
  r = pg.evaluate("""() => { const S = __SF, M = __M, m = M.m, c0 = S.advGeo('camp').center; let spot = null;
    for (let r = 5; r < 250 && !spot; r += 2) for (let k = 0; k < 48 && !spot; k++) { const q = { x: Math.floor(c0.x + Math.cos(k / 24 * Math.PI) * r) + .5, y: Math.floor(c0.y + Math.sin(k / 24 * Math.PI) * r) + .5 };
      let shut = true; for (let y = -3; y <= 3 && shut; y += .5) for (let x = -3; x <= 3; x += .5) if (Math.hypot(x, y) <= 2.6 && S.canStand(m, q.x + x, q.y + y)) { shut = false; break; }
      if (shut) for (let j = 0; j < 16; j++) { const a = { x: q.x + Math.cos(j / 8 * Math.PI) * 4.5, y: q.y + Math.sin(j / 8 * Math.PI) * 4.5 }; if (S.canStand(m, a.x, a.y)) { spot = { a, q }; break; } } }
    if (!spot) return { spot }; const c = M.back(spot.a, spot.q); let flips = 0, was = null;
    const t = M.run(420, () => { if (m.adv.mode !== was) { was = m.adv.mode; flips++; } return c.abandoned; });
    return { spot, t, flips, why: m.adv.why, sentHome: S.ADV.stats.sentHome }; }""")
  check(r['spot'] and 0 <= r['t'] <= 400, f"a body nobody can reach is given up after {round(r.get('t', -1))} s, however often the watchdog turned him away", r)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
