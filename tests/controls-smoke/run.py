# Browser checks for v0.82 movement and targeting: the one world speed constant (walk 4.1, run 5.3 tiles/s), the lower sprint drain,
# UO-style mouse walking (hold the right button to walk toward the pointer, Shift to run, release stops, no browser menu over the
# world), keyboard walking unchanged, and the red outline on the creature you are attacking (a selected target keeps its ring only).
# usage: python3 tests/controls-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.82.html'); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)})'))
    if not ok: fails.append(msg)
OPEN = """() => { const S = __SF; /* an open, flat stretch of the wilds: 17x17 tiles standable, not shallows, not protected */
  for (let k = 0; k < 40000; k++) { const x = 300 + Math.floor(Math.random() * (S.GW - 600)), y = 300 + Math.floor(Math.random() * (S.GH - 600)); let ok = true;
    for (let dy = -8; dy <= 8 && ok; dy++) for (let dx = -8; dx <= 8 && ok; dx++) { const t = S.tAt(x + dx, y + dy); if (!S.canStand(S.P, x + dx + .5, y + dy + .5) || t === S.T.SH || S.protAt(x + dx + .5, y + dy + .5) || S.levelAt(x + dx, y + dy)) ok = false; }
    if (ok) { S.P.x = x + .5; S.P.y = y + .5; return [x, y]; } } return null; }"""
CALM = "() => { for (const e of __SF.ents) if (e.kind === 'mon' && e !== __SF.P) { e.gone = true; } __SF.ents.splice(0, __SF.ents.length, ...__SF.ents.filter(e => !e.gone)); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if shots else 1)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Walker', 'template': 'swordsman'}); pg.wait_for_timeout(900)
    ev = pg.evaluate
    check(ev('() => __SF.SF.MOVE_SCALE') == 1.0 and ev('() => SF_MOVEMENT.MOVE_SCALE') == ev('() => __SF.SF.MOVE_SCALE'), 'one world speed constant, shared with the online movement step')
    check(ev('() => __SF.SF.SPRINT_DRAIN') == 0.4, 'running drains 0.4 stamina a second (owner 12-18: classic, weight is the limit)')
    spot = ev(OPEN); check(spot is not None, 'found an open stretch of ground', spot); ev(CALM); pg.wait_for_timeout(300)
    ps = lambda: ev("() => { const s = __SF.screenOf(__SF.P); return [s.x, s.y]; }")
    pos = lambda: ev("() => [__SF.P.x, __SF.P.y, __SF.P.speed, __SF.P.stam, __SF.GT]")
    # wait in game seconds, not wall milliseconds: a slow or busy runner draws fewer frames per second, so a fixed wall wait walks less
    def game_wait(sec, limit=20000): t0 = ev('() => __SF.GT'); pg.wait_for_function('([t0, s]) => __SF.GT - t0 >= s', arg=[t0, sec], timeout=limit, polling=50)
    def rate(a, b): return ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** .5 / max(1e-6, b[4] - a[4])   # tiles a second over game time
    # the browser menu never opens over the world
    ev("() => { window.__cm = null; document.addEventListener('contextmenu', e => { window.__cm = e.defaultPrevented; }); }")
    sx, sy = ps(); pg.mouse.click(sx + 300, sy - 150, button='right'); pg.wait_for_timeout(100)
    check(ev('() => window.__cm') is True, 'right-click over the world opens no browser menu', ev('() => window.__cm'))
    # hold right button to the east of the player on screen: walk toward the pointer. Each timed stretch starts on fresh open ground with the pointer
    # far off (so the walker never arrives and slows, or slides along a tree), and it is read over game time: a slow runner drops frames, not speed.
    def fresh():
        ev(OPEN); ev(CALM); pg.wait_for_timeout(150); return ps()
    sx, sy = fresh(); a = pos()
    pg.mouse.move(min(1270, sx + 560), sy); pg.mouse.down(button='right'); game_wait(.25); a1 = pos(); game_wait(1); m = pos()
    check(abs(rate(a1, m) - 4.1) < .35, 'holding the right button walks at 4.1 tiles a second', rate(a1, m))
    dE, dS = (m[0] - m[1]) - (a1[0] - a1[1]), (m[0] + m[1]) - (a1[0] + a1[1])
    check(dE > 3 and abs(dS) < .5, 'the character walks toward the pointer (screen east)', [dE, dS])
    check(m[3] >= a[3] - .01, 'walking costs no stamina', [a[3], m[3]])
    # Shift while holding: run (fresh ground again; the held button carries over)
    sx, sy = fresh(); pg.mouse.move(min(1270, sx + 560), sy); pg.wait_for_timeout(100)
    pg.keyboard.down('Shift'); game_wait(.25); r0 = pos(); game_wait(1); r = pos(); pg.keyboard.up('Shift')
    check(abs(rate(r0, r) - 5.3) < .4, 'Shift + right button runs at 5.3 tiles a second', rate(r0, r))
    sp = (r0[3] - r[3]) / (r[4] - r0[4]); check(0.3 < sp < 0.5, 'running costs about 0.4 stamina a second', sp)
    # the pointer steers while held. The camera follows the character, so the character's screen position stays near the middle and
    # jitters by up to a frame's walk (more on a slow runner): steering is read from the world instead. Screen down is x + y rising;
    # walking screen east (where the pointer was) leaves x + y level.
    # Fresh ground first: the run above ends near the edge of its clear stretch, and turning there slid along a tree at 2.9 tiles a second.
    sx, sy = fresh(); pg.mouse.move(min(1270, sx + 560), sy); game_wait(.2)
    sx, sy = ps(); d0 = ev("() => __SF.P.x + __SF.P.y"); pg.mouse.move(sx, sy + 220); game_wait(.9); d1 = ev("() => __SF.P.x + __SF.P.y")
    check(d1 - d0 > 1.0 and pos()[2] > 3, 'moving the pointer while holding steers the walk', [d0, d1, pos()[2]])
    pg.mouse.up(button='right'); pg.wait_for_timeout(250); st = pos()
    check(st[2] < .05, 'releasing the right button stops', st[2])
    pg.wait_for_timeout(300); st2 = pos(); check(abs(st2[0] - st[0]) + abs(st2[1] - st[1]) < .01, 'and the character stays put')
    # pointer on the character itself: no drift
    sx, sy = ps(); pg.mouse.move(sx + 4, sy + 2); pg.mouse.down(button='right'); pg.wait_for_timeout(400); check(pos()[2] < .05, 'holding the button on your own feet does not move you', pos()[2]); pg.mouse.up(button='right')
    # keyboard walking unchanged
    ev(OPEN); ev(CALM); pg.wait_for_timeout(200); pg.keyboard.down('d'); game_wait(.15); a = pos(); game_wait(.8); k = pos(); pg.keyboard.up('d')
    check(abs(rate(a, k) - 4.1) < .35, 'D walks at 4.1 tiles a second', rate(a, k))
    # left click still selects (a tap on a creature), and never walks
    ev(OPEN); ev(CALM); pg.wait_for_timeout(150)
    ev("() => { const m = __SF.spawnMon('orc', 2.4, -2.4); m.home = { x: m.x, y: m.y }; window.__t = m; m.pacified = 1e9;   /* stays put: it does not notice you */ }")
    pg.wait_for_timeout(300)
    tx, ty = ev("() => { const s = __SF.screenOf(window.__t); return [s.x, s.y - 30]; }"); a = pos()
    pg.mouse.click(tx, ty); pg.wait_for_timeout(250)
    check(ev("() => __SF.P.sel === window.__t"), 'a left click on a creature selects it')
    check(abs(pos()[0] - a[0]) + abs(pos()[1] - a[1]) < .01, 'a left click never walks')
    def red_px():
        # red outline pixels (the outline colour #ff2a1a) in a box around the target, from the visible canvas
        return ev("""() => { const t = window.__t, s = __SF.screenOf(t), c = document.getElementById('c'), d = window.devicePixelRatio || 1;
          const x0 = Math.max(0, Math.round((s.x - 90) * d)), y0 = Math.max(0, Math.round((s.y - 170) * d)), w = Math.round(180 * d), h = Math.round(190 * d);
          const g = c.getContext('2d'), a = g.getImageData(x0, y0, w, h).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] > 225 && a[i + 1] < 70 && a[i + 2] < 60) n++; return n; }""")
    ev("() => { window.__t.state = 'idle'; window.__t.target = null; }"); pg.wait_for_timeout(200)
    sel_red = red_px()
    if shots: pg.screenshot(path=os.path.join(shots, 'target_selected.png'), clip={'x': tx - 260, 'y': ty - 190, 'width': 520, 'height': 340})
    ev("() => __SF.armOn(window.__t)"); pg.wait_for_timeout(250)
    check(ev("() => __SF.P.armed && __SF.P.sel === window.__t"), 'attack armed on the creature')
    arm_red = red_px()
    if shots: pg.screenshot(path=os.path.join(shots, 'target_attacked.png'), clip={'x': tx - 260, 'y': ty - 190, 'width': 520, 'height': 340})
    check(arm_red > 60 and arm_red > sel_red * 3 + 40, 'the attacked creature is outlined in red; a selected one is not', [sel_red, arm_red])
    check(ev("() => window.__t._nh > 40 && window.__t._npF === __SF.NPM.frame"), 'its overhead name height is still measured', ev("() => [window.__t._nh, window.__t._npF, __SF.NPM.frame]"))
    ev("() => __SF.toggleArm()"); pg.wait_for_timeout(250)
    check(red_px() < arm_red / 3, 'disarming removes the outline', red_px())
    # v0.90: windows keep the action buttons on screen and never take WASD away
    ev(OPEN); ev(CALM); ev("() => __SF.openPanel('bag')"); pg.wait_for_timeout(300)
    vis = ev("() => ['#b-run', '#b-war', '#b-atk', '#abar .abs'].every(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return getComputedStyle(e).display !== 'none' && r.width > 0 && !!top && e.contains(top); })")
    check(vis, 'with the backpack open Sprint, Peace, Attack and the hotbar stay visible and on top')
    # the pace over game time, read while the key is held: the metres covered in a fixed wait depend on when the first frame sees the key
    pg.keyboard.down('d'); game_wait(.15); a = pos(); game_wait(.8); m = pos(); pg.keyboard.up('d')
    check(abs(rate(a, m) - 4.1) < .35, 'WASD walks with the backpack open', [rate(a, m), a, m])
    # Tab toggles war / peace with the backpack or the paper doll open
    war = lambda: ev("() => !!__SF.P.war")
    ev("() => __SF.setWar(false)"); w0 = war(); pg.keyboard.press('Tab'); pg.wait_for_timeout(150)
    check(war() != w0, 'Tab toggles war mode with the backpack open', [w0, war()])
    pg.keyboard.press('Tab'); pg.wait_for_timeout(150); check(war() == w0, 'Tab toggles back with the backpack open')
    ev("() => __SF.closePanel()"); pg.keyboard.press("c"); pg.wait_for_timeout(300)
    w0 = war(); pg.keyboard.press('Tab'); pg.wait_for_timeout(150)
    check(war() != w0, 'Tab toggles war mode with the paper doll open', [w0, war()])
    pg.keyboard.press('Tab'); pg.wait_for_timeout(150); pg.keyboard.press("c")
    ev("() => __SF.closePanel()")
    check(not errs, 'no page errors', errs[:3])
    b.close()
print(('FAILED: ' + str(len(fails))) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
