# Rename check (Shardfall -> Anniabreen Online): the player-facing name is new, but a save made by a build with the old name
# must still load, because the localStorage keys are unchanged.
# usage: python3 tests/rename-smoke/run.py NEW_BUILD.html OLD_BUILD.html [/path/to/chrome]
#   OLD_BUILD is any build from before the rename, e.g. `git show <commit before rename>:Shardfall_v0.300.html > /tmp/old.html`
import os, sys, json
from playwright.sync_api import sync_playwright
new, old = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
chrome = sys.argv[3] if len(sys.argv) > 3 else '/usr/bin/google-chrome'
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); errs = []
    pg = b.new_context(viewport={'width': 1280, 'height': 720}).new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    # 1. an old build makes a character and saves it
    pg.goto('file://' + old); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['magery', 50], ['healing', 30], ['meditation', 20]]}); pg.wait_for_timeout(900)
    pg.evaluate("() => { const S = __SF; S.P.pack.items.push(S.SF.newItem('gold', 777)); S.save(); }")
    raw = pg.evaluate("() => localStorage.getItem('shardfall.save.v1')")
    check(bool(raw), 'the old build wrote a save under shardfall.save.v1')
    # 2. the renamed build loads it
    pg.goto('file://' + new); pg.wait_for_timeout(500)
    pg.evaluate("r => localStorage.setItem('shardfall.save.v1', r)", raw); pg.reload(); pg.wait_for_timeout(600)
    check(pg.title().startswith('Anniabreen Online v'), 'the page title carries the new name', pg.title())
    brand = pg.evaluate("() => (document.querySelector('.ccbrand h1') || {}).textContent")
    check(brand == 'Anniabreen Online', 'the title screen shows the new name', brand)
    check('Shardfall' not in pg.evaluate("() => document.body.innerText"), 'no old name on the title screen')
    pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
    # 877 = 100 starting gold + the 777 the old build was given
    st = pg.evaluate("() => ({ n: __SF.P.name, g: __SF.P.pack.items.filter(i => i.id === 'gold').reduce((a, i) => a + i.qty, 0) })")
    check(st['n'] == 'Tess' and st['g'] == 877, 'the old save loads unchanged in the renamed build', st)
    check(not errs, 'no page errors', errs[:3])
    b.close()
sys.exit(1 if fails else 0)
