# Regression checks for the v0.101 gameplay audit (docs/audits/2026-11-30-gameplay.md on audit/v0.101-gameplay-2026-11-30),
# in the built game (Playwright + Chrome):
#  1 world map: shop badges and dungeon mouths land on their own tiles (mapPt) at fit, after a real wheel zoom and a real
#    drag pan, on desktop and phone; a bank's name sits under its building; Hollowdeep's mouth carries one label and no
#    "Sunken Bell" label (its surface stairs are Hollowdeep's own); the Sunken Bell entrances keep theirs
#  4 Take all out of reach (2.5 m, window open): the window says so, the log says "Move within 2 m.", nothing moves;
#    back within reach the backpack gains exactly what the corpse loses, and a second Take all adds nothing
#  5 the map legend says north is up-right, as the compass and the projection do
# (2 and 3, the cemetery first-loot fixes, are in tests/cemetery-smoke/run.py)
# usage: python3 tests/stability-smoke/audit101.py Shardfall_vX.html [chrome] [screenshot-dir]
import json, os, sys
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
shots = sys.argv[3] if len(sys.argv) > 3 else os.environ.get('AUDIT_SHOTS', '')
fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:900] if info is not None else '')

# records every label the world map writes (text, x, y), then redraws it
SPYMAP = r"""() => { const S = __SF, c = document.querySelector('#mapc'), proto = CanvasRenderingContext2D.prototype, seen = [], inner = proto.fillText;
  proto.fillText = function (t, x, y, ...a) { seen.push([String(t), x, y]); return inner.call(this, t, x, y, ...a); };   // the chart is lettered on its own sheet (src/worldmap.js), so every 2D context is watched
  try { S.drawMap(true); } finally { proto.fillText = inner; }
  const bank = S.KBUILD.find(B => /bank/.test(B.role || '') && Math.hypot(B.cx - S.P.x, B.cy - S.P.y) < 120), hd = S.FRONT.sites.find(d => d.id === 'hollowdeep');
  const near = (x, y, r) => seen.filter(([t, a, b]) => Math.hypot(a - x, b - y) < r * S.DPR);
  const [bx, by] = S.mapPt(bank.cx, bank.cy), [hx, hy] = S.mapPt(hd.x + .5, hd.y), bn = bank.n || 'Bank';
  const bells = S.STAIRS.filter(s => !s.dg && !S.levelAt(Math.floor(s.x), Math.floor(s.y))).map(s => S.mapPt(s.x + .5, s.y + .5));
  return { dpr: S.DPR, s: S.MV.s, w: c.width, h: c.height, nonFinite: seen.filter(([t, x, y]) => !Number.isFinite(x) || !Number.isFinite(y)).map(q => q[0]).slice(0, 12),
    bank: { n: bn, at: [bx, by], labels: seen.filter(q => q[0] === bn).map(q => [q[1], q[2]]) },
    hd: { at: [hx, hy], labels: seen.filter(q => q[0].startsWith('Hollowdeep')).map(q => [q[0], q[1], q[2]]), bellNear: near(hx, hy, 30).filter(q => q[0].startsWith('Sunken Bell')).length },
    bells: bells.map(([x, y]) => near(x, y, 30).filter(q => q[0].startsWith('Sunken Bell')).length) }; }"""
def under(lbl, at, dpr, tol=3): return any(abs(x - at[0]) < tol and 0 < y - at[1] < 30 * dpr for x, y in lbl)
def map_checks(pg, tag):
  r = pg.evaluate(SPYMAP)
  check(not r['nonFinite'], f'{tag}: every map label has a finite position', r['nonFinite'])
  if r['s'] >= 4: check(under(r['bank']['labels'], r['bank']['at'], r['dpr']), f"{tag}: the bank's name ({r['bank']['n']}) sits under its own building", r['bank'])
  hd = [q for q in r['hd']['labels']]
  check(len(hd) == 1 and under([q[1:] for q in hd], r['hd']['at'], r['dpr']), f'{tag}: Hollowdeep has one label, on its mouth', r['hd'])
  check(r['hd']['bellNear'] == 0, f'{tag}: no "Sunken Bell" label at the Hollowdeep mouth', r['hd'])
  return r

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); errs = []
  for dev, vp in [('desktop', {'width': 1280, 'height': 800}), ('phone', {'width': 390, 'height': 844})]:
    ctx = b.new_context(viewport=vp, device_scale_factor=1 if dev == 'desktop' else 3, is_mobile=dev == 'phone', has_touch=dev == 'phone'); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Auditor', 'template': 'swordsman', 'town': 'abeerdoom'}); pg.wait_for_timeout(1200)
    # 1. the world map at fit, then zoomed with the wheel onto the bank, then dragged
    pg.evaluate("() => __SF.openScreen('map')"); pg.wait_for_timeout(300)
    check(pg.evaluate("() => __SF.SCREEN") == 'map', f'{dev}: the world map opens')
    map_checks(pg, f'{dev} fit')
    if dev == 'desktop':
      for _ in range(40):
        at = pg.evaluate("""() => { const S = __SF, B = S.KBUILD.find(B => /bank/.test(B.role || '') && Math.hypot(B.cx - S.P.x, B.cy - S.P.y) < 120), [x, y] = S.mapPt(B.cx, B.cy), c = document.querySelector('#mapc'), r = c.getBoundingClientRect(), k = c.width / r.width; return [r.left + x / k, r.top + y / k, S.MV.s]; }""")
        if at[2] >= 5: break
        pg.mouse.move(at[0], at[1]); pg.mouse.wheel(0, -120); pg.wait_for_timeout(30)
    else:
      pg.evaluate("() => { const S = __SF, B = S.KBUILD.find(B => /bank/.test(B.role || '') && Math.hypot(B.cx - S.P.x, B.cy - S.P.y) < 120), c = document.querySelector('#mapc'), [u, v] = S.MAPROT(B.cx, B.cy); S.MV.s = 5; S.MV.ox = u - c.width / 2 / S.MV.s; S.MV.oy = v - c.height / 2 / S.MV.s; S.drawMap(); }")
    r = map_checks(pg, f'{dev} zoomed on the bank')
    check(r['s'] >= 4, f'{dev}: zoomed far enough for shop names', r['s'])
    if shots: pg.screenshot(path=os.path.join(shots, f'map_bank_{dev}.png'))
    if dev == 'desktop':
      box = pg.evaluate("() => { const r = document.querySelector('#mapc').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
      pg.mouse.move(box[0], box[1]); pg.mouse.down(); pg.mouse.move(box[0] - 140, box[1] + 90, steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
      o = pg.evaluate("() => [__SF.MV.ox, __SF.MV.oy]"); map_checks(pg, f'{dev} after a drag pan')
    # the Hollowdeep mouth and the Sunken Bell entrances, zoomed in on each
    r = pg.evaluate("""() => { const S = __SF, c = document.querySelector('#mapc'), hd = S.FRONT.sites.find(d => d.id === 'hollowdeep'), [u, v] = S.MAPROT(hd.x + .5, hd.y); S.MV.s = 3; S.MV.ox = u - c.width / 2 / S.MV.s; S.MV.oy = v - c.height / 2 / S.MV.s; return true; }""")
    map_checks(pg, f'{dev} zoomed on Hollowdeep')
    if shots: pg.evaluate("() => __SF.drawMap()"); pg.screenshot(path=os.path.join(shots, f'map_hollowdeep_{dev}.png'))
    r = pg.evaluate(SPYMAP)
    check(r['bells'] and all(n >= 1 for n in r['bells']), f'{dev}: each Sunken Bell entrance still has its label', r['bells'])
    # 5. the legend
    leg = pg.evaluate("() => document.querySelector('#mapScr .scrbar .note').textContent")
    check('north is up-right' in leg and 'north is up ·' not in leg, f'{dev}: the map legend says north is up-right', leg)
    check(pg.evaluate("() => { const [u, v] = __SF.MAPROT(0, -1); return u > 0 && v < 0; }"), f'{dev}: north (-y) projects up-right, as the legend says')
    pg.evaluate("() => __SF.closeScreen()")
    if dev == 'phone': ctx.close(); continue
    # 4. Take all at the edge of reach: a dock rat killed in the real fight loop, its corpse opened with Interact
    r = pg.evaluate("""() => { const S = __SF, P = S.P; P.hp = S.SF.maxHp(P);
      for (const e of S.ents.slice()) if (e !== P && (e.kind === 'mon' || e.kind === 'corpse') && Math.hypot(e.x - P.x, e.y - P.y) < 12) S.rmEnt(e);
      const m = S.spawnMon('rat', 1.2, 0); m.sp = null; P.sel = m; window.__RAT = m; return {}; }""")
    # click and read `armed` in the same task: the live loop must not get a frame in between (a loaded runner can
    # fight the rat to death and disarm during a wait, which made this check flaky)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, m = window.__RAT; document.querySelector('#b-atk').click(); const armed = P.armed && P.sel === m;
      for (let i = 0; i < 1200 && !m.gone && m.hp > 0; i++) S.update(.05);
      const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === 'rat').pop(); if (!c) return { err: 'no corpse', hp: m.hp };
      if (!c.cont.items.some(i => i.id === 'gold')) c.cont.items.push(S.SF.newItem('gold', 7));
      P.x = c.x + 1.2; P.y = c.y; P.sel = c; S.interact(); for (let i = 0; i < 12; i++) S.update(.05);
      return { armed, open: S.PANEL === 'loot' && P.lootOpen === c }; }""")
    check(r.get('armed') and r.get('open'), 'a rat killed with Attack leaves a corpse that Interact opens', r)
    SNAP = "() => { const S = __SF, c = S.P.lootOpen, n = (cont) => { const o = {}; for (const i of cont.items) o[i.id] = (o[i.id] || 0) + i.qty; return o; }; return { d: c ? S.dist(c, S.P) : null, corpse: c ? n(c.cont) : null, pack: n(S.P.pack), log: S.LOG.slice(-1)[0] ? S.LOG.slice(-1)[0].t : '', panel: document.querySelector('#panel').innerText }; }"
    pg.evaluate("() => { const S = __SF, c = S.P.lootOpen; S.P.x = c.x + 2.5; S.P.y = c.y; }")
    a = pg.evaluate(SNAP); pg.click('#panel [data-a=takeall]'); pg.wait_for_timeout(100); z = pg.evaluate(SNAP)
    check(abs(a['d'] - 2.5) < .05 and z['corpse'] == a['corpse'] and z['pack'] == a['pack'], 'Take all at 2.5 m moves nothing', [a, z])
    check(z['log'] == 'Move within 2 m.', 'Take all at 2.5 m says "Move within 2 m."', z['log'])
    check('Out of reach' in z['panel'], 'the open corpse window says it is out of reach', z['panel'][:300])
    if shots: pg.screenshot(path=os.path.join(shots, 'takeall_out_of_reach.png'))
    pg.evaluate("() => { const S = __SF, c = S.P.lootOpen; S.P.x = c.x + 1.4; S.P.y = c.y; }")
    pg.evaluate("() => { const S = __SF; S.openPanel('loot'); }"); pg.wait_for_timeout(50)
    a = pg.evaluate(SNAP); pg.click('#panel [data-a=takeall]'); pg.wait_for_timeout(100); z = pg.evaluate(SNAP)
    gained = {k: z['pack'].get(k, 0) - a['pack'].get(k, 0) for k in set(z['pack']) | set(a['pack']) if z['pack'].get(k, 0) != a['pack'].get(k, 0)}
    check(a['corpse'] and z['corpse'] == {} and gained == a['corpse'], f"within reach the backpack gains exactly what the corpse loses ({a['corpse']})", [a['corpse'], gained, z['corpse']])
    check('Out of reach' not in a['panel'], 'within reach the window drops the out-of-reach note', a['panel'][:200])
    pg.evaluate("() => __SF.ACT.takeall()"); y = pg.evaluate(SNAP)
    check(y['pack'] == z['pack'], 'a second Take all adds nothing', [z['pack'], y['pack']])
    ctx.close()
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
