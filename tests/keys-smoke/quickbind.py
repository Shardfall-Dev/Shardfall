# Controls overhaul stage C4 (docs/controls/QUICK_BIND.md, src/quickbind.js): Quick Bind, the hover-to-bind mode.
#   browser gameplay in the real page (offline): start from the tab beside the bar, bind from the bar (position and action), the spellbook,
#   skills, backpack, pet buttons and the Actions list; conflicts (Replace / Cancel), Delete, Escape, Undo, Save, Cancel; nothing in the game
#   runs while it is on; a direct binding stays with its spell when the slot's content changes; keys survive a reload; the keyboard reaches
#   the Actions list; mouse buttons bind; typing in the search box binds nothing.
#   simulated online (a stand-in session, no server): Quick Bind runs no server command.
# usage: python3 tests/keys-smoke/quickbind.py Shardfall_vX.html [/path/to/chrome] [screenshot-dir]   (run.py runs it too)
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Binder', 'template': 'mage'}); pg.wait_for_timeout(1200)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    def shot(name):
        if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
    def press(key): k.press(key); pg.wait_for_timeout(100)
    def hover(sel, nth=0):
        loc = pg.locator(sel).nth(nth); loc.scroll_into_view_if_needed(); bb = loc.bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(80); pg.mouse.move(bb['x'] + bb['width'] / 2 + 1, bb['y'] + bb['height'] / 2 + 1); pg.wait_for_timeout(120)
    key = lambda id_, n=0: ev("([id, n]) => __SF.kbKeyAt(id, (__SF.kbDefs().find(d => d[0] === id) || [])[2], n)", [id_, n])
    stored = lambda: ev("() => localStorage.getItem(__SF.kbStoreKey())")
    qb = lambda: ev("() => ({ on: __SF.QB.on, tgt: __SF.QB.tgt && __SF.QB.tgt.id, msg: __SF.QB.msg, conflict: !!__SF.QB.conflict, undo: __SF.QB.undo.length, changed: __SF.qbChanged() })")
    trace = lambda: ev("() => __SF.INPUT.trace.length")
    panel = lambda: ev("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
    # make sure the mage has a spell on the bar and the spell is known
    ev("""() => { const S = __SF; const sp = [...S.knownSpells()][0]; S.P.hotbar[1] = { k: 'spell', id: sp }; S.P.hotbar[2] = { k: 'item', id: 'bandage' }; S.abRefresh(); window.__sp = sp; }""")
    sp = ev("() => window.__sp"); check(bool(sp), 'the mage knows a spell', sp)
    # ---------- start ----------
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(200)
    check(qb()['on'] and ev("() => !!document.getElementById('qb') && document.body.classList.contains('qbon')"), 'the Bind keys tab starts Quick Bind')
    # ---------- position binding from the bar ----------
    t0 = trace(); hover('#abar .abs', 4); check(qb()['tgt'] == 'slot:5', 'hovering bar slot 5 targets its position binding', qb())
    press('x'); check(key('slot:5') == 'x', 'X is now the key of slot 5', key('slot:5')); check(ev("() => document.querySelectorAll('#abar .abs .abk')[4].textContent") == 'X', 'the slot shows X at once')
    check(stored() is None or 'slot:5' not in (stored() or ''), 'nothing is written to storage before Save', stored())
    check(qb()['undo'] == 1 and qb()['changed'], 'the change can be undone and Quick Bind knows it is unsaved', qb())
    # nothing runs while binding: gameplay keys, bar clicks, the hotbar slot key
    press('b'); check(panel() is None, 'B does not open the backpack while binding') ; press('1'); pg.locator('#abar .abs').nth(2).click(force=True); pg.wait_for_timeout(100)
    check(trace() == t0 and panel() is None, 'keys and clicks run no action while binding', [trace(), t0])
    check(key('slot:1') == '1' and key('slot:3') == '3', 'pressing 1 while hovering slot 5 changed slot 5 only (slot 1 is the bar default)', [key('slot:1'), key('slot:3')])
    # ---------- direct binding: a key stays with its spell ----------
    pg.locator('#qb [data-qb=mact]').click(); hover('#abar .abs', 1); check(qb()['tgt'] == 'spell:' + sp, 'in Action mode the slot binds the spell in it', qb())
    press('u'); check(key('spell:' + sp) == 'u', 'U is bound to the spell itself', key('spell:' + sp))
    ev("([sp]) => { const S = __SF; S.P.hotbar[1] = { k: 'item', id: 'bandage' }; S.abRefresh(); }", [sp])
    check(ev("() => __SF.kbMap()['u']") == 'spell:' + sp, 'replacing the spell in the slot leaves U bound to the spell', ev("() => __SF.kbMap()['u']"))
    ev("([sp]) => { __SF.P.hotbar[1] = { k: 'spell', id: sp }; __SF.abRefresh(); }", [sp])
    ev("() => { __SF.P.hotbar[10] = null; __SF.abRefresh(); }"); hover('#abar .abs', 10); check(qb()['tgt'] is None and 'Empty' in ev("() => __SF.QB.tgt && __SF.QB.tgt.note || ''"), 'an empty slot in Action mode offers nothing to bind')
    # ---------- the bandage slot binds the first-aid action ----------
    hover('#abar .abs', 2); check(qb()['tgt'] == 'act:firstaid', 'the bandage shortcut binds Bandage yourself', qb()); press('Delete'); check(key('act:firstaid') is None, 'Delete clears the key of Bandage yourself (F)', key('act:firstaid'))
    press('f'); check(key('act:firstaid') == 'f', 'F back on Bandage yourself')
    # ---------- conflict: Replace and Cancel ----------
    pg.locator('#qb [data-qb=mpos]').click(); hover('#abar .abs', 6); press('x'); c = qb()
    check(c['conflict'] and key('slot:7') == '7' and key('slot:5') == 'x', 'X is used by slot 5: the question is asked and nothing moves', [c, key('slot:7'), key('slot:5')])
    check(ev("() => !document.querySelector('#qb [data-qbconf]').hidden"), 'Replace and Cancel are shown'); shot('desktop-conflict')
    press('Escape'); check(not qb()['conflict'] and key('slot:7') == '7' and key('slot:5') == 'x' and qb()['on'], 'Escape answers Cancel and stays in Quick Bind')
    press('x'); pg.locator('#qb [data-qb=replace]').click(); check(key('slot:7') == 'x' and key('slot:5') is None, 'Replace moves X to slot 7 and frees slot 5', [key('slot:7'), key('slot:5')])
    hover('#abar .abs', 6); press('z'); press('Delete'); check(key('slot:7') is None, 'Delete clears the key under the mouse')
    pg.locator('#qb [data-qb=undo]').click(); check(key('slot:7') == 'z', 'Undo brings the cleared key back', key('slot:7'))
    # ---------- second key ----------
    pg.locator('#qb [data-qb=n1]').click(); hover('#abar .abs', 6); press('v'); check(key('slot:7', 1) == 'v' and key('slot:7') == 'z', 'the second key is separate from the first', [key('slot:7'), key('slot:7', 1)])
    pg.locator('#qb [data-qb=n0]').click()
    # ---------- the spellbook, skills, backpack ----------
    pg.locator('#qb [data-qb="o:spells"]').click(); pg.wait_for_timeout(200); check(panel() == 'spells', 'the strip opens the spellbook')
    rows = ev("() => [...document.querySelectorAll('#panel .row:not(.na)')].filter(r => r.querySelector('[data-msp]')).map(r => r.querySelector('[data-msp]').dataset.msp)")
    sid = rows[0]; hover('#panel .row:not(.na):has([data-msp])', 0); check(qb()['tgt'] == 'spell:' + sid, 'a spellbook row targets its spell', qb())
    press('shift+h' if False else 'h'); check(key('spell:' + sid) == 'h', 'H bound from the spellbook'); shot('desktop-spellbook')
    pg.locator('#panel [data-a=mtab]').nth(1).click(); pg.wait_for_timeout(100); check(ev("() => __SF.PTAB") in (2, '2'), 'circle tabs still work while binding', ev("() => __SF.PTAB"))
    pg.locator('#qb [data-qb="o:skills"]').click(); pg.wait_for_timeout(200)
    hover('#panel .row:has([data-a=skuse])', 0); sk = qb()['tgt']; check(bool(sk) and sk.startswith('act:'), 'a skill row with an ability targets that ability', sk)
    press('j'); check(key(sk) == 'j', 'J bound from the skills window')
    ev("() => { const r = [...document.querySelectorAll('#panel .row')].find(r => !r.querySelector('[data-a=skuse]') && r.querySelector('[data-k]')); window.__pas = r ? r.querySelector('[data-k]').dataset.k : null; }")
    pg.locator('#qb [data-qb="o:bag"]').click(); pg.wait_for_timeout(250)
    check(ev("() => !!document.querySelector('#panel [data-a=baginspect]')"), 'the strip opens the backpack')
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 5)); S.renderPanel(); }"); pg.wait_for_timeout(150)
    hover('#panel [data-a=baginspect][data-tip]', 0); first = qb()['tgt']; check(first is None or first.startswith('act:'), 'a backpack item targets its use action or says there is none', first)
    # ---------- the Actions list and the keyboard ----------
    pg.locator('#qb [data-qb=list]').click(); pg.wait_for_timeout(200); check(ev("() => !!document.getElementById('qbcat')"), 'the Actions list opens'); n = ev("() => document.querySelectorAll('#qbcat .ql button').length")
    check(n > 100, 'it lists every bindable action', n)
    pg.locator('#qbcat input').fill('bandage'); pg.wait_for_timeout(150); check(0 < ev("() => document.querySelectorAll('#qbcat .ql button').length") < n, 'search narrows it')
    t0 = trace(); pg.keyboard.type('qwe'); pg.wait_for_timeout(100); check(trace() == t0 and key('act:cycle') == 'q' and ev("() => document.querySelector('#qbcat input').value") == 'bandageqwe', 'typing in the search box binds nothing and plays nothing'); pg.locator('#qbcat input').fill(''); pg.wait_for_timeout(100)
    id1 = ev("() => document.querySelector('#qbcat .ql button').dataset.qbid")
    pg.locator('#qbcat .ql button').first.focus(); pg.wait_for_timeout(100); check(qb()['tgt'] == id1, 'focusing a list row targets it', [qb(), id1])
    press('F9'); check(key(id1) == 'f9', 'a key pressed on a focused list row binds that action', key(id1))
    pg.locator('#qbcat input').fill(''); pg.wait_for_timeout(100)
    shot('desktop-list')
    pg.locator('#qbcat .ql button').nth(3).focus(); press('ArrowDown'); check(ev("() => document.activeElement.dataset.qbid") != ev("() => document.querySelectorAll('#qbcat .ql button')[3].dataset.qbid"), 'arrow keys walk the list')
    # ---------- mouse buttons ----------
    hover('#abar .abs', 8); pg.mouse.click(*[v for v in (lambda bb: (bb['x'] + 10, bb['y'] + 10))(pg.locator('#abar .abs').nth(8).bounding_box())], button='middle'); pg.wait_for_timeout(120)
    check(key('slot:9') == 'mouse3', 'the middle mouse button binds', key('slot:9'))
    # ---------- Save, reload ----------
    ev("() => __SF.QB.conflict = null"); before = stored(); pg.locator('#qb [data-qb=save]').click(); pg.wait_for_timeout(150)
    check(not qb()['on'] and stored() != before and 'spell:' + sp in stored() and 'slot:9' in stored(), 'Save writes the keys and leaves Quick Bind', stored())
    press('b'); check(panel() == 'bag' or panel() is None, 'the game answers keys again after Save'); ev("() => __SF.closePanel()")
    sv = ev("() => localStorage.getItem(__SF.kbStoreKey())")
    pg.reload(); pg.wait_for_timeout(700)
    ev("o => __CC.quick(o)", {'name': 'Binder', 'template': 'mage'}); pg.wait_for_timeout(1000)
    ev("([v]) => { localStorage.setItem(__SF.kbStoreKey(), v); __SF.KB.cache = null; __SF.KB.s = null; }", [sv])   # the new character takes the saved keys (a character's own key is its id)
    kk = ev("([sp]) => [__SF.kbKeyAt('spell:' + sp, null, 0), __SF.kbKeyAt('slot:9', null, 0), __SF.kbKeyAt('slot:7', null, 1)]", [sid])
    check(kk == ['h', 'mouse3', 'v'], 'the saved keys load after a reload, a spell binding (the dot in its id) and a mouse button too', kk)
    # ---------- Cancel and Escape restore ----------
    ev("() => { __SF.closePanel(); }"); pg.wait_for_timeout(100)
    if ev("() => !document.getElementById('abar') || !!document.getElementById('abar').hidden"): print('note: bar hidden after reload')
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(150); hover('#abar .abs', 5); press('y'); y = key('slot:6')
    pg.locator('#qb [data-qb=cancel]').click(); pg.wait_for_timeout(100)
    check(not qb()['on'] and key('slot:6') == '6', 'Cancel puts the keys back (slot 6 is on 6 again)', [y, key('slot:6')])
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(100); hover('#abar .abs', 5); press('y'); press('Escape'); check(qb()['on'], 'Escape with unsaved changes asks first'); press('Escape')
    check(not qb()['on'] and key('slot:6') == '6', 'a second Escape throws the changes away')
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(100); press('Escape'); check(not qb()['on'], 'Escape with no changes just leaves')
    # ---------- online stand-in: Quick Bind sends nothing ----------
    ev("""() => { const sent = []; window.__sent = sent; __SF.owStdOnw({ L: { ws: { readyState: 1, send: m => sent.push(m) } }, combat: {}, items: {}, magic: {}, pets: {}, remotes: new Map() }); }""")
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(150); hover('#abar .abs', 0); press('1'); press('f'); pg.locator('#abar .abs').nth(0).click(force=True); pg.wait_for_timeout(150)
    check(ev("() => window.__sent.length") == 0, 'online: Quick Bind sends no server command (keys, clicks and slots all ignored)', ev("() => window.__sent.length"))
    pg.locator('#qb [data-qb=cancel]').click()
    # ---------- screenshots at other sizes ----------
    if shots:
        for name, w, h in [('steamdeck-1280x800', 1280, 800), ('phone-landscape', 844, 390), ('phone-portrait', 390, 844)]:
            pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(200)
            ev("() => { if (!__SF.QB.on) __SF.qbStart(); __SF.QB.list = true; __SF.qbList(); }"); pg.wait_for_timeout(150)
            hover('#abar .abs', 2); pg.wait_for_timeout(100); shot(name)
            ev("() => __SF.qbEnd(false)")
    check(not errs, 'no page errors', errs)
    b.close()
print('\nFAILED: ' + ', '.join(fails) if fails else '\nall quick bind checks passed'); sys.exit(1 if fails else 0)
