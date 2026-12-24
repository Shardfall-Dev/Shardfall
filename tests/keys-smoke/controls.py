# Controls overhaul stages 2 and 3 (docs/design/CONTROLS_PROGRAMME.md): movement rebinding and the Options > Controls panel,
# in the real built page. Every result here is browser gameplay offline (real key events) or an automated simulation (a stand-in
# online session: the page's online key filter is real, no server answers). No real controller or phone was used.
#   movement: first and second keys per direction, rebinding, the last key of a direction cannot be cleared, run key held or toggled,
#             run key rebinding, stuck-key cases (blur, chat, a window opening, the key being chosen), typing in a field,
#             controller dead zone, the key filter online.
#   panel:    two key boxes, mouse middle button, Replace / Cancel (never a silent overwrite, a held repeat never confirms),
#             search by action and by key, categories, reset category / reset all, a damaged store.
# usage: python3 tests/keys-smoke/controls.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
PAD = """() => { const pad = { id: 'Xbox test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("(" + PAD + ")()")
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Ctl', 'template': 'swordsman'}); pg.wait_for_timeout(1000)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    pos = lambda: ev("() => [__SF.P.x, __SF.P.y]")
    moved = lambda a, c: abs(c[0] - a[0]) + abs(c[1] - a[1])
    def walk(key, ms=500, hold=None):   # distance covered holding a key
        ev("() => { __SF.P.stam = __SF.P.maxStam || 100; __SF.P.sprintOn = false; }")
        if hold: k.down(hold)
        a = pos(); k.down(key); pg.wait_for_timeout(ms); c = pos(); k.up(key)
        if hold: k.up(hold)
        pg.wait_for_timeout(250); return moved(a, c)
    def pace(key, hold=None):   # metres per second of the game's own clock while the key walks, so a slow machine changes nothing
        ev("() => { __SF.P.stam = __SF.P.maxStam || 100; __SF.P.sprintOn = false; }")
        if hold: k.down(hold)
        a = pos(); k.down(key); pg.wait_for_function("a => Math.abs(__SF.P.x - a[0]) + Math.abs(__SF.P.y - a[1]) > .01", arg=a, timeout=20000)
        v = ev("""() => new Promise(done => { const S = __SF, P = S.P, x = P.x, y = P.y, t = S.GT, end = performance.now() + 20000;
            const look = () => { const dt = S.GT - t; if (dt >= .3 || performance.now() > end) done(dt > 0 ? (Math.abs(P.x - x) + Math.abs(P.y - y)) / dt : 0); else requestAnimationFrame(look); }; look(); })""")
        k.up(key)
        if hold: k.up(hold)
        pg.wait_for_timeout(250); return v
    def free_spot():   # walk until a clear patch is under us (the start tile can sit by a wall)
        for key in ('s', 'd', 'w', 'a'):
            if walk(key, 300) > .3: return
    free_spot()
    def reset_keys(): ev("() => { __SF.KB.cache = null; localStorage.removeItem('shardfall.keys.v1.' + (__SF.P.charId || __SF.P.name)); __SF.KB.cache = null; }")
    # --- movement defaults: both keys of a direction walk it ---
    ev("() => __SF.closePanel()")
    wlk = {key: walk(key) for key in ('w', 'ArrowUp')}
    check(all(v > .5 for v in wlk.values()), 'defaults: W and Up both walk', wlk)
    # --- rebinding through the panel: walk up on Y (first key) ---
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(200)
    check(ev("() => document.querySelectorAll('#panel [data-a=kbset][data-id=\"mv:u\"]').length") == 2, 'the Controls panel gives walking up two key boxes')
    pg.locator('#panel [data-a=kbset][data-id="mv:u"][data-n="0"]').click(); k.press('y'); pg.wait_for_timeout(100)
    check(ev("() => __SF.kbKeyOf('mv:u', 'w')") == 'y' and ev("() => __SF.kbKeyOf2('mv:u')") == 'arrowup', 'walk up: first key now Y, second key still Up', [ev("() => __SF.kbKeyOf('mv:u','w')"), ev("() => __SF.kbKeyOf2('mv:u')")])
    ev("() => __SF.closePanel()")
    r = {key: walk(key) for key in ('y', 'ArrowUp', 'w')}
    check(r['y'] > .5 and r['ArrowUp'] > .5 and r['w'] < .05, 'Y and Up walk up, W no longer does', r)
    # W is free now: another action may take it (with Ctrl/Alt variants always free)
    check(ev("() => __SF.kbAssign('ui:bag', 'w')") == '', 'W, no longer walking, can be given to another action')
    ev("() => __SF.kbAssign('ui:bag', 'b')")
    # a key that walks is not given away silently: S walks down
    msg = ev("() => __SF.kbAssign('ui:bag', 's')"); check('walks' in msg or 'opens' in msg or 'already' in msg and ev("() => !!__SF.KB.conflict"), 'S (walks down) raises a conflict', msg)
    ev("() => { __SF.KB.conflict = null; }")
    msg = ev("() => __SF.kbAssign('ui:bag', 'shift+s')"); check(ev("() => !!__SF.KB.conflict") or 'cannot' in msg, 'Shift+S (running down) is not free either', msg); ev("() => { __SF.KB.conflict = null; }")
    check(ev("() => __SF.kbAssign('ui:bag', 'ctrl+s')") == '', 'Ctrl+S is free'); ev("() => __SF.kbAssign('ui:bag', 'b')")
    # a direction keeps at least one key
    check(ev("() => __SF.kbAssign('mv:l', null, false, 1)") == '', 'the second key of walk left can be cleared')
    msg = ev("() => __SF.kbAssign('mv:l', null, false, 0)"); check('only key' in msg and ev("() => __SF.kbKeyOf('mv:l', 'a')") == 'a', 'the last key of a direction cannot be cleared', msg)
    msg = ev("() => { __SF.kbAssign('ui:bag', 'a', false); return __SF.KB.conflict ? 'conflict' : 'none'; }"); check(msg == 'conflict', 'A (the only left key) asks before it moves', msg)
    msg = ev("() => __SF.kbAssign('ui:bag', 'a', true)"); check('only key' in msg and ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'and Replace still cannot strip a direction of its last key', msg)
    # --- keys are shared by chord: a mouse middle button and a second key for an action ---
    ev("() => { __SF.KB.conflict = null; }")
    check(ev("() => __SF.kbAssign('ui:bag', 'n', false, 1)") == '' and ev("() => __SF.kbAssign('ui:journal', 'mouse3')") == '', 'a second key and the middle mouse button can be bound')
    k.press('n'); pg.wait_for_timeout(120); check(ev("() => document.getElementById('panel').dataset.kind") == 'bag', 'the second key opens the backpack'); k.press('b'); pg.wait_for_timeout(120)
    check(ev("() => document.getElementById('panel').hidden"), 'the first key still toggles it (closed again)')
    pg.mouse.click(640, 400, button='middle'); pg.wait_for_timeout(150); check(ev("() => document.getElementById('panel').dataset.kind") == 'journal', 'the middle mouse button opens the journal'); ev("() => __SF.closePanel()")
    # --- the run key ---
    ev("() => { __SF.kbAssign('mv:l', 'a', true); __SF.kbAssign('mv:u', 'w', true, 0); }")
    reset_keys(); ev("() => { delete __SF.SETTINGS.sprintToggle; }")
    d_walk = pace('w'); d_run = pace('w', hold='Shift')
    check(d_run > d_walk * 1.1, 'Shift held: running is faster than walking', [d_walk, d_run])
    ev("() => __SF.kbAssign('mv:sprint', 'x')"); pg.wait_for_timeout(50)
    d_x = pace('w', hold='x')
    k.down('Shift'); k.down('w'); pg.wait_for_timeout(250); sh_run = ev("() => !!__SF.P.sprinting"); k.up('w'); k.up('Shift'); pg.wait_for_timeout(250)
    d_sh = pace('w', hold='Shift')
    check(d_x > d_walk * 1.1 and not sh_run and d_sh < d_walk * 1.1, 'run key moved to X: X runs, Shift no longer does', [d_walk, d_x, d_sh, sh_run])
    ev("() => { __SF.SETTINGS.sprintToggle = true; __SF.P.stam = 100; __SF.P.sprintOn = false; }")
    k.press('x'); pg.wait_for_timeout(80); on1 = ev("() => !!__SF.P.sprintOn"); k.press('x'); pg.wait_for_timeout(80); on2 = ev("() => !!__SF.P.sprintOn")
    check(on1 and not on2, 'toggle mode: X once switches running on, again off', [on1, on2])
    ev("() => { __SF.P.sprintOn = false; delete __SF.SETTINGS.sprintToggle; }")
    # Shift as the chosen key from the panel (a modifier alone, only the run key may be one)
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    pg.locator('#panel [data-a=kbset][data-id="mv:sprint"][data-n="0"]').click(); k.press('Control'); pg.wait_for_timeout(80)
    check(ev("() => __SF.kbKeyOf('mv:sprint', 'shift')") == 'ctrl', 'Ctrl alone can be chosen as the run key')
    pg.locator('#panel [data-a=kbset][data-id="ui:bag"][data-n="0"]').click(); k.press('Shift'); pg.wait_for_timeout(80)
    check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'Shift alone cannot be given to a window'); k.press('Escape')
    ev("() => __SF.closePanel()"); reset_keys()
    # --- never stuck ---
    def stopped(msg):
        a = pos(); pg.wait_for_timeout(350); check(moved(a, pos()) < .05, msg, moved(a, pos()))
    k.down('w'); pg.wait_for_timeout(150); ev("() => dispatchEvent(new Event('blur'))"); stopped('blur while walking: stopped'); k.up('w')
    k.down('d'); pg.wait_for_timeout(150); ev("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }"); stopped('tab hidden while walking: stopped')
    ev("() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }"); k.up('d')
    k.down('w'); pg.wait_for_timeout(150); k.press('Enter'); pg.wait_for_timeout(100); stopped('opening chat while walking: stopped'); k.press('Escape'); k.up('w'); pg.wait_for_timeout(100)
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    k.down('w'); pg.wait_for_timeout(120); pg.locator('#panel [data-a=kbset][data-id="ui:map"][data-n="0"]').click(); stopped('choosing a key while walking: stopped'); k.press('Escape'); k.up('w')
    # typing in the search box never walks
    pg.locator('#panel [data-kbq]').click(); a = pos(); k.type('wasd'); pg.wait_for_timeout(300); check(moved(a, pos()) < .05, 'typing wasd in the search box walks nowhere', moved(a, pos()))
    check(ev("() => document.querySelector('#panel [data-kbq]').value") == 'wasd', 'and the letters land in the box')
    ev("() => { document.querySelector('#panel [data-kbq]').value=''; __SF.KB.q=''; }"); ev("() => __SF.closePanel()")
    # right mouse walking stops when the button is gone, wherever it went up
    ev("() => document.activeElement && document.activeElement.blur()"); pg.mouse.move(700, 300); pg.mouse.down(button='right'); pg.wait_for_timeout(250)
    on = ev("() => __SF.RMB.on"); ev("() => dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', buttons: 0, clientX: 5, clientY: 5 }))"); pg.wait_for_timeout(100)
    check(on and not ev("() => __SF.RMB.on"), 'right button walking stops at the first move without the button (released outside the window)'); pg.mouse.up(button='right')
    # --- controller dead zone ---
    ev("() => { __SF.SETTINGS.padDead = .5; }"); pg.wait_for_timeout(100)
    ev("() => { window.__pad.axes[0] = .4; }"); pg.wait_for_timeout(300); a = pos(); pg.wait_for_timeout(400)
    check(moved(a, pos()) < .05, 'stick at 40% with a 50% dead zone: no walk', moved(a, pos()))
    ev("() => { window.__pad.axes[0] = .9; }"); pg.wait_for_timeout(200); a = pos(); pg.wait_for_timeout(400); m1 = moved(a, pos()); check(m1 > .3, 'stick at 90%: walks', m1)
    ev("() => { window.__pad.axes[0] = 0; delete __SF.SETTINGS.padDead; }"); pg.wait_for_timeout(300)
    ev("() => { window.__pad.connected = false; }"); pg.wait_for_timeout(300); stopped('controller unplugged: stopped'); ev("() => { window.__pad.connected = true; }")
    # --- the panel: search, categories, reset ---
    reset_keys(); ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(200)
    rows = lambda: ev("() => [...document.querySelectorAll('#kbList .optrow .nm')].map(e => e.textContent.trim().split('\\n')[0])")
    pg.locator('#panel [data-kbq]').fill('backpack'); pg.wait_for_timeout(100); r = rows(); check(any('Backpack' in x for x in r) and not any('Walk' in x for x in r), 'search by action name', r)
    pg.locator('#panel [data-kbq]').fill('shift+j'); pg.wait_for_timeout(100); r = rows(); check(not any('Backpack' in x for x in r), 'a key nobody holds finds nothing', r)
    ev("() => __SF.kbAssign('act:hide', 'shift+j')"); ev("() => __SF.renderPanel && 0"); pg.locator('#panel [data-kbq]').fill('shift+j'); pg.wait_for_timeout(100); r = rows(); check(any('Hiding' in x for x in r), 'search by assigned key (Shift+J finds Hiding)', r)
    pg.locator('#panel [data-kbq]').fill('')
    pg.locator('#panel [data-a=kbcat][data-v=Movement]').click(); pg.wait_for_timeout(100); r = rows(); check(any('Walk up' in x for x in r) and not any('Backpack' in x for x in r), 'the Movement category lists only movement', r)
    pg.locator('#panel [data-a=kbcat][data-v=Interface]').click(); pg.wait_for_timeout(100); check(any('Backpack' in x for x in rows()), 'the Interface category lists the windows')
    # Replace / Cancel, never a silent overwrite; a held key repeat never confirms
    pg.locator('#panel [data-a=kbset][data-id="ui:skills"][data-n="0"]').click(); k.press('b'); pg.wait_for_timeout(100)
    check(pg.locator('#panel [data-a=kbreplace]').count() == 1 and pg.locator('#panel [data-a=kbcancel]').count() == 1 and ev("() => __SF.kbKeyOf('ui:skills', 'k')") == 'k', 'a taken key shows Replace and Cancel and changes nothing')
    ev("() => { const o = { key: 'b', code: 'KeyB', bubbles: true, cancelable: true, repeat: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); }"); pg.wait_for_timeout(80)
    check(ev("() => __SF.kbKeyOf('ui:skills', 'k')") == 'k', 'a held repeat does not confirm')
    pg.locator('#panel [data-a=kbreplace]').click(); pg.wait_for_timeout(100)
    check(ev("() => __SF.kbKeyOf('ui:skills', 'k')") == 'b' and ev("() => __SF.kbKeyOf('ui:bag', 'b')") is None, 'Replace moves the key and unbinds the other')
    pg.locator('#panel [data-a=kbresetcat]').click(); pg.wait_for_timeout(100)
    check(ev("() => __SF.kbKeyOf('ui:skills', 'k')") == 'k' and ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b' and ev("() => __SF.kbKeyOf('act:hide', null)") == 'shift+j', 'Reset category restores that category only (Hiding keeps its key)')
    pg.locator('#panel [data-a=kbreset]').click(); pg.wait_for_timeout(100); check(ev("() => __SF.kbKeyOf('act:hide', null)") is None, 'Reset all clears everything you changed')
    # persistence of second keys
    ev("() => __SF.kbAssign('ui:bag', 'n', false, 1)"); st = ev("() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('shardfall.keys.v1.'))))")
    check(st.get('v') == 1 and st.get('s', {}).get('ui:bag') == 'n', 'second keys are saved with the first (v1, field s)', st)
    ev("() => { localStorage.setItem(Object.keys(localStorage).find(k => k.startsWith('shardfall.keys.v1.')), JSON.stringify({ v: 1, b: { 'mv:u': 'ctrl+w', 'ui:bag': '??', 'mv:d': 'mouse3' }, s: 'x' })); __SF.KB.cache = null; }")
    check(ev("() => __SF.kbKeyOf('mv:u', 'w')") == 'w' and ev("() => __SF.kbKeyOf('mv:d', 's')") == 's' and ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'a store with unusable keys falls back to the defaults')
    ev("() => __SF.closePanel()"); reset_keys()
    # --- online (simulated session): the page's key filter lets walking and the run key through, and nothing else offline ---
    ev("""() => { const S = __SF; window.__sent = [];
      const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); }""")
    ev("() => __SF.kbAssign('mv:u', 'i', true, 0)"); ev("() => __SF.kbAssign('mv:sprint', 'x')")
    k.down('i'); pg.wait_for_timeout(150); held = ev("() => [__SF.KEYS.u, document.getElementById('panel').hidden]"); k.up('i'); pg.wait_for_timeout(100)
    check(held == [1, True] and ev("() => __SF.KEYS.u") == 0, 'online: a rebound walking key (I) walks up (and the old I = backpack shortcut stays out of its way), and lets go', held)
    k.down('ArrowUp'); pg.wait_for_timeout(100); held = ev("() => __SF.KEYS.u"); k.up('ArrowUp'); check(held == 1, 'online: the second key (Up) walks too', held)
    ev("() => { __SF.INPUT.trace.length = 0; }"); k.down('x'); pg.wait_for_timeout(100); online_run = ev("() => __SF.KEYS.sprint"); k.up('x'); check(online_run == 1 and ev("() => __SF.KEYS.sprint") == 0, 'online: the run key is read, and let go', online_run)
    ev("() => __SF.owStdOnw(null)"); reset_keys()
    check(not errs, 'no page errors', errs)
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
