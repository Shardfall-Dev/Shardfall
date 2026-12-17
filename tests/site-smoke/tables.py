# Website and wiki tables fit the page (Python Playwright + Chrome), 2026-12-16.
# usage: python3 tests/site-smoke/tables.py [Shardfall_vX.html (ignored)] [/path/to/chrome] [--shots DIR]
# Builds the website (tools/site) and the player wiki (tools/wiki) into a temporary folder, serves it, and opens every page that
# has a table at desktop (1280 px) and phone (390 px) width. Fails when a table is wider than its box (sideways scroll), the page
# is wider than the screen, or a cell is squeezed (more than six lines tall but narrower than nine letters: the owner saw Magery
# rows hundreds of pixels tall). site/src/js/site.js fits such tables: compact first, then one card per row.
import sys, os, subprocess, tempfile, threading, functools, http.server
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
shots = None
if '--shots' in args: i = args.index('--shots'); shots = args[i + 1]; del args[i:i + 2]
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
repo = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
root = tempfile.mkdtemp(prefix='site-tables-')
subprocess.run(['node', 'tools/site/build_site.js', os.path.join(root, 'launch')], cwd=repo, check=True, stdout=subprocess.DEVNULL)
subprocess.run(['node', 'tools/wiki/build_wiki.js', os.path.join(root, 'wiki')], cwd=repo, check=True, stdout=subprocess.DEVNULL)
pages = sorted(os.path.relpath(os.path.join(d, f), root) for d, _, fs in os.walk(root) for f in fs
               if f.endswith('.html') and '<table' in open(os.path.join(d, f), encoding='utf8').read())
assert pages, 'no page with a table was built'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}/'

PROBE = """() => {
  const out = { squeezed: [], wide: [], page: document.documentElement.scrollWidth > innerWidth + 1, n: 0 };
  document.querySelectorAll('table').forEach((t, i) => {
    if (!t.offsetParent) return; out.n++;
    if (t.getBoundingClientRect().width > t.parentElement.clientWidth + 1) out.wide.push(i);
    const cs = getComputedStyle(t), em = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight) || em * 1.4;
    t.querySelectorAll('td').forEach(c => { const r = c.getBoundingClientRect(); if (r.height > lh * 6.5 && r.width < em * 9) out.squeezed.push(i + ': ' + c.textContent.trim().slice(0, 30)); });
  });
  return out;
}"""
fails, checked = [], 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    for w, h, tag in ((1280, 900, 'desktop'), (390, 844, 'phone')):
        pg = b.new_page(viewport={'width': w, 'height': h})
        for f in pages:
            pg.goto(base + f, wait_until='load'); pg.wait_for_timeout(80)
            r = pg.evaluate(PROBE); checked += r['n']
            if r['wide'] or r['squeezed'] or r['page']:
                fails.append(f'{tag} {f}: wider than its box {r["wide"]}, squeezed {r["squeezed"][:2]}, page wider than screen {r["page"]}')
        if shots:
            os.makedirs(shots, exist_ok=True)
            for f in ('wiki/magery.html', 'wiki/weapons.html'):
                pg.goto(base + f); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('table').scrollIntoView()")
                pg.screenshot(path=os.path.join(shots, f'{os.path.basename(f)[:-5]}-{tag}.png'))
        pg.close()
    b.close()
srv.shutdown()
for m in fails: print('FAIL', m)
print(f'{"FAIL" if fails else "ok"}: {len(pages)} pages, {checked} tables at desktop and phone width; {len(fails)} problems')
sys.exit(1 if fails else 0)
