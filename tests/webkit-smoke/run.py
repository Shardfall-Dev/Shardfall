# The game in WebKit, the engine inside every iPhone browser, with Playwright's iPhone 13 profile: the few things that broke there and
# nowhere else (docs/qa/IPHONE_SAFARI.md). Not a real iPhone. Nothing here depends on how fast the machine is.
#   - a tap on something that is not a button (the minimap, your own frame) does what it says: Safari makes no click for it by itself
#   - a tap or a text field cannot zoom the page, and windows measure the part of the screen Safari leaves free
#   - drop-down boxes show our ink on our paper
#   - the HUD writes only what changed (every rewrite was a repaint)
#   - sound starts at a tap, stops when the page is put away, comes back, and is started again when its clock stands still
#   - the scripts hold no syntax that Safari before 16.4 cannot read (one such line and the page stays empty)
# Run by tests/e2e/online_flow.py when E2E_WEBKIT is set (the server workflow installs WebKit), or by hand:
# usage: python3 tests/webkit-smoke/run.py Shardfall_vX.html
import functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:500]})'), flush=True)
    if not ok: fails.append(msg)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(f))); threading.Thread(target=srv.serve_forever, daemon=True).start()

code = re.sub(r'data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+', '', open(f, encoding='utf8').read())
bad = [code[max(0, m.start() - 60):m.end() + 40] for m in re.finditer(r'\(\?<[=!]', code)]
check(not bad, 'no look-behind in a regular expression (Safari before 16.4 refuses the whole script)', bad)

with sync_playwright() as p:
    ws = os.environ.get('WEBKIT_WS')   # a Playwright server that has WebKit, where this machine has none
    b = p.webkit.connect(ws) if ws else p.webkit.launch()
    ctx = b.new_context(**p.devices['iPhone 13']); pg = ctx.new_page(); pg.set_default_timeout(45000); ev = pg.evaluate
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route(re.compile(r'fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/{os.path.basename(f)}'); pg.wait_for_function("() => window.__CC && document.querySelector('[data-c=new]')")
    r = ev("""() => { const cc = document.querySelector('#cc'), s = document.createElement('select'), i = document.createElement('input'); s.innerHTML = '<option>Anniabreen</option>'; cc.append(s, i);
      const q = getComputedStyle(s), h = getComputedStyle(document.documentElement), out = { ap: q.appearance || q.webkitAppearance, bg: q.backgroundColor, ink: q.color, field: parseFloat(getComputedStyle(i).fontSize), touch: h.touchAction, vh: h.getPropertyValue('--vh').trim() }; s.remove(); i.remove(); return out; }""")
    lum = lambda c: sum(float(x) for x in re.findall(r'[\d.]+', c)[:3]) / 3
    check(r['ap'] == 'none' and lum(r['bg']) - lum(r['ink']) > 120, 'a drop-down box is dark ink on light paper', r)
    check(r['touch'] in ('pan-x pan-y', 'pan-y pan-x') and r['field'] >= 16, 'no pinch or double-tap zoom, and no zoom into a text field', r)
    check(r['vh'] == '1dvh', 'windows measure the screen that is left between the bars', r)

    check(ev("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"), 'a character starts'); pg.wait_for_function('() => !!__SF.P')
    ev("() => { const q = document.querySelector('#rot:not([hidden]) [data-a=rotok]'); if (q) q.click(); __SF.closePanel(); }")
    check(ev("() => parseFloat(getComputedStyle(document.querySelector('#chatin')).fontSize)") >= 16, 'the Say field does not zoom the page')
    pg.tap('#mini')
    try: pg.wait_for_function("() => document.body.classList.contains('scr-open')", timeout=20000); ok = True
    except Exception: ok = False
    check(ok, 'a tap on the minimap opens the map'); ev("() => __SF.ACT.scrclose({})")
    ev("() => { __SF.P.sel = null; }"); pg.tap('#me')
    try: pg.wait_for_function("() => __SF.P.sel === __SF.P", timeout=20000); ok = True
    except Exception: ok = False
    check(ok, 'a tap on your own frame targets yourself')
    try: pg.wait_for_function("() => SFXA.ctx && SFXA.ctx.state === 'running'", timeout=20000); ok = True
    except Exception: ok = False
    check(ok, 'sound runs after a tap')
    if ok:
        ev("() => { for (const k of ['hidden', 'visibilityState']) Object.defineProperty(document, k, { configurable: true, get: () => k === 'hidden' ? true : 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }")
        pg.wait_for_function("() => SFXA.ctx.state !== 'running'"); ev("() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }")
        pg.wait_for_function("() => SFXA.ctx.state === 'running'"); check(True, 'sound stops when the page is put away and comes back with it')
        ev("""() => { const c = SFXA.ctx, s = c.suspend.bind(c), at = c.currentTime; window.__again = 0; Object.defineProperty(c, 'currentTime', { configurable: true, get: () => at });
          c.suspend = () => { __again++; delete c.currentTime; delete c.suspend; return s(); }; SFXA.ensure(); }""")
        pg.wait_for_timeout(1200); ev("() => SFXA.ensure()"); pg.wait_for_function("() => __again === 1 && SFXA.ctx.state === 'running'"); check(True, 'sound whose clock stands still is started again by a tap')

    n = ev("""() => { const S = __SF; S.refreshHud(); let n = 0; const o = new MutationObserver(l => { n += l.length; }); for (const q of ['#hp', '#sp', '#mp', '#zone', '#chips', '#b-war', '#b-run', '#b-atk b']) o.observe(document.querySelector(q), { subtree: true, childList: true, characterData: true });
      for (let i = 0; i < 5; i++) S.refreshHud(); n += o.takeRecords().length; o.disconnect(); return n; }""")
    check(n == 0, 'a HUD that says the same is not written again', n)
    check(not errs, 'no page errors', errs[:3]); b.close()
print(f'{len(fails)} FAILED' if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
