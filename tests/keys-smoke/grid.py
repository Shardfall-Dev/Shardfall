# Player-experience QA 2026-12-18: the eight key directions follow the tile grid, in the real built page with real key events.
#   Two keys together walk straight along the grid (W+D north, S+A south, W+A west, S+D east), as in the classic client: they
#   walked the 45-degree screen diagonal, a third of a step sideways, so a player walking at a doorway from its middle caught the
#   jamb and slid along the wall (the West Bank door in Abeerdoom). One key alone keeps its direction and pace.
# usage: python3 tests/keys-smoke/grid.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json, math, threading, functools, http.server
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.dirname(f)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/{os.path.basename(f)}'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; pg.wait_for_function("() => window.__CC && window.__SF")
    ev("() => __CC.quick({ name: 'Gridwalker', template: 'swordsman' })"); pg.wait_for_timeout(1200)
    ev("() => { document.activeElement && document.activeElement.blur(); __SF.closePanel(); }")
    def put(x, y): ev("([x, y]) => { const P = __SF.P; P.x = x; P.y = y; P.vx = P.vy = 0; }", [x, y]); pg.wait_for_timeout(120)
    def pos(): return ev("() => [__SF.P.x, __SF.P.y]")
    CODES = {'w': 'KeyW', 'a': 'KeyA', 's': 'KeyS', 'd': 'KeyD'}
    def keys_ev(keys, kind):   # both keys of a pair in the same frame (two real key presses are never exactly together; one lone frame of W would walk the screen diagonal)
        ev("([ks, kind]) => { for (const [k, c] of ks) document.body.dispatchEvent(new KeyboardEvent(kind, { key: k, code: c, bubbles: true, cancelable: true })); }", [[[k, CODES[k]] for k in keys], kind])
    def hold(keys, ms):
        keys_ev(keys, 'keydown')
        # ms of the game's own clock: a slow machine draws fewer frames in the same wall time, and the walk comes out short
        t0 = ev("() => __SF.GT"); pg.wait_for_function("([t0, s]) => __SF.GT - t0 >= s", arg=[t0, ms / 1000], timeout=20000)
        keys_ev(keys, 'keyup')
        pg.wait_for_timeout(80)
    # on the open street in front of the West Bank (clear for a couple of steps each way)
    # the first tile walked, read in the page itself: a slow machine draws fewer frames in a fixed wait, and a long one walks into the bank's doorway
    WALKED = """([x, y]) => new Promise(done => { const P = __SF.P, end = performance.now() + 20000;
        const look = () => { if (Math.hypot(P.x - x, P.y - y) > 1 || performance.now() > end) done([P.x - x, P.y - y]); else requestAnimationFrame(look); }; look(); })"""
    want = {'w': (-1, -1), 'd': (1, -1), 'w+d': (0, -1), 's+a': (0, 1), 'w+a': (-1, 0), 's+d': (1, 0)}
    for ks, (ux, uy) in want.items():
        put(400.5, 1035.5); keys_ev(ks.split('+'), 'keydown'); dx, dy = ev(WALKED, [400.5, 1035.5]); keys_ev(ks.split('+'), 'keyup'); pg.wait_for_timeout(80); m = math.hypot(dx, dy) or 1
        cos = (dx * ux + dy * uy) / (m * math.hypot(ux, uy))
        check(cos > .995 and m > 1, f'{ks.upper()} walks along the grid ({ux:+d}, {uy:+d})', [round(dx, 2), round(dy, 2)])
    # the pace is the same on a key pair as on one key (SF.MOVE_SCALE, normalised direction)
    rate = {}
    for ks in ('d', 'w+d'):
        put(400.5, 1036.5)   # distance per second of game time, read while the keys stay held: wall-clock frames vary on a busy runner, the pace does not
        keys_ev(ks.split('+'), 'keydown')
        pg.wait_for_timeout(150); a = ev("() => [__SF.P.x, __SF.P.y, __SF.GT]"); pg.wait_for_timeout(500); c = ev("() => [__SF.P.x, __SF.P.y, __SF.GT]")
        keys_ev(ks.split('+'), 'keyup')
        pg.wait_for_timeout(80); rate[ks] = math.hypot(c[0] - a[0], c[1] - a[1]) / max(1e-6, c[2] - a[2])
    check(abs(rate['w+d'] / rate['d'] - 1) < .08, 'a key pair walks at the same pace as one key (tiles per game second)', {k: round(v, 2) for k, v in rate.items()})
    # online (a stand-in session, no server): the move inputs sent to the server carry the same grid direction
    ev("""() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      window.__W = { L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }; S.owStdOnw(window.__W); }""")
    keys_ev(['w', 'd'], 'keydown'); pg.wait_for_function("() => window.__W.pending.concat(window.__sent.filter(m => m.type === 'move').flatMap(m => m.p.inputs)).some(i => i.w > 0)", timeout=20000); keys_ev(['w', 'd'], 'keyup'); pg.wait_for_timeout(80)   # the stand-in has no movement context: the step after queueing fails, so read the queued inputs (what is sent to the server)
    mv = ev("() => window.__W.pending.concat(window.__sent.filter(m => m.type === 'move').flatMap(m => m.p.inputs)).filter(i => i.w > 0).map(i => [i.x, i.y])")
    check(len(mv) > 0 and all(abs(x) < .01 and y < -.99 for x, y in mv), 'online: W+D sends the server straight-north move inputs', mv[:4])
    ev("() => { __SF.owStdOnw(null); __SF.KEYS.u = __SF.KEYS.r = 0; }")
    # walking up to a door from its middle goes in (door tile 400,1031 on the bank's south wall)
    DOOR = "() => { const d = __SF.DOORS.find(d => d.key === '400,1031'); return d ? d.key : null; }"
    check(ev(DOOR) is not None, 'the West Bank door is where the test expects it')
    OPEN = "() => !!__SF.DOORS.find(d => d.key === '400,1031').open"
    put(400.5, 1032.4)
    if ev(OPEN): pg.keyboard.press('e'); pg.wait_for_timeout(1200); check(not ev(OPEN), 'E shuts the open West Bank door', ev("() => __SF.LOG.slice(-1)[0].t"))
    pg.keyboard.press('e'); pg.wait_for_timeout(300)
    check(ev(OPEN), 'E opens the West Bank door', ev("() => __SF.LOG.slice(-1)[0].t"))
    for x0 in (400.4, 400.5, 400.6):   # the body fits through the middle of the doorway tile (a nudge round the jamb would be a shared movement change)
        put(x0, 1033.4)
        if not ev(OPEN): put(400.5, 1032.4); pg.keyboard.press('e'); pg.wait_for_timeout(300); put(x0, 1033.4)
        o = ev(OPEN); hold(['w', 'd'], 1300); c = pos()
        check(c[1] < 1030.4, f'W+D from x {x0} walks through the doorway', [round(c[0], 2), round(c[1], 2), o, ev("() => __SF.LOG.slice(-1)[0].t")])
    check(not errs, 'no page errors', errs[:3])
    b.close()
srv.shutdown()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
