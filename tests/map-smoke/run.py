# Browser checks for the turned maps (v0.93): the minimap and the world map are turned 45° like the isometric camera, as UO's
# radar is, so walking left on screen walks left on both maps (up is up, right is right, down is down) and north points up-right.
# usage: python3 tests/map-smoke/run.py Shardfall_vX.html [/path/to/chrome] [screenshot-dir]
import re, sys, os, json, math
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.92.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else os.environ.get('MAP_SHOTS', '/tmp/map-shots'); os.makedirs(shots, exist_ok=True)
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)})'))
    if not ok: fails.append(msg)
# open ground: no wall, water or actor nearby, so a walk of a few tiles is never blocked
OPEN = """() => { const S = __SF, P = S.P; for (let r = 10; r < 400; r += 3) for (let a = 0; a < 24; a++) { const x = P.x + Math.cos(a / 12 * Math.PI) * r, y = P.y + Math.sin(a / 12 * Math.PI) * r;
    let ok = true; for (let dy = -5; dy <= 5 && ok; dy++) for (let dx = -5; dx <= 5 && ok; dx++) if (!S.canStand(P, x + dx, y + dy)) ok = false; if (!ok) continue;
    if (S.ents.some(e => e !== P && !e.gone && (e.kind === 'npc' || e.kind === 'mon' || e.kind === 'pet' || e.kind === 'ally') && Math.hypot(e.x - x, e.y - y) < 25)) continue;
    P.x = x; P.y = y; P.sel = null; return [x, y]; } return null; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Mapper', 'template': 'swordsman'}); pg.wait_for_timeout(900)
    ev = pg.evaluate
    pg.screenshot(path=os.path.join(shots, 'minimap_town.png'))
    check(ev(OPEN) is not None, 'found open ground to walk on')
    # the projection itself: world east (+x) goes down-right, world north (-y) up-right, screen-left in the world (-x, +y) left
    r = ev("() => [__SF.MAPROT(1, 0), __SF.MAPROT(0, -1), __SF.MAPROT(-1, 1)]")
    check(r[0][0] > 0 and r[0][1] > 0 and abs(r[0][0] - r[0][1]) < 1e-9, 'world +x is down-right on the map, as on screen', r[0])
    check(r[1][0] > 0 and r[1][1] < 0, 'north points up-right on the map', r[1])
    check(r[2][0] < 0 and abs(r[2][1]) < 1e-9, 'screen-left in the world is straight left on the map', r[2])
    pg.keyboard.press('m'); pg.wait_for_timeout(300); check(ev('() => __SF.SCREEN') == 'map', 'M opens the map'); pg.keyboard.press('m'); pg.wait_for_timeout(200)
    # a townsperson or creature can still wander into the walk on a slow runner and bump the player sideways, so each direction gets
    # up to three walks from fresh open ground and passes when one of them is clean; every attempt is printed when all three fail
    for k, want, name in [('a', 180, 'left'), ('d', 0, 'right'), ('w', -90, 'up'), ('s', 90, 'down')]:
        tries = []
        for attempt in range(3):
            ev(OPEN); a = ev('() => [__SF.P.x, __SF.P.y]')
            pg.keyboard.down(k); pg.wait_for_timeout(700); pg.keyboard.up(k); pg.wait_for_timeout(150)
            z = ev('() => [__SF.P.x, __SF.P.y]'); moved = math.hypot(z[0] - a[0], z[1] - a[1])
            u = ev('([a, z]) => { const p = __SF.MAPROT(a[0], a[1]), q = __SF.MAPROT(z[0], z[1]); return [q[0] - p[0], q[1] - p[1]]; }', [a, z])
            ang = math.degrees(math.atan2(u[1], u[0])); off = abs((ang - want + 180) % 360 - 180)
            tries.append({'moved': round(moved, 2), 'angle': round(ang, 1)})
            if moved > .8 and off < 12: break
        check(moved > .8 and off < 12, f'walking {name} ({k.upper()}) goes {name} on the map', tries)
    # the arrow on the map points the way the player walked last (left)
    ev(OPEN); pg.keyboard.down('a'); pg.wait_for_timeout(400); pg.keyboard.up('a'); pg.wait_for_timeout(150)
    pg.screenshot(path=os.path.join(shots, 'minimap_walk_left.png'))
    pg.keyboard.press('m'); pg.wait_for_timeout(400); pg.screenshot(path=os.path.join(shots, 'worldmap.png'))
    p0 = ev('() => __SF.mapPt(__SF.P.x, __SF.P.y)'); c = ev("() => { const c = document.querySelector('#mapc'); return [c.width, c.height]; }")
    check(0 <= p0[0] <= c[0] and 0 <= p0[1] <= c[1], 'Fit keeps the player on the turned map', [p0, c])
    pg.keyboard.press('m')
    # distances in words (2026-12-27): upstairs you are over the house, not out in the sealed sea the upper floors are kept in, and a
    # place in a dungeon is named, never measured across the map's pockets
    r = ev("""() => { const S = __SF, P = S.P, up = S.STAIRS.find(o => S.storeyOf(o.to.x, o.to.y)), st = S.storeyOf(up.to.x, up.to.y), dg = S.STAIRS.find(o => !S.storeyOf(o.to.x, o.to.y) && !S.storeyOf(o.x, o.y));
      P.x = up.to.x; P.y = up.to.y; const down = [P.x - st.dx, P.y - st.dy], out = { fromUpstairs: S.howFar(down[0] + 100, down[1]) };
      P.x = down[0] + 100; P.y = down[1]; out.toUpstairs = S.howFar(up.to.x, up.to.y); out.dungeon = [S.howFar(dg.x, dg.y), S.howFar(dg.to.x, dg.to.y)]; return out; }""")
    check(r['fromUpstairs'] == '100 m' and r['toUpstairs'] == '100 m', 'a distance from or to an upper floor is measured from the house under it', r)
    check(any(w.startswith('in ') for w in r['dungeon']), 'a place in a dungeon is named, not measured', r['dungeon'])
    ev("() => { const S = __SF, up = S.STAIRS.find(o => S.storeyOf(o.to.x, o.to.y)); S.P.x = up.to.x; S.P.y = up.to.y; }")
    r = ev("""() => { const S = __SF, P = S.P, st = S.storeyOf(P.x, P.y), up = SFXA.ambState(), x = P.x, y = P.y; P.x -= st.dx; P.y -= st.dy; const down = SFXA.ambState(); P.x = x; P.y = y; return [up, down].map(a => [a.zone, a.inside, a.water]); }""")
    check(r[0] == r[1] and r[0][1], 'upstairs sounds like the house, not like the sea its pocket lies in', r)
    pg.keyboard.press('m'); pg.wait_for_timeout(500)
    line = ev("() => document.querySelector('#mapwhere').textContent"); n = [int(v) for v in re.findall(r'(\d+) m ', line)]
    check(n and n[0] < 1500 and 'goal' in line, 'and so is the goal on the world map', line); pg.keyboard.press('m')
    # signposts (2026-12-27): the arrow shown points the way it lies on the turned screen, for every town a sign names
    r = ev("""() => { const S = __SF, A = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'], T = [['Mynoc', 'mynoc'], ['Vespar', 'vespar'], ['Abeerdoom, the royal capital', 'abeerdoom'], ['Vespar Docks', 'vespar']], out = [];
      for (const g of S.ANN.signs) for (const l of g.lines) { const t = S.signText(l), nm = t.replace(/[→↘↓↙←↖↑↗]/g, '').trim(), k = T.find(q => q[0] === nm); if (!k || t === nm) continue;
        const sh = S.SHRINES.find(z => z.id === k[1]), dx = sh.x - g.x, dy = sh.y - g.y, want = Math.atan2((dx + dy) / 2, dx - dy) / (Math.PI / 4), got = A.indexOf(t.replace(/[^→↘↓↙←↖↑↗]/g, '')); let off = Math.abs(want - got) % 8; off = Math.min(off, 8 - off); out.push([t, +off.toFixed(2)]); }
      return out; }""")
    check(len(r) >= 5 and all(o <= 1.3 for _, o in r), 'signposts point the way the towns lie on the screen', r)
    # no name on the world map lies under the goal's cross, seal or tag (2027-01 bug hunt: "West Bank" was hidden under the first goal)
    HOOK = """() => { window.__txt = []; const P = CanvasRenderingContext2D.prototype, f = P.fillText; P.fillText = function (t, x, y) { const m = this.measureText(t); window.__txt.push([this.canvas.isConnected ? this.canvas.id || 'other' : '', t, x, y, x - m.width / 2, y - m.actualBoundingBoxAscent, x + m.width / 2, y + m.actualBoundingBoxDescent]); return f.apply(this, arguments); }; }"""
    # the sheet (names) is a canvas of its own and ends with the compass N; on the map on screen the goal's seal is the "!" drawn 19.5 above
    # the spot and its tag ends in " m". The tag keeps off every name; the cross and seal keep off town and land names (in capitals here).
    # A building's name never moves (tests/stability-smoke/audit101.py).
    UNDER = """() => { const D = DPR_, W = window.__txt; let sheet = [], last = [], seal = null, tag = null; for (const r of W) { if (!r[0]) { sheet.push(r); if (r[1] === 'N') { last = sheet; sheet = []; } } else if (r[0] === 'mapc') { if (r[1] === '!') seal = r; if (/ · \\d+ m$/.test(r[1])) tag = r; } }
      if (!seal || !tag) return { names: last.length, under: ['no goal seal or tag drawn'] }; const x = seal[2], y = seal[3] + 19.5 * D, cross = [x - 8 * D, y - 28 * D, x + 8 * D, y + 7 * D], t = [tag[4] - 4 * D, tag[5] - 3 * D, tag[6] + 4 * D, tag[7] + 3 * D];
      const hit = (r, q) => r[4] < q[2] && r[6] > q[0] && r[5] < q[3] && r[7] > q[1];
      return { names: last.length, under: last.filter(r => hit(r, t) || (r[1] === r[1].toUpperCase() && r[1].length > 2 && hit(r, cross))).map(r => r[1]) }; }"""
    for w, h, dpr in [(844, 390, 1), (844, 390, 3), (1280, 720, 1), (390, 844, 1), (390, 844, 3)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=dpr > 1, is_mobile=dpr > 1); pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
        pg2.goto('file://' + f); pg2.wait_for_timeout(500); pg2.evaluate('localStorage.clear()'); pg2.reload(); pg2.wait_for_timeout(600)
        pg2.evaluate("o => __CC.quick(o)", {'name': 'Mapper', 'template': 'swordsman', 'town': 'abeerdoom'}); pg2.wait_for_timeout(900)
        pg2.evaluate(HOOK); pg2.keyboard.press('m'); pg2.wait_for_timeout(900); r = pg2.evaluate(UNDER.replace('DPR_', '__SF.DPR'))
        check(r['names'] > 2 and not r['under'], f'{w}x{h} at {dpr}x: no map name lies under the goal marker', r); ctx.close()
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
