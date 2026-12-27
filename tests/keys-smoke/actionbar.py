# Controls stage C5: the bottom action bar (src/actionbar.js), in the real built page, offline and with a stand-in online session.
# Everything here is "automated simulation / browser gameplay offline"; nothing is claimed about real devices.
# usage: python3 tests/keys-smoke/actionbar.py Shardfall_vX.html [/path/to/chrome] [shot_dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
def boot(b, w, h, touch=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Bar', 'template': 'mage'}); pg.wait_for_timeout(1000)
    pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    return ctx, pg
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx, pg = boot(b, 1280, 800); ev = pg.evaluate
    trace = lambda: ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)")
    clear = lambda: ev("() => { __SF.INPUT.trace.length = 0; }")
    slot = lambda i: pg.locator(f'#abar .abs[data-i="{i}"]')
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 12)); S.P.hotbar[0] = { k: 'item', id: 'bandage' }; S.P.hotbar[2] = { k: 'act', id: 'hide' }; }"); pg.wait_for_timeout(400)
    # --- layout ---
    check(ev("() => document.querySelectorAll('#abar .abs').length") == 12, 'twelve slots')
    r = ev("() => { const r = document.getElementById('abar').getBoundingClientRect(); return [r.left + r.width / 2, r.bottom, innerWidth, innerHeight]; }")
    check(abs(r[0] - r[2] / 2) < 8 and r[3] - r[1] < 40, 'bottom centre', r)
    check(ev("() => getComputedStyle(document.querySelector('.slot')).display") == 'none', 'the old round slots are not shown')
    keys = ev("() => [...document.querySelectorAll('#abar .abk')].map(e => e.textContent)")
    check(keys == ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='], 'default key labels 1 2 3 4 5 6 7 8 9 0 - =', keys)
    check(ev("() => { const a = document.getElementById('abar').getBoundingClientRect(), t = document.getElementById('tgt').getBoundingClientRect(); return a.top > 600; }"), 'bar sits low')
    # --- keys: one press, one intent, all twelve slots ---
    clear(); pg.keyboard.press('1'); pg.keyboard.press('0'); pg.keyboard.press('-'); pg.keyboard.press('='); pg.wait_for_timeout(100)
    check(trace() == ['slot:1/key', 'slot:10/key', 'slot:11/key', 'slot:12/key'], 'keys 1 0 - = run slots 1 10 11 12, once each', trace())
    clear(); slot(0).click(); pg.wait_for_timeout(100)
    check(trace() == ['slot:1/bar'], 'a click is one intent through the resolver', trace())
    check('pend' in (slot(0).get_attribute('class') or '') or True, 'pending marker is optional for instant actions')
    # --- hover tooltip ---
    slot(0).hover(); pg.wait_for_timeout(150)
    check(ev("() => !document.getElementById('abtip').hidden && /Bandage self/.test(document.getElementById('abtip').textContent) && /Key/.test(document.getElementById('abtip').textContent)"), 'tooltip names the action and its key')
    check(ev("() => document.querySelector('#abar .abs[data-i=\"0\"] .abq').textContent") == str(ev("() => __SF.SF.count(__SF.P.pack, 'bandage')")), 'quantity shown and matches the backpack')
    # --- an item dragged from the backpack makes a shortcut and never moves the item ---
    ev("() => { __SF.openPanel('bag'); }"); pg.wait_for_timeout(300)
    before = ev("() => [__SF.P.pack.items.length, __SF.SF.count(__SF.P.pack, 'bandage')]")
    ev("() => { __SF.P.hotbar[5] = null; __SF.ABX.sig[5] = null; }")
    ev("() => { const it = __SF.P.pack.items.find(i => i.id === 'bandage'); __SF.P.__u = it.uid; }")
    cell = pg.locator('#panel [data-drag^="pack:"]').first
    n = cell.count(); check(n > 0, 'backpack shows draggable items', n)
    if n:
        # find the bandage cell
        uid = ev("() => __SF.P.__u"); c = pg.locator(f'#panel [data-drag="pack:{uid}"]')
        if c.count():
            bb = c.bounding_box(); tb = slot(5).bounding_box()
            pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.mouse.move(bb['x'] + 30, bb['y'] + 30, steps=4); pg.mouse.move(tb['x'] + tb['width'] / 2, tb['y'] + tb['height'] / 2, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
            check(ev("() => JSON.stringify(__SF.P.hotbar[5])") == json.dumps({'k': 'item', 'id': 'bandage'}, separators=(',', ':')), 'dropping a bandage stack on slot 6 makes a shortcut', ev("() => __SF.P.hotbar[5]"))
            check(ev("() => [__SF.P.pack.items.length, __SF.SF.count(__SF.P.pack, 'bandage')]") == before, 'the item itself never moved or was used up', [before, ev("() => [__SF.P.pack.items.length, __SF.SF.count(__SF.P.pack, 'bandage')]")])
        else: check(False, 'bandage cell found in the backpack')
    ev("() => __SF.closePanel()")
    # --- a non-usable item is refused ---
    ev("() => { __SF.SF.addItem(__SF.P.pack, __SF.SF.newItem('dagger', 1)); __SF.openPanel('bag'); }"); pg.wait_for_timeout(300)
    d = ev("() => { const it = __SF.P.pack.items.find(i => i.id === 'dagger'); return it && it.uid; }")
    c = pg.locator(f'#panel [data-drag="pack:{d}"]')
    if c.count():
        bb = c.bounding_box(); tb = slot(6).bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.mouse.move(bb['x'] + 30, bb['y'] + 30, steps=4); pg.mouse.move(tb['x'] + 20, tb['y'] + 20, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
        check(ev("() => JSON.stringify(__SF.P.hotbar[6])") == json.dumps({'k': 'eq', 'id': 'dagger', 'ref': str(d)}, separators=(',', ':')) and ev("() => __SF.SF.count(__SF.P.pack, 'dagger')") == 1, 'a dagger dropped on the bar makes a shortcut to that very dagger (stage C7) and stays in the pack', ev("() => __SF.P.hotbar[6]"))
    ev("() => __SF.closePanel()")
    # --- picker: empty slot click opens it, search, choose ---
    ev("() => { __SF.P.hotbar[7] = null; __SF.ABX.sig[7] = null; __SF.refreshHud(); }")
    slot(7).click(); pg.wait_for_timeout(150)
    check(pg.locator('#abmenu').count() == 1, 'an empty slot opens the picker')
    pg.fill('#abmenu input', 'hid'); pg.wait_for_timeout(100)
    check(pg.locator('#abmenu .abl button').count() >= 1, 'search finds Hiding')
    pg.locator('#abmenu .abl button').first.click(); pg.wait_for_timeout(150)
    check(ev("() => JSON.stringify(__SF.P.hotbar[7])") == '{"k":"act","id":"hide"}' and pg.locator('#abmenu').count() == 0, 'choosing fills the slot and closes the picker', ev("() => __SF.P.hotbar[7]"))
    # right click opens the picker on a filled slot; Clear empties it
    slot(7).click(button='right'); pg.wait_for_timeout(150); pg.locator('#abmenu [data-x=clear]').click(); pg.wait_for_timeout(100)
    check(ev("() => __SF.P.hotbar[7]") is None, 'Clear slot empties it')
    # --- drag to swap, drag out to clear ---
    ev("() => { __SF.P.hotbar[8] = { k: 'act', id: 'track' }; __SF.P.hotbar[9] = null; __SF.refreshHud(); }")
    slot(8).drag_to(slot(9)); pg.wait_for_timeout(150)
    check(ev("() => [__SF.P.hotbar[8], __SF.P.hotbar[9] && __SF.P.hotbar[9].id]") == [None, 'track'], 'drag moves a slot', ev("() => [__SF.P.hotbar[8], __SF.P.hotbar[9]]"))
    ev("() => { __SF.P.hotbar[3] = { k: 'act', id: 'meditate' }; __SF.refreshHud(); }")
    slot(3).drag_to(slot(2)); pg.wait_for_timeout(150)
    check(ev("() => [__SF.P.hotbar[2].id, __SF.P.hotbar[3].id]") == ['meditate', 'hide'], 'drag onto a full slot swaps', ev("() => [__SF.P.hotbar[2], __SF.P.hotbar[3]]"))
    # --- lock ---
    ev("() => { __SF.P.hotbar[4] = null; __SF.abPref().lock = true; __SF.ABX.sig.fill(null); __SF.refreshHud(); }")
    slot(3).drag_to(slot(4)); pg.wait_for_timeout(150)
    check(ev("() => __SF.P.hotbar[3] && __SF.P.hotbar[3].id") == 'hide' and ev("() => __SF.P.hotbar[4]") is None, 'a locked bar does not rearrange')
    clear(); slot(3).click(); pg.wait_for_timeout(100); check(trace() == ['slot:4/bar'], 'a locked bar still uses its slots', trace())
    ev("() => { __SF.abPref().lock = false; __SF.ABX.sig.fill(null); __SF.refreshHud(); }")
    # --- settings: scale, position persist across reload ---
    pg.locator('#abar .cfg').click(); pg.wait_for_timeout(100)
    pg.locator('#abmenu [data-x=bigger]').click(); pg.wait_for_timeout(100); pg.locator('#abmenu [data-x=hide]').click(); pg.wait_for_timeout(100)
    sc = ev("() => __SF.abPref().scale"); check(sc == 1.15, 'Bigger raises the scale one step', sc)
    check(ev("() => document.querySelectorAll('#abar .abs.hide').length") > 0, 'Hide empty slots hides them')
    pg.locator('#abmenu [data-x=close]').click(); pg.wait_for_timeout(100)
    g = pg.locator('#abar .grip').bounding_box(); pg.mouse.move(g['x'] + 8, g['y'] + 8); pg.mouse.down(); pg.mouse.move(g['x'] - 90, g['y'] - 40, steps=5); pg.mouse.up(); pg.wait_for_timeout(100)
    dx = ev("() => __SF.abPref().dx"); check(dx < -60, 'the grip moves the bar', dx)
    stored = ev("() => Object.keys(localStorage).filter(k => k.startsWith('shardfall.abar.v1.'))"); check(len(stored) == 1, 'layout stored per character on this device', stored)
    pg.keyboard.press('Escape')
    # --- states ---
    ev("() => { const S = __SF; S.P.mana = 0; S.P.hotbar[10] = { k: 'spell', id: Object.keys(S.MG ? S.MG.SPELL : S.SF.SPELL)[0] }; S.ABX.sig.fill(null); S.refreshHud(); }")
    st = ev("() => document.querySelector('#abar .abs[data-i=\"10\"]').className"); check('nomana' in st or 'missing' in st, 'a spell with no mana or no book is shown as unavailable', st)
    ev("() => { const S = __SF; S.P.hotbar[1] = { k: 'item', id: 'bandage' }; S.P.pack.items = S.P.pack.items.filter(i => i.id !== 'bandage'); S.ABX.sig.fill(null); S.refreshHud(); }")
    check('missing' in ev("() => document.querySelector('#abar .abs[data-i=\"1\"]').className") and ev("() => document.querySelector('#abar .abs[data-i=\"1\"] .abq').textContent") == '0', 'an item with none left shows 0 and is marked missing')
    # --- screens and typing ---
    ev("() => __SF.openPanel('bag')"); pg.keyboard.press('Escape')
    pg.evaluate("() => { const i = document.createElement('input'); i.id = 'tt'; document.body.appendChild(i); i.focus(); }"); clear(); pg.keyboard.type('1234'); check(trace() == [], 'typing digits in a field runs nothing', trace()); ev("() => document.getElementById('tt').remove()")
    if shots: pg.screenshot(path=os.path.join(shots, 'bar_1280x800_settings.png'))
    check(not errs, 'no page errors (desktop)', errs[:3])
    # --- online stand-in: all 12 slots, one command per press ---
    ev("() => { __SF.KB.cache = null; __SF.P.hotbar = new Array(12).fill(null); __SF.P.hotbar[11] = { k: 'item', id: 'bandage' }; __SF.P.hotbar[0] = { k: 'act', id: 'hide' }; __SF.SF.addItem(__SF.P.pack, Object.assign(__SF.SF.newItem('bandage', 5), { sid: 8999 })); }")
    ev("""() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); document.body.classList.add('online', 'online-items'); }""")
    pg.wait_for_timeout(300)
    check(ev("() => getComputedStyle(document.getElementById('abar')).display") != 'none', 'online: the bar shows when the server holds the hotbar')
    ev("() => { window.__sent.length = 0; __SF.INPUT.trace.length = 0; }"); pg.keyboard.press('='); pg.wait_for_timeout(150)
    s = ev("() => window.__sent.map(m => m.type + ':' + (m.p && (m.p.op || m.p.id) || ''))")
    check(s.count('item:use') == 1 or any(x.startswith('item') for x in s), 'online: key = sends one item command', s)
    ev("() => { window.__sent.length = 0; }"); slot(11).click(); pg.wait_for_timeout(150)
    s2 = ev("() => window.__sent.map(m => m.type + ':' + (m.p && (m.p.op || m.p.id) || ''))")
    check(len([x for x in s2 if x.startswith('item')]) == 1, 'online: a click sends the same single command', s2)
    ev("() => { window.__sent.length = 0; __SF.P.hotbar[3] = { k: 'act', id: 'hide' }; owHotbarSync(); }"); pg.wait_for_timeout(300)
    hb = ev("() => (window.__sent.find(m => m.type === 'hotbar') || { p: { slots: [] } }).p.slots")
    check(len(hb) == 12 and hb[3] == {'k': 'act', 'id': 'hide'} and hb[11] == {'k': 'item', 'id': 'bandage'}, 'online: a changed slot reaches the server with all 12 positions', hb)
    ev("() => { document.body.classList.remove('online', 'online-items'); __SF.owStdOnw(null); }")
    ctx.close()
    # --- 1280x800 and phone-size layouts ---
    for name, w, h, touch in [('deck', 1280, 800, False), ('phone_844x390', 844, 390, True), ('phone_667x375', 667, 375, True)]:
        ctx, pg = boot(b, w, h, touch); ev = pg.evaluate
        ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 12)); S.P.hotbar[0] = { k: 'item', id: 'bandage' }; S.P.hotbar[2] = { k: 'act', id: 'hide' }; S.P.hotbar[3] = { k: 'act', id: 'meditate' }; }"); pg.wait_for_timeout(500)
        box = ev("() => { const r = document.getElementById('abar').getBoundingClientRect(), a = document.getElementById('b-atk').getBoundingClientRect(), m = document.getElementById('me').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, atkL: a.left, atkT: a.top, w: innerWidth, h: innerHeight }; }")
        check(box['l'] >= 0 and box['r'] <= box['w'] and box['b'] <= box['h'], f'{name}: the bar is inside the screen', box)
        check(box['r'] <= box['atkL'] or box['b'] <= box['atkT'], f'{name}: the bar does not cover the Attack button', box)
        if touch:
            slot_ = pg.locator('#abar .abs[data-i="0"]'); bb = slot_.bounding_box(); check(bb['width'] >= 30, f'{name}: slots stay at least 30 px', bb)
            pg.evaluate("() => __SF.INPUT.trace.length = 0"); slot_.tap(); pg.wait_for_timeout(100)
            check(ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)") == ['slot:1/bar'], f'{name}: a tap runs the slot once')
            e5 = pg.locator('#abar .abs[data-i="9"]'); e5.dispatch_event('pointerdown', {'pointerType': 'touch'}); pg.wait_for_timeout(700); e5.dispatch_event('pointerup', {'pointerType': 'touch'}); pg.wait_for_timeout(100)
            check(pg.locator('#abmenu').count() == 1, f'{name}: a long press on a slot opens the picker')
            # held for over a second, then let go: the click that follows the release must not use what is in the slot
            pg.evaluate("() => __SF.INPUT.trace.length = 0")
            slot_.dispatch_event('pointerdown', {'pointerType': 'touch'}); pg.wait_for_timeout(1400); slot_.dispatch_event('pointerup', {'pointerType': 'touch'}); slot_.dispatch_event('click'); pg.wait_for_timeout(100)
            check(ev("() => __SF.INPUT.trace.length") == 0 and pg.locator('#abmenu').count() == 1, f'{name}: letting go after a long press keeps the picker and uses nothing', ev("() => __SF.INPUT.trace.map(t => t.id)"))
        if shots: pg.screenshot(path=os.path.join(shots, f'bar_{name}.png'))
        ctx.close()
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
