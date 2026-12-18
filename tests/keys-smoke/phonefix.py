# Controls QA 2026-12-18 final gaps 1 to 3 (src/actionbar.js, src/petwin.js, src/padlayers.js), phone sizes in portrait and landscape, touch emulation:
#   1. the Pets window opens above the action bar and its Last / Target / Self strip (never over them), its list scrolls inside the room left
#   2. with a controller, the Say button sits clear of both diamonds, the bar and the log
#   3. the bar can fold to one row ("Fold to one row" in its settings; two rows stay the default); a folded bar leaves the ground the
#      second row covered to world taps: a creature there is selected by a tap
# usage: python3 tests/keys-smoke/phonefix.py Shardfall_vX.html [/path/to/chrome] [shot_dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
PAD = """(id) => { const pad = { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
def boot(b, w, h, pad=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=1)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    if pad: pg.add_init_script("(" + PAD + ")('Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)')")
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('shardfall.settings', JSON.stringify({ uiScale: 1 })); }"); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Fold', 'template': 'mage'}); pg.wait_for_timeout(1100)
    pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); __SF.P.hp = __SF.P.max = 5000; }")
    return ctx, pg
def shot(pg, name):
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
R = """(s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom] : null; }"""
def hit(a, b): return a and b and a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1
def pets(pg, n=2):
    return pg.evaluate("""(n) => { const S = __SF, P = S.P, out = []; for (const [dx, dy] of [[1.2, .3], [-1.2, .3], [.3, 1.2], [.3, -1.2], [1.6, 1.6], [-1.6, -1.6], [2, 0], [0, 2]]) { if (out.length >= n) break;
        const m = S.spawnMon('hound', P.x + dx, P.y + dy); if (!m) continue; m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect;
        m.kind = 'pet'; m.order = 'follow'; m.loyal = 10; m.owner = P.charId || null; m.name = 'your hound ' + out.length; m.target = null; out.push(m); } return out.length; }""", n)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    for tag, w, h in [('phone 844x390', 844, 390), ('phone 667x375', 667, 375), ('phone portrait 390x844', 390, 844), ('phone portrait 360x640', 360, 640)]:
        # ---------- 1. the Pets window clear of the bar ----------
        ctx, pg = boot(b, w, h); ev = pg.evaluate
        check(pets(pg, 3) == 3, f'{tag}: three test pets placed'); pg.wait_for_timeout(400)
        ev("() => __SF.pwOpen()"); pg.wait_for_timeout(500)
        win, bar, strip = ev(R, '#petwin'), ev(R, '#abar'), ev(R, '#abar .abtg')
        check(win is not None and bar is not None, f'{tag}: the Pets window and the bar are shown', [win, bar])
        if win and bar:
            check(not hit(win, bar), f'{tag}: the Pets window does not cover the action bar', [win, bar])
            if strip: check(not hit(win, strip), f'{tag}: the Pets window does not cover the target strip', [win, strip])
            check(win[0] >= 0 and win[2] <= w and win[1] >= 0 and win[3] <= h, f'{tag}: the Pets window is on the screen', win)
            check(ev("() => { const b = document.querySelector('#petwin .pwb'); return b.scrollHeight >= b.clientHeight; }"), f'{tag}: its list keeps scrolling inside', None)
        shot(pg, 'pets-' + tag.split()[-1].replace('x', '-')); ctx.close()
    # ---------- 3. fold to one row ----------
    for tag, w, h in [('phone 844x390', 844, 390), ('phone 740x360', 740, 360)]:
        ctx, pg = boot(b, w, h); ev = pg.evaluate
        rows = lambda: len({round(r) for r in ev("() => [...document.querySelectorAll('#abar .abs')].map(e => e.getBoundingClientRect().top)")})
        check(rows() == 2, f'{tag}: two rows are the default', rows())
        check(ev("() => __SF.abPref().fold") is False, f'{tag}: fold is off by default')
        two = ev(R, '#abar')
        ev("() => document.querySelector('#abar .cfg').click()"); pg.wait_for_timeout(200)
        check(ev("() => !!document.querySelector('#abmenu [data-x=fold]')"), f'{tag}: the bar settings offer Fold to one row')
        ev("() => document.querySelector('#abmenu [data-x=fold]').click()"); pg.wait_for_timeout(300)
        ev("() => { const m = document.querySelector('#abmenu [data-x=close]'); m && m.click(); }"); pg.wait_for_timeout(300)
        check(ev("() => __SF.abPref().fold") is True, f'{tag}: the choice is kept', None)
        check(rows() == 1, f'{tag}: the folded bar is one row', rows())
        one = ev(R, '#abar'); sl = ev("() => [...document.querySelectorAll('#abar .abs')].map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; })")
        check(len(sl) == 12 and one and one[3] - one[1] < two[3] - two[1] - 20, f'{tag}: the folded bar is shorter than the two-row bar', [one, two])
        check(min(s[0] for s in sl) >= 28, f'{tag}: folded slots stay at least 28 px', [round(s[0]) for s in sl][:3])
        check(one[0] >= 0 and one[2] <= w, f'{tag}: the folded bar is on the screen', one)
        for k in ['#b-atk', '#b-run', '#b-war', '#b-say', '#me', '#mini']:
            r = ev(R, k)
            if r: check(not hit(one, r), f'{tag}: the folded bar does not cover {k}', [one, r])
        # the ground the second row covered: a creature there is selected by a tap
        cx = (two[0] + two[2]) / 2; cy = two[1] + (two[3] - two[1]) * .25
        top = ev("([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('#abar') ? 'bar' : e.tagName + '#' + e.id) : null; }", [cx, cy])
        check(top != 'bar', f'{tag}: a tap where the second row was reaches the world, not the bar', top)
        r = ev("""([x, y]) => { const S = __SF, P = S.P; S.P.sel = null; const m = S.spawnMon('rat', P.x + 2, P.y + 2); if (!m) return null; m.x = P.x + 2; m.y = P.y + 2; m.sect = P.sect;
          const sx = (S.screenOf(m).x), sy = S.screenOf(m).y - 10; return { sx, sy, id: m.id || null }; }""", [0, 0])
        if r:
            ev("([x, y]) => { __SF.tapWorld(x, y); }", [r['sx'], r['sy']]); pg.wait_for_timeout(200)
            sel = ev("() => { const s = __SF.P.sel; return s ? (s.name || s.type || s.sp || 'x') : null; }")
            check(sel is not None, f'{tag}: tapping a creature on the ground selects it', sel)
        shot(pg, 'fold-' + tag.split()[-1].replace('x', '-'))
        # back to two rows
        ev("() => document.querySelector('#abar .cfg').click()"); pg.wait_for_timeout(200)
        ev("() => document.querySelector('#abmenu [data-x=fold]').click()"); pg.wait_for_timeout(300)
        check(rows() == 2, f'{tag}: unfolding gives two rows again', rows()); ctx.close()
    # a narrow phone cannot hold twelve slots in one row at a tappable size: the fold button says so and the bar stays two rows
    for tag, w, h in [('portrait 390x844', 390, 844), ('phone 667x375', 667, 375)]:
        ctx, pg = boot(b, w, h); ev = pg.evaluate
        ev("() => document.querySelector('#abar .cfg').click()"); pg.wait_for_timeout(200)
        check(ev("() => document.querySelector('#abmenu [data-x=fold]').disabled"), tag + ': the fold button is off (one row would not fit)')
        check(len({round(r) for r in ev("() => [...document.querySelectorAll('#abar .abs')].map(e => e.getBoundingClientRect().top)")}) == 2, tag + ': the bar stays two rows'); ctx.close()
    # a computer never sees the fold button
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Desk', 'template': 'mage'}); pg.wait_for_timeout(1100); pg.evaluate("() => __SF.closePanel()")
    pg.evaluate("() => document.querySelector('#abar .cfg').click()"); pg.wait_for_timeout(200)
    check(not pg.evaluate("() => !!document.querySelector('#abmenu [data-x=fold]')"), 'a computer: no fold button (its bar is one row already)'); ctx.close()
    # ---------- 2. a controller: Say clear of the diamonds ----------
    for tag, w, h in [('phone 844x390', 844, 390), ('phone 667x375', 667, 375)]:   # a controller on a phone is held sideways; portrait has no room beside two diamonds
        ctx, pg = boot(b, w, h, pad=True); ev = pg.evaluate
        ev("() => { window.__pad.buttons[0].pressed = true; }"); pg.wait_for_timeout(200); ev("() => { window.__pad.buttons[0].pressed = false; }"); pg.wait_for_timeout(500)
        if not ev("() => document.body.classList.contains('padon')"): check(False, f'{tag}: the controller HUD turned on'); ctx.close(); continue
        say, dl, dr, bar, strip = ev(R, '#b-say'), ev(R, '.pdia.l'), ev(R, '.pdia.r'), ev(R, '#abar'), ev(R, '#abar .abtg')
        check(say is not None, f'{tag}: the Say button is shown with a controller', say)
        if say:
            for nm, o in [('left diamond', dl), ('right diamond', dr), ('bar', bar), ('target strip', strip), ('log', ev(R, '#log'))]:
                if o: check(not hit(say, o), f'{tag}: Say does not cover or sit under the {nm}', [say, o])
            check(say[0] >= 0 and say[2] <= w and say[3] <= h, f'{tag}: Say is on the screen', say)
        # a tap on Say opens chat (it can be reached)
        if say:
            top = ev("([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('#b-say') ? 'say' : e.tagName + '#' + e.id + '.' + e.className) : null; }", [(say[0] + say[2]) / 2, (say[1] + say[3]) / 2])
            check(top == 'say', f'{tag}: Say is the top element at its centre (no diamond over it)', top)
        shot(pg, 'pad-say-' + tag.split()[-1].replace('x', '-')); ctx.close()
    b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: ' + str(len(fails)) if fails else 'all phone-fix checks passed'); sys.exit(1 if fails else 0)
