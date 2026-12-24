# Drag to bar (owner 2026-12-23, src/touchui.js): skill squares, skill rows, spell signs and backpack items dragged onto the action bar,
# with the mouse and with a finger, in the real built page. Automated browser play; nothing is claimed about real devices.
# usage: python3 tests/keys-smoke/dragbar.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    for w, h, touch in ((1280, 800, False), (844, 390, True)):
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); ev = pg.evaluate
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + f); pg.wait_for_timeout(500); ev('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
        ev("o => __CC.quick(o)", {'name': 'Drag', 'template': 'mage'}); pg.wait_for_timeout(1000)
        ev("() => { __SF.closePanel(); __SF.P.hotbar.fill(null); }"); pg.wait_for_timeout(300)
        cdp = ctx.new_cdp_session(pg) if touch else None; who = 'finger' if touch else 'mouse'
        def tp(kind, at=None): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if at is None else [{'x': at[0], 'y': at[1]}]})
        def mid(sel):
            el = pg.locator(sel).first; el.scroll_into_view_if_needed(); r = el.bounding_box(); return r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
        def drag(src, i, hold=30):
            a = mid(src); c = mid(f'#abar .abs[data-i="{i}"]')   # the slot first scrolls nothing: the bar is fixed
            a = mid(src)
            if touch:
                tp('touchStart', a); pg.wait_for_timeout(hold)
                for n in range(1, 13): tp('touchMove', (a[0] + (c[0] - a[0]) * n / 12, a[1] + (c[1] - a[1]) * n / 12)); pg.wait_for_timeout(16)
                tp('touchEnd')
            else:
                pg.mouse.move(*a); pg.mouse.down(); pg.mouse.move(*c, steps=10); pg.mouse.up()
            pg.wait_for_timeout(350)
        slot = lambda i: ev(f"() => __SF.P.hotbar[{i}]")
        clean = lambda: ev("() => !document.body.classList.contains('dragging') && !document.getElementById('abghost') && !document.getElementById('tusheet')")
        ev("() => __SF.openPanel('skills')"); pg.wait_for_timeout(400)
        check(pg.locator('#panel .tusq').count() > 10 and pg.locator('#panel .tusq[data-skill=tactics]').count() == 0, who + ': usable skills have a square, passive ones none')
        sq = '#panel .tusq[data-skill=hiding]'; hide = {'k': 'act', 'id': 'hide'}
        drag(sq, 2); check(slot(2) == hide and clean(), who + ': a skill square dragged onto slot 3', slot(2))
        check(ev("() => !__SF.P.hidden && !document.getElementById('panel').hidden"), who + ': the drag used nothing and left the window open')
        drag('#panel .row:has(.tusq[data-skill=hiding]) .nm', 3, hold=750); check(slot(3) == hide and clean(), who + ': the skill row, held then moved', slot(3))
        if touch:
            pg.locator(sq).scroll_into_view_if_needed(); at = mid('#panel .row:has(.tusq[data-skill=hiding]) .nm'); s0 = ev("() => document.querySelector('#panel .pb').scrollTop")
            tp('touchStart', at)
            for n in range(1, 9): tp('touchMove', (at[0], at[1] - 15 * n)); pg.wait_for_timeout(16)
            tp('touchEnd'); pg.wait_for_timeout(500)
            check(ev("() => document.querySelector('#panel .pb').scrollTop") != s0 and clean(), 'finger: a swipe still scrolls the window')
        pg.locator(sq).scroll_into_view_if_needed(); (pg.locator(sq).tap if touch else pg.locator(sq).click)(); pg.wait_for_timeout(200)
        check(pg.locator('#tusheet').count() == 1, who + ': a tap on the square opens Add to bar'); ev("() => __SF.tuSheetClose()")
        ev("() => __SF.openPanel('spells')"); pg.wait_for_timeout(400)
        drag('#panel img[data-msp][draggable=true]', 4, hold=750); check((slot(4) or {}).get('k') == 'spell' and clean(), who + ': a spell sign', slot(4))
        ev("() => { __SF.SF.addItem(__SF.P.pack, __SF.SF.newItem('bandage', 5)); __SF.openPanel('bag'); }"); pg.wait_for_timeout(400)
        uid = ev("() => __SF.P.pack.items.find(i => i.id === 'bandage').uid")
        drag(f'#panel [data-drag="pack:{uid}"]', 5, hold=450); check(slot(5) == {'k': 'item', 'id': 'bandage'} and clean(), who + ': a backpack item, the window in the way', slot(5))
        ctx.close()
    check(not errs, 'no page errors', errs)
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
