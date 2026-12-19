# A pet sent to fight goes round a fence and in by the gate (2026-12-19, owner: "sent my animal to fight, got stuck on fence", a
# tamed brown hare sent at a ghoul in Abeerdoom Cemetery from outside the east fence). Offline a pet walked straight at its quarry
# (src/game.js petTick) and stayed pressed on the railings; now it walks straight while that gains ground and, once a fence holds it,
# round on the navigator (petWalk, the shared search queue), never a jump. A quarry it cannot reach it gives up and comes back to you.
# A following pet goes round the same way. On open ground it walks straight and costs no search. Pets following you each take their
# own spot behind you (shared/petorders.js followSpot), never on top of one another.
# usage: python3 tests/world-smoke/petfence.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
J = lambda pg, js, a=None: pg.evaluate(js, a)
HELP = """() => { const S = __SF; window.__T = {
  clear() { for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'pet' || e.kind === 'corpse' || e.adv) S.rmEnt(e); },
  /* a creature that stands where it is put (a tamer's hold keeps it still) and does not die */
  foe(type, x, y) { const d = S.MON[type]; return S.addEnt({ kind: 'mon', type, name: d.n, x, y, hp: 1e6, max: 1e6, state: 'idle', home: { x, y }, sect: 0, ward: 0, fedAt: -1e9, taming: 1e12 }); },
  pet(type, x, y) { const d = S.MON[type]; return S.addEnt({ kind: 'pet', type, x, y, hp: 1e6, max: 1e6, state: '', home: { x, y }, sect: 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: 100, fedAt: S.GT, bondAt: S.GT, bonded: true }); },
  place(x, y) { const P = S.P; P.x = x; P.y = y; P.hidden = false; P.ghost = false; P.stepBudget = 1e9; P.speed = 0; P.armed = false; P.sel = null; P.hp = 9999; },
  /* step sec seconds; the nearest the pet came to its goal, the largest single move (a jump) and the longest it stood still */
  run(p, goal, sec, near) { let best = 1e9, jump = 0, lx = p.x, ly = p.y, t = 0, still = 0, worst = 0, sx = p.x, sy = p.y; const n = Math.round(sec / .05);
    for (let i = 0; i < n; i++) { S.P.hp = 9999; S.update(.05); t += .05; jump = Math.max(jump, Math.hypot(p.x - lx, p.y - ly)); lx = p.x; ly = p.y;
      const g = goal(), d = Math.hypot(p.x - g.x, p.y - g.y); best = Math.min(best, d); if (d < near) break;
      if (i % 10 === 9) { if (Math.hypot(p.x - sx, p.y - sy) < .1) { still += .5; worst = Math.max(worst, still); } else still = 0; sx = p.x; sy = p.y; } }
    return { best: Math.round(best * 100) / 100, secs: Math.round(t * 10) / 10, jump: Math.round(jump * 100) / 100, still: worst, at: [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10], order: p.order }; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off&roadlife=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  pg.evaluate("() => { __SF.P.greenhand = SF_GREENHAND.veteran(); }")
  J(pg, HELP)
  # Abeerdoom Cemetery: its east fence runs along x 352, the gate is the gap at y 839-840 (src/abeerdoom.js AB_CEM)
  geo = J(pg, """() => { const S = __SF, k = { kind: 'pet' }; const col = y => S.canStand(k, 352.5, y + .5);
    return { gate: col(839) && col(840), fence: [836, 837, 843, 844, 848].every(y => !col(y)), zone: S.zoneAt(345, 836) }; }""")
  check(geo['gate'] and geo['fence'] and geo['zone'] == 'abgrave', "Abeerdoom Cemetery's east fence and gate are where the test expects them", geo)
  # 1. the owner's case: you and your hare outside the fence south of the gate, a ghoul inside; the hare goes in by the gate
  cases = [[353.6, 843.6, 345.5, 836.5], [354.5, 848.5, 347.5, 849.5], [353.5, 852.5, 337.5, 841.5], [353.5, 828.5, 340.5, 829.5]]
  for px, py, gx, gy in cases:
    r = J(pg, """a => { const S = __SF, T = __T; T.clear(); T.place(a[0] + 1.5, a[1] + 1);
      const g = T.foe('ghoul', a[2], a[3]), p = T.pet('hare', a[0], a[1]), n0 = S.PETNAV.plans; p.order = 'attack'; p.tgt = g;
      const r = T.run(p, () => g, 30, 1.4); r.plans = S.PETNAV.plans - n0; r.hit = g.hp < g.max; S.rmEnt(p); S.rmEnt(g); return r; }""", [px, py, gx, gy])
    check(r['best'] < 1.4 and r['secs'] < 20 and r['jump'] < .5 and r['still'] < 3, 'a pet sent from outside the fence (%.1f, %.1f) at a ghoul inside (%.1f, %.1f) goes in by the gate: %.1f s, nearest %.2f m, largest step %.2f m, stood still %.1f s, %d searches' % (px, py, gx, gy, r['secs'], r['best'], r['jump'], r['still'], r['plans']), r)
  # 2. it fights once there
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(355.1, 844.6);
    const g = T.foe('ghoul', 345.5, 836.5), p = T.pet('hare', 353.6, 843.6); p.order = 'attack'; p.tgt = g;
    let blows = 0; for (let i = 0; i < 400; i++) { S.P.hp = 9999; S.update(.05); if (p.state === 'strike') blows++; } const r = { blows, order: p.order }; S.rmEnt(p); S.rmEnt(g); return r; }""")
  check(r['blows'] >= 3 and r['order'] == 'attack', 'it reaches the ghoul and fights it (%d blows in 20 s)' % r['blows'], r)
  # 3. a following pet left inside the fence walks round by the gate to you outside, no jump
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(355.5, 845.5);
    const p = T.pet('hare', 345.5, 845.5); p.order = 'follow'; const r = T.run(p, () => ({ x: S.P.x - .8, y: S.P.y + .8 }), 30, 1.2); S.rmEnt(p); return r; }""")
  check(r['best'] < 1.2 and r['jump'] < .5, 'a following pet inside the fence comes round by the gate to you (%.1f s, largest step %.2f m)' % (r['secs'], r['jump']), r)
  # 4. a quarry it cannot reach (a creature on a sealed spot): it gives up, says so and comes back to you
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(355.5, 845.5);
    const g = T.foe('ghoul', 345.5, 836.5), p = T.pet('hare', 353.6, 843.6); p.order = 'attack'; p.tgt = g;
    for (const y of [839, 840]) S.tSet(352, y, S.T.FN); S.NAV.epoch++; if (S.NAV.edge) { S.NAV.edge.fill(0); S.NAV.edgeOk.fill(0); }   // the gate shut with railings
    const t0 = S.GT, g0 = S.PETNAV.gaveUp; let t = 0; for (let i = 0; i < 600 && p.order === 'attack'; i++) { S.P.hp = 9999; S.update(.05); t += .05; }
    for (const y of [839, 840]) S.tSet(352, y, S.T.DI); S.NAV.epoch++; if (S.NAV.edge) { S.NAV.edge.fill(0); S.NAV.edgeOk.fill(0); }
    const said = S.LOG.filter(l => l.at >= t0).map(l => l.t).join(' | ');
    const r = { order: p.order, secs: Math.round(t * 10) / 10, gaveUp: S.PETNAV.gaveUp - g0, said }; S.rmEnt(p); S.rmEnt(g); return r; }""")
  check(r['order'] == 'follow' and r['gaveUp'] == 1 and r['secs'] < 25 and 'cannot find a way' in r['said'], 'a ghoul it cannot reach: it gives up after %.1f s and comes back ("cannot find a way")' % r['secs'], r)
  # 5. open ground: straight at the quarry, no search
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(371.5, 846.5);
    const g = T.foe('ghoul', 371.5, 834.5), p = T.pet('hare', 371.5, 845.5), n0 = S.PETNAV.plans; p.order = 'attack'; p.tgt = g;
    const r = T.run(p, () => g, 10, 1.4); r.plans = S.PETNAV.plans - n0; S.rmEnt(p); S.rmEnt(g); return r; }""")
  check(r['best'] < 1.4 and r['plans'] == 0, 'on open ground it runs straight at its quarry, no search (%.1f s)' % r['secs'], r)
  # 6. pets following you each take their own spot behind you, never on top of one another (2026-12-19: "two horses, one on top of the other")
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); T.place(371.5, 846.5);
    const ps = [T.pet('horse', 374.5, 846.5), T.pet('horse', 374.6, 846.6), T.pet('rat', 374.5, 846.4)];
    for (let i = 0; i < 160; i++) { S.P.hp = 9999; S.update(.05); }
    let gap = 1e9; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) gap = Math.min(gap, Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y));
    const far = Math.max(...ps.map(p => Math.hypot(p.x - S.P.x, p.y - S.P.y))); for (const p of ps) S.rmEnt(p); return { gap: Math.round(gap * 100) / 100, far: Math.round(far * 100) / 100 }; }""")
  check(r['gap'] >= .45 and r['far'] < 3.5, 'pets following you each take their own spot (nearest two %.2f m apart, furthest %.2f m from you)' % (r['gap'], r['far']), r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('petfence smoke: %s' % ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
