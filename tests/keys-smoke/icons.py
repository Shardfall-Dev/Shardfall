# Action icons (owner 2026-12-18, src/action-icons.js, src/action-icons-art.js): every action the bar can hold shows a picture, never a
# lettered disc: its own painting, an item's backpack icon, or a shared targeting reticle with a mark. Puts each one on the real bar.
# usage: python3 tests/keys-smoke/icons.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:600]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_context(viewport={'width': 1600, 'height': 900}).new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Icon', 'template': 'warrior', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
    bars = pg.evaluate("() => __SF.actionList().filter(a => a.bar).map(a => [a.id, a.bar])")
    kinds, letters, marks = {'url': 0, 'item': 0}, [], {}
    for i in range(0, len(bars), 12):
        chunk = bars[i:i + 12]
        pg.evaluate("c => { const P = __SF.P; for (let j = 0; j < 12; j++) P.hotbar[j] = c[j] ? Object.assign({}, c[j][1]) : null; }", chunk); pg.wait_for_timeout(400)
        r = pg.evaluate("n => [...document.querySelectorAll('#abar .abs')].slice(0, n).map(b => { const i = b.querySelector('.abi'), bd = i.querySelector('.abbd'); return [i.style.backgroundImage.includes('url(') ? 'url' : i.querySelector('.abg') ? 'letters:' + i.textContent : i.children.length ? 'item' : 'empty', bd ? bd.textContent : '']; })", len(chunk))
        for (aid, _), (v, bd) in zip(chunk, r):
            if v in kinds: kinds[v] += 1
            else: letters.append(aid + ' ' + v)
            if aid.startswith('tgt:') or aid == 'act:cycle': marks[aid] = bd
    check(len(bars) > 150, 'the catalogue offers every action for the bar', len(bars))
    check(not letters, 'no action on the bar is a lettered disc (%d paintings or signs, %d item icons)' % (kinds['url'], kinds['item']), letters[:12])
    check(marks and all(marks.values()), 'every targeting action carries its mark on the shared reticle', marks)
    check(len(set(marks.values())) >= 10, 'the marks tell the targeting actions apart', sorted(set(marks.values())))
    b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: ' + str(len(fails)) if fails else 'all icon checks passed'); sys.exit(1 if fails else 0)
