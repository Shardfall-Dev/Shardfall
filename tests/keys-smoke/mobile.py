# Controls stage C12: the action bar and the controls on phones, tablets and the Steam Deck screen (touch, emulated in Chromium).
# Everything here is "automated simulation / browser gameplay in an emulated touch device". No real phone, tablet or Deck was used.
#   - 667x375 and 844x390 phones, a 1024x768 tablet and the 1280x800 Steam Deck screen: twelve slots of at least 44 px, no overlap with Attack,
#     Sprint / Peace, the player frame, the minimap, the log, the Say button, a controller's diamonds, and the safe screen
#   - a tap fires a slot once; a long press opens the picker and the tap after it fires nothing; a touch drag swaps two slots and never also fires;
#     a locked bar does not move; dragging out of the bar clears
#   - the touch target strip (Last / Target / Self) runs tgt:last, tgt:current, tgt:self once each
#   - long-press in the spellbook offers "Add to bar" and a slot; Quick Bind on touch says there is no key and offers the same sheet
#   - the Controls panel search stays in view above the on-screen keyboard (the keyboard's height is injected: no real keyboard here)
#   - chat typing never fires a binding; an external keyboard still does when the chat is closed
#   - controller diamonds on a phone: bar and log stay clear of them
# usage: python3 tests/keys-smoke/mobile.py Shardfall_vX.html [/path/to/chrome] [shot_dir]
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
    pg.evaluate("o => __CC.quick(o)", {'name': 'Mob', 'template': 'mage'}); pg.wait_for_timeout(1100)
    pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    return ctx, pg
def shot(pg, name):
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
RECTS = """() => { const q = s => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom] : null; };
  const o = {}; for (const [k, s] of Object.entries({ bar: '#abar', strip: '#abar .abtg', tab: '#abar .qbtab', atk: '#b-atk', run: '#b-run', war: '#b-war', int: '#b-int', cancel: '#b-cancel', me: '#me', mini: '#mini', log: '#log', say: '#b-say', tgt: '#tgt', menu: '#b-menu', dl: '.pdia.l', dr: '.pdia.r', ptl: '.ptr.lt', ptr: '.ptr.rt', pset: '.pset' })) o[k] = q(s); return o; }"""
def hit(a, b): return a and b and a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1
def layout_checks(pg, tag, pad=False):
    ev = pg.evaluate; ev("() => { __SF.P.hotbar[0] = { k: 'item', id: 'bandage' }; __SF.abRefresh(); }"); pg.wait_for_timeout(300)
    w, h = ev("() => [innerWidth, innerHeight]"); R = ev(RECTS)
    sl = ev("() => [...document.querySelectorAll('#abar .abs')].map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.left, r.top, r.right, r.bottom, getComputedStyle(e).display]; })")
    fold = ev("() => document.getElementById('abar').classList.contains('fold')")
    if fold:   # a landscape phone with room for one row: six slots, the target strip beside them, a button for the other six (QA 2026-12-18 gap 1)
        check(len([s for s in sl if s[6] != 'none']) == 6, f'{tag}: the folded bar shows six slots', [s[6] for s in sl])
        ev("() => document.querySelector('#abar .flip').click()"); pg.wait_for_timeout(150)
        other = ev("() => [...document.querySelectorAll('#abar .abs')].map((e, i) => getComputedStyle(e).display !== 'none' ? i : -1).filter(i => i >= 0)")
        check(other == list(range(6, 12)), f'{tag}: its 7-12 button shows slots 7 to 12', other)
        ev("() => document.querySelector('#abar .flip').click()"); pg.wait_for_timeout(150)
        check(R['bar'][1] - 22 > min(h / 2 + 90, ev('() => __SF.playerKeepOut().bottom') + 34), f'{tag}: the folded bar, its tabs and the target strip keep clear of the ground just south of the player', [R['bar'], h])   # a 320 px high screen (one row there since 2026-12-24) has less ground: 34 px under the player's own tile
        sl = [s for s in sl if s[6] != 'none']
    else: check(len(sl) == 12 and all(s[6] != 'none' for s in sl), f'{tag}: twelve slots are shown', len(sl))
    small = w < 600   # a 568 px wide phone cannot hold two rows of 44 px slots between the Say button and the Attack cluster: slots shrink to about 38 px there (documented limitation)
    check(all(s[0] >= (36 if small else 43.5) and s[1] >= (36 if small else 43.5) for s in sl), f'{tag}: every slot is at least {"36" if small else "44"} px', [round(s[0]) for s in sl][:3])
    check(R['bar'][0] >= 0 and R['bar'][2] <= w and R['bar'][3] <= h and R['bar'][1] >= 0, f'{tag}: the bar is on the screen', R['bar'])
    rows = len({round(s[3]) for s in sl})
    if w < 900: check(rows == (1 if fold else 2), f'{tag}: a phone shows {"one row" if fold else "two rows"} of six', rows)
    if pad and R.get('say'):
        for k in ('dl', 'dr', 'ptl', 'ptr', 'pset'): check(not hit(R['say'], R.get(k)), f'{tag}: the Say button is clear of {k} (QA 2026-12-18 gap 3)', [R['say'], R.get(k)])
    for k in ['atk', 'run', 'war', 'int', 'cancel', 'me', 'mini', 'log', 'say', 'tgt', 'menu', 'dl', 'dr', 'ptl', 'ptr', 'pset']:
        if R.get(k): check(not hit(R['bar'], R[k]), f'{tag}: the bar does not cover {k}', [R['bar'], R[k]])
        if R.get(k) and R['strip']: check(not hit(R['strip'], R[k]), f'{tag}: the target strip does not cover {k}', [R['strip'], R[k]])
        if R.get(k) and R['tab']: check(not hit(R['tab'], R[k]), f'{tag}: the Bind keys tab does not cover {k}', [R['tab'], R[k]])
    if R['strip'] and not small: check(all(x >= 44 for x in ev("() => [...document.querySelectorAll('#abar .abtg button')].flatMap(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; })")), f'{tag}: strip buttons are at least 44 px')
    return R
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    # ---------- layouts ----------
    for tag, w, h in [('phone 667x375', 667, 375), ('phone 844x390', 844, 390), ('tablet 1024x768', 1024, 768), ('Steam Deck 1280x800', 1280, 800)]:
        ctx, pg = boot(b, w, h); layout_checks(pg, tag); shot(pg, 'layout-' + tag.split()[-1]); ctx.close()
    ctx, pg = boot(b, 568, 320); R = layout_checks(pg, 'small phone 568x320'); ctx.close()
    # ---------- touch behaviour on the 667x375 phone ----------
    ctx, pg = boot(b, 667, 375); ev = pg.evaluate; cdp = ctx.new_cdp_session(pg)
    def tch(kind, x, y): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y, 'id': 1}]})
    def ctr(sel_i): r = ev(f"() => {{ const r = document.querySelector('#abar .abs[data-i=\"{sel_i}\"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }}"); return r
    def tap_xy(x, y): tch('touchStart', x, y); pg.wait_for_timeout(60); tch('touchEnd', x, y); pg.wait_for_timeout(150)
    def hold_xy(x, y, ms=650): tch('touchStart', x, y); pg.wait_for_timeout(ms); tch('touchEnd', x, y); pg.wait_for_timeout(200)
    def drag_xy(x0, y0, x1, y1):
        tch('touchStart', x0, y0); pg.wait_for_timeout(40)
        for i in range(1, 9): tch('touchMove', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); pg.wait_for_timeout(20)
        tch('touchEnd', x1, y1); pg.wait_for_timeout(200)
    clear = lambda: ev("() => { __SF.INPUT.trace.length = 0; }"); trace = lambda: ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)")
    hb = lambda: ev("() => __SF.P.hotbar.slice(0, 12).map(s => s ? s.k + ':' + s.id : null)")
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 12)); S.P.hotbar[0] = { k: 'item', id: 'bandage' }; S.P.hotbar[2] = { k: 'act', id: 'hide' }; S.P.hotbar[5] = null; S.abRefresh(); }"); pg.wait_for_timeout(300)
    x, y = ctr(0); clear(); tap_xy(x, y)
    check(trace() == ['slot:1/bar'], 'a touch tap fires a slot exactly once', trace())
    clear(); x, y = ctr(2); hold_xy(x, y)
    check(ev("() => !!document.getElementById('abmenu')") and trace() == [], 'a long press opens the picker and fires nothing', trace())
    check(ev("() => document.querySelector('#abmenu input').getBoundingClientRect().height") >= 44, 'the picker search field is a big touch target')
    shot(pg, 'picker-667')
    if ev("() => !!document.getElementById('abmenu')"): pg.locator('#abmenu [data-x=close]').tap(); pg.wait_for_timeout(100)
    # drag: slot 1 to slot 4 swaps; the slot is not fired
    before = hb(); clear(); x0, y0 = ctr(0); x1, y1 = ctr(3); drag_xy(x0, y0, x1, y1)
    after = hb()
    check(after[0] == before[3] and after[3] == before[0], 'a touch drag swaps two slots', [before[:4], after[:4]])
    check(trace() == [], 'a drag never also fires the slot', trace())
    x0, y0 = ctr(3); drag_xy(x0, y0, ctr(0)[0], ctr(0)[1]); check(hb() == before, 'dragging back restores the order')
    # drag a slot out of the bar clears it
    ev("() => { __SF.P.hotbar[6] = { k: 'act', id: 'track' }; __SF.abRefresh(); }"); pg.wait_for_timeout(600)   # half a second after a drag the bar takes no tap (ABX.kill)
    flip = "() => { const f = document.querySelector('#abar.fold .flip'); if (f) f.click(); }"; ev(flip); pg.wait_for_timeout(200)   # one row of six: slot 7 is on the other page
    x0, y0 = ctr(6); drag_xy(x0, y0, 330, 120)
    check(hb()[6] is None, 'dragging a slot out of the bar clears it', hb()); pg.wait_for_timeout(600); ev(flip); pg.wait_for_timeout(200)
    # a locked bar does not rearrange or clear
    ev("() => { const p = __SF.abPref(); p.lock = true; __SF.ABX.sig.fill(null); __SF.abRefresh(); }"); pg.wait_for_timeout(200)
    before = hb(); clear(); drag_xy(*ctr(0), *ctr(3)); check(hb() == before, 'a locked bar ignores touch drags', hb())
    check(ev("() => document.querySelector('#abar .grip').hidden"), 'the grip is hidden while locked')
    ev("() => { const p = __SF.abPref(); p.lock = false; __SF.ABX.sig.fill(null); __SF.abRefresh(); }")
    # moving the bar by its grip with a finger stays on the screen and clear of the Attack cluster
    g = ev("() => { const r = document.querySelector('#abar .grip').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }"); drag_xy(g[0], g[1], g[0] + 200, g[1] - 160); pg.wait_for_timeout(200)
    R = ev(RECTS); check(not hit(R['bar'], R['atk']) and not hit(R['bar'], R['run']) and not hit(R['bar'], R['me']) and R['bar'][0] >= 0 and R['bar'][2] <= 667, 'a grip drag cannot park the bar over Attack, Sprint or the player frame', R['bar'])
    ev("() => { const p = __SF.abPref(); p.dx = 0; p.dy = 0; __SF.abRefresh(); }")
    # scale steps by touch
    ev("() => document.querySelector('#abar .cfg').click()"); pg.wait_for_timeout(150)
    sizes = []
    for lab in ['Bigger', 'Bigger', 'Smaller', 'Smaller', 'Smaller']:
        pg.locator('#abmenu .abset button', has_text=lab).first.tap(); pg.wait_for_timeout(150); R = ev(RECTS); sw = ev("() => document.querySelector('#abar .abs').getBoundingClientRect().width"); sizes.append(round(sw))
        check(not hit(R['bar'], R['atk']) and R['bar'][0] >= 0 and R['bar'][2] <= 667, f'scale step {lab}: the bar still fits', R['bar'])
    check(min(sizes) >= 44, 'the smallest scale step keeps slots at 44 px or more on a phone', sizes)
    pg.locator('#abmenu .abset button', has_text='Close').first.tap(); pg.wait_for_timeout(100)
    # the target strip
    clear()
    for t in ['Last', 'Target', 'Self']: pg.locator('#abar .abtg button', has_text=t).tap(); pg.wait_for_timeout(120)
    check(trace() == ['tgt:last/touch', 'tgt:current/touch', 'tgt:self/touch'], 'the touch target strip runs Last, Current and Self once each', trace())
    shot(pg, 'bar-667')
    # long press in the spellbook offers Add to bar
    ev("() => __SF.openPanel('spells')"); pg.wait_for_timeout(400)
    row = ev("""() => { for (const r of document.querySelectorAll('#panel .row:not(.na)')) { r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); if (b.top < 20 || b.bottom > innerHeight - 10) continue; const x = b.left + 30, y = b.top + b.height / 2, t = document.elementFromPoint(x, y), h = t && __SF.tuEntryOf(t); if (h && h.entry.k === 'spell') return { x, y, id: h.entry.id }; } return null; }""")
    check(row is not None, 'the spellbook lists a spell', row)
    if row:
        clear(); hold_xy(row['x'], row['y'], 700)
        check(ev("() => !!document.getElementById('tusheet')"), 'long press on a spell offers the slots to add it to', ev("() => !!document.getElementById('tusheet')"))
        check(trace() == [], 'the long press did not cast or select anything', trace())
        shot(pg, 'addsheet-667')
        if ev("() => !!document.getElementById('tusheet')"):
            n = ev("() => [...document.querySelectorAll('#tusheet .tug button')].filter(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }).length")
            check(n == 12, 'the slot sheet has twelve targets of 44 px or more', n)
            pg.locator('#tusheet [data-slot="9"]').tap(); pg.wait_for_timeout(200)
            check(hb()[9] == 'spell:' + row['id'], 'choosing slot 10 puts the spell there as a shortcut', hb()[9])
            check(ev("() => !document.getElementById('tusheet')"), 'the sheet closes')
    # the same long press in the skills window and the backpack
    for kind, label in [('skills', 'skills window'), ('bag', 'backpack')]:
        ev(f"() => __SF.openPanel('{kind}')"); pg.wait_for_timeout(400)
        hitp = ev("""() => { for (const r of document.querySelectorAll('#panel .row, #panel [data-a=baginspect]')) { r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); if (b.top < 20 || b.bottom > innerHeight - 10 || b.width < 10) continue; const x = b.left + Math.min(30, b.width / 2), y = b.top + b.height / 2, t = document.elementFromPoint(x, y), h = t && __SF.tuEntryOf(t); if (h) return { x, y, name: h.name, entry: h.entry }; } return null; }""")
        check(hitp is not None, f'the {label} has something that can go on the bar', hitp)
        if hitp:
            clear(); hold_xy(hitp['x'], hitp['y'], 700)
            check(ev("() => !!document.getElementById('tusheet')") and trace() == [], f'long press in the {label} offers Add to bar and does nothing else', trace())
            if ev("() => !!document.getElementById('tusheet')"):
                pg.wait_for_timeout(450)   # a person's next touch is never within a few ms of lifting the finger
                bx = ev("() => { const r = document.querySelector('#tusheet [data-slot=\"11\"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }"); tap_xy(bx[0], bx[1]); pg.wait_for_timeout(200)
                e = hitp['entry']; check(hb()[11] == e['k'] + ':' + e['id'], f'the {label} entry is on slot 12 as a shortcut', [hb()[11], e])
        ev("() => __SF.closePanel()"); pg.wait_for_timeout(200)
    # Quick Bind on touch
    ev("() => { __SF.qbStart(); __SF.QB.mode = 'act'; }"); pg.wait_for_timeout(200); x, y = ctr(0); tap_xy(x, y)
    check(ev("() => /no key to press/.test(document.querySelector('#qb .qbmsg').textContent)"), 'Quick Bind on touch says plainly that there is no key to press', ev("() => document.querySelector('#qb .qbmsg').textContent"))
    check(ev("() => !!document.querySelector('#qb .tuadd')"), 'Quick Bind on touch offers Add to bar')
    shot(pg, 'quickbind-667')
    ev("() => __SF.qbEnd(false)"); pg.wait_for_timeout(100)
    # Controls panel: the search field stays in view above the on-screen keyboard
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(400)
    ev("() => { const i = document.querySelector('#panel .kbq'); i.focus(); __SF.tuKb(170); }"); pg.wait_for_timeout(400)
    r = ev("() => { const r = document.querySelector('#panel .kbq').getBoundingClientRect(), pr = document.getElementById('panel').getBoundingClientRect(); return [r.top, r.bottom, pr.bottom, innerHeight]; }")
    check(r[0] >= 0 and r[1] <= r[3] - 170 + 1 and r[2] <= r[3] - 170 + 1, 'the Controls search field stays above the on-screen keyboard (height injected)', r)
    shot(pg, 'controls-search-kb-667'); ev("() => __SF.tuKb(0)"); pg.wait_for_timeout(150)
    r = ev("() => document.getElementById('panel').getBoundingClientRect().bottom"); check(r > 200, 'the panel grows back when the keyboard closes', r)
    ev("() => __SF.closePanel()")
    # an external keyboard: bindings work; typing in the chat never fires them
    ev("() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); }"); clear(); pg.keyboard.press('1'); pg.wait_for_timeout(100); check(trace() == ['slot:1/key'], 'an external keyboard still runs the bar', trace())
    ev("() => document.querySelector('#b-say').click()"); pg.wait_for_timeout(200); clear(); pg.keyboard.type('12-=tg'); pg.wait_for_timeout(150)
    check(trace() == [], 'typing in the chat fires no binding', trace()); pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    ctx.close()
    # ---------- left-handed, held upright: Say moves to the right and stays clear of the target strip ----------
    for w, h in ((390, 844), (375, 667)):
        ctx, pg = boot(b, w, h); ev = pg.evaluate
        ev("() => { __SF.SETTINGS.mirror = true; document.body.classList.add('mirror'); }"); pg.wait_for_timeout(500)
        R = ev(RECTS); check(R['say'] and R['strip'] and not hit(R['say'], R['strip']) and not hit(R['say'], R['bar']) and not hit(R['say'], R['atk']), f'left-handed {w}x{h}: the Say button is clear of the target strip, the bar and Attack', [R['say'], R['strip'], R['bar'], R['atk']])
        ctx.close()
    # ---------- a controller on a phone ----------
    ctx, pg = boot(b, 667, 375, pad=True); ev = pg.evaluate
    ev("() => { window.__pad.buttons[0].pressed = true; }"); pg.wait_for_timeout(200); ev("() => { window.__pad.buttons[0].pressed = false; }"); pg.wait_for_timeout(300)
    for i in range(5): ev("() => { const l = document.getElementById('log'); }"); ev("() => __SF.log && __SF.log('A long line for the log to fill the space beside the controller diamonds ' + Math.random())")
    pg.wait_for_timeout(400)
    if ev("() => document.body.classList.contains('padon')"):
        R = layout_checks(pg, 'phone with controller 667x375', pad=True); shot(pg, 'pad-667')
        if R['log'] and R['dl']: check(not hit(R['log'], R['dl']), 'the log stays clear of the left diamond', [R['log'], R['dl']])
        if R['log'] and R['ptl']: check(not hit(R['log'], R['ptl']), 'the log stays clear of the trigger badge', [R['log'], R['ptl']])
        if R['log'] and R['pset']: check(not hit(R['log'], R['pset']), 'the log stays clear of the set name', [R['log'], R['pset']])
    else: check(False, 'the controller HUD turned on', ev("() => [__SF.GP.on, __SF.GP.mode]"))
    ctx.close()
    ctx, pg = boot(b, 844, 390, pad=True); ev = pg.evaluate
    ev("() => { window.__pad.buttons[0].pressed = true; }"); pg.wait_for_timeout(200); ev("() => { window.__pad.buttons[0].pressed = false; }"); pg.wait_for_timeout(400)
    if ev("() => document.body.classList.contains('padon')"):
        R = layout_checks(pg, 'phone with controller 844x390', pad=True); shot(pg, 'pad-844')
        if R['log'] and R['say']: check(not hit(R['log'], R['say']), 'the log stays clear of the moved Say button', [R['log'], R['say']])
    else: check(False, 'the controller HUD turned on (844)', ev("() => [__SF.GP.on, __SF.GP.mode]"))
    ctx.close()
    # ---------- the Pets window on a phone keeps clear of the bar (QA 2026-12-18 gap 2) ----------
    ctx, pg = boot(b, 844, 390); ev = pg.evaluate
    n = ev("""() => { const S = __SF, P = S.P, out = []; for (const [dx, dy] of [[1.2, .3], [-1.2, .3], [.3, 1.2], [.3, -1.2], [1.6, 1.6], [-1.6, -1.6], [2, 0], [0, 2]]) { if (out.length >= 2) break;
        const m = S.spawnMon('hound', P.x + dx, P.y + dy); if (!m) continue; m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; if (!S.los(P, m)) { m.gone = true; S.ents.splice(S.ents.indexOf(m), 1); continue; }
        m.kind = 'pet'; m.order = 'follow'; m.loyal = 10; m.owner = P.charId || null; m.name = 'your hound ' + (out.length ? 'Brack' : 'Mira'); m.target = null; out.push(m); } return out.length; }""")
    pg.wait_for_timeout(300); ev("() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'P', code: 'KeyP', shiftKey: true, bubbles: true }))"); pg.wait_for_timeout(400)
    pw = ev("() => { const e = document.getElementById('petwin'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }"); R = ev(RECTS)
    check(n == 2 and pw is not None, 'phone 844x390: two pets and the Pets window open', [n, pw])
    if pw:
        for k in ('bar', 'strip', 'tab', 'atk', 'mini'): check(not hit(pw, R.get(k)), f'phone 844x390: the Pets window first opens clear of {k}', [pw, R.get(k)])
        check(pw[3] <= 390 and pw[1] >= 0, 'phone 844x390: the Pets window fits on the screen', pw)
    shot(pg, 'pets-844'); ctx.close(); b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: ' + str(len(fails)) if fails else 'all mobile checks passed'); sys.exit(1 if fails else 0)
