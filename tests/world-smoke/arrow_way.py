# The golden arrow goes round walls, water and fences (QA-02, QA-04, QA-05, 2026-12-29; src/leads.js wayRound), Interact at the marked door is for the door,
# and the map, the journal and the bandage say what is true of you (QA-06, QA-07). In the built game (Playwright + Chrome).
# The walks are walked: a body that only ever steps straight at the arrow has to get there, by the game's own collision.
# usage: python3 tests/world-smoke/arrow_way.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900]), flush=True); fails += 0 if ok else 1
SETUP = """() => { const S = __SF, P = S.P, G = S.gqAll(); G.RM1 = { s: 'done' }; G.RM2 = { s: 'done' }; P.cx.abAud = { n: 1, t: 0 }; G.CG1 = { s: 'active', n: 0, p: [], at: 0 }; P.cx.track = 'CG1'; S.closePanel(); for (const e of [...S.ents]) if (e.kind === 'mon') S.rmEnt(e); }"""
# the arrow from a place, once its search is done
ARROW = """([x, y]) => { const S = __SF, P = S.P; P.x = x; P.y = y; S.WAYR.path = null; S.WAYR.next = -9; S.WAYR.t = -9; let v = null; for (let i = 0; i < 60; i++) { v = S.arrowWay(S.questObjective()); S.skipGT(.06); } return v && { n: v.n, x: v.x, y: v.y }; }"""
# walk straight at whatever the arrow shows, .2 m a step, doors opened on the way; [arrived, metres walked, names seen, where it ended, slowest arrow ms]
WALK = """([x, y, gx, gy, max]) => { const S = __SF, P = S.P, seen = []; P.x = x; P.y = y; S.WAYR.path = null; S.WAYR.next = -9; S.WAYR.t = -9; let m = 0, slow = 0, still = 0; const o = gx === null ? null : { at: { x: gx - .5, y: gy - .5, name: 'The goal' } };
  for (let i = 0; i < 60; i++) { S.arrowWay(o || S.questObjective()); S.skipGT(.06); }
  while (m < max) { const q = o || S.questObjective(), t0 = performance.now(), v = S.arrowWay(q); slow = Math.max(slow, performance.now() - t0); const g = v || { x: q.at.x + (q.at.kind ? 0 : .5), y: q.at.y + (q.at.kind ? 0 : .5) }, d = Math.hypot(g.x - P.x, g.y - P.y);
    if (v && seen[seen.length - 1] !== v.n) seen.push(v.n); if (!v && d < 1.5) return { ok: true, m: Math.round(m), seen, slow: Math.round(slow) };
    const s = Math.min(.2, d), x0 = P.x, y0 = P.y, dr = S.nearDoor(); if (dr && !dr.open) S.setDoor(dr, true); S.moveBy(P, (g.x - P.x) / (d || 1) * s, (g.y - P.y) / (d || 1) * s); S.skipGT(.05); m += .2; still = Math.hypot(P.x - x0, P.y - y0) < .02 ? still + 1 : 0; if (still > 60) break; }
  return { ok: false, m: Math.round(m), seen, at: [P.x, P.y], slow: Math.round(slow) }; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1200, 'height': 760}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script("window.requestAnimationFrame = () => 0;")   # the test drives the clock
  pg.goto('file://' + f); pg.wait_for_function("() => window.__CC && window.__SF"); pg.evaluate("__CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom', greenhand: true })"); pg.wait_for_timeout(300); pg.evaluate(SETUP)
  R = lambda js: pg.evaluate('() => { const S = __SF, P = S.P, SF = S.SF; ' + js + ' }'); at = lambda x, y: pg.evaluate(ARROW, [x, y]); walk = lambda *a: pg.evaluate(WALK, list(a))

  # QA-02: from the barracks to the cemetery
  r = at(351.5, 953); check(r and r['n'] == 'The door' and r['y'] == 958, 'in the barracks the arrow marks the doorway itself', r)
  r = at(351.5, 960); check(r and r['n'] == 'Castle gate', 'in the castle yard it leads to the castle gate, not through the wall and the moat', r)
  r = at(374.5, 990.5); check(r and r['n'] in ('Castle gate', 'Royal drawbridge') and r['x'] > 376, 'at the gate it leads out over the drawbridge', r)
  r = at(330, 875); check(r and 'cemetery gate' in r['n'].lower() and r['x'] > 348, 'QA-05: south of the cemetery it leads round to the gate, not into the fence', r)
  r = at(362, 860); check(r and 'cemetery gate' in r['n'].lower() and r['x'] > 352, 'and beside it on the road too', r)
  r = at(354, 840); check(r is None, 'at the gate the arrow is on the skeleton\'s ground again', r)
  r = walk(351.5, 953, None, None, 420); check(r['ok'] and 'Castle gate' in r['seen'] and 'Cemetery gate' in r['seen'], 'walked: only ever straight at the arrow, from the barracks to the cemetery', r)
  check(r['slow'] < 60, 'and no single look at the way holds the picture up', r['slow'])
  # it is a pointer: nobody is moved and nothing is saved
  r = R("P.x = 351.5; P.y = 960; const a = [P.x, P.y, JSON.stringify(P.cx)]; for (let i = 0; i < 40; i++) { S.arrowWay(S.questObjective()); S.skipGT(.06); } return [P.x === a[0] && P.y === a[1], JSON.stringify(P.cx) === a[2]];"); check(r == [True, True], 'the arrow moves nobody and writes nothing to the save', r)
  # the open country keeps its plain arrow
  r = pg.evaluate("""() => { const S = __SF, P = S.P, out = []; for (const [x, y, gx, gy] of [[414.5, 1048, 414.5, 1020], [362.5, 800, 372, 830]]) { P.x = x; P.y = y; S.WAYR.path = null; S.WAYR.next = -9; let v; for (let i = 0; i < 40; i++) { v = S.arrowWay({ at: { x: gx, y: gy, name: 'There' } }); S.skipGT(.06); } out.push(v && v.n); } return out; }""")
  check(r == [None, None], 'with nothing in between the arrow is the plain one it was', r)
  # other walks through the realm, both ways where it matters
  for n, a in {'the cemetery back to the barracks': (347.5, 842.5, 356, 954.5, 420), 'the green to the Great Hall': (396.5, 990.5, 313.5, 960, 200), 'the castle yard to the North Gate': (340.5, 1000.5, 362.5, 869.5, 330)}.items():
    r = walk(*a); check(r['ok'], 'walked: ' + n, r)

  # QA-04: the barracks' door
  r = R("""const d = S.DOORS.find(d => d.axis !== 'z' && d.y === 958 && Math.abs(d.x - 351) < 1), g = S.ents.filter(e => e.kind === 'npc' && Math.hypot(e.x - 351.5, e.y - 958) < 9); window.__d = d; const [t] = g; for (const e of g) if (e !== t) { e.x += 8; e.y -= 3; } t.x = 350.8; t.y = 956.8; window.__t = t;
    const press = (open, x, y) => { S.closePanel(); S.setDoor(d, open); d.cd = -9; P.sel = null; P.x = x; P.y = y; const n = S.LOG.length; S.interact(); const l = S.LOG[S.LOG.length - 1]; return [d.open, S.PANEL || null, l && l.t]; };
    const out = { mark: S.arrowVia(347.5, 840.5), shut: press(false, 351.5, 956.9), far: press(false, 352.5, 955.2), out: press(true, 351.5, 960.4) }; P.sel = t; S.closePanel(); S.setDoor(d, false); d.cd = -9; P.x = 351.5; P.y = 956.9; S.interact(); out.chosen = [d.open, P.sel === t]; P.sel = null; S.closePanel(); S.setDoor(d, true); return out;""")
  check(r['shut'][0] is True and not r['shut'][1], 'Interact at the marked door opens it, with a watchwoman a step away', r)
  check('Step closer to ' not in (r['out'][2] or '') or 'door' in r['out'][2], 'two steps outside it no longer names somebody behind the wall', r['out'])
  check(r['chosen'] == [False, True], 'whoever you picked yourself still comes first', r['chosen'])
  r = R("""const d = window.__d, t = window.__t; t.x += 0; t.y = 951; P.sel = null; P.x = 351.5; P.y = 955.2; S.setDoor(d, false); const a = S.nothingHere(); S.setDoor(d, true); const b = S.nothingHere(); return [a, b];""")
  check(r[0] == 'Step closer to the door to open it.' and r[1].startswith('The door stands open'), 'a step out of reach the nearer door is named, shut or open', r)

  # a keeper you have dealt with stays selected: at their shut door Interact is for the door, not for the shop window again
  r = R("""const w = S.ents.find(e => e.kind === 'npc' && (e.name || '').startsWith('Wendel Crane')), d = S.DOORS.filter(d => !d.house).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0], mx = (d.col[0] + d.col[2]) / 2, my = (d.col[1] + d.col[3]) / 2, B = S.insideBuild(w.x, w.y);
    P.cx.track = null; S.setDoor(d, false); let at = null; for (let y = my - 1.5; y <= my + 1.5 && !at; y += .1) for (let x = mx - 1.5; x <= mx + 1.5 && !at; x += .1) { const q = Math.hypot(x - mx, y - my); if (q > .4 && q < 1.4 && S.insideBuild(x, y) === B && S.canStand(P, x, y)) at = [x, y]; }
    [P.x, P.y] = at; const u = Math.atan2(at[1] - my, at[0] - mx); w.x = at[0] + Math.cos(u) * 1.8; w.y = at[1] + Math.sin(u) * 1.8; P.sel = w; S.interact(); const first = !!S.PANEL; S.closePanel(); d.cd = -9; S.interact(); return { first, open: d.open, panel: S.PANEL || null, sel: P.sel === w };""")
  check(r['first'] and r['open'] and not r['panel'], 'after dealing with a keeper, Interact at their shut door opens it', r); R("S.gqAll().CG1 = { s: 'active', n: 0, p: [], at: 0 }; P.cx.track = 'CG1'; S.closePanel();")

  # a click on that door opens it, though the shop's sign hangs across it on screen; out of reach the sign is still read
  r = R("""const out = {}; let n = 0, ok = 0, sign = 0; S.closePanel(); for (const d of S.DOORS) { if (d.house) continue; const mx = (d.col[0] + d.col[2]) / 2, my = (d.col[1] + d.col[3]) / 2; S.setDoor(d, false); d.cd = -9;
      let at = null; for (let y = my - 1.4; y <= my + 1.4 && !at; y += .2) for (let x = mx - 1.4; x <= mx + 1.4 && !at; x += .2) { const q = Math.hypot(x - mx, y - my); if (q > .4 && q < 1.4 && S.canStand(P, x, y)) at = [x, y]; } if (!at) continue; [P.x, P.y] = at;
      const X = (mx - my) * 32, Y = (mx + my) * 16, g = __SIGNS.SIGN.list, keep = g.slice(); g.length = 0; g.push({ name: 'Test', bx: X - 20, by: Y - 60, bw: 40, bh: 50, x: mx, y: my });
      const w = { wx: X, wy: Y - 30 }, near = S.doorTapNear(w); P.x += 6; const far = S.doorTapNear(w); g.length = 0; g.push(...keep); n++; ok += near; sign += !far; if (n > 40) break; } return [n, ok, sign];""")
  check(r[0] > 10 and r[0] == r[1] == r[2], 'a click on a door in reach is for the door, not for the sign across it; from afar the sign is read', r)
  # from afar the arrow names whom you go to, never just "The door"
  r = pg.evaluate("() => { const S = __SF, P = S.P, n = S.ents.find(e => e.kind === 'npc' && (e.name || '').startsWith('Wendel Crane')), h = S.insideBuild(n.x, n.y), keep = h.n; h.n = ''; P.x = 414.5; P.y = 1048; if (Math.hypot(P.x - n.x, P.y - n.y) < 15) P.y += 20; S.WAYR.path = null; const v = S.arrowWay({ at: n }); h.n = keep; return v && v.n; }")
  check(r and 'Wendel Crane' in r, 'from afar the arrow names the person, not "The door"', r)
  # in a doorway itself the arrow is still there
  r = pg.evaluate("() => { const S = __SF, P = S.P, v0 = [P.x, P.y]; P.x = 314; P.y = 964.4; const v = S.arrowVia(313.5, 948); [P.x, P.y] = v0; return v && [v.near, Math.hypot(v.x - 314, v.y - 964.4)]; }")
  check(r and r[0] and r[1] > .15, 'in the Great Hall\'s doorway there is a next step to show', r)

  # QA-06: the map's legend and the journal
  LEG = """() => { __SF.openScreen('map'); const s = document.querySelector('#mapScr'); if (!s.classList.contains('near')) document.querySelector('#mapnearb').click(); __SF.drawMap(true); return document.querySelector('#mapNear').textContent; }"""
  a = pg.evaluate(LEG); R("P.greenhand = { s: 5 * 3600, end: 'time' }"); R("__SF.drawMap(true)"); z = pg.evaluate("() => document.querySelector('#mapNear').textContent"); pg.evaluate("__SF.closeScreen()")
  check('As a Greenhand you keep your belongings there too' in a and 'full loot' in a, 'the legend tells a Greenhand what their standing keeps', a[-300:])
  check('Greenhand' not in z and 'Past the red line: full loot' in z, 'and once it has ended, with the map still open, only the rule', z[-300:])
  J = "() => { __SF.openPanel('journal'); const b = [...document.querySelectorAll('#panel .tabs button')].find(b => b.textContent === 'Abeerdoom'); b && b.click(); const t = document.querySelector('#panel').textContent; __SF.closePanel(); return t; }"
  z = pg.evaluate(J); R("P.greenhand = { s: 60, end: null }"); a = pg.evaluate(J)
  check('everything you carry stays on your body' in z and 'As a Greenhand you keep' not in z and 'As a Greenhand you keep' in a and 'everything you carry stays' not in a, 'the journal says the same', [a[-420:], z[-420:]])

  # QA-07: a bandage that fails says what failed
  r = R("""const out = {}, go = (kind, set) => { P.poison = null; P.hp = 20; if (set) set(); P.bandage = { id: 1, e: P, self: true, kind, slips: 0 }; S.finishFirstAid(); return S.LOG[S.LOG.length - 1].t; };
    P.skills.healing.v = 600; P.skills.anatomy.v = 600; S.setRng(() => .9999); out.cure = go('cure', () => { P.poison = { tier: 1, ticks: 5, next: 1e9 }; }); P.skills.healing.v = 0; P.skills.anatomy.v = 0; out.heal = go('heal'); S.setRng(null); P.poison = null; return out;""")
  check(r['heal'].startswith('You fail to heal yourself') and 'bleed' not in r['heal'], 'a failed bandage failed to heal: no bleeding is named', r)
  check(r['cure'].startswith('You fail to cure the poison'), 'a failed cure names the poison', r)
  check(not errs, 'no page errors', errs[:4]); b.close()
print('PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
