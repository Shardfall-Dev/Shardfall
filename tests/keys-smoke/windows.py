# Player-experience QA 2026-12-18 (docs/qa/2026-12-18-player-experience.md UX-05, UX-06, UX-10): walking and chat with windows open,
# in the real built page with real key and mouse events (served over http so the world draws).
#   UX-05: opening the backpack, Character, journal or skills while walking (keys held or right mouse held) keeps walking.
#   UX-06: Enter opens chat with ordinary windows open; a focused button in a window still takes Enter; Escape ends typing first,
#          then closes the window on top.
#   UX-10: the full-screen world map stops walking (keys and the controller stick); closing it walks again.
#   online (a stand-in session: the page's own online key filter, no server): the held walking key survives a window opening, and
#          Enter opens chat (it was held back by the online key filter). Checked against a real local server too (README vNEXT).
# usage: python3 tests/keys-smoke/windows.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json, threading, functools, http.server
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
PAD = """() => { const pad = { id: 'Xbox test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("(" + PAD + ")()")
    pg.goto(url); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Walker', 'template': 'swordsman'}); pg.wait_for_timeout(1000)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    pos = lambda: ev("() => [__SF.P.x, __SF.P.y]")
    moved = lambda a, c: abs(c[0] - a[0]) + abs(c[1] - a[1])
    panel = lambda: ev("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
    eqopen = lambda: ev("() => !document.getElementById('eqwin').hidden")
    fresh = lambda: ev("() => { __SF.P.stam = 999; __SF.P.sprintOn = false; }")
    def free_spot():
        for key in ('s', 'd', 'w', 'a'):
            fresh(); a = pos(); k.down(key); pg.wait_for_timeout(300); k.up(key); pg.wait_for_timeout(150)
            if moved(a, pos()) > .3: return key
    free_spot()
    # Steam Deck size (this page is 1280x800): the backpack on its own opens above the hotbar, every slot stays visible and on top
    k.press('b'); pg.wait_for_timeout(350)
    hb = ev("() => { const p = document.getElementById('panel').getBoundingClientRect(), a = document.getElementById('abar'), r = a && a.getBoundingClientRect(); return r && r.width ? { panel: [p.left, p.top, p.right, p.bottom], abar: [r.left, r.top, r.right, r.bottom] } : null; }")
    over = hb and hb['panel'][0] < hb['abar'][2] and hb['abar'][0] < hb['panel'][2] and hb['panel'][1] < hb['abar'][3] and hb['abar'][1] < hb['panel'][3]
    check(panel() == 'bag' and not over, 'at 1280x800 the backpack opens clear of the hotbar (it covered slots 6-12)', hb)
    k.press('Escape'); pg.wait_for_timeout(150); ev("() => __SF.closePanel()")
    def walk_through(key, wkey, label):
        """hold a walking key, open a window with its key mid-walk, and measure the walk after the window opened"""
        fresh(); k.down(wkey); pg.wait_for_timeout(250); k.press(key); pg.wait_for_timeout(120)
        a = pos(); pg.wait_for_timeout(500); d = moved(a, pos()); k.up(wkey); pg.wait_for_timeout(150)
        return d
    # --- UX-05: windows opened mid-walk ---
    for key, what, opened, back in (('b', 'backpack', lambda: panel() == 'bag', 'a'), ('c', 'Character window', eqopen, 'd'), ('l', 'journal', lambda: panel() == 'journal', 'a'), ('k', 'skills', lambda: panel() == 'skills', 'd')):
        d = walk_through(key, back, what); check(opened() and d > .8, f'holding a walking key, opening the {what} keeps walking', [opened(), round(d, 2)])
        if key == 'c': k.press('c')
        else: k.press('Escape')
        pg.wait_for_timeout(120)
    ev("() => { __SF.closePanel(); }"); pg.wait_for_timeout(100)
    # right mouse held on the world, the backpack opened by its key
    fresh(); pg.mouse.move(980, 300); pg.mouse.down(button='right'); pg.wait_for_timeout(250); k.press('b'); pg.wait_for_timeout(120)
    a = pos(); pg.wait_for_timeout(500); d = moved(a, pos()); pg.mouse.up(button='right'); pg.wait_for_timeout(150)
    check(panel() == 'bag' and d > .8, 'right mouse walking, opening the backpack keeps walking', [panel(), round(d, 2)])
    a = pos(); pg.wait_for_timeout(300); check(moved(a, pos()) < .05, 'and letting go of the right button stops', moved(a, pos()))
    # --- UX-06: Enter chats with ordinary windows open ---
    if not eqopen(): k.press('c'); pg.wait_for_timeout(120)
    ev("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()")
    check(panel() == 'bag' and eqopen(), 'Character and backpack both open')
    k.press('Enter'); pg.wait_for_timeout(150)
    check(ev("() => __SF.CHAT.open && document.activeElement === document.getElementById('chatin')"), 'Enter opens chat with Character and backpack open')
    k.type('wasd'); a = pos(); pg.wait_for_timeout(250); check(moved(a, pos()) < .05, 'typing in chat walks nowhere', moved(a, pos()))
    k.press('Escape'); pg.wait_for_timeout(120)
    check(not ev("() => __SF.CHAT.open") and panel() == 'bag' and eqopen(), 'the first Escape only ends typing (windows stay)', [ev("() => __SF.CHAT.open"), panel(), eqopen()])
    k.press('Escape'); pg.wait_for_timeout(120)
    check(not ev("() => __SF.CHAT.open") and (panel() is None) != (not eqopen()), 'the next Escape closes one window, the top one', [panel(), eqopen()])
    # a focused button inside a window keeps Enter for itself (keyboard players press it)
    ev("() => __SF.openPanel('bag')"); pg.wait_for_timeout(150)
    has_btn = ev("() => { const b = document.querySelector('#panel button:not(.x)'); if (!b) return false; b.focus(); return document.activeElement === b; }")
    if has_btn:
        k.press('Enter'); pg.wait_for_timeout(150)
        check(not ev("() => __SF.CHAT.open"), 'Enter on a focused button in a window presses the button, it does not open chat')
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    if eqopen(): k.press('c'); pg.wait_for_timeout(120)
    # C focuses the Character window's own frame: Enter from there speaks too
    k.press('c'); pg.wait_for_timeout(150); k.press('Enter'); pg.wait_for_timeout(150)
    check(ev("() => __SF.CHAT.open"), 'C then Enter (focus on the window frame) opens chat'); k.press('Escape'); pg.wait_for_timeout(100)
    if eqopen(): k.press('c'); pg.wait_for_timeout(120)
    # --- typing in a window's field never walks, nor opens chat (the backpack search, the skills search, the Controls search) ---
    for pnl, sel in (('bag', '#bagq'), ('skills', '#skq'), ('keys', '#panel [data-kbq]')):
        ev(f"() => __SF.openPanel('{pnl}')"); pg.wait_for_timeout(200)
        if not ev(f"() => !!document.querySelector('{sel}')"):
            if pnl == 'bag':
                k.press('c'); pg.wait_for_timeout(200)   # the backpack's search lives on the Character window's bag in some layouts
            if not ev(f"() => !!document.querySelector('{sel}')"): check(False, f'{pnl}: search field {sel} found'); continue
        pg.locator(sel).first.click(); a = pos(); k.type('wasd'); k.press('Enter'); pg.wait_for_timeout(300)
        check(moved(a, pos()) < .05 and not ev("() => __SF.CHAT.open"), f'typing wasd + Enter in the {pnl} search walks nowhere and opens no chat', [moved(a, pos()), ev("() => __SF.CHAT.open")])
        ev(f"() => {{ const i = document.querySelector('{sel}'); i.value = ''; i.dispatchEvent(new Event('input', {{ bubbles: true }})); i.blur(); __SF.closePanel(); }}"); pg.wait_for_timeout(100)
        if eqopen(): k.press('c'); pg.wait_for_timeout(120)
    # --- UX-10: the full-screen map stops walking ---
    fresh(); k.press('m'); pg.wait_for_timeout(200); check(ev('() => __SF.SCREEN') == 'map', 'M opens the map')
    a = pos(); k.down('d'); pg.wait_for_timeout(500); k.up('d'); d = moved(a, pos())
    check(d < .05, 'holding a walking key behind the full-screen map walks nowhere', round(d, 3))
    ev("() => { window.__pad.axes[0] = .95; }"); pg.wait_for_timeout(150); a = pos(); pg.wait_for_timeout(450); d = moved(a, pos()); ev("() => { window.__pad.axes[0] = 0; }"); pg.wait_for_timeout(150)
    check(d < .05, 'the controller stick behind the map walks nowhere', round(d, 3))
    fresh(); k.down('d'); pg.wait_for_timeout(150); k.press('m'); pg.wait_for_timeout(150); check(not ev('() => __SF.SCREEN'), 'M closes the map')
    a = pos(); pg.wait_for_timeout(400); d = moved(a, pos()); k.up('d'); pg.wait_for_timeout(150)
    check(d > .5, 'a walking key still held when the map closes walks again', round(d, 2))
    # --- online (stand-in session): the key filter keeps a held walking key through a window opening ---
    ev("""() => { const S = __SF; window.__sent = [];
      const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); }""")
    k.down('d'); pg.wait_for_timeout(120); k.press('b'); pg.wait_for_timeout(120); k.press('c'); pg.wait_for_timeout(120)
    st = ev("() => [__SF.KEYS.r, document.getElementById('panel').dataset.kind, !document.getElementById('panel').hidden, !document.getElementById('eqwin').hidden]")
    k.up('d'); pg.wait_for_timeout(100)
    check(st[0] == 1 and st[2] and st[3], 'online: the backpack and Character windows open mid-walk and the walking key stays held', st)
    check(ev("() => __SF.KEYS.r") == 0, 'online: letting go stops')
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }"); k.press('b'); pg.wait_for_timeout(120)
    ev("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()"); k.press('Enter'); pg.wait_for_timeout(150)
    check(ev("() => __SF.CHAT.open"), 'online: Enter opens chat (the online key filter used to hold Enter back, so nobody could talk on a computer)')
    k.press('Escape'); pg.wait_for_timeout(100); ev("() => __SF.closePanel()")
    ev("() => __SF.owStdOnw(null)")
    check(not errs, 'no page errors', errs)
    b.close()
srv.shutdown()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
