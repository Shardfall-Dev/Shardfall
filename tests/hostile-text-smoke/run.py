# Player-written text is shown, never run (PL-05-04):  python3 tests/hostile-text-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# Names, maker's marks, a signed book, a pet, chat and the log all hold markup that would add an image and run a script if any window put it in
# the page unescaped. Every window the game has is opened with them; no such image may ever appear in the page, and the text itself must be readable.
import sys, os, json, threading, http.server
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
src = open(f, encoding='utf-8').read(); i = src.rindex('}\n</script>'); page = (src[:i] + 'window.__in = s => eval(s);\n' + src[i:]).encode()   # a way into the page's own scope, in this copy only
class Handler(http.server.SimpleHTTPRequestHandler):
  def __init__(self, *a, **k): super().__init__(*a, directory=os.path.dirname(f), **k)
  def log_message(self, *a): pass
  def do_GET(self):
    if self.path != '/': return super().do_GET()
    self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(page))); self.end_headers(); self.wfile.write(page)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:900]))
  if not c: fails.append(msg)
WATCH = """window.__bad = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) for (const x of [n, ...n.querySelectorAll('img')])
  if (x.tagName === 'IMG' && x.getAttribute('src') === 'x') __bad.push((x.closest('[id]') || {}).id + ': ' + (x.parentElement ? x.parentElement.outerHTML.slice(0, 160) : '')); }).observe(document, { childList: true, subtree: true });"""
SETUP = """(() => { const H = '<img src=x onerror="window.__ran=1">'; P.name = 'Tess' + H;
  const add = (id, o) => { const it = SF.newItem(id, 1); Object.assign(it, o); SF.addItem(P.pack, it); return it; };
  add('dagger', { q: 2, mk: 'Osric' + H, maker: 'Osric' + H, creatorName: 'Osric' + H }); add('robe', { mk: 'Ana' + H }); const b = add('book', { title: 'T' + H, by: 'B' + H, signed: true, pages: ['P' + H] }); window.__book = b.uid;
  log('Heard ' + H, '#fff'); return Object.keys(PANELS); })()"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1100, 'height': 760}); pg.add_init_script(WATCH)
  pg.goto('http://127.0.0.1:%d/' % srv.server_address[1]); pg.wait_for_timeout(500); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  keys = pg.evaluate('s => __in(s)', SETUP); check(len(keys) > 30, 'the windows are listed', keys)
  shown = {}
  for k in keys:
    pg.evaluate("k => __in(\"(() => { if ('\" + k + \"' === 'book') { BK.uid = window.__book; BK.page = 0; } try { openPanel('\" + k + \"'); renderPanel(true); } catch (e) { } })()\")", k)
    shown[k] = pg.evaluate("(document.querySelector('#panel') || {}).innerText || ''")
  pg.evaluate("s => __in(s)", "closePanel(); uiOpen('eqwin'); say(P, 'hi <img src=x onerror=1>', 3); GM && gmSay && gmSay('x <img src=x onerror=1>')"); pg.wait_for_timeout(700)
  check('<img src=x' in shown.get('book', ''), 'the book shows the text as it was written', shown.get('book', '')[:200])
  check('<img src=x' in pg.evaluate("document.querySelector('#log').innerText + document.body.innerText"), 'the log shows it as text')
  bad = pg.evaluate('window.__bad'); check(not bad, 'no window put player text into the page as markup (%d windows)' % len(keys), bad)
  check(pg.evaluate('window.__ran') is None, 'no script ran'); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % len(fails)); sys.exit(1 if fails else 0)
