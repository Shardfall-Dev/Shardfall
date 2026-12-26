# Website regression in a real browser (Python Playwright + Chrome), from the launch website audit of 2026-12-16
# (docs/audits/LAUNCH_WEBSITE_QA_2026-12-16.md).
# usage: python3 tests/site-smoke/pages.py [Shardfall_vX.html (ignored)] [/path/to/chrome] [--shots DIR]
# Builds the website and the wiki into a temporary folder, serves them, and checks:
#  - a crawl of every page of both: each loads, no page error, no console error, no failed request, every local link and
#    picture resolves, no page wider than the screen (desktop 1366 and phone 390);
#  - seven screen sizes (1920x1080, 1366x768, Steam Deck 1280x800, tablet 768x1024, iPhone 390x844, Android 360x800, 320x640):
#    home and gallery render without sideways scroll;
#  - the contents drawer on a phone: opens, the close button closes it, Escape closes it, a tap outside closes it, focus returns;
#  - the gallery: the subject filter hides other groups, a picture opens large, Escape closes it and focus returns;
#  - the home video: the box keeps 9:16 while loading, the video plays after a click, and a broken video brings back the poster
#    with a message and a direct link that can be tapped.
import sys, os, re, subprocess, tempfile, threading, functools, http.server, urllib.parse
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
shots = None
if '--shots' in args: i = args.index('--shots'); shots = args[i + 1]; del args[i:i + 2]
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.exists(chrome): chrome = '/opt/pw-browsers/chromium' if os.path.isfile('/opt/pw-browsers/chromium') else None
repo = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
root = tempfile.mkdtemp(prefix='site-pages-')
subprocess.run(['node', 'tools/site/build_site.js', root, '--strict'], cwd=repo, check=True, stdout=subprocess.DEVNULL)
subprocess.run(['node', 'tools/wiki/build_wiki.js', os.path.join(root, 'wiki')], cwd=repo, check=True, stdout=subprocess.DEVNULL)
# play/: the offline build laid out as pages.yml does (links instead of copies), so the site's offline button and the game's own
# relative asset paths are tested in their new place.
play = os.path.join(root, 'play'); os.makedirs(os.path.join(play, 'assets', 'audio'), exist_ok=True); os.makedirs(os.path.join(play, 'assets', 'music', 'v1.0.0'), exist_ok=True); os.makedirs(os.path.join(play, 'assets', 'art', 'blender'), exist_ok=True)
game = sorted((f for f in os.listdir(repo) if f.startswith('Shardfall_v') and f.endswith('.html') and '_offline' not in f), key=lambda f: [int(x) for x in re.findall(r'\d+', f)])[-1]
subprocess.run(['node', 'tools/site/lock_game.js', game, play], cwd=repo, check=True, stdout=subprocess.DEVNULL, env=dict(os.environ, PLAY_PASSWORD='pages-smoke-test'))
for src, dst in (('assets/audio/web', 'assets/audio/web'), ('assets/audio/sfx', 'assets/audio/sfx'), ('assets/audio/manifest.json', 'assets/audio/manifest.json'),
                 ('assets/music/v1.0.0/MP3', 'assets/music/v1.0.0/MP3'), ('assets/art/blender/hero3d', 'assets/art/blender/hero3d')):
    os.symlink(os.path.join(repo, src), os.path.join(play, dst))
subprocess.run(['node', 'tools/site/root_files.js', root], cwd=repo, check=True, stdout=subprocess.DEVNULL)
pages = sorted(os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/') for d, _, fs in os.walk(root) for f in fs if f.endswith('.html') and not os.path.relpath(d, root).replace(os.sep, '/').split('/')[0] in ('play', 'launch') and not f.startswith('Shardfall_v') and not re.fullmatch(r'google[0-9a-f]{16}\.html', f))   # the Search Console file is plain text, not a page

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def copyfile(self, src, dst):   # a video the browser stops reading half way is not an error
        try: super().copyfile(src, dst)
        except (BrokenPipeError, ConnectionResetError): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}/'

fails, notes = [], []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)

def watch(page, errs):
    page.route(re.compile(r'https://[^/]*cloudflareinsights\.com/'), lambda r: r.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}))   # the visitor counter is never called from tests (offline CI)
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)[:160]))
    page.on('console', lambda m: errs.append('console: ' + m.text[:160]) if m.type == 'error' else None)
    page.on('requestfailed', lambda r: errs.append('failed: ' + r.url.replace(base, '/')) if '/beta-reel.mp4' not in r.url else None)
    page.on('response', lambda r: errs.append(f'{r.status}: ' + r.url.replace(base, '/')) if r.status >= 400 and r.url.startswith(base) else None)

LINKS = """() => [...document.querySelectorAll('a[href], img[src], link[href], script[src], source[src]')].map(e => e.href || e.src).filter(Boolean)"""
WIDE = "() => document.documentElement.scrollWidth > innerWidth + 1"

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': chrome} if chrome else {}), args=['--no-sandbox'])
    # 1. crawl every page at desktop and phone width
    seen_links, broken = set(), []
    for vw, vh, tag in ((1366, 768, 'desktop'), (390, 844, 'phone')):
        ctx = b.new_context(viewport={'width': vw, 'height': vh}); pg = ctx.new_page(); bad_pages = []
        for rel in pages:
            errs = []; watch(pg, errs)
            pg.goto(base + rel, wait_until='load')
            if pg.evaluate(WIDE): errs.append('wider than the screen')
            if tag == 'desktop':
                for u in pg.evaluate(LINKS):
                    if not u.startswith(base): continue
                    u = u.split('#')[0]
                    if u in seen_links: continue
                    seen_links.add(u); path = urllib.parse.unquote(u[len(base):]) or 'index.html'
                    f = os.path.join(root, path, 'index.html') if path.endswith('/') or path == '' else os.path.join(root, path)
                    if not os.path.exists(f): broken.append(f'{rel} -> {path}')
            if errs: bad_pages.append(f'{rel}: ' + '; '.join(sorted(set(errs)))[:240])
            pg.close(); pg = ctx.new_page()
        check(not bad_pages, f'{tag} {vw}px: {len(pages)} pages load with no page error, console error, failed request or sideways scroll' + ('\n   ' + '\n   '.join(bad_pages[:12]) if bad_pages else ''))
        ctx.close()
    check(not broken, f'link crawl: {len(seen_links)} local links and pictures all resolve' + ('\n   ' + '\n   '.join(broken[:12]) if broken else ''))

    # 2. seven screen sizes
    sizes = [(1920, 1080), (1366, 768), (1280, 800), (768, 1024), (390, 844), (360, 800), (320, 640)]
    for vw, vh in sizes:
        ctx = b.new_context(viewport={'width': vw, 'height': vh}); pg = ctx.new_page(); bad = []
        for rel in ('index.html', 'screenshots/index.html', 'news/index.html', 'wiki/weapons.html'):
            pg.goto(base + rel, wait_until='load')
            if pg.evaluate(WIDE): bad.append(rel)
            if shots and rel == 'index.html': os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, f'home-{vw}x{vh}.png'))
        check(not bad, f'{vw}x{vh}: home, gallery, news and a wiki table page fit the screen ' + str(bad))
        ctx.close()

    # 3. the contents drawer on a phone
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); pg.goto(base + 'law/index.html')
    btn = pg.locator('.contents-btn'); side = pg.locator('#contents')
    btn.click(); ok_open = side.is_visible() and btn.get_attribute('aria-expanded') == 'true'
    pg.locator('.side-close').click(); ok_close = not side.is_visible() and btn.get_attribute('aria-expanded') == 'false'
    focus_back = pg.evaluate("document.activeElement && document.activeElement.classList.contains('contents-btn')")
    btn.click(); pg.keyboard.press('Escape'); ok_esc = not side.is_visible()
    btn.click(); pg.mouse.click(20, 600); ok_out = not side.is_visible()
    btn.click(); [pg.keyboard.press('Tab') for _ in range(30)]; ok_trap = pg.evaluate("document.getElementById('contents').contains(document.activeElement)")
    pg.keyboard.press('Escape')
    check(ok_open and ok_close and focus_back and ok_esc and ok_out and ok_trap,
          f'phone drawer: opens {ok_open}, close button {ok_close}, focus back {focus_back}, Escape {ok_esc}, tap outside {ok_out}, focus kept inside {ok_trap}')
    ctx.close()

    # 4. the gallery
    ctx = b.new_context(viewport={'width': 1366, 'height': 900}); pg = ctx.new_page(); pg.goto(base + 'screenshots/index.html')
    groups = pg.locator('.gal-group').count(); fb = pg.locator('.gal-filter button').nth(1)
    fb.click(); shown = pg.evaluate("[...document.querySelectorAll('.gal-group')].filter(g => !g.hidden).length")
    pg.locator('.gal-filter button').first.click(); allshown = pg.evaluate("[...document.querySelectorAll('.gal-group')].filter(g => !g.hidden).length")
    link = pg.locator('.shot-link').first; link.click(); pg.wait_for_timeout(300)
    opened = pg.evaluate("(() => { const d = document.querySelector('dialog.lightbox'); const i = d && d.querySelector('img'); return !!(d && d.open && i.complete && i.naturalWidth > 800); })()")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    closed = pg.evaluate("!document.querySelector('dialog.lightbox').open && document.activeElement.classList.contains('shot-link')")
    check(groups > 1 and shown == 1 and allshown == groups and opened and closed, f'gallery: {groups} groups, filter shows one ({shown}), All shows all ({allshown}), picture opens large {opened}, Escape closes and returns focus {closed}')
    ctx.close()

    # 5. the home video: plays after a click; a broken file brings the poster back with a message
    for broken_video in (False, True):
        ctx = b.new_context(viewport={'width': 1366, 'height': 900}); pg = ctx.new_page()
        if broken_video: pg.route('**/beta-reel.mp4', lambda r: r.fulfill(status=404, body='gone'))
        pg.goto(base + 'index.html'); box = pg.locator('.video').first
        h0 = box.bounding_box()['height']; pg.locator('.play-tr').click(); pg.wait_for_timeout(1500)
        h1 = box.bounding_box()['height']
        if not broken_video:
            st = pg.evaluate("(() => { const v = document.querySelector('.video video'); return v ? { t: v.currentTime, err: !!v.error } : null; })()")
            check(st and not st['err'] and abs(h1 - h0) < 12, f'video: plays after a click (video element {bool(st)}, error {st and st["err"]}) and keeps its height ({h0:.0f} -> {h1:.0f} px)')
        else:
            msg = pg.locator('.vid-msg').count() == 1 and pg.locator('.video img').count() == 1 and pg.locator('.vid-msg a').count() == 1
            if msg: pg.locator('.vid-msg a').click(trial=True, timeout=3000)   # nothing may lie over the direct link
            check(msg and abs(h1 - h0) < 60, f'video error: the poster comes back with a message and a direct link {msg} (height {h0:.0f} -> {h1:.0f} px)')
        ctx.close()
    # 5b. where a visitor came from goes along to the game, over other pages and a reload, and stays out of the address and the browser
    def ways(start, referer=None, steps=()):
        ctx = b.new_context(viewport={'width': 1366, 'height': 900}); got = []
        ctx.route('https://test.anniabreen.com/**', lambda r: (got.append(r.request.url), r.fulfill(status=200, content_type='text/html', body='<p>game</p>')))
        pg = ctx.new_page(); pg.goto(base + start, referer=referer) if referer else pg.goto(base + start)
        for s in steps:
            if s == 'reload': pg.reload()
            else: pg.evaluate("h => [...document.querySelectorAll('a')].find(a => a.href.split('?')[0].endsWith(h)).click()", s); pg.wait_for_load_state('load'); pg.wait_for_timeout(200)
        clean = 'from=' not in pg.url and pg.evaluate("localStorage.length + sessionStorage.length") == 0
        pg.evaluate("[...document.querySelectorAll('a')].find(a => a.href.startsWith('https://test.anniabreen.com')).click()"); pg.wait_for_url('https://test.anniabreen.com/**'); ctx.close()
        return urllib.parse.parse_qs(urllib.parse.urlparse(got[0]).query).get('from', [None])[0], clean
    came = [ways('index.html', 'https://www.youtube.com/'), ways('index.html?utm_source=discord', None, ['faq.html', 'reload']), ways('index.html', 'https://www.reddit.com/', ['faq.html', 'about/index.html']), ways('index.html')]
    check(came == [('www.youtube.com', True), ('discord', True), ('www.reddit.com', True), (None, True)], f'the site that led here goes along when Play is pressed, and nothing is stored {came}')
    # 6. the offline build at /play/: loads with every asset found; old addresses forward to the new places
    ctx = b.new_context(viewport={'width': 1366, 'height': 768}); pg = ctx.new_page(); errs = []; watch(pg, errs)
    pg.goto(base + 'play/', wait_until='load'); locked = pg.locator('canvas').count() == 0 and pg.locator('#pw').count() == 1
    pg.fill('#pw', 'not-the-password'); pg.click('#go'); pg.wait_for_timeout(2500); refused = 'not right' in pg.inner_text('#msg')
    check(locked and refused, f'/play/ is locked: a password page, no game, a wrong password refused (locked {locked}, refused {refused})')
    pg.fill('#pw', 'pages-smoke-test'); pg.click('#go'); pg.wait_for_timeout(12000)
    title = pg.title(); errs = [e for e in errs if not e.startswith('console:')]
    check('Anniabreen Online v' in title and pg.locator('canvas').count() > 0 and not errs, f'with the password the offline build at /play/ opens ("{title}") with no failed request or page error ' + str(errs[:5]))
    pg.goto(base + 'play/', wait_until='load'); pg.wait_for_timeout(10000)
    check(pg.locator('canvas').count() > 0, 'the browser remembers the password on the next visit')
    pg.goto(base + 'launch/faq.html'); pg.wait_for_timeout(500); moved = pg.url.endswith('/faq.html') and '/launch/' not in pg.url
    pg.goto(base + game); pg.wait_for_timeout(500); gmoved = pg.url.rstrip('/').endswith('/play')
    check(moved and gmoved, f'old addresses forward: /launch/faq.html -> {pg.url if not moved else "/faq.html"}, /{game} -> /play/ {gmoved}')
    ctx.close()
    b.close()
srv.shutdown()
print(f'{len(fails)} failure(s)')
sys.exit(1 if fails else 0)
